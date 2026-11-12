import { useCallback, useEffect, useState } from 'react';
import { Bell, Check, CheckCheck } from 'lucide-react';
import { api, getApiErrorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { Button } from '@/components/ui/button';

interface AppNotice { id: number; title: string; message: string; isRead: boolean; createdAt: string }
export function NotificationBell() {
  const [notices, setNotices] = useState<AppNotice[]>([]); const [open, setOpen] = useState(false); const [error, setError] = useState('');
  const load = useCallback(async () => { try { const response = await api.get<{ data: AppNotice[] }>('/notifications'); setNotices(response.data.data); } catch (reason) { setError(getApiErrorMessage(reason)); } }, []);
  useEffect(() => { void load(); const timer = window.setInterval(() => void load(), 30_000); return () => window.clearInterval(timer); }, [load]);
  const unread = notices.filter((notice) => !notice.isRead).length;
  async function markRead(id: number) { await api.patch(`/notifications/${id}/read`); await load(); }
  async function markAll() { await api.post('/notifications/read-all'); await load(); }
  return <div className="relative"><Button variant="ghost" size="icon" aria-label="Notifikasi" onClick={() => setOpen((value) => !value)} className="relative"><Bell size={18} />{unread > 0 && <span className="absolute right-1 top-1 grid min-h-4 min-w-4 place-items-center rounded-full bg-[#d97966] px-1 text-[9px] font-bold text-white">{unread > 9 ? '9+' : unread}</span>}</Button>{open && <><button aria-label="Tutup notifikasi" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} /><div className="absolute right-0 top-12 z-50 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-[#3c3329] bg-[#1c1916] p-3 shadow-2xl"><div className="flex items-center justify-between px-2 pb-2"><p className="text-sm font-semibold">Notifikasi <span className="text-xs text-[#95897b]">{unread} belum dibaca</span></p><Button variant="ghost" size="icon" aria-label="Tandai semua dibaca" onClick={() => void markAll()}><CheckCheck size={15} /></Button></div>{error && <p className="px-2 py-1 text-xs text-[#e0a18a]">{error}</p>}<div className="max-h-80 space-y-1 overflow-y-auto">{notices.slice(0, 20).map((notice) => <article key={notice.id} className={`rounded-xl p-3 ${notice.isRead ? 'text-[#95897b]' : 'bg-[#211d19]'}`}><div className="flex items-start justify-between gap-2"><div><p className="text-sm font-medium">{notice.title}</p><p className="mt-1 text-xs leading-5">{notice.message}</p><p className="mt-1 text-[10px] text-[#796f64]">{formatDateTime(notice.createdAt)}</p></div>{!notice.isRead && <Button variant="ghost" size="icon" aria-label="Tandai dibaca" onClick={() => void markRead(notice.id)}><Check size={14} /></Button>}</div></article>)}{!notices.length && <p className="px-3 py-8 text-center text-xs text-[#796f64]">Belum ada notifikasi.</p>}</div></div></>}</div>;
}
