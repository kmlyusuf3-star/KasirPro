import { useState } from 'react';
import { Activity, BarChart3, ReceiptText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { OrdersPage } from '@/pages/OrdersPage';
import { ReportsPage } from '@/pages/ReportsPage';
import { ActivityPage } from '@/pages/ActivityPage';

type OperationsTab = 'orders' | 'reports' | 'audit';

export function OperationsPage({ refreshKey, onChanged, appName }: { refreshKey: number; onChanged: () => void; appName: string }) {
  const [tab, setTab] = useState<OperationsTab>('orders');
  const tabs: { id: OperationsTab; label: string; icon: typeof ReceiptText }[] = [
    { id: 'orders', label: 'Riwayat Pesanan', icon: ReceiptText },
    { id: 'reports', label: 'Laporan & Analitik', icon: BarChart3 },
    { id: 'audit', label: 'Activity Log & Audit', icon: Activity },
  ];

  return <div className="space-y-5">
    <div>
      <p className="text-xs font-semibold tracking-[0.16em] text-[#d8b77e]">OPERASIONAL CAFE</p>
      <h2 className="mt-1 text-2xl font-semibold">Riwayat & Laporan</h2>
      <p className="mt-1 text-sm text-[#95897b]">Transaksi, performa penjualan, dan jejak aktivitas dalam satu tempat.</p>
    </div>
    <div role="tablist" aria-label="Riwayat dan laporan" className="flex gap-2 overflow-x-auto rounded-2xl border border-[#3c3329] bg-[#1c1916] p-2">
      {tabs.map(({ id, label, icon: Icon }) => <Button key={id} role="tab" aria-selected={tab === id} variant={tab === id ? 'default' : 'ghost'} className="min-h-11 shrink-0" onClick={() => setTab(id)}><Icon size={16} />{label}</Button>)}
    </div>
    <section role="tabpanel" aria-label={tabs.find((item) => item.id === tab)?.label}>
      {tab === 'orders' && <OrdersPage refreshKey={refreshKey} onChanged={onChanged} appName={appName} />}
      {tab === 'reports' && <ReportsPage />}
      {tab === 'audit' && <ActivityPage />}
    </section>
  </div>;
}
