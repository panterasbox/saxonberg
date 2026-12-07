import { useEffect, useRef, useState } from 'react';

import type { StreamAlert } from '../show/wire';

/**
 * ⭐ The overlay's alert queue (broadcast D9). The server words each alert
 * and decides when it leaves (the hold, the burst); the overlay plays what
 * it receives IN ORDER, ONE AT A TIME, each for its `seconds`, over the
 * lower third's rotation — which resumes when the queue is empty.
 *
 * `AlertPlayer` is the queue, timer-driven and React-free so a test can
 * hold it to fake timers; `useAlerts` feeds it the feed's alerts.
 */
export class AlertPlayer {
  private readonly seen = new Set<string>();
  private readonly waiting: StreamAlert[] = [];
  private current: StreamAlert | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly onChange: (current: StreamAlert | null) => void) {}

  /** Offer the alerts received so far; each id plays once. */
  offer(alerts: readonly StreamAlert[]): void {
    for (const alert of alerts) {
      if (this.seen.has(alert.id)) continue;
      this.seen.add(alert.id);
      this.waiting.push(alert);
    }
    if (this.current === null && this.waiting.length > 0) this.next();
  }

  /** The alert on screen now, or null (the rotation shows). */
  playing(): StreamAlert | null {
    return this.current;
  }

  /** Stop: nothing plays, nothing is timed. */
  stop(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private next(): void {
    this.current = this.waiting.shift() ?? null;
    this.onChange(this.current);
    if (this.current === null) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.next();
    }, Math.max(1, this.current.seconds) * 1000);
  }
}

/** The alert playing now, from the feed's alerts — null while the rotation shows. */
export default function useAlerts(alerts: readonly StreamAlert[]): StreamAlert | null {
  const [current, setCurrent] = useState<StreamAlert | null>(null);
  const player = useRef<AlertPlayer | null>(null);
  if (player.current === null) player.current = new AlertPlayer(setCurrent);

  useEffect(() => {
    player.current?.offer(alerts);
  }, [alerts]);

  useEffect(() => () => player.current?.stop(), []);

  return current;
}

/** Where a sound's media key resolves: `VITE_MEDIA_BASE_URL`, else Rodney's own `/media/` (D12). */
export function mediaUrl(key: string): string {
  const base = import.meta.env.VITE_MEDIA_BASE_URL ?? '/media/';
  return `${base.endsWith('/') ? base : `${base}/`}${key.replace(/^\/+/, '')}`;
}
