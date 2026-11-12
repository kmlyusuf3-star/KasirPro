import type { CafeOrder } from '@/types/cafe';
import { formatCurrency, formatDateTime } from '@/lib/format';

function escapeHtml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

export function printOrderReceipt(order: CafeOrder, appName = 'CafePro', options: { cashReceived?: number; wifiPassword?: string; printWindow?: Window } = {}) {
  const printWindow = options.printWindow ?? window.open('', '_blank', 'width=360,height=680');
  if (!printWindow) return false;
  const itemRows = order.items.map((item) => `<tr><td class="qty">${item.quantity}×</td><td class="item"><strong>${escapeHtml(item.menuName)}</strong><small>${escapeHtml(item.station === 'BAR' ? 'BAR' : 'KITCHEN')} · ${formatCurrency(item.unitPrice)} / item</small>${item.note ? `<small>Catatan: ${escapeHtml(item.note)}</small>` : ''}</td><td class="amount">${formatCurrency(item.lineTotal)}</td></tr>`).join('');
  const paid = order.payments?.reduce((sum, payment) => sum + payment.amount, 0) ?? 0;
  const paymentRows = order.payments?.map((payment) => `<p class="kv"><span>${escapeHtml(paymentMethodLabel(payment.method))}</span><span>${formatCurrency(payment.amount)}</span></p>`).join('') ?? '';
  const change = options.cashReceived === undefined ? null : Math.max(0, options.cashReceived - paid);
  const discount = order.discount ?? 0;
  const tax = order.tax ?? 0;
  const receiptMarkup = `
    <header class="brand"><h1>${escapeHtml(appName)}</h1><p>Cabang Utama · Sistem Kasir CafePro</p><div class="doctype">SALES RECEIPT / STRUK TRANSAKSI</div></header>
    <div class="keep"><p class="kv"><span>NO. TRANSAKSI</span><strong class="mono">${escapeHtml(order.orderNumber)}</strong></p><p class="kv"><span>WAKTU</span><span>${escapeHtml(formatDateTime(order.createdAt))}</span></p><p class="kv"><span>TIPE</span><span>${order.channel === 'DINE_IN' ? 'Dine In' : 'Takeaway'}</span></p><p class="kv"><span>PELANGGAN</span><span>${escapeHtml(order.customerName ?? 'Walk-in')}</span></p>${order.customerPhone ? `<p class="kv"><span>TELEPON</span><span>${escapeHtml(order.customerPhone)}</span></p>` : ''}<p class="kv"><span>PRIORITAS</span><span>${order.priority === 'URGENT' ? 'URGENT' : 'NORMAL'}</span></p></div>
    <p class="section-title">RINCIAN ITEM</p><table class="items"><tbody>${itemRows}</tbody></table>
    <div class="keep"><p class="kv"><span>Subtotal</span><span>${formatCurrency(order.subtotal)}</span></p>${discount ? `<p class="kv"><span>Diskon</span><span>-${formatCurrency(discount)}</span></p>` : ''}${tax ? `<p class="kv"><span>Pajak</span><span>${formatCurrency(tax)}</span></p>` : ''}<p class="kv total"><span>TOTAL</span><span>${formatCurrency(order.total)}</span></p><p class="section-title">PEMBAYARAN · ${escapeHtml(order.paymentStatus)}</p>${paymentRows || '<p class="kv"><span>Belum ada pembayaran</span><span>—</span></p>'}${options.cashReceived !== undefined ? `<p class="kv"><span>Tunai diterima</span><span>${formatCurrency(options.cashReceived)}</span></p>` : ''}${change !== null ? `<p class="kv paid"><span>Kembalian</span><span>${formatCurrency(change)}</span></p>` : ''}<p class="kv"><span>STATUS ORDER</span><span>${escapeHtml(receiptStatus(order.status))}</span></p>${order.note ? `<p class="kv"><span>CATATAN</span><span>${escapeHtml(order.note)}</span></p>` : ''}</div>
    <div class="wifi">Password Wifi : ${escapeHtml(options.wifiPassword || 'cafeprox2026')}</div><p class="footer">Terima kasih sudah berkunjung.<br>Simpan struk ini sebagai bukti transaksi.</p>`;
  printWindow.document.write(`<!doctype html><html><head><title>Struk ${escapeHtml(order.orderNumber)}</title><meta charset="utf-8"><style>
    @page{size:57mm auto;margin:0}*{box-sizing:border-box}html,body{width:57mm;margin:0}body{color:#171513;background:#fff;font:7.4pt/1.22 "Arial Narrow",Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}.receipt-copy{width:57mm;min-height:50mm;padding:2.3mm 2.8mm;break-after:page;page-break-after:always}.receipt-copy:last-child{break-after:auto;page-break-after:auto}
    .brand{text-align:center;border-bottom:1px dashed #555;padding-bottom:1.5mm;margin-bottom:1.5mm}.brand h1{font:700 12pt/1.1 Arial,sans-serif;letter-spacing:.3px;margin:0}.brand p{font-size:6.5pt;margin:1mm 0 0}.doctype{font-weight:700;letter-spacing:1px;font-size:6pt;margin-top:1.4mm}.section-title{font-weight:700;font-size:6.3pt;letter-spacing:.5px;margin:2mm 0 1mm;padding-top:1mm;border-top:1px dashed #777}.kv{display:flex;justify-content:space-between;gap:2mm;margin:.6mm 0}.kv span:first-child{color:#444}.mono{font-family:Consolas,"Courier New",monospace}.items{width:100%;border-collapse:collapse}.items td{padding:1mm 0;vertical-align:top;border-bottom:1px dotted #bbb}.qty{width:7mm;font-weight:700}.item{width:32mm}.item strong{display:block;font-size:7.3pt}.item small{display:block;font-size:6pt;color:#555;margin-top:.4mm}.amount{text-align:right;white-space:nowrap;font-weight:600}.total{font-size:9pt;font-weight:700;border-top:1px solid #171513;padding-top:1.2mm;margin-top:1mm}.paid{font-weight:700}.wifi{text-align:center;border-top:1px dashed #555;margin-top:2mm;padding-top:1.5mm;font-weight:700;font-size:7pt}.footer{text-align:center;font-size:5.8pt;color:#444;margin-top:1mm}.keep{break-inside:avoid;page-break-inside:avoid}@media print{.no-print{display:none}}
    </style></head><body><main class="receipt-copy">${receiptMarkup}</main><main class="receipt-copy">${receiptMarkup}</main>
    <script>window.onload=()=>{window.print();window.onafterprint=()=>window.close()}</script></body></html>`);
  printWindow.document.close();
  return true;
}

function paymentMethodLabel(method: string) { return ({ CASH: 'Tunai', QRIS: 'QRIS', DEBIT: 'Kartu debit', CREDIT: 'Kartu kredit', E_WALLET: 'E-wallet' } as Record<string, string>)[method] ?? method; }
function receiptStatus(status: string) { return ({ NEW: 'Order baru', WAITING_PAYMENT: 'Menunggu pembayaran', WAITING: 'Siap diproses', IN_PROGRESS: 'On process', READY: 'Ready to serve', SERVED: 'Selesai', CANCELLED: 'Dibatalkan' } as Record<string, string>)[status] ?? status; }
export function printOrderLabel(order: CafeOrder, appName = 'CafePro') {
  const printWindow = window.open('', '_blank', 'width=420,height=320');
  if (!printWindow) return false;
  const items = order.items.map((item) => `<li><strong>${item.quantity}×</strong> ${escapeHtml(item.menuName)} <span>${item.station === 'BAR' ? 'BAR' : 'KITCHEN'}</span>${item.note ? `<small>${escapeHtml(item.note)}</small>` : ''}</li>`).join('');
  printWindow.document.write(`<!doctype html><html><head><title>Label ${escapeHtml(order.orderNumber)}</title><meta charset="utf-8"><style>body{font:14px Arial,sans-serif;margin:18px;color:#171513}.brand{font-size:11px;letter-spacing:2px;color:#666}.num{font-size:24px;font-weight:bold;margin:5px 0}.name{font-size:16px;font-weight:bold}ul{list-style:none;padding:0}li{padding:9px 0;border-top:1px dashed #aaa}span{float:right;font-size:10px;color:#666}small{display:block;margin:4px 0 0 22px;color:#666}@media print{body{margin:5mm}}</style></head><body><p class="brand">${escapeHtml(appName)}</p><p class="num">${escapeHtml(order.orderNumber)}</p><p class="name">${escapeHtml(order.customerName ?? 'Walk-in')} · ${order.channel === 'DINE_IN' ? 'Makan di tempat' : 'Takeaway'}</p><p>${escapeHtml(formatDateTime(order.createdAt))}</p><ul>${items}</ul><script>window.onload=()=>{window.print();window.onafterprint=()=>window.close()}</script></body></html>`);
  printWindow.document.close();
  return true;
}

export function printOrderManifest(orders: CafeOrder[], appName = 'CafePro') {
  const printWindow = window.open('', '_blank', 'width=1000,height=720');
  if (!printWindow) return false;
  const rows = orders.map((order) => `<tr><td>${escapeHtml(order.orderNumber)}</td><td>${escapeHtml(order.customerName ?? 'Walk-in')}<br><small>${escapeHtml(order.customerPhone ?? '')}</small></td><td>${escapeHtml(order.items.map((item) => `${item.quantity}× ${item.menuName}`).join(', '))}</td><td>${escapeHtml(order.status)}</td><td>${order.priority === 'URGENT' ? 'Prioritas' : 'Normal'}</td><td>${formatCurrency(order.total)}</td></tr>`).join('');
  printWindow.document.write(`<!doctype html><html><head><title>Manifest CafePro</title><meta charset="utf-8"><style>body{font:12px Arial,sans-serif;margin:24px;color:#171513}h1{font-size:22px}p{color:#555}table{width:100%;border-collapse:collapse}th,td{text-align:left;border-bottom:1px solid #ccc;padding:8px;vertical-align:top}th{background:#eee}small{color:#666}@media print{body{margin:10mm}}</style></head><body><h1>${escapeHtml(appName)} · Manifest order</h1><p>Dicetak ${escapeHtml(formatDateTime(new Date().toISOString()))} · ${orders.length} order</p><table><thead><tr><th>Order</th><th>Pelanggan</th><th>Item</th><th>Status</th><th>Prioritas</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table><script>window.onload=()=>{window.print();window.onafterprint=()=>window.close()}</script></body></html>`);
  printWindow.document.close();
  return true;
}
