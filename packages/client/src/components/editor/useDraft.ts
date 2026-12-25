/**
 * A composer's draft on the account (forums D12) — read once when the
 * composer opens a place, kept as the person types (2 s idle, and at once
 * on blur, unmount and page unload), dropped only when a send was not
 * refused (D20). Nothing is pushed: another device reads the draft when it
 * opens the same place.
 *
 * ⚠ A guest has no home; the server keeps nothing and the composer holds
 * the text in memory, which is all this hook needs to know.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { DraftRecord } from '@saxonberg/types';
import { websocketClient } from '../../services/websocket';

/** How long typing must pause before the draft is kept. */
export const DRAFT_IDLE_MS = 2_000;

interface Pending {
  body: string;
  title?: string;
  flair?: string;
}

export interface DraftHandle {
  /** The kept draft once read: `undefined` while asking, `null` for none. */
  loaded: DraftRecord | null | undefined;
  /** Note what is typed now; it is kept after the idle pause. */
  keep: (body: string, extra?: { title?: string; flair?: string }) => void;
  /** Keep what is pending now. */
  flush: () => void;
  /** Drop the draft — the send took the text. */
  clear: () => void;
}

export function useDraft(place: string | null): DraftHandle {
  const [loaded, setLoaded] = useState<DraftRecord | null | undefined>(undefined);
  const placeRef = useRef(place);
  const pending = useRef<Pending | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    const p = pending.current;
    pending.current = null;
    const at = placeRef.current;
    if (p === null || at === null) return;
    websocketClient.draftWrite(at, p.body, {
      ...(p.title !== undefined ? { title: p.title } : {}),
      ...(p.flair !== undefined ? { flair: p.flair } : {}),
    });
  }, []);

  useEffect(() => {
    placeRef.current = place;
    if (place === null) {
      setLoaded(null);
      return;
    }
    let live = true;
    setLoaded(undefined);
    void websocketClient.draftRead(place).then((d) => {
      if (live) setLoaded(d);
    });
    const onUnload = (): void => flush();
    window.addEventListener('beforeunload', onUnload);
    return () => {
      live = false;
      window.removeEventListener('beforeunload', onUnload);
      flush();
    };
  }, [place, flush]);

  const keep = useCallback(
    (body: string, extra?: { title?: string; flair?: string }) => {
      pending.current = { body, ...(extra ?? {}) };
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = setTimeout(flush, DRAFT_IDLE_MS);
    },
    [flush],
  );

  const clear = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    pending.current = null;
    if (placeRef.current !== null) websocketClient.draftWrite(placeRef.current, null);
  }, []);

  return { loaded, keep, flush, clear };
}
