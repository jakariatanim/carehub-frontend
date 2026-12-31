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

/**
 * Live SSE hook with one-time 30s token, exponential-backoff reconnect
 * (fetching a NEW token on every error), and 30s polling fallback.
 * Skips connecting without a stored token and stops retrying permanently on 401/403.
 */
export function useLiveEvents(
  enabled: boolean,
  onEvent: (payload: LiveEventPayload) => void,
) {
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    if (!enabled) return;
    if (!getStoredToken()) return;

    let cancelled = false;
    let source: EventSource | null = null;
    let retryTimer: number | null = null;
    let pollTimer: number | null = null;
    let attempt = 0;

    const startPollingFallback = () => {
      if (pollTimer !== null || cancelled) return;
      pollTimer = window.setInterval(() => {
        if (!cancelled) {
          onEventRef.current({ event: 'poll_tick' });
        }
      }, POLL_INTERVAL_MS);
    };

    const stopPollingFallback = () => {
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    const closeSource = () => {
      if (source) {
        source.close();
        source = null;
      }
    };

    const scheduleReconnect = () => {
      if (cancelled || retryTimer !== null) return;
      if (!getStoredToken()) {
        cancelled = true;
        closeSource();
        stopPollingFallback();
        return;
      }
      startPollingFallback();
      const delay = Math.min(MAX_RETRY_MS, BASE_RETRY_MS * Math.pow(2, attempt));
      attempt = Math.min(attempt + 1, 5);
      retryTimer = window.setTimeout(() => {
        retryTimer = null;
        void connect();
      }, delay);
    };

    const handleIncoming = (eventName: string, ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as Record<string, unknown>;
        onEventRef.current({
          ...parsed,
          event: typeof parsed.event === 'string' ? parsed.event : eventName,
        });
      } catch {
        onEventRef.current({ event: eventName });
      }
    };

    const connect = async () => {
      if (cancelled) return;
      if (!getStoredToken()) {
        cancelled = true;
        closeSource();
        stopPollingFallback();
        return;
      }
      closeSource();

      try {
        // Always fetch a NEW one-time 30s token before connecting
        const res = await apiFetch<{
          success: true;
          data: { token: string; expiresInSeconds: number };
        }>('/api/v1/auth/sse-token', { method: 'POST' });

        if (cancelled) return;

        const url = `${API_URL}/api/v1/events?token=${encodeURIComponent(res.data.token)}`;
        const es = new EventSource(url);
        source = es;

        es.onopen = () => {
          attempt = 0;
          stopPollingFallback();
        };

        for (const name of ['alerts_updated', 'dose_updated', 'interaction_job_created', 'message']) {
          es.addEventListener(name, (ev) => handleIncoming(name, ev as MessageEvent));
        }

        es.onerror = () => {
          closeSource();
          scheduleReconnect();
        };
      } catch (err) {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          cancelled = true;
          closeSource();
          stopPollingFallback();
          return;
        }
        scheduleReconnect();
      }
    };

    void connect();

    return () => {
      cancelled = true;
      closeSource();
      stopPollingFallback();
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
        retryTimer = null;
      }
    };
  }, [enabled]);
}
