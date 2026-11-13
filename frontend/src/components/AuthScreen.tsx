import { useEffect, useRef, useState, type FormEvent } from 'react';
import { LockKeyhole } from 'lucide-react';
import { useAuth, type UserRole } from '@/contexts/AuthContext';
import { getApiErrorMessage } from '@/lib/api';
import { loginSchema, newStaffSchema } from '@/lib/schemas';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

const staffRoles: { value: UserRole; label: string }[] = [
  { value: 'CASHIER', label: 'Cashier' },
  { value: 'WAITER', label: 'Waiter' },
  { value: 'BARISTA', label: 'Barista' },
  { value: 'KITCHEN', label: 'Cook / Kitchen' },
  { value: 'TV', label: 'TV Bar / Kitchen' },
];

interface GoogleCredentialResponse { credential: string }
interface GoogleIdentityApi {
  accounts: {
    id: {
      initialize: (options: { client_id: string; callback: (response: GoogleCredentialResponse) => void }) => void;
      renderButton: (parent: HTMLElement, options: Record<string, string | number | boolean>) => void;
    };
  };
}
declare global { interface Window { google?: GoogleIdentityApi } }

export function AuthScreen() {
  const { needsInitialSetup, configMessage, health, login, loginWithGoogle, registerStaff, setupStaff, reloadSetup } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<UserRole>('CASHIER');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const googleButtonRef = useRef<HTMLDivElement>(null);
  const isRegistering = needsInitialSetup || mode === 'register';
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? '';

  useEffect(() => {
    const button = googleButtonRef.current;
    if (!button || mode !== 'login' || needsInitialSetup || !googleClientId) return;
    let cancelled = false;
    const renderGoogleButton = () => {
      if (cancelled || !window.google || !googleButtonRef.current) return;
      googleButtonRef.current.replaceChildren();
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: (response) => {
          setErrorMessage('');
          setSuccessMessage('');
          setIsSubmitting(true);
          void loginWithGoogle(response.credential)
            .catch((error: unknown) => setErrorMessage(getApiErrorMessage(error, 'Login Google belum berhasil.')))
            .finally(() => setIsSubmitting(false));
        },
      });
      window.google.accounts.id.renderButton(googleButtonRef.current, { theme: 'outline', size: 'large', shape: 'rectangular', text: 'continue_with', width: 160 });
    };
    let script = document.querySelector<HTMLScriptElement>('script[data-google-identity]');
    if (!script) {
      script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.dataset['googleIdentity'] = 'true';
      script.onload = renderGoogleButton;
      document.head.appendChild(script);
    } else if (window.google) renderGoogleButton();
    else script.addEventListener('load', renderGoogleButton, { once: true });
    return () => { cancelled = true; };
  }, [googleClientId, loginWithGoogle, mode, needsInitialSetup]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');
    const result = isRegistering
      ? newStaffSchema.safeParse({ fullName, username, email, password, role: needsInitialSetup ? 'CASHIER' : role, shift: 'Pagi' })
      : loginSchema.safeParse({ identifier: email, password });
    if (!result.success) { setErrorMessage(result.error.issues[0]?.message ?? 'Periksa kembali data yang diisi.'); return; }

    setIsSubmitting(true);
    try {
      if (isRegistering) {
        const staffData = newStaffSchema.parse({ fullName, username, email, password, role: needsInitialSetup ? 'CASHIER' : role, shift: 'Pagi' });
        if (needsInitialSetup) {
          await setupStaff(staffData);
        } else {
          await registerStaff(staffData);
          setPassword('');
          setMode('login');
          setSuccessMessage('Pendaftaran berhasil. Akun bisa digunakan setelah disetujui Owner.');
        }
      } else {
        await login(loginSchema.parse({ identifier: email, password }));
      }
    } catch (error) {
      const message = getApiErrorMessage(error, isRegistering ? 'Pendaftaran belum berhasil.' : 'Login belum berhasil. Coba lagi.');
      setErrorMessage(message);
      await reloadSetup();
    } finally {
      setIsSubmitting(false);
    }
  }

  const configMissing = Boolean(configMessage);
  return <main className="grid min-h-screen place-items-center bg-[#171513] px-4 py-8 text-[#eee7dc]">
    <section className="w-full max-w-[320px]">
      <Card className="rounded-xl border-[#342b24] bg-[#1e1b18] shadow-[0_18px_50px_rgba(0,0,0,0.18)]">
        <CardHeader className="gap-1.5 p-4 pb-3">
          <CardTitle className="text-sm">{needsInitialSetup ? 'Buat akun Owner' : mode === 'register' ? 'Daftar akun staf' : 'Login staf'}</CardTitle>
          <CardDescription className="text-[11px]">{isRegistering ? needsInitialSetup ? 'Setup awal untuk akun Joseph Sterling.' : 'Akun baru menunggu persetujuan Owner.' : 'Masuk untuk memulai.'}</CardDescription>
        </CardHeader>
        <CardContent className="px-4 pb-4">
          {configMissing && <div className="mb-4 rounded-xl border border-[#665337] bg-[#2b241c] p-3 text-sm text-[#d8c7ad]"><div className="flex items-center gap-2 font-medium"><LockKeyhole size={15} /> Server belum siap</div><p className="mt-2 leading-5">{configMessage}</p>{health && <p className="mt-2 text-xs text-[#95897b]">Database {health.databaseConfigured ? 'siap' : 'belum siap'} · Login {health.authenticationConfigured ? 'siap' : 'belum siap'}</p>}<Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => void reloadSetup()}>Cek lagi</Button></div>}
          <form onSubmit={handleSubmit} className="space-y-3">
            {isRegistering && <>
              <label className="grid gap-1.5 text-[10px] text-[#bcb2a6]">Nama lengkap<Input className="h-9 text-xs" aria-label="Nama lengkap" value={fullName} onChange={(event) => setFullName(event.target.value)} autoComplete="name" placeholder={needsInitialSetup ? 'Joseph Sterling' : 'Nama lengkap'} disabled={configMissing} /></label>
              <label className="grid gap-1.5 text-[10px] text-[#bcb2a6]">ID akun<Input className="h-9 text-xs" aria-label="ID akun" value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" placeholder="ID akun" disabled={configMissing} /></label>
            </>}
            <label className="grid gap-1.5 text-[10px] text-[#bcb2a6]">{isRegistering ? 'Email' : 'Email atau ID akun'}<Input className="h-9 text-xs" aria-label={isRegistering ? 'Email' : 'Email atau ID akun'} type={isRegistering ? 'email' : 'text'} value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" placeholder={isRegistering ? 'nama@cafe.local' : 'nama@cafe.local atau ID akun'} disabled={configMissing} /></label>
            {mode === 'register' && !needsInitialSetup && <label className="grid gap-1.5 text-[10px] text-[#bcb2a6]">Role staf<select value={role} onChange={(event) => setRole(event.target.value as UserRole)} className="h-9 rounded-lg border border-[#594a38] bg-[#171513] px-3 text-xs text-[#eee7dc]" disabled={configMissing}>{staffRoles.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>}
            <label className="grid gap-1.5 text-[10px] text-[#bcb2a6]">Password<Input className="h-9 text-xs" aria-label="Password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={isRegistering ? 'new-password' : 'current-password'} placeholder={isRegistering ? 'Minimal 12 karakter' : 'Masukkan password'} disabled={configMissing} /></label>
            {successMessage && <p role="status" className="rounded-xl border border-[#34513d] bg-[#1d2a21] px-3 py-2 text-sm text-[#a9c4ad]">{successMessage}</p>}
            {errorMessage && <p role="alert" className="rounded-xl border border-[#613a32] bg-[#34221f] px-3 py-2 text-sm text-[#e0a18a]">{errorMessage}</p>}
            <Button type="submit" className="h-9 w-full rounded-lg text-xs" disabled={configMissing || isSubmitting}>{isSubmitting ? 'Tunggu sebentar…' : needsInitialSetup ? 'Buat akun Owner' : mode === 'register' ? 'Daftar' : 'Masuk'}</Button>
          </form>
          {!needsInitialSetup && mode === 'register' && <p className="pt-1 text-center text-xs text-[#95897b]"><button className="font-semibold text-[#d8b77e] hover:underline" onClick={() => { setMode('login'); setErrorMessage(''); setSuccessMessage(''); }}>Kembali ke login</button></p>}
        </CardContent>
      </Card>
      {!isRegistering && <div className="mt-2 flex min-h-9 justify-center">{googleClientId ? <div ref={googleButtonRef} /> : <button type="button" className="h-8 rounded-md border border-[#d4d4d4] bg-white px-4 text-xs text-[#333] opacity-70" disabled><span className="mr-2 font-bold text-[#4285f4]">G</span>Continue with Google</button>}</div>}
      {!needsInitialSetup && <p className="mt-3 text-center text-[10px] text-[#95897b]">{mode === 'login' ? <>Belum punya akun staf? <button className="font-semibold text-[#d8b77e] hover:underline" onClick={() => { setMode('register'); setErrorMessage(''); setSuccessMessage(''); }}>Daftar di sini</button></> : 'Akun staf dapat login setelah disetujui Owner.'}</p>}
    </section>
  </main>;
}
