import type { RequestHandler } from 'express';
import { jwtVerify } from 'jose';
import { db } from '../lib/db.js';
import { env, isDatabaseConfigured, isJwtConfigured } from '../config/env.js';
import { HttpError } from './errors.js';

export const USER_ROLES = [
  'OWNER',
  'MANAGER',
  'CASHIER',
  'WAITER',
  'BARISTA',
  'KITCHEN',
  'INVENTORY',
  'TV',
] as const;
const SUPPORTED_APP_ROLES = ['CASHIER', 'WAITER', 'BARISTA', 'KITCHEN', 'TV'] as const;

export type UserRole = (typeof USER_ROLES)[number];

export interface SessionUser {
  id: number;
  email: string;
  fullName: string;
  role: UserRole;
  isRootOwner: boolean;
  approvalStatus: string;
  shift: string;
  username: string | null;
  avatarUrl: string | null;
  theme: string;
}

interface RequestLocals {
  user?: SessionUser;
}

export const requireDatabase: RequestHandler = (_request, _response, next) => {
  if (!isDatabaseConfigured()) {
    next(new HttpError(503, 'Database belum dikonfigurasi. Isi DATABASE_URL di backend/.env.', 'DATABASE_NOT_CONFIGURED'));
    return;
  }
  next();
};

export const requireJwtSecret: RequestHandler = (_request, _response, next) => {
  if (!isJwtConfigured()) {
    next(new HttpError(503, 'Kunci JWT belum dikonfigurasi. Isi JWT_SECRET di backend/.env.', 'JWT_NOT_CONFIGURED'));
    return;
  }
  next();
};

function readSessionCookie(cookieHeader: string | undefined): string | undefined {
  const sessionEntry = cookieHeader
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith('cafepro_x_session='));

  if (!sessionEntry) return undefined;
  return decodeURIComponent(sessionEntry.slice('cafepro_x_session='.length));
}

export const requireAuth: RequestHandler = async (request, response, next) => {
  if (!isJwtConfigured()) {
    next(new HttpError(503, 'Kunci JWT belum dikonfigurasi.', 'JWT_NOT_CONFIGURED'));
    return;
  }

  const token = readSessionCookie(request.headers.cookie);
  if (!token) {
    next(new HttpError(401, 'Silakan login dulu.', 'UNAUTHENTICATED'));
    return;
  }

  let userId: number;
  try {
    const secret = new TextEncoder().encode(env.JWT_SECRET);
    const { payload } = await jwtVerify(token, secret, { algorithms: ['HS256'] });
    userId = Number(payload.sub);
  } catch {
    next(new HttpError(401, 'Sesi login sudah tidak berlaku. Silakan login lagi.', 'INVALID_SESSION'));
    return;
  }

  if (!Number.isInteger(userId) || userId < 1) {
    next(new HttpError(401, 'Sesi login tidak valid. Silakan login lagi.', 'INVALID_SESSION'));
    return;
  }

  const user = await db.orm.public.User.first({ id: userId });
  if (!user || !user.isActive || user.approvalStatus !== 'ACTIVE') {
    next(new HttpError(401, 'Akun tidak aktif atau sesi sudah berakhir.', 'INVALID_SESSION'));
    return;
  }
  if (!(SUPPORTED_APP_ROLES as readonly string[]).includes(user.role)) {
    next(new HttpError(403, 'Role akun ini tidak tersedia di CafePro.', 'ROLE_NOT_SUPPORTED'));
    return;
  }

  (response.locals as RequestLocals).user = {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role as UserRole,
    isRootOwner: user.isRootOwner,
    approvalStatus: user.approvalStatus,
    shift: user.shift,
    username: user.username,
    avatarUrl: user.avatarUrl,
    theme: user.theme,
  };
  next();
};

export function getSessionUser(response: Parameters<RequestHandler>[1]): SessionUser {
  const user = (response.locals as RequestLocals).user;
  if (!user) throw new HttpError(401, 'Silakan login dulu.', 'UNAUTHENTICATED');
  return user;
}

export function requireRoles(...allowedRoles: UserRole[]): RequestHandler {
  return (_request, response, next) => {
    const user = (response.locals as RequestLocals).user;
    if (!user) {
      next(new HttpError(401, 'Silakan login dulu.', 'UNAUTHENTICATED'));
      return;
    }
    if (!allowedRoles.includes(user.role)) {
      next(new HttpError(403, 'Role akun lu belum punya izin untuk aksi ini.', 'FORBIDDEN'));
      return;
    }
    next();
  };
}

export const requireRootOwner: RequestHandler = (_request, response, next) => {
  const user = (response.locals as RequestLocals).user;
  if (!user) {
    next(new HttpError(401, 'Silakan login dulu.', 'UNAUTHENTICATED'));
    return;
  }
  if (!user.isRootOwner || user.role !== 'CASHIER' || user.email.toLowerCase() !== 'kamalorangasik@gmail.com') {
    next(new HttpError(403, 'Hanya akun Owner tetap yang dapat menyetujui pendaftaran staf.', 'ROOT_OWNER_ONLY'));
    return;
  }
  next();
};
