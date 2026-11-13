import { Router } from 'express';
import { compare, hash } from 'bcryptjs';
import { z } from 'zod';
import { db } from '../lib/db.js';
import { writeActivity } from '../lib/audit.js';
import { getSessionUser, requireRoles, requireRootOwner } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';

export const usersRouter = Router();
const username = z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9._-]+$/).transform((value) => value.toLowerCase());
const managedStaffSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120).transform((value) => value.toLowerCase()),
  username: z.preprocess((value) => typeof value === 'string' && value.trim() === '' ? null : value, username.nullable()),
  role: z.enum(['WAITER', 'BARISTA', 'TV']),
  shift: z.string().trim().min(1).max(40),
  newPassword: z.string().max(72).optional().refine((value) => !value || value.length >= 12, 'Password baru minimal 12 karakter.'),
});

function assertStaffIsManageable(target: { id: number; email: string; isRootOwner: boolean }, actorId: number) {
  if (target.isRootOwner || target.email.toLowerCase() === 'kamalorangasik@gmail.com' || target.id === actorId) {
    throw new HttpError(403, 'Akun Owner utama tidak dapat diedit, dinonaktifkan, atau dihapus.', 'ROOT_OWNER_PROTECTED');
  }
}

usersRouter.get('/me', async (_request, response) => {
  const session = getSessionUser(response);
  const user = await db.orm.public.User.first({ id: session.id });
  if (!user) throw new HttpError(404, 'Akun tidak ditemukan.', 'USER_NOT_FOUND');
  const { passwordHash: _passwordHash, ...safeUser } = user;
  response.json({ data: safeUser });
});

usersRouter.patch('/me', async (request, response) => {
  const session = getSessionUser(response);
  const input = z.object({
    fullName: z.string().trim().min(2).max(80).optional(),
    username: username.optional(),
    avatarUrl: z.string().max(500_000).nullable().optional(),
    theme: z.enum(['dark', 'light']).optional(),
  }).refine((data) => Object.keys(data).length > 0, 'Isi setidaknya satu pengaturan.').parse(request.body);
  if (session.isRootOwner && input.fullName !== undefined && input.fullName !== session.fullName) {
    throw new HttpError(403, 'Nama akun Owner tetap tidak dapat diubah.', 'ROOT_OWNER_IDENTITY_PROTECTED');
  }

  if (input.username) {
    const existing = await db.orm.public.User.first({ username: input.username });
    if (existing && existing.id !== session.id) throw new HttpError(409, 'ID akun sudah dipakai.', 'USERNAME_TAKEN');
  }
  const updated = await db.orm.public.User.where({ id: session.id }).update(input);
  if (!updated) throw new HttpError(404, 'Akun tidak ditemukan.', 'USER_NOT_FOUND');
  await writeActivity(session, 'Mengubah profil', 'Nama, ID, foto profil, atau tema akun diperbarui.', 'user');
  const { passwordHash: _passwordHash, ...safeUser } = updated;
  response.json({ message: 'Profil diperbarui.', data: safeUser });
});

usersRouter.patch('/me/password', async (request, response) => {
  const session = getSessionUser(response);
  const input = z.object({ currentPassword: z.string().min(1).max(72), newPassword: z.string().min(12).max(72) }).parse(request.body);
  const user = await db.orm.public.User.first({ id: session.id });
  if (!user || !(await compare(input.currentPassword, user.passwordHash))) throw new HttpError(400, 'Password saat ini belum cocok.', 'PASSWORD_MISMATCH');
  await db.orm.public.User.where({ id: session.id }).update({ passwordHash: await hash(input.newPassword, 12) });
  await writeActivity(session, 'Mengganti password', 'Password akun berhasil diganti.', 'user');
  response.json({ message: 'Password berhasil diganti. Sesi aktif tetap berlaku.' });
});

usersRouter.get('/baristas', requireRoles('WAITER'), async (_request, response) => {
  const users = await db.orm.public.User.where({ role: 'BARISTA' }).orderBy((user) => user.fullName.asc()).all();
  response.json({ data: users.filter((user) => user.isActive && user.approvalStatus === 'ACTIVE').map(({ id, fullName, shift }) => ({ id, fullName, shift })) });
});

usersRouter.get('/', requireRootOwner, async (_request, response) => {
  const users = await db.orm.public.User.orderBy((user) => user.createdAt.desc()).all();
  response.json({ data: users.map(({ passwordHash: _passwordHash, ...user }) => user) });
});

usersRouter.patch('/:id/approval', requireRootOwner, async (request, response) => {
  const id = z.coerce.number().int().positive().parse(request.params.id);
  const input = z.object({ decision: z.enum(['APPROVE', 'REJECT']) }).parse(request.body);
  const actor = getSessionUser(response);
  const target = await db.orm.public.User.first({ id });
  if (!target) throw new HttpError(404, 'Akun tidak ditemukan.', 'USER_NOT_FOUND');
  if (target.isRootOwner || target.email.toLowerCase() === 'kamalorangasik@gmail.com') throw new HttpError(403, 'Akun Owner utama dilindungi.', 'ROOT_OWNER_PROTECTED');
  if (!['PENDING', 'PENDING_EMAIL'].includes(target.approvalStatus)) throw new HttpError(409, 'Akun ini tidak sedang menunggu persetujuan Owner.', 'ACCOUNT_NOT_AWAITING_APPROVAL');

  const isApproved = input.decision === 'APPROVE';
  const updated = await db.orm.public.User.where({ id }).update({
    approvalStatus: isApproved ? 'ACTIVE' : 'REJECTED',
    isActive: isApproved,
  });
  await db.orm.public.Notification.create({ userId: target.id, title: isApproved ? 'Akun staf disetujui' : 'Pendaftaran ditolak', message: isApproved ? 'Akunmu aktif. Kamu sudah bisa login ke CafePro.' : 'Pendaftaran ditolak. Hubungi Owner kafe bila perlu.', type: 'user', isRead: false });
  await writeActivity(actor, isApproved ? 'Menyetujui akun staf' : 'Menolak pendaftaran staf', `${target.fullName} (${target.role}).`, 'user');
  if (!updated) throw new HttpError(500, 'Status akun belum berhasil diperbarui.', 'APPROVAL_UPDATE_FAILED');
  const { passwordHash: _passwordHash, ...safeUser } = updated;
  response.json({ message: isApproved ? 'Akun staf disetujui.' : 'Pendaftaran akun ditolak.', data: safeUser });
});

usersRouter.patch('/:id', requireRootOwner, async (request, response) => {
  const id = z.coerce.number().int().positive().parse(request.params.id);
  const input = managedStaffSchema.parse(request.body);
  const actor = getSessionUser(response);
  const target = await db.orm.public.User.first({ id });
  if (!target) throw new HttpError(404, 'Akun staf tidak ditemukan.', 'USER_NOT_FOUND');
  assertStaffIsManageable(target, actor.id);

  const existingEmail = await db.orm.public.User.first({ email: input.email });
  if (existingEmail && existingEmail.id !== id) throw new HttpError(409, 'Email ini sudah digunakan akun lain.', 'EMAIL_TAKEN');
  if (input.username) {
    const existingUsername = await db.orm.public.User.first({ username: input.username });
    if (existingUsername && existingUsername.id !== id) throw new HttpError(409, 'ID akun ini sudah digunakan akun lain.', 'USERNAME_TAKEN');
  }

  const { newPassword, ...profile } = input;
  const changes = newPassword ? { ...profile, passwordHash: await hash(newPassword, 12) } : profile;
  const updated = await db.orm.public.User.where({ id }).update(changes);
  if (!updated) throw new HttpError(404, 'Akun staf tidak ditemukan.', 'USER_NOT_FOUND');
  await writeActivity(actor, 'Mengedit akun staf', `${target.fullName} (${target.role}) diperbarui menjadi ${updated.fullName} (${updated.role}).`, 'user');
  const { passwordHash: _passwordHash, ...safeUser } = updated;
  response.json({ message: 'Akun staf diperbarui.', data: safeUser });
});

usersRouter.patch('/:id/active', requireRootOwner, async (request, response) => {
  const id = z.coerce.number().int().positive().parse(request.params.id);
  const { isActive } = z.object({ isActive: z.boolean() }).parse(request.body);
  const actor = getSessionUser(response);
  const target = await db.orm.public.User.first({ id });
  if (!target) throw new HttpError(404, 'Akun staf tidak ditemukan.', 'USER_NOT_FOUND');
  assertStaffIsManageable(target, actor.id);

  if (isActive && !['ACTIVE', 'DISABLED'].includes(target.approvalStatus)) {
    throw new HttpError(409, 'Akun pendaftar yang belum disetujui atau ditolak tidak dapat diaktifkan lewat menu ini.', 'ACCOUNT_NOT_APPROVED');
  }
  if (!isActive && !target.isActive) {
    throw new HttpError(409, 'Akun ini memang sudah nonaktif.', 'ACCOUNT_ALREADY_DISABLED');
  }

  const updated = await db.orm.public.User.where({ id }).update({
    isActive,
    approvalStatus: isActive ? 'ACTIVE' : 'DISABLED',
  });
  if (!updated) throw new HttpError(404, 'Akun staf tidak ditemukan.', 'USER_NOT_FOUND');
  await writeActivity(actor, isActive ? 'Mengaktifkan akun staf' : 'Menonaktifkan akun staf', `${target.fullName} (${target.role}).`, 'user');
  const { passwordHash: _passwordHash, ...safeUser } = updated;
  response.json({ message: isActive ? 'Akun staf diaktifkan.' : 'Akun staf dinonaktifkan.', data: safeUser });
});

usersRouter.delete('/:id', requireRootOwner, async (request, response) => {
  const id = z.coerce.number().int().positive().parse(request.params.id);
  const actor = getSessionUser(response);
  const target = await db.orm.public.User.first({ id });
  if (!target) throw new HttpError(404, 'Akun staf tidak ditemukan.', 'USER_NOT_FOUND');
  assertStaffIsManageable(target, actor.id);

  const deleted = await db.orm.public.User.where({ id }).delete();
  if (!deleted) throw new HttpError(404, 'Akun staf tidak ditemukan.', 'USER_NOT_FOUND');
  await writeActivity(actor, 'Menghapus akun staf', `${target.fullName} (${target.role}) dihapus.`, 'user');
  response.json({ message: 'Akun staf dihapus. Riwayat order tetap tersimpan.' });
});
