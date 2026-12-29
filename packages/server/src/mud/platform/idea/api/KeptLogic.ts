// KeptLogic — the hot-reloadable logic singleton behind KeptApi.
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
import { KeptIndex } from '../../../lib/collections/KeptIndex';
import {
  KeptApi,
  type KeptAudit,
  type KeptDeclaration,
  type KeptEntries,
} from '../../../api/kept';
import KeptRegistryClass, { type Keeper } from '../registry/KeptRegistry';
import { fileURLToPath } from 'url';

const KeptApiCallers = SecurityPolicies.FromModule('/api/kept#KeptApi');

const REGISTRY_PATH = '/platform/idea/registry/KeptRegistry';
const REGISTRY_CLASS_FILE = fileURLToPath(
  new URL('../registry/KeptRegistry', import.meta.url)
);

/** The registry — every keeper's storage. Created on first use (no boot entry). */
function registry(): KeptRegistryClass {
  return StuffApi.singletonSync(
    REGISTRY_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(REGISTRY_CLASS_FILE, 'default') as
        | typeof KeptRegistryClass
        | null) ?? KeptRegistryClass)()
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
 * What a member is held as: a live keeper holds the member; a `relation`
 * keeper its identity path, read on the RAW target (the funnel that forgets
 * it runs after it is marked destroyed, when a proxied call is inert).
 */
function memberKey(decl: KeptDeclaration, member: Stuff): unknown {
  if (decl.lifetime === 'live') return member;
  return ProxyApi.unwrap(member).getIdentityPath();
}

/**
 * What a kept value says, for the recount. ⚠ Not its two dates: a document
 * with none in the store is stamped with the moment it was read, so two reads
 * of one row never matched (found by the soak's first recount).
 */
function told(value: unknown): string {
  return JSON.stringify(value, (key, x: unknown) => (key === 'createdAt' || key === 'updatedAt' ? undefined : x)) ?? '';
}

/**
 * ⭐ Run one of a keeper's own functions as whoever owns it (D207): a kernel
 * declaration's as this layer, a pack's as the class that declared it — so a
 * pack's rebuild reaches what the pack reaches, and nothing of the layer's.
 */
function asOwner<T>(k: Keeper, fn: 'rebuild' | 'keysOf', run: () => T): T {
  return k.runsAs === null ? run() : KeptApi.asDeclarer(k.runsAs, fn, run);
}

/** The keys `member` sits under, asked across the circle boundary (D7). */
function keysFor(self: KeptLogic, k: Keeper, member: Stuff): readonly string[] {
  const feed = k.decl.feed;
  if (feed.kind !== 'derived' || member.isDestroyed()) return [];
  return SecurityApi.projectAcross(member, undefined, () => asOwner(k, 'keysOf', () => feed.keysOf(member)), self);
}

/**
 * The keys a `relation` keeper's IDENTITY sits under: what every live body
 * that answers to it says, together. ⚠ An identity is usually one body's, but
 * the unstamped clones of one row share its path (two guards of a kind), and
 * one of them quitting or leaving is not the other's.
 */
function identityKeys(self: KeptLogic, k: Keeper, identity: string, but?: Stuff): readonly string[] {
  const gone = but === undefined ? null : but.stuffId;
  const keys = new Set<string>();
  for (const body of StuffApi.findByIdentityPath<Stuff>(identity)) {
    if (ProxyApi.unwrap(body).stuffId === gone) continue;
    for (const key of keysFor(self, k, body)) keys.add(key);
  }
  return [...keys];
}

/** Re-evaluate one member of a `derived` keeper. */
function place(self: KeptLogic, k: Keeper, member: Stuff): void {
  const key = memberKey(k.decl, member);
  if (key === null || key === undefined) return;
  k.index!.set(key, k.decl.lifetime === 'live' ? keysFor(self, k, member) : identityKeys(self, k, key as string));
}

/**
 * A keeper's contents worked out afresh from its declaration's entries — the
 * storage's own pairs (a derived member's keys asked of it now). Built aside: a
 * rebuild installs it, an audit compares it.
 */
export interface Fresh {
  /** member → its keys (an index keeper). */
  readonly memberKeys: Array<readonly [unknown, readonly string[]]>;
  /** key → its value (a values keeper). */
  readonly keyValues: Array<readonly [string, unknown]>;
}

/** Work a rebuild's entries into the storage the keeper declares. */
function freshFrom(self: KeptLogic, k: Keeper, entries: KeptEntries): Fresh {
  const decl = k.decl;
  const fresh: Fresh = { memberKeys: [], keyValues: [] };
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
    } else {
      fresh.memberKeys.push([named(decl, e.member), e.keys ?? ['']]);
    }
  }
  return fresh;
}

/**
 * What a `written` or `rows` index holds: a path, an id, a number. ⚠ Never a
 * live object — nothing would take it out when it unloads; a `derived` keeper
 * is what holds those.
 */
function named(decl: KeptDeclaration, member: unknown): unknown {
  if (member instanceof Stuff) {
    throw new Error(`KeptApi: '${decl.name}' is ${decl.feed.kind}, so it holds paths and ids — a live object is a derived keeper's`);
  }
  return member;
}

/** Install a fresh rebuild in a keeper, then replay what it heard meanwhile. */
function fill(k: Keeper, fresh: Fresh): void {
  k.index?.replaceWith(fresh.memberKeys);
  k.values?.replaceWith(fresh.keyValues);
  k.state = 'ready';
  k.building = null;
  const heard = k.pending.splice(0);
  for (const replay of heard) replay();
}

/** Start a keeper's rebuild: settled now when it is synchronous, else in flight. */
function build(self: KeptLogic, reg: KeptRegistryClass, k: Keeper): Promise<void> | null {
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
 * ⭐⭐ The keeper of the declaration `caller` presents, once ITS OWN `readers`
 * or `writers` have admitted them (D2, D207). The policy asked is the one the
 * keeper's owner enrolled, never the one in the caller's hand: a declaration
 * made up with a keeper's name and `readers` that say yes is refused at the
 * registry, which knows a keeper by the class that declares it.
 */
function admitted(self: KeptLogic, op: string, side: 'readers' | 'writers', decl: KeptDeclaration, caller: unknown): Keeper {
  const k = registry().keeper(decl, caller);
  if (k.decl[side]?.allows(caller, self, op, [k.decl]) !== true) {
    throw new SecurityError(`Policy KeptDeclaration.${side} denied KeptApi.${op}() of '${k.decl.name}'`, {
      methodName: op,
      policyName: `KeptDeclaration.${side}`,
    });
  }
  return k;
}

/**
 * `k`, standing — rebuilt now if it is cold (P3: a cold read rebuilds, it never
 * answers empty). An asynchronous rebuild cannot stand for a synchronous read:
 * that throws until `ready` has settled it.
 */
function standing(self: KeptLogic, k: Keeper): Keeper {
  if (k.state === 'ready') return k;
  if (k.state === 'cold') {
    // This reader cannot wait: it is told below, and a rebuild it started and
    // nobody awaits reports its own failure (the next read starts another).
    build(self, registry(), k)?.catch((err: unknown) => {
      console.error(`KeptApi: '${k.decl.name}' could not be rebuilt:`, err);
    });
  }
  // `build` settles a synchronous rebuild in place; read the state afresh.
  if ((k.state as Keeper['state']) !== 'ready') {
    throw new Error(
      `KeptApi: '${k.decl.name}' rebuilds asynchronously and is not ready — ` +
        `await KeptApi.ready() before reading it synchronously`,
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
 * caller asked, so it is no older than their question; the keeper stays cold,
 * and the next to ask reads again.
 */
async function stand(self: KeptLogic, k: Keeper): Promise<Keeper> {
  for (let round = 0; k.state !== 'ready' && round < MOST_ROUNDS; round++) {
    await (k.state === 'building' && k.building !== null ? k.building : build(self, registry(), k));
  }
  return k;
}

/** Count one read and the size of its answer. */
function tally(k: Keeper, returned: number): void {
  k.reads.calls += 1;
  if (returned > k.reads.maxReturned) k.reads.maxReturned = returned;
}

function needIndex(k: Keeper): KeptIndex<unknown> {
  if (k.index === null) throw new Error(`KeptApi: '${k.decl.name}' is a ${k.decl.storage} keeper, not an index`);
  return k.index;
}

/** A `written` keeper's write; anything else is kept by its feed. */
function assertWritten(decl: KeptDeclaration, op: string): void {
  if (decl.feed.kind !== 'written') {
    throw new Error(`KeptApi.${op}: '${decl.name}' is ${decl.feed.kind}, kept by its feed — never written`);
  }
}

/** Apply one write to a standing keeper. */
function write(k: Keeper, member: unknown, to: unknown): void {
  const decl = k.decl;
  if (k.index !== null) {
    if (!Array.isArray(to)) throw new Error(`KeptApi.set: '${decl.name}' is an index — give the member's keys`);
    k.index.set(named(decl, member), to as readonly string[]);
  } else if (k.values !== null) {
    k.values.put(String(member), to);
  }
}

/** Apply one drop to a standing keeper. */
function unwrite(k: Keeper, member: unknown): void {
  k.index?.drop(member);
  k.values?.remove(String(member));
}

/** How an audit names an entry. */
function label(member: unknown): string {
  if (member instanceof Stuff) return `${member.stuffId} ${ProxyApi.unwrap(member).getTemplatePath() ?? ''}`.trim();
  return String(member);
}

/**
 * KeptLogic — the hot-reloadable logic singleton behind {@link KeptApi}
 * (the kept-collection layer, `docs/subsystems/kept-collections.md`).
 *
 * Lives at `/platform/idea/api/kept`. Stateless by construction: every
 * keeper's storage is on `KeptRegistry`, so `dest` on this singleton keeps
 * every answer (D3). It decides — which keepers a change reaches, a member's
 * keys, when a cold keeper rebuilds — and works the storage the registry
 * holds.
 *
 * @internal
 */
@Unshadowable
export class KeptLogic extends ApiLogic {
  /** See {@link KeptApi.members}. */
  @CallSecurity(KeptApiCallers)
  public members(caller: unknown, decl: KeptDeclaration, key: string): ReadonlySet<unknown> {
    const k = standing(this, admitted(this, 'members', 'readers', decl, caller));
    const out = needIndex(k).members(key);
    tally(k, out.size);
    return out;
  }

  /** See {@link KeptApi.countOf}. */
  @CallSecurity(KeptApiCallers)
  public countOf(caller: unknown, decl: KeptDeclaration, key: string): number {
    const k = standing(this, admitted(this, 'countOf', 'readers', decl, caller));
    tally(k, 1);
    return needIndex(k).countOf(key);
  }

  /** See {@link KeptApi.has}. */
  @CallSecurity(KeptApiCallers)
  public has(caller: unknown, decl: KeptDeclaration, key: string, member: unknown): boolean {
    const k = standing(this, admitted(this, 'has', 'readers', decl, caller));
    tally(k, 1);
    return needIndex(k).has(key, member);
  }

  /** See {@link KeptApi.value}. */
  @CallSecurity(KeptApiCallers)
  public value(caller: unknown, decl: KeptDeclaration, key: string): unknown {
    const k = standing(this, admitted(this, 'value', 'readers', decl, caller));
    if (k.values === null) throw new Error(`KeptApi: '${k.decl.name}' is a ${k.decl.storage} keeper, not values`);
    tally(k, 1);
    return k.values.get(key);
  }

  /** See {@link KeptApi.ready}. */
  @CallSecurity(KeptApiCallers)
  public async ready(caller: unknown, decl: KeptDeclaration): Promise<void> {
    await stand(this, admitted(this, 'ready', 'readers', decl, caller));
  }

  /** See {@link KeptApi.settled}. */
  @CallSecurity(KeptApiCallers)
  public async settled(caller: unknown, decl: KeptDeclaration, key: string): Promise<unknown> {
    const k = await stand(this, admitted(this, 'settled', 'readers', decl, caller));
    if (k.values === null) throw new Error(`KeptApi: '${k.decl.name}' is a ${k.decl.storage} keeper, not values`);
    tally(k, 1);
    return k.values.get(key);
  }

  /** See {@link KeptApi.set}. */
  @CallSecurity(KeptApiCallers)
  public set(caller: unknown, decl: KeptDeclaration, member: unknown, to: unknown): void {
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

  /** See {@link KeptApi.drop}. */
  @CallSecurity(KeptApiCallers)
  public drop(caller: unknown, decl: KeptDeclaration, member: unknown): void {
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
   * See {@link KeptApi.touch}. ⭐ The hot path: one registry lookup for a
   * class no declaration draws from, and nothing else. (Not named `touch`:
   * `Stuff.touch()` is residency's recency mark, which every dispatch calls.)
   */
  @CallSecurity(KeptApiCallers)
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

  /** See {@link KeptApi.forget}. */
  @CallSecurity(KeptApiCallers)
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

  /** See {@link KeptApi.rowWritten}. */
  @CallSecurity(KeptApiCallers)
  public rowWritten(path: string): void {
    registry().staleAt(path);
  }

  /** See {@link KeptApi.kindWritten}. */
  @CallSecurity(KeptApiCallers)
  public kindWritten(kind: string): void {
    registry().staleOfKind(kind);
  }

  /** See {@link KeptApi.recordsTaken}. */
  @CallSecurity(KeptApiCallers)
  public recordsTaken(): void {
    registry().staleRelations();
  }

  /** See {@link KeptApi.auditNamed}. */
  @CallSecurity(KeptApiCallers)
  public async auditNamed(name: string): Promise<KeptAudit | null> {
    const k = registry().keeperNamed(name);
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
    let kept = 0;
    if (k.index !== null) {
      kept = k.index.size;
      for (const [member, keys] of fresh.memberKeys) {
        recounted += 1;
        if (k.index.holds(member)) found += 1;
        const held = new Set(k.index.keysOf(member));
        if (held.size !== new Set(keys).size || keys.some((x) => !held.has(x))) {
          miss(`${label(member)} [${keys.join(', ')}]`);
        }
      }
    } else if (k.values !== null) {
      kept = k.values.entries().size;
      for (const [key, value] of fresh.keyValues) {
        recounted += 1;
        const was = k.values.get(key);
        if (was !== undefined) found += 1;
        if (told(was) !== told(value)) miss(key);
      }
    }
    return {
      name: k.decl.name,
      kept,
      recounted,
      missing,
      extra: kept - found,
      reads: { calls: k.reads.calls, maxReturned: k.reads.maxReturned },
    };
  }

  /**
   * ⭐ A keeper's contents, worked out afresh: the declaration's one
   * sanctioned full walk, and every derived member's keys asked of it now.
   * Run as this method so a walk over the registry is admitted by name
   * (`RegistryWideReaders`: `/platform/idea/api/kept#rebuild`) — an
   * asynchronous walk keeps this frame across its awaits.
   */
  @CallSecurity(SecurityPolicies.SelfOnly)
  public rebuild(k: Keeper): Fresh | Promise<Fresh> {
    const entries = asOwner(k, 'rebuild', () => k.decl.rebuild());
    if (entries instanceof Promise) return entries.then((e) => freshFrom(this, k, e));
    return freshFrom(this, k, entries);
  }
}
