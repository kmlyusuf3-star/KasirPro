import { useEffect, useState, type FormEvent } from 'react';
import { ArrowDownToLine, Coffee, Edit3, Eye, EyeOff, Plus, Save, Search, Utensils } from 'lucide-react';
import { api, getApiErrorMessage } from '@/lib/api';
import { rupiah } from '@/lib/format';
import { menuFormSchema, categoryFormSchema } from '@/lib/schemas';
import type { Category, MenuItem, Station } from '@/types/cafe';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

interface MenusPageProps {
  refreshKey: number;
  onChanged: () => void;
}

interface MenuFormState { name: string; description: string; price: string; categoryId: string; station: Station; imageUrl: string; isBundle: boolean; stockQuantity: string; unitLabel: string; components: { menuItemId: number; quantity: number }[]; priceChangeReason: string }
const blankForm: MenuFormState = { name: '', description: '', price: '', categoryId: '', station: 'BAR', imageUrl: '', isBundle: false, stockQuantity: '', unitLabel: 'porsi', components: [], priceChangeReason: '' };

export function MenusPage({ refreshKey, onChanged }: MenusPageProps) {
  const [menus, setMenus] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [form, setForm] = useState(blankForm);
  const [categoryName, setCategoryName] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [menuModalOpen, setMenuModalOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [priceHistory, setPriceHistory] = useState<{ id: number; menuName: string; oldPrice: number; newPrice: number; reason: string; changedBy: string; createdAt: string }[]>([]);
  const [search, setSearch] = useState('');
  const [componentMenuId, setComponentMenuId] = useState('');
  const [componentQuantity, setComponentQuantity] = useState('1');
  const [catalogFilter, setCatalogFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE' | 'BUNDLE' | 'SINGLE'>('ALL');

  async function loadData() {
    const [menuResponse, categoryResponse, priceResponse] = await Promise.all([
      api.get<{ data: MenuItem[] }>('/menus'),
      api.get<{ data: Category[] }>('/menus/categories'),
      api.get<{ data: { id: number; menuName: string; oldPrice: number; newPrice: number; reason: string; changedBy: string; createdAt: string }[] }>('/menus/price-history'),
    ]);
    setMenus(menuResponse.data.data);
    setCategories(categoryResponse.data.data);
    setPriceHistory(priceResponse.data.data);
  }

  useEffect(() => {
    loadData().catch((reason: unknown) => setError(getApiErrorMessage(reason, 'Data menu belum bisa dimuat.')));
  }, [refreshKey]);

  async function handleCategorySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(''); setMessage('');
    const result = categoryFormSchema.safeParse({ name: categoryName });
    if (!result.success) { setError(result.error.issues[0]?.message ?? 'Kategori belum benar.'); return; }
    try {
      await api.post('/menus/categories', result.data);
      setCategoryName('');
      setMessage('Kategori berhasil dibuat.');
      await loadData();
      onChanged();
    } catch (reason) { setError(getApiErrorMessage(reason, 'Kategori belum berhasil dibuat.')); }
  }

  async function handleMenuSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(''); setMessage('');
    const result = menuFormSchema.safeParse({ ...form, stockQuantity: form.stockQuantity === '' ? null : Number(form.stockQuantity) });
    if (!result.success) { setError(result.error.issues[0]?.message ?? 'Data menu belum benar.'); return; }
    try {
      if (editingId) await api.patch(`/menus/${editingId}`, result.data);
      else await api.post('/menus', result.data);
      setForm(blankForm); setEditingId(null);
      setMenuModalOpen(false);
      setMessage(editingId ? 'Menu berhasil diperbarui.' : 'Menu berhasil ditambahkan.');
      await loadData();
      onChanged();
    } catch (reason) { setError(getApiErrorMessage(reason, 'Menu belum berhasil disimpan.')); }
  }

  function startEditing(menu: MenuItem) {
    setEditingId(menu.id);
    setForm({ name: menu.name, description: menu.description ?? '', price: String(menu.price), categoryId: String(menu.categoryId), station: menu.station, imageUrl: menu.imageUrl ?? '', isBundle: menu.isBundle, stockQuantity: menu.stockQuantity == null ? '' : String(menu.stockQuantity), unitLabel: menu.unitLabel, components: menu.components?.map((part) => ({ menuItemId: part.componentMenuId, quantity: part.quantity })) ?? [], priceChangeReason: '' });
    setMessage(''); setError('');
    setMenuModalOpen(true);
  }

  async function toggleAvailability(menu: MenuItem) {
    setError(''); setMessage('');
    try {
      if (menu.isAvailable) await api.delete(`/menus/${menu.id}`);
      else await api.patch(`/menus/${menu.id}`, { isAvailable: true });
      setMessage(menu.isAvailable ? 'Menu ditandai habis.' : 'Menu tersedia lagi.');
      await loadData();
      onChanged();
    } catch (reason) { setError(getApiErrorMessage(reason, 'Status menu belum berhasil diubah.')); }
  }

  function addBundleComponent() {
    const id = Number(componentMenuId); const quantity = Number(componentQuantity);
    if (!id || !quantity) return;
    setForm((current) => ({ ...current, isBundle: true, components: [...current.components, { menuItemId: id, quantity }] }));
    setComponentMenuId(''); setComponentQuantity('1');
  }

  const visibleMenus = menus.filter((menu) => `${menu.name} ${menu.category?.name ?? ''}`.toLowerCase().includes(search.toLowerCase()) && (catalogFilter === 'ALL' || (catalogFilter === 'ACTIVE' && menu.isAvailable) || (catalogFilter === 'INACTIVE' && !menu.isAvailable) || (catalogFilter === 'BUNDLE' && menu.isBundle) || (catalogFilter === 'SINGLE' && !menu.isBundle)));
  function exportMenus() {
    const rows = [['Nama', 'Kategori', 'Tipe', 'Stasiun', 'Harga', 'Stok', 'Status'], ...visibleMenus.map((menu) => [menu.name, menu.category?.name ?? '', menu.isBundle ? 'Bundling' : 'Menu', menu.station, String(menu.price), menu.stockQuantity == null ? '' : String(menu.stockQuantity), menu.isAvailable ? 'Tersedia' : 'Nonaktif'])];
    const csv = rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(',')).join('\r\n');
    const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })); link.download = `CafePro-katalog-${new Date().toISOString().slice(0, 10)}.csv`; link.click(); URL.revokeObjectURL(link.href);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-2xl font-semibold">Menu & kategori</h2><p className="mt-1 text-sm text-[#95897b]">Atur produk yang muncul di kasir dan tentukan antreannya ke bar atau dapur.</p></div><Button onClick={() => { setEditingId(null); setForm(blankForm); setError(''); setMenuModalOpen(true); }}><Plus size={15} /> Tambah menu</Button></div>
      {error && <p role="alert" className="rounded-xl border border-[#613a32] bg-[#34221f] px-4 py-3 text-sm text-[#e0a18a]">{error}</p>}
      {message && <p role="status" className="rounded-xl border border-[#34513d] bg-[#1d2a21] px-4 py-3 text-sm text-[#a9c4ad]">{message}</p>}

      <div className="grid gap-5 xl:grid-cols-1">
        {menuModalOpen && <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/70 p-4" onClick={() => setMenuModalOpen(false)}><Card className="my-auto max-h-[92vh] w-full max-w-3xl overflow-y-auto" onClick={(event) => event.stopPropagation()}>
          <CardHeader className="flex-row items-start justify-between"><div><CardTitle>{editingId ? 'Edit menu' : 'Tambah menu'}</CardTitle><CardDescription>Data ini disimpan di PostgreSQL kafe.</CardDescription></div><Button type="button" variant="ghost" onClick={() => setMenuModalOpen(false)}>Tutup</Button></CardHeader>
          <CardContent>
            <form onSubmit={handleMenuSubmit} className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-2 text-sm text-[#bcb2a6] sm:col-span-2">Nama menu<Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Contoh: Iced Latte" /></label>
              <label className="grid gap-2 text-sm text-[#bcb2a6]">Harga (rupiah)<Input type="number" min="1" step="1" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} placeholder="25000" /></label>
              <label className="grid gap-2 text-sm text-[#bcb2a6]">Kategori
                <select value={form.categoryId} onChange={(event) => setForm({ ...form, categoryId: event.target.value })} className="h-10 rounded-xl border border-[#594a38] bg-[#171513] px-3 text-sm text-[#eee7dc] outline-none focus:border-[#c5a16b]"><option value="">Pilih kategori</option>{categories.filter((category) => category.isActive).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
              </label>
              <label className="grid gap-2 text-sm text-[#bcb2a6] sm:col-span-2">Keterangan<Input value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Opsional, misalnya espresso dan susu" /></label>
              <label className="grid gap-2 text-sm text-[#bcb2a6] sm:col-span-2">URL gambar menu<Input value={form.imageUrl} onChange={(event) => setForm({ ...form, imageUrl: event.target.value })} placeholder="https://…" /></label>
              <label className="grid gap-2 text-sm text-[#bcb2a6] sm:col-span-2">Dibuat di
                <select value={form.station} onChange={(event) => setForm({ ...form, station: event.target.value as Station })} className="h-10 rounded-xl border border-[#594a38] bg-[#171513] px-3 text-sm text-[#eee7dc] outline-none focus:border-[#c5a16b]"><option value="BAR">Bar / minuman</option><option value="KITCHEN">Dapur / makanan</option></select>
              </label>
              <label className="grid gap-2 text-sm text-[#bcb2a6]">Stok (opsional)<Input type="number" min="0" step="1" value={form.stockQuantity} onChange={(event) => setForm({ ...form, stockQuantity: event.target.value })} placeholder="Kosong = tanpa batas" /></label>
              <label className="grid gap-2 text-sm text-[#bcb2a6]">Satuan<Input value={form.unitLabel} onChange={(event) => setForm({ ...form, unitLabel: event.target.value })} placeholder="porsi" /></label>
              <label className="flex items-center gap-2 text-sm text-[#bcb2a6] sm:col-span-2"><input type="checkbox" checked={form.isBundle} onChange={(event) => setForm({ ...form, isBundle: event.target.checked })} /> Produk ini paket bundling</label>
              {form.isBundle && <div className="space-y-2 rounded-xl border border-[#3c3329] p-3 sm:col-span-2"><p className="text-xs font-semibold text-[#d8c7ad]">Menu penyusun paket</p><div className="flex flex-wrap gap-2"><select value={componentMenuId} onChange={(event) => setComponentMenuId(event.target.value)} className="h-9 min-w-44 flex-1 rounded-lg border border-[#594a38] bg-[#171513] px-2 text-sm text-[#eee7dc]"><option value="">Pilih menu</option>{menus.filter((menu) => !menu.isBundle && menu.id !== editingId).map((menu) => <option key={menu.id} value={menu.id}>{menu.name}</option>)}</select><Input className="w-24" type="number" min="1" max="50" value={componentQuantity} onChange={(event) => setComponentQuantity(event.target.value)} /><Button type="button" size="sm" variant="outline" onClick={addBundleComponent}><Plus size={14} /> Tambah item</Button></div>{form.components.map((part, index) => <div key={`${part.menuItemId}-${index}`} className="flex items-center justify-between rounded-lg bg-[#191715] px-3 py-2 text-xs"><span>{menus.find((menu) => menu.id === part.menuItemId)?.name ?? `Menu #${part.menuItemId}`} × {part.quantity}</span><button type="button" className="text-[#e0a18a]" onClick={() => setForm({ ...form, components: form.components.filter((_, itemIndex) => itemIndex !== index) })}>Hapus</button></div>)}</div>}
              {editingId && <label className="grid gap-2 text-sm text-[#bcb2a6] sm:col-span-2">Alasan perubahan harga<Input value={form.priceChangeReason} onChange={(event) => setForm({ ...form, priceChangeReason: event.target.value })} placeholder="Wajib diisi bila harga berubah" /></label>}
              <div className="flex gap-2 sm:col-span-2"><Button type="submit"><Save size={15} /> {editingId ? 'Simpan perubahan' : 'Tambah menu'}</Button><Button type="button" variant="outline" onClick={() => { setEditingId(null); setForm(blankForm); setMenuModalOpen(false); }}>Batal</Button></div>
            </form>
          </CardContent>
        </Card></div>}

        <Card>
          <CardHeader><CardTitle>Kategori menu</CardTitle><CardDescription>Contoh kategori: Kopi, Non-kopi, Makanan ringan.</CardDescription></CardHeader>
          <CardContent>
            <form onSubmit={handleCategorySubmit} className="flex gap-2"><Input value={categoryName} onChange={(event) => setCategoryName(event.target.value)} placeholder="Nama kategori baru" /><Button type="submit"><Plus size={16} /> Tambah</Button></form>
            <div className="mt-4 flex flex-wrap gap-2">{categories.map((category) => <Badge key={category.id} tone={category.isActive ? 'default' : 'red'}>{category.name}</Badge>)}</div>
            {!categories.length && <p className="mt-4 text-sm text-[#796f64]">Belum ada kategori. Buat satu sebelum menambahkan menu.</p>}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3"><div><CardTitle>Daftar menu</CardTitle><CardDescription className="mt-1">Menu tunggal, paket bundling, harga, stok, dan status.</CardDescription></div><div className="flex flex-wrap gap-2"><Input className="w-48" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari menu" /><select value={catalogFilter} onChange={(event) => setCatalogFilter(event.target.value as typeof catalogFilter)} className="h-10 rounded-xl border border-[#594a38] bg-[#171513] px-2 text-xs text-[#eee7dc]"><option value="ALL">Semua menu</option><option value="ACTIVE">Tersedia</option><option value="INACTIVE">Nonaktif</option><option value="BUNDLE">Bundling</option><option value="SINGLE">Menu tunggal</option></select><Button variant="outline" size="sm" onClick={exportMenus}><ArrowDownToLine size={14} /> CSV</Button><Badge>{visibleMenus.length} menu</Badge></div></CardHeader>
        <CardContent>
          <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {visibleMenus.map((menu) => (
              <article key={menu.id} className="flex min-w-0 items-center gap-3 rounded-xl border border-[#3c3329] bg-[#191715] p-4">
                <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#342b20] text-[#d8b77e]">{menu.station === 'BAR' ? <Coffee size={21} /> : <Utensils size={21} />}</div>
                <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="truncate text-sm font-semibold">{menu.name}</p><Badge tone={menu.isAvailable ? 'green' : 'red'}>{menu.isAvailable ? 'Tersedia' : 'Nonaktif'}</Badge>{menu.isBundle && <Badge>Paket bundling</Badge>}</div><p className="mt-1 truncate text-xs text-[#95897b]">{menu.category?.name ?? 'Tanpa kategori'} · {menu.station === 'BAR' ? 'Bar' : 'Dapur'} · {menu.stockQuantity == null ? 'Stok tidak dibatasi' : `Stok ${menu.stockQuantity} ${menu.unitLabel}`}</p><p className="mt-1 text-sm font-medium text-[#d8c7ad]">{rupiah(menu.price)}</p></div>
                <div className="flex shrink-0 flex-col gap-1"><Button variant="ghost" size="icon" className="size-8" onClick={() => startEditing(menu)} aria-label={`Edit ${menu.name}`}><Edit3 size={15} /></Button><Button variant="ghost" size="icon" className="size-8" onClick={() => void toggleAvailability(menu)} aria-label={menu.isAvailable ? `Tandai habis ${menu.name}` : `Aktifkan ${menu.name}`} title={menu.isAvailable ? 'Tandai habis' : 'Aktifkan menu'}>{menu.isAvailable ? <EyeOff size={15} className="text-[#b87a69]" /> : <Eye size={15} className="text-[#a9c4ad]" />}</Button></div>
              </article>
            ))}
          </div>
          {!menus.length && <p className="rounded-xl border border-dashed border-[#3c3329] p-8 text-center text-sm text-[#796f64]">Daftar menu masih kosong. Tambahkan kategori dan menu pertama di atas.</p>}
        </CardContent>
      </Card>
      <Card><CardHeader><CardTitle>Riwayat harga</CardTitle><CardDescription>Harga lama dan baru, alasan, pelaku, serta waktu perubahan.</CardDescription></CardHeader><CardContent className="space-y-2">{priceHistory.slice(0, 30).map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#3c3329] bg-[#191715] px-3 py-2 text-xs"><span className="font-medium">{item.menuName}</span><span>{rupiah(item.oldPrice)} → {rupiah(item.newPrice)}</span><span className="text-[#95897b]">{item.reason} · {item.changedBy} · {new Date(item.createdAt).toLocaleString('id-ID')}</span></div>)}{!priceHistory.length && <p className="text-sm text-[#796f64]">Belum ada perubahan harga.</p>}</CardContent></Card>
    </div>
  );
}
