import { Router } from 'express';
import { z } from 'zod';
import { db } from '../lib/db.js';
import { writeActivity } from '../lib/audit.js';
import { getSessionUser, requireRoles } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';

export const menusRouter = Router();

const categorySchema = z.object({
  name: z.string().trim().min(2, 'Nama kategori minimal 2 huruf.').max(60),
  description: z.string().trim().max(240).optional().default(''),
});

const menuSchema = z.object({
  name: z.string().trim().min(2, 'Nama menu minimal 2 huruf.').max(100),
  description: z.string().trim().max(500).optional().default(''),
  price: z.coerce.number().int().positive('Harga harus angka bulat lebih dari 0.'),
  categoryId: z.coerce.number().int().positive('Pilih kategori menu.'),
  station: z.enum(['BAR', 'KITCHEN']).default('BAR'),
  imageUrl: z.union([z.string().url(), z.literal('')]).optional().default(''),
  isAvailable: z.boolean().default(true),
  isBundle: z.boolean().default(false),
  stockQuantity: z.coerce.number().int().min(0).nullable().optional(),
  unitLabel: z.string().trim().min(1).max(20).default('porsi'),
  components: z.array(z.object({ menuItemId: z.coerce.number().int().positive(), quantity: z.coerce.number().int().min(1).max(50) })).optional().default([]),
});

menusRouter.get('/categories', requireRoles('CASHIER', 'WAITER'), async (_request, response) => {
  const categories = await db.orm.public.Category.orderBy((category) => category.name.asc()).all();
  response.json({ data: categories });
});

menusRouter.post('/categories', requireRoles('CASHIER', 'WAITER'), async (request, response) => {
  const input = categorySchema.parse(request.body);
  const category = await db.orm.public.Category.create({ name: input.name, description: input.description || null, isActive: true });
  await writeActivity(getSessionUser(response), 'Menambah kategori menu', category.name, 'menu');
  response.status(201).json({ message: 'Kategori berhasil ditambahkan.', data: category });
});

menusRouter.get('/', requireRoles('CASHIER', 'WAITER'), async (_request, response) => {
  const menus = await db.orm.public.MenuItem.include('category').orderBy((menu) => menu.name.asc()).all();
  const components = await db.orm.public.BundleComponent.all();
  response.json({ data: menus.map((menu) => ({ ...menu, components: components.filter((part) => part.bundleMenuId === menu.id) })) });
});

menusRouter.get('/price-history', requireRoles('CASHIER', 'WAITER'), async (_request, response) => {
  const history = await db.orm.public.PriceHistory.orderBy((item) => item.createdAt.desc()).limit(300).all();
  response.json({ data: history });
});

menusRouter.post('/', requireRoles('CASHIER', 'WAITER'), async (request, response) => {
  const input = menuSchema.parse(request.body);
  const category = await db.orm.public.Category.first({ id: input.categoryId });
  if (!category || !category.isActive) throw new HttpError(400, 'Kategori yang dipilih tidak ditemukan atau sudah nonaktif.', 'CATEGORY_NOT_FOUND');
  if (input.isBundle && input.components.length === 0) throw new HttpError(400, 'Paket bundling harus memiliki minimal satu menu penyusun.', 'BUNDLE_COMPONENTS_REQUIRED');
  const menu = await db.orm.public.MenuItem.create({
    name: input.name,
    description: input.description || null,
    price: input.price,
    categoryId: input.categoryId,
    station: input.station,
    imageUrl: input.imageUrl || null,
    isAvailable: input.isAvailable,
    isBundle: input.isBundle,
    stockQuantity: input.stockQuantity ?? null,
    unitLabel: input.unitLabel,
  });
  if (input.isBundle) await db.orm.public.BundleComponent.createAll(input.components.map((part) => ({ bundleMenuId: menu.id, componentMenuId: part.menuItemId, quantity: part.quantity })));
  await writeActivity(getSessionUser(response), 'Menambah menu', `${menu.name} (${menu.isBundle ? 'paket bundling' : 'menu tunggal'}).`, 'menu');
  response.status(201).json({ message: 'Menu berhasil ditambahkan.', data: menu });
});

menusRouter.patch('/:id', requireRoles('CASHIER', 'WAITER'), async (request, response) => {
  const id = z.coerce.number().int().positive().parse(request.params.id);
  const input = menuSchema.partial().extend({ priceChangeReason: z.string().trim().max(200).optional() }).parse(request.body);
  const existing = await db.orm.public.MenuItem.first({ id });
  if (!existing) throw new HttpError(404, 'Menu tidak ditemukan.', 'MENU_NOT_FOUND');
  if (input.categoryId) {
    const category = await db.orm.public.Category.first({ id: input.categoryId });
    if (!category || !category.isActive) throw new HttpError(400, 'Kategori yang dipilih tidak ditemukan atau sudah nonaktif.', 'CATEGORY_NOT_FOUND');
  }
  if (input.price !== undefined && input.price !== existing.price) {
    if (!input.priceChangeReason?.trim()) throw new HttpError(400, 'Tuliskan alasan perubahan harga.', 'PRICE_CHANGE_REASON_REQUIRED');
    const actor = getSessionUser(response);
    await db.orm.public.PriceHistory.create({ menuItemId: id, menuName: existing.name, oldPrice: existing.price, newPrice: input.price, reason: input.priceChangeReason, changedBy: actor.fullName });
  }
  const { priceChangeReason: _reason, components, ...menuInput } = input;
  const updated = await db.orm.public.MenuItem.where({ id }).update({
    ...menuInput,
    description: menuInput.description === '' ? null : menuInput.description,
    imageUrl: menuInput.imageUrl === '' ? null : menuInput.imageUrl,
  });
  if (!updated) throw new HttpError(404, 'Menu tidak ditemukan.', 'MENU_NOT_FOUND');
  if (components && (input.isBundle ?? existing.isBundle)) {
    await db.orm.public.BundleComponent.where({ bundleMenuId: id }).delete();
    if (components.length) await db.orm.public.BundleComponent.createAll(components.map((part) => ({ bundleMenuId: id, componentMenuId: part.menuItemId, quantity: part.quantity })));
  }
  await writeActivity(getSessionUser(response), 'Mengubah menu', `${updated.name} diperbarui.`, 'menu');
  response.json({ message: 'Menu berhasil diperbarui.', data: updated });
});

menusRouter.delete('/:id', requireRoles('CASHIER', 'WAITER'), async (request, response) => {
  const id = z.coerce.number().int().positive().parse(request.params.id);
  const updated = await db.orm.public.MenuItem.where({ id }).update({ isAvailable: false });
  if (!updated) throw new HttpError(404, 'Menu tidak ditemukan.', 'MENU_NOT_FOUND');
  await writeActivity(getSessionUser(response), 'Menonaktifkan menu', `${updated.name} tidak lagi tersedia.`, 'menu');
  response.json({ message: 'Menu ditandai tidak tersedia.', data: updated });
});
