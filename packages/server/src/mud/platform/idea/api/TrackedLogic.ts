// TrackedLogic — the hot-reloadable logic singleton behind TrackedApi.
// (Doc comment on the class below so @internal lands on the reflection.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { Stuff } from '../../../lib/stuff/Stuff';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { StuffApi } from '../../../api/stuff';
import { SecurityApi } from '../../../api/security';
import { ProxyApi } from '../../../api/proxy';
import { HotReloadApi } from '../../../api/hot-reload';
import { SecurityError } from '../../../lib/security/errors';
import { TrackedIndex } from '../../../lib/collections/TrackedIndex';
import {
  TrackedApi,
  type TrackedAudit,
  type TrackedDeclaration,
  type TrackedEntries,
} from '../../../api/tracked';
import TrackedRegistryClass, { type Tracker } from '../registry/TrackedRegistry';
import { fileURLToPath } from 'url';

const TrackedApiCallers = SecurityPolicies.FromModule('/api/tracked#TrackedApi');

const REGISTRY_PATH = '/platform/idea/registry/TrackedRegistry';
const REGISTRY_CLASS_FILE = fileURLToPath(
  new URL('../registry/TrackedRegistry', import.meta.url)
);

/** The registry — every tracker's storage. Created on first use (no boot entry). */
function registry(): TrackedRegistryClass {
  return StuffApi.singletonSync(
    REGISTRY_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(REGISTRY_CLASS_FILE, 'default') as
        | typeof TrackedRegistryClass
        | null) ?? TrackedRegistryClass)()
  );
}

/** One raw entry of a rebuild, read by the storage it fills. */
interface RawEntry {
  member?: unknown;
  keys?: readonly string[];
  key?: string;
  value?: unknown;
}

/**
 * What a member is held as: a live tracker holds the member; a `relation`
 * tracker its identity path, read on the RAW target (the funnel that forgets
 * it runs after it is marked destroyed, when a proxied call is inert).
 */
function memberKey(decl: TrackedDeclaration, member: Stuff): unknown {
  if (decl.lifetime === 'live') return member;
  return ProxyApi.unwrap(member).getIdentityPath();
}

/**
 * What a tracked value says, for the recount. ⚠ Not its two dates: a document
 * with none in the store is stamped with the moment it was read, so two reads
 * of one row never matched (found by the soak's first recount).
 */
function told(value: unknown): string {
  return JSON.stringify(value, (key, x: unknown) => (key === 'createdAt' || key === 'updatedAt' ? undefined : x)) ?? '';
}

/**
 * ⭐ Run one of a tracker's own functions as whoever owns it (D207): a kernel
 * declaration's as this layer, a pack's as the class that declared it — so a
 * pack's rebuild reaches what the pack reaches, and nothing of the layer's.
 */
function asOwner<T>(k: Tracker, fn: 'rebuild' | 'keysOf', run: () => T): T {
  return k.runsAs === null ? run() : TrackedApi.asDeclarer(k.runsAs, fn, run);
}

/** The keys `member` sits under, asked across the circle boundary (D7). */
function keysFor(self: TrackedLogic, k: Tracker, member: Stuff): readonly string[] {
  const feed = k.decl.feed;
  if (feed.kind !== 'derived' || member.isDestroyed()) return [];
  return SecurityApi.projectAcross(member, undefined, () => asOwner(k, 'keysOf', () => feed.keysOf(member)), self);
}

/**
 * The keys a `relation` tracker's IDENTITY sits under: what every live body
 * that answers to it says, together. ⚠ An identity is usually one body's, but
 * the unstamped clones of one row share its path (two guards of a kind), and
 * one of them quitting or leaving is not the other's.
 */
function identityKeys(self: TrackedLogic, k: Tracker, identity: string, but?: Stuff): readonly string[] {
  const gone = but === undefined ? null : but.stuffId;
  const keys = new Set<string>();
  for (const body of StuffApi.findByIdentityPath<Stuff>(identity)) {
    if (ProxyApi.unwrap(body).stuffId === gone) continue;
    for (const key of keysFor(self, k, body)) keys.add(key);
  }
  return [...keys];
}

/** Re-evaluate one member of a `derived` tracker. */
function place(self: TrackedLogic, k: Tracker, member: Stuff): void {
  const key = memberKey(k.decl, member);
  if (key === null || key === undefined) return;
  k.index!.set(key, k.decl.lifetime === 'live' ? keysFor(self, k, member) : identityKeys(self, k, key as string));
}

/**
 * A tracker's contents worked out afresh from its declaration's entries — the
 * storage's own pairs (a derived member's keys asked of it now). Built aside: a
 * rebuild installs it, an audit compares it.
 */
export interface Fresh {
  /** member → its keys (an index tracker). */
  readonly memberKeys: Array<readonly [unknown, readonly string[]]>;
  /** The members the rule gives no key: a derived tracker does not hold them. */
  readonly keyless: unknown[];
  /** key → its value (a values tracker). */
  readonly keyValues: Array<readonly [string, unknown]>;
}

/** Work a rebuild's entries into the storage the tracker declares. */
function freshFrom(self: TrackedLogic, k: Tracker, entries: TrackedEntries): Fresh {
  const decl = k.decl;
  const fresh: Fresh = { memberKeys: [], keyless: [], keyValues: [] };
  const seen = new Set<unknown>();
  for (const raw of entries) {
    const e = raw as RawEntry;
    if (decl.storage === 'values') {
      fresh.keyValues.push([String(e.key), e.value]);
      continue;
    }
    if (decl.feed.kind === 'derived') {
      const member = e.member as Stuff;
      const key = memberKey(decl, member);
      if (key === null || key === undefined || seen.has(key)) continue;
      seen.add(key);
      const keys = decl.lifetime === 'live' ? keysFor(self, k, member) : identityKeys(self, k, key as string);
      if (keys.length > 0) fresh.memberKeys.push([key, keys]);
      else fresh.keyless.push(key);
    } else {
      fresh.memberKeys.push([named(decl, e.member), e.keys ?? ['']]);
    }
  }
  return fresh;
}

/**
 * What a `written` or `rows` index holds: a path, an id, a number. ⚠ Never a
 * live object — nothing would take it out when it unloads; a `derived` tracker
 * is what holds those.
 */
function named(decl: TrackedDeclaration, member: unknown): unknown {
  if (member instanceof Stuff) {
    throw new Error(`TrackedApi: '${decl.name}' is ${decl.feed.kind}, so it holds paths and ids — a live object is a derived tracker's`);
  }
  return member;
}

/** Install a fresh rebuild in a tracker, then replay what it heard meanwhile. */
function fill(k: Tracker, fresh: Fresh): void {
  k.index?.replaceWith(fresh.memberKeys);
  k.values?.replaceWith(fresh.keyValues);
  k.state = 'ready';
  k.building = null;
  const heard = k.pending.splice(0);
  for (const replay of heard) replay();
}

/**
 * ⭐ A reloaded owner's rule, applied to whom its tracker already holds (sweep-2
 * D239). A `live` one goes cold and rebuilds on this read. A `relation` may not:
 * it alone remembers somebody unloaded, who cannot be asked again. Whoever is
 * here is keyed by the new rule, and whoever is not stays as they were left.
 */
function rekeyed(self: TrackedLogic, k: Tracker): void {
  if (k.state === 'ready' && k.decl.lifetime === 'live') k.state = 'cold';
  if (k.state === 'ready') {
    const fresh = self.rebuild(k);
    if (fresh instanceof Promise) throw new Error(`TrackedApi: '${k.decl.name}' is a relation, so its rebuild answers at once`);
    for (const [member, keys] of fresh.memberKeys) k.index!.set(member, keys);
    for (const member of fresh.keyless) k.index!.drop(member);
  }
  k.rekey = false;
}

/** Start a tracker's rebuild: settled now when it is synchronous, else in flight. */
function build(self: TrackedLogic, reg: TrackedRegistryClass, k: Tracker): Promise<void> | null {
  const out = self.rebuild(k);
  if (!(out instanceof Promise)) {
    fill(k, out);
    return null;
  }
  k.state = 'building';
  const settling = out.then(
    (fresh) => {
      fill(k, fresh);
      reg.stoodFromRecords(k.decl.name);
    },
    (err: unknown) => {
      k.state = 'cold';
      k.building = null;
      k.pending.splice(0);
      throw err;
    },
  );
  k.building = settling;
  return settling;
}

/**
 * ⭐⭐ The tracker of the declaration `caller` presents, once ITS OWN `readers`
 * or `writers` have admitted them (D2, D207). The policy asked is the one the
 * tracker's owner enrolled, never the one in the caller's hand: a declaration
 * made up with a tracker's name and `readers` that say yes is refused at the
 * registry, which knows a tracker by the class that declares it.
 */
function admitted(self: TrackedLogic, op: string, side: 'readers' | 'writers', decl: TrackedDeclaration, caller: unknown): Tracker {
  const k = registry().tracker(decl, caller);
  if (k.rekey) rekeyed(self, k);
  if (k.decl[side]?.allows(caller, self, op, [k.decl]) !== true) {
    throw new SecurityError(`Policy TrackedDeclaration.${side} denied TrackedApi.${op}() of '${k.decl.name}'`, {
      methodName: op,
      policyName: `TrackedDeclaration.${side}`,
    });
  }
  return k;
}

/**
 * `k`, standing — rebuilt now if it is cold (P3: a cold read rebuilds, it never
 * answers empty). An asynchronous rebuild cannot stand for a synchronous read:
 * that throws until `ready` has settled it.
 */
function standing(self: TrackedLogic, k: Tracker): Tracker {
  if (k.state === 'ready') return k;
  if (k.state === 'cold') {
    // This reader cannot wait: it is told below, and a rebuild it started and
    // nobody awaits reports its own failure (the next read starts another).
    build(self, registry(), k)?.catch((err: unknown) => {
      console.error(`TrackedApi: '${k.decl.name}' could not be rebuilt:`, err);
    });
  }
  // `build` settles a synchronous rebuild in place; read the state afresh.
  if ((k.state as Tracker['state']) !== 'ready') {
    throw new Error(
      `TrackedApi: '${k.decl.name}' rebuilds asynchronously and is not ready — ` +
        `await TrackedApi.ready() before reading it synchronously`,
    );
  }
  return k;
}

/** How many times {@link stand} goes round before it answers with what it last read. */
const MOST_ROUNDS = 6;

/**
 * `k` once it stands — rebuilt again if what it rests on was written while it
 * was. ⚠ Not for ever (sweep-2 D215): while rows land faster than they are read,
 * the last round's answer is handed over as it is. It was read whole after the
 * caller asked, so it is no older than their question; the tracker stays cold,
 * and the next to ask reads again.
 */
async function stand(self: TrackedLogic, k: Tracker): Promise<Tracker> {
  for (let round = 0; k.state !== 'ready' && round < MOST_ROUNDS; round++) {
    await (k.state === 'building' && k.building !== null ? k.building : build(self, registry(), k));
  }
  return k;
}

/** Count one read and the size of its answer. */
function tally(k: Tracker, returned: number): void {
  k.reads.calls += 1;
  if (returned > k.reads.maxReturned) k.reads.maxReturned = returned;
}

function needIndex(k: Tracker): TrackedIndex<unknown> {
  if (k.index === null) throw new Error(`TrackedApi: '${k.decl.name}' is a ${k.decl.storage} tracker, not an index`);
  return k.index;
}

/** A `written` tracker's write; anything else is kept current by its feed. */
function assertWritten(decl: TrackedDeclaration, op: string): void {
  if (decl.feed.kind !== 'written') {
    throw new Error(`TrackedApi.${op}: '${decl.name}' is ${decl.feed.kind}, kept by its feed — never written`);
  }
}

/** Apply one write to a standing tracker. */
function write(k: Tracker, member: unknown, to: unknown): void {
  const decl = k.decl;
  if (k.index !== null) {
    if (!Array.isArray(to)) throw new Error(`TrackedApi.set: '${decl.name}' is an index — give the member's keys`);
    k.index.set(named(decl, member), to as readonly string[]);
  } else if (k.values !== null) {
    k.values.put(String(member), to);
  }
}

/** Apply one drop to a standing tracker. */
function unwrite(k: Tracker, member: unknown): void {
  k.index?.drop(member);
  k.values?.remove(String(member));
}

/** How an audit names an entry. */
function label(member: unknown): string {
  if (member instanceof Stuff) return `${member.stuffId} ${ProxyApi.unwrap(member).getTemplatePath() ?? ''}`.trim();
  return String(member);
}

/**
 * TrackedLogic — the hot-reloadable logic singleton behind {@link TrackedApi}
 * (the tracked-collection layer, `docs/subsystems/tracked-collections.md`).
 *
 * Lives at `/platform/idea/api/tracked`. Stateless by construction: every
 * tracker's storage is on `TrackedRegistry`, so `dest` on this singleton keeps
 * every answer (D3). It decides — which trackers a change reaches, a member's
 * keys, when a cold tracker rebuilds — and works the storage the registry
 * holds.
 *
 * @internal
 */
@Unshadowable
export class TrackedLogic extends ApiLogic {
  /** See {@link TrackedApi.members}. */
  @CallSecurity(TrackedApiCallers)
  public members(caller: unknown, decl: TrackedDeclaration, key: string): ReadonlySet<unknown> {
    const k = standing(this, admitted(this, 'members', 'readers', decl, caller));
    const out = needIndex(k).members(key);
    tally(k, out.size);
    return out;
  }

  /** See {@link TrackedApi.countOf}. */
  @CallSecurity(TrackedApiCallers)
  public countOf(caller: unknown, decl: TrackedDeclaration, key: string): number {
    const k = standing(this, admitted(this, 'countOf', 'readers', decl, caller));
    tally(k, 1);
    return needIndex(k).countOf(key);
  }

  /** See {@link TrackedApi.has}. */
  @CallSecurity(TrackedApiCallers)
  public has(caller: unknown, decl: TrackedDeclaration, key: string, member: unknown): boolean {
    const k = standing(this, admitted(this, 'has', 'readers', decl, caller));
    tally(k, 1);
    return needIndex(k).has(key, member);
  }

  /** See {@link TrackedApi.value}. */
  @CallSecurity(TrackedApiCallers)
  public value(caller: unknown, decl: TrackedDeclaration, key: string): unknown {
    const k = standing(this, admitted(this, 'value', 'readers', decl, caller));
    if (k.values === null) throw new Error(`TrackedApi: '${k.decl.name}' is a ${k.decl.storage} tracker, not values`);
    tally(k, 1);
    return k.values.get(key);
  }

  /** See {@link TrackedApi.ready}. */
  @CallSecurity(TrackedApiCallers)
  public async ready(caller: unknown, decl: TrackedDeclaration): Promise<void> {
    await stand(this, admitted(this, 'ready', 'readers', decl, caller));
  }

  /** See {@link TrackedApi.settled}. */
  @CallSecurity(TrackedApiCallers)
  public async settled(caller: unknown, decl: TrackedDeclaration, key: string): Promise<unknown> {
    const k = await stand(this, admitted(this, 'settled', 'readers', decl, caller));
    if (k.values === null) throw new Error(`TrackedApi: '${k.decl.name}' is a ${k.decl.storage} tracker, not values`);
    tally(k, 1);
    return k.values.get(key);
  }

  /** See {@link TrackedApi.set}. */
  @CallSecurity(TrackedApiCallers)
  public set(caller: unknown, decl: TrackedDeclaration, member: unknown, to: unknown): void {
    const k = admitted(this, 'set', 'writers', decl, caller);
    assertWritten(k.decl, 'set');
    // Not built: its first read rebuilds from the source this act already changed.
    if (k.state === 'cold') return;
    if (k.state === 'building') {
      k.pending.push(() => write(k, member, to));
      return;
    }
    write(k, member, to);
  }

  /** See {@link TrackedApi.drop}. */
  @CallSecurity(TrackedApiCallers)
  public drop(caller: unknown, decl: TrackedDeclaration, member: unknown): void {
    const k = admitted(this, 'drop', 'writers', decl, caller);
    assertWritten(k.decl, 'drop');
    if (k.state === 'cold') return;
    if (k.state === 'building') {
      k.pending.push(() => unwrite(k, member));
      return;
    }
    unwrite(k, member);
  }

  /**
   * See {@link TrackedApi.touch}. ⭐ The hot path: one registry lookup for a
   * class no declaration draws from, and nothing else. (Not named `touch`:
   * `Stuff.touch()` is residency's recency mark, which every dispatch calls.)
   */
  @CallSecurity(TrackedApiCallers)
  public report(member: Stuff): void {
    const draws = registry().drawsOn(member);
    if (draws.length === 0) return;
    // A raw target and its proxy are one member: hold the registered proxy.
    const live = (StuffApi.findById(member.stuffId) as Stuff | undefined) ?? member;
    for (const k of draws) {
      if (k.state === 'cold') continue;
      if (k.state === 'building') {
        k.pending.push(() => place(this, k, live));
        continue;
      }
      place(this, k, live);
    }
  }

  /** See {@link TrackedApi.forget}. */
  @CallSecurity(TrackedApiCallers)
  public forget(member: Stuff, dormant: boolean): void {
    const draws = registry().drawsOn(member);
    for (const k of draws) {
      if (k.state === 'cold') continue;
      // ⭐ Eviction is not death (D6): an unloaded body whose record stands
      // keeps its relations.
      if (k.decl.lifetime === 'relation' && dormant) continue;
      const key = memberKey(k.decl, member);
      // A relation's identity goes with the last body that answers to it.
      const leave = (): void => {
        const left = k.decl.lifetime === 'live' || key === null ? [] : identityKeys(this, k, key as string, member);
        k.index!.set(key, left);
      };
      if (k.state === 'building') k.pending.push(leave);
      else leave();
    }
  }

  /** See {@link TrackedApi.rowWritten}. */
  @CallSecurity(TrackedApiCallers)
  public rowWritten(path: string): void {
    registry().staleAt(path);
  }

  /** See {@link TrackedApi.kindWritten}. */
  @CallSecurity(TrackedApiCallers)
  public kindWritten(kind: string): void {
    registry().staleOfKind(kind);
  }

  /** See {@link TrackedApi.recordsTaken}. */
  @CallSecurity(TrackedApiCallers)
  public recordsTaken(): void {
    registry().staleRelations();
  }

  /** See {@link TrackedApi.auditNamed}. */
  @CallSecurity(TrackedApiCallers)
  public async auditNamed(name: string): Promise<TrackedAudit | null> {
    const k = registry().trackerNamed(name);
    if (k === null) return null;
    if (k.state !== 'ready') {
      if (k.state === 'building' && k.building !== null) await k.building;
      else await build(this, registry(), k);
    }
    const fresh = await this.rebuild(k);
    const missing: string[] = [];
    const miss = (what: string): void => {
      if (missing.length < 20) missing.push(what);
    };
    let recounted = 0;
    let found = 0;
    let tracked = 0;
    if (k.index !== null) {
      tracked = k.index.size;
      for (const [member, keys] of fresh.memberKeys) {
        recounted += 1;
        if (k.index.holds(member)) found += 1;
        const held = new Set(k.index.keysOf(member));
        if (held.size !== new Set(keys).size || keys.some((x) => !held.has(x))) {
          miss(`${label(member)} [${keys.join(', ')}]`);
        }
      }
    } else if (k.values !== null) {
      tracked = k.values.entries().size;
      for (const [key, value] of fresh.keyValues) {
        recounted += 1;
        const was = k.values.get(key);
        if (was !== undefined) found += 1;
        if (told(was) !== told(value)) miss(key);
      }
    }
    return {
      name: k.decl.name,
      tracked,
      recounted,
      missing,
      extra: tracked - found,
      reads: { calls: k.reads.calls, maxReturned: k.reads.maxReturned },
    };
  }

  /**
   * ⭐ A tracker's contents, worked out afresh: the declaration's one
   * sanctioned full walk, and every derived member's keys asked of it now.
   * Run as this method so a walk over the registry is admitted by name
   * (`RegistryWideReaders`: `/platform/idea/api/tracked#rebuild`) — an
   * asynchronous walk keeps this frame across its awaits.
   */
  @CallSecurity(SecurityPolicies.SelfOnly)
  public rebuild(k: Tracker): Fresh | Promise<Fresh> {
    const entries = asOwner(k, 'rebuild', () => k.decl.rebuild());
    if (entries instanceof Promise) return entries.then((e) => freshFrom(this, k, e));
    return freshFrom(this, k, entries);
  }
}
