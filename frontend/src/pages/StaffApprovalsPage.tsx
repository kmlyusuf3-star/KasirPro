import { useEffect, useState } from 'react';
import { Check, RefreshCw, UserRoundCheck, X } from 'lucide-react';
import { api, getApiErrorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { UserRole } from '@/contexts/AuthContext';

interface StaffUser {
  id: number;
  fullName: string;
  email: string;
  username: string | null;
  role: UserRole;
  shift: string;
  isRootOwner: boolean;
  isActive: boolean;
  approvalStatus: string;
  createdAt: string;
}

const roleLabel: Record<UserRole, string> = {
  CASHIER: 'Cashier', WAITER: 'Waiter', BARISTA: 'Barista', KITCHEN: 'Cook / Kitchen', TV: 'TV Bar / Kitchen',
};

export function StaffApprovalsPage() {
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function load() {
    setError('');
    const response = await api.get<{ data: StaffUser[] }>('/users');
    setUsers(response.data.data);
  }

  useEffect(() => { void load().catch((reason: unknown) => setError(getApiErrorMessage(reason))); }, []);

  async function decide(user: StaffUser, decision: 'APPROVE' | 'REJECT') {
    setBusyId(user.id);
    setError('');
    setMessage('');
    try {
      await api.patch(`/users/${user.id}/approval`, { decision });
      setMessage(decision === 'APPROVE' ? `Akun ${user.fullName} disetujui.` : `Pendaftaran ${user.fullName} ditolak.`);
      await load();
    } catch (reason) {
      setError(getApiErrorMessage(reason, 'Status akun belum berhasil diperbarui.'));
    } finally {
      setBusyId(null);
    }
  }

  function approvalLabel(status: string) {
    if (status === 'PENDING_EMAIL' || status === 'PENDING') return 'Menunggu persetujuan';
    if (status === 'ACTIVE') return 'Aktif';
    if (status === 'REJECTED') return 'Ditolak';
    return 'Nonaktif';
  }

  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-xs font-semibold tracking-[0.16em] text-[#d8b77e]">AKSES OWNER</p><h2 className="mt-1 text-2xl font-semibold">Akun Staff & Pengguna</h2><p className="mt-1 text-sm text-[#95897b]">Setujui atau tolak akun staf yang baru mendaftar.</p></div>
      <Button variant="outline" onClick={() => void load()}><RefreshCw size={15} /> Segarkan</Button>
    </div>
    {error && <p role="alert" className="rounded-xl border border-[#613a32] bg-[#34221f] p-3 text-sm text-[#e0a18a]">{error}</p>}
    {message && <p role="status" className="rounded-xl border border-[#34513d] bg-[#1d2a21] p-3 text-sm text-[#a9c4ad]">{message}</p>}
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><UserRoundCheck size={18} /> Daftar akun staf</CardTitle><CardDescription>{users.filter((user) => ['PENDING', 'PENDING_EMAIL'].includes(user.approvalStatus)).length} akun menunggu persetujuan</CardDescription></CardHeader>
      <CardContent className="space-y-3">
        {users.map((user) => <article key={user.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#3c3329] bg-[#191715] p-4">
          <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{user.fullName}</p><Badge tone={user.approvalStatus === 'ACTIVE' ? 'green' : user.approvalStatus === 'REJECTED' ? 'red' : 'amber'}>{approvalLabel(user.approvalStatus)}</Badge>{user.isRootOwner && <Badge>Owner tetap</Badge>}</div><p className="mt-1 break-all text-xs text-[#bcb2a6]">{user.email} · @{user.username ?? '—'}</p><p className="mt-1 text-xs text-[#95897b]">{roleLabel[user.role]} · Shift {user.shift} · Daftar {formatDateTime(user.createdAt)}</p></div>
          {['PENDING', 'PENDING_EMAIL'].includes(user.approvalStatus) && <div className="flex gap-2"><Button size="sm" disabled={busyId === user.id} onClick={() => void decide(user, 'APPROVE')}><Check size={14} /> Setujui</Button><Button size="sm" variant="outline" disabled={busyId === user.id} onClick={() => void decide(user, 'REJECT')}><X size={14} /> Tolak</Button></div>}
        </article>)}
        {!users.length && <p className="py-8 text-center text-sm text-[#796f64]">Belum ada akun staf.</p>}
      </CardContent>
    </Card>
  </div>;
}
