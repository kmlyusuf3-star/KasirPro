import { db } from '../src/lib/db.js';

async function main() {
  const legacyCashiers = await db.orm.public.User.where({ role: 'CASHIER' }).all();
  if (legacyCashiers.length > 0) {
    await db.orm.public.User.where({ role: 'CASHIER' }).update({ role: 'WAITER' });
  }

  const remainingCashiers = await db.orm.public.User.where({ role: 'CASHIER' }).all();
  if (remainingCashiers.length > 0) {
    throw new Error(`Role Cashier masih tersimpan pada ${remainingCashiers.length} akun.`);
  }

  const owner = await db.orm.public.User.first({ email: 'kamalorangasik@gmail.com' });
  if (owner && (!owner.isRootOwner || owner.role !== 'WAITER')) {
    throw new Error('Akun Owner utama belum ber-role Waiters atau penanda Owner tetapnya tidak aktif.');
  }

  console.log(`Role Cashier lama dikonversi ke Waiters: ${legacyCashiers.length} akun. Owner tetap tervalidasi: ${Boolean(owner)}.`);
}

main()
  .catch((error: unknown) => {
    console.error('Konversi role Cashier ke Waiters gagal.', error);
    process.exitCode = 1;
  })
  .finally(() => db.close());
