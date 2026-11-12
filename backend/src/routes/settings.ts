import { Router } from 'express';
import { z } from 'zod';
import { db } from '../lib/db.js';
import { writeActivity } from '../lib/audit.js';
import { getSessionUser, requireRoles } from '../middleware/auth.js';

export const settingsRouter = Router();
export const publicSettingsRouter = Router();

async function getBranding() {
  let settings = await db.orm.public.AppSetting.first({ id: 1 });
  if (!settings) settings = await db.orm.public.AppSetting.create({ id: 1, appName: 'CafePro', tagline: 'Good Coffee, Good Mood', logoUrl: null });
  return settings;
}

settingsRouter.get('/brand', async (_request, response) => response.json({ data: await getBranding() }));
publicSettingsRouter.get('/brand', async (_request, response) => response.json({ data: await getBranding() }));

settingsRouter.patch('/brand', requireRoles('OWNER'), async (request, response) => {
  const input = z.object({
    appName: z.string().trim().min(2).max(60),
    tagline: z.string().trim().max(120).default(''),
    logoUrl: z.string().max(500_000).nullable().optional(),
  }).parse(request.body);
  const current = await getBranding();
  const updated = await db.orm.public.AppSetting.where({ id: current.id }).update({ ...input, logoUrl: input.logoUrl || null });
  await writeActivity(getSessionUser(response), 'Mengubah branding', `Nama aplikasi: ${updated?.appName ?? input.appName}.`, 'system');
  response.json({ message: 'Branding diperbarui.', data: updated });
});
