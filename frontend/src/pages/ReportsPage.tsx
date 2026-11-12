import { useEffect, useState } from 'react';
import { ArrowDownToLine, Printer, TrendingUp } from 'lucide-react';
import { api, getApiErrorMessage } from '@/lib/api';
import { formatCurrency } from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface ReportData {
  revenue: number; orderCount: number; paidOrderCount: number; averageOrderValue: number;
  bestSellers: { name: string; quantity: number }[];
  stations: { station: string; total: number; ready: number; active: number }[];
  staff: { id: number; fullName: string; role: string; shift: string; ordersCompleted: number }[];
  statuses: { status: string; count: number }[];
}
export function ReportsPage() {
  const [data, setData] = useState<ReportData | null>(null); const [error, setError] = useState('');
  async function load() { const response = await api.get<{ data: ReportData }>('/dashboard/reports'); setData(response.data.data); }
  useEffect(() => { load().catch((reason: unknown) => setError(getApiErrorMessage(reason))); }, []);
  function exportCsv() {
    if (!data) return;
    const rows = [['Kategori', 'Nama', 'Jumlah'], ['Ringkasan', 'Omzet', String(data.revenue)], ['Ringkasan', 'Jumlah order', String(data.orderCount)], ...data.bestSellers.map((item) => ['Menu terlaris', item.name, String(item.quantity)]), ...data.stations.map((item) => ['Stasiun', item.station, String(item.total)]), ...data.staff.filter((person) => person.role === 'BARISTA').map((person) => ['Barista / Cook', person.fullName, String(person.ordersCompleted)])];
    const csv = rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(',')).join('\r\n');
    const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })); link.download = `CafePro-laporan-${new Date().toISOString().slice(0, 10)}.csv`; link.click(); URL.revokeObjectURL(link.href);
  }
  if (error && !data) return <p role="alert" className="rounded-xl border border-[#613a32] bg-[#34221f] p-4 text-sm text-[#e0a18a]">{error}</p>;
  if (!data) return <p className="p-8 text-center text-sm text-[#95897b]">Memuat laporan…</p>;
  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold tracking-[0.16em] text-[#d8b77e]">KINERJA CAFE</p><h2 className="mt-1 text-2xl font-semibold">Laporan & analitik</h2><p className="mt-1 text-sm text-[#95897b]">Ringkasan data order dan pembayaran yang tercatat.</p></div><div className="flex gap-2"><Button variant="outline" onClick={exportCsv}><ArrowDownToLine size={15} /> Ekspor CSV</Button><Button variant="outline" onClick={() => window.print()}><Printer size={15} /> Cetak / PDF</Button></div></div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[['Omzet lunas', formatCurrency(data.revenue)], ['Order aktif/selesai', data.orderCount.toLocaleString('id-ID')], ['Pembayaran lunas', data.paidOrderCount.toLocaleString('id-ID')], ['Rata-rata transaksi', formatCurrency(data.averageOrderValue)]].map(([title, value]) => <Card key={title}><CardContent className="p-5"><p className="text-xs text-[#95897b]">{title}</p><p className="mt-2 text-2xl font-semibold">{value}</p></CardContent></Card>)}</div>
    <div className="grid gap-4 xl:grid-cols-2"><Card><CardHeader><CardTitle className="flex items-center gap-2"><TrendingUp size={17} className="text-[#d8b77e]" /> Menu terlaris</CardTitle></CardHeader><CardContent className="space-y-3">{data.bestSellers.length ? data.bestSellers.map((item, index) => <div key={item.name}><div className="flex items-center justify-between text-sm"><span>{index + 1}. {item.name}</span><Badge>{item.quantity} terjual</Badge></div><div className="mt-2 h-1.5 rounded-full bg-[#302820]"><div className="h-full rounded-full bg-[#c5a16b]" style={{ width: `${Math.max(5, item.quantity / (data.bestSellers[0]?.quantity || 1) * 100)}%` }} /></div></div>) : <p className="text-sm text-[#796f64]">Belum ada item tercatat.</p>}</CardContent></Card>
      <Card><CardHeader><CardTitle>Stasiun Barista / Cook</CardTitle></CardHeader><CardContent className="space-y-3">{data.stations.map((station) => <div key={station.station} className="flex items-center justify-between rounded-xl border border-[#3c3329] bg-[#191715] p-4"><div><p className="font-semibold">{station.station === 'BAR' ? 'Bar' : 'Kitchen'}</p><p className="mt-1 text-xs text-[#95897b]">{station.ready} siap · {station.active} sedang dibuat</p></div><Badge>{station.total} item</Badge></div>)}{!data.stations.length && <p className="text-sm text-[#796f64]">Belum ada beban kerja.</p>}</CardContent></Card></div>
    <div className="grid gap-4 xl:grid-cols-2"><Card><CardHeader><CardTitle>Order per tahap</CardTitle></CardHeader><CardContent className="flex flex-wrap gap-2">{data.statuses.map((status) => <div key={status.status} className="min-w-32 flex-1 rounded-xl border border-[#3c3329] bg-[#191715] p-3"><p className="text-xs text-[#95897b]">{statusLabel(status.status)}</p><p className="mt-1 text-xl font-semibold">{status.count}</p></div>)}</CardContent></Card><Card><CardHeader><CardTitle>Staf operasional aktif</CardTitle></CardHeader><CardContent className="space-y-2">{data.staff.map((person) => <div key={person.id} className="flex items-center justify-between gap-3 rounded-lg bg-[#191715] px-3 py-2 text-sm"><span>{person.fullName} <span className="text-xs text-[#95897b]">· {person.shift}</span></span><div className="flex items-center gap-2"><Badge>{person.role === 'BARISTA' ? 'Barista / Cook' : 'Cashier / Waiters'}</Badge>{person.role === 'BARISTA' && <Badge tone="amber">{person.ordersCompleted} selesai</Badge>}</div></div>)}</CardContent></Card></div>
  </div>;
}
function statusLabel(status: string) { return ({ NEW: 'Order baru', WAITING_PAYMENT: 'Menunggu pembayaran', WAITING: 'Siap diproses', IN_PROGRESS: 'On process', READY: 'Ready to serve', SERVED: 'Done / served' } as Record<string, string>)[status] ?? status; }
