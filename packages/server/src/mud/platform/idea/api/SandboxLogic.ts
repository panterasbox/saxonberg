// SandboxLogic — the hot-reloadable logic singleton behind SandboxApi.
// (Doc comment on the class so @internal lands on the reflection.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { TemplatePaths } from '../../../lib/paths';
import type Exit from '../../../lib/boundary/Exit';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import {
  Collections,
  COLLECTION_POLICIES,
} from '../../../../backend/PersistenceManager';
import { PersistApi } from '../../../api/persist';
import { SecurityApi } from '../../../api/security';
import {
  ExecutionContextApi,
  OMNI_SCOPE,
} from '../../../api/execution-context';
import { ScheduleApi, type ScheduleHandle } from '../../../api/schedule';
import { WorldClockApi } from '../../../api/worldclock';
import { SubscriptionApi } from '../../../api/subscription';
import { BankingApi } from '../../../api/banking';
import { PersistableApi } from '../../../api/persistable';
import { DiagnosticApi } from '../../../api/diagnostics';
import { PlayerApi } from '../../../api/player';
import { StuffApi } from '../../../api/stuff';
import { ContainmentApi } from '../../../api/containment';
import { MixinApi } from '../../../api/mixin';
import { AppApi } from '../../../api/app';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { Containable } from '../../../lib/spatial/Containable';
import type { Container } from '../../../lib/spatial/Container';
import type Avatar from '../../../lib/character/Avatar';
import type Interactive from '../Interactive';

const SandboxApiCallers = SecurityPolicies.FromModule('/api/sandbox#SandboxApi');

/**
 * The sweeper install is also callable by the self-warming
 * `SandboxWarden` singleton (the boot()-retirement shape).
 */
const SandboxBootCallers = SecurityPolicies.AnyOf(
  SandboxApiCallers,
  SecurityPolicies.FromTemplate('/platform/idea/warden/SandboxWarden'),
);

/**
 * One live circle session — RUNTIME state only (never persisted; a
 * restart makes every scope sessionless by construction, and the first
 * sweep discards the orphaned rows — the discard doctrine).
 *
 * `scope` is the circle's parcel path (`/home/<playerId>` /
 * `/studio/<groupId>`) — Decision A: host and guests share it, receiver
 * stamping derives from it, and discard covers crashed prior sessions of
 * the same circle for free. `id` (Decision A2: `SecurityApi.uuid()`)
 * correlates a visit's receipts and distinguishes successive sessions of
 * the same circle in diagnostics — the two are different things and are
 * never collapsed.
 */
export interface SandboxSession {
  readonly id: string;
  readonly scope: string;
  readonly circlePath: string;
  readonly hostPlayerId: string;
  /** stuffIds of the wire bodies currently inside. */
  readonly occupants: Set<string>;
  readonly startedAt: number;
}

/** The full runtime record behind a session (module-private extras). */
interface SessionState extends SandboxSession {
  /** The circle's entry room (stub circle until the wardrobe wave). */
  entryRoom: (Stuff & Container) | null;
  /** playerId → the live wire body of a visitor. */
  wireByPlayerId: Map<string, Avatar>;
  /** Players on their way in: their crossing has begun and is not yet filed. */
  readonly arriving: Set<string>;
  /** playerId → pending linkdead grace timer. */
  graceHandles: Map<string, ScheduleHandle>;
}

/** Default sweep cadence (real-time, the residency pattern). */
const DEFAULT_SWEEPER_INTERVAL_MS = 5 * 60 * 1000;
/** Default linkdead reconnect grace inside a circle. */
const DEFAULT_GRACE_MS = 10 * 60 * 1000;

/**
 * The sandbox merge allowlist (Decision Q): the ONLY slices that flow
 * back from a vessel at exit — the discard doctrine expressed as a
 * list. Epistemic only; material slices have no merge path.
 */
const EPISTEMIC_MERGE_ALLOWLIST: readonly string[] = ['Contacts'];

/** The STAMP collections (derived from PM's policy table; cannot drift). */
const STAMP_COLLECTIONS: readonly string[] = (
  Object.keys(COLLECTION_POLICIES) as Collections[]
).filter((c) => COLLECTION_POLICIES[c].verb === 'stamp');

/** Read an integer app setting with a fallback (unwarmed → fallback). */
function readInt(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    const n = raw === null ? NaN : parseInt(raw, 10);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback; // AppSettings not warmed (pre-boot / tests)
  }
}

/**
 * ⭐ Tell the parked body its player went on or off the line in the circle:
 * whether it is online is the wire body's answer, and which body is worn is
 * known here alone. Across the boundary — the report mutates nothing on
 * either side; it asks the body to answer again.
 */
function tellParkedBody(playerId: string): void {
  const parked = PlayerApi.findAvatarByPlayerId(playerId);
  if (!parked) return;
  SecurityApi.projectAcross(parked, undefined, () => parked.noticePlayerElsewhere());
}

/** The live session registry, keyed by scope. Module-private. */
const sessions: Map<string, SessionState> = new Map();

/** playerId → the scope of the live session their wire body is in. */
const scopeByPlayerId: Map<string, string> = new Map();

/**
 * Delete every scoped row `scope` owns, on every STAMP collection, and
 * release the runtime residue (schedule handles, clock schedules, MQL
 * subscriptions, the banking overlay). Total by construction: the
 * collection list derives from the policy table, and the per-scope
 * indexes serve the deletes.
 */
async function discardScopeImpl(scope: string): Promise<void> {
  // ⭐ What runs goes first: it needs no store, and a store that will not
  // answer must not leave a closed circle's timers running (the rows are the
  // orphan sweep's to take again).
  ScheduleApi.cancelAllForScope(scope);
  WorldClockApi.cancelAllForScope(scope);
  SubscriptionApi.cancelAllForScope(scope);
  BankingApi.discardScopeOverlay(scope);
  if (PersistApi.isConnected()) {
    for (const collection of STAMP_COLLECTIONS) {
      await PersistApi.deleteMany(collection, { circleScope: scope });
    }
  }
}

/**
 * The orphan sweep: discard scoped rows for any scope with no live
 * session. With no sessions ever (or after a restart), any scoped row is
 * an orphan by definition — the sweeper is total from day one. Runs
 * from field/system context, so PM's write filters don't interfere (the
 * discard filter names `circleScope` explicitly).
 */
async function sweepOrphansImpl(): Promise<string[]> {
  if (!PersistApi.isConnected()) return [];
  const orphaned = new Set<string>();
  for (const collection of STAMP_COLLECTIONS) {
    const rows = await PersistApi.find(
      collection,
      { circleScope: { $exists: true } },
      { limit: 1000 }
    );
    for (const row of rows) {
      const scope = row.circleScope;
      if (typeof scope === 'string' && !sessions.has(scope)) {
        orphaned.add(scope);
      }
    }
  }
  for (const scope of orphaned) {
    await discardScopeImpl(scope);
  }
  return [...orphaned];
}


/** The circle entry-room template (generic prose; skinnable later). */
const CIRCLE_FLOOR_PATH = '/platform/place/sandbox/CircleFloor';

/**
 * Lazy circle materialization: ensure the session has its space, minted
 * UNDER THE CIRCLE-SCOPED ROOT so every room (and everything later
 * placed in one) is circle-born:
 *
 *   1. the entry room — a `CircleFloor` clone (bare Location when the
 *      template store is offline, e.g. unit tests);
 *   2. the RETURN passage (`out`) — a crossing exit whose traversal is
 *      the exit choreography (the parked body never moved, so there is
 *      no destination to resolve);
 *   3. authored truth — every Location-classed template under the
 *      circle's namespace clones back in ("exit restores the baseline"
 *      = re-materialization, not diff-undo). Cold circles need no new
 *      eviction code: rooms cull under the shipped residency rules and
 *      re-materialize on next entry.
 */
async function ensureCircle(state: SessionState): Promise<Stuff & Container> {
  if (state.entryRoom && !state.entryRoom.isDestroyed()) {
    return state.entryRoom;
  }
  const { default: Location } = await import('../../../lib/stuff/Place');

  const { Template } = await import('../../../lib/stuff/Template');
  const room = await ExecutionContextApi.runRootGuarded(
    null,
    'sandbox.ensureCircle',
    async () => {
      // ⚠ No fallback. A missing `/platform/place/sandbox/CircleFloor`
      // row is a boot fault, not a case to paper over — the bare
      // stand-in meant a circle could silently open onto an undescribed
      // room and nobody would know which one they were in.
      const entry: Stuff = await StuffApi.clone(CIRCLE_FLOOR_PATH);
      // The way out — a return passage on the entry room, cloned from
      // its kind row and configured with the one thing the row cannot
      // know: which direction of the crossing it is.
      if (MixinApi.isExitable(entry)) {
        await entry.installExit<
          Exit & { setCrossingDirection(d: 'enter' | 'return'): void }
        >(
          TemplatePaths.sandboxReturnExit,
          {
            direction: 'out',
            source: entry as unknown as Stuff & Container,
            // Presentation-level only: the exit choreography IS the
            // destination (you wake up where you left).
            destinationPath: '/',
            oneWay: true,
          },
          (e) => e.setCrossingDirection('return'),
        );
      }
      // Authored truth: materialize the circle's own rooms.
      if (PersistApi.isConnected()) {
        try {
          const authored = await Template.findDescendants(state.circlePath);
          for (const tpl of authored) {
            try {
              const cls = await StuffApi.loadClassByPath(tpl.class);
              const isRoom =
                typeof cls === 'function' &&
                (cls === Location || cls.prototype instanceof Location);
              if (isRoom) await StuffApi.clone(tpl.path);
            } catch (err) {
              console.warn(
                `[sandbox] materialize skipped ${tpl.path}:`,
                (err as Error).message
              );
            }
          }
        } catch (err) {
          console.warn(
            `[sandbox] authored-truth materialization failed for ${state.circlePath}:`,
            err
          );
        }
      }
      return entry;
    },
    'rethrow',
    { acting: { system: 'sandbox' }, circleScope: state.scope }
  );
  state.entryRoom = room as unknown as Stuff & Container;
  return state.entryRoom;
}

function openSessionImpl(
  scope: string,
  circlePath: string,
  hostPlayerId: string
): SessionState {
  const existing = sessions.get(scope);
  if (existing) return existing;
  const session: SessionState = {
    id: SecurityApi.uuid(),
    scope,
    circlePath,
    hostPlayerId,
    occupants: new Set(),
    startedAt: Date.now(),
    entryRoom: null,
    wireByPlayerId: new Map(),
    arriving: new Set(),
    graceHandles: new Map(),
  };
  sessions.set(scope, session);
  return session;
}

/**
 * ⭐ One step of a way out, which the steps after it do not depend on: its
 * failure is logged and the leaving goes on (sweep-2 D209). A read that timed out
 * between the sockets moving home and the body being unparked left the player
 * parked, unseen and refused every circle until a restart.
 */
async function always(what: string, step: () => unknown): Promise<void> {
  try {
    await step();
  } catch (err) {
    console.error(`[sandbox] ${what} failed (going on):`, err);
    void DiagnosticApi.record({
      path: '/platform/idea/api/sandbox',
      channel: 'persistence',
      severity: 'error',
      message: `a circle's ${what} failed, and the crossing went on without it: ${err instanceof Error ? err.message : String(err)}`,
      // @quiet the records may be what failed; the log has it.
    }).catch(() => undefined);
  }
}

/** Run `fn` as the choreography itself, which spans both sides of the boundary. */
function acrossBoundary<T>(method: string, fn: () => T | Promise<T>): Promise<T | undefined> {
  return ExecutionContextApi.runRootGuarded(null, method, fn, 'rethrow', {
    acting: { system: 'sandbox' },
    circleScope: OMNI_SCOPE,
  });
}

/** Is `state` its scope's session still, and not on its way out? */
function isOpen(state: SessionState): boolean {
  return sessions.get(state.scope) === state && !closing.has(state.scope);
}

/** Close the session once nobody is in it and nobody is on the way in. */
async function closeIfEmpty(state: SessionState): Promise<void> {
  if (state.occupants.size === 0 && state.arriving.size === 0 && isOpen(state)) await closeSessionImpl(state.scope);
}

/**
 * ⭐ A field body its player has left, with the crossing over: the drop or the
 * sign-out they made while it was parked is answered now — told, stamped and
 * windowed as any other. `onLinkdead` answers nothing for a parked body, so
 * without this the body stood in the world with nobody to come back to it.
 */
async function answerLeaving(avatar: Avatar): Promise<void> {
  if (avatar.isDestroyed() || avatar.getInteractives().size > 0) return;
  await ExecutionContextApi.runRootGuarded(null, 'sandbox.leftMeanwhile', () => avatar.onLinkdead(), 'rethrow', {
    acting: { actor: avatar },
  });
}

/**
 * Scopes mid-close, each settling once its rows are discarded — breaks the
 * exit↔close recursion, and is what somebody entering waits for: the discard
 * takes every row of the scope, the next session's too.
 */
const closing = new Map<string, Promise<void>>();

async function closeSessionImpl(scope: string): Promise<void> {
  const state = sessions.get(scope);
  if (!state || closing.has(scope)) return;
  let closed = (): void => undefined;
  closing.set(scope, new Promise<void>((resolve) => { closed = resolve; }));
  try {
    // Exit every live occupant first (safe reap: each re-attaches at
    // their parked avatar — the non-event eviction). exitImpl's own
    // empty-set close re-enters here and no-ops on the guard.
    for (const wireBody of [...state.wireByPlayerId.values()]) {
      if (!wireBody.isDestroyed()) await exitImpl(wireBody);
    }
    for (const handle of state.graceHandles.values()) {
      ScheduleApi.cancel(handle);
    }
    for (const playerId of state.wireByPlayerId.keys()) {
      scopeByPlayerId.delete(playerId);
    }
    await always(`discard ${scope}`, () => discardScopeImpl(scope));
  } finally {
    sessions.delete(scope);
    closing.delete(scope);
    closed();
  }
}

/**
 * The ENTER choreography (Decision C + P + Q): open/join the session,
 * mint the vessel circle-born, fork the projection slices onto it,
 * park the field body (capture + presence-freeze + eviction veto), and
 * move every Interactive across.
 */
async function enterImpl(
  actor: Avatar,
  targetScope?: string
): Promise<SandboxSession> {
  const playerId = actor.getPlayerId();
  if (!playerId) {
    throw new Error('SandboxApi.enter: actor has no playerId (guests cannot cross)');
  }
  if (scopeByPlayerId.has(playerId)) {
    throw new Error('SandboxApi.enter: player is already inside a circle');
  }
  // A personal circle's scope is the self-home parcel path.
  const scope = targetScope ?? actor.getHomePath();
  if (scope === null) throw new Error('SandboxApi.enter: actor has no home (guests cannot cross)');
  // ⭐ Theirs from here (sweep-2 D209): a second window's crossing is refused, and
  // the session is not closed under them by somebody else's leaving.
  scopeByPlayerId.set(playerId, scope);
  // ⭐ A circle on its way out is waited for, never joined (D236): its session was
  // still on file while the rows went, and whoever came in then was filed in one
  // that ended a moment later — inside no circle, and refused every circle.
  for (let ending = closing.get(scope); ending !== undefined; ending = closing.get(scope)) await ending;
  const state = openSessionImpl(scope, scope, playerId);
  state.arriving.add(playerId);
  let wireBody: Avatar | null = null;
  try {
    wireBody = await mintVessel(actor, playerId, state);
    // ⚠ Every await is a gap they can go in. Nothing is parked yet, so a
    // sign-out or a drop has answered for itself; there is only nobody to move. A session closed
    // under them is the same.
    if (hasNobodyOn(actor) || !isOpen(state)) {
      await callOff(state, playerId, actor, wireBody);
      return state;
    }
    // Park the field body: presence-freeze + eviction veto + a durable
    // capture so a crash-restart mid-visit can never lose real-body state.
    // The capture is best-effort with loud failure (the autosave posture):
    // an offline store must not strand the crossing, and the periodic
    // backstop rides the same seam.
    actor.setParked(true);
    await always(`park capture for ${playerId}`, () => actor.save());
    if (hasNobodyOn(actor) || !isOpen(state)) {
      await callOff(state, playerId, actor, wireBody);
      return state;
    }
  } catch (err) {
    await callOff(state, playerId, actor, wireBody);
    throw err;
  }
  const vessel = wireBody;

  // ⭐ Filed BEFORE the sockets move: from the first of them on, a sign-out or a
  // drop is the vessel's to answer, and both look here for whose it is. Filed
  // after the ceremony, one signing out during it was reaped with no session to
  // leave, and the entry then filed the dead vessel.
  state.arriving.delete(playerId);
  state.occupants.add(vessel.stuffId);
  state.wireByPlayerId.set(playerId, vessel);

  // Transfer every Interactive (multiplexed sessions all move). The
  // transfers run under an omni root: the choreography spans both sides
  // of the boundary and is system work by definition.
  const moved: Interactive[] = [];
  try {
    ExecutionContextApi.runRoot(
      null,
      'sandbox.transfer',
      () => {
        for (const interactive of [...actor.getInteractives()]) {
          (interactive as Interactive).transferTo(vessel);
          moved.push(interactive as Interactive);
        }
      },
      { acting: { system: 'sandbox' }, circleScope: OMNI_SCOPE }
    );
  } catch (err) {
    await exitImpl(vessel);
    throw err;
  }
  tellParkedBody(playerId);

  // Run the session ceremony on the vessel for each moved socket: the
  // client needs its connection-established payload (it re-binds cards
  // to the new body) and an auto-sense of the circle. Without this the
  // player types `go wardrobe` and the screen simply doesn't change.
  // Presence stays silent — `SandboxAvatar.announceSessionPresence` is a
  // no-op, so nobody hears a login that didn't happen.
  for (const interactive of moved) {
    await ExecutionContextApi.runRootGuarded(
      null,
      'sandbox.enterCeremony',
      () => vessel.enter(interactive),
      'swallow',
      { acting: { actor: vessel }, circleScope: scope }
    );
    // Signed out while it ran: the way out is done, or under way.
    if (vessel.isDestroyed()) break;
    // The socket now drives a different body — re-render its cards.
    if (!interactive.isDestroyed()) interactive.refreshMqlSubscriptions();
  }
  return state;
}

/** Has everybody gone from `body` — out of the world, or no line on it? */
function hasNobodyOn(body: Avatar): boolean {
  return body.isDestroyed() || body.getInteractives().size === 0;
}

/**
 * An entry that will not happen: the vessel reaped, the field body unparked and
 * answering for whoever left it, the crossing forgotten. Each step whatever
 * became of the one before.
 */
async function callOff(state: SessionState, playerId: string, actor: Avatar, vessel: Avatar | null): Promise<void> {
  await acrossBoundary('sandbox.callOff', async () => {
    if (vessel !== null && !vessel.isDestroyed()) {
      await always(`reap of ${playerId}'s vessel`, () => StuffApi.destruct(vessel as unknown as Stuff));
    }
  });
  const wasParked = !actor.isDestroyed() && actor.isParked();
  if (wasParked) await always(`unpark of ${playerId}`, () => actor.setParked(false));
  state.arriving.delete(playerId);
  scopeByPlayerId.delete(playerId);
  if (wasParked) await always(`leaving of ${playerId}`, () => answerLeaving(actor));
  await always(`close of ${state.scope}`, () => closeIfEmpty(state));
}

/**
 * The vessel, minted and forked inside the circle, standing in its entry room —
 * or nothing left behind.
 */
async function mintVessel(actor: Avatar, playerId: string, state: SessionState): Promise<Avatar> {
  const scope = state.scope;
  const entryRoom = await ensureCircle(state);

  // Mint the vessel + fork the slices INSIDE the circle-scoped root —
  // the induction stamps everything (the vessel, its implant floor, the
  // shadow followers) circle-born.
  const { default: SandboxAvatar } = await import('../../agent/sandbox/SandboxAvatar');
  // Read the field body's species HERE, in field context: the mint
  // below runs under the circle root, where reading the parked avatar
  // is the cross-boundary dispatch the layers deny. Species is
  // reference data (boundary-exempt), so the resolved value is safe to
  // carry across and hold from inside.
  const actorSpecies = actor.getSpecies();
  return (await ExecutionContextApi.runRootGuarded(
    null,
    'sandbox.enter',
    async () => {
      // ⭐ Species and identity ride the clone OVERLAY, not the
      // constructor: hydration Phase 1 lands them before
      // `onCreate`, which is the ordering the loadout needs (it
      // slots the implant into a body plan) and exactly what the
      // constructor arguments were guaranteeing.
      const body = await StuffApi.clone<Stuff>(
        '/platform/agent/sandbox/SandboxAvatar',
        // ⚠ No `playerId` in the CONTEXT — it rides the overlay below,
        // which lands in hydration Phase 1, before `onCreate`.
        // Passing it here as well was harmless but said the wrong
        // thing: it read as *this body is registered under the player*,
        // and a vessel never is (the parked body keeps the slot).
        { wire: true },
        {
          // ⭐⭐ NO `asIdentityPath`, deliberately. The wire body
          // projects the player through `SandboxAvatar.getIdentityPath()`
          // — the METHOD — so every identity-keyed ledger attributes
          // in-circle acts to the person, while the body stays filed in
          // the registry under its OWN row. A stamp here put it in the
          // player's exact index bucket alongside the parked field body,
          // which is the collision `Stuff.ts` says must never happen
          // (`findByTemplatePath('/platform/agent/Avatar/<pid>')` threw
          // *expected singleton, found 2* for a player mid-visit).
          dataOverlay: {
            playerId,
            ...(actorSpecies?.getTemplatePath()
              ? { _speciesPath: actorSpecies.getTemplatePath() }
              : {}),
          },
        },
      );
      try {
        await PersistableApi.forkRuntimeState(
          actor as unknown as Stuff,
          body as unknown as Stuff
        );
        ContainmentApi.move(
          body as unknown as Stuff & Containable,
          entryRoom
        );
      } catch (err) {
        await always(`reap of ${playerId}'s vessel`, () => StuffApi.destruct(body));
        throw err;
      }
      return body;
    },
    'rethrow',
    { acting: { system: 'sandbox' }, circleScope: scope }
  )) as Avatar;

}

/**
 * The EXIT choreography: re-attach Interactives to the parked field
 * body, merge the epistemic slices back, reap the vessel wholesale
 * (nothing material crosses), and — when the occupant set empties —
 * cancel the scope's continuations, discard its rows, close the
 * session.
 */
async function exitImpl(wireBody: Avatar): Promise<void> {
  // Another way out has reaped it, and finishes what is left.
  if (wireBody.isDestroyed()) return;
  const playerId = wireBody.getPlayerId();
  const vesselId = wireBody.stuffId;
  const scope = scopeByPlayerId.get(playerId);
  const state = scope ? sessions.get(scope) : undefined;
  // Whatever currently holds this identity's registry slot — and it may
  // not be the body that was parked here. If the FIELD body died while
  // its player was inside a circle, the death choreography already put a
  // shade in that slot (a parked avatar still reads as connected, so the
  // split ran normally). The exit then composes with no extra plumbing:
  // the player comes out as a shade, which is exactly right.
  const avatar = PlayerApi.findAvatarByPlayerId(playerId);

  // ⭐⭐ Every step of this happens whatever became of the one before (sweep-2
  // D209): a store read that fails must not leave them parked.
  const returned: Interactive[] = [];
  await acrossBoundary('sandbox.exit', async () => {
    if (avatar) {
      for (const interactive of [...wireBody.getInteractives()]) {
        await always(`return of ${playerId}'s line`, () => {
          (interactive as Interactive).transferTo(avatar);
          returned.push(interactive as Interactive);
        });
      }
      // Merge: epistemic only (the consumer's allowlist).
      await always(`merge for ${playerId}`, () =>
        PersistableApi.mergeRuntimeState(
          avatar as unknown as Stuff,
          wireBody as unknown as Stuff,
          EPISTEMIC_MERGE_ALLOWLIST
        ),
      );
      // `parked` stays TRUE across the re-entry ceremony below so the
      // return emits no presence event (nobody heard them leave); it
      // clears once the sockets are re-oriented.
    }
    // Reap the vessel wholesale — inventory and all.
    await always(`reap of ${playerId}'s vessel`, () => StuffApi.destruct(wireBody as unknown as Stuff));
    // ⭐ Whom they met in there they have met (`beliefs` is `pass`): both
    // bodies keep one record, and this one last read it before the crossing.
    if (avatar && !avatar.isDestroyed()) await always(`belief read for ${playerId}`, () => avatar.rereadBeliefs());
  });

  // Re-orient each returning socket on the field body: the client
  // re-binds its cards and the player sees the room they left. Same
  // ceremony as entering, and just as necessary — walking out must not
  // leave a blank screen either.
  for (const interactive of returned) {
    if (avatar!.isDestroyed()) break;
    if (interactive.isDestroyed()) continue;
    await ExecutionContextApi.runRootGuarded(
      null,
      'sandbox.exitCeremony',
      () => avatar!.enter(interactive),
      'swallow', { acting: { actor: avatar! } }
    );
    if (!interactive.isDestroyed()) interactive.refreshMqlSubscriptions();
  }
  // Unpark under an omni root. `exit` is reached from the wire body's
  // own `go out`, so the ambient context is the CIRCLE — and the
  // avatar being unparked is field-resident, which is a denied
  // crossing (found live: the deny left the avatar parked forever, so
  // every later delivery forwarded to a vessel that no longer exists).
  if (avatar && !avatar.isDestroyed()) {
    await always(`unpark of ${playerId}`, () => acrossBoundary('sandbox.exit.unpark', () => avatar.setParked(false)));
  }

  if (state) {
    state.occupants.delete(vesselId);
    state.wireByPlayerId.delete(playerId);
    const grace = state.graceHandles.get(playerId);
    if (grace) {
      ScheduleApi.cancel(grace);
      state.graceHandles.delete(playerId);
    }
  }
  // Whether or not a session was still on file: they are in no circle now.
  if (scopeByPlayerId.get(playerId) === scope) scopeByPlayerId.delete(playerId);
  if (avatar) await always(`leaving of ${playerId}`, () => answerLeaving(avatar));
  if (state) await always(`close of ${state.scope}`, () => closeIfEmpty(state));
}

/**
 * The seeding aperture (Decision L): the ONE sanctioned cross-boundary
 * read of instance state. From inside your circle, mint a COPY of a
 * live thing you own, carrying its instance state (wear, grade,
 * personalization). The original is untouched; the copy is minted in
 * the ambient circle context, so it is circle-born and dies with the
 * discard. Ownership = chattel title (identity-keyed) or
 * own-body-carried (root container is the actor or their parked field
 * body). Scope comes from context, never a parameter.
 */
async function seedCopyImpl(actor: Avatar, target: Stuff): Promise<Stuff> {
  const scope = ExecutionContextApi.getCircleScope();
  if (scope === null || scope === OMNI_SCOPE) {
    throw new Error(
      'SandboxApi.seedCopy: only available from inside a circle'
    );
  }
  const templatePath = target.getTemplatePath();
  if (!templatePath) {
    throw new Error('SandboxApi.seedCopy: target has no template identity');
  }

  // Ownership + state read run under a system sub-root: the target is
  // field-side by design (this is the aperture), and the read is
  // capture-shaped — persistent instance fields only, never a mutation.
  const { ChattelApi } = await import('../../../api/chattel');
  const identity = actor.getIdentityPath();
  const captured = await ExecutionContextApi.runRootGuarded(
    null,
    'sandbox.seedCopy.capture',
    async () => {
      let owned = false;
      if (MixinApi.isChattel(target) && target.getChattelId()) {
        const owner = await target.chattelOwner().catch(() => null);
        owned = owner?.kind === 'player' && owner.templatePath === identity;
      }
      if (!owned && MixinApi.isContainable(target)) {
        // Own-body ownership: the actor (or their parked field body)
        // is somewhere in the target's containment chain — carried or
        // worn, however deeply nested.
        const parked = PlayerApi.findAvatarByPlayerId(actor.getPlayerId());
        let holder = target.getContainer();
        while (holder !== null && !owned) {
          owned =
            holder.stuffId === actor.stuffId ||
            (parked != null && holder.stuffId === parked.stuffId);
          holder = MixinApi.isContainable(holder)
            ? holder.getContainer()
            : null;
        }
      }
      if (!owned) {
        throw new Error(
          'SandboxApi.seedCopy: you can only seed copies of things you own'
        );
      }
      const fields: Record<string, unknown> = {};
      const names = MixinApi.getAllPersistentFields(
        target.constructor as Parameters<
          typeof MixinApi.getAllPersistentFields
        >[0]
      );
      const raw = target as unknown as Record<string, unknown>;
      for (const name of names) {
        // Never copy identity/title fields — the copy is a fresh,
        // unowned, circle-born object.
        if (name === '_chattelId') continue;
        fields[name] = raw[name];
      }
      return fields;
    },
    'rethrow',
    { acting: { system: 'sandbox' }, circleScope: OMNI_SCOPE }
  );

  // Mint in the AMBIENT circle context (auto-stamped circle-born), then
  // reflect the captured instance state in (the applier carve-out).
  const copy = await StuffApi.clone(templatePath);
  const rawCopy = copy as unknown as Record<string, unknown>;
  for (const [name, value] of Object.entries(captured!)) {
    try {
      rawCopy[name] = structuredClone(value);
    } catch {
      rawCopy[name] = value;
    }
  }
  return copy;
}

/**
 * Reconnect inside the grace window: cancel the grace timer, transfer
 * the fresh Interactive to the SAME wire body, and re-run the session
 * ceremony so the new socket gets its bootstrap payload — back in the
 * circle, where the player was.
 */
async function reconnectImpl(
  interactive: Interactive,
  playerId: string
): Promise<boolean> {
  const scope = scopeByPlayerId.get(playerId);
  const state = scope ? sessions.get(scope) : undefined;
  const wireBody = state?.wireByPlayerId.get(playerId);
  if (!state || !wireBody || wireBody.isDestroyed()) return false;
  const grace = state.graceHandles.get(playerId);
  if (grace) {
    ScheduleApi.cancel(grace);
    state.graceHandles.delete(playerId);
  }
  ExecutionContextApi.runRoot(
    null,
    'sandbox.reconnect',
    () => {
      interactive.transferTo(wireBody);
    },
    { acting: { system: 'sandbox' }, circleScope: OMNI_SCOPE }
  );
  tellParkedBody(playerId);
  await ExecutionContextApi.runRootGuarded(
    null,
    'sandbox.reenter',
    () => wireBody.enter(interactive),
    'rethrow',
    { acting: { actor: wireBody }, circleScope: state.scope }
  );
  return true;
}

/**
 * Decision P — a bare drop mid-visit: the wire body goes connectionless
 * but the session STAYS ALIVE for a grace window; reconnecting inside
 * it lands back on the same vessel, in the circle. Past the window the
 * visit force-exits (reap + discard) and the next login finds the
 * parked field body.
 */
function handleWireLinkdeadImpl(wireBody: Avatar): void {
  const playerId = wireBody.getPlayerId();
  tellParkedBody(playerId);
  const scope = scopeByPlayerId.get(playerId);
  const state = scope ? sessions.get(scope) : undefined;
  if (!state) return;
  const graceMs = readInt(AppSettingKeys.sandboxSessionGraceMs, DEFAULT_GRACE_MS);
  const handle = ScheduleApi.schedule(
    graceMs,
    () => {
      void ExecutionContextApi.runRootGuarded(
        null,
        'sandbox.graceExpired',
        async () => {
          const live = state.wireByPlayerId.get(playerId);
          if (!live || live.isConnected()) return; // reconnected — nothing to do
          await exitImpl(live);
        },
        'swallow',
        { acting: { system: 'sandbox' }, circleScope: OMNI_SCOPE }
      );
    },
    { propagateAttribution: false, system: 'sandbox' }
  );
  state.graceHandles.set(playerId, handle);
}

/**
 * Decision P — a deliberate quit inside: run the exit choreography
 * FIRST (so the save runs against the real body and the logout event
 * carries the real identity), then the ordinary logout on the parked
 * avatar.
 */
async function handleWireQuitImpl(wireBody: Avatar): Promise<void> {
  const playerId = wireBody.getPlayerId();
  tellParkedBody(playerId);
  // ⭐ Said first: the way out ends in the field body's own leaving (nobody is on
  // it), and this is what makes that a sign-out and not a drop.
  const avatar = PlayerApi.findAvatarByPlayerId(playerId);
  if (avatar) await acrossBoundary('sandbox.quit', () => avatar.setLeaveIntent(true));
  await exitImpl(wireBody);
}

/**
 * SandboxLogic — the hot-reloadable logic singleton behind
 * {@link SandboxApi}, the sandbox (holodeck) subsystem's one logic home.
 *
 * Lives at `/platform/idea/api/sandbox` (a stateless `Stuff` singleton, no backing
 * `Template`); `SandboxApi`'s public statics forward here via
 * `StuffApi.singletonSync`. Owns the **crossing choreography**
 * (mint/park/re-attach/reap — Decisions C, P, Q), the **session
 * registry** (runtime-only), **discard-on-exit**, and the **orphan
 * sweeper**. Sub-logic is module-private free functions (the RenownLogic
 * pattern) so there are no intra-singleton `this.x()` calls to trip the
 * gate.
 *
 * @internal
 */
@Unshadowable
export class SandboxLogic extends ApiLogic {
  /** The recurring orphan-sweep handle — retained so re-install no-ops. */
  private sweeperHandle: ScheduleHandle | null = null;

  /** Install the orphan sweeper (idempotent) — armed by `SandboxWarden.warm`. */
  @CallSecurity(SandboxBootCallers)
  public installSweeper(): void {
    if (this.sweeperHandle) return;
    this.sweeperHandle = ScheduleApi.recurring(
      readInt(AppSettingKeys.sandboxSweeperIntervalMs, DEFAULT_SWEEPER_INTERVAL_MS),
      () => {
        void sweepOrphansImpl().catch((err) =>
          console.warn('[sandbox] orphan sweep failed', err)
        );
      }
    );
  }

  /** See {@link SandboxApi.sweepNow}. Returns the discarded scopes. */
  @CallSecurity(SandboxApiCallers)
  public async sweepNow(): Promise<string[]> {
    return sweepOrphansImpl();
  }

  /** See {@link SandboxApi.discardScope}. */
  @CallSecurity(SandboxApiCallers)
  public async discardScope(scope: string): Promise<void> {
    await discardScopeImpl(scope);
  }

  /** See {@link SandboxApi.sessionForScope}. */
  @CallSecurity(SandboxApiCallers)
  public sessionForScope(scope: string): SandboxSession | null {
    return sessions.get(scope) ?? null;
  }

  /** See {@link SandboxApi.liveSessionForPlayer}. */
  @CallSecurity(SandboxApiCallers)
  public liveSessionForPlayer(playerId: string): SandboxSession | null {
    const scope = scopeByPlayerId.get(playerId);
    return scope ? (sessions.get(scope) ?? null) : null;
  }

  /** See {@link SandboxApi.activeBodyFor}. */
  @CallSecurity(SandboxApiCallers)
  public activeBodyFor(playerId: string): Avatar | null {
    const scope = scopeByPlayerId.get(playerId);
    if (!scope) return null;
    return sessions.get(scope)?.wireByPlayerId.get(playerId) ?? null;
  }

  /** See {@link SandboxApi.openSession}. */
  @CallSecurity(SandboxApiCallers)
  public openSession(
    scope: string,
    circlePath: string,
    hostPlayerId: string
  ): SandboxSession {
    return openSessionImpl(scope, circlePath, hostPlayerId);
  }

  /** See {@link SandboxApi.closeSession}. */
  @CallSecurity(SandboxApiCallers)
  public async closeSession(scope: string): Promise<void> {
    await closeSessionImpl(scope);
  }

  /** See {@link SandboxApi.enter}. */
  @CallSecurity(SandboxApiCallers)
  public async enter(
    actor: Avatar,
    targetScope?: string
  ): Promise<SandboxSession> {
    return enterImpl(actor, targetScope);
  }

  /** See {@link SandboxApi.exit}. */
  @CallSecurity(SandboxApiCallers)
  public async exit(wireBody: Avatar): Promise<void> {
    return exitImpl(wireBody);
  }

  /** See {@link SandboxApi.seedCopy}. */
  @CallSecurity(SandboxApiCallers)
  public async seedCopy(actor: Avatar, target: Stuff): Promise<Stuff> {
    return seedCopyImpl(actor, target);
  }

  /** See {@link SandboxApi.reconnect}. */
  @CallSecurity(SandboxApiCallers)
  public async reconnect(
    interactive: Interactive,
    playerId: string
  ): Promise<boolean> {
    return reconnectImpl(interactive, playerId);
  }

  /** See {@link SandboxApi.handleWireLinkdead}. */
  @CallSecurity(SandboxApiCallers)
  public handleWireLinkdead(wireBody: Avatar): void {
    handleWireLinkdeadImpl(wireBody);
  }

  /** See {@link SandboxApi.handleWireQuit}. */
  @CallSecurity(SandboxApiCallers)
  public async handleWireQuit(wireBody: Avatar): Promise<void> {
    return handleWireQuitImpl(wireBody);
  }

  /** The circle's entry room (test/inspection surface). @internal */
  @CallSecurity(SandboxApiCallers)
  public entryRoomForScope(scope: string): Stuff | null {
    return sessions.get(scope)?.entryRoom ?? null;
  }


  /**
   * See {@link SandboxApi.runScoped}. The sanctioned root-level scope
   * assignment (this singleton is the frame-mutator): `fn` runs on a
   * fresh root carrying `parcelPath` as circle scope — the four layers
   * contain it; scoped side-effects discard with the circle session,
   * or with the orphan sweep when none is live (run-and-discard).
   */
  @CallSecurity(SandboxApiCallers)
  public async runScoped<T>(
    parcelPath: string,
    fn: () => T | Promise<T>
  ): Promise<T> {
    // ⭐ The root is fresh, but the code running in it is still somebody's:
    // replant who is ACTING (call-security pass D2), so `eval` acts as the
    // wizard who typed it and can claim nobody else.
    const continuation = ExecutionContextApi.captureContinuation();
    return (await ExecutionContextApi.runRootGuarded(
      null,
      'sandbox.runScoped',
      fn,
      'rethrow',
      { acting: { continuation }, circleScope: parcelPath }
    )) as T;
  }

  /**
   * See {@link SandboxApi.runGoverned}. `fn` runs on a fresh root
   * carrying `parcelPath` as the JURISDICTION BOUND (Decision K):
   * writes are real, dispatch outside the extent denies with receipts.
   */
  @CallSecurity(SandboxApiCallers)
  public async runGoverned<T>(
    parcelPath: string,
    fn: () => T | Promise<T>
  ): Promise<T> {
    // ⭐ The root is fresh, but the code running in it is still somebody's:
    // replant who is ACTING (call-security pass D2), so `eval` acts as the
    // wizard who typed it and can claim nobody else.
    const continuation = ExecutionContextApi.captureContinuation();
    return (await ExecutionContextApi.runRootGuarded(
      null,
      'sandbox.runGoverned',
      fn,
      'rethrow',
      { acting: { continuation }, jurisdictionBound: parcelPath }
    )) as T;
  }
}
