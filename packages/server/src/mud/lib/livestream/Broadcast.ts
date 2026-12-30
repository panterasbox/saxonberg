/**
 * BroadcastMixin — the stream a person is running (broadcast-ready D1),
 * kept by their Rodney app (broadcast W7, D45–D50).
 *
 * ⭐⭐ **The stream belongs to the streamer.** What used to be one
 * server-wide, in-memory `StreamState` singleton is now state on each
 * streamer's own installed Rodney (`RodneyApp`), saved on their line by the
 * persistence spine that already saves them (the host's apps slice,
 * `AetherHostMixin.captureSlice`): five phases, a standby reason, three deadlines, a topic and
 * an agenda, the program the stream runs (its pointer; the program holds the
 * channels) and the hashes of the tokens they issued. A restart restores all of it; two streamers never move each
 * other.
 *
 * ```
 * offline ─start─▶ starting ─live─▶ live ◀─back/live─ standby
 *    ▲                 │              │ ╲──away──────────▲
 *    └──── off ◀── ending ◀──end──────┴──────────────────┘
 * ```
 *
 * ⭐ **The mixin decides** (P5): every transition is a method here that
 * refuses BY NAME on an illegal move (`not-streaming`, `ending`, …); the
 * `rodney` controller parses and renders. Every change emits
 * `Events.StreamShowChanged { playerId, show }`, which the backend
 * `BroadcastFeed` routes to the sockets opened with this streamer's token,
 * and pushes `stream.state` to the streamer's own client.
 *
 * ⭐ **The projection is an ALLOWLIST** — {@link show} builds the wire
 * shape field by field: the phase and reason, the timers, the topic and
 * agenda, the client's layout and foreground, the VERB of the last command
 * (never its arguments). Nothing of another player, no frame, no card.
 *
 * ⏱ **Wall time, deliberately (D3).** The deadlines are epoch ms and the
 * outro timer is `ScheduleApi` milliseconds: the stream is interface tier,
 * outside the fiction, and its minutes are the audience's. Nothing here
 * reads the world clock. Only `ending → offline` happens on a timer; an
 * Away or Starting countdown that runs out changes nothing (fail closed —
 * only the streamer returns the desktop to the air).
 *
 * ⭐ **Composed on `RodneyApp` only** (the owner, 2026-12-06: *"at least
 * the phone I can opt in and everyone else can ignore all this"*): a
 * person who never installed Rodney composes none of this and stores no
 * field of it. The app reaches its person through `getHost()` — the player
 * id, the identity path it is saved under, the citizen's filter, the
 * client facts and the `stream.state` push are all the HOST's. Nobody is
 * *the* streamer (stream arrival): who may run `rodney` is the PROGRAM the
 * stream runs and its pen, not a role. Uninstalling forgets all of it.
 */

import type { NestingConstructor, FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { AetherHosted } from '../augmentation/AetherHosted';
import type {
  StreamPhase,
  StreamReason,
  StreamShowCore,
  StreamClientFacts,
  StreamForeground,
  StreamRotation,
} from '@saxonberg/types';
import { STREAM_FOREGROUNDS } from '@saxonberg/types';
import { EventApi } from '../../api/event';
import { Events } from '../events';
import { ScheduleApi } from '../../api/schedule';
import type { ScheduleHandle } from '../../api/schedule';
import { AppApi } from '../../api/app';
import { TrackedApi } from '../../api/tracked';
import { AppSettingKeys } from '../config/AppSettings';
import { MixinApi } from '../../api/mixin';
import { ModerationNode } from '../moderation/ModerationNode';
import { PersistableApi } from '../../api/persistable';
import type { StandbyReason } from './StandbyReason';
import { Crawl, type CrawlCandidate, type CrawlFollow, type CrawlPassInput } from './Crawl';
import { AlertQueue, type ReleasedAlert } from './AlertQueue';
import type { AlertDraft } from './AlertPreset';
import type { StreamCrawlLine } from '@saxonberg/types';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';

/**
 * ⭐ Who may re-publish a host's show for its overlay facts: the logics
 * whose facts sit beside the show — the court (Court Day), the votes (a
 * host's poll) and the stream's own logic (the goal metrics, broadcast D8).
 * Nobody else pokes a host's feed (P17).
 */
const FromOverlayFacts = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/api/CourtLogic#CourtLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/VoteLogic#VoteLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/StreamLogic#StreamLogic'),
);

/** The stream's own logic — the intake, the arrival, the tip, the verdict (broadcast D61). */
const FromStreamLogic = SecurityPolicies.FromModule('/platform/idea/api/StreamLogic#StreamLogic');

/**
 * ⭐ Who raises an alert (broadcast D9, D61): the stream's logic (a platform
 * event, an arrival, a tip, a verdict) and `rodney alert <kind>` (a
 * rehearsal) — never anyone else, so nothing reaches `playAlert` around
 * its gate.
 */
const FromTheAlertRaisers = SecurityPolicies.AnyOf(
  FromStreamLogic,
  SecurityPolicies.FromModule('/platform/idea/cmd/stream/rodney/RodneyAlertController'),
);

/** `rodney alert --off|--on` holds and releases the queue — its controller only (D61). */
const FromTheAlertVerb = SecurityPolicies.FromModule('/platform/idea/cmd/stream/rodney/RodneyAlertController');

/** `rodney ticker` steers the streamer's own lines — its controller only (D61). */
const FromTheTickerVerb = SecurityPolicies.FromModule('/platform/idea/cmd/stream/rodney/RodneyTickerController');

/**
 * Forgetting the tokens is the app's own act at uninstall (broadcast G3,
 * D61): `RodneyApp.releaseForUninstall` calls it on itself.
 */
const FromTheAppItself = SecurityPolicies.SelfOnly;

/** The chat services a streamer's channels can name. */
export type BroadcastService = 'twitch' | 'youtube' | 'kick';

/** The closed service vocabulary. */
export const BROADCAST_SERVICES: readonly BroadcastService[] = ['twitch', 'youtube', 'kick'];

/** A streamer's own chat channels, one handle per service. */
export type BroadcastChannels = Partial<Record<BroadcastService, string>>;

/** The token scopes a streamer can issue (D4 / D11). */
export type BroadcastTokenScope = 'overlay' | 'control';

/** The closed token-scope vocabulary. */
export const BROADCAST_TOKEN_SCOPES: readonly BroadcastTokenScope[] = ['overlay', 'control'];

/** The refusal words a transition can answer with. */
export type BroadcastRefusal =
  | 'not-streaming'
  | 'ending'
  | 'already-on-air'
  | 'no-agenda'
  | 'agenda-done'
  | 'unknown-panel';

/** A transition's answer: done, or refused by name. */
export type BroadcastResult = { ok: true } | { ok: false; refusal: BroadcastRefusal };

/** The client-state keys whose change moves the overlay. */
const SHOW_KEYS: ReadonlySet<string> = new Set([
  'stream.foreground',
  'cockpit.mode',
  'cockpit.layout',
]);

/** The outro's length when the setting is unreadable. */
const OUTRO_FALLBACK_MS = 60_000;

/** The crawl's no-repeat window when the setting is unreadable (broadcast D6). */
const TICKER_WINDOW_FALLBACK_MS = 600_000;

/** The alert burst window when the setting is unreadable (broadcast D9). */
const ALERT_BURST_FALLBACK_MS = 10_000;

/** One of the streamer's own crawl lines — their words, or a preset's (`preset` names it). */
export interface TickerLine {
  text: string;
  preset?: string;
}

/**
 * `rodney ticker`'s answer (broadcast D6, D20): whether the line rides the
 * crawl now (on air) or waits for the next broadcast, and how many lines a
 * clear took off.
 */
export interface TickerAnswer {
  onAir: boolean;
  cleared: number;
}

/** What one crawl pass is given beyond the streamer's own lines. */
export type CrawlGather = Omit<CrawlPassInput, 'own'>;

/** The surface other Stuff (and the controller) speak to. */
export interface BroadcastHost extends AetherHosted {
  getStreamPhase(): StreamPhase;
  /** On air = starting, live or ending: the phases redaction covers. */
  isOnAir(): boolean;
  startStream(atMs: number | null): BroadcastResult;
  goLive(): BroadcastResult;
  goStandby(reason: StandbyReason, durationMs: number | null): BroadcastResult;
  endStream(): BroadcastResult;
  goOffline(): BroadcastResult;
  nameTopic(topic: string | null): void;
  planAgenda(items: string[]): void;
  advanceStreamAgenda(): BroadcastResult;
  /** The path of the program this stream runs (stream arrival D12), or null. */
  getStreamProgram(): string | null;
  /** Point the stream at a program — the program loads with it; a gone one clears. */
  setStreamProgram(path: string | null): Promise<void>;
  steerRotation(action: 'pin' | 'skip' | 'clear', key: string | null): BroadcastResult;
  /** `rodney ticker <line>` / `--preset` / `--clear` — the streamer's own crawl lines. */
  steerTicker(action: 'put' | 'clear', line?: TickerLine): TickerAnswer;
  getTickerLines(): TickerLine[];
  /** One crawl pass at `nowMs` (broadcast D6): the own lines lead, the rest aged. */
  passCrawl(gather: CrawlGather, nowMs: number): StreamCrawlLine[];
  /** Offer an event line (a welcome, a verdict) to the next pass. */
  offerCrawlLine(line: CrawlCandidate, nowMs: number): void;
  /** Offer a follow (broadcast D10): it rides the next pass, collapsed with the others. */
  offerCrawlFollow(follow: CrawlFollow, nowMs: number): void;
  /** The event lines and follows waiting for the next pass — unaged (`rodney ticker`). */
  crawlWaiting(nowMs: number): { events: StreamCrawlLine[]; follows: string[] };
  /**
   * Raise an alert (broadcast D9): it leaves for this streamer's overlay
   * now, or after its burst closes, or — held — when alerts are on again.
   * `burstKey` collapses gifts from one supporter inside the burst window.
   */
  raiseAlert(draft: AlertDraft, burstKey?: string | null): void;
  /**
   * `rodney alert --off` (`true`) / `--on` (`false`): answers how many are
   * waiting (held), or how many the release sent on (resumed).
   */
  holdAlerts(on: boolean): number;
  areAlertsHeld(): boolean;
  /** The streamer — the player id of the person whose line runs this. */
  getStreamerId(): string | null;
  /**
   * Revoke both tokens (the OBS URL and the Stream Deck's) — at uninstall,
   * when the app forgets everything it kept (broadcast G3).
   */
  forgetTokens(): Promise<void>;
  /** Re-emit the show: what the overlay shows beside it (its polls, the court it holds) moved. */
  republishShow(): void;
  getStreamTokenHash(scope: BroadcastTokenScope): string | null;
  setStreamTokenHash(scope: BroadcastTokenScope, hash: string | null): void;
  show(): StreamShowCore;
  loadControls(extras: Record<string, unknown>): void;
}

export function BroadcastMixin<
  TBase extends NestingConstructor<Stuff & AetherHosted>,
>(Base: TBase) {
  class BroadcastMixin extends Base implements BroadcastHost {
    static _mixinName = 'BroadcastMixin';

    static fieldMeta: FieldMeta = {
      streamPhase: { persistent: true, runtimeState: true },
      streamReason: { persistent: true, runtimeState: true },
      streamStartsAt: { persistent: true, runtimeState: true, clock: false }, // real time: a broadcast is scheduled on the wall clock
      streamAwayUntil: { persistent: true, runtimeState: true },
      streamEndsAt: { persistent: true, runtimeState: true, clock: false }, // real time: a broadcast is scheduled on the wall clock
      streamTopic: { persistent: true, runtimeState: true },
      streamAgenda: { persistent: true, runtimeState: true },
      streamAgendaIndex: { persistent: true, runtimeState: true },
      streamTokenHashes: { persistent: true, runtimeState: true },
      streamProgram: { persistent: true, runtimeState: true },
      streamTicker: { persistent: true, runtimeState: true },
      streamAlertsHeld: { persistent: true, runtimeState: true },
    };

    /** The phase. Persisted. */
    public streamPhase: StreamPhase = 'offline';
    /** The standby reason as resolved at `rodney away` — persisted whole,
     *  so a restart needs no document read to show it. */
    public streamReason: StreamReason | null = null;
    public streamStartsAt: number | null = null;
    public streamAwayUntil: number | null = null;
    public streamEndsAt: number | null = null;
    public streamTopic: string | null = null;
    public streamAgenda: string[] = [];
    /** Index of the current agenda item; -1 before the first `next`. */
    public streamAgendaIndex = -1;
    /** sha256 hex of the live token per scope — what `rodney token` rotates. */
    public streamTokenHashes: Partial<Record<BroadcastTokenScope, string>> = {};
    /**
     * ⭐ The program this stream runs (stream arrival D12) — the path of a
     * `program` document, or null. The program holds the standing facts
     * (title, owner, feeds); the RUN stays here. Its setter loads the
     * program, so a restored Rodney's overlay reads it synchronously.
     */
    public streamProgram: string | null = null;
    /**
     * ⭐ The streamer's own crawl lines (broadcast D6) — their words and
     * presets, in the order set. Persisted with the run: they ride every
     * pass until cleared or the broadcast ends; set off air, they wait for
     * the next broadcast.
     */
    public streamTicker: TickerLine[] = [];

    /**
     * ⭐ Alerts held (`rodney alert --off`, broadcast D9) — persisted with
     * the run, so a restart keeps the hold; `rodney off` ends it.
     */
    public streamAlertsHeld = false;

    /** What leaves for the overlay, and when — transient (a restart drops what waited). */
    private streamAlerts: AlertQueue<AlertDraft> | null = null;
    /** The timer for the next open burst to close — transient. */
    private streamAlertTimer: ScheduleHandle | null = null;
    /** Orders the alerts' wording, so they leave in the order released. */
    private streamAlertChain: Promise<void> = Promise.resolve();
    /** The crawl, chosen and aged — transient, built on first use (a restart forgets what showed). */
    private streamCrawl: Crawl | null = null;
    /** The outro timer — transient, re-armed from `streamEndsAt`. */
    private streamOutroHandle: ScheduleHandle | null = null;
    /** The verb of the last command run on air — transient, verb only. */
    private streamLastVerb: string | null = null;
    /** The lower third's steering from the controls card — transient. */
    private streamRotation: StreamRotation = { pinned: null, skip: [] };
    /** Streamer-only facts merged into `stream.state` (reasons, numbers). */
    private streamExtras: Record<string, unknown> = {};

    public getStreamPhase(): StreamPhase {
      return this.streamPhase;
    }

    public isOnAir(): boolean {
      return (
        this.streamPhase === 'starting' ||
        this.streamPhase === 'live' ||
        this.streamPhase === 'ending'
      );
    }

    /**
     * ⭐ The one write of the phase: the stream reports itself, so who is on
     * air is tracked (`StreamLogic.HOSTS`), never asked of every player.
     */
    private enterPhase(phase: StreamPhase): void {
      this.streamPhase = phase;
      TrackedApi.touch(this);
    }

    /** `rodney start [in <dur>]` — Starting Soon, counting to `atMs`. */
    public startStream(atMs: number | null): BroadcastResult {
      if (this.streamPhase === 'ending') return { ok: false, refusal: 'ending' };
      if (this.streamPhase === 'live' || this.streamPhase === 'standby') {
        return { ok: false, refusal: 'already-on-air' };
      }
      this.enterPhase('starting');
      this.streamStartsAt = atMs;
      this.streamReason = null;
      this.streamAwayUntil = null;
      this.changed();
      return { ok: true };
    }

    /** `rodney live` / `rodney back` — the desktop goes on air. */
    public goLive(): BroadcastResult {
      if (this.streamPhase === 'offline') return { ok: false, refusal: 'not-streaming' };
      if (this.streamPhase === 'ending') return { ok: false, refusal: 'ending' };
      this.enterPhase('live');
      this.streamStartsAt = null;
      this.streamReason = null;
      this.streamAwayUntil = null;
      this.changed();
      return { ok: true };
    }

    /**
     * `rodney away <reason> [<dur>]` — Away, with the reason's copy and a
     * countdown (none for a privacy reason). ⭐ Allowed from `offline` as
     * well (continuity, lens 5): the shipped `stream away 15m` (now `rodney away 15m`) worked with
     * no stream started, and still does.
     */
    public goStandby(reason: StandbyReason, durationMs: number | null): BroadcastResult {
      if (this.streamPhase === 'ending') return { ok: false, refusal: 'ending' };
      this.enterPhase('standby');
      this.streamReason = reason.toView();
      this.streamAwayUntil =
        reason.privacy || durationMs === null ? null : Date.now() + durationMs;
      this.streamStartsAt = null;
      this.changed();
      return { ok: true };
    }

    /** `rodney end` — the outro, then offline when its timer fires. */
    public endStream(): BroadcastResult {
      if (this.streamPhase === 'offline') return { ok: false, refusal: 'not-streaming' };
      if (this.streamPhase === 'ending') return { ok: false, refusal: 'ending' };
      this.enterPhase('ending');
      this.streamEndsAt = Date.now() + this.outroMs();
      this.streamReason = null;
      this.streamAwayUntil = null;
      this.streamStartsAt = null;
      this.armOutro();
      this.changed();
      return { ok: true };
    }

    /** `rodney off` (and the outro's fire) — nothing on air. */
    public goOffline(): BroadcastResult {
      this.cancelOutro();
      // The broadcast ends: the own lines leave with it, and the crawl
      // forgets what it showed. Lines set off air wait on (D6).
      if (this.streamPhase !== 'offline') {
        this.streamTicker = [];
        this.streamCrawl = null;
      }
      // The hold ends with the broadcast, like a pin, and what waited is
      // dropped — a held queue never leaks into the next show (D9).
      this.cancelAlertTimer();
      this.streamAlerts?.clear();
      this.streamAlertsHeld = false;
      this.enterPhase('offline');
      this.streamReason = null;
      this.streamStartsAt = null;
      this.streamAwayUntil = null;
      this.streamEndsAt = null;
      this.streamLastVerb = null;
      this.streamRotation = { pinned: null, skip: [] };
      this.changed();
      return { ok: true };
    }

    public nameTopic(topic: string | null): void {
      const t = topic?.trim() ?? '';
      // ⭐ The on-air topic is text the audience reads (moderation-go-live
      // D19): asked of the streamer before it shows.
      const self = this.getHost();
      if (t.length > 0 && self && MixinApi.isCitizen(self)) {
        const refused = self.expressionRefusal({
          kind: 'speech', node: new ModerationNode('realm'), text: t, freeSlots: [], private: false,
        });
        if (refused) throw refused;
      }
      this.streamTopic = t.length > 0 ? t : null;
      this.changed();
    }

    public planAgenda(items: string[]): void {
      // The agenda shows on the overlay too (D19).
      const self = this.getHost();
      const text = items.map((i) => i.trim()).filter((i) => i.length > 0).join(', ');
      if (text.length > 0 && self && MixinApi.isCitizen(self)) {
        const refused = self.expressionRefusal({
          kind: 'speech', node: new ModerationNode('realm'), text, freeSlots: [], private: false,
        });
        if (refused) throw refused;
      }
      this.streamAgenda = items.map((i) => i.trim()).filter((i) => i.length > 0);
      this.streamAgendaIndex = this.streamAgenda.length > 0 ? 0 : -1;
      this.changed();
    }

    /** `rodney next` — the current item is done; the next is current. */
    public advanceStreamAgenda(): BroadcastResult {
      if (this.streamAgenda.length === 0) return { ok: false, refusal: 'no-agenda' };
      if (this.streamAgendaIndex >= this.streamAgenda.length) {
        return { ok: false, refusal: 'agenda-done' };
      }
      this.streamAgendaIndex += 1;
      this.changed();
      return { ok: true };
    }

    public getStreamProgram(): string | null {
      return this.streamProgram;
    }

    /**
     * The restore door and `program run`'s write: the program loads with
     * the app (the applier awaits this). ⚠ A program whose document is
     * gone is CLEARED with a logged reason — never a throw at login.
     */
    public async setStreamProgram(path: string | null): Promise<void> {
      let program: string | null = typeof path === 'string' ? path.trim() || null : null;
      if (program !== null) {
        try {
          const { StreamApi } = await import('../../api/stream');
          await StreamApi.programs().ensure(program);
        } catch (err) {
          // @quiet logged below; a Rodney citing a gone program runs none —
          // never a throw at login (stream arrival A2).
          console.warn(`BroadcastMixin: the program '${program}' could not be read; the stream runs none:`, err);
          program = null;
        }
      }
      this.streamProgram = program;
      TrackedApi.touch(this);
    }

    /** `rodney pin|skip|unpin [<key>]` — steer the lower third. */
    public steerRotation(
      action: 'pin' | 'skip' | 'clear',
      key: string | null,
    ): BroadcastResult {
      if (action === 'clear') {
        this.streamRotation = { pinned: null, skip: [] };
      } else if (key === null || key.trim() === '') {
        return { ok: false, refusal: 'unknown-panel' };
      } else if (action === 'pin') {
        this.streamRotation = { ...this.streamRotation, pinned: key.trim() };
      } else {
        const skip = new Set(this.streamRotation.skip);
        skip.add(key.trim());
        this.streamRotation = { ...this.streamRotation, skip: [...skip] };
      }
      this.changed();
      return { ok: true };
    }

    /**
     * `rodney ticker <line>` / `--preset <name>` (`put`) and `--clear`
     * (broadcast D6, D20). A put line is asked of the streamer first —
     * it is text the audience reads, as the topic is — and rides every
     * pass until cleared or the broadcast ends; put off air, it waits for
     * the next broadcast. A clear takes the own and preset lines off.
     */
    @CallSecurity(FromTheTickerVerb)
    public steerTicker(action: 'put' | 'clear', line?: TickerLine): TickerAnswer {
      const onAir = this.streamPhase !== 'offline';
      if (action === 'clear') {
        const cleared = this.streamTicker.length;
        this.streamTicker = [];
        if (cleared > 0) this.persist();
        return { onAir, cleared };
      }
      const text = line?.text.trim() ?? '';
      if (text.length === 0) throw new Error('BroadcastMixin.steerTicker: a put needs its line');
      const self = this.getHost();
      // A preset's words are a pack-authored row, not the streamer's
      // expression: only a typed line is asked of the filter (D40). The
      // door URL in `brb` would otherwise trip a new account's link rule.
      if (!line?.preset && self && MixinApi.isCitizen(self)) {
        const refused = self.expressionRefusal({
          kind: 'speech', node: new ModerationNode('realm'), text, freeSlots: [], private: false,
        });
        if (refused) throw refused;
      }
      this.streamTicker = [...this.streamTicker, line?.preset ? { text, preset: line.preset } : { text }];
      this.persist();
      return { onAir, cleared: 0 };
    }

    public getTickerLines(): TickerLine[] {
      return this.streamTicker.map((l) => ({ ...l }));
    }

    /**
     * ⭐ One pass of the crawl (broadcast D6): the streamer's own and
     * preset lines lead (on air only — off air they wait), then the
     * gathered lines aged by the window, the door closing.
     */
    public passCrawl(gather: CrawlGather, nowMs: number): StreamCrawlLine[] {
      const own: StreamCrawlLine[] =
        this.streamPhase === 'offline'
          ? []
          : this.streamTicker.map((l) => ({ source: l.preset ? 'preset' : 'own', text: l.text }));
      return this.crawl().pass(nowMs, { ...gather, own });
    }

    @CallSecurity(FromStreamLogic)
    public offerCrawlLine(line: CrawlCandidate, nowMs: number): void {
      this.crawl().offer(line, nowMs);
    }

    @CallSecurity(FromStreamLogic)
    public offerCrawlFollow(follow: CrawlFollow, nowMs: number): void {
      this.crawl().offerFollow(follow, nowMs);
    }

    public crawlWaiting(nowMs: number): { events: StreamCrawlLine[]; follows: string[] } {
      const crawl = this.crawl();
      return { events: crawl.waiting(nowMs), follows: crawl.waitingFollows(nowMs) };
    }

    @CallSecurity(FromTheAlertRaisers)
    public raiseAlert(draft: AlertDraft, burstKey: string | null = null): void {
      const count = burstKey !== null ? Math.max(1, draft.count ?? 1) : 1;
      this.releaseAlerts(this.alerts().admit({ payload: draft, burstKey, count }, Date.now()));
      this.armAlertTimer();
    }

    @CallSecurity(FromTheAlertVerb)
    public holdAlerts(on: boolean): number {
      const released = this.alerts().setHeld(on, Date.now());
      this.streamAlertsHeld = on;
      this.persist();
      if (on) return this.alerts().waiting();
      this.releaseAlerts(released);
      this.armAlertTimer();
      return released.length;
    }

    public areAlertsHeld(): boolean {
      return this.streamAlertsHeld;
    }

    /**
     * ⭐ The line's notice (D60): remember the VERB of a command run on air
     * (D6) — the verb only; the line never hands the arguments. Re-emits
     * only when it changed.
     */
    public onPersonActed(verb: string): void {
      super.onPersonActed(verb);
      if (!this.isOnAir() && this.streamPhase !== 'standby') return;
      const v = verb.trim().toLowerCase();
      if (v.length === 0 || v === this.streamLastVerb) return;
      this.streamLastVerb = v;
      this.changed({ persist: false });
    }

    /**
     * ⭐ The line's notice (D60): a show-relevant client fact (the
     * foreground, the cockpit mode or layout) re-emits the show while a
     * stream is up.
     */
    public onClientFact(key: string): void {
      super.onClientFact(key);
      if (SHOW_KEYS.has(key) && this.streamPhase !== 'offline') {
        this.changed({ persist: false });
      }
    }

    public getStreamerId(): string | null {
      return this.getHost()?.getPlayerId() ?? null;
    }

    @CallSecurity(FromTheAppItself)
    public async forgetTokens(): Promise<void> {
      const playerId = this.getStreamerId();
      const hashes = Object.values(this.streamTokenHashes).filter((h): h is string => typeof h === 'string');
      this.streamTokenHashes = {};
      if (!playerId || hashes.length === 0) return;
      const { StreamApi } = await import('../../api/stream');
      for (const hash of hashes) await StreamApi.revokeToken(playerId, hash);
    }

    /**
     * ⭐ What this host's overlay shows BESIDE the show moved — a poll this
     * host asked, the court this host holds (court D11, G5), or a goal's
     * count (broadcast D8) — so the show
     * is re-emitted, unchanged, flagged for the feed to re-read those facts
     * for this host alone. The local notice in place of a global poke (P17):
     * the poll and the court tell the Rodney whose overlay shows them.
     * Called only by `CourtLogic`, `VoteLogic` and `StreamLogic` (a goal moved).
     */
    @CallSecurity(FromOverlayFacts)
    public republishShow(): void {
      const playerId = this.getStreamerId();
      if (playerId) {
        EventApi.emit(Events.StreamShowChanged, { playerId, show: this.show(), factsMoved: true });
      }
    }

    public getStreamTokenHash(scope: BroadcastTokenScope): string | null {
      return this.streamTokenHashes[scope] ?? null;
    }

    public setStreamTokenHash(scope: BroadcastTokenScope, hash: string | null): void {
      const next = { ...this.streamTokenHashes };
      if (hash) next[scope] = hash;
      else delete next[scope];
      this.streamTokenHashes = next;
      this.persist();
    }

    /**
     * Streamer-only facts for the controls card (the reason rows, the
     * viewer numbers) — merged into `stream.state`, NEVER into the feed's
     * {@link show}.
     */
    public loadControls(extras: Record<string, unknown>): void {
      this.streamExtras = { ...this.streamExtras, ...extras };
      this.pushStreamState();
    }

    /** ⭐ The allowlisted projection the overlay receives. */
    public show(): StreamShowCore {
      return {
        phase: this.streamPhase,
        reason: this.streamReason ? { ...this.streamReason } : null,
        startsAt: this.streamStartsAt,
        awayUntil: this.streamAwayUntil,
        endsAt: this.streamEndsAt,
        topic: this.streamTopic,
        agenda: this.streamAgenda.map((title, i) => ({
          title,
          done: i < this.streamAgendaIndex,
        })),
        current: this.streamAgendaIndex < this.streamAgenda.length ? this.streamAgendaIndex : -1,
        client: this.streamPhase === 'offline' ? null : this.clientFacts(),
        rotation: { pinned: this.streamRotation.pinned, skip: [...this.streamRotation.skip] },
      };
    }

    /**
     * ⭐ The line's restore notice (D3, D60): once the person's whole record
     * is back, an `ending` whose deadline passed while the world was down
     * goes offline now (and saves); one still running is re-booked. Nothing
     * else re-arms — an Away countdown never moves the phase on its own.
     */
    public onRestored(): void {
      super.onRestored();
      // The record's fields came back past every setter: report them.
      TrackedApi.touch(this);
      this.cancelOutro();
      if (this.streamPhase !== 'ending') return;
      if (this.streamEndsAt === null || this.streamEndsAt <= Date.now()) {
        this.goOffline();
        return;
      }
      this.armOutro();
    }

    /**
     * ⭐ Timers die with the instance (broadcast D47): an uninstall — or
     * the person's body leaving the world, which takes its apps with it —
     * books nothing more. The state itself is the record's, already saved.
     */
    public onDestruct(): void {
      this.cancelOutro();
      this.cancelAlertTimer();
      super.onDestruct();
    }

    /** The streamer's own client facts, read off their client state. */
    private clientFacts(): StreamClientFacts {
      const self = this.getHost();
      const known = self !== null && MixinApi.isClientState(self);
      const fg = known ? self.getClientState<unknown>('stream.foreground') : null;
      const foreground = (STREAM_FOREGROUNDS as readonly unknown[]).includes(fg)
        ? (fg as StreamForeground)
        : null;
      const layout = known ? self.getClientState<unknown>('cockpit.layout') : null;
      return {
        foreground,
        mode: self && MixinApi.isSaxonbergClient(self) ? self.getCockpitMode() : null,
        layout: typeof layout === 'string' ? layout : null,
        lastVerb: this.streamLastVerb,
      };
    }

    /** This broadcast's crawl, built on first use with the `stream.tickerWindowMs` window. */
    private crawl(): Crawl {
      if (this.streamCrawl) return this.streamCrawl;
      let windowMs = TICKER_WINDOW_FALLBACK_MS;
      try {
        const n = Number(AppApi.setting(AppSettingKeys.streamTickerWindowMs));
        if (Number.isFinite(n) && n > 0) windowMs = n;
      } catch {
        // @quiet an unreadable setting falls back to the shipped window
      }
      this.streamCrawl = new Crawl(windowMs);
      return this.streamCrawl;
    }

    /** This stream's alert queue, built on first use with the burst window and the persisted hold. */
    private alerts(): AlertQueue<AlertDraft> {
      if (this.streamAlerts) return this.streamAlerts;
      let burstMs = ALERT_BURST_FALLBACK_MS;
      try {
        const v = AppApi.setting(AppSettingKeys.streamAlertBurstMs);
        const n = v === null || v === undefined || v === '' ? NaN : Number(v);
        if (Number.isFinite(n) && n >= 0) burstMs = n;
      } catch {
        // @quiet an unreadable setting falls back to the shipped burst
      }
      this.streamAlerts = new AlertQueue<AlertDraft>(burstMs);
      if (this.streamAlertsHeld) this.streamAlerts.setHeld(true, Date.now());
      return this.streamAlerts;
    }

    /**
     * ⭐ Alerts leaving the queue are worded by the stream's logic (D14),
     * one after another, so the overlay receives them in the order they
     * left. A failure is logged and the next still plays.
     */
    private releaseAlerts(released: Array<ReleasedAlert<AlertDraft>>): void {
      const playerId = this.getStreamerId();
      if (!playerId || released.length === 0) return;
      for (const r of released) {
        this.streamAlertChain = this.streamAlertChain
          .then(async () => {
            const { StreamApi } = await import('../../api/stream');
            await StreamApi.playAlert(playerId, r.payload, r.count);
          })
          .catch((err: unknown) => {
            console.warn(`BroadcastMixin: the ${r.payload.kind} alert did not play — ${String(err)}`);
          });
      }
    }

    /** Book the next open burst's close (ScheduleApi, never a bare timer). */
    private armAlertTimer(): void {
      this.cancelAlertTimer();
      const next = this.streamAlerts?.nextDueAt() ?? null;
      if (next === null) return;
      this.streamAlertTimer = ScheduleApi.schedule(Math.max(0, next - Date.now()), () => {
        this.streamAlertTimer = null;
        if (!this.streamAlerts) return;
        this.releaseAlerts(this.streamAlerts.due(Date.now()));
        this.armAlertTimer();
      });
    }

    private cancelAlertTimer(): void {
      if (this.streamAlertTimer) ScheduleApi.cancel(this.streamAlertTimer);
      this.streamAlertTimer = null;
    }

    private outroMs(): number {
      try {
        const n = Number(AppApi.setting(AppSettingKeys.streamOutroMs));
        return Number.isFinite(n) && n > 0 ? n : OUTRO_FALLBACK_MS;
      } catch {
        return OUTRO_FALLBACK_MS;
      }
    }

    private armOutro(): void {
      this.cancelOutro();
      if (this.streamEndsAt === null) return;
      const delay = Math.max(0, this.streamEndsAt - Date.now());
      this.streamOutroHandle = ScheduleApi.schedule(delay, () => {
        this.streamOutroHandle = null;
        if (this.streamPhase === 'ending') this.goOffline();
      });
    }

    private cancelOutro(): void {
      if (this.streamOutroHandle) ScheduleApi.cancel(this.streamOutroHandle);
      this.streamOutroHandle = null;
    }

    /** Emit the show to the feed, push it to the streamer, save it. */
    private changed(opts: { persist?: boolean } = {}): void {
      const playerId = this.getStreamerId();
      if (playerId) {
        EventApi.emit(Events.StreamShowChanged, { playerId, show: this.show() });
      }
      this.pushStreamState();
      if (opts.persist !== false) this.persist();
    }

    /** The controls card's state: the show plus the streamer-only extras. */
    private pushStreamState(): void {
      const value = { ...this.show(), ...this.streamExtras };
      const host = this.getHost();
      if (!host || !MixinApi.isClientState(host)) return;
      host.setClientState('stream.state', value);
      host.pushClientStateUpdate('stream.state', value);
    }

    /**
     * ⭐ Save now: the overlay must find this state after a restart, and
     * the periodic autosave is minutes away. The app is saved by saving its
     * HOST, whose record nests what it keeps (D46). Guests persist nothing.
     */
    private persist(): void {
      const self = this.getHost();
      if (!self || !MixinApi.isPersistable(self) || !self.shouldPersist()) return;
      const key = self.getIdentityPath();
      if (!key) return;
      void PersistableApi.capture(self, key).catch((err: unknown) => {
        console.warn(`BroadcastMixin: saving the stream state failed — ${String(err)}`);
      });
    }
  }
  return BroadcastMixin;
}
