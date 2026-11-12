import { Router } from 'express';
import { compare, hash } from 'bcryptjs';
import { z } from 'zod';
import { db } from '../lib/db.js';
import { writeActivity } from '../lib/audit.js';
import { getSessionUser, requireRoles } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';

export const usersRouter = Router();

const staffRole = z.enum(['CASHIER', 'BARISTA', 'TV']);
const username = z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9._-]+$/).transform((value) => value.toLowerCase());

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

usersRouter.get('/baristas', requireRoles('OWNER', 'CASHIER'), async (_request, response) => {
  const users = await db.orm.public.User.where({ role: 'BARISTA' }).orderBy((user) => user.fullName.asc()).all();
  response.json({ data: users.filter((user) => user.isActive && user.approvalStatus === 'ACTIVE').map(({ id, fullName, shift }) => ({ id, fullName, shift })) });
});

usersRouter.get('/', requireRoles('OWNER'), async (_request, response) => {
  const users = await db.orm.public.User.orderBy((user) => user.fullName.asc()).all();
  response.json({ data: users.map(({ passwordHash: _passwordHash, ...user }) => user) });
});

usersRouter.post('/', requireRoles('OWNER'), async (request, response) => {
  const input = z.object({
    fullName: z.string().trim().min(2).max(80),
    username,
    email: z.string().trim().email().max(120).transform((value) => value.toLowerCase()),
    password: z.string().min(12).max(72),
    role: staffRole,
    shift: z.string().trim().min(1).max(40).default('Pagi'),
  }).parse(request.body);
  const existingEmail = await db.orm.public.User.first({ email: input.email });
  if (existingEmail) throw new HttpError(409, 'Email sudah digunakan.', 'EMAIL_TAKEN');
  const existingUsername = await db.orm.public.User.first({ username: input.username });
  if (existingUsername) throw new HttpError(409, 'ID akun sudah dipakai.', 'USERNAME_TAKEN');
  const user = await db.orm.public.User.create({
    fullName: input.fullName,
    username: input.username,
    email: input.email,
    passwordHash: await hash(input.password, 12),
    role: input.role,
    shift: input.shift,
    isActive: true,
    approvalStatus: 'ACTIVE',
    isRootOwner: false,
  });
  const { passwordHash: _passwordHash, ...safeUser } = user;
  await writeActivity(getSessionUser(response), 'Membuat akun staf', `${user.fullName} (${user.role}) ditambahkan langsung oleh Owner.`, 'user');
  response.status(201).json({ message: 'Akun staf berhasil dibuat.', data: safeUser });
});

usersRouter.patch('/:id/approval', requireRoles('OWNER'), async (request, response) => {
  const id = z.coerce.number().int().positive().parse(request.params.id);
  const input = z.object({ decision: z.enum(['APPROVE', 'REJECT']) }).parse(request.body);
  const target = await db.orm.public.User.first({ id });
  if (!target) throw new HttpError(404, 'Akun tidak ditemukan.', 'USER_NOT_FOUND');
  if (target.isRootOwner) throw new HttpError(403, 'Akun Owner utama dilindungi.', 'ROOT_OWNER_PROTECTED');
  const isApproved = input.decision === 'APPROVE';
  const updated = await db.orm.public.User.where({ id }).update({
    approvalStatus: isApproved ? 'ACTIVE' : 'REJECTED',
    isActive: isApproved,
  });
  await db.orm.public.Notification.create({ userId: target.id, title: isApproved ? 'Akun staf disetujui' : 'Pendaftaran ditolak', message: isApproved ? 'Akunmu aktif. Kamu sudah bisa login ke CafePro.' : 'Pendaftaran ditolak. Hubungi Owner kafe bila perlu.', type: 'user', isRead: false });
  await writeActivity(getSessionUser(response), isApproved ? 'Menyetujui akun staf' : 'Menolak pendaftaran staf', `${target.fullName} (${target.role}).`, 'user');
  const { passwordHash: _passwordHash, ...safeUser } = updated!;
  response.json({ message: isApproved ? 'Akun staf disetujui.' : 'Pendaftaran akun ditolak.', data: safeUser });
});

usersRouter.patch('/:id/access', requireRoles('OWNER'), async (request, response) => {
  const id = z.coerce.number().int().positive().parse(request.params.id);
  const input = z.object({
    role: staffRole.optional(),
    shift: z.string().trim().min(1).max(40).optional(),
    status: z.enum(['ACTIVE', 'DISABLED']).optional(),
  }).refine((data) => Object.keys(data).length > 0, 'Isi akses yang akan diubah.').parse(request.body);
  const actor = getSessionUser(response);
  const target = await db.orm.public.User.first({ id });
  if (!target) throw new HttpError(404, 'Akun tidak ditemukan.', 'USER_NOT_FOUND');
  if (target.isRootOwner) throw new HttpError(403, 'Akun Owner utama dilindungi.', 'ROOT_OWNER_PROTECTED');
  if (actor.id === id && input.status === 'DISABLED') throw new HttpError(400, 'Akun yang sedang dipakai tidak bisa dinonaktifkan.', 'CANNOT_DISABLE_SELF');
  const changes: Record<string, unknown> = {};
  if (input.role) changes['role'] = input.role;
  if (input.shift) changes['shift'] = input.shift;
  if (input.status) {
    changes['approvalStatus'] = input.status;
    changes['isActive'] = input.status === 'ACTIVE';
  }
  const updated = await db.orm.public.User.where({ id }).update(changes);
  await writeActivity(actor, 'Mengubah akses akun staf', `${target.fullName}: ${JSON.stringify(input)}.`, 'user');
  const { passwordHash: _passwordHash, ...safeUser } = updated!;
  response.json({ message: 'Akses akun diperbarui.', data: safeUser });
});

usersRouter.patch('/:id/password', requireRoles('OWNER'), async (request, response) => {
  const id = z.coerce.number().int().positive().parse(request.params.id);
  const { newPassword } = z.object({ newPassword: z.string().min(12, 'Password minimal 12 karakter.').max(72) }).parse(request.body);
  const target = await db.orm.public.User.first({ id });
  if (!target) throw new HttpError(404, 'Akun tidak ditemukan.', 'USER_NOT_FOUND');
  if (target.isRootOwner || target.role === 'OWNER') throw new HttpError(403, 'Password Owner tidak dapat direset melalui menu staf.', 'OWNER_ACCOUNT_PROTECTED');
  await db.orm.public.User.where({ id }).update({ passwordHash: await hash(newPassword, 12) });
  await writeActivity(getSessionUser(response), 'Mereset password akun staf', `${target.fullName} (${target.role}).`, 'user');
  response.json({ message: `Password ${target.fullName} berhasil direset.` });
});

usersRouter.delete('/:id', requireRoles('OWNER'), async (request, response) => {
  const id = z.coerce.number().int().positive().parse(request.params.id);
  const actor = getSessionUser(response);
  const target = await db.orm.public.User.first({ id });
  if (!target) throw new HttpError(404, 'Akun tidak ditemukan.', 'USER_NOT_FOUND');
  if (target.isRootOwner) throw new HttpError(403, 'Akun Owner utama tidak dapat dihapus.', 'ROOT_OWNER_PROTECTED');
  if (target.role === 'OWNER') throw new HttpError(403, 'Akun Owner lain tidak dapat dihapus dari pengelolaan staf.', 'OWNER_ACCOUNT_PROTECTED');
  if (target.id === actor.id) throw new HttpError(400, 'Akun yang sedang dipakai tidak bisa dihapus.', 'CANNOT_DELETE_SELF');
  await db.orm.public.User.where({ id }).delete();
  await writeActivity(actor, 'Menghapus akun staf', `${target.fullName} (${target.role}).`, 'user');
  response.json({ message: 'Akun staf dihapus.' });
});
