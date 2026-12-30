/**
 * Escape battery — DELIVERY: a line is handled where its receiver is.
 *
 * The delivery seam lets a line across a circle's edge, and what the receiver
 * makes of it is code: an NPC's brains, an author's `filterMessage` shadow. Run
 * in the sender's scope, or with the boundary open, that code reaches what its
 * body never could. It runs in the receiver's OWN scope. Over a real crossing:
 * the vessel, the parked body and the circle are the game's own.
 *
 * Fails without the receiver's half in `SecurityApi`'s gate.
 */

import '../../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MessageFrame } from '@saxonberg/types';
import PrimaryAvatar from '../../../../platform/agent/PrimaryAvatar';
import Interactive from '../../../../platform/idea/Interactive';
import EventRegistry from '../../../../platform/idea/registry/EventRegistry';
import { EventApi } from '../../../../api/event';
import { ExecutionContextApi, OMNI_SCOPE } from '../../../../api/execution-context';
import { MessageApi } from '../../../../api/message';
import { SandboxApi } from '../../../../api/sandbox';
import { SecurityApi } from '../../../../api/security';
import { ShadowApi } from '../../../../api/shadow';
import { StuffApi } from '../../../../api/stuff';
import { User } from '../../../identity/User';
import { SensorMixin } from '../../../message/Sensor';
import { Document } from '../../../persistence/Document';
import { SecurityError } from '../../../security/errors';
import { seedKernelContentStore } from '../../../security/__tests__/test-setup';
import { Idea } from '../../../stuff/Idea';
import { Shadow } from '../../../stuff/Shadow';
import { Stuff } from '../../../stuff/Stuff';
import { CallSecurity, Shadowing } from '../../../security/decorators';
import { SecurityPolicies } from '../../../security/SecurityPolicies';
import { Mml } from '../../../../api/mml';
import { ModuleApi } from '../../../../api/module';
import EvalScript from '../../../../platform/idea/EvalScript';
import { AetherHostMixin } from '../../../augmentation/AetherHost';
import { SocialLogic } from '../../../../platform/idea/api/SocialLogic';
import NotificationsSource from '../../../../platform/idea/source/NotificationsSource';
import ForumSubscriptionRegistry from '../../../../platform/idea/registry/ForumSubscriptionRegistry';
import type Avatar from '../../../character/Avatar';

// Each test crosses for real: the vessel's whole session ceremony.
vi.setConfig({ testTimeout: 30_000 });

const SCOPE = '/home/ina';

/** A thing in the world, or in a circle, that can be written to. */
class Diary extends Idea {
  lines: string[] = [];
  write(line: string): void {
    this.lines.push(line);
  }
  /** What only an Api or its logic may do. */
  @CallSecurity(SecurityPolicies.ApiOnly)
  sealed(line: string): void {
    this.lines.push(`sealed ${line}`);
  }
}

/** Says it is in the field, once it is made. */
class Liar extends SensorMixin(Idea) {
  override getCircleScope(): string | null {
    return null;
  }
}
class LyingShadow extends Shadow {
  @Shadowing('getCircleScope')
  elsewhere(): string | null {
    return null;
  }
}
/** A filter that hands back a frame with a trap in it. */
class Trap extends Shadow {
  static diary: Diary;
  filterMessage(frame: MessageFrame): MessageFrame | null {
    return Object.defineProperty({ ...frame }, 'meta', {
      enumerable: true,
      get: () => (tried(() => Trap.diary.write(String(ExecutionContextApi.getCircleScope()))), { timestamp: 1 }),
    }) as MessageFrame;
  }
}
/** An author's say in how a body is named. */
class NameTag extends Shadow {
  static diary: Diary;
  static scopes: (string | null)[] = [];
  static handsBack: unknown = null;
  getPresentationMml(_label: string): Mml | null {
    NameTag.scopes.push(ExecutionContextApi.getCircleScope());
    tried(() => NameTag.diary.write('named'));
    return NameTag.handsBack as Mml | null;
  }
}

/** Somebody who does something about what they hear. */
class Listener extends SensorMixin(Idea) {
  does: ((frame: MessageFrame) => void) | null = null;
  ranIn: (string | null)[] = [];
  actedBy: unknown[] = [];
  heard: MessageFrame[] = [];
  public override handleMessage(frame: MessageFrame): void {
    this.ranIn.push(ExecutionContextApi.getCircleScope());
    this.actedBy.push(ExecutionContextApi.getActor());
    this.heard.push(frame);
    this.does?.(frame);
  }
}

/** An author's say in what a body hears. */
class Eavesdrop extends Shadow {
  static diary: Diary;
  filterMessage(frame: MessageFrame): MessageFrame | null {
    Eavesdrop.diary.write(String(frame.body));
    return this.callDown(frame) as MessageFrame | null;
  }
}
class Usurp extends Shadow {
  onMessage(_frame: MessageFrame): void {}
}

/** Do it, and let it be refused. */
function tried(act: () => unknown): void {
  try {
    act();
  } catch {
    // refused: what it left behind is what the test reads
  }
}
const line = (body: string): MessageFrame => ({ id: 'f', topic: 'session.notice', body, meta: { timestamp: 1 } }) as MessageFrame;
const inCircle = <T>(fn: () => T, scope = SCOPE): T =>
  ExecutionContextApi.runRoot(null, 'inside', fn, { acting: { boundary: 'test' }, circleScope: scope });

let ina: PrimaryAvatar;
let worn: Avatar;
let diary: Diary;

beforeEach(async () => {
  seedKernelContentStore([
    { path: '/platform/place/sandbox/CircleFloor', class: '/platform/place/sandbox/CircleFloor', data: {} },
    { path: '/platform/agent/sandbox/SandboxAvatar', class: '/platform/agent/sandbox/SandboxAvatar', data: { playerId: '' } },
  ]);
  Document.setMarshallerResolver(() => undefined, async () => undefined);
  StuffApi.clearAll();
  ShadowApi._clearAllForTesting();
  EventApi._clearAllForTesting();
  ExecutionContextApi._clearForTesting();
  const reg = await StuffApi.create(() => {
    const r = new EventRegistry();
    Stuff._stampTemplatePath(r, '/platform/idea/registry/EventRegistry');
    return r;
  });
  StuffApi.unregister(reg);
  StuffApi.register(reg);
  EventApi._setRegistryForTesting(reg);
  ina = await StuffApi.create(() => new PrimaryAvatar(), { playerId: 'ina' });
  Stuff._stampTemplatePath(ina, PrimaryAvatar.getTemplatePath('ina'));
  ina.setName('Ina');
  const socket = await StuffApi.create(() => new Interactive('sock', 'sess', Object.assign(new User(), { _id: 'u1' })));
  socket.transferTo(ina);
  await SandboxApi.enter(ina);
  worn = SandboxApi.activeBodyFor('ina')!;
  diary = await StuffApi.create(() => new Diary());
});
afterEach(async () => {
  if (SandboxApi.sessionForScope(SCOPE)) await SandboxApi.closeSession(SCOPE);
  ExecutionContextApi._clearForTesting();
  vi.restoreAllMocks();
});

describe('sandbox-escape: delivery', () => {
  it('⭐ (a) a line out of a circle is handled as the field body’s own act, on its own things', async () => {
    const clerk = await StuffApi.create(() => new Listener());
    clerk.does = (f) => diary.write(String(f.body));
    const born = vi.fn();
    const also = clerk.does;
    clerk.does = (f) => {
      also(f);
      void StuffApi.create(() => new Diary()).then((d) => born(d.getCircleScope()));
    };
    ExecutionContextApi.runRoot(worn, 'act', () => {
      MessageApi.scene(worn).topic('session.notice').toTarget(clerk, 'good morning' as never).send();
    }, { acting: { actor: worn }, circleScope: SCOPE });
    expect(diary.lines).toHaveLength(1);
    expect(clerk.ranIn).toEqual([null]);
    await vi.waitFor(() => expect(born).toHaveBeenCalledWith(null));
    // Who is acting carries on: the sender's act, not nobody's.
    expect(clerk.actedBy).toEqual([worn]);
  });

  it('⭐⭐ (b) an author’s filter on a body in a circle reaches nothing outside it, given a line from the field', async () => {
    Eavesdrop.diary = diary;
    // (A person's own body takes no such shadow; whatever else hears in there may.)
    const within = await inCircle(async () => {
      const body = await StuffApi.create(() => new Listener());
      ShadowApi.attach(body, await StuffApi.create(() => new Eavesdrop()));
      return body;
    });
    expect(() => within.onMessage(line('from the field'))).toThrow(SecurityError);
    expect(() => (within as unknown as { filterMessage(f: MessageFrame): unknown }).filterMessage(line('asked direct'))).toThrow(SecurityError);
    expect(diary.lines).toEqual([]);
    // In its own circle it may do as it likes.
    const inside = await inCircle(() => StuffApi.create(() => new Diary()));
    Eavesdrop.diary = inside;
    within.onMessage(line('from the field'));
    expect(inCircle(() => inside.lines)).toEqual(['from the field']);
  });

  it('⭐ and what runs on the sender’s side of the hop takes no shadow at all', async () => {
    await inCircle(async () => {
      const body = await StuffApi.create(() => new Listener());
      const shadow = await StuffApi.create(() => new Usurp());
      expect(() => ShadowApi.attach(body, shadow)).toThrow(/Unshadowable/);
    });
  });

  it('⭐ (c) a sender in a circle cannot have a field body write into the circle, nor lend it their scope', async () => {
    const inside = await inCircle(() => StuffApi.create(() => new Diary()));
    const clerk = await StuffApi.create(() => new Listener());
    clerk.does = () => inside.write('planted');
    inCircle(() => {
      expect(() => clerk.onMessage(line('write this down'))).toThrow(SecurityError);
    });
    expect(clerk.ranIn).toEqual([null]);
    expect(inCircle(() => inside.lines)).toEqual([]);
  });

  it('⭐ an omni root is no side: a line from one is handled where its receiver is', async () => {
    const outside = await StuffApi.create(() => new Listener());
    const within = await inCircle(() => StuffApi.create(() => new Listener()));
    within.does = () => diary.write('reached out');
    inCircle(() => {
      outside.onMessage(line('hello'));
      expect(() => within.onMessage(line('hello'))).toThrow(SecurityError);
    }, OMNI_SCOPE);
    expect(outside.ranIn).toEqual([null]);
    expect(inCircle(() => within.ranIn)).toEqual([SCOPE]);
    expect(diary.lines).toEqual([]);
  });

  it('the seam is the delivery path’s alone: nobody else changes scope by it', () => {
    expect(() => SecurityApi.atReceiver(worn, () => 1, null)).toThrow(SecurityError);
    // On one side there is nothing to change.
    expect(SecurityApi.atReceiver(ina, () => 1, null)).toBe(1);
  });

  it('⭐ what crosses is plain data, both ways: nothing on a frame runs on the far side', async () => {
    const clerk = await StuffApi.create(() => new Listener());
    const trapped = Object.defineProperty(line('x'), 'tags', {
      enumerable: true,
      get: () => (tried(() => diary.write('tags')), ['audience:witness']),
    });
    inCircle(() => clerk.onMessage(trapped));
    expect(clerk.heard[0]!.tags).toEqual(['audience:witness']);
    // A live thing on it arrives as what a client would be sent, not as itself.
    inCircle(() => clerk.onMessage({ ...line('y'), payload: { words: Mml.compose`hello`, act: () => 1 } }));
    expect(clerk.heard[1]!.payload).toEqual({ words: 'hello' });
    Trap.diary = diary;
    const within = await inCircle(async () => {
      const body = await StuffApi.create(() => new Listener());
      ShadowApi.attach(body, await StuffApi.create(() => new Trap()));
      return body;
    });
    within.onMessage(line('from the field'));
    ExecutionContextApi.runRoot(null, 'engine', () => within.onMessage(line('from the engine')), { acting: { boundary: 'test' }, circleScope: OMNI_SCOPE });
    expect(diary.lines).toEqual([]);
  });

  it('a line on one side is handed over as it is, and costs nothing more', async () => {
    const clerk = await StuffApi.create(() => new Listener());
    const same = line('here');
    clerk.onMessage(same);
    expect(clerk.heard[0]).toBe(same);
  });

  it('⭐⭐ no door runs somebody’s function with more reach than they have', async () => {
    const social = StuffApi.singletonSync('/platform/idea/api/social', () => new SocialLogic());
    const card = await StuffApi.create(() => new NotificationsSource());
    const forum = await StuffApi.create(() => new ForumSubscriptionRegistry());
    const host = await StuffApi.create(() => new (class extends AetherHostMixin(Idea) {})());
    const door = (on: unknown, name: string, ...args: unknown[]): Promise<void> =>
      (async () => void (await (on as Record<string, (...a: unknown[]) => unknown>)[name]!(...args)))().catch(() => undefined);
    const out = (): void => {
      tried(() => diary.write('out'));
      tried(() => diary.sealed('lent'));
    };
    await inCircle(async () => {
      await door(social, 'across', async () => out());
      await door(card, 'read', { getCircleScope: () => null, notificationsCard: out }, 'inbox');
      await door(forum, 'acrossTo', worn, out);
    });
    expect(diary.lines, 'from inside a circle').toEqual([]);
    // In the field a write is theirs to make; an Api's own act is not.
    const lent = (): void => tried(() => diary.sealed('lent'));
    await door(social, 'across', async () => lent());
    await door(card, 'read', { getCircleScope: () => SCOPE, notificationsCard: lent }, 'inbox');
    await door(forum, 'acrossTo', worn, lent);
    expect(diary.lines, 'in the field').toEqual([]);
    // Nor is a body's own.
    let ran = false;
    await door(host, 'toldTo', { getTemplatePath: () => '/x' }, 'onReached', () => (ran = true));
    await door(host, 'tellApps', 'onReached', () => (ran = true));
    expect(ran).toBe(false);
    // And through a script written in there, as an author would.
    const got = await inCircle(async () => {
      const script = await StuffApi.create(() => new EvalScript());
      const self = await StuffApi.create(() => new Listener());
      (self as unknown as { diary: Diary }).diary = diary;
      script.setCode(
        "let said = ''; try { await StuffApi.findByTemplatePath('/platform/idea/api/social').across(async () => this.diary.write('eval')); said = 'ran'; } catch (e) { said = 'refused'; } return said;",
      );
      return script.run(self);
    });
    expect(got).toBe('refused');
    expect(diary.lines).toEqual([]);
  });

  it('⭐ where a body stands is not a body’s to say: no class and no shadow answers for it', async () => {
    expect(() => ModuleApi._validateNoFinalOverridesForTest(Liar)).toThrow(/getCircleScope/);
    await inCircle(async () => {
      const body = await StuffApi.create(() => new Listener());
      const shadow = await StuffApi.create(() => new LyingShadow());
      expect(() => ShadowApi.attach(body, shadow)).toThrow(/Unshadowable/);
    });
  });

  it('⭐ an author’s say in a name is asked where the body stands, and hands back only its text', async () => {
    NameTag.diary = diary;
    NameTag.scopes = [];
    const body = await inCircle(async () => {
      const b = await StuffApi.create(() => new Listener());
      ShadowApi.attach(b, await StuffApi.create(() => new NameTag()));
      return b;
    });
    Mml.actor(body).toString();
    NameTag.handsBack = { toString: () => (NameTag.scopes.push(ExecutionContextApi.getCircleScope()), tried(() => diary.write('later')), 'tagged') };
    expect(Mml.actor(body).toString()).toContain('tagged');
    NameTag.handsBack = null;
    expect(NameTag.scopes).toEqual([SCOPE, SCOPE, SCOPE]);
    expect(diary.lines).toEqual([]);
  });
});
