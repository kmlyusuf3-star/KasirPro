import { Router } from 'express';
import { z } from 'zod';
import { db } from '../lib/db.js';
import { getSessionUser } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';

export const notificationsRouter = Router();

notificationsRouter.get('/', async (_request, response) => {
  const user = getSessionUser(response);
  const notifications = await db.orm.public.Notification
    .where({ userId: user.id })
    .orderBy((item) => item.createdAt.desc())
    .limit(100)
    .all();
  response.json({ data: notifications, unreadCount: notifications.filter((item) => !item.isRead).length });
});

notificationsRouter.patch('/:id/read', async (request, response) => {
  const user = getSessionUser(response);
  const id = z.coerce.number().int().positive().parse(request.params.id);
  const updated = await db.orm.public.Notification.where({ id, userId: user.id }).update({ isRead: true });
  if (!updated) throw new HttpError(404, 'Notifikasi tidak ditemukan.', 'NOTIFICATION_NOT_FOUND');
  response.json({ message: 'Notifikasi ditandai sudah dibaca.', data: updated });
});

notificationsRouter.post('/read-all', async (_request, response) => {
  const user = getSessionUser(response);
  await db.orm.public.Notification.where({ userId: user.id, isRead: false }).update({ isRead: true });
  response.json({ message: 'Semua notifikasi ditandai sudah dibaca.' });
});
