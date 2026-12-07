/**
 * Switching OBS's scene from the overlay (broadcast-ready D14).
 *
 * Three routes, in order, and never silent:
 *
 * 1. **The browser source itself** — `window.obsstudio.setCurrentScene`,
 *    present when the source's *Page permissions* are *Advanced access to
 *    OBS*. No network, no password.
 * 2. **obs-websocket** — `VITE_OBS_WS_URL` (+ `VITE_OBS_WS_PASSWORD`), the
 *    v5 protocol spoken over a raw WebSocket (Hello → Identify with the
 *    auth challenge → `SetCurrentProgramScene`). No dependency.
 * 3. **Neither** — nothing switches, and `applyScene` says why so the page
 *    can show it in a corner.
 */

/** The `window.obsstudio` surface an Advanced-access source gets. */
interface ObsStudio {
  setCurrentScene?: (name: string) => void;
  getCurrentScene?: (cb: (scene: { name: string }) => void) => void;
}

declare global {
  interface Window {
    obsstudio?: ObsStudio;
  }
}

/** How a scene request went. */
export type SceneResult =
  | { ok: true; via: 'browser-source' | 'obs-websocket' }
  | { ok: false; why: string };

/** sha256, base64 — the v5 auth step. */
async function sha256b64(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  let bin = '';
  for (const b of new Uint8Array(digest)) bin += String.fromCharCode(b);
  return btoa(bin);
}

/** One request over obs-websocket v5, then close. */
function viaObsWebsocket(url: string, password: string, scene: string): Promise<SceneResult> {
  return new Promise((resolve) => {
    let ws: WebSocket;
    try {
      ws = new WebSocket(url, 'obswebsocket.json');
    } catch (err) {
      resolve({ ok: false, why: `obs-websocket: ${String(err)}` });
      return;
    }
    const done = (r: SceneResult) => {
      resolve(r);
      try {
        ws.close();
      } catch {
        /* already closed */
      }
    };
    const timer = setTimeout(() => done({ ok: false, why: 'obs-websocket: no answer' }), 5000);
    ws.onerror = () => {
      clearTimeout(timer);
      done({ ok: false, why: `obs-websocket: cannot reach ${url}` });
    };
    ws.onmessage = async (ev) => {
      const msg = JSON.parse(String(ev.data)) as { op: number; d: Record<string, unknown> };
      if (msg.op === 0) {
        // Hello → Identify (with auth when the server asks for it).
        const auth = msg.d.authentication as { challenge: string; salt: string } | undefined;
        const d: Record<string, unknown> = { rpcVersion: 1 };
        if (auth) {
          const secret = await sha256b64(password + auth.salt);
          d.authentication = await sha256b64(secret + auth.challenge);
        }
        ws.send(JSON.stringify({ op: 1, d }));
      } else if (msg.op === 2) {
        // Identified → the one request.
        ws.send(
          JSON.stringify({
            op: 6,
            d: {
              requestType: 'SetCurrentProgramScene',
              requestId: 'rodney-scene',
              requestData: { sceneName: scene },
            },
          }),
        );
      } else if (msg.op === 7) {
        clearTimeout(timer);
        const status = msg.d.requestStatus as { result: boolean; comment?: string };
        done(
          status.result
            ? { ok: true, via: 'obs-websocket' }
            : { ok: false, why: `obs-websocket: ${status.comment ?? 'refused'}` },
        );
      }
    };
    ws.onclose = (ev) => {
      clearTimeout(timer);
      // 4009 = authentication failed.
      if (ev.code === 4009) resolve({ ok: false, why: 'obs-websocket: wrong password' });
    };
  });
}

/** Ask OBS to show `scene`. Resolves with how, or why not. */
export async function applyScene(scene: string): Promise<SceneResult> {
  const obs = window.obsstudio;
  if (obs?.setCurrentScene) {
    obs.setCurrentScene(scene);
    return { ok: true, via: 'browser-source' };
  }
  const url = import.meta.env.VITE_OBS_WS_URL;
  if (url) return viaObsWebsocket(url, import.meta.env.VITE_OBS_WS_PASSWORD ?? '', scene);
  return {
    ok: false,
    why: window.obsstudio
      ? 'scene switch off: give this source Advanced access to OBS'
      : 'scene switch off: not in OBS, and no VITE_OBS_WS_URL',
  };
}

// ---- the OBS report (broadcast D3) -----------------------------------------

/** What the overlay tells the server of OBS — the wire's `ObsStatus`. */
export interface ObsReport {
  recording: boolean;
  recordMs: number | null;
  streaming: boolean;
  streamMs: number | null;
}

/** The slice of a WebSocket the link uses — injected in tests. */
export interface ObsSocket {
  send(data: string): void;
  close(): void;
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onclose: ((ev: { code?: number }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
}

/** How the link is set up. */
export interface ObsLinkOptions {
  /** obs-websocket's URL (`VITE_OBS_WS_URL`). */
  url: string;
  password?: string;
  /** Hands each report to the overlay socket, as `obs-status`. */
  report: (status: ObsReport) => void;
  /** Opens the obs-websocket connection (a real WebSocket by default). */
  open?: (url: string) => ObsSocket;
  /** How often OBS is asked (5 s). */
  pollMs?: number;
  /** How often an unchanged report is re-sent (10 s). */
  heartbeatMs?: number;
  /** How long after a drop the link reconnects (5 s). */
  retryMs?: number;
  now?: () => number;
}

/**
 * ⭐ ObsLink — one obs-websocket connection that READS OBS (broadcast D3):
 * every `pollMs` it asks `GetRecordStatus` and `GetStreamStatus`, and hands
 * the server an `obs-status` at the first answer, whenever recording or
 * streaming starts or stops, and every `heartbeatMs` regardless — so the
 * server can tell *OBS isn't recording* (a fresh report saying so) from
 * *Rodney isn't connected to OBS* (no fresh report). It never writes to
 * OBS; scene switching stays {@link applyScene}'s one-shot request.
 *
 * The browser-source API has no timecode, so without `VITE_OBS_WS_URL`
 * there is no link and no report at all.
 */
export class ObsLink {
  private socket: ObsSocket | null = null;
  private identified = false;
  private stopped = true;
  private poll: ReturnType<typeof setInterval> | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private record: { active: boolean; ms: number | null } | null = null;
  private stream: { active: boolean; ms: number | null } | null = null;
  private last: { report: ObsReport; at: number } | null = null;
  private seq = 0;
  /** The requests of this round still unanswered — a report waits for both. */
  private pending = new Set<string>();

  constructor(private readonly opts: ObsLinkOptions) {}

  /** Connect and start polling; reconnects after a drop until {@link stop}. */
  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    this.connect();
  }

  /** Close the connection and stop everything. */
  stop(): void {
    this.stopped = true;
    this.clearTimers();
    const s = this.socket;
    this.socket = null;
    this.identified = false;
    if (s) {
      try {
        s.close();
      } catch {
        /* already closed */
      }
    }
  }

  private connect(): void {
    if (this.stopped) return;
    let ws: ObsSocket;
    try {
      ws = this.opts.open ? this.opts.open(this.opts.url) : (new WebSocket(this.opts.url, 'obswebsocket.json') as unknown as ObsSocket);
    } catch {
      this.scheduleRetry();
      return;
    }
    this.socket = ws;
    this.identified = false;
    ws.onmessage = (ev) => {
      void this.onMessage(ws, String(ev.data));
    };
    ws.onerror = () => {
      try {
        ws.close();
      } catch {
        /* already closed */
      }
    };
    ws.onclose = () => {
      if (this.socket !== ws) return;
      this.socket = null;
      this.identified = false;
      this.clearTimers();
      this.record = null;
      this.stream = null;
      this.scheduleRetry();
    };
  }

  private async onMessage(ws: ObsSocket, raw: string): Promise<void> {
    let msg: { op: number; d: Record<string, unknown> };
    try {
      msg = JSON.parse(raw) as { op: number; d: Record<string, unknown> };
    } catch {
      return;
    }
    if (msg.op === 0) {
      const auth = msg.d.authentication as { challenge: string; salt: string } | undefined;
      const d: Record<string, unknown> = { rpcVersion: 1 };
      if (auth) {
        const secret = await sha256b64((this.opts.password ?? '') + auth.salt);
        d.authentication = await sha256b64(secret + auth.challenge);
      }
      ws.send(JSON.stringify({ op: 1, d }));
    } else if (msg.op === 2) {
      this.identified = true;
      this.ask();
      this.poll = setInterval(() => this.ask(), this.opts.pollMs ?? 5000);
    } else if (msg.op === 7) {
      const ok = (msg.d.requestStatus as { result?: boolean } | undefined)?.result === true;
      const data = (msg.d.responseData ?? {}) as { outputActive?: unknown; outputDuration?: unknown };
      const reading = {
        active: ok && data.outputActive === true,
        ms: ok && data.outputActive === true && typeof data.outputDuration === 'number' ? data.outputDuration : null,
      };
      if (msg.d.requestType === 'GetRecordStatus') this.record = reading;
      else if (msg.d.requestType === 'GetStreamStatus') this.stream = reading;
      else return;
      this.pending.delete(String(msg.d.requestType));
      if (this.pending.size === 0) this.maybeReport();
    }
  }

  /** Ask OBS both statuses. */
  private ask(): void {
    const ws = this.socket;
    if (!ws || !this.identified) return;
    this.pending = new Set(['GetRecordStatus', 'GetStreamStatus']);
    for (const requestType of this.pending) {
      this.seq += 1;
      ws.send(JSON.stringify({ op: 6, d: { requestType, requestId: `rodney-${this.seq}` } }));
    }
  }

  /** Report once a round's two answers are in: first, on a change, and on the heartbeat. */
  private maybeReport(): void {
    if (!this.record || !this.stream) return;
    const report: ObsReport = {
      recording: this.record.active,
      recordMs: this.record.ms,
      streaming: this.stream.active,
      streamMs: this.stream.ms,
    };
    const now = (this.opts.now ?? Date.now)();
    const prev = this.last;
    const changed = !prev || prev.report.recording !== report.recording || prev.report.streaming !== report.streaming;
    if (changed || now - prev.at >= (this.opts.heartbeatMs ?? 10_000)) {
      this.last = { report, at: now };
      this.opts.report(report);
    }
  }

  private scheduleRetry(): void {
    if (this.stopped || this.retry) return;
    this.retry = setTimeout(() => {
      this.retry = null;
      this.connect();
    }, this.opts.retryMs ?? 5000);
  }

  private clearTimers(): void {
    if (this.poll) clearInterval(this.poll);
    this.poll = null;
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
  }
}
