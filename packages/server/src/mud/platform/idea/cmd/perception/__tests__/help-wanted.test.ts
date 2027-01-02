/**
 * ⭐⭐ **The help-wanted sign** (trades-and-labor D11) — the room's `look`
 * prints what the venue is hiring for.
 *
 * There is no sign OBJECT, no mixin and no host field. The notice is
 * DERIVED from the live business's `openings()`, which is itself derived
 * (`headcount − holders`), so **a venue with an open seat cannot fail to
 * advertise** and a filled one cannot go on advertising. The puddle line
 * is the precedent: a room-level line a subsystem read contributes.
 *
 * ⭐ Live businesses only, and a look never stands one up: the house
 * stood up when somebody arrived — the location graph attaches it to the
 * places its `operatingLocations` name (the scan sweep, 2026-10-14) — and
 * the look runs the one-house pass on it so its openings are honest.
 */

import '../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import LookController from '../LookController';
import BusinessEntity from '../../../Business';
import { EmploymentApi } from '../../../../../api/employment';
import { StuffApi } from '../../../../../api/stuff';
import { ContainmentApi } from '../../../../../api/containment';
import { ExecutionContextApi } from '../../../../../api/execution-context';
import { MessageApi } from '../../../../../api/message';
import type { Mml } from '../../../../../api/mml';
import { CommandApi, type CommandContext } from '../../../../../api/command';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import { Idea } from '../../../../../lib/stuff/Idea';
import Place from '../../../../../lib/stuff/Place';
import { CommandGiverMixin } from '../../../../../lib/command/CommandGiver';
import { SensorMixin } from '../../../../../lib/message/Sensor';
import { ContainerMixin } from '../../../../../lib/spatial/Container';
import { ContainableMixin } from '../../../../../lib/spatial/Containable';
import { NamedMixin } from '../../../../../lib/description/Named';
import { VisibleMixin } from '../../../../../lib/description/Visible';
import { EmployedMixin } from '../../../../../lib/employment/Employed';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import {
  makeStuff,
  makeStuffAtPath,
  withRootContext,
} from '../../../../../lib/security/__tests__/test-setup';
import { TestHarnessApi } from '../../../../../api/test-harness';

const SHOP = '/stuff/test/sign/place/shop';
const COUNTER = '/stuff/test/sign/thing/counter';
const BIZ = '/stuff/test/sign/idea/business';
const ALICE = '/platform/agent/Avatar/alice';

class Room extends VisibleMixin(NamedMixin(ContainerMixin(Place))) {
  static _mixinName = 'SignRoom';
}
class Counter extends ContainableMixin(NamedMixin(Idea)) {
  static _mixinName = 'SignCounter';
}
class Browser extends EmployedMixin(
  SensorMixin(CommandGiverMixin(ContainerMixin(ContainableMixin(NamedMixin(Idea))))),
) {
  static _mixinName = 'SignBrowser';
}

let shop: Room;
let biz: BusinessEntity;
let alice: Browser;

function seat(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    key: 'hand',
    noun: 'hand',
    label: 'hauling and shelving',
    wageRate: 4,
    headcount: 1,
    requires: { gigs: 2 },
    ...over,
  };
}

function ctx(): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: alice as never,
    location: shop as never,
    commandText: 'look',
    executionId: 't',
    commandId: 't',
    verb: 'look',
    command: CommandDefinition.fromYaml(
      'verbs: [look]\ncontroller: NoopController\ndescription: stub\n',
      '<test>',
    ),
  });
}

/**
 * Every `toSelf` body `look` put on the wire, SEPARATELY — because which
 * body a line lands in decides whether a player ever reads it.
 *
 * ⚠⚠ The room body is handed to `CardApi.open` as `prose` and then sent
 * marked `carded`; the client suppresses carded prose in favor of the
 * card, and the card is an MQL *field* projection that never renders the
 * handed prose. So a notice folded into the room body reaches the wire
 * and is invisible in a browser. The live drive found exactly that:
 * `apply` refused with both numbers while a DOM search for "HELP WANTED"
 * came back empty. Collecting the bodies into one string would hide it
 * again, which is what the first version of this helper did.
 */
async function lookBodies(): Promise<string[]> {
  const bodies: string[] = [];
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.toSelf = (body: Mml) => {
      bodies.push(body.toString());
      return b;
    };
    b.toPeers = () => b;
    b.send = () => {};
    return b as never;
  });
  const c = ctx();
  await withRootContext(null, 'sign.test', () => {
    ExecutionContextApi.tagActingAuthor(alice as never);
    // Bare `look`: the dispatcher's `$focus` default resolves to the
    // room, and the controller takes the room branch when the target IS
    // the location.
    return TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new LookController()).execute(
      { target: { stuff: shop, raw: '' } } as never,
      c,
    ));
  });
  return bodies;
}

/** Everything the actor was told, for the assertions that do not care how. */
async function lookText(): Promise<string> {
  return (await lookBodies()).join('\n');
}

beforeEach(() => {
  StuffApi.clearAll();
  shop = makeStuffAtPath(() => {
    const r = new Room();
    r.setName('the shop');
    r.setLongDescription('A plank counter and shelves.');
    return r;
  }, SHOP);
  const counter = makeStuffAtPath(() => {
    const c = new Counter();
    c.setName('counter');
    return c;
  }, COUNTER);
  ContainmentApi.move(counter as never, shop as never);
  biz = makeStuffAtPath(() => new BusinessEntity(), BIZ);
  biz.banksAt = 'goodkin';
  biz.positions = [seat()] as never;
  biz.setOperatingLocations([COUNTER]);
  alice = makeStuffAtPath(() => {
    const a = new Browser();
    a.setName('alice');
    return a;
  }, ALICE);
  ContainmentApi.move(alice as never, shop as never);
});

afterEach(() => vi.restoreAllMocks());

describe('⭐⭐ the sign is derived — a venue with an open seat cannot fail to advertise', () => {
  it('an open seat on a business operating a FIXTURE in the room is advertised', async () => {
    const notices = await EmploymentApi.noticesAt(shop as unknown as Stuff);
    expect(notices).toHaveLength(1);
    expect(notices[0]!.describe()).toMatch(/HELP WANTED — hand/);
    expect(notices[0]!.describe()).toMatch(/two completed gigs asked/);
  });

  it('a business operating the ROOM directly is advertised too', async () => {
    biz.setOperatingLocations([SHOP]);
    expect(await EmploymentApi.noticesAt(shop as unknown as Stuff)).toHaveLength(1);
  });

  it('⭐ a FILLED seat stops advertising, with nothing decremented', async () => {
    alice.employments = [
      {
        organizationPath: BIZ,
        positionKey: 'hand',
        status: 'employed',
        hiredAt: 0,
        onShiftSince: null,
      },
    ];
    expect(await EmploymentApi.noticesAt(shop as unknown as Stuff)).toEqual([]);
  });

  it('a seat with no headcount is not an opening', async () => {
    biz.positions = [seat({ headcount: undefined })] as never;
    expect(await EmploymentApi.noticesAt(shop as unknown as Stuff)).toEqual([]);
  });

  it('⚠ a CLOSED house is not hiring', async () => {
    // The sign is DERIVED by the one-house pass the look runs (the scan
    // sweep), so a hand-set flag would be re-derived; stub the fact.
    vi.spyOn(biz, 'isClosed').mockReturnValue(true);
    expect(await EmploymentApi.noticesAt(shop as unknown as Stuff)).toEqual([]);
  });

  it('a room with no business costs a miss and says nothing', async () => {
    const elsewhere = makeStuffAtPath(() => {
      const r = new Room();
      r.setName('elsewhere');
      return r;
    }, '/stuff/test/sign/place/elsewhere');
    expect(await EmploymentApi.noticesAt(elsewhere as unknown as Stuff)).toEqual([]);
    expect(await EmploymentApi.noticesAt(null)).toEqual([]);
  });

  it('⭐ the LOOK prints it', async () => {
    const text = await lookText();
    expect(text).toContain('A notice here:');
    expect(text).toContain('HELP WANTED');
    expect(text).toContain('two completed gigs asked');
  });

  it('⭐⭐ and it rides its OWN body, never the carded room description', async () => {
    const bodies = await lookBodies();
    const roomBody = bodies.find((b) => b.includes('A plank counter'));
    const notice = bodies.find((b) => b.includes('HELP WANTED'));
    expect(roomBody, 'the room described itself').toBeTruthy();
    expect(notice, 'the notice was sent').toBeTruthy();
    // ⚠ The whole point: NOT the same body. The room body is suppressed
    // from the transcript in favor of a card that does not render it, so
    // a notice inside it is invisible to a player in a browser. Verified
    // live — before this split, a DOM search for "HELP WANTED" was empty.
    expect(roomBody).not.toContain('HELP WANTED');
    expect(notice).not.toContain('A plank counter');
  });

  it('⚠ and stops printing it the moment the seat is filled', async () => {
    alice.employments = [
      {
        organizationPath: BIZ,
        positionKey: 'hand',
        status: 'employed',
        hiredAt: 0,
        onShiftSince: null,
      },
    ];
    expect(await lookText()).not.toContain('HELP WANTED');
  });
});
