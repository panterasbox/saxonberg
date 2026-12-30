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
}

/** Somebody who does something about what they hear. */
class Listener extends SensorMixin(Idea) {
  does: ((frame: MessageFrame) => void) | null = null;
  ranIn: (string | null)[] = [];
  public override handleMessage(frame: MessageFrame): void {
    this.ranIn.push(ExecutionContextApi.getCircleScope());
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
    let made: Diary | null = null;
    const born = vi.fn();
    const also = clerk.does;
    clerk.does = (f) => {
      also(f);
      void StuffApi.create(() => new Diary()).then((d) => born((made = d).getCircleScope()));
    };
    await inCircle(async () => {
      MessageApi.scene(worn).topic('session.notice').toTarget(clerk, 'good morning' as never).send();
    });
    expect(diary.lines).toHaveLength(1);
    expect(clerk.ranIn).toEqual([null]);
    await vi.waitFor(() => expect(born).toHaveBeenCalledWith(null));
    // Who is acting carries on: the sender's act, not nobody's.
    expect(made).not.toBeNull();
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
    expect(() => SecurityApi.atReceiver(worn.getCircleScope(), () => 1, null)).toThrow(SecurityError);
    // On one side there is nothing to change.
    expect(SecurityApi.atReceiver(ina.getCircleScope(), () => 1, null)).toBe(1);
  });
});
