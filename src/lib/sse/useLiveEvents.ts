'use client';

import { useEffect } from 'react';

export interface LiveEventPayload {
  event: string;
  [key: string]: unknown;
}

/**
 * Shared SSE hook stub (Phase 0).
 * Full token fetch + EventSource reconnect + 30s polling fallback land in Phase 6.
 */
export function useLiveEvents(
  _enabled: boolean,
  _onEvent: (payload: LiveEventPayload) => void,
) {
  useEffect(() => {
    // Phase 0 stub
  }, [_enabled, _onEvent]);
}
