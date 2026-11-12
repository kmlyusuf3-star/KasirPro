import { useCallback, useEffect, useMemo, useState } from 'react';
import { BellRing, ChefHat, CircleCheck, Clock3, RefreshCw } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { api, getApiErrorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { CafeOrder, OrderItem, Station } from '@/types/cafe';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export function BaristaWorkspacePage() {
  const { user } = useAuth();
  const station: Station = user?.role === 'KITCHEN' ? 'KITCHEN' : 'BAR';
  const stationName = station === 'BAR' ? 'Bar' : 'Kitchen';
  const [orders, setOrders] = useState<CafeOrder[]>([]);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [helpDetails, setHelpDetails] = useState('');
  const [helpSent, setHelpSent] = useState(false);

  const load = useCallback(async () => {
    const response = await api.get<{ data: CafeOrder[] }>('/orders/queue');
    setOrders(response.data.data);
  }, []);

  useEffect(() => {
    load().catch((reason: unknown) => setError(getApiErrorMessage(reason)));
    const timer = window.setInterval(() => load().catch(() => undefined), 5000);
    return () => window.clearInterval(timer);
  }, [load]);

  const activeOrders = useMemo(
    () => orders.filter((order) => order.paymentStatus === 'PAID' && !['SERVED', 'CANCELLED', 'READY'].includes(order.status)),
    [orders],
  );

  async function startStationItems(order: CafeOrder) {
    const pendingItems = order.items.filter((item) => item.station === station && item.status === 'WAITING');
    if (!pendingItems.length) return;
    setBusyId(order.id);
    setError('');
    try {
      for (const item of pendingItems) await api.patch('/orders/' + order.id + '/items/' + item.id + '/status', { status: 'MAKING' });
      await load();
    } catch (reason) {
      setError(getApiErrorMessage(reason, 'Order belum berhasil dimulai.'));
    } finally {
      setBusyId(null);
    }
  }

  async function toggleReady(order: CafeOrder, item: OrderItem) {
    const nextStatus = item.status === 'READY' ? 'MAKING' : 'READY';
    setBusyId(order.id);
    setError('');
    try {
      await api.patch('/orders/' + order.id + '/items/' + item.id + '/status', { status: nextStatus });
      await load();
    } catch (reason) {
      setError(getApiErrorMessage(reason, 'Checklist belum berhasil disimpan.'));
    } finally {
      setBusyId(null);
    }
  }

  async function markOrderReady(order: CafeOrder) {
    setBusyId(order.id);
    setError('');
    try {
      await api.post('/orders/' + order.id + '/ready');
      await load();
    } catch (reason) {
      setError(getApiErrorMessage(reason, 'Order belum bisa ditandai siap.'));
    } finally {
      setBusyId(null);
    }
  }

  async function askHelp() {
    setError('');
    setHelpSent(false);
    try {
      await api.post('/orders/help', { station, details: helpDetails.trim() || 'Butuh bantuan di workspace.' });
      setHelpSent(true);
      setHelpDetails('');
    } catch (reason) {
      setError(getApiErrorMessage(reason));
    }
  }

  const myWorkCount = activeOrders.reduce((sum, order) => sum + order.items.filter((item) => item.station === station && item.status !== 'READY').length, 0);
  const myReadyCount = activeOrders.reduce((sum, order) => sum + order.items.filter((item) => item.station === station && item.status === 'READY').length, 0);

  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><Badge tone="amber"><ChefHat size={13} /> Layar kerja · {stationName}</Badge><h2 className="mt-2 text-2xl font-semibold">Workspace {stationName}</h2><p className="mt-1 text-sm text-[#95897b]">Mulai item di stasiunmu, lalu centang Checklist Ready. Status tersimpan untuk semua akun staf.</p></div>
      <Button variant="outline" className="min-h-11" onClick={() => void load()}><RefreshCw size={15} /> Segarkan antrean</Button>
    </div>
    {error && <p role="alert" className="rounded-xl border border-[#613a32] bg-[#34221f] p-3 text-sm text-[#e0a18a]">{error}</p>}
    <div className="grid gap-3 sm:grid-cols-3">
      <Card><CardContent className="p-5"><p className="text-xs text-[#95897b]">Order aktif</p><p className="mt-2 text-2xl font-semibold">{activeOrders.length}</p></CardContent></Card>
      <Card><CardContent className="p-5"><p className="text-xs text-[#95897b]">Item {stationName} diproses</p><p className="mt-2 text-2xl font-semibold">{myWorkCount}</p></CardContent></Card>
      <Card><CardContent className="p-5"><p className="text-xs text-[#95897b]">Item {stationName} ready</p><p className="mt-2 text-2xl font-semibold">{myReadyCount}</p></CardContent></Card>
    </div>
    <Card><CardContent className="flex flex-wrap items-end gap-3 p-4">
      <div className="mr-auto"><p className="text-sm font-semibold">Butuh bantuan?</p><p className="mt-1 text-xs text-[#95897b]">Tim kasir menerima notifikasi bantuan dari {stationName}.</p></div>
      <label className="grid min-w-48 flex-1 gap-1 text-xs text-[#95897b]">Kendala singkat<input value={helpDetails} onChange={(event) => setHelpDetails(event.target.value)} placeholder="Contoh: mesin perlu bantuan" className="h-11 rounded-lg border border-[#594a38] bg-[#171513] px-3 text-sm text-[#eee7dc]" /></label>
      <Button className="min-h-11" onClick={() => void askHelp()}><BellRing size={15} /> Minta bantuan</Button>
      {helpSent && <span role="status" className="text-xs text-[#a9c4ad]">Permintaan terkirim.</span>}
    </CardContent></Card>
    <div className="grid gap-4 2xl:grid-cols-2">
      {activeOrders.map((order) => {
        const items = order.items.filter((item) => !['SERVED', 'CANCELLED'].includes(item.status));
        const pendingForStation = items.some((item) => item.station === station && item.status === 'WAITING');
        const activeItems = items.filter((item) => item.status !== 'CANCELLED');
        const everyItemReady = activeItems.length > 0 && activeItems.every((item) => item.status === 'READY');
        const canMarkReady = everyItemReady && order.status === 'IN_PROGRESS';
        return <Card key={order.id} className="overflow-hidden">
          <div className={'h-1 ' + (order.priority === 'URGENT' ? 'bg-[#d97966]' : 'bg-[#c5a16b]')} />
          <CardContent className="space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><p className="text-xs font-semibold tracking-wide text-[#d8b77e]">{order.orderNumber}</p><h3 className="mt-1 text-lg font-semibold">{order.customerName || order.channel.replace('_', ' ')}</h3><p className="mt-1 flex items-center gap-1 text-xs text-[#95897b]"><Clock3 size={12} /> {formatDateTime(order.createdAt)}</p></div>
              <div className="flex flex-wrap gap-2"><Badge>{statusLabel(order.status)}</Badge>{order.priority === 'URGENT' && <Badge tone="red">Prioritas</Badge>}</div>
            </div>
            <div className="space-y-2">
              {items.map((item) => {
                const isMyStation = item.station === station;
                const isReady = item.status === 'READY';
                return <div key={item.id} className="flex flex-col gap-3 rounded-xl border border-[#3c3329] bg-[#191715] p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0"><p className="text-sm font-medium">{item.quantity}× {item.menuName}</p>{item.note && <p className="mt-1 text-xs text-[#95897b]">{item.note}</p>}<div className="mt-2 flex flex-wrap items-center gap-2"><Badge tone={isMyStation ? 'blue' : undefined}>{item.station === 'BAR' ? 'Bar' : 'Kitchen'} · {itemStatus(item.status)}</Badge>{!isMyStation && <span className="text-[11px] text-[#796f64]">Dicek oleh stasiun lain</span>}</div></div>
                  {isMyStation && item.status === 'MAKING' && <Button aria-pressed={false} className="min-h-11 w-full shrink-0 sm:w-auto" onClick={() => void toggleReady(order, item)} disabled={busyId === order.id}><CircleCheck size={16} /> Checklist Ready</Button>}
                  {isMyStation && isReady && <Button aria-pressed={true} variant="outline" className="min-h-11 w-full shrink-0 border-[#34513d] text-[#a9c4ad] sm:w-auto" onClick={() => void toggleReady(order, item)} disabled={busyId === order.id}><CircleCheck size={16} /> Ready · batalkan cek</Button>}
                </div>;
              })}
            </div>
            <div className="flex flex-wrap gap-2 border-t border-[#302820] pt-3">
              {pendingForStation && <Button className="min-h-11" onClick={() => void startStationItems(order)} disabled={busyId === order.id}><ChefHat size={15} /> On Process · {stationName}</Button>}
              {order.status === 'IN_PROGRESS' && <Button className="min-h-11" onClick={() => void markOrderReady(order)} disabled={!canMarkReady || busyId === order.id}><CircleCheck size={15} /> Order Ready</Button>}
              {order.status === 'IN_PROGRESS' && !everyItemReady && <span className="self-center text-xs text-[#796f64]">Checklist semua menu untuk mengaktifkan Order Ready.</span>}
            </div>
          </CardContent>
        </Card>;
      })}
      {!activeOrders.length && <Card className="2xl:col-span-2"><CardContent className="p-12 text-center"><ChefHat className="mx-auto text-[#796f64]" size={30} /><p className="mt-3 font-medium">Antrean {stationName} kosong</p><p className="mt-1 text-sm text-[#95897b]">Order lunas akan muncul dan tersinkron otomatis ke akun Barista dan Kitchen.</p></CardContent></Card>}
    </div>
  </div>;
}

function statusLabel(status: string) {
  return ({ NEW: 'Order baru', WAITING_PAYMENT: 'Menunggu pembayaran', WAITING: 'Menunggu', IN_PROGRESS: 'On process', READY: 'Ready to serve', SERVED: 'Selesai', CANCELLED: 'Dibatalkan' } as Record<string, string>)[status] ?? status;
}

function itemStatus(status: string) {
  return ({ WAITING: 'Menunggu', MAKING: 'On process', READY: 'Checklist ready', SERVED: 'Selesai' } as Record<string, string>)[status] ?? status;
}
