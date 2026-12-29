/**
 * ⭐ Events that name one object (`TargetedEvents`): a listener says which
 * objects it cares about, and a fire about an object nobody named stops at
 * a lookup (`lib/events/EventAudience`).
 *
 * Whether a fire went the full way is read off `EventApi.history`: only an
 * emit that was not passed over leaves a record.
 */
import '../../../test-bootstrap';
import { beforeEach, describe, expect, it } from 'vitest';
import { EventApi } from '../event';
import { ExecutionContextApi } from '../execution-context';
import { ShadowApi } from '../shadow';
import { StuffApi } from '../stuff';
import { SubscriptionApi } from '../subscription';
import { Events } from '../../lib/events';
import { FieldChangedEvent, type FieldChangedPayload } from '../../lib/events/FieldChangedEvent';
import { ShadowChangedEvent, type ShadowChangedPayload } from '../../lib/events/ShadowChangedEvent';
import { Idea } from '../../lib/stuff/Idea';
import { Shadow } from '../../lib/stuff/Shadow';
import { Stuff } from '../../lib/stuff/Stuff';
import { WalkWriteError } from '../../lib/security/errors';
import { asModule, makeStuff } from '../../lib/security/__tests__/test-setup';
import EventRegistry from '../../platform/idea/registry/EventRegistry';
import type EventSubscriptions from '../../platform/idea/EventSubscriptions';

class Host extends Idea {
  title(): string {
    return 'plain';
  }
}
class Hood extends Shadow {
  title(): string {
    return 'hooded';
  }
}

const FIELD = FieldChangedEvent.KIND;
const fire = (target: string, field = 'x'): void =>
  EventApi.fire(new FieldChangedEvent({ target, field, oldValue: 0, newValue: 1 }));
const turn = (): Promise<void> => new Promise((r) => setImmediate(r));
const sentInFull = (kind: string = FIELD): number => EventApi.history(kind).length;

/** Listen, about `ids` (or everything), noting the target of each fire heard. */
function listen(ids?: string[], opts: { filter?: (p: FieldChangedPayload) => boolean; until?: (p: FieldChangedPayload) => boolean } = {}) {
  const heard: string[] = [];
  const sub = EventApi.on<FieldChangedPayload>(FIELD, (p) => void heard.push(p.target), {
    ...opts,
    ...(ids ? { about: ids } : {}),
  });
  return { heard, sub };
}

describe('⭐ events that name one object', () => {
  beforeEach(async () => {
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
    EventApi._clearAllForTesting();
    const reg = await StuffApi.create(() => {
      const r = new EventRegistry();
      Stuff._stampTemplatePath(r, '/platform/idea/registry/EventRegistry');
      return r;
    });
    StuffApi.unregister(reg);
    StuffApi.register(reg);
    EventApi._setRegistryForTesting(reg);
    // Stand the subscriber store up, as boot does.
    EventApi.on(Events.PlayerLoggedIn, () => undefined).unsubscribe();
  });

  it('nobody listening: a fire stops at the lookup, for every kind that names an object and no other', () => {
    fire('a');
    EventApi.emit(Events.StuffFieldChanged, { target: 'a', field: 'x', oldValue: 0, newValue: 1 });
    EventApi.emit(Events.StuffPropertyChanged, { target: 'a', property: 'x', oldValue: 0, newValue: 1 });
    EventApi.emit(Events.PlayerLoggedIn, { target: 'a' });
    expect(sentInFull()).toBe(0);
    expect(sentInFull(Events.StuffPropertyChanged)).toBe(0);
    expect(sentInFull(Events.PlayerLoggedIn)).toBe(1);
  });

  it('a listener hears about what it named and nothing else; the rest is never sent', async () => {
    const { heard } = listen(['a']);
    fire('a');
    fire('b');
    await turn();
    expect(heard).toEqual(['a']);
    expect(sentInFull()).toBe(1);
  });

  it('⭐ a listener that names nothing hears every fire, beside one that does', async () => {
    const some = listen(['a']);
    const all = listen();
    fire('a');
    fire('b');
    await turn();
    expect(all.heard).toEqual(['a', 'b']);
    expect(some.heard).toEqual(['a']);
    all.sub.unsubscribe();
    fire('b');
    await turn();
    expect(sentInFull(), 'and once it has gone, a fire nobody named stops again').toBe(2);
  });

  it('two listeners name one object: one leaving, or letting go, does not silence the other', async () => {
    const one = listen(['a']);
    const two = listen(['a']);
    const three = listen(['a']);
    one.sub.unsubscribe();
    two.sub.unwatch('a');
    fire('a');
    await turn();
    expect([one.heard, two.heard, three.heard]).toEqual([[], [], ['a']]);
    three.sub.unsubscribe();
    fire('a');
    await turn();
    expect(sentInFull(), 'nobody names it now').toBe(1);
  });

  it('⭐ an object named after the fire and before its delivery: the listener still hears it, once', async () => {
    const { heard, sub } = listen([]);
    fire('a');
    expect(heard).toEqual([]);
    sub.watch('a');
    sub.watch('a');
    await turn();
    expect(heard).toEqual(['a']);
    // A turn later is too late: that fire was over before anybody cared.
    fire('b');
    await turn();
    sub.watch('b');
    await turn();
    expect(heard).toEqual(['a']);
  });

  it('⭐ …though somebody else had named it, and one listener hears everything: owed to the newcomer, once, and to nobody again', async () => {
    const all = listen();
    const first = listen(['a']);
    const second = listen([]);
    fire('a');
    second.sub.watch('a');
    second.sub.unwatch('a');
    second.sub.watch('a');
    await turn();
    expect([all.heard, first.heard, second.heard]).toEqual([['a'], ['a'], ['a']]);
  });

  it('an object let go of after the fire and before its delivery: that fire still arrives', async () => {
    const { heard, sub } = listen(['a']);
    fire('a');
    sub.unwatch('a');
    fire('a');
    await turn();
    expect(heard).toEqual(['a']);
  });

  it('`filter`, `until` and `once` hold with named objects', async () => {
    const some = listen(['a', 'b'], { filter: (p) => p.field === 'y' });
    const twice = listen(['a'], { until: (p) => p.field === 'last' });
    const onceHeard: string[] = [];
    EventApi.once<FieldChangedPayload>(FIELD, (p) => void onceHeard.push(p.target));
    fire('c');
    await turn();
    expect(onceHeard, 'once names nothing: the first fire, whoever it is about').toEqual(['c']);
    fire('a', 'x');
    await turn();
    fire('b', 'y');
    await turn();
    fire('a', 'last');
    await turn();
    fire('a', 'y');
    await turn();
    expect(some.heard).toEqual(['b', 'a']);
    expect(twice.heard, 'gone after its last').toEqual(['a', 'a']);
    some.sub.unsubscribe();
    const before = sentInFull();
    fire('a');
    expect(sentInFull(), 'what `until` ended is not still named').toBe(before);
  });

  it('a payload that names no object is sent to everybody', async () => {
    const { heard } = listen(['a']);
    EventApi.emit(FIELD, { field: 'x' });
    await turn();
    expect(heard).toEqual([undefined]);
  });

  it('⭐ a watched object destroyed: its last changes are heard, and nothing breaks after', async () => {
    const host = makeStuff(() => new Host());
    const id = host.stuffId;
    const heard: string[] = [];
    const sub = EventApi.on<ShadowChangedPayload>(ShadowChangedEvent.KIND, (p) => void heard.push(`${p.target}:${p.cause}`), { about: [id] });
    ShadowApi.attach(host, makeStuff(() => new Hood()));
    StuffApi.destruct(host);
    await turn();
    expect(heard).toEqual([`${id}:attach`, `${id}:detach`]);
    sub.unwatch(id);
    sub.unwatch(id);
    sub.unsubscribe();
    sub.unwatch(id);
  });

  it('⭐ the stamp moves on every fire, heard or not', () => {
    const firesOf = (kind: string): number | null =>
      asModule('/platform/idea/registry/MqlSubscriptionRegistry', () => EventApi.firesOf(kind));
    const at = (): number => firesOf(FIELD)!;
    const first = at();
    fire('nobody');
    const second = at();
    listen(['a']);
    fire('a');
    const third = at();
    expect(second).not.toBe(first);
    expect(third).not.toBe(second);
    expect(firesOf(Events.PlayerLoggedIn), 'a kind that names no object is not stamped').toBeNull();
  });

  it('⭐ a write inside a walk that must write nothing is still refused, though nobody hears it', () => {
    const host = makeStuff(() => new Host());
    const release = ExecutionContextApi.holdWorldStill('test walk');
    try {
      expect(() => SubscriptionApi.fireFieldChange(host, 'x', 0, 1)).toThrow(WalkWriteError);
      expect(() => fire(host.stuffId)).toThrow(WalkWriteError);
    } finally {
      release();
    }
  });

  it('⭐ the subscriber store replaced: the old one answers for nobody', async () => {
    listen(['a']);
    const old = StuffApi.findByTemplatePath<EventSubscriptions>('/platform/idea/EventSubscriptions')!;
    StuffApi.destruct(old);
    const { heard, sub } = listen(['b']);
    expect(StuffApi.findByTemplatePath('/platform/idea/EventSubscriptions')).not.toBe(old);
    fire('b');
    sub.watch('c');
    fire('c');
    await turn();
    expect(heard).toEqual(['b', 'c']);
  });

  it('only a kind that names an object can be listened to about one; a listener to everything names none', () => {
    expect(() => EventApi.on(Events.PlayerLoggedIn, () => undefined, { about: ['a'] })).toThrow(/names no one object/);
    expect(() => listen().sub.watch('a')).toThrow(/hears everything/);
  });
});
