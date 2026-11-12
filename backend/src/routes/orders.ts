import { Router } from 'express';
import { z } from 'zod';
import { db } from '../lib/db.js';
import { getSessionUser, requireRoles } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';
import { notifyRoles, writeActivity } from '../lib/audit.js';
import { createQrisSnapToken, getMidtransTransactionStatus } from '../lib/midtrans.js';

export const ordersRouter = Router();

const orderInputSchema = z.object({
  channel: z.enum(['DINE_IN', 'TAKEAWAY']),
  customerName: z.string().trim().max(80).optional().default(''),
  customerPhone: z.string().trim().max(30).optional().default(''),
  customerAddress: z.string().trim().max(240).optional().default(''),
  note: z.string().trim().max(300).optional().default(''),
  priority: z.enum(['NORMAL', 'URGENT']).default('NORMAL'),
  payment: z.union([
    z.object({ method: z.literal('CASH'), receivedAmount: z.coerce.number().int().positive() }),
    z.object({ method: z.literal('QRIS') }),
  ]).optional(),
  items: z.array(z.object({
    menuItemId: z.coerce.number().int().positive(),
    quantity: z.coerce.number().int().min(1).max(50),
    note: z.string().trim().max(200).optional().default(''),
  })).min(1, 'Pesanan harus berisi setidaknya satu menu.'),
});

function newOrderNumber(): string {
  const date = new Date();
  const dateCode = [date.getFullYear().toString().slice(-2), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('');
  const randomCode = Math.floor(1000 + Math.random() * 9000);
  return `A${dateCode}-${randomCode}`;
}

ordersRouter.get('/queue', requireRoles('BARISTA', 'KITCHEN'), async (_request, response) => {
  const orders = await db.orm.public.Order
    .include('items')
    .orderBy((order) => order.createdAt.asc())
    .limit(100)
    .all();

  const queue = orders
    .filter((order) => !['CANCELLED', 'READY', 'SERVED'].includes(order.status) && order.paymentStatus === 'PAID')
    .map((order) => ({
      ...order,
      items: order.items.filter((item) => item.status !== 'SERVED' && item.status !== 'CANCELLED'),
    }))
    .filter((order) => order.items.length > 0);

  response.json({ data: queue.map((order) => ({
    id: order.id,
    orderNumber: order.orderNumber,
    channel: order.channel,
    status: order.status,
    paymentStatus: order.paymentStatus,
    customerName: order.customerName,
    priority: order.priority,
    assignedBaristaId: order.assignedBaristaId,
    assignedBaristaName: order.assignedBaristaName,
    createdAt: order.createdAt,
    items: order.items.map((item) => ({ id: item.id, menuItemId: item.menuItemId, menuName: item.menuName, quantity: item.quantity, note: item.note, station: item.station, status: item.status })),
  })) });
});

ordersRouter.get('/monitor', requireRoles('CASHIER', 'WAITER', 'TV'), async (_request, response) => {
  const viewer = getSessionUser(response);
  const orders = await db.orm.public.Order.include('items').orderBy((order) => order.createdAt.desc()).limit(100).all();
  const data = orders.filter((order) => order.status !== 'CANCELLED').map((order) => ({
    id: order.id,
    orderNumber: order.orderNumber,
    channel: order.channel,
    status: order.status,
    paymentStatus: order.paymentStatus,
    customerName: order.customerName,
    priority: order.priority,
    assignedBaristaId: order.assignedBaristaId,
    assignedBaristaName: order.assignedBaristaName,
    subtotal: order.subtotal,
    total: order.total,
    createdAt: order.createdAt,
    items: order.items.map((item) => ({ id: item.id, menuItemId: item.menuItemId, menuName: item.menuName, quantity: item.quantity, note: item.note, station: item.station, status: item.status })),
  }));
  response.json({ data: viewer.role === 'TV' ? data.map(({ paymentStatus: _paymentStatus, subtotal: _subtotal, total: _total, ...screenOrder }) => screenOrder) : data });
});

ordersRouter.get('/', requireRoles('CASHIER', 'WAITER'), async (_request, response) => {
  const orders = await db.orm.public.Order
    .include('items')
    .include('payments')
    .include('statusHistory')
    .orderBy((order) => order.createdAt.desc())
    .limit(100)
    .all();
  response.json({ data: orders });
});

ordersRouter.post('/', requireRoles('CASHIER', 'WAITER'), async (request, response) => {
  const input = orderInputSchema.parse(request.body);
  const currentUser = getSessionUser(response);

  const menuIds = [...new Set(input.items.map((item) => item.menuItemId))];
  const menus = await db.orm.public.MenuItem.where((menu) => menu.id.in(menuIds)).all();
  const menusById = new Map(menus.map((menu) => [menu.id, menu]));
  const unavailable = input.items.find((item) => !menusById.get(item.menuItemId)?.isAvailable);
  if (unavailable) {
    throw new HttpError(400, 'Ada menu yang sudah habis atau tidak tersedia.', 'MENU_UNAVAILABLE');
  }
  const requestedQuantities = new Map<number, number>();
  for (const item of input.items) requestedQuantities.set(item.menuItemId, (requestedQuantities.get(item.menuItemId) ?? 0) + item.quantity);
  for (const [menuId, quantity] of requestedQuantities) {
    const menu = menusById.get(menuId);
    if (menu?.stockQuantity !== null && menu?.stockQuantity !== undefined && quantity > menu.stockQuantity) throw new HttpError(409, `Stok ${menu.name} tidak mencukupi. Sisa ${menu.stockQuantity} ${menu.unitLabel}.`, 'STOCK_INSUFFICIENT');
  }

  const orderItems = input.items.map((item) => {
    const menu = menusById.get(item.menuItemId);
    if (!menu) throw new HttpError(404, 'Salah satu menu tidak ditemukan.', 'MENU_NOT_FOUND');
    return {
      menuItemId: menu.id,
      menuName: menu.name,
      quantity: item.quantity,
      unitPrice: menu.price,
      lineTotal: menu.price * item.quantity,
      note: item.note || null,
      station: menu.station,
      status: 'WAITING' as const,
    };
  });
  const subtotal = orderItems.reduce((sum, item) => sum + item.lineTotal, 0);
  const total = subtotal;
  if (input.payment?.method === 'CASH' && input.payment.receivedAmount < total) {
    throw new HttpError(400, 'Uang tunai yang diterima harus sama dengan atau lebih besar dari total pesanan.', 'CASH_PAYMENT_INSUFFICIENT');
  }
  const orderNumber = newOrderNumber();
  const qrisPayment = input.payment?.method === 'QRIS'
    ? await createQrisSnapToken({
      orderId: orderNumber,
      total,
      items: orderItems.map((item) => ({ id: item.menuItemId, name: item.menuName, price: item.unitPrice, quantity: item.quantity })),
      customerName: input.customerName,
      customerPhone: input.customerPhone,
    })
    : null;
  const paymentStatus = input.payment?.method === 'CASH' ? 'PAID' : 'UNPAID';
  const initialStatus = input.payment?.method === 'CASH' ? 'WAITING' : input.payment?.method === 'QRIS' ? 'WAITING_PAYMENT' : 'NEW';

  const created = await db.transaction(async (transaction) => {
    const order = await transaction.orm.public.Order.create({
      orderNumber,
      channel: input.channel,
      status: initialStatus,
      paymentStatus,
      customerName: input.customerName || null,
      customerPhone: input.customerPhone || null,
      customerAddress: input.customerAddress || null,
      priority: input.priority,
      note: input.note || null,
      subtotal,
      tax: 0,
      discount: 0,
      total,
      createdById: currentUser.id,
    });

    await transaction.orm.public.OrderItem.createAll(
      orderItems.map((item) => ({ ...item, orderId: order.id })),
    );
    if (input.payment?.method === 'CASH') {
      await transaction.orm.public.Payment.create({
        orderId: order.id,
        method: 'CASH',
        amount: total,
      });
    }
    for (const [menuId, quantity] of requestedQuantities) {
      const menu = menusById.get(menuId);
      if (menu?.stockQuantity !== null && menu?.stockQuantity !== undefined) await transaction.orm.public.MenuItem.where({ id: menuId }).update({ stockQuantity: menu.stockQuantity - quantity });
    }
    await transaction.orm.public.OrderStatusHistory.create({
      orderId: order.id,
      status: initialStatus,
      actorName: currentUser.fullName,
      note: paymentStatus === 'PAID' ? 'Pesanan dibuat dan dibayar tunai dari kasir.' : qrisPayment ? 'Menunggu konfirmasi pembayaran QRIS Midtrans.' : 'Pesanan dibuat.',
    });

    return order;
  });

  await writeActivity(currentUser, qrisPayment ? 'Membuat tagihan QRIS' : input.payment ? 'Membuat pesanan dan mencatat pembayaran' : 'Membuat pesanan', created.orderNumber + ' · ' + orderItems.length + ' item.', qrisPayment ? 'payment' : 'order');
  if (paymentStatus === 'PAID') {
    await notifyRoles(['BARISTA', 'KITCHEN'], 'Pesanan baru', `${created.orderNumber} siap masuk antrean.`, 'order');
  }

  response.status(201).json({
    message: qrisPayment ? 'Tagihan QRIS berhasil dibuat. Pesanan menunggu pembayaran.' : 'Pesanan berhasil dibuat.',
    data: created,
    ...(qrisPayment ? { payment: { provider: 'MIDTRANS', ...qrisPayment } } : {}),
  });
});

ordersRouter.post('/:id/sync-midtrans', requireRoles('CASHIER', 'WAITER'), async (request, response) => {
  const id = z.coerce.number().int().positive().parse(request.params.id);
  const order = await db.orm.public.Order.first({ id });
  if (!order) throw new HttpError(404, 'Pesanan tidak ditemukan.', 'ORDER_NOT_FOUND');
  if (order.paymentStatus === 'PAID') throw new HttpError(409, 'Order ini sudah tercatat lunas.', 'ORDER_ALREADY_PAID');
  if (!['WAITING_PAYMENT', 'CANCELLED'].includes(order.status)) {
    throw new HttpError(409, 'Hanya order QRIS yang menunggu pembayaran atau dibatalkan yang dapat disinkronkan.', 'ORDER_NOT_WAITING_FOR_QRIS');
  }

  const providerStatus = await getMidtransTransactionStatus(order.orderNumber);
  if (Number(providerStatus.grossAmount) !== order.total) {
    throw new HttpError(409, 'Nominal transaksi Midtrans tidak sama dengan total order.', 'MIDTRANS_AMOUNT_MISMATCH');
  }
  const isPaid = providerStatus.statusCode === '200'
    && ['settlement', 'capture'].includes(providerStatus.transactionStatus)
    && providerStatus.fraudStatus.toLowerCase() === 'accept'
    && ['qris', 'gopay', 'shopeepay'].includes(providerStatus.paymentType.toLowerCase());

  if (!isPaid) {
    response.json({
      paymentConfirmed: false,
      message: `Midtrans belum mengonfirmasi pembayaran lunas. Status saat ini: ${providerStatus.transactionStatus || 'belum tersedia'}.`,
    });
    return;
  }

  const actor = getSessionUser(response);
  const reconciliation = await db.transaction(async (transaction) => {
    const current = await transaction.orm.public.Order.first({ id });
    if (!current) throw new HttpError(404, 'Pesanan tidak ditemukan.', 'ORDER_NOT_FOUND');
    if (current.paymentStatus === 'PAID') return { updated: false, reopened: false, stockAvailable: true };

    let stockAvailable = true;
    const stockUpdates: { menuId: number; stockQuantity: number }[] = [];
    if (current.status === 'CANCELLED') {
      const items = await transaction.orm.public.OrderItem.where({ orderId: id }).all();
      const quantities = new Map<number, number>();
      for (const item of items) {
        if (item.status !== 'CANCELLED') quantities.set(item.menuItemId, (quantities.get(item.menuItemId) ?? 0) + item.quantity);
      }
      for (const [menuId, quantity] of quantities) {
        const menu = await transaction.orm.public.MenuItem.first({ id: menuId });
        if (menu?.stockQuantity !== null && menu?.stockQuantity !== undefined) {
          if (menu.stockQuantity < quantity) stockAvailable = false;
          else stockUpdates.push({ menuId, stockQuantity: menu.stockQuantity - quantity });
        }
      }
    }

    const existingPayment = await transaction.orm.public.Payment.first({ orderId: id, method: 'QRIS' });
    if (!existingPayment) await transaction.orm.public.Payment.create({ orderId: id, method: 'QRIS', amount: current.total });

    const reopened = current.status === 'CANCELLED' && stockAvailable;
    const nextStatus = current.status === 'CANCELLED'
      ? (reopened ? 'WAITING' : 'CANCELLED')
      : 'WAITING';
    if (reopened) {
      for (const stockUpdate of stockUpdates) {
        await transaction.orm.public.MenuItem.where({ id: stockUpdate.menuId }).update({ stockQuantity: stockUpdate.stockQuantity });
      }
    }
    await transaction.orm.public.Order.where({ id }).update({ paymentStatus: 'PAID', status: nextStatus });
    await transaction.orm.public.OrderStatusHistory.create({
      orderId: id,
      status: nextStatus,
      actorName: actor.fullName,
      note: reopened
        ? 'Pembayaran QRIS diverifikasi di Midtrans; order batal dipulihkan ke antrean.'
        : current.status === 'CANCELLED'
          ? 'Pembayaran QRIS terverifikasi, tetapi stok tidak cukup untuk memulihkan order ke antrean.'
          : 'Pembayaran QRIS diverifikasi di Midtrans.',
    });
    return { updated: true, reopened, stockAvailable };
  });

  if (reconciliation.updated) {
    await writeActivity(actor, 'Menyinkronkan pembayaran QRIS', `${order.orderNumber} · ${order.total}.`, 'payment');
    if (order.status !== 'CANCELLED' || reconciliation.reopened) {
      await notifyRoles(['BARISTA', 'KITCHEN'], 'Pembayaran order diterima', `${order.orderNumber} sudah lunas dan masuk antrean.`, 'order');
    } else {
      await notifyRoles(['CASHIER', 'WAITER'], 'Pembayaran diterima untuk order batal', `${order.orderNumber} sudah lunas, tetapi stok tidak cukup untuk memulihkan order. Tindak lanjuti pelanggan.`, 'payment');
    }
  }

  const updatedOrder = await db.orm.public.Order.include('items').include('payments').include('statusHistory').first({ id });
  response.json({
    paymentConfirmed: true,
    message: reconciliation.stockAvailable
      ? `Pembayaran ${order.orderNumber} terverifikasi dan order masuk antrean.`
      : `Pembayaran ${order.orderNumber} terverifikasi, tetapi stok tidak cukup untuk memulihkan order ke antrean.`,
    data: updatedOrder,
  });
});

ordersRouter.get('/help', requireRoles('CASHIER', 'WAITER'), async (_request, response) => {
  const requests = await db.orm.public.HelpRequest.orderBy((item) => item.createdAt.desc()).limit(100).all();
  response.json({ data: requests });
});

ordersRouter.post('/help', requireRoles('BARISTA', 'KITCHEN'), async (request, response) => {
  const input = z.object({ orderId: z.coerce.number().int().positive().optional(), station: z.enum(['BAR', 'KITCHEN']), details: z.string().trim().min(3).max(240).default('Butuh bantuan di workspace.') }).parse(request.body);
  const user = getSessionUser(response);
  const requiredStation = user.role === 'BARISTA' ? 'BAR' : 'KITCHEN';
  if (input.station !== requiredStation) throw new HttpError(403, 'Pilih stasiun sesuai role akun.', 'WRONG_STATION');
  const created = await db.orm.public.HelpRequest.create({
    orderId: input.orderId ?? null,
    userId: user.id,
    userName: user.fullName,
    station: input.station,
    details: input.details,
    status: 'OPEN',
  });
  await writeActivity(user, 'Meminta bantuan', `${input.station}: ${input.details}`, 'order');
  await notifyRoles(['CASHIER', 'WAITER'], 'Permintaan bantuan workspace', `${user.fullName} (${input.station}): ${input.details}`, 'system');
  response.status(201).json({ message: 'Permintaan bantuan dikirim ke tim kasir.', data: created });
});

ordersRouter.patch('/help/:id/resolve', requireRoles('CASHIER', 'WAITER'), async (request, response) => {
  const id = z.coerce.number().int().positive().parse(request.params.id);
  const updated = await db.orm.public.HelpRequest.where({ id }).update({ status: 'RESOLVED' });
  if (!updated) throw new HttpError(404, 'Permintaan bantuan tidak ditemukan.', 'HELP_NOT_FOUND');
  await writeActivity(getSessionUser(response), 'Menyelesaikan permintaan bantuan', `${updated.station} · ${updated.userName}.`, 'order');
  response.json({ message: 'Permintaan bantuan diselesaikan.', data: updated });
});

ordersRouter.get('/:id', requireRoles('CASHIER', 'WAITER'), async (request, response) => {
  const id = z.coerce.number().int().positive().parse(request.params.id);
  const order = await db.orm.public.Order.include('items').include('payments').include('statusHistory').first({ id });
  if (!order) throw new HttpError(404, 'Pesanan tidak ditemukan.', 'ORDER_NOT_FOUND');
  response.json({ data: order });
});

ordersRouter.patch('/:id', requireRoles('CASHIER', 'WAITER'), async (request, response) => {
  const id = z.coerce.number().int().positive().parse(request.params.id);
  const input = z.object({
    customerName: z.string().trim().max(80).nullable().optional(),
    customerPhone: z.string().trim().max(30).nullable().optional(),
    customerAddress: z.string().trim().max(240).nullable().optional(),
    note: z.string().trim().max(300).nullable().optional(),
    priority: z.enum(['NORMAL', 'URGENT']).optional(),
    assignedBaristaId: z.coerce.number().int().positive().nullable().optional(),
  }).refine((data) => Object.keys(data).length > 0).parse(request.body);
  const changes: Record<string, unknown> = { ...input };
  if (Object.hasOwn(input, 'assignedBaristaId')) {
    if (input.assignedBaristaId == null) changes['assignedBaristaName'] = null;
    else {
      const barista = await db.orm.public.User.first({ id: input.assignedBaristaId, role: 'BARISTA' });
      if (!barista || !barista.isActive || barista.approvalStatus !== 'ACTIVE') throw new HttpError(400, 'Pilih akun Barista/Cook yang aktif.', 'BARISTA_NOT_AVAILABLE');
      changes['assignedBaristaName'] = barista.fullName;
      await db.orm.public.Notification.create({ userId: barista.id, title: 'Order ditugaskan ke kamu', message: `Order akan masuk ke workspace-mu setelah pembayaran terverifikasi.`, type: 'order', isRead: false });
    }
  }
  const updated = await db.orm.public.Order.where({ id }).update(changes);
  if (!updated) throw new HttpError(404, 'Pesanan tidak ditemukan.', 'ORDER_NOT_FOUND');
  await writeActivity(getSessionUser(response), 'Mengubah detail pesanan', `${updated.orderNumber} diperbarui.`, 'order');
  response.json({ message: 'Detail pesanan diperbarui.', data: updated });
});

ordersRouter.patch('/:id/status', requireRoles('CASHIER', 'WAITER'), async (request, response) => {
  const id = z.coerce.number().int().positive().parse(request.params.id);
  const input = z.object({ status: z.enum(['NEW', 'WAITING_PAYMENT', 'WAITING', 'IN_PROGRESS', 'READY', 'SERVED']), note: z.string().trim().max(200).optional() }).parse(request.body);
  const order = await db.orm.public.Order.first({ id });
  if (!order) throw new HttpError(404, 'Pesanan tidak ditemukan.', 'ORDER_NOT_FOUND');
  if (order.status === 'CANCELLED') throw new HttpError(409, 'Pesanan yang dibatalkan tidak dapat diproses lagi.', 'ORDER_CLOSED');
  if (input.status === 'NEW' && order.status === 'SERVED') throw new HttpError(409, 'Pesanan yang sudah selesai tidak dapat dikembalikan ke tahap awal.', 'ORDER_ALREADY_SERVED');
  if (['WAITING', 'IN_PROGRESS', 'READY', 'SERVED'].includes(input.status) && order.paymentStatus !== 'PAID') throw new HttpError(409, 'Pembayaran harus lunas sebelum status proses order diubah.', 'PAYMENT_REQUIRED');
  if (input.status === 'WAITING_PAYMENT' && order.paymentStatus === 'PAID') throw new HttpError(409, 'Order yang sudah lunas tidak bisa kembali ke status menunggu pembayaran.', 'ORDER_ALREADY_PAID');
  if (input.status === 'SERVED' && order.paymentStatus !== 'PAID') throw new HttpError(409, 'Verifikasi pembayaran sebelum menyelesaikan pesanan.', 'PAYMENT_REQUIRED');
  if (input.status === 'READY') {
    const items = await db.orm.public.OrderItem.where({ orderId: id }).all();
    const activeItems = items.filter((item) => item.status !== 'CANCELLED');
    if (!activeItems.length || !activeItems.every((item) => item.status === 'READY')) {
      throw new HttpError(409, 'Semua Checklist Ready harus dicentang sebelum order siap.', 'ITEMS_NOT_READY');
    }
  }
  if (input.status === 'SERVED' && order.status !== 'READY') throw new HttpError(409, 'Order harus siap sebelum ditandai selesai.', 'INVALID_WORKFLOW');
  const updated = await db.orm.public.Order.where({ id }).update({ status: input.status });
  const actor = getSessionUser(response);
  await db.orm.public.OrderStatusHistory.create({ orderId: id, status: input.status, actorName: actor.fullName, note: input.note ?? null });
  await writeActivity(actor, 'Mengubah status pesanan', `${order.orderNumber}: ${input.status}.`, 'order');
  await notifyRoles(['BARISTA', 'KITCHEN'], 'Status pesanan berubah', `${order.orderNumber} · ${input.status}.`, 'order');
  response.json({ message: 'Status pesanan diperbarui.', data: updated });
});

ordersRouter.delete('/:id', requireRoles('CASHIER', 'WAITER'), async (request, response) => {
  const id = z.coerce.number().int().positive().parse(request.params.id);
  const order = await db.orm.public.Order.first({ id });
  if (!order) throw new HttpError(404, 'Pesanan tidak ditemukan.', 'ORDER_NOT_FOUND');
  if (order.status === 'CANCELLED') throw new HttpError(409, 'Pesanan sudah dibatalkan.', 'ORDER_CLOSED');
  if (order.status === 'SERVED') throw new HttpError(409, 'Pesanan selesai tidak dapat dibatalkan dari daftar aktif.', 'ORDER_ALREADY_SERVED');
  const updated = await db.orm.public.Order.where({ id }).update({ status: 'CANCELLED' });
  const orderItems = await db.orm.public.OrderItem.where({ orderId: id }).all();
  for (const item of orderItems) {
    const menu = await db.orm.public.MenuItem.first({ id: item.menuItemId });
    if (menu?.stockQuantity !== null && menu?.stockQuantity !== undefined) await db.orm.public.MenuItem.where({ id: menu.id }).update({ stockQuantity: menu.stockQuantity + item.quantity });
  }
  const actor = getSessionUser(response);
  await db.orm.public.OrderStatusHistory.create({ orderId: id, status: 'CANCELLED', actorName: actor.fullName, note: 'Pesanan dibatalkan.' });
  await writeActivity(actor, 'Membatalkan pesanan', order.orderNumber, 'order');
  response.json({ message: 'Pesanan dibatalkan.', data: updated });
});

ordersRouter.post('/:id/ready', requireRoles('BARISTA', 'KITCHEN'), async (request, response) => {
  const id = z.coerce.number().int().positive().parse(request.params.id);
  const user = getSessionUser(response);
  const order = await db.orm.public.Order.first({ id });
  if (!order) throw new HttpError(404, 'Pesanan tidak ditemukan.', 'ORDER_NOT_FOUND');
  if (order.paymentStatus !== 'PAID') throw new HttpError(409, 'Pembayaran harus lunas sebelum order siap.', 'PAYMENT_REQUIRED');
  if (['CANCELLED', 'SERVED'].includes(order.status)) throw new HttpError(409, 'Order ini sudah ditutup.', 'ORDER_CLOSED');

  const items = await db.orm.public.OrderItem.where({ orderId: id }).all();
  const activeItems = items.filter((item) => item.status !== 'CANCELLED');
  if (!activeItems.length || !activeItems.every((item) => item.status === 'READY')) {
    throw new HttpError(409, 'Centang Checklist Ready untuk semua menu sebelum menyelesaikan order.', 'ITEMS_NOT_READY');
  }
  if (order.status !== 'READY') {
    const updated = await db.orm.public.Order.where({ id }).update({ status: 'READY' });
    await db.orm.public.OrderStatusHistory.create({ orderId: id, status: 'READY', actorName: user.fullName, note: 'Semua menu sudah dicentang siap.' });
    await writeActivity(user, 'Menandai order siap disajikan', order.orderNumber, 'order');
    await notifyRoles(['CASHIER', 'WAITER'], 'Pesanan siap disajikan', order.orderNumber + ' sudah siap.', 'order');
    response.json({ message: 'Order siap disajikan.', data: updated });
    return;
  }
  response.json({ message: 'Order ini sudah siap disajikan.', data: order });
});

ordersRouter.patch(
  '/:orderId/items/:itemId/status',
  requireRoles('BARISTA', 'KITCHEN'),
  async (request, response) => {
    const orderId = z.coerce.number().int().positive().parse(request.params.orderId);
    const itemId = z.coerce.number().int().positive().parse(request.params.itemId);
    const { status } = z.object({ status: z.enum(['MAKING', 'READY']) }).parse(request.body);
    const user = getSessionUser(response);
    const item = await db.orm.public.OrderItem.first({ id: itemId, orderId });
    if (!item) throw new HttpError(404, 'Item pesanan tidak ditemukan.', 'ORDER_ITEM_NOT_FOUND');
    const order = await db.orm.public.Order.first({ id: orderId });
    if (!order) throw new HttpError(404, 'Pesanan tidak ditemukan.', 'ORDER_NOT_FOUND');
    if (order.paymentStatus !== 'PAID') throw new HttpError(403, 'Workspace hanya menampilkan order dengan pembayaran terverifikasi.', 'PAYMENT_REQUIRED');
    if (['CANCELLED', 'READY', 'SERVED'].includes(order.status)) throw new HttpError(409, 'Order ini sudah ditutup untuk proses produksi.', 'ORDER_CLOSED');
    const requiredStation = user.role === 'BARISTA' ? 'BAR' : 'KITCHEN';
    if (item.station !== requiredStation) throw new HttpError(403, 'Item ini ditangani stasiun ' + item.station + '.', 'WRONG_STATION');
    if (item.status === 'CANCELLED' || item.status === 'SERVED') throw new HttpError(409, 'Item ini sudah ditutup.', 'ITEM_CLOSED');
    if (status === 'READY' && item.status !== 'MAKING' && item.status !== 'READY') {
      throw new HttpError(409, 'Klik On Process sebelum Checklist Ready.', 'INVALID_WORKFLOW');
    }
    if (status === 'MAKING' && item.status === 'WAITING' && order.status === 'READY') {
      throw new HttpError(409, 'Order ini sudah dinyatakan siap.', 'ORDER_CLOSED');
    }

    const updatedItem = await db.orm.public.OrderItem.where({ id: itemId, orderId }).update({ status });
    const previousStatus = order.status;
    const orderStatus = 'IN_PROGRESS';
    await db.orm.public.Order.where({ id: orderId }).update({ status: orderStatus });
    if (previousStatus !== orderStatus) {
      await db.orm.public.OrderStatusHistory.create({ orderId, status: orderStatus, actorName: user.fullName, note: 'Produksi dimulai pada ' + item.station + ': ' + item.menuName + '.' });
      await writeActivity(user, 'Memperbarui antrean', order.orderNumber + ': ' + orderStatus + ' · ' + item.menuName + '.', 'order');
    }
    response.json({ message: 'Checklist item tersimpan bersama untuk semua staf.', data: updatedItem, orderStatus });
  },
);
ordersRouter.post('/:id/verify-payment', requireRoles('CASHIER', 'WAITER'), async (request, response) => {
  const id = z.coerce.number().int().positive().parse(request.params.id);
  const order = await db.orm.public.Order.include('payments').first({ id });
  if (!order) throw new HttpError(404, 'Pesanan tidak ditemukan.', 'ORDER_NOT_FOUND');
  if (order.status === 'CANCELLED') throw new HttpError(409, 'Pesanan yang dibatalkan tidak bisa dibayar.', 'ORDER_CLOSED');
  if (order.paymentStatus === 'PAID') throw new HttpError(409, 'Pembayaran pesanan ini sudah lunas.', 'ALREADY_PAID');
  const paid = order.payments.reduce((sum, payment) => sum + payment.amount, 0);
  const remaining = order.total - paid;
  if (remaining > 0) await db.orm.public.Payment.create({ orderId: id, method: order.paymentProofUrl ? 'QRIS' : 'CASH', amount: remaining });
  await db.orm.public.Order.where({ id }).update({ paymentStatus: 'PAID' });
  const actor = getSessionUser(response);
  if (order.status === 'NEW' || order.status === 'WAITING_PAYMENT') {
    await db.orm.public.Order.where({ id }).update({ status: 'WAITING' });
    await db.orm.public.OrderStatusHistory.create({ orderId: id, status: 'WAITING', actorName: actor.fullName, note: 'Pembayaran terverifikasi.' });
  }
  await writeActivity(actor, 'Memverifikasi pembayaran', `${order.orderNumber} · Rp ${remaining.toLocaleString('id-ID')}.`, 'order');
  await notifyRoles(['BARISTA', 'KITCHEN'], 'Pembayaran terverifikasi', `${order.orderNumber} masuk antrean produksi.`, 'payment');
  response.json({ message: 'Pembayaran diverifikasi dan ditandai lunas.', data: { orderId: id, amount: remaining, paymentStatus: 'PAID' } });
});

ordersRouter.post('/:id/payments', requireRoles('CASHIER', 'WAITER'), async (request, response) => {
  const id = z.coerce.number().int().positive().parse(request.params.id);
  const input = z.object({
    method: z.enum(['CASH', 'QRIS', 'DEBIT', 'CREDIT', 'E_WALLET']),
    amount: z.coerce.number().int().positive('Jumlah pembayaran harus lebih dari nol.'),
  }).parse(request.body);

  const result = await db.transaction(async (transaction) => {
    const order = await transaction.orm.public.Order.include('payments').first({ id });
    if (!order) throw new HttpError(404, 'Pesanan tidak ditemukan.', 'ORDER_NOT_FOUND');
    if (order.paymentStatus === 'PAID' || order.status === 'CANCELLED') {
      throw new HttpError(409, 'Pesanan ini sudah dibayar atau dibatalkan.', 'ORDER_CLOSED');
    }

    const paidBefore = order.payments.reduce((sum, payment) => sum + payment.amount, 0);
    const remaining = order.total - paidBefore;
    if (input.amount > remaining) {
      throw new HttpError(400, `Pembayaran melebihi sisa tagihan Rp ${remaining.toLocaleString('id-ID')}.`, 'PAYMENT_TOO_LARGE');
    }

    const payment = await transaction.orm.public.Payment.create({
      orderId: order.id,
      method: input.method,
      amount: input.amount,
    });
    const paidNow = paidBefore + input.amount;
    const isPaid = paidNow >= order.total;

    await transaction.orm.public.Order.where({ id: order.id }).update({ paymentStatus: isPaid ? 'PAID' : 'PARTIAL' });
    return { payment, paid: paidNow, remaining: order.total - paidNow, isPaid };
  });

  const actor = getSessionUser(response);
  const paidOrder = await db.orm.public.Order.first({ id });
  if (result.isPaid && paidOrder && ['NEW', 'WAITING_PAYMENT'].includes(paidOrder.status)) {
    await db.orm.public.Order.where({ id }).update({ status: 'WAITING' });
    await db.orm.public.OrderStatusHistory.create({ orderId: id, status: 'WAITING', actorName: actor.fullName, note: 'Pembayaran lunas.' });
    await notifyRoles(['BARISTA', 'KITCHEN'], 'Order siap diproses', `${paidOrder.orderNumber} telah lunas.`, 'payment');
  }
  await writeActivity(actor, 'Mencatat pembayaran', `Order #${id} · Rp ${input.amount.toLocaleString('id-ID')}.`, 'order');

  response.status(201).json({ message: result.isPaid ? 'Pembayaran lunas.' : 'Pembayaran sebagian berhasil dicatat.', data: result });
});
