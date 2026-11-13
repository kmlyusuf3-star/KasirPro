import { useEffect, useState, type FormEvent } from 'react';
import { Check, Pencil, RefreshCw, Trash2, UserRoundCheck, UserRoundX, X } from 'lucide-react';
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

interface StaffDraft {
  fullName: string;
  email: string;
  username: string;
  role: UserRole;
  shift: string;
  newPassword: string;
}

const roleLabel: Record<UserRole, string> = {
  WAITER: 'Waiters', BARISTA: 'Barista', TV: 'TV Bar / Kitchen',
};

export function StaffApprovalsPage() {
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [editingUser, setEditingUser] = useState<StaffUser | null>(null);
  const [editDraft, setEditDraft] = useState<StaffDraft | null>(null);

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

  function beginEdit(user: StaffUser) {
    setEditingUser(user);
    setEditDraft({ fullName: user.fullName, email: user.email, username: user.username ?? '', role: user.role, shift: user.shift, newPassword: '' });
    setError('');
    setMessage('');
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingUser || !editDraft) return;
    setBusyId(editingUser.id);
    setError('');
    setMessage('');
    try {
      await api.patch(`/users/${editingUser.id}`, { ...editDraft, username: editDraft.username.trim() || null });
      setMessage(`Akun ${editDraft.fullName} diperbarui.`);
      setEditingUser(null);
      setEditDraft(null);
      await load();
    } catch (reason) {
      setError(getApiErrorMessage(reason, 'Perubahan akun belum berhasil disimpan.'));
    } finally {
      setBusyId(null);
    }
  }

  async function toggleActive(user: StaffUser) {
    const isActive = !user.isActive;
    const action = isActive ? 'mengaktifkan' : 'menonaktifkan';
    if (!window.confirm(`Yakin ${action} akun ${user.fullName}?`)) return;
    setBusyId(user.id);
    setError('');
    setMessage('');
    try {
      await api.patch(`/users/${user.id}/active`, { isActive });
      setMessage(`Akun ${user.fullName} ${isActive ? 'diaktifkan' : 'dinonaktifkan'}.`);
      await load();
    } catch (reason) {
      setError(getApiErrorMessage(reason, 'Status akun belum berhasil diperbarui.'));
    } finally {
      setBusyId(null);
    }
  }

  async function deleteStaff(user: StaffUser) {
    if (!window.confirm(`Hapus akun ${user.fullName} (${roleLabel[user.role]})? Riwayat order tetap disimpan.`)) return;
    setBusyId(user.id);
    setError('');
    setMessage('');
    try {
      await api.delete(`/users/${user.id}`);
      setMessage(`Akun ${user.fullName} dihapus.`);
      await load();
    } catch (reason) {
      setError(getApiErrorMessage(reason, 'Akun belum berhasil dihapus.'));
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
      <div><p className="text-xs font-semibold tracking-[0.16em] text-[#d8b77e]">AKSES OWNER</p><h2 className="mt-1 text-2xl font-semibold">Akun Staff & Pengguna</h2><p className="mt-1 text-sm text-[#95897b]">Setujui pendaftaran dan kelola akun staf semua role.</p></div>
      <Button variant="outline" onClick={() => void load()}><RefreshCw size={15} /> Segarkan</Button>
    </div>
    {error && <p role="alert" className="rounded-xl border border-[#613a32] bg-[#34221f] p-3 text-sm text-[#e0a18a]">{error}</p>}
    {message && <p role="status" className="rounded-xl border border-[#34513d] bg-[#1d2a21] p-3 text-sm text-[#a9c4ad]">{message}</p>}
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><UserRoundCheck size={18} /> Daftar akun staf</CardTitle><CardDescription>{users.filter((user) => ['PENDING', 'PENDING_EMAIL'].includes(user.approvalStatus)).length} akun menunggu persetujuan</CardDescription></CardHeader>
      <CardContent className="space-y-3">
        {users.map((user) => <article key={user.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#3c3329] bg-[#191715] p-4">
          <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{user.fullName}</p><Badge tone={user.approvalStatus === 'ACTIVE' ? 'green' : user.approvalStatus === 'REJECTED' ? 'red' : 'amber'}>{approvalLabel(user.approvalStatus)}</Badge>{user.isRootOwner && <Badge>Owner tetap</Badge>}</div><p className="mt-1 break-all text-xs text-[#bcb2a6]">{user.email} · @{user.username ?? '—'}</p><p className="mt-1 text-xs text-[#95897b]">{roleLabel[user.role]} · Shift {user.shift} · Daftar {formatDateTime(user.createdAt)}</p></div>
          {!user.isRootOwner && user.email.toLowerCase() !== 'kamalorangasik@gmail.com' && <div className="flex flex-wrap gap-2">
            {['PENDING', 'PENDING_EMAIL'].includes(user.approvalStatus) && <><Button size="sm" disabled={busyId === user.id} onClick={() => void decide(user, 'APPROVE')}><Check size={14} /> Setujui</Button><Button size="sm" variant="outline" disabled={busyId === user.id} onClick={() => void decide(user, 'REJECT')}><X size={14} /> Tolak</Button></>}
            <Button size="sm" variant="outline" disabled={busyId === user.id} onClick={() => beginEdit(user)}><Pencil size={14} /> Edit</Button>
            {['ACTIVE', 'DISABLED'].includes(user.approvalStatus) && <Button size="sm" variant="outline" disabled={busyId === user.id} onClick={() => void toggleActive(user)}>{user.isActive ? <UserRoundX size={14} /> : <UserRoundCheck size={14} />}{user.isActive ? 'Nonaktifkan' : 'Aktifkan'}</Button>}
            <Button size="sm" variant="outline" className="border-[#613a32] text-[#e0a18a] hover:bg-[#34221f]" disabled={busyId === user.id} onClick={() => void deleteStaff(user)}><Trash2 size={14} /> Hapus</Button>
          </div>}
        </article>)}
        {!users.length && <p className="py-8 text-center text-sm text-[#796f64]">Belum ada akun staf.</p>}
      </CardContent>
    </Card>
    {editingUser && editDraft && <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) { setEditingUser(null); setEditDraft(null); } }}>
      <section role="dialog" aria-modal="true" aria-labelledby="edit-staff-title" className="w-full max-w-xl rounded-2xl border border-[#3c3329] bg-[#171513] p-5 shadow-2xl sm:p-6">
        <div className="mb-5 flex items-start justify-between gap-3"><div><p className="text-xs font-semibold tracking-[0.16em] text-[#d8b77e]">KELOLA AKUN</p><h3 id="edit-staff-title" className="mt-1 text-xl font-semibold">Edit akun staf</h3></div><Button variant="ghost" size="icon" onClick={() => { setEditingUser(null); setEditDraft(null); }} aria-label="Tutup"><X size={18} /></Button></div>
        <form onSubmit={(event) => void saveEdit(event)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1.5 text-xs text-[#95897b]">Nama lengkap<input required minLength={2} maxLength={80} value={editDraft.fullName} onChange={(event) => setEditDraft({ ...editDraft, fullName: event.target.value })} className="h-11 rounded-lg border border-[#594a38] bg-[#1c1916] px-3 text-sm text-[#eee7dc]" /></label>
            <label className="grid gap-1.5 text-xs text-[#95897b]">Email<input required type="email" maxLength={120} value={editDraft.email} onChange={(event) => setEditDraft({ ...editDraft, email: event.target.value })} className="h-11 rounded-lg border border-[#594a38] bg-[#1c1916] px-3 text-sm text-[#eee7dc]" /></label>
            <label className="grid gap-1.5 text-xs text-[#95897b]">ID akun<input minLength={3} maxLength={40} value={editDraft.username} onChange={(event) => setEditDraft({ ...editDraft, username: event.target.value })} className="h-11 rounded-lg border border-[#594a38] bg-[#1c1916] px-3 text-sm text-[#eee7dc]" /></label>
            <label className="grid gap-1.5 text-xs text-[#95897b]">Role<select value={editDraft.role} onChange={(event) => setEditDraft({ ...editDraft, role: event.target.value as UserRole })} className="h-11 rounded-lg border border-[#594a38] bg-[#1c1916] px-3 text-sm text-[#eee7dc]"><option value="WAITER">Waiters</option><option value="BARISTA">Barista</option><option value="TV">TV Bar / Kitchen</option></select></label>
            <label className="grid gap-1.5 text-xs text-[#95897b] sm:col-span-2">Shift<input required maxLength={40} value={editDraft.shift} onChange={(event) => setEditDraft({ ...editDraft, shift: event.target.value })} className="h-11 rounded-lg border border-[#594a38] bg-[#1c1916] px-3 text-sm text-[#eee7dc]" /></label>
            <label className="grid gap-1.5 text-xs text-[#95897b] sm:col-span-2">Password baru (opsional)<input type="password" minLength={12} maxLength={72} autoComplete="new-password" value={editDraft.newPassword} onChange={(event) => setEditDraft({ ...editDraft, newPassword: event.target.value })} placeholder="Kosongkan jika tidak ingin mengubah password" className="h-11 rounded-lg border border-[#594a38] bg-[#1c1916] px-3 text-sm text-[#eee7dc]" /></label>
          </div>
          <div className="flex justify-end gap-2 border-t border-[#302820] pt-4"><Button type="button" variant="outline" onClick={() => { setEditingUser(null); setEditDraft(null); }}>Batal</Button><Button type="submit" disabled={busyId === editingUser.id}><Pencil size={14} />{busyId === editingUser.id ? 'Menyimpan…' : 'Simpan perubahan'}</Button></div>
        </form>
      </section>
    </div>}
  </div>;
}
