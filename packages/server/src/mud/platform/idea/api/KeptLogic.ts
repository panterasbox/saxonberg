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
import { KeptIndex } from '../../../lib/collections/KeptIndex';
import { KeptDeadlines } from '../../../lib/collections/KeptDeadlines';
import type {
  KeptAudit,
  KeptDeclaration,
  KeptEntries,
} from '../../../api/kept';
import KeptRegistryClass, { type Keeper } from '../registry/KeptRegistry';
import { fileURLToPath } from 'url';

const KeptApiCallers = SecurityPolicies.FromModule('/api/kept#KeptApi');

/** The rebuild is also run by the logic itself (a read of a cold keeper). */
const KeptApiOrSelf = SecurityPolicies.AnyOf(KeptApiCallers, SecurityPolicies.SelfOnly);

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
  atS?: number;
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

/** The keys `member` sits under, asked across the circle boundary (D7). */
function keysFor(self: KeptLogic, decl: KeptDeclaration, member: Stuff): readonly string[] {
  const feed = decl.feed;
  if (feed.kind !== 'derived' || member.isDestroyed()) return [];
  return SecurityApi.projectAcross(member, undefined, () => feed.keysOf(member), self);
}

/**
 * The keys a `relation` keeper's IDENTITY sits under: what every live body
 * that answers to it says, together. ⚠ An identity is usually one body's, but
 * the unstamped clones of one row share its path (two guards of a kind), and
 * one of them quitting or leaving is not the other's.
 */
function identityKeys(self: KeptLogic, decl: KeptDeclaration, identity: string, but?: Stuff): readonly string[] {
  const gone = but === undefined ? null : but.stuffId;
  const keys = new Set<string>();
  for (const body of StuffApi.findByIdentityPath<Stuff>(identity)) {
    if (ProxyApi.unwrap(body).stuffId === gone) continue;
    for (const key of keysFor(self, decl, body)) keys.add(key);
  }
  return [...keys];
}

/** Re-evaluate one member of a `derived` keeper. */
function place(self: KeptLogic, k: Keeper, member: Stuff): void {
  const key = memberKey(k.decl, member);
  if (key === null || key === undefined) return;
  k.index!.set(key, k.decl.lifetime === 'live' ? keysFor(self, k.decl, member) : identityKeys(self, k.decl, key as string));
}

/**
 * A keeper's contents worked out afresh from its declaration's entries — the
 * storage's own pairs (a derived member's keys asked of it now), and the live
 * members a written keeper holds. Built aside: a rebuild installs it, an audit
 * compares it.
 */
export interface Fresh {
  /** member → its keys (an index keeper). */
  readonly memberKeys: Array<readonly [unknown, readonly string[]]>;
  /** member → its deadline (a deadlines keeper). */
  readonly memberDeadlines: Array<readonly [unknown, number]>;
  /** key → its value (a values keeper). */
  readonly keyValues: Array<readonly [string, unknown]>;
  readonly held: Stuff[];
}

/** Work a rebuild's entries into the storage `decl` declares. */
function freshFrom(self: KeptLogic, decl: KeptDeclaration, entries: KeptEntries): Fresh {
  const fresh: Fresh = { memberKeys: [], memberDeadlines: [], keyValues: [], held: [] };
  const holds = decl.feed.kind !== 'derived' && decl.lifetime === 'live';
  const seen = new Set<unknown>();
  for (const raw of entries) {
    const e = raw as RawEntry;
    if (decl.storage === 'values') {
      fresh.keyValues.push([String(e.key), e.value]);
      continue;
    }
    if (holds && e.member instanceof Stuff) fresh.held.push(e.member);
    if (decl.storage === 'deadlines') {
      fresh.memberDeadlines.push([e.member, e.atS ?? 0]);
    } else if (decl.feed.kind === 'derived') {
      const member = e.member as Stuff;
      const key = memberKey(decl, member);
      if (key === null || key === undefined || seen.has(key)) continue;
      seen.add(key);
      const keys = decl.lifetime === 'live' ? keysFor(self, decl, member) : identityKeys(self, decl, key as string);
      if (keys.length > 0) fresh.memberKeys.push([key, keys]);
    } else {
      fresh.memberKeys.push([e.member, e.keys ?? ['']]);
    }
  }
  return fresh;
}

/** Install a fresh rebuild in a keeper, then replay what it heard meanwhile. */
function fill(reg: KeptRegistryClass, k: Keeper, fresh: Fresh): void {
  k.index?.replaceWith(fresh.memberKeys);
  k.deadlines?.replaceWith(fresh.memberDeadlines);
  k.values?.replaceWith(fresh.keyValues);
  for (const member of fresh.held) reg.hold(member, k.decl.name);
  k.state = 'ready';
  k.building = null;
  const heard = k.pending.splice(0);
  for (const replay of heard) replay();
}

/** Start a keeper's rebuild: settled now when it is synchronous, else in flight. */
function build(self: KeptLogic, reg: KeptRegistryClass, k: Keeper): Promise<void> | null {
  const out = self.rebuild(k.decl);
  if (!(out instanceof Promise)) {
    fill(reg, k, out);
    return null;
  }
  k.state = 'building';
  const settling = out.then(
    (fresh) => {
      fill(reg, k, fresh);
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
 * The keeper `decl` names, standing — rebuilt now if it is cold (P3: a cold
 * read rebuilds, it never answers empty). An asynchronous rebuild cannot
 * stand for a synchronous read: that throws until `ready` has settled it.
 */
function standing(self: KeptLogic, decl: KeptDeclaration): Keeper {
  const reg = registry();
  const k = reg.keeper(decl);
  if (k.state === 'ready') return k;
  if (k.state === 'cold') {
    // This reader cannot wait: it is told below, and a rebuild it started and
    // nobody awaits reports its own failure (the next read starts another).
    build(self, reg, k)?.catch((err: unknown) => {
      console.error(`KeptApi: '${decl.name}' could not be rebuilt:`, err);
    });
  }
  // `build` settles a synchronous rebuild in place; read the state afresh.
  if ((k.state as Keeper['state']) !== 'ready') {
    throw new Error(
      `KeptApi: '${decl.name}' rebuilds asynchronously and is not ready — ` +
        `await KeptApi.ready() before reading it synchronously`,
    );
  }
  return k;
}

/** The keeper `decl` names once it stands — rebuilt again if what it rests on was written while it was. */
async function stand(self: KeptLogic, decl: KeptDeclaration): Promise<Keeper> {
  for (;;) {
    const reg = registry();
    const k = reg.keeper(decl);
    if (k.state === 'ready') return k;
    await (k.state === 'building' && k.building !== null ? k.building : build(self, reg, k));
  }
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

function needDeadlines(k: Keeper): KeptDeadlines<unknown> {
  if (k.deadlines === null) throw new Error(`KeptApi: '${k.decl.name}' is a ${k.decl.storage} keeper, not deadlines`);
  return k.deadlines;
}

/** A `written` keeper's write; anything else is kept by its feed. */
function assertWritten(decl: KeptDeclaration, op: string): void {
  if (decl.feed.kind !== 'written') {
    throw new Error(`KeptApi.${op}: '${decl.name}' is ${decl.feed.kind}, kept by its feed — never written`);
  }
}

/** Apply one write to a standing keeper. */
function write(reg: KeptRegistryClass, k: Keeper, member: unknown, to: unknown): void {
  const decl = k.decl;
  if (k.index !== null) {
    if (!Array.isArray(to)) throw new Error(`KeptApi.set: '${decl.name}' is an index — give the member's keys`);
    k.index.set(member, to as readonly string[]);
    if (decl.lifetime === 'live' && member instanceof Stuff) {
      if (to.length > 0) reg.hold(member, decl.name);
      else reg.release(member, decl.name);
    }
  } else if (k.deadlines !== null) {
    if (typeof to !== 'number') throw new Error(`KeptApi.set: '${decl.name}' holds deadlines — give game seconds`);
    k.deadlines.set(member, to);
    if (decl.lifetime === 'live' && member instanceof Stuff) reg.hold(member, decl.name);
  } else if (k.values !== null) {
    k.values.put(String(member), to);
  }
}

/** Apply one drop to a standing keeper. */
function unwrite(reg: KeptRegistryClass, k: Keeper, member: unknown): void {
  k.index?.drop(member);
  k.deadlines?.drop(member);
  k.values?.remove(String(member));
  if (member instanceof Stuff) reg.release(member, k.decl.name);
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
  public members(decl: KeptDeclaration, key: string): ReadonlySet<unknown> {
    const k = standing(this, decl);
    const out = needIndex(k).members(key);
    tally(k, out.size);
    return out;
  }

  /** See {@link KeptApi.countOf}. */
  @CallSecurity(KeptApiCallers)
  public countOf(decl: KeptDeclaration, key: string): number {
    const k = standing(this, decl);
    tally(k, 1);
    return needIndex(k).countOf(key);
  }

  /** See {@link KeptApi.has}. */
  @CallSecurity(KeptApiCallers)
  public has(decl: KeptDeclaration, key: string, member: unknown): boolean {
    const k = standing(this, decl);
    tally(k, 1);
    return needIndex(k).has(key, member);
  }

  /** See {@link KeptApi.value}. */
  @CallSecurity(KeptApiCallers)
  public value(decl: KeptDeclaration, key: string): unknown {
    const k = standing(this, decl);
    if (k.values === null) throw new Error(`KeptApi: '${decl.name}' is a ${decl.storage} keeper, not values`);
    tally(k, 1);
    return k.values.get(key);
  }

  /** See {@link KeptApi.earliest}. */
  @CallSecurity(KeptApiCallers)
  public earliest(decl: KeptDeclaration): { member: unknown; atS: number } | null {
    const k = standing(this, decl);
    tally(k, 1);
    return needDeadlines(k).earliest();
  }

  /** See {@link KeptApi.due}. */
  @CallSecurity(KeptApiCallers)
  public due(decl: KeptDeclaration, nowS: number): unknown[] {
    const k = standing(this, decl);
    const out = needDeadlines(k).due(nowS);
    tally(k, out.length);
    return out;
  }

  /** See {@link KeptApi.ready}. */
  @CallSecurity(KeptApiCallers)
  public async ready(decl: KeptDeclaration): Promise<void> {
    await stand(this, decl);
  }

  /** See {@link KeptApi.settled}. */
  @CallSecurity(KeptApiCallers)
  public async settled(decl: KeptDeclaration, key: string): Promise<unknown> {
    const k = await stand(this, decl);
    if (k.values === null) throw new Error(`KeptApi: '${decl.name}' is a ${decl.storage} keeper, not values`);
    tally(k, 1);
    return k.values.get(key);
  }

  /** See {@link KeptApi.set}. */
  @CallSecurity(KeptApiCallers)
  public set(decl: KeptDeclaration, member: unknown, to: unknown): void {
    assertWritten(decl, 'set');
    const reg = registry();
    const k = reg.keeper(decl);
    // Not built: its first read rebuilds from the source this act already changed.
    if (k.state === 'cold') return;
    if (k.state === 'building') {
      k.pending.push(() => write(reg, k, member, to));
      return;
    }
    write(reg, k, member, to);
  }

  /** See {@link KeptApi.drop}. */
  @CallSecurity(KeptApiCallers)
  public drop(decl: KeptDeclaration, member: unknown): void {
    assertWritten(decl, 'drop');
    const reg = registry();
    const k = reg.keeper(decl);
    if (k.state === 'cold') return;
    if (k.state === 'building') {
      k.pending.push(() => unwrite(reg, k, member));
      return;
    }
    unwrite(reg, k, member);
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
    const reg = registry();
    const draws = reg.drawsOn(member);
    const held = reg.heldBy(member);
    if (draws.length === 0 && held === null) return;
    for (const k of draws) {
      if (k.state === 'cold') continue;
      // ⭐ Eviction is not death (D6): an unloaded body whose record stands
      // keeps its relations.
      if (k.decl.lifetime === 'relation' && dormant) continue;
      const key = memberKey(k.decl, member);
      // A relation's identity goes with the last body that answers to it.
      const leave = (): void => {
        const left = k.decl.lifetime === 'live' || key === null ? [] : identityKeys(this, k.decl, key as string, member);
        k.index!.set(key, left);
      };
      if (k.state === 'building') k.pending.push(leave);
      else leave();
    }
    if (held === null) return;
    for (const name of [...held]) {
      const k = reg.keeperNamed(name);
      if (k === null || k.state === 'cold') continue;
      if (k.state === 'building') k.pending.push(() => unwrite(reg, k, member));
      else unwrite(reg, k, member);
    }
  }

  /** See {@link KeptApi.rowWritten}. */
  @CallSecurity(KeptApiCallers)
  public rowWritten(path: string): void {
    registry().staleAt(path);
  }

  /** See {@link KeptApi.audit}. */
  @CallSecurity(KeptApiCallers)
  public async audit(decl: KeptDeclaration): Promise<KeptAudit> {
    const reg = registry();
    const k = reg.keeper(decl);
    if (k.state !== 'ready') {
      if (k.state === 'building' && k.building !== null) await k.building;
      else await build(this, reg, k);
    }
    const fresh = await this.rebuild(decl);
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
    } else if (k.deadlines !== null) {
      kept = k.deadlines.size;
      for (const [member, atS] of fresh.memberDeadlines) {
        recounted += 1;
        const at = k.deadlines.atOf(member);
        if (at !== null) found += 1;
        if (at !== atS) miss(`${label(member)} @${atS}`);
      }
    } else if (k.values !== null) {
      kept = k.values.entries().size;
      for (const [key, value] of fresh.keyValues) {
        recounted += 1;
        const was = k.values.get(key);
        if (was !== undefined) found += 1;
        if (JSON.stringify(was) !== JSON.stringify(value)) miss(key);
      }
    }
    return {
      name: decl.name,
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
  @CallSecurity(KeptApiOrSelf)
  public rebuild(decl: KeptDeclaration): Fresh | Promise<Fresh> {
    const entries = decl.rebuild();
    if (entries instanceof Promise) return entries.then((e) => freshFrom(this, decl, e));
    return freshFrom(this, decl, entries);
  }
}
