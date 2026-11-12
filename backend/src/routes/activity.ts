import { Router } from 'express';
import { db } from '../lib/db.js';
import { requireRoles } from '../middleware/auth.js';

export const activityRouter = Router();

activityRouter.get('/', requireRoles('CASHIER', 'WAITER'), async (_request, response) => {
  const [logs, statusChanges, priceChanges] = await Promise.all([
    db.orm.public.ActivityLog.orderBy((log) => log.createdAt.desc()).limit(400).all(),
    db.orm.public.OrderStatusHistory.orderBy((item) => item.createdAt.desc()).limit(300).all(),
    db.orm.public.PriceHistory.orderBy((item) => item.createdAt.desc()).limit(300).all(),
  ]);
  response.json({ data: logs, statusChanges, priceChanges });
});
