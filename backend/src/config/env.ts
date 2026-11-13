import 'dotenv/config';
import { z } from 'zod';

const environmentSchema = z.object({
  DATABASE_URL: z.string().optional(),
  JWT_SECRET: z.string().optional(),
  OWNER_RECOVERY_KEY: z.string().optional(),
  MIDTRANS_SERVER_KEY: z.string().trim().default(''),
  MIDTRANS_IS_PRODUCTION: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  GOOGLE_CLIENT_ID: z.string().trim().default(''),
  CLIENT_ORIGIN: z.string().url().default('http://127.0.0.1:5174'),
  PORT: z.coerce.number().int().positive().default(3010),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
});

const parsedEnvironment = environmentSchema.safeParse(process.env);

if (!parsedEnvironment.success) {
  console.error('Konfigurasi .env belum benar:', parsedEnvironment.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsedEnvironment.data;

export function isDatabaseConfigured(): boolean {
  const url = env.DATABASE_URL?.trim();
  return Boolean(
    url &&
      /^postgres(ql)?:\/\//i.test(url) &&
      !url.includes('YOUR_POSTGRES_PASSWORD') &&
      !url.includes('user:password') &&
      !url.endsWith('/mydb'),
  );
}

export function isJwtConfigured(): boolean {
  const secret = env.JWT_SECRET?.trim();
  return Boolean(
    secret &&
      secret.length >= 32 &&
      !secret.startsWith('REPLACE_WITH_') &&
      secret !== 'development-secret-not-for-use',
  );
}

export function isMidtransConfigured(): boolean {
  return Boolean(env.MIDTRANS_SERVER_KEY.trim());
}

