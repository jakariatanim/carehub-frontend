'use client';

import { useCallback, useEffect, useState } from 'react';
import { Bell, BellOff, CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/lib/app-context';

interface PublicKeyResponse {
  success: boolean;
  data: {
    publicKey: string | null;
    enabled: boolean;
  };
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i++) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes;
}

function arrayBufferToBase64(buf: ArrayBuffer | null): string {
  if (!buf) return '';
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return window.btoa(binary);
}

export function PushNotificationCard() {
  const { lang } = useApp();
  const bn = lang === 'bn';

  const [supported, setSupported] = useState(true);
  const [serverEnabled, setServerEnabled] = useState<boolean | null>(null);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'safe' | 'warn' | 'danger'; text: string } | null>(
    null,
  );

  const loadState = useCallback(async () => {
    if (
      typeof window === 'undefined' ||
      !('serviceWorker' in navigator) ||
      !('PushManager' in window) ||
      !('Notification' in window)
    ) {
      setSupported(false);
      setServerEnabled(false);
      return;
    }

    try {
      const res = await apiFetch<PublicKeyResponse>('/api/v1/push/public-key');
      setPublicKey(res.data.publicKey);
      setServerEnabled(res.data.enabled);
    } catch {
      setServerEnabled(false);
    }

    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js');
      const existing = reg ? await reg.pushManager.getSubscription() : null;
      setSubscribed(Boolean(existing));
    } catch {
      setSubscribed(false);
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  async function handleEnable() {
    if (!publicKey) return;
    setBusy(true);
    setMessage(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setMessage({
          tone: 'warn',
          text: bn
            ? 'নোটিফিকেশন অনুমতি দেওয়া হয়নি। ব্রাউজার সেটিংস থেকে Allow করে আবার চেষ্টা করুন।'
            : 'Notification permission was denied. Allow notifications in browser settings and retry.',
        });
        return;
      }

      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      await navigator.serviceWorker.ready;

      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }

      const p256dh = arrayBufferToBase64(sub.getKey('p256dh'));
      const auth = arrayBufferToBase64(sub.getKey('auth'));

      await apiFetch('/api/v1/push/subscribe', {
        method: 'POST',
        body: JSON.stringify({
          endpoint: sub.endpoint,
          keys: { p256dh, auth },
          userAgent: navigator.userAgent.slice(0, 500),
        }),
      });

      setSubscribed(true);
      setMessage({
        tone: 'safe',
        text: bn
          ? 'মোবাইলে নোটিফিকেশন চালু হয়েছে! এখন অ্যাপ বন্ধ থাকলেও ওষুধের সময় সাধারণ রিমাইন্ডার পাবেন।'
          : 'Mobile notifications are on! You will get generic reminders even when the app is closed.',
      });
    } catch (err) {
      setMessage({
        tone: 'danger',
        text:
          err instanceof ApiError
            ? bn
              ? err.messageBn
              : err.messageEn
            : bn
              ? 'নোটিফিকেশন চালু করা যায়নি। আবার চেষ্টা করুন।'
              : 'Could not enable notifications. Please try again.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleDisable() {
    setBusy(true);
    setMessage(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js');
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        try {
          await apiFetch('/api/v1/push/unsubscribe', {
            method: 'DELETE',
            body: JSON.stringify({ endpoint: sub.endpoint }),
          });
        } catch {
          // Still remove local browser subscription
        }
        await sub.unsubscribe();
      }
      setSubscribed(false);
      setMessage({
        tone: 'safe',
        text: bn ? 'মোবাইলে নোটিফিকেশন বন্ধ করা হয়েছে।' : 'Mobile notifications turned off.',
      });
    } catch {
      setMessage({
        tone: 'danger',
        text: bn
          ? 'নোটিফিকেশন বন্ধ করতে সমস্যা হয়েছে।'
          : 'Could not turn off notifications.',
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span
            className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
              subscribed
                ? 'bg-[var(--tint-emerald)] text-[var(--safe)]'
                : 'bg-[var(--tint-indigo)] text-[var(--primary)]'
            }`}
          >
            {subscribed ? (
              <Bell className="h-5 w-5" strokeWidth={2} />
            ) : (
              <BellOff className="h-5 w-5" strokeWidth={2} />
            )}
          </span>
          <div className="min-w-0 space-y-1">
            <h2 className="text-lg font-bold text-[var(--ink)]">
              {bn ? 'মোবাইলে নোটিফিকেশন' : 'Mobile Push Notifications'}
            </h2>
            <p className="text-sm leading-relaxed text-[var(--muted)]">
              {bn
                ? 'অ্যাপ বন্ধ থাকলেও ওষুধের সময় সাধারণ রিমাইন্ডার পাঠাবে (গোপনীয়তার জন্য ওষুধের নাম পাঠানো হয় না)।'
                : 'Sends a generic medicine reminder even when closed (never includes medicine names or health data).'}
            </p>
          </div>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
            subscribed
              ? 'bg-[var(--tint-emerald)] text-[var(--safe)]'
              : 'bg-[var(--navbar)] text-[var(--muted)]'
          }`}
        >
          {subscribed
            ? bn
              ? 'চালু আছে'
              : 'Enabled'
            : bn
              ? 'বন্ধ আছে'
              : 'Off'}
        </span>
      </div>

      {!supported ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-[var(--tint-amber-border)] bg-[var(--tint-amber)] px-4 py-3 text-sm text-[var(--warn)]">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <span>
            {bn
              ? 'এই ব্রাউজারে ব্যাকগ্রাউন্ড নোটিফিকেশন সাপোর্ট করে না। Android Chrome বা আপডেটেড ব্রাউজার ব্যবহার করুন।'
              : 'This browser does not support background push notifications. Please use Android Chrome or an updated browser.'}
          </span>
        </div>
      ) : serverEnabled === false ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--navbar)] px-4 py-3 text-sm text-[var(--muted)]">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-[var(--primary)]" />
          <span>
            {bn
              ? 'সার্ভারে এখনো Web Push (VAPID) key সেট করা হয়নি। চালু হলে এখান থেকে ১ ট্যাপেই নোটিফিকেশন অন করতে পারবেন।'
              : 'Web Push (VAPID) keys are not configured on the server yet.'}
          </span>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          {subscribed ? (
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              className="min-h-[48px] w-full rounded-full px-6 sm:w-auto"
              onClick={() => void handleDisable()}
            >
              <BellOff className="h-4 w-4" />
              <span>
                {busy
                  ? bn
                    ? 'বন্ধ হচ্ছে...'
                    : 'Turning off...'
                  : bn
                    ? 'মোবাইলে নোটিফিকেশন বন্ধ করুন'
                    : 'Turn Off Notifications'}
              </span>
            </Button>
          ) : (
            <Button
              type="button"
              variant="accent"
              disabled={busy || serverEnabled === null}
              className="min-h-[48px] w-full rounded-full px-6 sm:w-auto"
              onClick={() => void handleEnable()}
            >
              <Bell className="h-4 w-4" />
              <span>
                {busy
                  ? bn
                    ? 'চালু হচ্ছে...'
                    : 'Enabling...'
                  : bn
                    ? 'মোবাইলে নোটিফিকেশন চালু করুন'
                    : 'Enable Mobile Notifications'}
              </span>
            </Button>
          )}
        </div>
      )}

      {message && (
        <div
          role={message.tone === 'danger' ? 'alert' : 'status'}
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium ${
            message.tone === 'safe'
              ? 'border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] text-[var(--safe)]'
              : message.tone === 'warn'
                ? 'border-[var(--tint-amber-border)] bg-[var(--tint-amber)] text-[var(--warn)]'
                : 'border-[var(--tint-rose-border)] bg-[var(--tint-rose)] text-[var(--danger)]'
          }`}
        >
          {message.tone === 'safe' ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          )}
          <span className="leading-relaxed">{message.text}</span>
        </div>
      )}

      <p className="flex items-start gap-2 rounded-xl bg-[var(--navbar)] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--muted)]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
        <span>
          {bn
            ? 'আইফোন (iPhone Safari) ব্যবহারকারী হলে আগে Share → "Add to Home Screen" করে CareHub যোগ করুন, তারপর এখান থেকে নোটিফিকেশন চালু করুন।'
            : 'On iPhone Safari, tap Share → "Add to Home Screen" first, then open CareHub from your Home Screen to enable notifications.'}
        </span>
      </p>
    </Card>
  );
}
