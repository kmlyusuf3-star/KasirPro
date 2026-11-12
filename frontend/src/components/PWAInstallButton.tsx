import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface InstallPromptEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
export function PWAInstallButton() {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  useEffect(() => { const handler = (event: Event) => { event.preventDefault(); setPromptEvent(event as InstallPromptEvent); }; window.addEventListener('beforeinstallprompt', handler); return () => window.removeEventListener('beforeinstallprompt', handler); }, []);
  if (!promptEvent) return null;
  return <Button variant="ghost" size="icon" aria-label="Instal aplikasi" title="Instal CafePro" onClick={() => { void promptEvent.prompt().then(() => setPromptEvent(null)); }}><Download size={17} /></Button>;
}
