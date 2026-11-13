import { useEffect, useMemo, useState } from 'react';
import { Ban, CheckCircle2, Eye, Printer, ReceiptText, RefreshCw, Search } from 'lucide-react';
import { api, getApiErrorMessage } from '@/lib/api';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { printOrderReceipt } from '@/lib/print';
import type { CafeOrder, OrderStatus } from '@/types/cafe';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

interface OrdersPageProps {
  refreshKey: number;
  onChanged: () => void;
  appName?: string;
}

const statusOptions: { value: string; label: string }[] = [
  { value: 'ALL', label: 'Semua status' },
  { value: 'NEW', label: 'Order baru' },
  { value: 'WAITING_PAYMENT', label: 'Menunggu pembayaran' },
  { value: 'WAITING', label: 'Siap diproses' },
  { value: 'IN_PROGRESS', label: 'On process' },
  { value: 'READY', label: 'Ready to serve' },
  { value: 'SERVED', label: 'Done / served' },
  { value: 'CANCELLED', label: 'Dibatalkan' },
];

const editableStatusOptions: { value: OrderStatus; label: string }[] = [
  { value: 'NEW', label: 'Order baru' },
  { value: 'WAITING', label: 'Siap diproses' },
  { value: 'IN_PROGRESS', label: 'On process' },
  { value: 'READY', label: 'Ready to serve' },
];

export function OrdersPage({ refreshKey, onChanged, appName = 'CafePro' }: OrdersPageProps) {
  const [orders, setOrders] = useState<CafeOrder[]>([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [reviewId, setReviewId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusDrafts, setStatusDrafts] = useState<Record<number, OrderStatus>>({});
  const [savingStatusId, setSavingStatusId] = useState<number | null>(null);
  const [syncingPaymentId, setSyncingPaymentId] = useState<number | null>(null);

  async function loadOrders() {
    setLoading(true);
    setError('');
    try {
      const response = await api.get<{ data: CafeOrder[] }>('/orders');
      setOrders(response.data.data);
      setStatusDrafts(Object.fromEntries(response.data.data.map((order) => [order.id, order.status])));
    } catch (reason) {
      setError(getApiErrorMessage(reason, 'Riwayat pesanan belum bisa dimuat.'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadOrders(); }, [refreshKey]);

  const filteredOrders = useMemo(() => orders.filter((order) => {
    const searchText = `${order.orderNumber} ${order.customerName ?? ''} ${order.customerPhone ?? ''}`.toLowerCase();
    return searchText.includes(query.toLowerCase()) && (statusFilter === 'ALL' || order.status === statusFilter);
  }), [orders, query, statusFilter]);
  const paidCount = orders.filter((order) => order.paymentStatus === 'PAID').length;
  const outstandingCount = orders.filter((order) => order.paymentStatus !== 'PAID' && order.status !== 'CANCELLED').length;
  const selectedOrder = reviewId === null ? null : orders.find((order) => order.id === reviewId) ?? null;

  async function changeOrderStatus(orderId: number, nextStatus?: OrderStatus) {
    const status = nextStatus ?? statusDrafts[orderId];
    if (!status) return;
    setSavingStatusId(orderId);
    setError('');
    try {
      await api.patch('/orders/' + orderId + '/status', { status });
      await loadOrders();
      onChanged();
    } catch (reason) {
      setError(getApiErrorMessage(reason, 'Status pesanan belum berhasil diubah.'));
    } finally {
      setSavingStatusId(null);
    }
  }

  async function cancelOrder(order: CafeOrder) {
    const paymentNote = order.paymentStatus === 'PAID'
      ? '\n\nPembayaran yang sudah lunas tidak otomatis dikembalikan.'
      : '\n\nJika pelanggan sudah membayar QRIS, pembayaran perlu ditindaklanjuti secara manual.';
    const confirmed = window.confirm(`Batalkan order ${order.orderNumber}?${paymentNote}`);
    if (!confirmed) return;
    setError('');
    try {
      await api.delete('/orders/' + order.id);
      await loadOrders();
      onChanged();
    } catch (reason) {
      setError(getApiErrorMessage(reason, 'Order belum berhasil dibatalkan.'));
    }
  }

  async function syncMidtransPayment(order: CafeOrder) {
    const printWindow = window.open('', '_blank', 'width=360,height=680');
    if (printWindow) {
      printWindow.document.write('<!doctype html><html><head><title>Verifikasi pembayaran</title></head><body>Memeriksa status QRIS Midtrans…</body></html>');
      printWindow.document.close();
    }
    setSyncingPaymentId(order.id);
    setError('');
    setNotice('');
    try {
      const response = await api.post<{ paymentConfirmed: boolean; message: string }>('/orders/' + order.id + '/sync-midtrans');
      if (!response.data.paymentConfirmed) {
        printWindow?.close();
        setNotice(response.data.message);
        return;
      }

      await loadOrders();
      onChanged();
      const detail = await api.get<{ data: CafeOrder }>('/orders/' + order.id);
      const printed = printOrderReceipt(detail.data.data, appName, { printWindow: printWindow ?? undefined });
      setNotice(response.data.message);
      if (!printed) setError('Pembayaran sudah disinkronkan, tetapi jendela cetak tidak tersedia. Gunakan tombol printer untuk mencetak dua salinan.');
    } catch (reason) {
      printWindow?.close();
      setError(getApiErrorMessage(reason, 'Status pembayaran Midtrans belum berhasil disinkronkan.'));
    } finally {
      setSyncingPaymentId(null);
    }
  }

  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold tracking-[0.16em] text-[#d8b77e]">ARSIP TRANSAKSI</p><h2 className="mt-1 text-2xl font-semibold">Riwayat Pesanan</h2><p className="mt-1 text-sm text-[#95897b]">Cari transaksi lama, tinjau detail pembayaran, dan cetak ulang struk.</p></div><Button variant="outline" onClick={() => { void loadOrders(); onChanged(); }} disabled={loading}><RefreshCw size={15} /> Segarkan</Button></div>
    {error && <p role="alert" className="rounded-xl border border-[#613a32] bg-[#34221f] px-4 py-3 text-sm text-[#e0a18a]">{error}</p>}
    {notice && <p role="status" className="rounded-xl border border-[#34513d] bg-[#1d2a21] px-4 py-3 text-sm text-[#a9c4ad]">{notice}</p>}
    <div className="grid gap-3 sm:grid-cols-3">{[['Jumlah order', orders.length], ['Lunas', paidCount], ['Belum lunas', outstandingCount]].map(([label, count]) => <Card key={String(label)}><CardContent className="p-4"><p className="text-xs text-[#95897b]">{label}</p><p className="mt-2 text-2xl font-semibold">{Number(count).toLocaleString('id-ID')}</p></CardContent></Card>)}</div>
    <Card>
      <CardHeader><div className="flex items-center gap-2"><ReceiptText size={18} className="text-[#d8b77e]" /><CardTitle>Semua transaksi</CardTitle></div><CardDescription>Riwayat order dari Waiters dan portal pelanggan.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-3"><label className="relative min-w-56 flex-1"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#796f64]" /><Input className="pl-9" placeholder="Cari order, pelanggan, telepon" value={query} onChange={(event) => setQuery(event.target.value)} /></label><select aria-label="Filter status pesanan" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-10 rounded-xl border border-[#594a38] bg-[#171513] px-3 text-sm text-[#eee7dc]">{statusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>
        <div className="space-y-2">{filteredOrders.map((order) => <article key={order.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#3c3329] bg-[#191715] p-4"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{order.orderNumber}</p><Badge tone={order.paymentStatus === 'PAID' ? 'green' : order.status === 'CANCELLED' ? 'red' : 'amber'}>{order.paymentStatus === 'PAID' ? 'Lunas' : order.status === 'CANCELLED' ? 'Dibatalkan' : 'Belum lunas'}</Badge><Badge>{statusLabel(order.status)}</Badge></div><p className="mt-1 text-xs text-[#95897b]">{formatDateTime(order.createdAt)} · {order.customerName || 'Walk-in'} · {order.channel === 'DINE_IN' ? 'Makan di tempat' : 'Takeaway'}</p><p className="mt-2 truncate text-xs text-[#bcb2a6]">{order.items.map((item) => `${item.quantity}× ${item.menuName}`).join(' · ')}</p></div><div className="flex flex-wrap items-center gap-2"><span className="mr-2 font-semibold">{formatCurrency(order.total)}</span>{order.paymentStatus !== 'PAID' && ['WAITING_PAYMENT', 'CANCELLED'].includes(order.status) && <Button size="sm" variant="outline" disabled={syncingPaymentId === order.id} onClick={() => void syncMidtransPayment(order)}><RefreshCw size={14} />{syncingPaymentId === order.id ? 'Memeriksa…' : 'Verifikasi QRIS'}</Button>}{order.paymentStatus === 'PAID' && order.status === 'READY' && <Button size="sm" disabled={savingStatusId === order.id} onClick={() => void changeOrderStatus(order.id, 'SERVED')}><CheckCircle2 size={14} />{savingStatusId === order.id ? 'Menyimpan…' : 'Served'}</Button>}{order.paymentStatus === 'PAID' && !['CANCELLED', 'SERVED', 'READY'].includes(order.status) && <div className="flex items-center gap-2"><select aria-label={`Status ${order.orderNumber}`} value={statusDrafts[order.id] ?? order.status} onChange={(event) => setStatusDrafts((current) => ({ ...current, [order.id]: event.target.value as OrderStatus }))} className="h-9 rounded-xl border border-[#594a38] bg-[#171513] px-2 text-xs text-[#eee7dc]">{editableStatusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><Button size="sm" variant="outline" disabled={savingStatusId === order.id || (statusDrafts[order.id] ?? order.status) === order.status} onClick={() => void changeOrderStatus(order.id)}>{savingStatusId === order.id ? 'Menyimpan…' : 'Simpan'}</Button></div>}<Button size="sm" variant="outline" onClick={() => setReviewId(order.id)}><Eye size={14} /> Detail</Button><Button size="sm" variant="outline" aria-label="Cetak dua salinan struk" onClick={() => printOrderReceipt(order, appName)}><Printer size={14} /></Button>{!['CANCELLED', 'SERVED'].includes(order.status) && <Button size="sm" variant="outline" className="border-[#613a32] text-[#e0a18a] hover:bg-[#34221f]" onClick={() => void cancelOrder(order)}><Ban size={14} /> Batalkan</Button>}</div></article>)}
          {!filteredOrders.length && <p className="rounded-xl border border-dashed border-[#3c3329] p-8 text-center text-sm text-[#796f64]">{loading ? 'Memuat riwayat…' : 'Belum ada order yang cocok dengan pencarian.'}</p>}
        </div>
      </CardContent>
    </Card>
    {selectedOrder && <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" onClick={() => setReviewId(null)}><Card className="max-h-[90vh] w-full max-w-2xl overflow-y-auto" onClick={(event) => event.stopPropagation()}><CardHeader className="flex-row items-start justify-between"><div><CardTitle>{selectedOrder.orderNumber}</CardTitle><CardDescription>{selectedOrder.customerName || 'Walk-in'} · {statusLabel(selectedOrder.status)} · {selectedOrder.paymentStatus === 'PAID' ? 'Lunas' : 'Belum lunas'}</CardDescription></div><Button variant="ghost" onClick={() => setReviewId(null)}>Tutup</Button></CardHeader><CardContent className="space-y-4"><div className="grid gap-2 text-sm sm:grid-cols-2"><p>Waktu: {formatDateTime(selectedOrder.createdAt)}</p><p>Jenis: {selectedOrder.channel === 'DINE_IN' ? 'Makan di tempat' : 'Takeaway'}</p><p>Telepon: {selectedOrder.customerPhone || '—'}</p><p>Prioritas: {selectedOrder.priority === 'URGENT' ? 'Prioritas' : 'Normal'}</p><p className="sm:col-span-2">Alamat: {selectedOrder.customerAddress || '—'}</p><p className="sm:col-span-2">Catatan: {selectedOrder.note || '—'}</p></div><div><p className="mb-2 text-sm font-semibold">Item pesanan</p>{selectedOrder.items.map((item) => <p key={item.id} className="flex justify-between gap-3 border-b border-[#302820] py-2 text-sm"><span>{item.quantity}× {item.menuName} · {item.station} <span className="block text-xs text-[#95897b]">{formatCurrency(item.unitPrice)} per item{item.note ? ` · ${item.note}` : ''}</span></span><span>{formatCurrency(item.lineTotal)}</span></p>)}<p className="mt-3 flex justify-between text-sm font-semibold"><span>Total</span><span>{formatCurrency(selectedOrder.total)}</span></p></div>{selectedOrder.payments?.length ? <div><p className="mb-2 text-sm font-semibold">Pembayaran tercatat</p>{selectedOrder.payments.map((payment) => <p key={payment.id} className="flex justify-between text-sm"><span>{paymentMethodLabel(payment.method)}</span><span>{formatCurrency(payment.amount)}</span></p>)}</div> : <p className="text-sm text-[#95897b]">Belum ada pembayaran tercatat.</p>}{selectedOrder.paymentProofUrl && <div><p className="mb-2 text-sm font-semibold">Bukti pembayaran pelanggan</p><img src={selectedOrder.paymentProofUrl} alt="Bukti pembayaran" className="max-h-72 rounded-xl object-contain" /></div>}<div><p className="mb-2 text-sm font-semibold">Riwayat status</p>{(selectedOrder.statusHistory ?? []).map((item) => <p key={item.id} className="flex justify-between gap-3 py-1 text-xs"><span>{item.actorName} · {item.note ?? statusLabel(item.status)}</span><span className="shrink-0 text-[#95897b]">{formatDateTime(item.createdAt)}</span></p>)}</div><Button onClick={() => printOrderReceipt(selectedOrder, appName)}><Printer size={14} /> Cetak struk 57×50 mm</Button></CardContent></Card></div>}
  </div>;
}

function statusLabel(status: string) { return ({ NEW: 'Order baru', WAITING_PAYMENT: 'Menunggu pembayaran', WAITING: 'Siap diproses', IN_PROGRESS: 'On process', READY: 'Ready to serve', SERVED: 'Done / served', CANCELLED: 'Dibatalkan' } as Record<string, string>)[status] ?? status; }
function paymentMethodLabel(method: string) { return ({ CASH: 'Tunai', QRIS: 'QRIS', DEBIT: 'Kartu debit', CREDIT: 'Kartu kredit', E_WALLET: 'E-wallet' } as Record<string, string>)[method] ?? method; }
