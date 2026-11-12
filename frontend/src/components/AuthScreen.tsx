import { useState, type FormEvent } from 'react';
import { Coffee, LockKeyhole, ShieldCheck } from 'lucide-react';
import { useAuth, type UserRole } from '@/contexts/AuthContext';
import { getApiErrorMessage } from '@/lib/api';
import { loginSchema, newStaffSchema } from '@/lib/schemas';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

const staffRoles: { value: UserRole; label: string }[] = [
  { value: 'CASHIER', label: 'Cashier' },
  { value: 'WAITER', label: 'Waiter' },
  { value: 'BARISTA', label: 'Barista · Bar' },
  { value: 'KITCHEN', label: 'Kitchen · Cook' },
  { value: 'TV', label: 'TV Bar / Kitchen' },
];

export function AuthScreen() {
  const { needsInitialSetup, configMessage, health, login, registerStaff, setupStaff, reloadSetup } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<UserRole>('CASHIER');
  const [shift, setShift] = useState('Pagi');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const isRegistering = needsInitialSetup || mode === 'register';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage('');
    const result = isRegistering
      ? newStaffSchema.safeParse({ fullName, username, email, password, role, shift })
      : loginSchema.safeParse({ identifier: email, password });
    if (!result.success) { setErrorMessage(result.error.issues[0]?.message ?? 'Periksa lagi data yang diisi.'); return; }

    setIsSubmitting(true);
    try {
      if (isRegistering) {
        const staffData = newStaffSchema.parse({ fullName, username, email, password, role, shift });
        if (needsInitialSetup) await setupStaff(staffData);
        else await registerStaff(staffData);
        setSuccessMessage('Akun staf aktif. Menghubungkan ke CafePro…');
      } else {
        await login(loginSchema.parse({ identifier: email, password }));
      }
    } catch (error) {
      setErrorMessage(getApiErrorMessage(error, isRegistering ? 'Akun belum berhasil dibuat.' : 'Login belum berhasil. Coba lagi.'));
      await reloadSetup();
    } finally {
      setIsSubmitting(false);
    }
  }

  const configMissing = Boolean(configMessage);

  return <main className="min-h-screen bg-[#171513] p-4 text-[#eee7dc] sm:p-8">
    <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl overflow-hidden rounded-[2rem] border border-[#3c3329] bg-[#1c1916] shadow-2xl lg:grid-cols-[1fr_0.86fr]">
      <section className="relative hidden overflow-hidden border-r border-[#3c3329] bg-[radial-gradient(circle_at_78%_20%,rgba(197,161,107,0.2),transparent_30%),linear-gradient(135deg,#211d19,#171513_70%)] p-10 lg:flex lg:flex-col lg:justify-between xl:p-14">
        <div className="absolute -right-20 bottom-10 size-80 rounded-full border border-[#594a38]/50" />
        <div className="absolute -right-10 bottom-20 size-60 rounded-full border border-[#594a38]/40" />
        <div className="relative flex items-center gap-3"><div className="grid size-12 place-items-center rounded-2xl bg-[#c5a16b] text-[#201a13]"><Coffee size={25} /></div><div><p className="text-xl font-semibold">CafePro</p><p className="text-xs text-[#95897b]">Good Coffee, Good Mood</p></div></div>
        <div className="relative max-w-md"><Badge className="mb-5 gap-2"><span className="size-1.5 rounded-full bg-[#b9c9a7]" /> SISTEM KASIR KAFE</Badge><h1 className="text-4xl font-semibold leading-tight xl:text-5xl">Operasional kafe, jadi lebih rapi.</h1><p className="mt-5 max-w-sm text-sm leading-7 text-[#bcb2a6]">Kelola pesanan, pembayaran, menu, dan antrean Barista/Kitchen dari satu tempat.</p></div>
        <p className="relative text-xs text-[#796f64]">CafePro · Aplikasi operasional lokal</p>
      </section>
      <section className="flex items-center justify-center p-5 sm:p-10">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden"><div className="grid size-11 place-items-center rounded-2xl bg-[#c5a16b] text-[#201a13]"><Coffee size={23} /></div><div><p className="text-lg font-semibold">CafePro</p><p className="text-xs text-[#95897b]">Good Coffee, Good Mood</p></div></div>
          <div className="mb-7"><Badge className="mb-3 gap-1.5"><ShieldCheck size={13} /> AREA STAF</Badge><h2 className="text-3xl font-semibold">{needsInitialSetup ? 'Buat akun staf pertama' : mode === 'register' ? 'Daftar akun staf' : 'Masuk ke CafePro'}</h2><p className="mt-2 text-sm leading-6 text-[#95897b]">{isRegistering ? 'Pilih role sesuai pekerjaan. Akun akan aktif setelah dibuat.' : 'Masukkan email atau ID akun dan password staf.'}</p></div>
          {configMissing && <Card className="mb-5 border-[#665337] bg-[#2b241c]"><CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-sm"><LockKeyhole size={16} /> Setup lokal belum lengkap</CardTitle></CardHeader><CardContent><p className="text-sm leading-6 text-[#d8c7ad]">{configMessage}</p>{health && <p className="mt-2 text-xs text-[#95897b]">API: aktif · Database: {health.databaseConfigured ? 'siap' : 'belum siap'} · Login: {health.authenticationConfigured ? 'siap' : 'belum siap'}</p>}<Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => void reloadSetup()}>Cek lagi</Button></CardContent></Card>}
          <Card><CardHeader><CardTitle className="text-lg">{isRegistering ? 'Detail akun staf' : 'Login staf'}</CardTitle><CardDescription>{isRegistering ? 'Password minimal 12 karakter.' : 'Menu akan menyesuaikan role akun.'}</CardDescription></CardHeader><CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {isRegistering && <label className="grid gap-2 text-sm text-[#bcb2a6]">Nama lengkap<Input value={fullName} onChange={(event) => setFullName(event.target.value)} autoComplete="name" placeholder="Nama staf" disabled={configMissing} /></label>}
              <label className="grid gap-2 text-sm text-[#bcb2a6]">{isRegistering ? 'Email' : 'Email atau ID akun'}<Input type={isRegistering ? 'email' : 'text'} value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" placeholder={isRegistering ? 'nama@cafe.local' : 'nama@cafe.local atau ID akun'} disabled={configMissing} /></label>
              {isRegistering && <>
                <label className="grid gap-2 text-sm text-[#bcb2a6]">ID akun<Input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" placeholder="nama.panggilan" disabled={configMissing} /></label>
                <label className="grid gap-2 text-sm text-[#bcb2a6]">Role staf<select value={role} onChange={(event) => setRole(event.target.value as UserRole)} className="h-11 rounded-xl border border-[#594a38] bg-[#171513] px-3 text-sm text-[#eee7dc]" disabled={configMissing}>{staffRoles.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
                <label className="grid gap-2 text-sm text-[#bcb2a6]">Shift<Input value={shift} onChange={(event) => setShift(event.target.value)} placeholder="Pagi" disabled={configMissing} /></label>
              </>}
              <label className="grid gap-2 text-sm text-[#bcb2a6]">Password<Input type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={isRegistering ? 'new-password' : 'current-password'} placeholder={isRegistering ? 'Minimal 12 karakter' : 'Masukkan password'} disabled={configMissing} /></label>
              {isRegistering && <label className="flex items-center gap-2 text-xs text-[#95897b]"><input type="checkbox" checked={showPassword} onChange={(event) => setShowPassword(event.target.checked)} /> Tampilkan password sementara</label>}
              {successMessage && <p role="status" className="rounded-xl border border-[#34513d] bg-[#1d2a21] px-3 py-2 text-sm text-[#a9c4ad]">{successMessage}</p>}
              {errorMessage && <p role="alert" className="rounded-xl border border-[#613a32] bg-[#34221f] px-3 py-2 text-sm text-[#e0a18a]">{errorMessage}</p>}
              <Button type="submit" className="w-full" disabled={configMissing || isSubmitting}>{isSubmitting ? 'Tunggu sebentar…' : needsInitialSetup ? 'Buat akun staf' : mode === 'register' ? 'Buat akun staf' : 'Masuk'}</Button>
            </form>
          </CardContent></Card>
          {!needsInitialSetup && <div className="mt-4 flex flex-col items-center gap-2 text-sm text-[#95897b]">{mode === 'login' ? <p>Belum punya akun staf? <button className="font-semibold text-[#d8b77e] hover:underline" onClick={() => { setMode('register'); setErrorMessage(''); setSuccessMessage(''); }}>Daftar di sini</button></p> : <button className="font-semibold text-[#d8b77e] hover:underline" onClick={() => { setMode('login'); setErrorMessage(''); setSuccessMessage(''); }}>Kembali ke login</button>}</div>}
          <p className="mt-5 text-center text-xs leading-5 text-[#796f64]">Sistem ini memakai database PostgreSQL lokal untuk menyimpan order dan checklist bersama.</p>
        </div>
      </section>
    </div>
  </main>;
}
