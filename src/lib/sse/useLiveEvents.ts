'use client';

import { useEffect, useRef } from 'react';
import { API_URL, ApiError, apiFetch, getStoredToken } from '@/lib/api';

export interface LiveEventPayload {
  event: string;
  [key: string]: unknown;
}

const POLL_INTERVAL_MS = 30_000;
const BASE_RETRY_MS = 2_000;
const MAX_RETRY_MS = 30_000;
const SSE_EVENTS = [
  'alerts_updated',
  'dose_updated',
  'interaction_job_created',
  'message',
] as const;

type Listener = (payload: LiveEventPayload) => void;

/**
 * Module-level singleton SSE manager per browser tab.
 *
 * Permanently prevents HTTP/1.1 6-connection-per-origin exhaustion (deadlock)
 * caused by:
 *   1. Multiple components on the same page calling `useLiveEvents()` (AppShell
 *      + CaregiverDashboard / NotificationsCenter / PatientDetail) -> now multiplexed
 *      through ONE shared EventSource per tab.
 *   2. Multiple open CareHub tabs holding permanent SSE streams -> hidden tabs
 *      immediately close their EventSource and receive updates via BroadcastChannel,
 *      freeing browser sockets for normal API requests.
 */
const subscribers = new Set<Listener>();
let source: EventSource | null = null;
let retryTimer: number | null = null;
let pollTimer: number | null = null;
let connectInFlight = false;
let attempt = 0;
let stoppedByAuthError = false;
let lifecycleAttached = false;
let broadcastChannel: BroadcastChannel | null = null;

function isTabVisible(): boolean {
  if (typeof document === 'undefined') return true;
  return document.visibilityState === 'visible';
}

function dispatchToLocal(payload: LiveEventPayload) {
  for (const fn of subscribers) {
    try {
      fn(payload);
    } catch {
      // isolate individual subscriber errors
    }
  }
}

function getChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!broadcastChannel) {
    broadcastChannel = new BroadcastChannel('carehub-live-events');
    broadcastChannel.onmessage = (ev: MessageEvent<LiveEventPayload>) => {
      if (ev.data && typeof ev.data.event === 'string') {
        dispatchToLocal(ev.data);
      }
    };
  }
  return broadcastChannel;
}

function emitEvent(payload: LiveEventPayload) {
  dispatchToLocal(payload);
  try {
    getChannel()?.postMessage(payload);
  } catch {
    // ignore closed channel errors
  }
}

function closeSource() {
  if (source) {
    source.close();
    source = null;
  }
}

function stopPolling() {
  if (pollTimer !== null) {
    window.clearInterval(pollTimer);
    pollTimer = null;
  }
}

function clearRetry() {
  if (retryTimer !== null) {
    window.clearTimeout(retryTimer);
    retryTimer = null;
  }
}

function teardownConnection() {
  closeSource();
  stopPolling();
  clearRetry();
}

function startPolling() {
  if (pollTimer !== null || subscribers.size === 0 || !isTabVisible()) return;
  pollTimer = window.setInterval(() => {
    if (subscribers.size > 0 && isTabVisible() && getStoredToken()) {
      dispatchToLocal({ event: 'poll_tick' });
    }
  }, POLL_INTERVAL_MS);
}

function scheduleReconnect() {
  if (retryTimer !== null || subscribers.size === 0 || stoppedByAuthError || !isTabVisible()) {
    return;
  }
  if (!getStoredToken()) {
    teardownConnection();
    return;
  }
  startPolling();
  const delay = Math.min(MAX_RETRY_MS, BASE_RETRY_MS * Math.pow(2, attempt));
  attempt = Math.min(attempt + 1, 5);
  retryTimer = window.setTimeout(() => {
    retryTimer = null;
    void ensureConnected();
  }, delay);
}

async function ensureConnected() {
  if (
    connectInFlight ||
    source ||
    subscribers.size === 0 ||
    stoppedByAuthError ||
    !isTabVisible()
  ) {
    return;
  }
  if (!getStoredToken()) {
    teardownConnection();
    return;
  }

  connectInFlight = true;
  try {
    const res = await apiFetch<{
      success: true;
      data: { token: string; expiresInSeconds: number };
    }>('/api/v1/auth/sse-token', { method: 'POST' });

    // Re-check conditions after async token request
    if (subscribers.size === 0 || stoppedByAuthError || !isTabVisible() || !getStoredToken()) {
      return;
    }

    closeSource();
    const url = `${API_URL}/api/v1/events?token=${encodeURIComponent(res.data.token)}`;
    const es = new EventSource(url);
    source = es;

    es.onopen = () => {
      attempt = 0;
      stopPolling();
    };

    for (const name of SSE_EVENTS) {
      es.addEventListener(name, (ev) => {
        const msg = ev as MessageEvent;
        try {
          const parsed = JSON.parse(msg.data) as Record<string, unknown>;
          emitEvent({
            ...parsed,
            event: typeof parsed.event === 'string' ? parsed.event : name,
          });
        } catch {
          emitEvent({ event: name });
        }
      });
    }

    es.onerror = () => {
      if (source === es) {
        closeSource();
        scheduleReconnect();
      }
    };
  } catch (err) {
    if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
      stoppedByAuthError = true;
      teardownConnection();
      return;
    }
    scheduleReconnect();
  } finally {
    connectInFlight = false;
  }
}

function handleVisibilityChange() {
  if (isTabVisible()) {
    if (subscribers.size > 0 && getStoredToken()) {
      stoppedByAuthError = false;
      attempt = 0;
      void ensureConnected();
      dispatchToLocal({ event: 'poll_tick' });
    }
  } else {
    // Free HTTP/1.1 socket immediately when tab moves to background
    teardownConnection();
  }
}

function handlePageHide() {
  teardownConnection();
}

function ensureLifecycleListeners() {
  if (lifecycleAttached || typeof window === 'undefined') return;
  lifecycleAttached = true;
  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('pagehide', handlePageHide);
  getChannel();
}

export function useLiveEvents(
  enabled: boolean,
  onEvent: (payload: LiveEventPayload) => void,
) {
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    if (!getStoredToken()) return;

    let cancelled = false;
    ensureLifecycleListeners();
    stoppedByAuthError = false;

    const handler: Listener = (payload) => {
      if (!cancelled) onEventRef.current(payload);
    };
    subscribers.add(handler);
    void ensureConnected();

    return () => {
      cancelled = true;
      subscribers.delete(handler);
      if (subscribers.size === 0) {
        teardownConnection();
      }
    };
  }, [enabled]);
}
