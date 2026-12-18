/**
 * An app's verbs are its person's, whatever carries the line (the Exchange
 * build). A fixture app class declares one verb in `self`; installed on the
 * person's LINE, the verb sits on the person's recency stack with the app as
 * its source — and stays there whatever happens to a phone: pocketed,
 * dropped, handed over. Whether it RUNS is the carrier's state, asked at the
 * match: no carrier that shows the line (off, dead, packed, not yours, none)
 * → the dispatcher refuses with the row naming the app and the carrier, or
 * passes over to another offer of the same verb (the desk). Every working
 * carrier shows the line: two phones, one off, still run it.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { handsSpecies, wornBag, Body } from '../../../lib/slot/__tests__/carrying-fixture';
import { CommandGiverMixin } from '../../../lib/command/CommandGiver';
import { AetherMixin } from '../../../lib/message/Aether';
import { HasLineMixin } from '../../../lib/augmentation/HasLine';
import { AetherHostMixin } from '../../../lib/augmentation/AetherHost';
import { CredentialWalletMixin } from '../../../lib/credential/CredentialWallet';
import { ContainmentApi } from '../../../api/containment';
import { StuffApi } from '../../../api/stuff';
import { makeStuff, stampTemplatePathForTest } from '../../../lib/security/__tests__/test-setup';
import Location from '../../../lib/place/Location';
import Phone from '../Phone';
import App from '../../idea/App';
import Thing from '../Thing';
import { CommandApi } from '../../../api/command';
import { CommandLineApi } from '../../../api/command-line';
import { TestHarnessApi } from '../../../api/test-harness';
import { WorldClockApi } from '../../../api/worldclock';
import type { CommandContributions } from '../../../api/command';

/** A carrying body that gives commands and has a line — a player's shape. */
class Bearer extends HasLineMixin(AetherHostMixin(CredentialWalletMixin(AetherMixin(CommandGiverMixin(Body))))) {}

/** An app that brings one verb (the rename's view, for a real definition). */
class VerbApp extends App {
  static commandContributions: CommandContributions = {
    self: ['platform/cmd/stream/rodney.yaml'],
    peers: [],
    environment: [],
  };
}

/** A thing in a room offering the same verb — "the desk". */
class Desk extends Thing {
  static commandContributions: CommandContributions = {
    self: [],
    peers: ['platform/cmd/stream/rodney.yaml'],
    environment: [],
  };
}

const VERB_APP = '/test/idea/app/verbs';

let bearers = 0;
async function bearer(): Promise<{ me: Bearer; plan: string }> {
  const { species, plan } = handsSpecies();
  const me = makeStuff(() => new Bearer());
  stampTemplatePathForTest(me, `/platform/agent/Avatar/lined-${++bearers}`);
  me.setSpecies(species);
  await me.openLine();
  return { me, plan };
}

function phone(name = 'phone'): Phone {
  const p = makeStuff(() => new Phone());
  p.standbyW = 0.1;
  p.acceptW = 10;
  p.setCapacityWh(12);
  p.setOn(true);
  p.setManifestsAs('read');
  p.setShortDescription(name);
  p.setKeywords([name]);
  return p;
}

function stubClone(): void {
  vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
    const a = makeStuff(() => (path === VERB_APP ? new VerbApp() : new App()));
    stampTemplatePathForTest(a, path);
    return a;
  }) as never);
}

/** The sources lending `rodney` to `who`. */
function rodneySources(who: Bearer): unknown[] {
  return who
    .getAffordances()
    .filter((a) => a.command.verbs.includes('rodney'))
    .map((a) => a.source);
}

describe("an app on the person's line: the verbs are the person's (the Exchange build)", () => {
  let room: Location;
  let other: Location;
  beforeEach(() => {
    room = makeStuff(() => new Location());
    other = makeStuff(() => new Location());
    stubClone();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('installed on the line: the person has the verb, sourced to the app — with no phone at all', async () => {
    const { me } = await bearer();
    ContainmentApi.move(me, room);
    const app = await me.installApp(VERB_APP);
    expect(rodneySources(me)).toEqual([app]);
  });

  it('a phone moving never moves the verb: dropped, handed over, the person keeps it', async () => {
    const { me, plan } = await bearer();
    ContainmentApi.move(me, room);
    const p = phone();
    ContainmentApi.move(p, wornBag(me as unknown as Body, plan, 'satchel', 'torso'));
    const app = await me.installApp(VERB_APP);
    ContainmentApi.move(p, room);
    expect(rodneySources(me)).toEqual([app]);
    const { me: them, plan: theirs } = await bearer();
    ContainmentApi.move(them, room);
    ContainmentApi.move(p, wornBag(them as unknown as Body, theirs, 'satchel', 'torso'));
    expect(rodneySources(them)).toEqual([]);
    expect(rodneySources(me)).toEqual([app]);
  });

  it('the person walks to another place: kept', async () => {
    const { me } = await bearer();
    ContainmentApi.move(me, room);
    const app = await me.installApp(VERB_APP);
    ContainmentApi.move(me, other);
    expect(rodneySources(me)).toEqual([app]);
  });

  it('uninstalled: gone', async () => {
    const { me } = await bearer();
    ContainmentApi.move(me, room);
    await me.installApp(VERB_APP);
    expect(me.uninstallApp(me.getInstalledApps().find((at) => at.endsWith('/verbs'))!)).toBe(true);
    expect(rodneySources(me)).toEqual([]);
  });
});

describe('the match: no carrier shows the line (held, never silent)', () => {
  let room: Location;
  beforeEach(() => {
    room = makeStuff(() => new Location());
    stubClone();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  /** Run the match for `line` as `me` — the controller never runs. */
  async function run(
    me: Bearer,
    line: string,
  ): Promise<{ refused?: string; facts?: Record<string, unknown>; ran: unknown[] }> {
    const ran: unknown[] = [];
    const giver = me as unknown as {
      _executeOne(...a: unknown[]): Promise<void>;
      _runChain(p: unknown, o: unknown): Promise<ReturnType<typeof CommandApi.createCommandContext>>;
    };
    vi.spyOn(giver, '_executeOne').mockImplementation(async (...a: unknown[]) => {
      ran.push((a[1] as { commandSource?: unknown } | undefined)?.commandSource ?? a);
    });
    const parsed = CommandLineApi.parsePipeline(line).commands[0]!;
    const outer = CommandApi.createCommandContext({
      commandGiver: me as never,
      location: room as never,
      commandText: line,
      executionId: 'test',
      commandId: 'test',
      verb: parsed.verb,
      command: me.getAffordances()[0]!.command,
    });
    const ctx = await TestHarnessApi.actAs(me as never, () => giver._runChain(parsed, outer));
    const refused = ctx.getNotes().find((n) => n.kind === 'refused') as
      | { reason?: string; facts?: Record<string, unknown> }
      | undefined;
    return refused?.reason ? { refused: refused.reason, facts: refused.facts, ran } : { ran };
  }

  async function withPhone(): Promise<{ me: Bearer; plan: string; p: Phone }> {
    const { me, plan } = await bearer();
    ContainmentApi.move(me, room);
    const p = phone('pal');
    ContainmentApi.move(p, wornBag(me as unknown as Body, plan, 'satchel', 'torso'));
    const app = (await me.installApp(VERB_APP)) as unknown as { appName: string };
    app.appName = 'Verbs';
    return { me, plan, p };
  }

  it('a working phone: the verb runs', async () => {
    const { me } = await withPhone();
    const r = await run(me, 'rodney back');
    expect(r.refused).toBeUndefined();
    expect(r.ran).toHaveLength(1);
  });

  it('switched off: the verb stays, and typing it is refused naming the app and the phone', async () => {
    const { me, p } = await withPhone();
    p.setOn(false);
    WorldClockApi.advance('1 second');
    expect(rodneySources(me)).toHaveLength(1);
    const r = await run(me, 'rodney back');
    expect(r.refused).toBe('aether-off');
    expect(r.facts).toMatchObject({ app: 'Verbs', carrier: 'pal' });
    expect(r.ran).toEqual([]);
  });

  it('no carrier at all: refused aether-none', async () => {
    const { me, p } = await withPhone();
    ContainmentApi.move(p, room);
    WorldClockApi.advance('1 second');
    const r = await run(me, 'rodney back');
    expect(r.refused).toBe('aether-none');
  });

  it('two phones, one off: every working carrier shows the line — it runs; drop the working one and it is refused', async () => {
    const { me, plan, p } = await withPhone();
    const meridian = phone('meridian');
    ContainmentApi.move(meridian, wornBag(me as unknown as Body, plan, 'pouch', 'torso'));
    p.setOn(false);
    WorldClockApi.advance('1 second');
    expect((await run(me, 'rodney back')).refused).toBeUndefined();
    ContainmentApi.move(meridian, room);
    WorldClockApi.advance('1 second');
    expect((await run(me, 'rodney back')).refused).toBe('aether-off');
  });

  it('with a second source in reach — a desk in the room — that source takes the verb', async () => {
    const { me, p } = await withPhone();
    const desk = makeStuff(() => new Desk());
    ContainmentApi.move(desk, room);
    p.setOn(false);
    WorldClockApi.advance('1 second');
    expect(rodneySources(me)).toHaveLength(2);
    const r = await run(me, 'rodney back');
    expect(r.refused).toBeUndefined();
  });
});
