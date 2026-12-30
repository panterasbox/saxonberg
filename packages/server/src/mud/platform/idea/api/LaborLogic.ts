// LaborLogic — the hot-reloadable logic singleton behind StandingApi's play log.
// (Doc comment on the class below so @internal lands on the reflection.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { EventApi } from '../../../api/event';
import { CommandDispatchedEvent } from '../../../lib/events/CommandDispatchedEvent';
import LaborEvent from '../../../lib/standing/LaborEvent';
import type { LaborAct } from '../../../lib/standing/LaborEvent';
import { PersistApi } from '../../../api/persist';
import { AppApi } from '../../../api/app';
import { WorldClockApi } from '../../../api/worldclock';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import { MixinApi } from '../../../api/mixin';
import { PlayerApi } from '../../../api/player';
import { Stuff } from '../../../lib/stuff/Stuff';
import { ExecutionContextApi, OMNI_SCOPE } from '../../../api/execution-context';
import type { PlayClaim, PresenceKind, PresenceNote } from '../../../api/execution-context';
import type { BucketUse } from '../../../api/standing';

/** The boot home that claims the lock: the `LaborStandings` singleton. */
const LaborBootCallers = SecurityPolicies.FromTemplate('/platform/idea/standings/LaborStandings');
/** The play log's door: the standing Api (the sink, the flushes, the close's reads). */
const StandingCallers = SecurityPolicies.FromModule('/api/standing#StandingApi');

/** One act's facts in an open bucket: indexes into the bucket's paths and clauses. */
interface OpenAct {
  place?: number;
  things: Set<number>;
  texts: Set<number>;
  clauses: Set<number>;
}

/** An account's open bucket (in memory until a flush writes it). */
interface OpenBucket {
  account: string;
  /** The opening instant, epoch ms — the row's key. */
  start: number;
  /** When it closes, epoch ms. */
  end: number;
  seconds: number;
  actors: Set<string>;
  paths: string[];
  pathIndex: Map<string, number>;
  clauses: string[];
  clauseIndex: Map<string, number>;
  acts: Map<string, OpenAct>;
  /** The row this bucket is kept as, once a flush has found or made it. */
  row: LaborEvent | null;
}


/** The play log's state — the open buckets, by account; where a rolled account's next bucket may start. */
interface PlayLog {
  open: Map<string, OpenBucket>;
  floor: Map<string, number>;
}

/** Every write to the log, one at a time (a flush reads, merges and saves). */
let queue: Promise<unknown> = Promise.resolve();

function serially<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

/** The bucket's length (Standing Act S.1), in seconds — or null: absent law, nothing is kept (D4). */
function bucketSeconds(): number | null {
  try {
    const n = Number(AppApi.setting(AppSettingKeys.laborBucketSeconds));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    // @quiet settings not warmed (a unit test, pre-boot): no law read, nothing kept
    return null;
  }
}

/** The account a playing body is one of (`account:<id>`), and its identity — or null: a guest, an NPC. */
function accountOfBody(actor: unknown): { key: string; identity: string } | null {
  if (!(actor instanceof Stuff) || !MixinApi.isPersona(actor)) return null;
  const playerId = actor.getPlayerId();
  if (!playerId) return null;
  const user = PlayerApi.findAvatarByPlayerId(playerId)?.getUser();
  if (!user || user.anonymous || !user._id) return null;
  return { key: `account:${String(user._id)}`, identity: actor.getIdentityPath() ?? '' };
}

function openBucket(account: string, start: number, end: number, seconds: number): OpenBucket {
  return {
    account,
    start,
    end,
    seconds,
    actors: new Set(),
    paths: [],
    pathIndex: new Map(),
    clauses: [],
    clauseIndex: new Map(),
    acts: new Map(),
    row: null,
  };
}

/** The index of `key` in a bucket's list, added if new. */
function indexIn(list: string[], index: Map<string, number>, key: string): number {
  let i = index.get(key);
  if (i === undefined) {
    i = list.length;
    list.push(key);
    index.set(key, i);
  }
  return i;
}

/**
 * Note one fact into `account`'s open bucket — rolling it first when its
 * time is up (the old one is flushed; the next opens on the bucket grid,
 * never before where a roll left the account).
 */
function noteInto(log: PlayLog, who: { key: string; identity: string }, act: string, kind: PresenceKind, key: string): void {
  const seconds = bucketSeconds();
  if (seconds === null) return;
  const now = WorldClockApi.wallNowMs();
  let b = log.open.get(who.key);
  if (b && now >= b.end) {
    log.open.delete(who.key);
    void flushOne(b).catch((err: unknown) => console.error('[labor] a rolled bucket was not kept', err));
    b = undefined;
  }
  if (!b) {
    const len = seconds * 1000;
    const grid = Math.floor(now / len) * len;
    const start = Math.max(grid, log.floor.get(who.key) ?? 0);
    b = openBucket(who.key, start, grid + len, seconds);
    log.open.set(who.key, b);
  }
  if (who.identity) b.actors.add(who.identity);
  let a = b.acts.get(act);
  if (!a) {
    a = { things: new Set(), texts: new Set(), clauses: new Set() };
    b.acts.set(act, a);
  }
  if (kind === 'clause') {
    a.clauses.add(indexIn(b.clauses, b.clauseIndex, key));
    return;
  }
  const i = indexIn(b.paths, b.pathIndex, key);
  if (kind === 'place') a.place ??= i;
  else if (kind === 'thing') a.things.add(i);
  else a.texts.add(i);
}

/** A kept row's facts taken into an open bucket (a bucket kept before a restart or a sign-out). */
function absorb(b: OpenBucket, row: LaborEvent): void {
  for (const actor of row.actors ?? []) b.actors.add(actor);
  const paths = (row.paths ?? []).map((p) => indexIn(b.paths, b.pathIndex, p));
  const clauses = (row.clauses ?? []).map((c) => indexIn(b.clauses, b.clauseIndex, c));
  (row.acts ?? []).forEach((act, n) => {
    const at = (i: number): number | undefined => paths[i];
    b.acts.set(`kept:${row.bucket}:${n}`, {
      ...(act.place !== undefined && at(act.place) !== undefined ? { place: at(act.place) } : {}),
      things: new Set(act.things.map(at).filter((i): i is number => i !== undefined)),
      texts: new Set(act.texts.map(at).filter((i): i is number => i !== undefined)),
      clauses: new Set(act.clauses.map((i) => clauses[i]).filter((i): i is number => i !== undefined)),
    });
  });
}

/** Keep one bucket as its row (inside the one writer): merged with the row already kept, if any. */
async function flushOne(b: OpenBucket): Promise<void> {
  if (b.acts.size === 0 || !PersistApi.isConnected()) return;
  await serially(async () => {
    if (b.row === null) {
      const kept = (await LaborEvent.find<LaborEvent>({ account: b.account, bucket: b.start }, { limit: 1 }))[0] ?? null;
      if (kept) absorb(b, kept);
      b.row = kept ?? new LaborEvent();
    }
    const row = b.row;
    row.account = b.account;
    row.bucket = b.start;
    row.seconds = b.seconds;
    row.actors = [...b.actors];
    row.paths = [...b.paths];
    row.clauses = [...b.clauses];
    row.acts = [...b.acts.values()].map(
      (a): LaborAct => ({
        ...(a.place !== undefined ? { place: a.place } : {}),
        things: [...a.things],
        texts: [...a.texts],
        clauses: [...a.clauses],
      }),
    );
    await row.save();
  });
}

/**
 * ⭐ The provisional meter (Standing Act A.4, standing plan D9) over one
 * kept bucket: each path's part of the bucket is how many of its acts
 * touched it, over the sum of every path's count. A bucket whose acts
 * touched nothing has no parts. And each act's bindings of law, as it ran
 * them (draw as developer weighs them). Pure — the same rows give the same
 * parts.
 */
function usesOf(row: LaborEvent): BucketUse {
  const counts = new Map<number, number>();
  for (const act of row.acts ?? []) {
    const touched = new Set<number>([...act.things, ...act.texts]);
    if (act.place !== undefined) touched.add(act.place);
    for (const i of touched) counts.set(i, (counts.get(i) ?? 0) + 1);
  }
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  const paths: BucketUse['paths'] = [];
  if (total > 0) {
    for (const [i, n] of counts) {
      const path = row.paths[i];
      if (path) paths.push({ path, share: n / total });
    }
  }
  // Each act's bindings of law, by key — what draw as developer reads (D9).
  const runs: string[][] = [];
  for (const act of row.acts ?? []) {
    const ran = (act.clauses ?? []).map((i) => row.clauses?.[i]).filter((k): k is string => !!k);
    if (ran.length > 0) runs.push([...new Set(ran)]);
  }
  return { account: row.account, bucket: row.bucket, paths, runs };
}

/**
 * LaborLogic — the logic singleton behind the play log (`labor_events`), at
 * `/platform/idea/api/labor`.
 *
 * ⭐ It holds, per ACCOUNT, the open play bucket (standing plan D8): what
 * each act of the account's characters touched, noted through the root
 * sink (`StandingApi` installs it; `ExecutionContextApi.notePresence`
 * feeds it). A bucket is kept as one `LaborEvent` row — the raw facts —
 * when it rolls, when a character of the account signs out, at the week's
 * close and at a graceful shutdown. The week's draw reads those rows
 * through the provisional meter (`weekUses`). It also keeps
 * `CommandDispatchedEvent`'s receive lock (floor D35).
 *
 * @internal
 */
@Unshadowable
export class LaborLogic extends ApiLogic {
  /** The open buckets. Instance state: a reloaded singleton starts empty (what it held was flushed or is lost). */
  private log: PlayLog = { open: new Map(), floor: new Map() };

  /**
   * ⭐ Keep `CommandDispatchedEvent`'s receive side locked (floor D35; moved
   * here from the retired `ConsumerLogic`, standing plan § Retired). The
   * event fires on every player command — private ones too — and one
   * subscriber needs it: a settling ship counts the acts of the people
   * aboard her. So this class holds the claim (it does not listen) so no
   * other class can take the event, and the ship is admitted once her class
   * is loaded — a DYNAMIC import, because a static one pulls her module
   * graph (her warren) in mid-evaluation of the warren base. Called at
   * `LaborStandings.warm`; idempotent, and a hot reload re-asserts with the
   * reloaded class.
   */
  @CallSecurity(LaborBootCallers)
  public lockDispatchEvent(): void {
    EventApi.restrictSubscribe(CommandDispatchedEvent.KIND, LaborLogic);
    void import('../Ship')
      .then(({ default: Ship }) => EventApi.restrictSubscribe(CommandDispatchedEvent.KIND, LaborLogic, Ship))
      .catch((err) => console.warn('the settling-ship subscriber was not allowed:', err));
  }

  /**
   * ⭐ The root sink's answer (standing plan D6): the note an act's facts go
   * through, into its account's open bucket — or null: a guest, an NPC, a
   * world with no bucket in law, or work inside a circle. Called once per
   * marked root.
   *
   * ⭐ A circle's play is not the field's: `labor_events` refuses a circle's
   * writes (its schema doc), and a bucket is kept later, from the field,
   * where nothing would refuse it. So the scope is asked first — before the
   * account, which is the body of record's to answer and stands across the
   * boundary (#378: that read was refused, and every command in a circle
   * with it).
   */
  @CallSecurity(StandingCallers)
  public played(play: PlayClaim): PresenceNote | null {
    const scope = ExecutionContextApi.getCircleScope();
    if (scope !== null && scope !== OMNI_SCOPE) return null;
    if (bucketSeconds() === null) return null;
    const who = accountOfBody(play.actor);
    if (!who) return null;
    const log = this.log;
    const act = play.act ?? `act:${Date.now()}:${Math.random()}`;
    return (kind, key) => noteInto(log, who, act, kind, key);
  }

  /**
   * Keep every open bucket now. `end` ends them too — those opening before
   * it close where they stand, so play after it opens a fresh bucket (the
   * week's close, a test world's roll). Answers how many buckets it kept.
   */
  @CallSecurity(StandingCallers)
  public async flush(end?: number): Promise<number> {
    const now = WorldClockApi.wallNowMs();
    const kept: OpenBucket[] = [];
    for (const [account, b] of [...this.log.open]) {
      if (end !== undefined && b.start < end) {
        this.log.open.delete(account);
        this.log.floor.set(account, Math.min(now, end));
      }
      if (b.acts.size > 0) kept.push(b);
    }
    for (const b of kept) await flushOne(b);
    return kept.length;
  }

  /** A character signed out: keep its account's open bucket and let it go (the next play reopens it). */
  @CallSecurity(StandingCallers)
  public async signedOut(identity: string): Promise<void> {
    for (const [account, b] of [...this.log.open]) {
      if (!b.actors.has(identity)) continue;
      this.log.open.delete(account);
      await flushOne(b);
    }
  }

  /**
   * ⭐ One week's play, read through the provisional meter: every bucket
   * kept opening in `[startMs, endMs)`, each as its paths' parts (D9).
   */
  @CallSecurity(StandingCallers)
  public async weekUses(startMs: number, endMs: number): Promise<BucketUse[]> {
    if (!PersistApi.isConnected()) return [];
    const rows = await LaborEvent.find<LaborEvent>({ bucket: { $gte: startMs, $lt: endMs } }, { sort: { bucket: 1 } });
    return rows.map(usesOf).filter((u) => u.paths.length > 0 || u.runs.length > 0);
  }

  /** The earliest bucket kept (epoch ms), or null — the oldest week a missed close could owe. */
  @CallSecurity(StandingCallers)
  public async earliestBucket(): Promise<number | null> {
    if (!PersistApi.isConnected()) return null;
    const rows = await LaborEvent.find<LaborEvent>({}, { sort: { bucket: 1 }, limit: 1 });
    return rows[0]?.bucket ?? null;
  }
}
