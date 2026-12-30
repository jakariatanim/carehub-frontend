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

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem('carehub_token');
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
    throw new ApiError(
      res.status,
      err?.code || 'REQUEST_FAILED',
      err?.message_bn || 'অনুরোধ সম্পন্ন হয়নি। আবার চেষ্টা করুন।',
      err?.message_en || 'Request failed. Please try again.',
    );
  }
  return data as T;
}
