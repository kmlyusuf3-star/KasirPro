import { useEffect, useMemo, useState } from 'react';
import { Minus, Printer, Plus, Search, ShoppingCart, Trash2, Utensils, X } from 'lucide-react';
import { z } from 'zod';
import { api, getApiErrorMessage } from '@/lib/api';
import { rupiah } from '@/lib/format';
import { printOrderReceipt } from '@/lib/print';
import { loadMidtransSnap } from '@/lib/midtrans-snap';
import type { CafeOrder, MenuItem } from '@/types/cafe';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

interface CartLine {
  menu: MenuItem;
  quantity: number;
  note: string;
}

const orderFormSchema = z.object({
  channel: z.enum(['DINE_IN', 'TAKEAWAY']),
  customerPhone: z.string().trim().max(30),
  customerAddress: z.string().trim().max(240),
  priority: z.enum(['NORMAL', 'URGENT']),
  items: z.array(z.object({ menuItemId: z.number().int().positive(), quantity: z.number().int().positive(), note: z.string().max(200) })).min(1, 'Tambahkan minimal satu menu.'),
});

export function PosPage({ onChanged, appName = 'CafePro' }: { onChanged: () => void; appName?: string }) {
  const [menus, setMenus] = useState<MenuItem[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('Semua');
  const [channel, setChannel] = useState<'DINE_IN' | 'TAKEAWAY'>('DINE_IN');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [priority, setPriority] = useState<'NORMAL' | 'URGENT'>('NORMAL');
  const [orderNote, setOrderNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'QRIS'>('CASH');
  const [cashReceived, setCashReceived] = useState('');
  const [lastOrder, setLastOrder] = useState<CafeOrder | null>(null);
  const [lastCashReceived, setLastCashReceived] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [paymentIntent, setPaymentIntent] = useState<{ paymentOrderId: string; total: number; intentToken: string; token: string; redirectUrl: string; fingerprint: string } | null>(null);
  const [qrisPaid, setQrisPaid] = useState(false);

  async function loadOptions() {
    const menuResponse = await api.get<{ data: MenuItem[] }>('/menus');
    setMenus(menuResponse.data.data);
  }

  useEffect(() => { loadOptions().catch((reason: unknown) => setError(getApiErrorMessage(reason, 'Data kasir belum bisa dimuat.'))); }, []);

  const categories = ['Semua', ...new Set(menus.filter((menu) => menu.isAvailable).map((menu) => menu.category?.name ?? 'Lainnya'))];
  const filteredMenus = useMemo(() => menus.filter((menu) => menu.isAvailable && (activeCategory === 'Semua' || menu.category?.name === activeCategory) && menu.name.toLowerCase().includes(query.toLowerCase())), [menus, activeCategory, query]);
  const subtotal = cart.reduce((sum, line) => sum + line.menu.price * line.quantity, 0);
  useEffect(() => { setCashReceived(subtotal ? String(subtotal) : ''); }, [subtotal]);
  const orderFingerprint = JSON.stringify({
    channel, customerName, customerPhone, customerAddress, note: orderNote, priority,
    items: cart.map((line) => ({ menuItemId: line.menu.id, quantity: line.quantity, note: line.note })),
  });
  const qrisIntentMatches = Boolean(paymentIntent && paymentIntent.fingerprint === orderFingerprint);

  function addToCart(menu: MenuItem) {
    setCart((current) => {
      const exists = current.find((line) => line.menu.id === menu.id);
      if (exists) return current.map((line) => line.menu.id === menu.id ? { ...line, quantity: line.quantity + 1 } : line);
      return [...current, { menu, quantity: 1, note: '' }];
    });
  }

  function changeQuantity(menuId: number, amount: number) {
    setCart((current) => current.map((line) => line.menu.id === menuId ? { ...line, quantity: line.quantity + amount } : line).filter((line) => line.quantity > 0));
  }

  function validateDetails() {
    const result = orderFormSchema.safeParse({
      channel,
      customerPhone,
      customerAddress,
      priority,
      items: cart.map((line) => ({ menuItemId: line.menu.id, quantity: line.quantity, note: line.note })),
    });
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? 'Pesanan belum lengkap.');
      return null;
    }
    return { ...result.data, customerName, note: orderNote };
  }

  async function verifyQrisPayment(intent: NonNullable<typeof paymentIntent>, waitForMidtrans = false) {
    setError('');
    if (!paymentIntent) { setError('Tagihan QRIS tidak ditemukan.'); return; }
    setIsSending(true);
    try {
      for (let attempt = 0; attempt < (waitForMidtrans ? 5 : 1); attempt += 1) {
        const response = await api.post<{ paymentConfirmed: boolean; message: string }>('/orders/qris-payment/verify', {
          paymentOrderId: intent.paymentOrderId,
          total: intent.total,
          intentToken: intent.intentToken,
        });
        setQrisPaid(response.data.paymentConfirmed);
        setMessage(response.data.message);
        if (response.data.paymentConfirmed || attempt === 4 || !waitForMidtrans) break;
        await new Promise((resolve) => window.setTimeout(resolve, 1200));
      }
    } catch (reason) {
      setError(getApiErrorMessage(reason, 'Status pembayaran belum bisa diperiksa.'));
    } finally {
      setIsSending(false);
    }
  }

  async function openQris(intent: NonNullable<typeof paymentIntent>) {
    try {
      const snap = await loadMidtransSnap();
      snap.pay(intent.token, {
        onSuccess: () => { setMessage('Pembayaran diterima Snap. Memastikan status transaksi di Midtrans…'); void verifyQrisPayment(intent, true); },
        onPending: () => setMessage('QRIS tampil. Selesaikan pembayaran lalu periksa statusnya.'),
        onError: () => setError('Pembayaran QRIS belum berhasil. Kamu bisa mencoba kembali.'),
        onClose: () => { setMessage('Pembayaran ditutup. Memeriksa status Midtrans…'); void verifyQrisPayment(intent); },
      });
    } catch (reason) {
      setError(getApiErrorMessage(reason, 'Snap.js gagal dimuat. Buka tautan pembayaran QRIS.'));
    }
  }

  async function startQrisPayment() {
    setError('');
    setMessage('');
    const details = validateDetails();
    if (!details) return;
    if (!import.meta.env.VITE_MIDTRANS_CLIENT_KEY?.trim()) { setError('Isi VITE_MIDTRANS_CLIENT_KEY di frontend/.env sebelum memakai QRIS.'); return; }
    setIsSending(true);
    try {
      const response = await api.post<{ payment: { paymentOrderId: string; total: number; intentToken: string; token: string; redirectUrl: string } }>('/orders/qris-payment', details);
      const intent = { ...response.data.payment, fingerprint: orderFingerprint };
      setPaymentIntent(intent);
      setQrisPaid(false);
      setMessage(`Tagihan ${intent.paymentOrderId} sebesar ${rupiah(intent.total)} dibuat. Setelah lunas, tekan Buat pesanan.`);
      await openQris(intent);
    } catch (reason) {
      setError(getApiErrorMessage(reason, 'Tagihan QRIS belum berhasil dibuat.'));
    } finally {
      setIsSending(false);
    }
  }

  async function submitOrder() {
    setError('');
    setMessage('');
    setLastOrder(null);
    const details = validateDetails();
    if (!details) return;
    const tendered = Number(cashReceived);
    if (paymentMethod === 'CASH' && (!Number.isSafeInteger(tendered) || tendered < subtotal)) { setError('Nominal tunai harus sama dengan atau lebih besar dari total.'); return; }
    if (paymentMethod === 'QRIS' && (!paymentIntent || !qrisPaid || !qrisIntentMatches)) { setError('Selesaikan pembayaran QRIS dan pastikan detail keranjang tetap sama sebelum membuat pesanan.'); return; }

    const printWindow = window.open('', '_blank', 'width=360,height=680');
    if (printWindow) {
      printWindow.document.write('<!doctype html><html><head><title>Menyiapkan struk</title></head><body>Menyiapkan struk pesanan…</body></html>');
      printWindow.document.close();
    }
    setIsSending(true);
    try {
      const payment = paymentMethod === 'CASH'
        ? { method: 'CASH' as const, receivedAmount: tendered }
        : { method: 'QRIS' as const, paymentOrderId: paymentIntent!.paymentOrderId, intentToken: paymentIntent!.intentToken };
      const response = await api.post<{ data: { id: number; orderNumber: string } }>('/orders', { ...details, payment });
      const created = response.data.data;
      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setCustomerAddress('');
      setOrderNote('');
      setPriority('NORMAL');
      setPaymentIntent(null);
      setQrisPaid(false);
      onChanged();
      void loadOptions().catch(() => undefined);
      setMessage(`Pesanan ${created.orderNumber} lunas dan siap diproses. Struk dicetak otomatis.`);
      try {
        const detail = await api.get<{ data: CafeOrder }>('/orders/' + created.id);
        setLastOrder(detail.data.data);
        setLastCashReceived(paymentMethod === 'CASH' ? tendered : null);
        const printed = printOrderReceipt(detail.data.data, appName, {
          cashReceived: paymentMethod === 'CASH' ? tendered : undefined,
          printWindow: printWindow ?? undefined,
        });
        if (!printed) setError('Order berhasil dibuat, tetapi cetak otomatis terhalang browser. Gunakan tombol cetak struk.');
      } catch {
        if (printWindow && !printWindow.closed) printWindow.close();
        setError('Order berhasil dibuat. Detail struk belum termuat; cetak ulang dari Riwayat & Laporan.');
      }
    } catch (reason) {
      if (printWindow && !printWindow.closed) printWindow.close();
      setError(getApiErrorMessage(reason, 'Pesanan belum berhasil dikirim.'));
    } finally {
      setIsSending(false);
    }
  }
  return (
    <div className="space-y-5">
      <div><h2 className="text-2xl font-semibold">Orders</h2><p className="mt-1 text-sm text-[#95897b]">Pilih menu dan pembayaran. Pesanan masuk antrean setelah tombol Buat pesanan ditekan.</p></div>
      {error && <p role="alert" className="rounded-xl border border-[#613a32] bg-[#34221f] px-4 py-3 text-sm text-[#e0a18a]">{error}</p>}
      {message && <p role="status" className="rounded-xl border border-[#34513d] bg-[#1d2a21] px-4 py-3 text-sm text-[#a9c4ad]">{message}</p>}
      {paymentIntent && <Card className={qrisPaid && qrisIntentMatches ? 'border-[#34513d]' : 'border-[#806747]'}><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-semibold">{qrisPaid && qrisIntentMatches ? 'QRIS sudah lunas' : 'Tagihan QRIS'}</p><p className="mt-1 text-xs text-[#95897b]">{paymentIntent.paymentOrderId} · {rupiah(paymentIntent.total)}{!qrisIntentMatches ? ' · Detail keranjang berubah, kembalikan ke detail tagihan sebelum membuat order.' : ''}</p></div><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={isSending} onClick={() => void openQris(paymentIntent)}>Buka QRIS lagi</Button><Button size="sm" variant="outline" disabled={isSending} onClick={() => void verifyQrisPayment(paymentIntent)}>Periksa pembayaran</Button><a className="inline-flex min-h-9 items-center rounded-xl border border-[#594a38] px-3 text-xs text-[#d8c7ad] underline" href={paymentIntent.redirectUrl} target="_blank" rel="noreferrer">Buka tautan</a></div></CardContent></Card>}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card>
          <CardHeader className="gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><CardTitle>Pilih menu</CardTitle><CardDescription className="mt-1">Menu tidak tersedia otomatis disembunyikan.</CardDescription></div><Badge>{filteredMenus.length} pilihan</Badge></div>
            <div className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#796f64]" /><Input className="pl-9" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari menu…" /></div>
            <div className="flex gap-2 overflow-x-auto pb-1">{categories.map((category) => <Button key={category} size="sm" variant={activeCategory === category ? 'default' : 'outline'} className="shrink-0" onClick={() => setActiveCategory(category)}>{category}</Button>)}</div>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filteredMenus.map((menu) => <button key={menu.id} onClick={() => addToCart(menu)} className="group rounded-2xl border border-[#3c3329] bg-[#191715] p-4 text-left transition-colors hover:border-[#806747] hover:bg-[#2b241c]"><div className="flex items-start justify-between gap-3"><span className="grid size-10 place-items-center rounded-xl bg-[#342b20] text-[#d8b77e]">{menu.station === 'BAR' ? '☕' : <Utensils size={19} />}</span><Badge tone={menu.station === 'BAR' ? 'blue' : 'amber'}>{menu.station === 'BAR' ? 'Bar' : 'Dapur'}</Badge></div><p className="mt-4 font-semibold">{menu.name}</p><p className="mt-1 line-clamp-2 min-h-8 text-xs text-[#95897b]">{menu.description || menu.category?.name || 'Menu CafePro'}</p><div className="mt-4 flex items-center justify-between"><span className="font-semibold text-[#d8c7ad]">{rupiah(menu.price)}</span><span className="grid size-8 place-items-center rounded-lg bg-[#c5a16b] text-[#201a13] transition-transform group-hover:scale-105"><Plus size={17} /></span></div></button>)}
            </div>
            {!filteredMenus.length && <p className="rounded-xl border border-dashed border-[#3c3329] p-8 text-center text-sm text-[#796f64]">Belum ada menu yang cocok. Owner bisa menambahkan menu di halaman Menu & Kategori.</p>}
          </CardContent>
        </Card>

        <Card className="lg:sticky lg:top-24 lg:max-h-[calc(100vh-7.5rem)] lg:overflow-y-auto">
          <CardHeader className="flex-row items-center justify-between"><div><CardTitle className="flex items-center gap-2"><ShoppingCart size={17} className="text-[#d8b77e]" /> Keranjang</CardTitle><CardDescription className="mt-1">{cart.reduce((sum, line) => sum + line.quantity, 0)} item</CardDescription></div><Button variant="ghost" size="sm" onClick={() => setCart([])} disabled={!cart.length}><X size={14} /> Kosongkan</Button></CardHeader>
          <CardContent>
            <div className="space-y-3">
              {cart.map((line) => <div key={line.menu.id} className="rounded-xl border border-[#3c3329] bg-[#191715] p-3"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate text-sm font-medium">{line.menu.name}</p><p className="mt-1 text-xs text-[#95897b]">{rupiah(line.menu.price)} / item</p></div><p className="text-sm font-semibold">{rupiah(line.menu.price * line.quantity)}</p></div><div className="mt-3 flex items-center justify-between"><div className="flex items-center gap-2"><Button variant="outline" size="icon" className="size-7" onClick={() => changeQuantity(line.menu.id, -1)} aria-label="Kurangi jumlah"><Minus size={13} /></Button><span className="w-5 text-center text-sm">{line.quantity}</span><Button variant="outline" size="icon" className="size-7" onClick={() => changeQuantity(line.menu.id, 1)} aria-label="Tambah jumlah"><Plus size={13} /></Button></div><button onClick={() => setCart((current) => current.filter((item) => item.menu.id !== line.menu.id))} className="text-[#95897b] hover:text-[#e0a18a]" aria-label={`Hapus ${line.menu.name}`}><Trash2 size={15} /></button></div><Input className="mt-3 h-8 text-xs" value={line.note} onChange={(event) => setCart((current) => current.map((item) => item.menu.id === line.menu.id ? { ...item, note: event.target.value } : item))} placeholder="Catatan item, misalnya less ice" /></div>)}
              {!cart.length && <div className="rounded-xl border border-dashed border-[#3c3329] p-7 text-center text-sm text-[#796f64]">Klik menu di sebelah kiri buat mulai pesanan.</div>}
            </div>

            <div className="mt-4 space-y-3 border-t border-[#3c3329] pt-4">
              <label className="grid gap-2 text-xs text-[#95897b]">Jenis pesanan<select value={channel} onChange={(event) => setChannel(event.target.value as 'DINE_IN' | 'TAKEAWAY')} className="h-10 rounded-xl border border-[#594a38] bg-[#171513] px-3 text-sm text-[#eee7dc]"><option value="DINE_IN">Makan di tempat</option><option value="TAKEAWAY">Dibawa pulang</option></select></label>
              <label className="grid gap-2 text-xs text-[#95897b]">Nama pelanggan (opsional)<Input value={customerName} onChange={(event) => setCustomerName(event.target.value)} placeholder="Nama untuk dipanggil" /></label>
              <label className="grid gap-2 text-xs text-[#95897b]">Nomor telepon<Input value={customerPhone} onChange={(event) => setCustomerPhone(event.target.value)} placeholder="Opsional" /></label>
              {channel === 'TAKEAWAY' && <label className="grid gap-2 text-xs text-[#95897b]">Alamat / catatan takeaway<Input value={customerAddress} onChange={(event) => setCustomerAddress(event.target.value)} placeholder="Alamat pelanggan" /></label>}
              <label className="grid gap-2 text-xs text-[#95897b]">Prioritas<select value={priority} onChange={(event) => setPriority(event.target.value as typeof priority)} className="h-10 rounded-xl border border-[#594a38] bg-[#171513] px-3 text-sm text-[#eee7dc]"><option value="NORMAL">Normal</option><option value="URGENT">Prioritas</option></select></label>
              <label className="grid gap-2 text-xs text-[#95897b]">Catatan pesanan (opsional)<Input value={orderNote} onChange={(event) => setOrderNote(event.target.value)} placeholder="Catatan untuk semua item" /></label>
              <div className="flex items-center justify-between pt-1"><span className="text-sm text-[#95897b]">Total sementara</span><span className="text-lg font-semibold">{rupiah(subtotal)}</span></div>
              <div className="grid gap-3 rounded-xl border border-[#3c3329] bg-[#191715] p-3"><label className="grid gap-2 text-xs text-[#95897b]">Metode pembayaran<select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as typeof paymentMethod)} className="h-10 rounded-xl border border-[#594a38] bg-[#171513] px-3 text-sm text-[#eee7dc]"><option value="CASH">Tunai</option><option value="QRIS">QRIS · Midtrans</option></select></label>{paymentMethod === 'CASH' ? <label className="grid gap-2 text-xs text-[#95897b]">Uang diterima<Input type="number" min={subtotal} step="500" value={cashReceived} onChange={(event) => setCashReceived(event.target.value)} /><span className="text-[11px] text-[#796f64]">Kembalian: {rupiah(Math.max(0, Number(cashReceived || 0) - subtotal))}</span></label> : <p className="text-[11px] leading-5 text-[#796f64]">Tekan Pembayaran untuk membuka QRIS Midtrans. Setelah lunas, tekan Buat pesanan agar order masuk antrean.</p>}</div>
              {paymentMethod === 'CASH'
                ? <Button className="w-full" size="lg" onClick={() => void submitOrder()} disabled={!cart.length || isSending}>{isSending ? 'Memproses…' : 'Buat pesanan'}</Button>
                : !paymentIntent
                  ? <Button className="w-full" size="lg" onClick={() => void startQrisPayment()} disabled={!cart.length || isSending}>{isSending ? 'Menyiapkan pembayaran…' : 'Pembayaran'}</Button>
                  : qrisPaid && qrisIntentMatches
                    ? <Button className="w-full" size="lg" onClick={() => void submitOrder()} disabled={!cart.length || isSending}>{isSending ? 'Membuat pesanan…' : 'Buat pesanan'}</Button>
                    : <Button className="w-full" size="lg" variant="outline" onClick={() => void verifyQrisPayment(paymentIntent)} disabled={!cart.length || isSending}>{isSending ? 'Memeriksa…' : 'Periksa pembayaran QRIS'}</Button>}
            </div>
          </CardContent>
        </Card>
      </div>
      {lastOrder && <Card className="border-[#34513d]"><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-semibold">Struk siap dicetak</p><p className="mt-1 text-xs text-[#95897b]">{lastOrder.orderNumber} · {rupiah(lastOrder.total)} · {lastOrder.payments?.[0]?.method ?? paymentMethod}</p></div><Button onClick={() => printOrderReceipt(lastOrder, appName, { cashReceived: lastCashReceived ?? undefined })}><Printer size={15} /> Cetak struk 57×50 mm</Button></CardContent></Card>}
    </div>
  );
}
