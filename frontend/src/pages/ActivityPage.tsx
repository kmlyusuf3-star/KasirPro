import { useEffect, useState } from 'react';
import { ArrowDownToLine, RefreshCw } from 'lucide-react';
import { api, getApiErrorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface LogItem { id: number; actorName: string; actorRole: string; action: string; details: string; category: string; createdAt: string }
interface StatusItem { id: number; orderId: number; status: string; actorName: string; note: string | null; createdAt: string }
interface PriceItem { id: number; menuName: string; oldPrice: number; newPrice: number; reason: string; changedBy: string; createdAt: string }
type LogTab = 'activity' | 'orders' | 'prices';
export function ActivityPage() {
  const [tab, setTab] = useState<LogTab>('activity'); const [logs, setLogs] = useState<LogItem[]>([]); const [status, setStatus] = useState<StatusItem[]>([]); const [prices, setPrices] = useState<PriceItem[]>([]); const [error, setError] = useState('');
  async function load() { const response = await api.get<{ data: LogItem[]; statusChanges: StatusItem[]; priceChanges: PriceItem[] }>('/activity'); setLogs(response.data.data); setStatus(response.data.statusChanges); setPrices(response.data.priceChanges); }
  useEffect(() => { load().catch((reason: unknown) => setError(getApiErrorMessage(reason))); }, []);
  function exportCsv() {
    const data = tab === 'activity' ? logs.map((item) => [item.actorName, item.actorRole, item.action, item.details, item.category, item.createdAt]) : tab === 'orders' ? status.map((item) => [String(item.orderId), item.actorName, item.status, item.note ?? '', item.createdAt]) : prices.map((item) => [item.menuName, String(item.oldPrice), String(item.newPrice), item.reason, item.changedBy, item.createdAt]);
    const heading = tab === 'activity' ? ['Pelaku', 'Role', 'Aksi', 'Detail', 'Kategori', 'Waktu'] : tab === 'orders' ? ['Order ID', 'Pelaku', 'Status', 'Catatan', 'Waktu'] : ['Menu', 'Harga lama', 'Harga baru', 'Alasan', 'Pelaku', 'Waktu'];
    const csv = [heading, ...data].map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\r\n');
    const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })); link.download = `CafePro-audit-${tab}-${new Date().toISOString().slice(0, 10)}.csv`; link.click(); URL.revokeObjectURL(link.href);
  }
  const rows = tab === 'activity' ? logs.map((item) => ({ id: `l${item.id}`, title: item.action, detail: `${item.actorName} · ${item.actorRole} · ${item.details}`, date: item.createdAt, category: item.category })) : tab === 'orders' ? status.map((item) => ({ id: `s${item.id}`, title: item.status, detail: `Order #${item.orderId} · ${item.actorName} · ${item.note ?? ''}`, date: item.createdAt, category: 'order' })) : prices.map((item) => ({ id: `p${item.id}`, title: item.menuName, detail: `${item.oldPrice.toLocaleString('id-ID')} → ${item.newPrice.toLocaleString('id-ID')} · ${item.reason} · ${item.changedBy}`, date: item.createdAt, category: 'price' }));
  return <div className="space-y-5"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold tracking-[0.16em] text-[#d8b77e]">KHUSUS OWNER</p><h2 className="mt-1 text-2xl font-semibold">Activity log & audit</h2><p className="mt-1 text-sm text-[#95897b]">Jejak perubahan akun, order, menu, dan harga.</p></div><div className="flex gap-2"><Button variant="outline" onClick={exportCsv}><ArrowDownToLine size={15} /> Ekspor CSV</Button><Button variant="outline" onClick={() => void load()}><RefreshCw size={15} /> Segarkan</Button></div></div>
    {error && <p role="alert" className="rounded-xl border border-[#613a32] bg-[#34221f] p-3 text-sm text-[#e0a18a]">{error}</p>}
    <Card><CardHeader><div className="flex flex-wrap gap-2">{([['activity', 'Aktivitas'], ['orders', 'Riwayat order'], ['prices', 'Perubahan harga']] as const).map(([value, label]) => <Button key={value} size="sm" variant={tab === value ? 'default' : 'outline'} onClick={() => setTab(value)}>{label}</Button>)}</div><CardTitle>{tab === 'activity' ? 'Log pengguna & sistem' : tab === 'orders' ? 'Riwayat status transaksi' : 'Riwayat harga menu'}</CardTitle></CardHeader><CardContent className="space-y-2">{rows.map((row) => <article key={row.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#3c3329] bg-[#191715] p-4"><div><p className="text-sm font-semibold">{row.title}</p><p className="mt-1 text-xs text-[#95897b]">{row.detail}</p></div><div className="flex items-center gap-2"><Badge>{row.category}</Badge><span className="text-xs text-[#796f64]">{formatDateTime(row.date)}</span></div></article>)}{!rows.length && <p className="py-8 text-center text-sm text-[#796f64]">Belum ada catatan.</p>}</CardContent></Card>
  </div>;
}
