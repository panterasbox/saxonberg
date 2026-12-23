/**
 * Engine tests for BehavedMixin + the path-resolved brain seam. Uses
 * fixture "probe" brains (which log fires to globalThis) on minimal
 * hand-built hosts, so the engine's wiring / cadence / presence-gating /
 * per-fire re-resolve / witness dispatch / slot contention are exercised
 * without a full Character clone.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import type { MessageFrame } from '@saxonberg/types';
import { makeStuff } from '../../security/__tests__/test-setup';
import { Idea } from '../../stuff/Idea';
import { ContainerMixin } from '../../spatial/Container';
import { ContainableMixin } from '../../spatial/Containable';
import { SensorMixin } from '../../message/Sensor';
import { EngagedMixin } from '../../activity/Engaged';
import type { Engagement } from '../../../api/scheduler';
import { SchedulerApi } from '../../../api/scheduler';
import { ScheduleApi } from '../../../api/schedule';
import { AppApi } from '../../../api/app';
import { StuffApi } from '../../../api/stuff';
import { ContainmentApi } from '../../../api/containment';
import { BehavedMixin } from '../Behaved';
import { ProxyApi } from '../../../api/proxy';
import { TestHarnessApi } from '../../../api/test-harness';
import { ExecutionContextApi } from '../../../api/execution-context';
import { HasInteractiveMixin } from '../../connection/HasInteractive';

const PROBE = '/lib/behavior/__tests__/fixtures/probe';
const GUARDED = '/lib/behavior/__tests__/fixtures/probe-guarded';

class TestRoom extends ContainerMixin(Idea) {}
class TestNPC extends BehavedMixin(
  EngagedMixin(SensorMixin(ContainableMixin(Idea)))
) {}
class TestPlayer extends HasInteractiveMixin(SensorMixin(ContainableMixin(Idea))) {
  public live = true;
  override hasLiveSession(): boolean {
    return this.live;
  }
}

type NPC = TestNPC & {
  onCreate(c?: unknown): Promise<void>;
  onMessage(f: MessageFrame): void;
  behaviors: unknown[];
};

interface ProbeFire {
  subject: string | null;
  source: string;
}
function fires(): ProbeFire[] {
  return (globalThis as unknown as { __probeFires: ProbeFire[] }).__probeFires;
}
function guardedFires(): number {
  return (globalThis as unknown as { __guardedFires: number }).__guardedFires;
}

function movementFrame(): MessageFrame {
  return {
    id: 'mf1',
    topic: 'act.move',
    body: 'someone arrives.',
    meta: { timestamp: 0 },
  };
}

beforeAll(async () => {
  // Warm both fixture brain paths so onCreate's resolveExport is a
  // synchronous registry hit under fake timers.
  await StuffApi.resolveExport(PROBE, 'brain');
  await StuffApi.resolveExport(GUARDED, 'brain');
});

beforeEach(() => {
  (globalThis as unknown as { __probeFires: ProbeFire[] }).__probeFires = [];
  (globalThis as unknown as { __guardedFires: number }).__guardedFires = 0;
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('StuffApi.resolveExport (the brain-path seam)', () => {
  it('resolves a named class-expression export by path', () => {
    const cls = StuffApi.resolveExportSync(PROBE, 'brain') as {
      label: string;
    } | null;
    expect(cls).not.toBeNull();
    expect(cls?.label).toBe('probe');
  });

  it('returns null for an unresolvable path', async () => {
    expect(await StuffApi.resolveExport('/lib/behavior/nope', 'brain')).toBeNull();
    expect(StuffApi.resolveExportSync('/lib/behavior/nope', 'brain')).toBeNull();
  });

  it('returns null for an invalid (non-/lib) path', async () => {
    expect(await StuffApi.resolveExport('/etc/passwd', 'brain')).toBeNull();
  });
});

describe('cadence wiring + presence gating', () => {
  it('does not fire in an empty room, fires once a player is present', async () => {
    vi.useFakeTimers();
    const room = makeStuff(() => new TestRoom());
    const npc = makeStuff(() => new TestNPC()) as unknown as NPC;
    ContainmentApi.move(npc as never, room as never);
    npc.behaviors = [{ brain: PROBE, trigger: 'cadence:1s' }];
    await npc.onCreate();

    await vi.advanceTimersByTimeAsync(3000);
    expect(fires().length).toBe(0); // presence-gated, no audience

    const player = makeStuff(() => new TestPlayer());
    ContainmentApi.move(player as never, room as never);
    await vi.advanceTimersByTimeAsync(3000);
    expect(fires().length).toBeGreaterThan(0);
    expect(fires()[0]?.source).toBe('cadence');
  });

  // ⭐ The cast holds still while the world is closed. Brains wire at
  // `onCreate` — a host must exist before it can behave — but the
  // schedules they arm are REAL-TIME, so without this gate they act
  // through subsystems that boot minutes later. On the drive that found
  // it, every trade hand's `consigns` beat failed (`wallet` unknown, then
  // `no-account`) AND the failing beats starved the boot's own awaited
  // reads: 61% CPU for six and a half minutes, and the server never
  // reached `listen`.
  it('does not act while the world is closed, and resumes when it opens', async () => {
    vi.useFakeTimers();
    const room = makeStuff(() => new TestRoom());
    const npc = makeStuff(() => new TestNPC()) as unknown as NPC;
    ContainmentApi.move(npc as never, room as never);
    npc.behaviors = [{ brain: PROBE, trigger: 'cadence:1s' }];
    await npc.onCreate();
    const player = makeStuff(() => new TestPlayer());
    ContainmentApi.move(player as never, room as never);

    AppApi.closeWorld();
    try {
      await vi.advanceTimersByTimeAsync(5000);
      expect(fires().length).toBe(0); // an audience, a live wiring — and stillness
    } finally {
      AppApi.openWorld();
    }
    await vi.advanceTimersByTimeAsync(3000);
    expect(fires().length).toBeGreaterThan(0);
  });

  it('jitters the cadence interval (no lockstep)', async () => {
    vi.useFakeTimers();
    const delays = vi.spyOn(ScheduleApi, 'schedule');
    const room = makeStuff(() => new TestRoom());
    const npc = makeStuff(() => new TestNPC()) as unknown as NPC;
    const player = makeStuff(() => new TestPlayer());
    ContainmentApi.move(npc as never, room as never);
    ContainmentApi.move(player as never, room as never);
    npc.behaviors = [{ brain: PROBE, trigger: 'cadence:1s' }];
    await npc.onCreate();

    await vi.advanceTimersByTimeAsync(6000);
    const seen = delays.mock.calls.map((c) => c[0]);
    expect(seen.length).toBeGreaterThan(2);
    // All within ±25% of the 1000ms base...
    for (const d of seen) {
      expect(d).toBeGreaterThanOrEqual(750);
      expect(d).toBeLessThanOrEqual(1250);
    }
    // ...but not all identical — jitter is live.
    expect(new Set(seen).size).toBeGreaterThan(1);
  });

  it('re-resolves the brain on every fire (HMR seam)', async () => {
    vi.useFakeTimers();
    const spy = vi.spyOn(StuffApi, 'resolveExportSync');
    const room = makeStuff(() => new TestRoom());
    const npc = makeStuff(() => new TestNPC()) as unknown as NPC;
    const player = makeStuff(() => new TestPlayer());
    ContainmentApi.move(npc as never, room as never);
    ContainmentApi.move(player as never, room as never);
    npc.behaviors = [{ brain: PROBE, trigger: 'cadence:1s' }];
    await npc.onCreate();

    await vi.advanceTimersByTimeAsync(3000);
    const fired = fires().length;
    expect(fired).toBeGreaterThan(0);
    // One resolveExportSync per fire — proves no captured reference.
    expect(spy.mock.calls.filter((c) => c[0] === PROBE).length).toBe(fired);
  });
});

describe('ambient pacing dial', () => {
  it('the floor clamps a fast ambient cadence before jitter', async () => {
    vi.useFakeTimers();
    // Warm the dial: a 60s floor, identity scale. (Unwarmed = identity, so
    // every other test in this file keeps its fast cadence — that safety is
    // implicitly covered by them all firing on cadence:1s.)
    vi.spyOn(AppApi, 'setting').mockImplementation((key: string) =>
      key === 'behavior.ambientCadenceFloorMs'
        ? '60000'
        : key === 'behavior.ambientCadenceScale'
          ? '1'
          : ''
    );
    const delays: number[] = [];
    vi.spyOn(ScheduleApi, 'schedule').mockImplementation(((ms: number) => {
      delays.push(ms);
      return { id: 'x' } as never; // capture-only; don't re-arm/fire
    }) as never);

    const room = makeStuff(() => new TestRoom());
    const npc = makeStuff(() => new TestNPC()) as unknown as NPC;
    ContainmentApi.move(npc as never, room as never);
    npc.behaviors = [{ brain: PROBE, trigger: 'cadence:1s' }]; // 1000ms authored
    await npc.onCreate();

    // Authored 1s, but PROBE is ambient (default) → clamped up to the 60s
    // floor, then ±25% jitter, so never near the raw ~1s.
    expect(delays.length).toBeGreaterThan(0);
    expect(delays[0]).toBeGreaterThanOrEqual(60000 * (1 - 0.25));
  });
});

describe('witness dispatch (arrival)', () => {
  it('fires an arrival brain with the new occupant as subject', async () => {
    const room = makeStuff(() => new TestRoom());
    const npc = makeStuff(() => new TestNPC()) as unknown as NPC;
    ContainmentApi.move(npc as never, room as never);
    npc.behaviors = [{ brain: PROBE, trigger: 'arrival' }];
    await npc.onCreate(); // seen-set seeded empty (no players yet)

    const player = makeStuff(() => new TestPlayer());
    ContainmentApi.move(player as never, room as never);
    npc.onMessage(movementFrame());

    const arrival = fires().find((f) => f.source === 'witness');
    expect(arrival).toBeDefined();
    expect(arrival?.subject).toBe((player as unknown as { stuffId: string }).stuffId);
  });
});

describe('the greeting is the arriver\'s frame (controllers-are-io D28)', () => {
  const stage = async (trigger: string) => {
    const room = makeStuff(() => new TestRoom());
    const npc = makeStuff(() => new TestNPC()) as unknown as NPC;
    npc.behaviors = [{ brain: PROBE, trigger }];
    ContainmentApi.move(npc as never, room as never);
    await npc.onCreate();
    return { room, npc };
  };
  const body = (room: unknown, live = true): TestPlayer => {
    const p = makeStuff(() => new TestPlayer());
    p.live = live;
    ContainmentApi.move(p as never, room as never);
    return p;
  };
  const tagged = (tag: string): MessageFrame => ({ ...movementFrame(), tags: [tag] });
  const greeted = (): number => fires().filter((f) => f.source === 'witness').length;

  it('⭐ the host\'s own move reseeds and greets nobody', async () => {
    const { room, npc } = await stage('arrival');
    body(room);
    body(room);
    npc.onMessage(tagged('audience:actor'));
    await vi.waitFor(() => Promise.resolve());
    expect(greeted()).toBe(0);
    // ...and those two stay seen: a witness frame now names nobody.
    npc.onMessage(tagged('audience:witness'));
    await new Promise((r) => setImmediate(r));
    expect(greeted()).toBe(0);
  });

  it('a player\'s arrival greets that player once, and a second frame nobody', async () => {
    const { room, npc } = await stage('arrival');
    const p = body(room);
    npc.onMessage(tagged('audience:witness'));
    await vi.waitFor(() => expect(greeted()).toBe(1));
    expect(fires()[0]?.subject).toBe((p as unknown as { stuffId: string }).stuffId);
    npc.onMessage(tagged('audience:witness'));
    await new Promise((r) => setImmediate(r));
    expect(greeted()).toBe(1);
  });

  it('a departure still fires', async () => {
    const { room, npc } = await stage('departure');
    const p = body(room);
    npc.onMessage(tagged('audience:witness'));
    await new Promise((r) => setImmediate(r));
    ContainmentApi.move(p as never, null);
    npc.onMessage(tagged('audience:witness'));
    await vi.waitFor(() => expect(greeted()).toBe(1));
  });

  it('a body with no live session is neither greeted nor an audience', async () => {
    const { room, npc } = await stage('arrival');
    body(room, false);
    npc.onMessage(tagged('audience:witness'));
    await new Promise((r) => setImmediate(r));
    expect(greeted()).toBe(0);
    expect((npc as unknown as { _hasAudience(): boolean })._hasAudience()).toBe(false);
    body(room, true);
    expect((npc as unknown as { _hasAudience(): boolean })._hasAudience()).toBe(true);
  });
});

describe('slot contention (requiresFree yields while a slot is occupied)', () => {
  it('a cadence brain yields while attention is occupied, resumes after', async () => {
    vi.useFakeTimers();
    const room = makeStuff(() => new TestRoom());
    const npc = makeStuff(() => new TestNPC()) as unknown as NPC;
    ContainmentApi.move(npc as never, room as never);
    npc.behaviors = [{ brain: GUARDED, trigger: 'cadence:1s' }]; // not presence-gated
    await npc.onCreate();

    await vi.advanceTimersByTimeAsync(3000);
    const before = guardedFires();
    expect(before).toBeGreaterThan(0);

    // Occupy `attention` with a sustained engagement (no completion timer).
    const occupier: Engagement = {
      engagementId: '',
      type: 'test-occupier',
      actor: npc as never,
      startedAt: 0,
      slots: new Set(['attention']),
      interruptibleBy: new Set(),
      cancelable: true,
      onStart() {},
      onAbort() {},
    };
    SchedulerApi.start(occupier);

    await vi.advanceTimersByTimeAsync(3000);
    expect(guardedFires()).toBe(before); // yielded — attention occupied

    SchedulerApi.cancel(occupier, 'cancelled');
    await vi.advanceTimersByTimeAsync(3000);
    expect(guardedFires()).toBeGreaterThan(before); // resumed
  });
});

describe('witness dispatch (emote) — the room carries emotes', () => {
  // ⭐ aether-devices D7. Every emote used to be stamped `emotive-esp`, so
  // an NPC's sensor dropped the frame at `filterMessage` and no `emote`
  // witness (Remy's `reacts`) ever fired. The room scene carries no
  // modality now: an NPC with no aether sense perceives it.
  it('fires an emote-triggered brain on a player emote in the room', async () => {
    const { SoulMixin } = await import('../../social/Soul');
    const { VocalMixin } = await import('../../message/Vocal');
    const { CommandGiverMixin } = await import('../../command/CommandGiver');
    const { NamedMixin } = await import('../../description/Named');
    const { ExecutionContextApi } = await import('../../../api/execution-context');
    const { buildAllModalities } = await import(
      '../../perception/modalities/__tests__/test-helpers'
    );
    // The modality roster must be standing, or an unknown organ key lets
    // every stamped frame through and this test could never fail.
    buildAllModalities();
    class Emoter extends SoulMixin(
      VocalMixin(CommandGiverMixin(SensorMixin(ContainableMixin(NamedMixin(Idea))))),
    ) {}

    const room = makeStuff(() => new TestRoom());
    const npc = makeStuff(() => new TestNPC()) as unknown as NPC;
    ContainmentApi.move(npc as never, room as never);
    npc.behaviors = [{ brain: PROBE, trigger: 'emote' }];
    await npc.onCreate();

    const actor = makeStuff(() => new Emoter());
    actor.setName('Ana');
    ContainmentApi.move(actor as never, room as never);

    // The act registry keys a reactable act by its command — stand one up.
    vi.spyOn(ExecutionContextApi, 'getCurrentCommandContext').mockReturnValue({
      commandId: 'cmd-emote-1',
    } as never);
    actor.emoteFree('waves at the room');

    await vi.waitFor(() => {
      const hit = fires().find((f) => f.source === 'witness');
      expect(hit?.subject).toBe((actor as unknown as { stuffId: string }).stuffId);
    });
  });
});

describe('witness dispatch (speech) — a line in a language the NPC does not know (culture-language D4)', () => {
  // The NPC's frame carries the unheard line and NO `payload.text`; the
  // `speech` witness recovers its subject from the act registry, never the
  // words, so it still fires.
  it('fires a speech-triggered brain with the speaker as subject, on a frame with no text', async () => {
    const { VocalMixin } = await import('../../message/Vocal');
    const { LinguistMixin } = await import('../../culture/Linguist');
    const { CommandGiverMixin } = await import('../../command/CommandGiver');
    const { NamedMixin } = await import('../../description/Named');
    const { CultureApi } = await import('../../../api/culture');
    const { withRootContext } = await import('../../security/__tests__/test-setup');
    const { PerceptionApi } = await import('../../../api/perception');
    // The bare test NPC has no body to hear with; once another test stands
    // the modality roster up, a `hearing` frame would be dropped before the
    // witness. This NPC hears — the question here is the missing words.
    vi.spyOn(PerceptionApi, 'canPerceive').mockReturnValue(true);
    const HOLD = '/culture/ninefold-hold/languages/hold-tongue';
    const hold = CultureApi.languages().remember(
      HOLD,
      CultureApi.languages().parse({ name: 'the hold tongue', handle: 'hold' }, HOLD),
    );
    class Speaker extends VocalMixin(
      LinguistMixin(CommandGiverMixin(SensorMixin(ContainableMixin(NamedMixin(Idea))))),
    ) {}

    const room = makeStuff(() => new TestRoom());
    const npc = makeStuff(() => new TestNPC()) as unknown as NPC;
    ContainmentApi.move(npc as never, room as never);
    npc.behaviors = [{ brain: PROBE, trigger: 'speech' }];
    await npc.onCreate();
    const heard: MessageFrame[] = [];
    const deliver = npc.onMessage.bind(npc);
    vi.spyOn(npc, 'onMessage').mockImplementation((f: MessageFrame) => {
      heard.push(f);
      deliver(f);
    });

    const tolla = makeStuff(() => new Speaker());
    tolla.setName('Tolla');
    ContainmentApi.move(tolla as never, room as never);
    await withRootContext(tolla, 'learn', () => tolla.addLanguage(HOLD));

    vi.spyOn(ExecutionContextApi, 'getCurrentCommandContext').mockReturnValue({
      commandId: 'cmd-say-1',
    } as never);
    tolla.say('Dakkir ul brund.', undefined, hold);

    expect(heard).toHaveLength(1);
    expect((heard[0]!.payload as { text?: string }).text).toBeUndefined();
    await vi.waitFor(() => {
      const hit = fires().find((f) => f.source === 'witness');
      expect(hit?.subject).toBe((tolla as unknown as { stuffId: string }).stuffId);
    });
  });
});

describe('⭐ converse — the NPC opens its own conversation (call-security pass D10)', () => {
  it("the brain's open runs AS THE NPC, though the player's `talk` asked", async () => {
    const npc = makeStuff(() => new TestNPC()) as unknown as NPC;
    const player = makeStuff(() => new TestPlayer());
    npc.behaviors = [{ brain: '/lib/behavior/__tests__/fixtures/talker', trigger: 'engage', config: { tree: 1 } }];
    let actor: unknown = 'unset';
    let saw: Record<string, unknown> | null = null;
    vi.spyOn(StuffApi, 'resolveExportSync').mockReturnValue({
      open: async (args: Record<string, unknown>) => {
        actor = ExecutionContextApi.getActor();
        saw = args;
        return { ok: true };
      },
    } as never);
    const result = await TestHarnessApi.actAs(player, () =>
      (npc as unknown as { converse(p: unknown): Promise<{ ok: boolean }> }).converse(player),
    );
    expect(result).toEqual({ ok: true });
    expect(ExecutionContextApi.getActor()).toBeNull();
    expect(ProxyApi.identityOf(actor)).toBe(ProxyApi.identityOf(npc));
    expect(saw).toMatchObject({ player, npc, config: { tree: 1 } });
  });

  it('a host with no engage spec is not conversational', async () => {
    const npc = makeStuff(() => new TestNPC()) as unknown as NPC;
    npc.behaviors = [{ brain: PROBE, trigger: 'cadence:1s' }];
    const result = await (npc as unknown as { converse(p: unknown): Promise<unknown> }).converse(makeStuff(() => new TestPlayer()));
    expect(result).toEqual({ ok: false, reason: 'not-conversational' });
  });
});
