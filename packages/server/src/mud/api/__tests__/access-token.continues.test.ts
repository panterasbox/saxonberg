/**
 * Token work re-admits at each deferred step (cms D9). Work an access
 * token began — a scheduled callback, a world-clock step (where a
 * coroutine and a `do` script resume), an engagement's completion — asks
 * `AccessTokenApi.continues` before it runs: revoked or expired, the step
 * does not run, the character is told the `Stopped:` row ONCE, and the
 * step's own handle is cancelled; barred, it stops with no new line
 * (ruling 13). A hand's continuation takes the synchronous path it always
 * took.
 *
 * The token's record is a stored document faked at `accessTokenAt`; the
 * rows that word the line are asserted by code and facts (`wordReason`).
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { AbortReason } from '@saxonberg/types';
import { AccessTokenApi } from '../access-token';
import { DocumentApi } from '../document';
import { ModerationApi } from '../moderation';
import { CommandApi } from '../command';
import { ExecutionContextApi, type ContinuationClaim } from '../execution-context';
import { ScheduleApi } from '../schedule';
import { WorldClockApi } from '../worldclock';
import { SchedulerApi } from '../scheduler';
import { StuffApi } from '../stuff';
import { Quantity } from '../../lib/quantity';
import { Refusal } from '../../lib/errors';
import { User } from '../../lib/identity/User';
import { StoredDocument } from '../../lib/document/StoredDocument';
import { AccessToken, type AgentMark, type AccessTokenRecord } from '../../lib/identity/AccessToken';
import { EngagedMixin, type Engaged, type EngagementSlot } from '../../lib/activity/Engaged';
import { SensorMixin } from '../../lib/message/Sensor';
import { Idea } from '../../lib/stuff/Idea';
import type { Stuff } from '../../lib/stuff/Stuff';
import { makeStuff } from '../../lib/security/__tests__/test-setup';

const ID = 'f'.repeat(64);
const NAME = 'deploy-bot';

class Body extends SensorMixin(EngagedMixin(Idea)) {}

let record: AccessTokenRecord;
let told: Array<{ code: string; facts: Readonly<Record<string, unknown>> }>;
let reads: number;
let barred: Refusal | null;

function tokenDoc(): StoredDocument {
  const doc = new StoredDocument();
  doc.path = `/platform/access-tokens/${ID}`;
  doc.kind = 'access-token';
  doc.data = { ...record } as unknown as Record<string, unknown>;
  return doc;
}

function mark(): AgentMark {
  return new AccessToken(ID, { ...record }).toMark();
}

/** Run `fn` as `body`, through the token — the root the backend plants. */
function asToken<T>(body: Stuff, fn: () => T): T {
  return ExecutionContextApi.runRoot(null, 'test.token', fn, { acting: { actor: body, agent: mark() } });
}

/** Run `fn` as `body` by hand. */
function byHand<T>(body: Stuff, fn: () => T): T {
  return ExecutionContextApi.runRoot(null, 'test.hand', fn, { acting: { actor: body } });
}

/** Let the async steps (the token read, the dynamic import) settle. */
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 10));
}

const revoke = (): void => {
  record = { ...record, revokedAt: Date.now() };
};

beforeEach(() => {
  const now = Date.now();
  record = {
    playerId: 'alice',
    userId: 'u-1',
    name: NAME,
    scopes: ['read', 'run'],
    extent: null,
    issuedAt: now,
    expiresAt: now + 86_400_000,
    lastUsedAt: null,
    revokedAt: null,
  };
  told = [];
  reads = 0;
  barred = null;
  vi.spyOn(DocumentApi, 'accessTokenAt').mockImplementation(async () => {
    reads++;
    return tokenDoc();
  });
  vi.spyOn(DocumentApi, 'stampAccessToken').mockResolvedValue(true);
  vi.spyOn(User, 'findById').mockResolvedValue({ playerIds: ['alice'] } as unknown as User);
  vi.spyOn(ModerationApi, 'entryRefusal').mockImplementation(async () => barred);
  vi.spyOn(CommandApi, 'wordReason').mockImplementation(async (code, facts) => {
    told.push({ code, facts });
    return null;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  StuffApi.clearAll();
});

describe('AccessTokenApi.continues — its gate', () => {
  it('is the three funnels\' alone: a direct call is refused', async () => {
    const body = makeStuff(() => new Body());
    const claim = asToken(body, () => ExecutionContextApi.captureContinuation()) as ContinuationClaim;
    expect(() => byHand(body, () => AccessTokenApi.continues(claim))).toThrow(/denied AccessTokenApi\.continues/);
  });
});

describe('a scheduled callback (ScheduleApi)', () => {
  it('runs while the token stands; after revoke it stops, tells the line once, and cancels its handle', async () => {
    const body = makeStuff(() => new Body());
    const fired = vi.fn();
    asToken(body, () => ScheduleApi.recurring(20, fired));
    await settle();
    const before = fired.mock.calls.length;
    expect(before).toBeGreaterThan(0);
    revoke();
    await settle();
    await settle();
    const readsAfter = reads;
    await settle();
    expect(fired.mock.calls.length).toBe(before);
    expect(told).toEqual([{ code: 'token-stopped-revoked', facts: { name: NAME } }]);
    // The handle is cancelled: no recurrence asks again.
    expect(reads).toBe(readsAfter);
  });

  it('after expiry it stops and tells the expired line, with the date as the door tells it', async () => {
    record = { ...record, expiresAt: Date.now() + 15 };
    const body = makeStuff(() => new Body());
    const fired = vi.fn();
    asToken(body, () => ScheduleApi.schedule(40, fired));
    await settle();
    expect(fired).not.toHaveBeenCalled();
    expect(told).toEqual([
      { code: 'token-stopped-expired', facts: { name: NAME, date: new AccessToken(ID, record).expiryDate() } },
    ]);
  });

  it('a banned owner\'s step stops with no new line (ruling 13)', async () => {
    barred = new Refusal('moderation-banned', {});
    const body = makeStuff(() => new Body());
    const fired = vi.fn();
    asToken(body, () => ScheduleApi.schedule(10, fired));
    await settle();
    expect(fired).not.toHaveBeenCalled();
    expect(told).toEqual([]);
  });

  it('a hand\'s callbacks take the synchronous path: two same-tick schedules fire in arming order', () => {
    vi.useFakeTimers();
    const body = makeStuff(() => new Body());
    const order: string[] = [];
    byHand(body, () => {
      ScheduleApi.schedule(10, () => order.push('first'));
      ScheduleApi.schedule(10, () => order.push('second'));
    });
    vi.advanceTimersByTime(10);
    // Synchronously, with no await between the timer and the callbacks.
    expect(order).toEqual(['first', 'second']);
    expect(reads).toBe(0);
  });
});

describe('a world-clock step (a coroutine\'s and a `do` script\'s resume)', () => {
  beforeEach(() => {
    WorldClockApi._resetForTesting();
    WorldClockApi.setScale(1);
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
  });

  it('a recurring step stops after revoke, tells the line once, and cancels its schedule', async () => {
    const body = makeStuff(() => new Body());
    const stepped = vi.fn();
    const handle = asToken(body, () => WorldClockApi.every(Quantity.of(1, 's'), stepped));
    WorldClockApi._advanceForTesting(1000);
    await settle();
    expect(stepped).toHaveBeenCalledTimes(1);
    revoke();
    WorldClockApi._advanceForTesting(1000);
    await settle();
    WorldClockApi._advanceForTesting(1000);
    await settle();
    expect(stepped).toHaveBeenCalledTimes(1);
    expect(told).toEqual([{ code: 'token-stopped-revoked', facts: { name: NAME } }]);
    expect(handle.nextFireAt).toBeNull();
  });

  it('after expiry a waiting step stops with the expired line', async () => {
    record = { ...record, expiresAt: Date.now() - 1 };
    const body = makeStuff(() => new Body());
    const stepped = vi.fn();
    asToken(body, () => WorldClockApi.after(Quantity.of(1, 's'), stepped));
    WorldClockApi._advanceForTesting(1000);
    await settle();
    expect(stepped).not.toHaveBeenCalled();
    expect(told.map((t) => t.code)).toEqual(['token-stopped-expired']);
  });
});

describe('an engagement (SchedulerApi)', () => {
  const noop = (): void => undefined;

  class Work {
    engagementId = '';
    readonly type = 'test-durative';
    readonly startedAt = WorldClockApi.getNow().rawValue() * 1000;
    readonly slots: ReadonlySet<EngagementSlot> = new Set(['body']);
    readonly interruptibleBy: ReadonlySet<AbortReason> = new Set();
    readonly cancelable = true;
    readonly duration = 1000;
    readonly replaceableBy: readonly string[] = [];
    constructor(
      readonly actor: Stuff & Engaged,
      private readonly done: () => void,
      private readonly aborted: (reason: AbortReason) => void,
    ) {}
    onStart(): void {
      noop();
    }
    onComplete(): void {
      this.done();
    }
    onAbort(reason: AbortReason): void {
      this.aborted(reason);
    }
    getHost(): Stuff | null {
      return null;
    }
  }

  beforeEach(() => {
    WorldClockApi._resetForTesting();
    WorldClockApi.setScale(1);
    SchedulerApi._clearAllForTesting();
  });
  afterEach(() => {
    SchedulerApi._clearAllForTesting();
    WorldClockApi._resetForTesting();
  });

  it('after revoke its completion does not land: it ends, tells the line once, and frees the body', async () => {
    const body = makeStuff(() => new Body());
    const done = vi.fn();
    const aborted = vi.fn();
    asToken(body, () => SchedulerApi.start(new Work(body as unknown as Stuff & Engaged, done, aborted)));
    revoke();
    WorldClockApi._advanceForTesting(1000);
    await settle();
    expect(done).not.toHaveBeenCalled();
    expect(aborted).toHaveBeenCalledWith('preconditions-changed');
    expect(told).toEqual([{ code: 'token-stopped-revoked', facts: { name: NAME } }]);
    expect(body.getEngagementBySlot('body')).toBeUndefined();
  });

  it('while the token stands it completes as a hand\'s would', async () => {
    const body = makeStuff(() => new Body());
    const done = vi.fn();
    asToken(body, () => SchedulerApi.start(new Work(body as unknown as Stuff & Engaged, done, noop)));
    WorldClockApi._advanceForTesting(1000);
    await settle();
    expect(done).toHaveBeenCalledTimes(1);
    expect(told).toEqual([]);
  });
});
