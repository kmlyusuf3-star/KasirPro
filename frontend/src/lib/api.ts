import axios from 'axios';

export const api = axios.create({
    baseURL: import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:3010/api',
    withCredentials: true,
    headers: {
        'Content-Type': 'application/json',
    },
});

export function getApiErrorMessage(error: unknown, fallback = 'Ada kendala. Coba lagi sebentar.') {
  if (axios.isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message ?? fallback;
  }
  return fallback;
}
