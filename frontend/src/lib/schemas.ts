import { z } from 'zod';

export const loginSchema = z.object({
  identifier: z.string().trim().min(3, 'Masukkan email atau ID akun.'),
  password: z.string().min(1, 'Password harus diisi.').max(72),
});

export const menuFormSchema = z.object({
  name: z.string().trim().min(2, 'Nama menu minimal 2 huruf.').max(100),
  description: z.string().trim().max(500),
  price: z.coerce.number().int().positive('Harga harus angka bulat lebih dari 0.'),
  categoryId: z.coerce.number().int().positive('Pilih kategori menu.'),
  station: z.enum(['BAR', 'KITCHEN']),
  imageUrl: z.string().optional().default(''),
  isAvailable: z.boolean().default(true),
  isBundle: z.boolean().default(false),
  stockQuantity: z.coerce.number().int().min(0).nullable().optional(),
  unitLabel: z.string().trim().min(1).max(20).default('porsi'),
  components: z.array(z.object({ menuItemId: z.coerce.number().int().positive(), quantity: z.coerce.number().int().min(1).max(50) })).default([]),
  priceChangeReason: z.string().optional().default(''),
});

export const categoryFormSchema = z.object({
  name: z.string().trim().min(2, 'Nama kategori minimal 2 huruf.').max(60),
});

export const newStaffSchema = z.object({
  fullName: z.string().trim().min(2, 'Nama minimal 2 huruf.').max(80),
  username: z.string().trim().min(3, 'ID akun minimal 3 karakter.').max(40).regex(/^[a-zA-Z0-9._-]+$/),
  email: z.string().trim().email('Format email belum benar.'),
  password: z.string().min(12, 'Password minimal 12 karakter.').max(72),
  role: z.enum(['CASHIER', 'WAITER', 'BARISTA', 'KITCHEN', 'TV']),
  shift: z.string().trim().min(1).max(40),
});
