export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export interface ApiErrorShape {
  code: string;
  message_bn: string;
  message_en: string;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public messageBn: string,
    public messageEn: string,
  ) {
    super(messageEn);
    this.name = 'ApiError';
  }
}

export const AUTH_INVALID_EVENT = 'carehub:auth-invalid';

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem('carehub_token');
}

export function clearStoredAuth(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem('carehub_token');
  window.localStorage.removeItem('carehub_user');
  window.localStorage.removeItem('carehub_ringed_doses');
  const keysToRemove: string[] = [];
  for (let i = 0; i < window.localStorage.length; i++) {
    const k = window.localStorage.key(i);
    if (k && k.startsWith('carehub_doses_')) keysToRemove.push(k);
  }
  for (const k of keysToRemove) window.localStorage.removeItem(k);
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
    cache: 'no-store',
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = data?.error as ApiErrorShape | undefined;
    const code = err?.code || 'REQUEST_FAILED';

    // Notify app shell once when a stored session token is revoked/expired
    // (Never log out when the user mistypes their current password on change-password)
    if (
      res.status === 401 &&
      token &&
      typeof window !== 'undefined' &&
      code !== 'WRONG_CURRENT_PASSWORD' &&
      !path.startsWith('/api/v1/auth/login') &&
      !path.startsWith('/api/v1/auth/register') &&
      !path.startsWith('/api/v1/auth/change-password')
    ) {
      window.dispatchEvent(new CustomEvent(AUTH_INVALID_EVENT, { detail: { code } }));
    }

    throw new ApiError(
      res.status,
      code,
      err?.message_bn || 'অনুরোধ সম্পন্ন হয়নি। আবার চেষ্টা করুন।',
      err?.message_en || 'Request failed. Please try again.',
    );
  }
  return data as T;
}
