import { useEffect, useState } from 'react';
import {
  ChefHat, Coffee, LogOut, Menu as MenuIcon, MonitorPlay, ReceiptText,
  ShoppingCart, X,
} from 'lucide-react';
import { UsersRound } from 'lucide-react';
import { AuthProvider, useAuth, type UserRole } from '@/contexts/AuthContext';
import { AuthScreen } from '@/components/AuthScreen';
import { NotificationBell } from '@/components/NotificationBell';
import { PWAInstallButton } from '@/components/PWAInstallButton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { MenusPage } from '@/pages/MenusPage';
import { PosPage } from '@/pages/PosPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { BaristaWorkspacePage } from '@/pages/BaristaWorkspacePage';
import { TvMonitorPage } from '@/pages/TvMonitorPage';
import { OperationsPage } from '@/pages/OperationsPage';
import { CustomerPortal } from '@/pages/CustomerPortal';
import { StaffApprovalsPage } from '@/pages/StaffApprovalsPage';

type PageId = 'pos' | 'menus' | 'barista' | 'tv' | 'operations' | 'staff';
const navigation: { id: PageId; label: string; icon: typeof ShoppingCart; roles: UserRole[]; rootOnly?: boolean }[] = [
  { id: 'pos', label: 'Orders', icon: ShoppingCart, roles: ['CASHIER', 'WAITER'] },
  { id: 'menus', label: 'Menu & Harga', icon: Coffee, roles: ['CASHIER', 'WAITER'] },
  { id: 'operations', label: 'Riwayat & Laporan', icon: ReceiptText, roles: ['CASHIER', 'WAITER'] },
  { id: 'staff', label: 'Akun Staff & Pengguna', icon: UsersRound, roles: ['CASHIER'], rootOnly: true },
  { id: 'barista', label: 'Workspace Bar / Cook', icon: ChefHat, roles: ['BARISTA', 'KITCHEN'] },
  { id: 'tv', label: 'Monitor TV', icon: MonitorPlay, roles: ['TV'] },
];
const roleLabels: Record<UserRole, string> = {
  CASHIER: 'Cashier',
  WAITER: 'Waiter',
  BARISTA: 'Barista · Bar',
  KITCHEN: 'Kitchen · Cook',
  TV: 'TV Bar / Kitchen',
};

function AppContent() {
  const { user, isLoading, logout } = useAuth();
  const [activePage, setActivePage] = useState<PageId>('pos');
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const refreshData = () => setRefreshKey((key) => key + 1);

  useEffect(() => {
    if (!user) return;
    setActivePage(user.role === 'TV' ? 'tv' : user.role === 'BARISTA' || user.role === 'KITCHEN' ? 'barista' : 'pos');
  }, [user?.id, user?.role]);

  useEffect(() => {
    if (user) document.documentElement.dataset['theme'] = user.theme ?? 'dark';
  }, [user?.theme]);

  useEffect(() => {
    if (!profileOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setProfileOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [profileOpen]);

  if (isLoading) return <div className="grid min-h-screen place-items-center bg-[#171513] text-sm text-[#bcb2a6]">Nyambung ke CafePro…</div>;
  if (!user) return <AuthScreen />;

  const visibleNavigation = navigation.filter((item) => item.roles.includes(user.role) && (!item.rootOnly || user.isRootOwner));
  const activeNavigation = visibleNavigation.find((item) => item.id === activePage) ?? visibleNavigation[0];
  const pageTitle = activeNavigation?.label ?? 'Orders';
  const isRootOwner = user.isRootOwner;

  function renderPage() {
    switch (activePage) {
      case 'pos': return <PosPage onChanged={refreshData} appName="CafePro" />;
      case 'menus': return <MenusPage refreshKey={refreshKey} onChanged={refreshData} />;
      case 'barista': return <BaristaWorkspacePage />;
      case 'tv': return <TvMonitorPage />;
      case 'operations': return <OperationsPage refreshKey={refreshKey} onChanged={refreshData} appName="CafePro" />;
      case 'staff': return isRootOwner ? <StaffApprovalsPage /> : <PosPage onChanged={refreshData} appName="CafePro" />;
    }
  }

  const initials = user.fullName.split(' ').map((word) => word[0]).slice(0, 2).join('').toUpperCase();
  return <div className="min-h-screen bg-[#171513] text-[#eee7dc] xl:flex">
    {menuOpen && <button aria-label="Tutup menu" className="fixed inset-0 z-30 bg-black/60 xl:hidden" onClick={() => setMenuOpen(false)} />}
    <aside className={'fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-[#302820] bg-[#1c1916] p-4 transition-transform xl:sticky xl:top-0 xl:h-screen xl:translate-x-0 ' + (menuOpen ? 'translate-x-0' : '-translate-x-full')}>
      <div className="flex items-center justify-between px-2 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#c5a16b] text-[#201a13]"><Coffee size={24} /></div>
          <div className="min-w-0"><p className="truncate font-semibold tracking-wide">CafePro</p><p className="truncate text-[11px] text-[#95897b]">Good Coffee, Good Mood</p></div>
        </div>
        <Button variant="ghost" size="icon" className="xl:hidden" onClick={() => setMenuOpen(false)} aria-label="Tutup menu"><X size={18} /></Button>
      </div>
      <div className="mt-5 rounded-xl border border-[#3c3329] bg-[#211d19] px-3 py-2.5"><p className="text-[10px] font-semibold tracking-[0.16em] text-[#796f64]">LOKASI</p><p className="mt-1 text-sm font-medium">Cabang Utama</p></div>
      <p className="mb-2 mt-6 px-3 text-[10px] font-semibold tracking-[0.18em] text-[#796f64]">MENU UTAMA</p>
      <nav className="flex-1 space-y-1 overflow-y-auto">{visibleNavigation.map((item) => {
        const Icon = item.icon;
        const isActive = item.id === activePage;
        return <button key={item.id} onClick={() => { setActivePage(item.id); setMenuOpen(false); }} className={'flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm transition-colors ' + (isActive ? 'bg-[#c5a16b] font-semibold text-[#201a13]' : 'text-[#bcb2a6] hover:bg-[#2b241c] hover:text-[#eee7dc]')}><Icon size={18} strokeWidth={1.8} /><span>{item.label}</span></button>;
      })}</nav>
      <div className="mt-4 border-t border-[#302820] pt-4">
        <div className="mb-3 flex items-center gap-3 px-2">
          <button onClick={() => setProfileOpen(true)} aria-label="Buka profil" className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-[#342b20] text-sm font-semibold text-[#d8c7ad]">{user.avatarUrl ? <img src={user.avatarUrl} alt="" className="size-full object-cover" /> : initials}</button>
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{user.fullName}</p><p className="truncate text-xs text-[#95897b]">{roleLabels[user.role]}</p></div>
          <Badge tone="green" className="px-2">Aktif</Badge>
        </div>
        <Button variant="ghost" className="w-full justify-start" onClick={() => void logout()}><LogOut size={16} /> Keluar</Button>
      </div>
    </aside>
    <main className="min-w-0 flex-1">
      <header className="sticky top-0 z-20 flex h-18 items-center justify-between border-b border-[#302820] bg-[#171513]/95 px-4 backdrop-blur sm:px-7">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" className="xl:hidden" onClick={() => setMenuOpen(true)} aria-label="Buka menu"><MenuIcon size={19} /></Button>
          <div><p className="text-[10px] tracking-[0.16em] text-[#796f64]">CAFEPRO · CABANG UTAMA</p><h1 className="text-sm font-semibold sm:text-base">{pageTitle}</h1></div>
        </div>
        <div className="flex items-center gap-2">
          <PWAInstallButton /><NotificationBell />
          <Button variant="ghost" size="icon" aria-label="Profil dan preferensi" onClick={() => setProfileOpen(true)}>{user.avatarUrl ? <img src={user.avatarUrl} alt="" className="size-8 rounded-full object-cover" /> : <span className="grid size-8 place-items-center rounded-full bg-[#342b20] text-xs font-semibold text-[#d8c7ad]">{initials}</span>}</Button>
          <div className="hidden text-right sm:block"><p className="text-xs font-medium">{user.fullName}</p><p className="text-[10px] text-[#95897b]">{roleLabels[user.role]}</p></div>
        </div>
      </header>
      <div className="mx-auto max-w-425 p-4 sm:p-6 lg:p-8">{renderPage()}</div>
    </main>
    {profileOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setProfileOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="profile-modal-title" className="relative max-h-[94vh] w-full max-w-5xl overflow-y-auto rounded-2xl border border-[#3c3329] bg-[#171513] p-4 shadow-2xl sm:p-7">
        <div className="mb-4 flex items-center justify-between"><div><p className="text-xs font-semibold tracking-[0.16em] text-[#d8b77e]">PENGATURAN PERSONAL</p><h2 id="profile-modal-title" className="mt-1 text-xl font-semibold">Profil & preferensi</h2></div><Button variant="ghost" size="icon" onClick={() => setProfileOpen(false)} aria-label="Tutup pengaturan profil"><X size={18} /></Button></div>
        <ProfilePage />
      </section>
    </div>}
  </div>;
}

function App() {
  if (window.location.pathname === '/order' || window.location.pathname.startsWith('/payment')) return <CustomerPortal />;
  return <AuthProvider><AppContent /></AuthProvider>;
}

export default App;
