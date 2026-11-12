import 'dotenv/config';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import type { Contract } from './contract.d';
import contractJson from './contract.json' with { type: 'json' };

export const contract = contractFromJson<Contract>(contractJson);

export const db = postgres({
  contract,
  // Alamat cadangan hanya menjaga server tetap bisa menyala sebelum .env diisi.
  // Endpoint yang butuh database akan ditolak oleh requireDatabase.
  url: process.env['DATABASE_URL'] ?? 'postgresql://setup:setup@localhost:5432/cafepro_x',
});
