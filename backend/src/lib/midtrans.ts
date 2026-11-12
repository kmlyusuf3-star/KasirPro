import { createHash, timingSafeEqual } from 'node:crypto';
import { env, isMidtransConfigured } from '../config/env.js';
import { HttpError } from '../middleware/errors.js';

const snapEndpoint = env.MIDTRANS_IS_PRODUCTION
  ? 'https://app.midtrans.com/snap/v1/transactions'
  : 'https://app.sandbox.midtrans.com/snap/v1/transactions';

export interface QrisSnapInput {
  orderId: string;
  total: number;
  items: { id: number; name: string; price: number; quantity: number }[];
  customerName?: string | null;
  customerPhone?: string | null;
}

export async function createQrisSnapToken(input: QrisSnapInput) {
  if (!isMidtransConfigured()) {
    throw new HttpError(503, 'Midtrans belum dikonfigurasi. Isi MIDTRANS_SERVER_KEY di backend/.env.', 'MIDTRANS_NOT_CONFIGURED');
  }

  const payload = {
    transaction_details: { order_id: input.orderId, gross_amount: input.total },
    item_details: input.items.map((item) => ({
      id: String(item.id),
      name: item.name.slice(0, 50),
      price: item.price,
      quantity: item.quantity,
    })),
    ...(input.customerName || input.customerPhone
      ? { customer_details: { ...(input.customerName ? { first_name: input.customerName.slice(0, 50) } : {}), ...(input.customerPhone ? { phone: input.customerPhone } : {}) } }
      : {}),
    enabled_payments: ['other_qris'],
  };

  let response: Response;
  try {
    response = await fetch(snapEndpoint, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: 'Basic ' + Buffer.from(`${env.MIDTRANS_SERVER_KEY}:`).toString('base64'),
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new HttpError(502, 'Tidak dapat menghubungi Midtrans. Periksa koneksi lalu coba lagi.', 'MIDTRANS_UNAVAILABLE');
  }

  const result: unknown = await response.json().catch(() => null);
  if (!response.ok || !result || typeof result !== 'object' || !('token' in result) || typeof result.token !== 'string' || !('redirect_url' in result) || typeof result.redirect_url !== 'string') {
    console.error('Midtrans Snap gagal membuat tagihan QRIS:', { status: response.status, response: result });
    throw new HttpError(502, 'Midtrans gagal membuat tagihan QRIS. Periksa Server Key dan aktivasi QRIS di dashboard Midtrans.', 'MIDTRANS_REQUEST_FAILED');
  }

  return { token: result.token, redirectUrl: result.redirect_url };
}

export async function getMidtransTransactionStatus(orderId: string) {
  if (!isMidtransConfigured()) {
    throw new HttpError(503, 'Midtrans belum dikonfigurasi. Isi MIDTRANS_SERVER_KEY di backend/.env.', 'MIDTRANS_NOT_CONFIGURED');
  }

  const apiHost = env.MIDTRANS_IS_PRODUCTION ? 'api.midtrans.com' : 'api.sandbox.midtrans.com';
  let response: Response;
  try {
    response = await fetch(`https://${apiHost}/v2/${encodeURIComponent(orderId)}/status`, {
      headers: {
        Accept: 'application/json',
        Authorization: 'Basic ' + Buffer.from(`${env.MIDTRANS_SERVER_KEY}:`).toString('base64'),
      },
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new HttpError(502, 'Tidak dapat memeriksa status transaksi di Midtrans.', 'MIDTRANS_STATUS_UNAVAILABLE');
  }

  const result: unknown = await response.json().catch(() => null);
  if (response.status === 404) throw new HttpError(404, 'Tagihan dengan nomor order ini tidak ditemukan di Midtrans.', 'MIDTRANS_TRANSACTION_NOT_FOUND');
  if (!response.ok || !result || typeof result !== 'object') {
    throw new HttpError(502, 'Midtrans gagal mengembalikan status transaksi.', 'MIDTRANS_STATUS_FAILED');
  }

  const status = result as Record<string, unknown>;
  return {
    statusCode: String(status.status_code ?? ''),
    transactionStatus: String(status.transaction_status ?? ''),
    grossAmount: String(status.gross_amount ?? ''),
    fraudStatus: String(status.fraud_status ?? ''),
    paymentType: String(status.payment_type ?? ''),
  };
}

export function verifyMidtransNotification(input: {
  order_id: string;
  status_code: string;
  gross_amount: string;
  signature_key: string;
}): boolean {
  if (!isMidtransConfigured()) return false;
  const expected = createHash('sha512')
    .update(input.order_id + input.status_code + input.gross_amount + env.MIDTRANS_SERVER_KEY)
    .digest();
  const received = Buffer.from(input.signature_key, 'hex');
  return received.length === expected.length && timingSafeEqual(received, expected);
}
