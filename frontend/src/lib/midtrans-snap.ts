export interface MidtransSnapCallbacks {
  onSuccess?: (result: unknown) => void;
  onPending?: (result: unknown) => void;
  onError?: (result: unknown) => void;
  onClose?: () => void;
}

interface MidtransSnap {
  pay(token: string, callbacks?: MidtransSnapCallbacks): void;
}

declare global {
  interface Window {
    snap?: MidtransSnap;
  }
}

let scriptPromise: Promise<MidtransSnap> | null = null;

export function loadMidtransSnap(): Promise<MidtransSnap> {
  const clientKey = import.meta.env.VITE_MIDTRANS_CLIENT_KEY?.trim();
  if (!clientKey) return Promise.reject(new Error('Client Key Midtrans belum diisi di frontend/.env.'));
  if (window.snap) return Promise.resolve(window.snap);
  if (scriptPromise) return scriptPromise;

  const isProduction = import.meta.env.VITE_MIDTRANS_IS_PRODUCTION === 'true';
  const script = document.createElement('script');
  script.src = `${isProduction ? 'https://app.midtrans.com' : 'https://app.sandbox.midtrans.com'}/snap/snap.js`;
  script.dataset.clientKey = clientKey;
  script.dataset.midtransSnap = 'true';
  script.async = true;

  scriptPromise = new Promise<MidtransSnap>((resolve, reject) => {
    script.onload = () => {
      if (window.snap) resolve(window.snap);
      else reject(new Error('Snap.js Midtrans tidak dapat dimuat.'));
    };
    script.onerror = () => reject(new Error('Koneksi ke Snap.js Midtrans gagal.'));
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    scriptPromise = null;
    throw error;
  });

  return scriptPromise;
}
