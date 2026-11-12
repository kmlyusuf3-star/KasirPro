import { Router } from 'express';
import { db } from '../lib/db.js';
import { requireRoles } from '../middleware/auth.js';

export const dashboardRouter = Router();

dashboardRouter.get('/summary', requireRoles('CASHIER', 'WAITER'), async (_request, response) => {
  const orders = await db.orm.public.Order.include('items').orderBy((order) => order.createdAt.desc()).limit(500).all();

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const recentOrders = orders.filter((order) => new Date(String(order.createdAt)) >= startOfToday);
  const paidOrdersToday = recentOrders.filter((order) => order.paymentStatus === 'PAID');
  const bestSellers = new Map<string, number>();
  for (const order of paidOrdersToday) {
    for (const item of order.items) {
      bestSellers.set(item.menuName, (bestSellers.get(item.menuName) ?? 0) + item.quantity);
    }
  }

  const salesByDay = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(startOfToday);
    day.setDate(startOfToday.getDate() - (6 - index));
    const nextDay = new Date(day);
    nextDay.setDate(day.getDate() + 1);
    const total = orders
      .filter((order) => {
        const createdAt = new Date(String(order.createdAt));
        return order.paymentStatus === 'PAID' && createdAt >= day && createdAt < nextDay;
      })
      .reduce((sum, order) => sum + order.total, 0);
    return {
      label: new Intl.DateTimeFormat('id-ID', { weekday: 'short' }).format(day),
      total,
    };
  });

  response.json({
    data: {
      revenueToday: paidOrdersToday.reduce((sum, order) => sum + order.total, 0),
      transactionsToday: recentOrders.filter((order) => order.status !== 'CANCELLED').length,
      customersToday: new Set(recentOrders.map((order) => order.customerName).filter(Boolean)).size,
      bestSeller: [...bestSellers.entries()].sort((a, b) => b[1] - a[1])[0] ?? null,
      waitingOrders: orders.filter((order) => order.status !== 'CANCELLED' && order.items.some((item) => ['WAITING', 'MAKING'].includes(item.status))).length,
      salesByDay,
    },
  });
});

dashboardRouter.get('/reports', requireRoles('CASHIER', 'WAITER'), async (_request, response) => {
  const [orders, staff] = await Promise.all([
    db.orm.public.Order.include('items').orderBy((order) => order.createdAt.desc()).limit(1000).all(),
    db.orm.public.User.orderBy((user) => user.fullName.asc()).all(),
  ]);
  const paidOrders = orders.filter((order) => order.paymentStatus === 'PAID');
  const bestSeller = new Map<string, number>();
  const stations = new Map<string, { total: number; ready: number; active: number }>();
  for (const order of orders) {
    for (const item of order.items) {
      bestSeller.set(item.menuName, (bestSeller.get(item.menuName) ?? 0) + item.quantity);
      const station = stations.get(item.station) ?? { total: 0, ready: 0, active: 0 };
      station.total += item.quantity;
      if (item.status === 'READY' || item.status === 'SERVED') station.ready += item.quantity;
      if (item.status === 'MAKING') station.active += item.quantity;
      stations.set(item.station, station);
    }
  }
  response.json({ data: {
    revenue: paidOrders.reduce((sum, order) => sum + order.total, 0),
    orderCount: orders.filter((order) => order.status !== 'CANCELLED').length,
    paidOrderCount: paidOrders.length,
    averageOrderValue: paidOrders.length ? Math.round(paidOrders.reduce((sum, order) => sum + order.total, 0) / paidOrders.length) : 0,
    bestSellers: [...bestSeller.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, quantity]) => ({ name, quantity })),
    stations: [...stations.entries()].map(([station, stats]) => ({ station, ...stats })),
    staff: staff.filter((user) => ['BARISTA', 'CASHIER'].includes(user.role) && user.approvalStatus === 'ACTIVE').map((user) => ({
      id: user.id, fullName: user.fullName, role: user.role, shift: user.shift,
      ordersCompleted: user.role === 'BARISTA'
        ? orders.filter((order) => order.assignedBaristaId === user.id && order.status === 'SERVED').length
        : 0,
    })),
    statuses: ['NEW', 'WAITING_PAYMENT', 'WAITING', 'IN_PROGRESS', 'READY', 'SERVED'].map((status) => ({ status, count: orders.filter((order) => order.status === status).length })),
  } });
});
