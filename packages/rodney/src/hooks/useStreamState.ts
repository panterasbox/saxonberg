import { useEffect, useRef, useState } from 'react';

import { ObsLink } from '../obs';

import type {
  ChatService,
  CrawlNextMessage,
  LineRetractedEnvelope,
  ObsStatusMessage,
  RelayChatEnvelope,
  StreamAlert,
  StreamCrawlLine,
  StreamEventEnvelope,
  StreamShow,
  StreamStateEnvelope,
} from '../show/wire';

export type { ChatService } from '../show/wire';

/**
 * The broadcast feed — ONE streamer's read-only overlay projection over
 * WebSocket (broadcast-ready D5). Connects to
 * `${VITE_SAXONBERG_WS}/?broadcast=<token>`, where the token is the one
 * `stream token` issued in game, and tracks that streamer's pushed show,
 * their own relay chat, and the crawl's latest pass — asked for one pass
 * at a time (`crawl-next`, broadcast D6): the server chooses and ages the
 * lines; the overlay only plays them.
 *
 * ⭐ Fail closed: when the socket drops, `connected` goes false and the
 * last `state` is KEPT — the overlay holds its scene; nothing here ever
 * infers `live`.
 */

/** One pass of the crawl as the server sent it; `pass` tells two equal passes apart. */
export interface CrawlPass {
  pass: number;
  lines: StreamCrawlLine[];
}

/** One chat line as the overlay renders it. */
export interface ChatLine {
  id: number;
  service: ChatService;
  author: string;
  /** True when the speaker is (or is linked to) a Saxonberg character. */
  inGame: boolean;
  /** Escaped plain text from the server — never markup. */
  text: string;
  /** The line's platform id, when relayed with one — a retraction names it. */
  relayId?: string;
  /** True once a moderator removed it: `text` then reads *removed by a moderator*. */
  removed?: boolean;
}

export interface StreamFeed {
  /** True while a WS connection is open. */
  connected: boolean;
  /**
   * Latest pushed show, or null before the first snapshot arrives. Kept
   * across a drop — the last thing the server said stands.
   */
  state: StreamShow | null;
  /** The most recent chat lines, oldest first. */
  chat: ChatLine[];
  /** The crawl's latest pass, or null before the first arrives. */
  crawl: CrawlPass | null;
  /**
   * The alerts received, oldest first (broadcast D9) — worded by the
   * server; `useAlerts` plays each once, in order, one at a time.
   */
  alerts: StreamAlert[];
}

/** The feed, and how the crawl asks for its next pass. */
export interface StreamFeedHandle extends StreamFeed {
  /** Ask the server for the crawl's next pass (a no-op while disconnected). */
  nextCrawl: () => void;
}

/** What a retracted line reads on the overlay (the server's MML, as plain words). */
const REMOVED_TEXT = 'removed by a moderator';

/** How many chat lines the overlay keeps. */
const CHAT_KEEP = 40;

/** How many received alerts the feed remembers — far more than ever wait at once. */
const ALERTS_KEEP = 50;

function toChatLine(env: RelayChatEnvelope): Omit<ChatLine, 'id'> {
  const s = env.speaker;
  const author =
    s.kind === 'in-game' ? s.ref.displayName ?? 'a player' : s.externalName;
  return {
    service: env.service,
    author,
    inGame: s.kind !== 'external',
    text: env.text,
    ...(env.relayId !== undefined ? { relayId: env.relayId } : {}),
  };
}

type FeedMessage =
  | Partial<StreamStateEnvelope>
  | Partial<RelayChatEnvelope>
  | Partial<LineRetractedEnvelope>
  | Partial<StreamEventEnvelope>;

/**
 * ⭐ One frame off the feed, folded into the feed's state — pure, so a
 * test can hold it to every kind. `id` is claimed by the caller for the
 * frame (a chat line's, or the crawl pass's). A frame of a kind it does
 * not know leaves the feed as it was.
 */
export function feedWith(f: StreamFeed, msg: FeedMessage, id: number): StreamFeed {
  if (msg?.type === 'stream-state' && 'state' in msg && msg.state) {
    return { ...f, connected: true, state: msg.state };
  }
  if (msg?.type === 'relay-chat' && 'speaker' in msg && msg.speaker) {
    return { ...f, chat: [...f.chat, { ...toChatLine(msg as RelayChatEnvelope), id }].slice(-CHAT_KEEP) };
  }
  if (msg?.type === 'line-retracted' && 'relayId' in msg && msg.relayId) {
    // Replaced, never dropped: the viewer can tell a line was taken out.
    const relayId = msg.relayId;
    return {
      ...f,
      chat: f.chat.map((line) =>
        line.relayId === relayId ? { ...line, text: REMOVED_TEXT, removed: true } : line,
      ),
    };
  }
  if (msg?.type === 'stream-event' && 'kind' in msg && msg.kind === 'crawl' && 'lines' in msg && Array.isArray(msg.lines)) {
    // The server's pass, as sent — chosen and aged there (D6).
    return { ...f, crawl: { pass: id, lines: msg.lines } };
  }
  if (msg?.type === 'stream-event' && 'kind' in msg && msg.kind === 'alert' && 'id' in msg && typeof msg.id === 'string') {
    // An alert for this streamer, as worded (D9). The envelope's own
    // fields are dropped; a repeat of an id is the same alert.
    const { type: _t, frameId: _f, kind: _k, ...alert } = msg as StreamAlert & { type: string; frameId: number; kind: string };
    if (f.alerts.some((a) => a.id === alert.id)) return f;
    return { ...f, alerts: [...f.alerts, alert].slice(-ALERTS_KEEP) };
  }
  return f;
}

/** Build the broadcast WS URL from env, or null when not configured. */
function resolveBroadcastUrl(): string | null {
  const base = import.meta.env.VITE_SAXONBERG_WS;
  const token = import.meta.env.VITE_BROADCAST_TOKEN;
  if (!base || !token) return null;
  try {
    const url = new URL(base);
    url.protocol = url.protocol === 'https:' ? 'wss:' : url.protocol;
    url.searchParams.set('broadcast', token);
    return url.toString();
  } catch {
    return null;
  }
}

const RECONNECT_MS = 2000;

// ── ?mock — a canned feed so the overlay can be looked at with no server ──

const MOCK_LINES: Array<Omit<ChatLine, 'id'>> = [
  { service: 'twitch', author: 'ironmonger', inGame: false, text: 'is the river still drowning people' },
  { service: 'youtube', author: 'Mara K.', inGame: false, text: 'first time here, what is this game?' },
  { service: 'twitch', author: 'Iffy', inGame: true, text: 'log in, the clinic is open' },
  { service: 'youtube', author: 'quietgeologist', inGame: false, text: 'the ore grades are real?' },
  { service: 'twitch', author: 'pelt_and_tallow', inGame: false, text: 'brb making a sandwich, same as you' },
  { service: 'twitch', author: 'Odo', inGame: true, text: 'the silk house lost a whole tray to pebrine lol' },
  { service: 'youtube', author: 'S. Whitcombe', inGame: false, text: 'how long until the demo?' },
  { service: 'twitch', author: 'ironmonger', inGame: false, text: 'the banners look great' },
];

function useMockChat(enabled: boolean, push: (line: Omit<ChatLine, 'id'>) => void) {
  useEffect(() => {
    if (!enabled) return;
    let i = 0;
    const tick = () => push(MOCK_LINES[i++ % MOCK_LINES.length]);
    // Prefill on a timer, not inline, so a dev-mode double effect cancels it.
    const prefill = setTimeout(() => {
      for (let n = 0; n < 4; n++) tick();
    }, 0);
    const id = setInterval(tick, 2600);
    return () => {
      clearTimeout(prefill);
      clearInterval(id);
    };
  }, [enabled, push]);
}

/**
 * Subscribe to the broadcast feed. Resilient: reconnects on drop with a
 * fixed backoff, and reports `connected: false` so callers can fall back to
 * local/demo behavior. When env isn't configured it stays disconnected and
 * never opens a socket (pure offline mode). With `?mock` in the page URL and
 * no feed configured, chat is fed from canned lines.
 */
export default function useStreamState(opts: { crawl?: boolean } = {}): StreamFeedHandle {
  const [feed, setFeed] = useState<StreamFeed>({
    connected: false,
    state: null,
    chat: [],
    crawl: null,
    alerts: [],
  });
  const wsRef = useRef<WebSocket | null>(null);
  const nextChatId = useRef(1);
  const nextPassId = useRef(1);
  const wantsCrawl = opts.crawl === true;

  /** Ask for the crawl's next pass on the open socket (D6). */
  const nextCrawl = useRef(() => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const message: CrawlNextMessage = { type: 'crawl-next' };
    ws.send(JSON.stringify(message));
  }).current;

  const pushChat = useRef((line: Omit<ChatLine, 'id'>) => {
    const id = nextChatId.current++;
    setFeed((f) => ({ ...f, chat: [...f.chat, { ...line, id }].slice(-CHAT_KEEP) }));
  }).current;

  const url = resolveBroadcastUrl();
  const mock = !url && new URLSearchParams(window.location.search).has('mock');
  useMockChat(mock, pushChat);

  useEffect(() => {
    if (!url) return; // not configured → stay offline

    let disposed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let obsLink: ObsLink | null = null;

    const connect = () => {
      if (disposed) return;
      let ws: WebSocket;
      try {
        ws = new WebSocket(url);
      } catch {
        reconnectTimer = setTimeout(connect, RECONNECT_MS);
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) return;
        setFeed((f) => ({ ...f, connected: true }));
        // The live page's crawl starts by asking for its first pass; the
        // next is asked as each pass leaves the screen.
        if (wantsCrawl) nextCrawl();
        // ⭐ Report OBS to the server while the feed is open (broadcast D3):
        // the broadcast log's recording times. No obs-websocket URL, no link.
        const obsUrl = import.meta.env.VITE_OBS_WS_URL;
        if (obsUrl && !obsLink) {
          obsLink = new ObsLink({
            url: obsUrl,
            password: import.meta.env.VITE_OBS_WS_PASSWORD ?? '',
            report: (status) => {
              if (wsRef.current !== ws || ws.readyState !== WebSocket.OPEN) return;
              const message: ObsStatusMessage = { type: 'obs-status', ...status };
              ws.send(JSON.stringify(message));
            },
          });
          obsLink.start();
        }
      };

      ws.onmessage = (ev) => {
        if (disposed) return;
        try {
          const msg = JSON.parse(ev.data as string) as FeedMessage;
          // One id per frame, claimed outside the updater: a chat line's,
          // or the crawl pass's.
          const id = msg?.type === 'relay-chat' ? nextChatId.current++ : nextPassId.current++;
          setFeed((f) => feedWith(f, msg, id));
        } catch {
          // Ignore non-JSON / unexpected frames — the feed is tolerant.
        }
      };

      const scheduleReconnect = () => {
        obsLink?.stop();
        obsLink = null;
        if (disposed) return;
        // ⭐ Hold the scene: only `connected` changes; `state` stays.
        setFeed((f) => ({ ...f, connected: false }));
        reconnectTimer = setTimeout(connect, RECONNECT_MS);
      };

      ws.onclose = scheduleReconnect;
      ws.onerror = () => ws.close();
    };

    connect();

    return () => {
      disposed = true;
      obsLink?.stop();
      obsLink = null;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [url, pushChat, wantsCrawl, nextCrawl]);

  return { ...feed, nextCrawl };
}
