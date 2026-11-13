import { Router } from 'express';
import { z } from 'zod';
import { db } from '../lib/db.js';
import { verifyMidtransNotification } from '../lib/midtrans.js';
import { notifyRoles, writeActivity } from '../lib/audit.js';
import { HttpError } from '../middleware/errors.js';

export const midtransRouter = Router();

const notificationSchema = z.object({
  order_id: z.string().min(1).max(50),
  status_code: z.string(),
  gross_amount: z.string(),
  signature_key: z.string().min(1),
  transaction_status: z.string(),
  fraud_status: z.string().optional(),
}).passthrough();

midtransRouter.post('/notification', async (request, response) => {
  const notification = notificationSchema.parse(request.body);
  if (!verifyMidtransNotification(notification)) {
    throw new HttpError(401, 'Notifikasi Midtrans tidak valid.', 'INVALID_MIDTRANS_SIGNATURE');
  }

  const order = await db.orm.public.Order.first({ orderNumber: notification.order_id });
  // POS QRIS now creates the database order only after the cashier confirms it.
  // A valid notification for a paid intent may arrive before that final step.
  if (!order) {
    response.status(200).json({ received: true, awaitingOrderCreation: true });
    return;
  }
  if (Number(notification.gross_amount) !== order.total) {
    throw new HttpError(400, 'Nominal notifikasi Midtrans tidak sama dengan total order.', 'MIDTRANS_AMOUNT_MISMATCH');
  }

  const isSuccessful = notification.status_code === '200'
    && ['settlement', 'capture'].includes(notification.transaction_status)
    && (!notification.fraud_status || notification.fraud_status.toLowerCase() === 'accept');

  if (isSuccessful && order.paymentStatus !== 'PAID') {
    const applied = await db.transaction(async (transaction) => {
      const current = await transaction.orm.public.Order.first({ id: order.id });
      if (!current || current.paymentStatus === 'PAID') return null;
      const wasCancelled = current.status === 'CANCELLED';

      const existingPayment = await transaction.orm.public.Payment.first({ orderId: order.id, method: 'QRIS' });
      if (!existingPayment) {
        await transaction.orm.public.Payment.create({ orderId: order.id, method: 'QRIS', amount: order.total });
      }
      const nextStatus = wasCancelled ? 'CANCELLED' : 'WAITING';
      await transaction.orm.public.Order.where({ id: order.id }).update({ paymentStatus: 'PAID', status: nextStatus });
      await transaction.orm.public.OrderStatusHistory.create({
        orderId: order.id,
        status: nextStatus,
        actorName: 'Midtrans',
        note: wasCancelled
          ? 'Pembayaran QRIS diterima setelah order dibatalkan; perlu tindak lanjut kasir.'
          : 'Pembayaran QRIS dikonfirmasi oleh Midtrans.',
      });
      return { wasCancelled };
    });

    if (applied) {
      await writeActivity(null, 'Pembayaran QRIS dikonfirmasi', `${order.orderNumber} · ${order.total}.`, 'payment');
      if (applied.wasCancelled) {
        await notifyRoles(['CASHIER', 'WAITER'], 'Pembayaran masuk untuk order dibatalkan', `${order.orderNumber} sudah dibayar setelah dibatalkan. Periksa order dan tindak lanjuti pelanggan.`, 'payment');
      } else {
        await notifyRoles(['BARISTA', 'KITCHEN'], 'Pembayaran order diterima', `${order.orderNumber} sudah lunas dan masuk antrean.`, 'order');
      }
    }
  }

  response.status(200).json({ received: true });
});
