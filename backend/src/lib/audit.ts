import { db } from './db.js';
import type { SessionUser, UserRole } from '../middleware/auth.js';

export async function writeActivity(
  actor: SessionUser | null,
  action: string,
  details: string,
  category = 'order',
) {
  await db.orm.public.ActivityLog.create({
    actorId: actor?.id ?? null,
    actorName: actor?.fullName ?? 'Pelanggan',
    actorRole: actor?.role ?? 'GUEST',
    action,
    details,
    category,
  });
}

export async function notifyRoles(
  roles: UserRole[],
  title: string,
  message: string,
  type = 'order',
) {
  const recipients = await db.orm.public.User.where((user) => user.role.in(roles)).all();
  const activeRecipients = recipients.filter((user) => user.isActive && user.approvalStatus === 'ACTIVE');
  if (!activeRecipients.length) return;
  await db.orm.public.Notification.createAll(activeRecipients.map((user) => ({ userId: user.id, title, message, type, isRead: false })));
}
