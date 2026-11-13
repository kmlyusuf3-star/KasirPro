import express from 'express';
import cors from 'cors';
import { env, isDatabaseConfigured, isJwtConfigured } from './config/env.js';
import { requireAuth, requireDatabase, requireJwtSecret } from './middleware/auth.js';
import { errorHandler, HttpError } from './middleware/errors.js';
import { authRouter } from './routes/auth.js';
import { dashboardRouter } from './routes/dashboard.js';
import { menusRouter } from './routes/menus.js';
import { ordersRouter } from './routes/orders.js';
import { usersRouter } from './routes/users.js';
import { publicRouter } from './routes/public.js';
import { settingsRouter, publicSettingsRouter } from './routes/settings.js';
import { activityRouter } from './routes/activity.js';
import { notificationsRouter } from './routes/notifications.js';
import { midtransRouter } from './routes/midtrans.js';
import { db } from './lib/db.js';

const app = express();

app.disable('x-powered-by');
app.use(
  cors({
    origin: env.CLIENT_ORIGIN,
    credentials: true,
  }),
);
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_request, response) => {
  response.json({
    status: 'ok',
    message: isDatabaseConfigured()
      ? 'Backend Cafe POS aktif.'
      : 'Backend Cafe POS aktif; database menunggu konfigurasi.',
    databaseConfigured: isDatabaseConfigured(),
    authenticationConfigured: isJwtConfigured(),
    googleOAuthConfigured: Boolean(env.GOOGLE_CLIENT_ID),
  });
});

app.use('/api/auth', requireDatabase, authRouter);
app.use('/api/dashboard', requireDatabase, requireJwtSecret, requireAuth, dashboardRouter);
app.use('/api/menus', requireDatabase, requireJwtSecret, requireAuth, menusRouter);
app.use('/api/orders', requireDatabase, requireJwtSecret, requireAuth, ordersRouter);
app.use('/api/midtrans', requireDatabase, midtransRouter);
app.use('/api/payment/midtrans', requireDatabase, midtransRouter);
app.use('/api/users', requireDatabase, requireJwtSecret, requireAuth, usersRouter);
app.use('/api/settings', requireDatabase, requireJwtSecret, requireAuth, settingsRouter);
app.use('/api/activity', requireDatabase, requireJwtSecret, requireAuth, activityRouter);
app.use('/api/notifications', requireDatabase, requireJwtSecret, requireAuth, notificationsRouter);
app.use('/api/public', requireDatabase, publicSettingsRouter);
app.use('/api/public', requireDatabase, publicRouter);

app.use('/api', (_request, _response, next) => {
  next(new HttpError(404, 'Alamat API ini belum tersedia.', 'ROUTE_NOT_FOUND'));
});

app.use(errorHandler);

const server = app.listen(env.PORT, '127.0.0.1', () => {
  console.log(`Cafe POS backend jalan di http://127.0.0.1:${env.PORT}`);
  if (!isDatabaseConfigured()) {
    console.log('Catatan: isi DATABASE_URL di backend/.env untuk mengaktifkan data PostgreSQL.');
  }
  if (!isJwtConfigured()) {
    console.log('Catatan: isi JWT_SECRET di backend/.env untuk mengaktifkan login.');
  }
});

async function shutDown() {
  server.close(async () => {
    await db.close();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutDown());
process.on('SIGTERM', () => void shutDown());
