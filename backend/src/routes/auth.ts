import { Router, type Response } from 'express';
import { createRemoteJWKSet, jwtVerify, SignJWT } from 'jose';
import { compare, hash } from 'bcryptjs';
import { z } from 'zod';
import { db } from '../lib/db.js';
import { env, isJwtConfigured } from '../config/env.js';
import { getSessionUser, requireAuth, requireJwtSecret } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';
import { writeActivity } from '../lib/audit.js';

export const authRouter = Router();

const ROOT_OWNER_EMAIL = 'kamalorangasik@gmail.com';
const ROOT_OWNER_NAME = 'Joseph Sterling';
const googleJwks = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

const staffSchema = z.object({
  fullName: z.string().trim().min(2, 'Nama minimal 2 huruf.').max(80),
  username: z.string().trim().min(3, 'ID akun minimal 3 karakter.').max(40).regex(/^[a-zA-Z0-9._-]+$/, 'ID akun hanya boleh memakai huruf, angka, titik, garis, dan underscore.').transform((value) => value.toLowerCase()),
  email: z.string().trim().email('Format email belum benar.').max(120).transform((value) => value.toLowerCase()),
  password: z.string().min(12, 'Password minimal 12 karakter.').max(72),
  role: z.enum(['CASHIER', 'WAITER', 'BARISTA', 'KITCHEN', 'TV']),
  shift: z.string().trim().min(1).max(40).default('Pagi'),
});

const loginSchema = z.object({
  identifier: z.string().trim().min(3, 'Masukkan email atau ID akun.').max(120).transform((value) => value.toLowerCase()),
  password: z.string().min(1, 'Password harus diisi.').max(72),
});

let initialSetupIsRunning = false;

async function createSession(user: { id: number; email: string; role: string }) {
  if (!isJwtConfigured()) throw new HttpError(503, 'Isi JWT_SECRET di backend/.env sebelum login.', 'JWT_NOT_CONFIGURED');
  const key = new TextEncoder().encode(env.JWT_SECRET);
  return new SignJWT({ role: user.role })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(user.id))
    .setIssuedAt()
    .setExpirationTime('8h')
    .sign(key);
}

function setSessionCookie(response: Response, token: string) {
  const secure = env.NODE_ENV === 'production' ? '; Secure' : '';
  response.append('Set-Cookie', 'cafepro_x_session=' + encodeURIComponent(token) + '; HttpOnly; Path=/api; SameSite=Lax; Max-Age=28800' + secure);
  response.setHeader('Cache-Control', 'no-store');
}

function safeUser(user: Awaited<ReturnType<typeof db.orm.public.User.create>>) {
  return {
    id: user.id, fullName: user.fullName, email: user.email, role: user.role,
    isRootOwner: user.isRootOwner, approvalStatus: user.approvalStatus, shift: user.shift,
    username: user.username, avatarUrl: user.avatarUrl, theme: user.theme,
  };
}

async function createStaffAccount(input: z.infer<typeof staffSchema>) {
  const existingEmail = await db.orm.public.User.first({ email: input.email });
  if (existingEmail) throw new HttpError(409, 'Email ini sudah terdaftar.', 'EMAIL_TAKEN');
  const existingUsername = await db.orm.public.User.first({ username: input.username });
  if (existingUsername) throw new HttpError(409, 'ID akun ini sudah dipakai.', 'USERNAME_TAKEN');
  return db.orm.public.User.create({
    fullName: input.fullName,
    username: input.username,
    email: input.email,
    passwordHash: await hash(input.password, 12),
    role: input.role,
    shift: input.shift,
    isActive: false,
    approvalStatus: 'PENDING',
    isRootOwner: false,
  });
}

authRouter.get('/setup-status', async (_request, response) => {
  const users = await db.orm.public.User.limit(1).all();
  response.json({ needsInitialSetup: users.length === 0 });
});

authRouter.post('/setup-staff', requireJwtSecret, async (request, response) => {
  if (initialSetupIsRunning) throw new HttpError(409, 'Setup akun pertama sedang diproses. Coba lagi sebentar.', 'SETUP_IN_PROGRESS');
  initialSetupIsRunning = true;
  try {
    const input = staffSchema.parse(request.body);
    const existingUsers = await db.orm.public.User.limit(1).all();
    if (existingUsers.length > 0) throw new HttpError(409, 'Akun staf sudah dibuat. Silakan login.', 'INITIAL_ACCOUNT_EXISTS');
    if (input.email !== ROOT_OWNER_EMAIL || input.fullName !== ROOT_OWNER_NAME || input.role !== 'CASHIER') {
      throw new HttpError(403, 'Setup pertama hanya dapat membuat akun tetap Joseph Sterling dengan role Cashier.', 'ROOT_OWNER_BOOTSTRAP_ONLY');
    }
    const user = await db.orm.public.User.create({
      fullName: ROOT_OWNER_NAME,
      username: input.username,
      email: ROOT_OWNER_EMAIL,
      passwordHash: await hash(input.password, 12),
      role: 'CASHIER',
      shift: input.shift,
      isActive: true,
      approvalStatus: 'ACTIVE',
      isRootOwner: true,
    });
    const token = await createSession(user);
    setSessionCookie(response, token);
    await writeActivity(null, 'Membuat akun staf pertama', user.fullName + ' (' + user.role + ').', 'user');
    response.status(201).json({ message: 'Akun staf berhasil dibuat.', user: safeUser(user) });
  } finally {
    initialSetupIsRunning = false;
  }
});

authRouter.post('/login', requireJwtSecret, async (request, response) => {
  const input = loginSchema.parse(request.body);
  const user = input.identifier.includes('@')
    ? await db.orm.public.User.first({ email: input.identifier })
    : await db.orm.public.User.first({ username: input.identifier });
  if (!user || !(await compare(input.password, user.passwordHash))) throw new HttpError(401, 'Email atau password belum cocok.', 'INVALID_CREDENTIALS');
  if (!['CASHIER', 'WAITER', 'BARISTA', 'KITCHEN', 'TV'].includes(user.role)) throw new HttpError(403, 'Role akun ini tidak tersedia di CafePro.', 'ROLE_NOT_SUPPORTED');
  if (user.approvalStatus === 'PENDING_EMAIL' || user.approvalStatus === 'PENDING') throw new HttpError(403, 'Akun menunggu persetujuan Owner sebelum bisa login.', 'OWNER_APPROVAL_PENDING');
  if (user.approvalStatus === 'REJECTED') throw new HttpError(403, 'Pendaftaran akun ditolak. Hubungi Owner kafe bila perlu.', 'REGISTRATION_REJECTED');
  if (!user.isActive || user.approvalStatus !== 'ACTIVE') throw new HttpError(403, 'Akun sedang nonaktif.', 'ACCOUNT_DISABLED');
  const token = await createSession(user);
  setSessionCookie(response, token);
  response.json({ message: 'Login berhasil.', user: safeUser(user) });
});

authRouter.post('/register', requireJwtSecret, async (request, response) => {
  const input = staffSchema.parse(request.body);
  const user = await createStaffAccount(input);
  await writeActivity(null, 'Mendaftar akun staf', user.fullName + ' mendaftar sebagai ' + user.role + '; menunggu persetujuan Owner.', 'user');
  response.status(201).json({ message: 'Pendaftaran berhasil. Akun menunggu persetujuan Owner sebelum bisa login.', user: safeUser(user) });
});

authRouter.post('/google', requireJwtSecret, async (request, response) => {
  if (!env.GOOGLE_CLIENT_ID) throw new HttpError(503, 'Google OAuth belum dikonfigurasi. Isi GOOGLE_CLIENT_ID di backend/.env.', 'GOOGLE_OAUTH_NOT_CONFIGURED');
  const { credential } = z.object({ credential: z.string().min(20).max(5000) }).parse(request.body);
  let email: string;
  let emailVerified: boolean;
  try {
    const { payload } = await jwtVerify(credential, googleJwks, {
      issuer: ['accounts.google.com', 'https://accounts.google.com'],
      audience: env.GOOGLE_CLIENT_ID,
      algorithms: ['RS256'],
    });
    email = typeof payload.email === 'string' ? payload.email.toLowerCase() : '';
    emailVerified = payload.email_verified === true || payload.email_verified === 'true';
  } catch {
    throw new HttpError(401, 'Token Google tidak valid. Silakan coba login kembali.', 'INVALID_GOOGLE_CREDENTIAL');
  }
  if (!email || !emailVerified) throw new HttpError(401, 'Google belum memverifikasi email akun ini.', 'GOOGLE_EMAIL_UNVERIFIED');
  const user = await db.orm.public.User.first({ email });
  if (!user) throw new HttpError(403, 'Email Google ini belum terdaftar. Daftar sebagai staf terlebih dahulu.', 'GOOGLE_ACCOUNT_NOT_REGISTERED');
  if (user.approvalStatus === 'PENDING_EMAIL' || user.approvalStatus === 'PENDING') throw new HttpError(403, 'Akun menunggu persetujuan Owner sebelum bisa login.', 'OWNER_APPROVAL_PENDING');
  if (!user.isActive || user.approvalStatus !== 'ACTIVE') throw new HttpError(403, 'Akun sedang nonaktif.', 'ACCOUNT_DISABLED');
  if (!['CASHIER', 'WAITER', 'BARISTA', 'KITCHEN', 'TV'].includes(user.role)) throw new HttpError(403, 'Role akun ini tidak tersedia di CafePro.', 'ROLE_NOT_SUPPORTED');
  const session = await createSession(user);
  setSessionCookie(response, session);
  response.json({ message: 'Login Google berhasil.', user: safeUser(user) });
});

authRouter.post('/logout', (_request, response) => {
  const secure = env.NODE_ENV === 'production' ? '; Secure' : '';
  response.append('Set-Cookie', 'cafepro_x_session=; HttpOnly; Path=/api; SameSite=Lax; Max-Age=0' + secure);
  response.setHeader('Cache-Control', 'no-store');
  response.json({ message: 'Sudah logout.' });
});

authRouter.get('/me', requireJwtSecret, requireAuth, (_request, response) => {
  response.json({ user: getSessionUser(response) });
});
