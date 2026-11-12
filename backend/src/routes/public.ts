import { Router } from 'express';
import { z } from 'zod';
import { db } from '../lib/db.js';
import { notifyRoles, writeActivity } from '../lib/audit.js';
import { HttpError } from '../middleware/errors.js';

export const publicRouter = Router();

publicRouter.get('/menus', async (_request, response) => {
  const menus = await db.orm.public.MenuItem.include('category').where({ isAvailable: true }).orderBy((menu) => menu.name.asc()).all();
  response.json({ data: menus });
});

publicRouter.post('/orders', async (request, response) => {
  const input = z.object({
    customerName: z.string().trim().min(2).max(80),
    customerPhone: z.string().trim().min(8).max(30),
    customerAddress: z.string().trim().max(240).optional().default(''),
    note: z.string().trim().max(300).optional().default(''),
    priority: z.enum(['NORMAL', 'URGENT']).default('NORMAL'),
    items: z.array(z.object({ menuItemId: z.coerce.number().int().positive(), quantity: z.coerce.number().int().min(1).max(30), note: z.string().trim().max(200).optional().default('') })).min(1),
  }).parse(request.body);
  const ids = [...new Set(input.items.map((item) => item.menuItemId))];
  const menus = await db.orm.public.MenuItem.where((menu) => menu.id.in(ids)).all();
  const byId = new Map(menus.map((menu) => [menu.id, menu]));
  const requestedQuantities = new Map<number, number>();
  for (const item of input.items) requestedQuantities.set(item.menuItemId, (requestedQuantities.get(item.menuItemId) ?? 0) + item.quantity);
  const orderItems = input.items.map((item) => {
    const menu = byId.get(item.menuItemId);
    if (!menu || !menu.isAvailable) throw new HttpError(400, 'Ada menu yang tidak tersedia.', 'MENU_UNAVAILABLE');
    if (menu.stockQuantity !== null && menu.stockQuantity !== undefined && (requestedQuantities.get(menu.id) ?? 0) > menu.stockQuantity) throw new HttpError(409, `Stok ${menu.name} tidak mencukupi.`, 'STOCK_INSUFFICIENT');
    return { menuItemId: menu.id, menuName: menu.name, quantity: item.quantity, unitPrice: menu.price, lineTotal: menu.price * item.quantity, note: item.note || null, station: menu.station, status: 'WAITING' as const };
  });
  const staff = await db.orm.public.User.where((user) => user.role.in(['CASHIER', 'WAITER'])).orderBy((user) => user.createdAt.asc()).limit(1).all();
  const creator = staff.find((user) => user.isActive && user.approvalStatus === 'ACTIVE');
  if (!creator) throw new HttpError(503, 'Portal pemesanan menunggu setup akun staf.', 'STAFF_NOT_CONFIGURED');
  const subtotal = orderItems.reduce((sum, item) => sum + item.lineTotal, 0);
  const orderNumber = `G${new Date().toISOString().slice(2, 10).replaceAll('-', '')}-${Math.floor(1000 + Math.random() * 9000)}`;
  const created = await db.transaction(async (transaction) => {
    const order = await transaction.orm.public.Order.create({
      orderNumber,
      channel: 'TAKEAWAY',
      status: 'WAITING_PAYMENT',
      paymentStatus: 'UNPAID',
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      customerAddress: input.customerAddress || null,
      priority: input.priority,
      note: input.note || null,
      subtotal,
      tax: 0,
      discount: 0,
      total: subtotal,
      createdById: creator.id,
    });
    await transaction.orm.public.OrderItem.createAll(orderItems.map((item) => ({ ...item, orderId: order.id })));
    for (const [menuId, quantity] of requestedQuantities) {
      const menu = byId.get(menuId);
      if (menu?.stockQuantity !== null && menu?.stockQuantity !== undefined) await transaction.orm.public.MenuItem.where({ id: menuId }).update({ stockQuantity: menu.stockQuantity - quantity });
    }
    await transaction.orm.public.OrderStatusHistory.create({ orderId: order.id, status: 'WAITING_PAYMENT', actorName: input.customerName, note: 'Pesanan dikirim pelanggan.' });
    return { order, items: orderItems };
  });
  await writeActivity(null, 'Pesanan pelanggan masuk', `${created.order.orderNumber} · ${input.customerName}.`, 'order');
  await notifyRoles(['CASHIER', 'WAITER'], 'Pesanan pelanggan baru', `${created.order.orderNumber} menunggu pembayaran.`, 'order');
  response.status(201).json({ message: 'Pesanan dibuat. Silakan unggah bukti pembayaran.', data: created });
});

publicRouter.get('/orders/:id', async (request, response) => {
  const id = z.coerce.number().int().positive().parse(request.params.id);
  const phone = z.string().trim().min(8).max(30).parse(request.query['phone']);
  const order = await db.orm.public.Order.include('items').first({ id, customerPhone: phone });
  if (!order) throw new HttpError(404, 'Order tidak ditemukan. Periksa nomor order dan telepon.', 'PUBLIC_ORDER_NOT_FOUND');
  const payments = await db.orm.public.Payment.where({ orderId: id }).all();
  response.json({ data: { ...order, payments } });
});

publicRouter.patch('/orders/:id/payment-proof', async (request, response) => {
  const id = z.coerce.number().int().positive().parse(request.params.id);
  const input = z.object({ phone: z.string().trim().min(8).max(30), imageDataUrl: z.string().max(500_000).refine((value) => /^data:image\/(png|jpeg|webp);base64,/.test(value), 'Unggah gambar PNG, JPG, atau WebP.') }).parse(request.body);
  const order = await db.orm.public.Order.first({ id, customerPhone: input.phone });
  if (!order) throw new HttpError(404, 'Order tidak ditemukan. Periksa nomor order dan telepon.', 'PUBLIC_ORDER_NOT_FOUND');
  if (order.paymentStatus === 'PAID' || order.status === 'CANCELLED') throw new HttpError(409, 'Order tidak bisa menerima bukti pembayaran lagi.', 'ORDER_CLOSED');
  const updated = await db.orm.public.Order.where({ id }).update({ paymentProofUrl: input.imageDataUrl, paymentProofUploadedAt: new Date() });
  await writeActivity(null, 'Bukti pembayaran diunggah', order.orderNumber, 'order');
  await notifyRoles(['CASHIER', 'WAITER'], 'Bukti pembayaran masuk', `${order.orderNumber} menunggu verifikasi.`, 'payment');
  response.json({ message: 'Bukti pembayaran terkirim dan menunggu verifikasi.', data: { id: updated?.id, paymentProofUploadedAt: updated?.paymentProofUploadedAt } });
});
