/**
 * WorldClockApi — ⭐ **what fires, and in what order** (sweep-2 K12).
 *
 * The clock used to walk every schedule in the world to find what was due.
 * It keeps a heap by deadline and an index by host, tag and circle now, and
 * everything timed in the game stands on the order it fires in. So the walk
 * it replaced is written out here ({@link OldWalk}), and both are put
 * through the same thousand random acts: one-shot, repeating, bounded and
 * coalescing schedules, equal deadlines, cancels by every key, a host out of
 * the story and back, callbacks that arm and cancel others while they run,
 * game jumps, slow ticks and jumps of the wall clock. The two logs must be
 * the same, line for line.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { WorldClockApi } from '../../../api/worldclock';
import { EventApi } from '../../../api/event';
import { ExecutionContextApi } from '../../../api/execution-context';
import { StuffApi } from '../../../api/stuff';
import { ShadowApi } from '../../../api/shadow';
import { ContainmentLogic } from '../../../platform/idea/api/ContainmentLogic';
import EventRegistry from '../../../platform/idea/registry/EventRegistry';
import { Quantity } from '../../quantity';
import { makeStuff } from '../../security/__tests__/test-setup';
import { ContainableMixin } from '../../spatial/Containable';
import { Idea } from '../../stuff/Idea';
import { Stuff } from '../../stuff/Stuff';

const EPSILON_S = 1e-9;

interface Arm {
  name: string;
  /** Seconds until the first fire. */
  inS: number;
  everyS: number | null;
  runs: number | null;
  coalesce: boolean;
  host: number | null;
  tag: string | null;
  scope: string | null;
}

/** What both clocks can be asked to do. */
interface Clock {
  arm(a: Arm, cb: (count: number) => void): void;
  cancel(name: string): void;
  cancelByHost(host: number): number;
  cancelByTag(tag: string, host: number | null): number;
  cancelByScope(scope: string): number;
  rebase(host: number, byS: number): number;
  /** Who is out of the story. */
  away(host: number, out: boolean): void;
  /** Real time passes (fires what is due at the end). */
  tick(s: number): void;
  /** The game clock jumps. */
  jump(s: number): void;
  now(): number;
}

interface OldSchedule {
  arm: Arm;
  nextS: number | null;
  left: number | null;
  count: number;
  cb: (count: number) => void;
  suspended: boolean;
}

/** The shipped walk, as it stood before the heap: a list in the order of registration. */
class OldWalk implements Clock {
  private list = new Map<string, OldSchedule>();
  private out = new Set<number>();
  private t = 0;

  now(): number {
    return this.t;
  }
  arm(a: Arm, cb: (count: number) => void): void {
    this.list.set(a.name, { arm: a, nextS: this.t + a.inS, left: a.runs, count: 0, cb, suspended: false });
  }
  cancel(name: string): void {
    const s = this.list.get(name);
    if (s === undefined) return;
    s.nextS = null;
    this.list.delete(name);
  }
  private cancelWhere(match: (s: OldSchedule) => boolean): number {
    let n = 0;
    for (const s of [...this.list.values()]) {
      if (!match(s)) continue;
      this.cancel(s.arm.name);
      n++;
    }
    return n;
  }
  cancelByHost(host: number): number {
    return this.cancelWhere((s) => s.arm.host === host);
  }
  cancelByTag(tag: string, host: number | null): number {
    return this.cancelWhere((s) => s.arm.tag === tag && (host === null || s.arm.host === host));
  }
  cancelByScope(scope: string): number {
    return this.cancelWhere((s) => s.arm.scope === scope);
  }
  rebase(host: number, byS: number): number {
    let n = 0;
    for (const s of this.list.values()) {
      if (s.arm.host !== host || s.nextS === null) continue;
      if (byS > 0) s.nextS += byS;
      s.suspended = false;
      n++;
    }
    return n;
  }
  away(host: number, out: boolean): void {
    if (out) this.out.add(host);
    else this.out.delete(host);
  }
  tick(s: number): void {
    this.jump(s);
  }
  jump(s: number): void {
    this.t += s;
    const deadline = this.t + EPSILON_S;
    while ([...this.list.values()].some((x) => x.nextS !== null && x.nextS <= deadline && !x.suspended)) {
      this.beat(deadline);
    }
  }
  private beat(deadline: number): void {
    const due = [...this.list.values()]
      .filter((s) => s.nextS !== null && s.nextS <= deadline && !s.suspended)
      .sort((a, b) => a.nextS! - b.nextS!);
    for (const s of due) {
      if (this.list.get(s.arm.name) !== s || s.nextS === null) continue;
      if (s.arm.host !== null && this.out.has(s.arm.host)) {
        s.suspended = true;
        continue;
      }
      if (s.arm.everyS === null) {
        s.cb(++s.count);
        if (this.list.get(s.arm.name) === s) this.cancel(s.arm.name);
        continue;
      }
      if (s.arm.coalesce && s.left === null) {
        const behind = Math.floor((deadline - s.nextS) / s.arm.everyS);
        if (behind > 0) s.nextS += behind * s.arm.everyS;
      }
      do {
        s.cb(++s.count);
        if (this.list.get(s.arm.name) !== s) break;
        if (s.left !== null && --s.left <= 0) {
          this.cancel(s.arm.name);
          break;
        }
        s.nextS = s.nextS! + s.arm.everyS;
      } while (s.nextS <= deadline && this.list.get(s.arm.name) === s);
    }
  }
}

/** A thing that can be out of the story because the test says so. */
class Host extends ContainableMixin(Idea) {
  public outOfStory = false;
  public override awayFromStorySinceS(): number {
    return this.outOfStory ? 1 : 0;
  }
  public setOutOfStory(out: boolean): void {
    this.outOfStory = out;
  }
}

/** The clock that ships. */
class Shipped implements Clock {
  private handles = new Map<string, { cancel(): void }>();
  constructor(private readonly hosts: Host[]) {}

  now(): number {
    return WorldClockApi.getNow().rawValue();
  }
  arm(a: Arm, cb: (count: number) => void): void {
    const opts = {
      ...(a.host !== null ? { host: this.hosts[a.host]! } : {}),
      ...(a.tag !== null ? { tag: a.tag } : {}),
      coalesce: a.coalesce,
      ...(a.runs !== null ? { runs: a.runs } : {}),
    };
    const make = (): void => {
      const fire = (h: { fireCount: number }): void => cb(h.fireCount);
      const h =
        a.everyS === null
          ? WorldClockApi.after(Quantity.of(a.inS, 's'), fire, opts)
          : WorldClockApi.every(Quantity.of(a.everyS, 's'), fire, opts);
      this.handles.set(a.name, h);
    };
    ExecutionContextApi.runRoot(WorldClockApi, 'arm', make, {
      acting: { system: 'test' },
      circleScope: a.scope ?? undefined,
    });
  }
  cancel(name: string): void {
    this.handles.get(name)?.cancel();
  }
  cancelByHost(host: number): number {
    return WorldClockApi.cancelByHost(this.hosts[host]!);
  }
  cancelByTag(tag: string, host: number | null): number {
    return WorldClockApi.cancelByTag(tag, host === null ? undefined : this.hosts[host]!);
  }
  cancelByScope(scope: string): number {
    return WorldClockApi.cancelAllForScope(scope);
  }
  rebase(host: number, byS: number): number {
    // The one caller there is: a move that brings a body back into the story.
    let n = 0;
    ExecutionContextApi.runRoot(ContainmentLogic, 'move', () => void (n = WorldClockApi.rebaseHost(this.hosts[host]!, byS)), {
      acting: { system: 'test' },
    });
    return n;
  }
  away(host: number, out: boolean): void {
    this.hosts[host]!.setOutOfStory(out);
  }
  tick(s: number): void {
    WorldClockApi._advanceForTesting(s * 1000);
  }
  jump(s: number): void {
    WorldClockApi.advance(Quantity.of(s, 's'));
  }
}

function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const HOSTS = 4;
const TAGS = ['beat', 'due', 'tide'];
const SCOPES = ['/home/one', '/home/two'];

/** One seeded life of a clock; what happened, in order. */
function live(clock: Clock, seed: number, acts: number): string[] {
  const log: string[] = [];
  const r = random(seed);
  const pick = (n: number, from: () => number = r): number => Math.floor(from() * n);
  let made = 0;

  const arm = (from: () => number, depth: number): void => {
    const name = `s${made++}`;
    const repeats = from() < 0.5;
    // Whole seconds from a small range: most deadlines are somebody else's too.
    const everyS = repeats ? 1 + pick(12, from) : null;
    const a: Arm = {
      name,
      inS: everyS ?? pick(20, from),
      everyS,
      runs: repeats && from() < 0.3 ? 1 + pick(4, from) : null,
      coalesce: repeats && from() < 0.3,
      host: from() < 0.6 ? pick(HOSTS, from) : null,
      tag: from() < 0.6 ? TAGS[pick(TAGS.length, from)]! : null,
      scope: from() < 0.25 ? SCOPES[pick(SCOPES.length, from)]! : null,
    };
    clock.arm(a, (count) => {
      log.push(`${name}#${count}`);
      // What a callback does depends on who it is, never on a stream the
      // two clocks could read at different points.
      const own = random(seed * 31 + Number(name.slice(1)) * 7919 + count);
      own();
      if (depth < 3 && own() < 0.15) arm(own, depth + 1);
      if (own() < 0.06) clock.cancel(`s${pick(made, own)}`);
      if (own() < 0.03) log.push(`tag-${clock.cancelByTag(TAGS[pick(3, own)]!, null)}`);
      if (own() < 0.04) log.push(`rebase-${clock.rebase(pick(HOSTS, own), pick(9, own))}`);
    });
  };

  for (let i = 0; i < acts; i++) {
    const what = r();
    if (what < 0.45) arm(r, 0);
    else if (what < 0.55) clock.cancel(`s${pick(Math.max(1, made))}`);
    else if (what < 0.58) log.push(`host-${clock.cancelByHost(pick(HOSTS))}`);
    else if (what < 0.61) {
      const host = r() < 0.5 ? pick(HOSTS) : null;
      log.push(`tag-${clock.cancelByTag(TAGS[pick(3)]!, host)}`);
    } else if (what < 0.63) log.push(`scope-${clock.cancelByScope(SCOPES[pick(2)]!)}`);
    else if (what < 0.68) clock.away(pick(HOSTS), true);
    else if (what < 0.75) {
      const host = pick(HOSTS);
      clock.away(host, false);
      log.push(`back-${clock.rebase(host, pick(15))}`);
    } else if (what < 0.92) clock.tick(pick(6));
    else clock.jump(1 + pick(60));
    log.push(`t${clock.now()}`);
  }
  return log;
}

describe('WorldClockApi — the order of what fires (sweep-2 K12)', () => {
  let hosts: Host[];

  beforeEach(async () => {
    WorldClockApi._resetForTesting();
    WorldClockApi.setScale(1);
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
    EventApi._clearAllForTesting();
    const reg = await StuffApi.create(() => {
      const e = new EventRegistry();
      Stuff._stampTemplatePath(e, '/platform/idea/registry/EventRegistry');
      return e;
    });
    EventApi._setRegistryForTesting(reg);
    hosts = Array.from({ length: HOSTS }, () => makeStuff(() => new Host()));
  });

  afterEach(() => {
    WorldClockApi._resetForTesting();
    EventApi._clearAllForTesting();
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8])('fires what the walk fired, in its order (seed %i)', (seed) => {
    const was = live(new OldWalk(), seed, 400);
    const is = live(new Shipped(hosts), seed, 400);
    expect(was.filter((l) => l.startsWith('s')).length).toBeGreaterThan(500);
    expect(is.length).toBe(was.length);
    expect(is.findIndex((line, i) => line !== was[i])).toBe(-1);
  });

  it('two due at one second fire in the order they were registered, however they were timed', () => {
    const log: string[] = [];
    const say = (who: string) => (): void => void log.push(who);
    WorldClockApi.every(Quantity.of(5, 's'), say('five'));
    WorldClockApi.every(Quantity.of(10, 's'), say('ten'));
    WorldClockApi.after(Quantity.of(20, 's'), say('once'));
    WorldClockApi._advanceForTesting(15_000);
    log.length = 0;
    WorldClockApi._advanceForTesting(5_000);
    expect(log).toEqual(['five', 'ten', 'once']);
  });

  it('a jump of the wall clock fires nothing and moves no deadline', () => {
    let fired = 0;
    const h = WorldClockApi.after(Quantity.of(5, 's'), () => fired++);
    WorldClockApi.advanceWall(3_600_000);
    expect(fired).toBe(0);
    expect(h.nextFireAt?.rawValue()).toBe(5);
    WorldClockApi._advanceForTesting(5_000);
    expect(fired).toBe(1);
  });
});
