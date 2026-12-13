/**
 * ⭐ The BODY row reads a current body (one-clock W7d). A card's projection
 * is the room's reading and holds the world still (crowded-rooms D9), so a
 * reconcile-on-read getter answers as banked inside it. A body's projection
 * to ITSELF is the exception: it has one reader, and it is the read `score`
 * makes — so after eight idle game hours your own row reads `hungry` and
 * `thirsty`, while somebody else's projection of the same body still reads
 * it as its last reconcile left it.
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { SubscriptionApi } from '../subscription';
import { EventApi } from '../event';
import { StuffApi } from '../stuff';
import { ShadowApi } from '../shadow';
import { ContainmentApi } from '../containment';
import { WorldClockApi } from '../worldclock';
import { Stuff } from '../../lib/stuff/Stuff';
import { Quantity } from '../../lib/quantity';
import EventRegistry from '../../platform/idea/registry/EventRegistry';
import '../../platform/idea/registry/WorldClockRegistry';
import Interactive from '../../platform/idea/Interactive';
import Avatar from '../../platform/agent/PrimaryAvatar';
import Place from '../../lib/stuff/Place';
import { installV1QuantityMarshallers } from '../../lib/persistence/__tests__/quantity-marshaller-test-helpers';

let clockS = 0;

async function bootRegistry(): Promise<void> {
  const reg = await StuffApi.create(() => {
    const r = new EventRegistry();
    Stuff._stampTemplatePath(r, '/platform/idea/registry/EventRegistry');
    return r;
  });
  StuffApi.unregister(reg);
  StuffApi.register(reg);
  EventApi._setRegistryForTesting(reg);
}

interface BodyRow { hunger?: string; thirst?: string }

async function person(name: string, place: Place): Promise<{ avatar: Avatar; interactive: Interactive; rows: BodyRow[] }> {
  const avatar = await StuffApi.create(() => new Avatar());
  avatar.setName(name);
  ContainmentApi.move(avatar, place);
  const interactive = await StuffApi.create(
    () => new Interactive(`sock-${name}`, `sess-${name}`, { _id: name } as never),
  );
  interactive.transferTo(avatar);
  const rows: BodyRow[] = [];
  vi.spyOn(avatar, 'onEnvelope').mockImplementation((tpl) => {
    const env = tpl as unknown as { type: string; result?: Array<{ bodyState?: BodyRow }> };
    if (env.type === 'mql-query-result') rows.push(env.result?.[0]?.bodyState ?? {});
  });
  return { avatar, interactive, rows };
}

const level = (a: Avatar, key: string): number => a.getReserve(key)!.current.rawValue();

describe('the BODY row reads a current body', () => {
  beforeEach(() => {
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
    EventApi._clearAllForTesting();
    SubscriptionApi._clearAllForTesting();
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    clockS = 1_200;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
    vi.restoreAllMocks();
  });

  it('your own row brings your body current after eight unread hours; another viewer reads it as banked', async () => {
    await bootRegistry();
    const place = await StuffApi.create(() => new Place());
    const me = await person('alice', place);
    const other = await person('bob', place);
    const a = me.avatar;
    a.adjustReserve('satiation', Quantity.of(50 - level(a, 'satiation'), '%'));
    a.adjustReserve('hydration', Quantity.of(100 - level(a, 'hydration'), '%'));
    a.getReserve('endurance'); // seed the metabolism's stamp

    const ask = (who: { interactive: Interactive }, query: string): void =>
      SubscriptionApi.handleQuery({
        interactive: who.interactive,
        queryId: `q-${query}`,
        query,
        cardinality: 'one',
        fields: ['bodyState'],
      });

    ask(me, 'me');
    expect(me.rows.at(-1)).toMatchObject({ hunger: 'fed', thirst: 'fine' });

    clockS += 8 * 3600; // nothing reads the body

    // Somebody else's card is the room's reading: as banked, and it writes nothing.
    ask(other, `#${a.stuffId}`);
    expect(other.rows.at(-1)).toMatchObject({ hunger: 'fed', thirst: 'fine' });

    // Your own row is your own read: current.
    ask(me, 'me');
    expect(me.rows.at(-1)).toMatchObject({ hunger: 'hungry', thirst: 'thirsty' });
  });
});
