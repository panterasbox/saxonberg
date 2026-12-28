/**
 * PlayerMixin — **a session's life on the body a player is playing.**
 *
 * `HasInteractiveMixin` is the socket: which connections drive a host, and
 * what any holder of one (a `Login`, a possessed body, a spectator) answers.
 * This is what only a PLAYED body has on top of it — the session that the
 * socket comes and goes beneath:
 *
 *   - **arrival** — `enter`, the session-start ceremony, in its order;
 *   - **presence** — the logged-in / reconnected / disconnected / logged-out
 *     announcements;
 *   - **the drop and its grace** — a dropped connection held for
 *     `connection.dropGraceMs`, then signed out;
 *   - **the sign-out** — its holds, the retirement and its recheck, and a
 *     login's claim on a body still on its way out;
 *   - **last seen** — the wall-clock and game-clock stamps of the leaving,
 *     and the trigger that bills a return as a night.
 *
 * Composed on the `Avatar` family's base, just inside `WardrobeMixin`
 * (sweep-2 D8, placed by the canonical order in D55), so all
 * three bodies a player wears — the body of record, the shade, the circle
 * body — carry it identically. ⚠ Never on `Login`: a login screen has a
 * human on the other side and no session in the world.
 *
 * ⭐ Two things a session leans on are NOT here, by the owner's rulings
 * (sweep-2 H1, H2): the periodic save is the body of record's alone
 * (`PrimaryAvatar` — a shade and a circle body save nothing), and the
 * parked state is the family's (`Avatar`: a shade can cross into a circle,
 * so it can be parked too).
 * The session only ASKS whether its body is parked ({@link isParked}).
 *
 * ⚠ The host is typed: every member below reads a capability the avatar
 * stack composes (the creature's breath and work, the person's job, our
 * client), so none of them asks whether its host has one.
 */

import { AppApi } from '../../api/app';
import { SecurityApi } from '../../api/security';
import { AppSettingKeys } from '../config/AppSettings';
import { PlayerApi } from '../../api/player';
import { EventApi } from '../../api/event';
import { StuffApi } from '../../api/stuff';
import { MixinApi } from '../../api/mixin';
import { BiomeApi } from '../../api/biome';
import { CombatApi } from '../../api/combat';
import { MessageApi } from '../../api/message';
import { ModerationApi } from '../../api/moderation';
import { EmploymentApi } from '../../api/employment';
import { CourtApi } from '../../api/court';
import { FloorApi } from '../../api/floor';
import { ContractApi } from '../../api/contract';
import { Mml } from '../../api/mml';
import { WorldClockApi } from '../../api/worldclock';
import { ScheduleApi, type ScheduleHandle } from '../../api/schedule';
import { ExecutionContextApi } from '../../api/execution-context';
import { ShellApi } from '../../api/shell';
import { PressApi } from '../../api/press';
import { ReactionApi } from '../../api/reaction';
import { RecordApi } from '../../api/record';
import { PersistableApi } from '../../api/persistable';
import { DiagnosticApi } from '../../api/diagnostics';
import { TemplateApi } from '../../api/template';
import { ContentError } from '../errors';
import { Events } from '../events';
import type { Stuff } from '../stuff/Stuff';
import type { FieldMeta } from '../mixin';
import type { ShelledCharacter } from '../shell/ShelledCharacter';
import type { Containable } from '../spatial/Containable';
import type { Container } from '../spatial/Container';
import type { CommandGiver } from '../command/CommandGiver';
import type { Named } from '../description/Named';
import type { SaxonbergClient } from './SaxonbergClient';
import type { Contacts } from '../social/Contacts';
import type { Citizen } from '../governance/Citizen';
import type { Comms } from '../comms/Comms';
import type { AetherHost } from '../augmentation/AetherHost';
import type { SubjectSubscriber } from '../forum/SubjectSubscriber';
import type { Persistable } from '../persistence/Persistable';
import type Avatar from '../character/Avatar';
import type Interactive from '../../platform/idea/Interactive';
import type {
  BuildState,
  ConnectionEstablishedPayload,
  InboxState,
  ProgramCarrier,
  ReleaseRow,
  WatchTarget,
} from '@saxonberg/types';
import { SESSION_SUBSCRIPTIONS, SUBSCRIPTION_SOURCES } from '@saxonberg/types';

/**
 * What an entry was asked to watch (stream arrival D4): a program's short
 * name and the carrier — never a channel. The server resolves the rest.
 */
export interface ArrivalWatching {
  program: string;
  carrier: ProgramCarrier;
}

/** The place a session enters into: whatever holds the body. */
type StartingLocation = NonNullable<ReturnType<Containable['getContainer']>>;

/**
 * The host a session lives on: a shelled character (a person with a body
 * and a shell) that is also a client's socket holder, a named citizen with
 * comms, contacts, channels and a record. One ABSTRACT construct signature
 * (the `FocusedMixin` precedent): the avatar chain runs through the abstract
 * `Character`, so the class this returns is abstract too.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type PlayerBase = abstract new (...args: any[]) => ShelledCharacter &
  SaxonbergClient &
  Pick<Named, 'getName' | 'getFullName' | 'getHonorific' | 'getSurname' | 'getNameSuffix' | 'getAlternateNames'> &
  Contacts &
  Citizen &
  Comms &
  Pick<AetherHost, 'notifyAppsReached'> &
  SubjectSubscriber &
  Persistable;

/**
 * Has the one arriving gone — the body out of the world, or nobody on its line?
 * A drop has already answered for itself by then (`onLinkdead`: the held
 * window, or the sign-out), and it came AFTER the entry began; an entry that
 * went on would announce an arrival after its own drop, cancel the window, and
 * leave the body standing with nobody to come back to it.
 *
 * ⚠ A module function, not a method: a call on a body already destroyed is
 * inert and answers nothing — which would read as *still here*.
 */
function hasLeft(body: Stuff & Pick<SaxonbergClient, 'isConnected'>): boolean {
  return body.isDestroyed() || !body.isConnected();
}

// mixin-order: outside HasInteractiveMixin -- isLinkdead, hasLiveSession: this layer wraps the inner one's (the night and the open session)
export function PlayerMixin<TBase extends PlayerBase>(Base: TBase) {
  abstract class PlayerMixin extends Base {
    static _mixinName = 'PlayerMixin';

    static fieldMeta: FieldMeta = {
      lastSeen: { persistent: true },
      // ⭐ The game second a live session last had this body (sleep D11).
      // `clock: false`: it is the ANCHOR the night is billed from — the
      // night's own shifts move the body's clocks against it, never it.
      leftAtS: { persistent: true, clock: false },
    };

    /* ── what the played body supplies ── */

    /** Is this body a throwaway guest persona? (The family's own fact.) */
    public abstract getIsGuest(): boolean;

    /** Capture the body to its record (the family's save). */
    public abstract save(): Promise<void>;

    /** Mint the once-ever first-arrival deed and the account's membership. */
    protected abstract recordFirstArrival(startingLocation: StartingLocation): Promise<void>;

    /**
     * Is this body standing in for a player who is wearing another one —
     * parked while its player is inside a circle (sandbox Decision P)? The
     * presence announcements and the sign-out hold ask it.
     */
    public abstract isParked(): boolean;

    /* ── last seen, and the night ── */

    /** Runtime: how the night went, told when the session starts (R17). */
    private _nightLine: string | null = null;

    /** ⚠ A just-materialized body has no socket yet (W0 probe 10): inside the
     * night it is not linkdead, or the freeze would hold its own night. */
    public override isLinkdead(): boolean {
      return this._inNight ? false : super.isLinkdead();
    }

    /**
     * @hook A played body whose player is gone is held absent: its sleep
     * clock stands still until the session returns or the night is billed.
     */
    protected override isHeldAbsent(): boolean {
      return super.isHeldAbsent() || this.isLinkdead();
    }

    /**
     * ⭐⭐ **Logout is a night** (sleep D11, S8–S9) — the player's trigger. The
     * gap since a live session last had this body (`leftAtS`) is slept through
     * by the general night every character has
     * ({@link Character.sleepThroughAbsence}): its clocks were wound to the
     * leaving, so the night counts from it. Under the blip (a restart, a quick
     * relog) the body resumes as saved. How the night went is told when the
     * session starts.
     */
    protected wakeFromAbsence(): void {
      let now: number;
      try {
        now = WorldClockApi.getNow().rawValue();
      } catch {
        // @quiet no world clock (a bare test): nothing to bill.
        return;
      }
      // ⚠ A record saved before this build has no `leftAtS` (found by the
      // finalize audit): its own last metabolism stamp is when it left. With
      // the far-past guards gone, treating it as "no gap" would bill the whole
      // absence awake, with no floor.
      const left = this._leftAtS > 0 ? this._leftAtS : this.metabolicClockStamp;
      const gap = left > 0 ? now - left : 0;
      const night = this.sleepThroughAbsence(gap);
      if (night === null && gap <= this.sleepBlipSec()) return;
      this._leftAtS = now;
      if (night !== null) this._nightLine = night.line;
    }

    /**
     * Epoch ms of this character's last logout, or 0 for never-played.
     *
     * ⭐ The cheap field the character-select screen was starved for, and
     * the prerequisite for the "since you left" digest — which is derived
     * across the ledgers *since this instant*, so without it there is no
     * window to derive over.
     *
     * Stamped on logout rather than continuously: "when did I last put
     * this character down" is the question the roster asks, and a
     * heartbeat-updated field would answer a different one while costing
     * a write per tick.
     *
     * Public because the `TemplateApplier` reflects into persistent fields by
     * name; other Stuff use `getLastSeen` / `markSeen`.
     */
    public lastSeen: number = 0;

    /**
     * ⭐ **The game second a live session last had this body** (sleep D11) —
     * the one stored fact the night is billed from. An ACCESSOR: read while
     * connected it answers *now*, so every capture path (the autosave, the
     * linkdead save, the shutdown sweep — which does not go through
     * `save`) records it with no hook; read while linkdead it answers
     * the moment of the drop, which {@link onLinkdead} stamps once and nothing
     * moves after. `0` on a record older than this build: no gap.
     *
     * Game time, not wall clock: the game clock stands still while the server
     * is down, so a restart is no night (`lastSeen` is the wall-clock one).
     */
    public get leftAtS(): number {
      if (this.isConnected()) {
        try {
          return WorldClockApi.getNow().rawValue();
        } catch {
          // @quiet no world clock (a bare test): the stored stamp stands.
        }
      }
      return this._leftAtS;
    }
    public set leftAtS(value: number) {
      this._leftAtS = value;
    }
    private _leftAtS = 0;

    /** The game second this body was last had by a live session (sleep D11). */
    public getLeftAtS(): number {
      return this.leftAtS;
    }

    /** Epoch ms of the last logout, or `undefined` if never played. */
    public getLastSeen(): number | undefined {
      return this.lastSeen > 0 ? this.lastSeen : undefined;
    }

    /**
     * Stamp the logout instant. Called by the connection teardown, which
     * is the one moment that means "this character was put down".
     */
    public markSeen(at: number): void {
      this.lastSeen = at;
    }

    /* ── arrival ── */

    /**
     * Begin this body's playable session. Called by `Login.enter`
     * after the Interactive has been transferred from Login to this
     * body. Pure session-start ceremony:
     *
     *   1. Arm the session (the body of record adds its periodic save).
     *   2. Send the welcome scene with the connection-established
     *      payload the client needs for bootstrap.
     *   3. Force a `sense` so the player perceives their starting
     *      location across every channel they possess — delegated
     *      to `FocusedMixin.autoLookOnArrival` (the same hook that
     *      fires after a traversal), so we share the focus-reset and
     *      forceCommand plumbing instead of reimplementing `sense`.
     *   4. Emit `Events.PlayerLoggedIn` for engine-level observers.
     *
     * Starting location and default loadout are NOT this method's
     * concern. The body's container is set by whoever minted it
     * (enroll's spawn) or by the login's materialize re-hydrating saved
     * state; default loadout (currently the AetherImplant) is
     * installed in `onCreate`. Both run before `enter` fires.
     *
     * **One call per session-start, not per connection.** When a second
     * Interactive multiplexes onto an already-playing body,
     * `ConnectionApi.transfer` adds it to the body's `interactives`
     * set directly — `enter` is NOT re-invoked. The two unguarded
     * idempotency-sensitive steps here (welcome scene, PlayerLoggedIn
     * emit) would double-fire if a caller did re-invoke; treat the
     * method as session-start-only.
     *
     * ⭐ Session-start ceremony, as the sequence it is: the body of this
     * method is the ORDER — the part that is load-bearing — and each step
     * says in its own name what it is for.
     *
     * ⚠ The order is not arbitrary. The arrangement opens AFTER the
     * auto-sense, so the room card lands beside a transcript that
     * already says where you are; the welcome goes out before either,
     * because the client cannot render anything until it has the
     * bootstrap payload.
     */
    public async enter(
      interactive: Interactive,
      opts: { firstArrival?: boolean; watching?: ArrivalWatching | null } = {},
    ): Promise<void> {
      // ⚠ A body can leave the world while it is still arriving (#64: a guest
      // whose line drops is reaped at once), and the line can drop beneath a
      // body that stays. Every await below is a gap either can happen in, so
      // after each the entry asks ({@link hasLeft}), and ends there:
      // nothing is composed for, or sent to, somebody who is not there — and
      // no session is marked started after the drop that ended it.
      const startingLocation = this.assertStartingLocation();
      this.armSession();
      // ⭐ ARRIVE watching (stream arrival D4) — decided BEFORE the welcome, so
      // the first snapshot already says watch and no other mode is painted.
      // `watching` absent = a reconnect: leave this visit's mode alone.
      const arrival = 'watching' in opts ? await this.resolveArrival(opts.watching ?? null) : null;
      if (hasLeft(this)) return;
      // ⭐⭐ **No belief read here, and its absence is proved rather than
      // assumed.** This used to call `hydrateBeliefs()`, from before the
      // belief store had a declared source. Since 2026-10-01
      // `BeliefStoreMixin` declares a `hydrationSource` that the CLONE
      // PIPELINE drives at mint, so a body arrives already remembering —
      // and the map is cleared ONLY on destruct, so a body `enter` gets
      // without a fresh mint (multiplexing, a reconnect) still holds it.
      // Pinned as three separate facts in
      // `lib/belief/__tests__/entryPoints.test.ts`, because ⚠ the failure
      // mode if that is wrong is silent: `adjustRegard` is a
      // read-modify-write with a write-through, so an unfilled map
      // overwrites a stored regard with a value derived from zero.
      await this.recordFirstArrival(startingLocation);
      if (hasLeft(this)) return;
      // ⭐ Load on use (moderation-go-live D3): the account's acts come into
      // the live cache as one of its bodies enters, so the first line this
      // body speaks is asked against them.
      await ModerationApi.warm(this.moderationSubject().key);
      if (hasLeft(this)) return;
      // ⭐ A body restored into a place a ban now holds (W4 census: the login
      // restore is one of the ways in that is not a walk) goes out by the
      // eject walk before the player sees where they are.
      await ModerationApi.enforcePlaceBan(this.stuffId);
      if (hasLeft(this)) return;
      // ⭐ Your groups, resident (naming overhaul D-B11): read once here so
      // `~<group>` answers synchronously; a group that cannot be read is
      // logged and the session goes on without it.
      await this.refreshGroups().catch((err: unknown) =>
        console.warn(`Avatar.enter: could not read the groups of ${this.getIdentityPath() ?? '?'}`, err),
      );
      if (hasLeft(this)) return;
      // ⭐ The line menu's Moderate item (moderation-go-live W9): in the
      // welcome snapshot, so the first long press already knows.
      await this.refreshModerates().catch((err: unknown) =>
        console.warn(`Avatar.enter: could not read the moderation grants of ${this.getIdentityPath() ?? '?'}`, err),
      );
      if (hasLeft(this)) return;
      const payload = await this.buildWelcomePayload(interactive);
      if (hasLeft(this)) return;
      this.sendWelcome(payload, opts.firstArrival === true);
      // Force a sense so the player perceives where they are across every
      // channel they possess — FocusedMixin's auto-sense-on-arrival path,
      // reused rather than re-rendering the description here.
      await this.autoLookOnArrival(interactive);
      if (hasLeft(this)) return;
      await this.sayArrivalFault();
      if (hasLeft(this)) return;
      this.openArrangementGuarded(interactive);
      if (arrival) await this.sayArrival(arrival);
      if (hasLeft(this)) return;
      this.markSessionStarted(interactive);
      if (opts.firstArrival === true) this.announceFirstArrival(interactive);
      // ⭐ Logged in during a reboot's countdown: told at once when the world
      // reboots (the shutdown procedure, point 3) — on THIS
      // connection, whose arrival it is; the others already heard the marks.
      const reboot = AppApi.scheduledReboot();
      if (reboot !== null && reboot.counting && reboot.zero === null) {
        const { CommandApi } = await import('../../api/command');
        const told = await CommandApi.wordReason('reboot-in', { left: reboot.left, why: reboot.reason });
        if (told !== null && !interactive.isDestroyed()) {
          interactive.sendMessage({
            id: SecurityApi.uuid(),
            topic: told.topic,
            body: told.line.toString(),
            meta: { timestamp: Date.now() },
          });
        }
      }
      // ⭐ The notice at the door (moderation-slate § 12): every act in force
      // on the account says what, which rule, which seat, until when, and how
      // to contest it in the court — at once, and again at the next login.
      if (hasLeft(this)) return;
      const owed = await this.owedNotices();
      if (hasLeft(this)) return;
      for (const notice of owed) {
        MessageApi.scene(this).topic('shell.error').toSelf(notice).send();
      }
      // ⭐ Hiring's notices, beside moderation's (hiring D5): a decided job of
      // yours not yet told, and how many applications wait on jobs you
      // appoint for — once each, then marked on the record.
      // A guest has no record; records that cannot be read are logged and
      // the notices wait for the next sign-in (they are marked only once told).
      const hiring = this.getIsGuest()
        ? []
        : await EmploymentApi.owedHiringNotices(this.getIdentityPath() ?? '').catch((err: unknown) => {
            console.warn(`Avatar.enter: could not read the hiring notices of ${this.getIdentityPath() ?? '?'}`, err);
            return [];
          });
      if (hasLeft(this)) return;
      for (const notice of hiring) {
        MessageApi.scene(this).topic('session.notice').toSelf(notice).send();
      }
      // ⭐ The court's notices (court D7), hiring's told-once shape: a case
      // filed against this account and its outcome; the plea, contest,
      // verdict or lapse of a case this character filed; each contested case
      // awaiting the court, for the jury pool. Read here, marked told.
      const court = await CourtApi.owedNotices(this.moderationSubject().key, this.getPlayerId()).catch((err: unknown) => {
        console.warn(`Avatar.enter: could not read the court's notices for ${this.getIdentityPath() ?? '?'}`, err);
        return [];
      });
      if (hasLeft(this)) return;
      for (const notice of court) {
        MessageApi.scene(this).topic('session.notice').toSelf(notice).send();
      }
      // ⭐ A bill author's notices (floor D33, G12), the court's told-once
      // shape: seconded, carried, law, vetoed or lapsed while they were away.
      const identity = this.getIdentityPath();
      const floor =
        this.getIsGuest() || identity === null
          ? []
          : await FloorApi.owedNotices(identity).catch((err: unknown) => {
              console.warn(`Avatar.enter: could not read the floor's notices for ${identity}`, err);
              return [];
            });
      if (hasLeft(this)) return;
      for (const notice of floor) {
        MessageApi.scene(this).topic('session.notice').toSelf(notice).send();
      }
      // ⭐ A claim that lapsed while you were away (standing D23, R-G2), the
      // court's told-once shape: the escrow went back, no harm done.
      const lapses =
        this.getIsGuest() || identity === null
          ? []
          : await ContractApi.owedNotices(identity).catch((err: unknown) => {
              console.warn(`Avatar.enter: could not read the lapsed claims of ${identity}`, err);
              return [];
            });
      if (hasLeft(this)) return;
      for (const notice of lapses) {
        MessageApi.scene(this).topic('session.notice').toSelf(notice).send();
      }
      // Whatever waited while you were gone (aether-devices D8).
      await this.flushHeld();
      if (hasLeft(this)) return;
      // …and what an app owes them: an alarm that rang while they were away.
      this.notifyAppsReached();
    }

    /**
     * Resolve what an entry was asked to watch (stream arrival D4): the
     * SERVER reads the program, requires a proven feed on that carrier and
     * that it is on the air, and builds the target from the feed — nothing raw
     * crosses from the client. On air → this visit is watch mode with the
     * program's video; otherwise the usual mode and a line saying why.
     *
     * @nothing no watch was asked: there is no arrival to resolve, and the
     * entry proceeds as usual.
     */
    private async resolveArrival(
      watching: ArrivalWatching | null,
    ): Promise<{ target: WatchTarget | null; line: string } | null> {
      if (watching === null) {
        this.arriveWatching(null);
        return null;
      }
      const { StreamApi } = await import('../../api/stream');
      const carrierLabel =
        watching.carrier === 'youtube' ? 'YouTube' : watching.carrier === 'kick' ? 'Kick' : 'Twitch';
      const listing = await StreamApi.programListing(watching.program, watching.carrier);
      const channel = listing?.feeds[watching.carrier];
      if (!listing || !channel) {
        this.arriveWatching(null);
        return { target: null, line: `That program is not carried on ${carrierLabel} — you arrive as usual.` };
      }
      if (!listing.live) {
        this.arriveWatching(null);
        return { target: null, line: `${listing.title} is off the air right now — you arrive as usual.` };
      }
      const target: WatchTarget =
        watching.carrier === 'youtube'
          ? { platform: 'youtube', channelId: channel }
          : { platform: watching.carrier, channel };
      this.arriveWatching(target);
      return { target, line: `Watching ${listing.title} on ${carrierLabel} — for this visit.` };
    }

    /** After the arrangement: the arrival's line, and the chat follow `watch` makes (best effort). */
    private async sayArrival(arrival: { target: WatchTarget | null; line: string }): Promise<void> {
      MessageApi.scene(this).topic('shell.result').toSelf(Mml.fromMarkup(`\n${Mml.escape(arrival.line)}\n`)).send();
      const t = arrival.target;
      if (!t) return;
      try {
        const { StreamApi } = await import('../../api/stream');
        const identifier = t.platform === 'youtube' ? ('channelId' in t ? t.channelId : t.videoId) : t.channel;
        const resolved = await StreamApi.resolveTarget({ form: 'handle', platform: t.platform, identifier } as never);
        if (resolved.ok) await StreamApi.tune(this as unknown as Avatar, resolved.target);
      } catch (err) {
        // @quiet the video plays regardless; following its chat is best effort,
        // as it is for `watch` (a relay not configured is ordinary in dev).
        console.warn('Avatar.enter: could not follow the arrival stream\'s chat:', err);
      }
    }

    /**
     * ⭐ A character arrived for the first time (broadcast-ready D7,
     * broadcast D7): the stream decides whether it is the ACCOUNT's
     * first-ever arrival — filed by provider identity, so a second
     * character, a return after a wipe or a restore, and a guest are nobody's
     * news — and only then welcomes them on every on-air host's crawl. The
     * character's name only (*"it's not their real name"*).
     */
    private announceFirstArrival(interactive: Interactive): void {
      const note = {
        playerId: this.getPlayerId() ?? '',
        userId: this.getIsGuest() ? null : (interactive.getUserId() ?? null),
        name: this.getName(),
        door: interactive.getArrivedFrom(),
      };
      void import('../../api/stream')
        .then(({ StreamApi }) => StreamApi.noteArrival(note))
        .catch((err: unknown) => console.warn('Avatar.enter: the first arrival was not filed:', err));
    }

    /** Runtime: the place this body was to stand in, when its row would not stand. */
    private arrivalFault: ContentError | null = null;

    /**
     * ⭐ The place this body was to come back to is wrong — its row stands
     * but the place does not (#373). A sign-in is never refused over it: the
     * body lands at the realm's default start (the caller's), whoever keeps
     * the row is told by a diagnostic, and the player is told once they have
     * seen where they are, in the words any content fault has.
     */
    public async noteArrivalFault(row: string, cause: unknown): Promise<void> {
      const what = (await TemplateApi.presentationOf(row))?.definite();
      const why = cause instanceof Error ? cause.message : String(cause);
      this.arrivalFault = new ContentError(row, null, `${this.getIdentityPath() ?? 'a body'} could not arrive here: ${why}`, {
        ...(what !== undefined ? { what } : {}),
        cause,
      });
      await DiagnosticApi.record({
        path: row,
        message: this.arrivalFault.message,
        stack: cause instanceof Error ? (cause.stack ?? null) : null,
        channel: 'content-error',
      }).catch((err: unknown) => console.warn(`Avatar: could not record the fault in '${row}':`, err));
    }

    /** Tell the arrival's fault, once (see {@link noteArrivalFault}). */
    private async sayArrivalFault(): Promise<void> {
      const fault = this.arrivalFault;
      if (fault === null) return;
      this.arrivalFault = null;
      const { CommandApi } = await import('../../api/command');
      const told = await CommandApi.wordReason('content-error', { what: fault.what });
      if (told !== null) MessageApi.scene(this).topic(told.topic).toSelf(told.line).send();
    }

    /**
     * The spawn a session needs, or an error that says how to fix the
     * content. A body with no container cannot be entered into anything.
     */
    private assertStartingLocation(): StartingLocation {
      const startingLocation = this.getContainer();
      if (!startingLocation) {
        throw new Error(
          `Avatar.enter: ${this.getFullName()} has no container. ` +
            `The avatar seed must declare a spawn via 'data.startLocation' ` +
            `(a room or a Warren); the seed at ` +
            `the '/platform/agent/PrimaryAvatar' row sets the default the ` +
            `embody/guest ` +
            `overlay clones from (no per-player template row exists).`,
        );
      }
      console.info(
        `Avatar.enter: ${this.getFullName()} in ${startingLocation.getPresentation()}`,
      );

      return startingLocation;
    }

    /**
     * Arm the session's own machinery: the casting affordance, which is
     * species-fixed in-session so once at enter suffices. The first step of
     * {@link enter}; the body of record extends it with its periodic save.
     */
    protected armSession(): void {
      // Reconcile the casting affordance (the dynamic `cast`/`spells`
      // self-push — a gated mixin can't afford selectively through static
      // contributions; the refreshConferrals mirror). Species-fixed
      // in-session, so once at enter suffices.
      this.refreshCastingAffordance();
    }

    /**
     * Everything the client needs to draw a session it has just joined.
     * Pure assembly — no sends, no mutation.
     */
    private async buildWelcomePayload(
      interactive: Interactive,
    ): Promise<ConnectionEstablishedPayload> {
      // Welcome scene: actor frame at session.link
      // carries the bootstrap payload the client needs.
      // Welcome is the introductory moment — explicitly the formal
      // register, so reach for fullName.
      // The client's topic snapshot: the vocabulary loads with the pipeline
      // (documents D13), so session entry waits out the same first warm.
      await MessageApi.topicsWarming();
      const portraitUrl = await this.getPortraitUrl();
      /*
       * ⭐ The record layer's backfill — what this player was told, from
       * the server rather than from whatever this device happens to have
       * in memory. Rides the welcome payload for the same reason
       * `releaseWindow` does: it is a snapshot the client seeds a surface
       * from, not a live channel, and a separate envelope would cost a
       * round trip to say the same thing.
       *
       * ⚠ The read is owner-derived, never owner-parameterised, so the
       * call has to say WHO is acting — and `enter` runs outside any
       * command frame. `RecordApi.backfill` opens that frame inside the
       * Api tier, because only framework files may push or tag one; a
       * `runRoot` here is refused, correctly, by the guard that stops
       * mudlib code from claiming to be somebody.
       */
      const frameBackfill = await RecordApi.backfill(this);
      /*
       * ⭐ Your settings and the press ticker are SUBSCRIPTIONS
       * (navigation-server D1), opened here by the server, silently, as a
       * live card's is: their snapshots ride this payload so the first render
       * has them, and their changes ride `subscription-delta` under the
       * session ids. A reconnect is a new session entry, so a new snapshot.
       */
      const clientState =
        ((await this.openSessionSubscription(
          interactive,
          SESSION_SUBSCRIPTIONS.clientState,
          SUBSCRIPTION_SOURCES.clientState,
        )) as Record<string, unknown> | null) ?? this.snapshotClientState();
      const releaseWindow =
        ((await this.openSessionSubscription(
          interactive,
          SESSION_SUBSCRIPTIONS.pressFeed,
          SUBSCRIPTION_SOURCES.pressFeed,
        )) as ReleaseRow[] | null) ?? PressApi.recent().map((b) => PressApi.toRow(b));
      // ⭐ The running build and any scheduled reboot: the status
      // bar's version and countdown, the same for everyone.
      const build = (await this.openSessionSubscription(
        interactive,
        SESSION_SUBSCRIPTIONS.build,
        SUBSCRIPTION_SOURCES.build,
      )) as BuildState | null;
      // ⭐ Your inbox's counts (forums W3): the mention badge, live.
      const inbox = this.getIsGuest()
        ? null
        : ((await this.openSessionSubscription(
            interactive,
            SESSION_SUBSCRIPTIONS.inbox,
            SUBSCRIPTION_SOURCES.inbox,
          )) as InboxState | null);
      const identityPath = this.getIdentityPath();
      const payload: ConnectionEstablishedPayload = {
        userId: interactive.getUserId() ?? "",
        socketId: interactive.getSocketId(),
        sessionId: interactive.getSessionId(),
        interactiveStuffId: interactive.stuffId,
        avatarStuffId: this.stuffId,
        ...(identityPath !== null ? { avatarIdentityPath: identityPath } : {}),
        ...(inbox !== null ? { inbox } : {}),
        player: {
          _id: this.getPlayerId() ?? '',
          honorific: this.getHonorific(),
          name: this.getName(),
          surname: this.getSurname(),
          nameSuffix: this.getNameSuffix(),
          alternateNames: this.getAlternateNames(),
          pronouns: this.getPronouns(),
          portraitUrl,
          isGuest: this.getIsGuest(),
        },
        topicCatalogue: MessageApi.topics().snapshot(),

        // Which topics are reactable, so the client stops keeping its own
        // copy of the answer. Its copy had already drifted — `act.combat`
        // is reactable and was never offered.
        reactableTopics: [...ReactionApi.REACTABLE_TOPICS],
        // The live news-ticker window (pins-first, recency-ordered, already
        // retract/expiry-filtered + length-capped by the PressBoard) — the
        // press-feed subscription's snapshot; its changes ride
        // `subscription-delta`.
        releaseWindow,
        ...(build !== null ? { build } : {}),
        ...(frameBackfill.length > 0 ? { frameBackfill } : {}),
        clientState,
        reactionPrefs: {
          intensity:
            ShellApi.resolveSetting<"off" | "subtle" | "normal" | "vivid">(
              this,
              "social.react.intensity",
            ) ?? "normal",
          alwaysAggregate:
            ShellApi.resolveSetting<boolean>(
              this,
              "social.react.alwaysAggregate",
            ) ?? false,
          muteChannels:
            ShellApi.resolveSetting<boolean>(this, "social.react.muteChannels") ??
            false,
        },
      };
      return payload;
    }

    /** The greeting frame, in the register the arrival deserves. */
    private sendWelcome(
      payload: ConnectionEstablishedPayload,
      firstArrival: boolean,
    ): void {
      // First arrival (just created in char-gen) gets a fresh greeting;
      // a returning player gets the welcome-back register.
      const greeting = firstArrival
        ? Mml.compose`Welcome, ${this.getFullName()}.`
        : Mml.compose`Welcome back, ${this.getFullName()}!`;
      MessageApi.scene(this)
        .topic("session.link")
        .toSelf(greeting)
        .payload(payload)
        .send();
    }

    /**
     * Open (afresh) one of the subscriptions every played session holds,
     * silently; its snapshot, or `null` when the source could not answer
     * (a world with no row for it — the caller reads directly).
     */
    private async openSessionSubscription(
      interactive: Interactive,
      id: string,
      source: string,
    ): Promise<unknown> {
      interactive.cancelSubscription(id);
      try {
        return await interactive.subscribe(id, source, undefined, { silent: true });
      } catch {
        return null;
      }
    }

    /** Open the active mode's arrangement for a freshly-attached session. */
    private openArrangementGuarded(interactive: Interactive): void {
      /*
       * ⭐⭐ **Apply the mode's arrangement on LOGIN, not only on a
       * mode or layout switch.**
       *
       * `applyArrangement` was called from those two controllers alone,
       * which meant a player who logged straight into `build` — or into
       * any mode they had already saved — saw an empty feed until they
       * switched modes and switched back. An arrangement that only
       * applies when you change your mind is a workspace you cannot
       * simply return to.
       *
       * ⚠ After `autoLookOnArrival`, so the room card the arrangement
       * pushes lands beside a transcript that already says where you are.
       */
      /*
       * ⚠ Guarded, and the guard is the point: **a session must never
       * fail because a workspace convenience could not open.** The cost
       * of being wrong here is a missing card the player can re-open with
       * one command; the cost of letting it throw is a player who cannot
       * log in at all.
       */
      try {
        this.openArrangement(interactive);
      } catch (err) {
        console.warn(
          `Avatar.enter: could not apply the ${this.getPlayerId()} ` +
            `arrangement: ${(err as Error).message}`,
        );
      }
    }

    /**
     * Mark the session live and tell the world — the last step, because
     * everything above it can still fail.
     */
    private markSessionStarted(interactive: Interactive): void {
      // The body is in-world; the user is playable. Engine-level presence
      // event for any observer (audit, achievements, the social presence
      // relay). A first-ever `enter()` for this instance is a fresh login;
      // a second `enter()` (a connection returning to a body that lingered
      // linkdead) is a reconnect — `sessionActive` is the discriminator
      // (set below, surviving the linkdead window).
      const reconnect = this.sessionActive;
      this.sessionActive = true;
      // A returning connection cancels any pending deliberate-leave intent.
      this.leaveIntent = false;
      this.clearSignOutRecheck();
      // ⭐ Back inside the window: the drop never became a sign-out (sleep D13).
      this.clearDropGrace();
      // ⭐ Back in control: the water lets go of a body it was holding up
      // (underwater D11). You are treading water again.
      this.releaseHold();
      this.announceSessionPresence(reconnect, interactive);
      // ⭐ How the night went (sleep D11), after the arrival's own text — and
      // the urge as it stands, told to the one now listening (sanitation W10:
      // the night's own cue was said before anybody was).
      if (!reconnect) {
        const line = this._nightLine;
        this._nightLine = null;
        ScheduleApi.schedule(0, () => {
          if (this.isDestroyed()) return;
          if (line !== null) MessageApi.scene(this).topic('self.body').toSelf(Mml.compose`${line}`).send();
          this.retellUrge();
        });
      }
    }

    /* ── presence ── */

    /**
     * Emit the session-start presence event. Split out of `enter()` as an
     * override seam: a body that is a PROJECTION of a player (the sandbox
     * wire body) runs the whole rest of the session ceremony — the
     * connection-established payload, the welcome, the auto-sense — but
     * must not tell the world its player just logged in. They didn't;
     * they stepped sideways.
     *
     * @hook Invoked at the end of `enter`. **Override** to
     *   suppress or re-shape session presence for a non-login body;
     *   chain `super.announceSessionPresence(...)` to keep it.
     */
    protected announceSessionPresence(
      reconnect: boolean,
      interactive: Interactive,
    ): void {
      // Still parked ⇒ this ceremony is the RETURN half of a crossing
      // (the socket coming home from a circle). Nobody heard them leave,
      // so nobody hears them come back — symmetric with `onLinkdead`.
      if (this.isParked()) return;
      EventApi.emit(
        reconnect ? Events.PlayerReconnected : Events.PlayerLoggedIn,
        {
          playerId: this.getPlayerId(),
          userId: interactive.getUserId() ?? "",
        },
      );
      // ⭐ The estate touch on a RETURN (economic bootstrap D16/D17): unclaimed
      // property reclaimed, or seats held past the short clock vacated.
      // Fire-and-forget — a login never waits on the ledger. A reconnect to
      // a body that lingered counts too: the clock ran while nobody was on
      // the socket, and the touch is idempotent.
      if (!this.getIsGuest()) {
        const key = this.getIdentityPath();
        if (key) {
          void PlayerApi.touchEstate(key, { returning: true }).catch((err) =>
            console.warn(`Avatar.enter: the estate touch failed for ${key}: ${String(err)}`),
          );
        }
      }
      // ⭐ Coming online is JOINING every channel you are tuned into (the
      // owner's 2026-12-16 ruling): the both-way channel introductions, once
      // per login — a reconnect was already here. Fire-and-forget like the
      // estate touch: a login never waits on who knows whom.
      if (!reconnect) {
        void this.introduceOnChannels().catch((err) =>
          console.warn(`Avatar.enter: the channel introductions failed for ${this.getPlayerId()}: ${String(err)}`),
        );
      }
      // ⭐ The login digest (forums D10): one line, what waits in the inbox —
      // silent when nothing is unread. Once per login, beside the estate's
      // *While you were away* lines; a login never waits on it.
      if (!reconnect && !this.getIsGuest()) {
        void this.inboxDigest()
          .then((line) => {
            if (line !== null && !this.isDestroyed()) {
              MessageApi.scene(this).topic('session.inbox').toSelf(line).send();
            }
          })
          .catch((err) => console.warn(`Avatar.enter: the inbox digest failed for ${this.getPlayerId()}: ${String(err)}`));
      }
    }


    /* ── the session, and the drop ── */

    /**
     * Transient per-instance session flag: has this body entered the world
     * at least once in its current life? Set in `enter()`, never cleared
     * while the instance lingers linkdead — so a second `enter()` (a
     * connection returning to a still-in-world body) is recognizable as a
     * **reconnect** rather than a fresh login. A real logout destructs the
     * instance, so the next session starts a fresh instance with this unset.
     *
     * NOT persisted (deliberately absent from `fieldMeta`): it describes
     * the live session, not durable state. TypeScript `private` per the
     * domain-code default (the mixin proxy can't reach `#`-private slots).
     */
    private sessionActive: boolean = false;

    /** How long a signed-out body something is holding waits before it asks again. */
    static SIGN_OUT_RECHECK_MS = 5_000;

    /**
     * @hook How long this player's open cards last is theirs to set
     * (`cards.window`, `cards.keep`): each connection's cards are looked at
     * again. Chains `super`.
     */
    public override onSettingWritten(key: string): void {
      super.onSettingWritten(key);
      if (!key.startsWith('cards.')) return;
      for (const interactive of this.getInteractives()) interactive.cardRulesChanged();
    }

    /** @see HasInteractive.hasLiveSession — a linkdead body's session stays open. */
    public override hasLiveSession(): boolean {
      return super.hasLiveSession() || this.sessionActive;
    }

    /**
     * Transient flag: did the player signal a *deliberate* leave (sign out /
     * switch character) rather than a network drop? Set by the connection
     * layer (`Application.handleUserDisconnect`) when the socket closed with
     * the intentional-leave close code, read once by `onLinkdead()` to fire
     * `PlayerLoggedOut` (a deliberate departure) instead of
     * `PlayerDisconnected` (an involuntary linkdead drop). Not persisted.
     */
    protected leaveIntent: boolean = false;

    /**
     * Mark this body's next presence drop as a deliberate leave (sign out
     * / switch character) rather than an involuntary linkdead. The
     * connection layer calls this at the network boundary when the client
     * closed with the intentional-leave close code; `onLinkdead()` consumes
     * it. Idempotent.
     */
    public setLeaveIntent(intentional: boolean): void {
      this.leaveIntent = intentional;
    }

    /**
     * HasInteractive Witness hook — fires when the last live
     * connection drops (count crosses 1 → 0). Engine-level event
     * for observers that care about player presence.
     *
     * @hook Invoked by the backend connection layer when a body's
     *   last live Interactive disconnects (the 1 → 0 presence edge).
     *   **Witness** — react to the player going linkdead (reap a guest
     *   body, freeze in-session clocks, persist, etc.). Override and
     *   chain `super.onLinkdead()` to keep base presence handling.
     */
    public onLinkdead(): void {
      // A guest body has nothing to resume — reap it the moment its last
      // connection drops (no reconnect window, unlike a real body which
      // persists linkdead for reconnection). The client routes a dropped
      // guest to the start screen.
      if (this.getIsGuest()) {
        // ⭐ D37: what it borrowed goes back first — never destroyed with it.
        this.returnBorrowed();
        // ⭐ What is left is the guest's own, and stays with it as a player's
        // stays with theirs (#48): nothing is spilled where it stood.
        this.takeAlong(this);
        StuffApi.destruct(this);
        return;
      }
      // ⭐ The session ended, so the shift did (the payroll gap): paid to now,
      // on either path — a dropped line is still the last moment this body
      // was at work, as `markSeen` below reasons. A parked body is elsewhere,
      // so its shift here ends too.
      if (this.shiftState() === 'on-shift') {
        void this.leaveShifts().catch((err) =>
          console.error(`Avatar.onLinkdead: the leaving settle failed for playerId=${this.getPlayerId()}:`, err),
        );
      }
      // A PARKED body (its player crossed into a circle) suppresses the
      // presence emit: the player didn't leave — they're elsewhere and
      // unreachable, which is what the implant-blind wire means. Presence
      // reads present parked as present-but-unreachable, never offline.
      // (Sandbox Decision P — a suppression, no new event.)
      if (this.isParked()) return;
      // Nobody is in the body, so its nose neither tires nor recovers.
      this.freezeNose();
      // ⭐ In the water when the line went (underwater D11): the water holds
      // a disconnected body face-up at the surface, breathing, until its
      // player comes back. The water-only answer; the general rule for a
      // disconnected body is the physiology slate's.
      void this.holdIfInWater();
      // Split deliberate departures from involuntary drops. A sign-out /
      // switch-character closes the socket with the intentional-leave code,
      // which the connection layer recorded via `setLeaveIntent` — that's a
      // `PlayerLoggedOut` (the character left the game; a return is a fresh
      // login). A bare drop is a `PlayerDisconnected` (linkdead): the body
      // lingers and the next `enter()` will be a reconnect.
      // ⭐ Stamp `lastSeen` on EITHER path. A network drop is still the
      // last moment this character was in the world, and the roster's
      // question ("when did I last play them") does not care whether the
      // player meant to leave. Stamping only the deliberate path would
      // leave every crashed session reading as never-played.
      // Wall clock, not game time: "when did I last play them" is a
      // real-world question the character-select screen asks before the
      // world clock is even relevant to the reader.
      this.markSeen(Date.now());
      // ⭐ The moment the session left (sleep D11) — once, on either path.
      // Nothing moves it while the body stands linkdead, so after a drop it
      // is the moment of the drop however long the window runs.
      try {
        this._leftAtS = WorldClockApi.getNow().rawValue();
      } catch {
        // @quiet no world clock (a bare test): the last stamp stands.
      }

      if (this.leaveIntent) {
        this.leaveIntent = false;
        this.sessionActive = false;
        EventApi.emit(Events.PlayerLoggedOut, { playerId: this.getPlayerId() });
        // ⭐⭐ Signed out, the body leaves the world (owner, D30). Only a linkdead
        // body stays, where it stands.
        void this.retireSignedOutBody();
        return;
      }
      EventApi.emit(Events.PlayerDisconnected, { playerId: this.getPlayerId() });
      // Persist the stamp; a save failure must not break teardown.
      this.save().catch(() => undefined);
      this.bookDropGrace();
    }

    /**
     * What `held` holds goes out of the world with it, innermost first (a
     * container destructed whole sets its contents down). Another body it
     * carries is nobody's belonging and steps out with what is its own.
     */
    private takeAlong(held: Stuff & Container): void {
      for (const item of [...held.getContents()]) {
        if (item.isAgent()) continue;
        if (MixinApi.isContainer(item)) this.takeAlong(item);
        StuffApi.destruct(item);
      }
    }

    /**
     * ⭐ The dropped connection's window (sleep D13): booked at a drop,
     * cancelled by a return. When it ends with the body still linkdead, the
     * drop becomes a sign-out.
     */
    private dropGrace: ScheduleHandle | null = null;

    private clearDropGrace(): void {
      if (this.dropGrace) ScheduleApi.cancel(this.dropGrace);
      this.dropGrace = null;
    }

    /**
     * ⭐ **A dropped connection is held, then signs out** (sleep D13, owner
     * 2026-11-29). The body stands held, exactly as linkdead always has (the
     * freeze is bounded, not retired), for `connection.dropGraceMs` — two
     * real hours by default, the length of a livestream. A return inside it
     * finds this very body. When it ends with the body still linkdead, the
     * drop becomes a sign-out: the sign-out path whole, its holds rechecked
     * (fighting, dying, in water, carried, parked: the body stays, as today),
     * and the night billed from {@link leftAtS} — the drop.
     */
    private bookDropGrace(): void {
      this.clearDropGrace();
      const graceMs = PlayerMixin.dropGraceMs();
      this.dropGrace = ExecutionContextApi.runAsSelf(() => ScheduleApi.schedule(
        graceMs,
        () => {
          this.dropGrace = null;
          // Nobody came back: a return, or a login's claim, cancels this. ⚠ It
          // holds as well for a line that dropped while the body was still
          // arriving, whose session never started.
          if (this.isDestroyed() || !this.isLinkdead()) return;
          this.sessionActive = false;
          EventApi.emit(Events.PlayerLoggedOut, { playerId: this.getPlayerId() });
          this.retireSignedOutBody().catch((err: unknown) =>
            console.error(`Avatar: the drop window ended for playerId=${this.getPlayerId()}; the sign-out failed:`, err),
          );
        },
        { propagateAttribution: false },
      ));
    }

    /** The drop window, ms — a missing or unreadable seed is the default, never 0. */
    private static dropGraceMs(): number {
      try {
        const raw = AppApi.setting(AppSettingKeys.connectionDropGraceMs);
        const n = raw === '' || raw == null ? NaN : Number.parseFloat(raw);
        return Number.isFinite(n) && n >= 0 ? n : PlayerMixin.DROP_GRACE_MS;
      } catch {
        // @quiet no AppSettings singleton (a bare test): the default.
        return PlayerMixin.DROP_GRACE_MS;
      }
    }

    /** Two real hours — the length of the livestream (sleep D13). */
    static DROP_GRACE_MS = 7_200_000;

    /* ── acting, and the sign-out ── */

    /** Commands this body has running; a retirement waits them out. */
    private commandsInFlight = 0;

    public override async executeCommand(
      ...args: Parameters<CommandGiver['executeCommand']>
    ): Promise<void> {
      this.commandsInFlight += 1;
      try {
        await super.executeCommand(...args);
      } finally {
        this.commandsInFlight -= 1;
        // ⭐ The act says something (aether-devices D8): an act can change
        // what tunes this person without moving the device — taking a pack
        // off puts the phone in it within reach — so after every act the
        // person checks whether what they hold can now go. Nothing held,
        // nothing scheduled (`scheduleFlushIfMovable` returns at once).
        this.noticeTuning();
      }
    }

    /** Which retirement is current; a login's claim makes any in flight stale. */
    private signOutRetirement = 0;

    /** The pending re-check of a signed-out body something is still holding here. */
    private signOutRecheck: ScheduleHandle | null = null;

    private clearSignOutRecheck(): void {
      if (this.signOutRecheck) ScheduleApi.cancel(this.signOutRecheck);
      this.signOutRecheck = null;
    }

    /**
     * Why a signed-out body cannot leave yet, or `null` when it can. Each of
     * these keeps the body exactly as a linkdead one until the reason resolves:
     * signing out is not an escape.
     *
     *   - `parked` — its player is inside a circle on another body.
     *   - `acting` — a command still running finishes on the body that gave it: a
     *     `buy` caught between the ledger and the hand must not land on nobody.
     *   - `fighting` — you can't rage-quit a fight; `combat.maxBeats` bounds it.
     *   - `dying` — the clock runs on, and that it does is the point of it.
     *   - `in-water` — the water holds a body at the surface until its player
     *     comes back (underwater D11), and a moving reach is no place to restore to.
     *   - `carried` — a person in somebody's arms has no place of their own to
     *     come back to (`capturePlacement` records none).
     */
    private signOutHold(): string | null {
      if (this.isParked()) return 'parked';
      if (this.commandsInFlight > 0) return 'acting';
      if (this.isDying()) return 'dying';
      if (CombatApi.sessionFor(this)) return 'fighting';
      let at: Stuff | null = this.getContainer();
      if (at === null) return null;
      const medium = BiomeApi.mediumFor(this);
      if (medium.immersed && medium.tag === 'water') return 'in-water';
      for (let hops = 0; at !== null && hops < 32; hops++) {
        if (MixinApi.isHasInteractive(at)) return 'carried';
        at = MixinApi.isContainable(at) ? at.getContainer() : null;
      }
      return null;
    }

    /**
     * Save and destruct in one tick (money-sweep D8). A return is a fresh login
     * that materializes the body from what was saved, so the order is the whole
     * safety:
     *
     *   - `PersistableApi.retire` warms the capture (its only await), then
     *     snapshots and destructs in one synchronous block — nothing the body
     *     does after the snapshot is lost, and nothing it gave away comes back.
     *   - a login that lands before that block reuses this very body and claims
     *     it ({@link claimForLogin}); the block asks, and the login wins.
     *   - ⚠ a refused write is reported where it is written: the body has left,
     *     and its last good record stands (persistence-model D10).
     *
     * A body with no session at all (stood up by the character-select roster and
     * not chosen) takes the same path through {@link retireIfSessionless}.
     */
    private async retireSignedOutBody(): Promise<void> {
      this.clearSignOutRecheck();
      const retirement = ++this.signOutRetirement;
      try {
        if (this.signOutHold() !== null) {
          this.recheckSignOutLater();
          return;
        }
        // ⭐ Settle the record to the moment the session left (sleep D11): the
        // body is linkdead here, so one reconcile restamps every cursor to now
        // (the freeze integrates nothing), and the held window of a drop is
        // wound back out of its clocks — the saved body is the body that left.
        this.settleToLeaving(this._leftAtS);
        // A shift ends with the sign-out, before the save: the record must say so,
        // or the return reads on-shift and `clock off` pays the whole absence.
        await this.leaveShifts();
        let held = false;
        try {
          await PersistableApi.retire(this, {
            ...(this.getIsGuest() ? {} : { key: this.getIdentityPath() ?? undefined }),
            unless: () => {
              if (retirement !== this.signOutRetirement || this.hasLiveSession()) return true;
              held = this.signOutHold() !== null;
              return held;
            },
          });
        } catch (err) {
          if (!this.isDestroyed()) throw err;
          // @quiet reported by the spine (a diagnostic); the body left on its last good record.
          console.warn(`Avatar: signing out playerId=${this.getPlayerId()}: the save was refused; the body left on its last good record`, err);
        }
        if (held) this.recheckSignOutLater();
      } catch (err) {
        console.error(
          `Avatar: signing out playerId=${this.getPlayerId()} failed; the body stays:`,
          err,
        );
        if (!this.isDestroyed()) this.recheckSignOutLater();
      }
    }

    /**
     * A login has this body in hand: whatever retirement is under way stands down.
     * ⚠ A session flag cannot say this: between loading a body and entering it a
     * login awaits, and a save landing in that gap would destruct the body it is
     * about to hand the socket to. If that login never enters, its screen's end
     * retires the body ({@link retireIfSessionless}).
     */
    public claimForLogin(): void {
      this.signOutRetirement += 1;
      this.clearSignOutRecheck();
      this.clearDropGrace();
    }

    private recheckSignOutLater(): void {
      // ⭐ The body's own upkeep: it rechecks itself (tropes D3), with no act.
      this.signOutRecheck = ExecutionContextApi.runAsSelf(() => ScheduleApi.schedule(
        PlayerMixin.SIGN_OUT_RECHECK_MS,
        () => {
          this.signOutRecheck = null;
          if (this.isDestroyed() || this.hasLiveSession()) return;
          void this.retireSignedOutBody();
        },
        { propagateAttribution: false },
      ));
    }

    /**
     * Take a body nobody is playing out of the world. The character-select
     * roster stands up every character a user has in order to describe them; the
     * ones not chosen go back when that screen ends. A body somebody is on, or
     * one already on its way out, is left alone.
     *
     * ⚠ A body whose connection had dropped was claimed out of its held window
     * ({@link claimForLogin}); the login never came to it, so the window is
     * booked again — without it the body stood until the next sign-in.
     */
    public retireIfSessionless(): void {
      if (this.isDestroyed() || this.isConnected() || this.isParked()) return;
      if (this.sessionActive) {
        if (!this.dropGrace) this.bookDropGrace();
        return;
      }
      if (this.signOutRecheck) return;
      void this.retireSignedOutBody();
    }

    /**
     * @hook The session goes with the body: its connections let go — which is
     * a drop, so {@link onLinkdead} runs — then its timers, after them
     * because that drop books one. Chains `super`.
     */
    public override onDestruct(): void {
      // Snapshot — detach() mutates the underlying set via removeInteractive.
      for (const interactive of [...this.getInteractives()]) {
        interactive.detach();
      }
      this.clearSignOutRecheck();
      this.clearDropGrace();
      super.onDestruct();
    }
  }
  return PlayerMixin;
}
