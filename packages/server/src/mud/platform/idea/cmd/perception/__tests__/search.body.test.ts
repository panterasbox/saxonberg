/**
 * ⭐ `search <body>` finds what its pockets cover (size-and-carrying D24a).
 *
 * A dead or unconscious body cannot resist: a completed search records
 * every item its clothes cover as FOUND by the searcher, on that body
 * (`BeliefPayload.foundOn`), so perception admits it — for this searcher
 * only, and only while that body still holds it. An interrupted search
 * finds nothing. A conscious body refuses before anything starts.
 */
import '../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import SearchController from '../SearchController';
import { PerceptionApi } from '../../../../../api/perception';
import { MessageApi } from '../../../../../api/message';
import { SchedulerApi } from '../../../../../api/scheduler';
import { WorldClockApi } from '../../../../../api/worldclock';
import { StuffApi } from '../../../../../api/stuff';
import { ContainmentApi } from '../../../../../api/containment';
import { EventApi } from '../../../../../api/event';
import EventRegistry from '../../../registry/EventRegistry';
import { CommandApi, type CommandContext } from '../../../../../api/command';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import { Idea } from '../../../../../lib/stuff/Idea';
import { Stuff } from '../../../../../lib/stuff/Stuff';
import { ContainerMixin } from '../../../../../lib/spatial/Container';
import { ContainableMixin } from '../../../../../lib/spatial/Containable';
import { SensorMixin } from '../../../../../lib/message/Sensor';
import { EngagedMixin } from '../../../../../lib/activity/Engaged';
import { CommandGiverMixin } from '../../../../../lib/command/CommandGiver';
import { BeliefStoreMixin } from '../../../../../lib/belief/BeliefStore';
import { Creature } from '../../../../../lib/creature/Creature';
import Corpse from '../../../../thing/Corpse';
import Species from '../../../../../lib/species/Species';
import BodyPlan from '../../../species/BodyPlan';
import Thing from '../../../../thing/Thing';
import { makeStuff, makeStuffAtPath, stampTemplatePathForTest } from '../../../../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import Garment from '../../../../thing/equipment/Garment';
import { TestHarnessApi } from '../../../../../api/test-harness';
import { setFlatParts } from '../../../../../lib/species/__tests__/flat-body';

class Room extends ContainerMixin(ContainableMixin(Idea)) {}
class Searcher extends BeliefStoreMixin(
  EngagedMixin(CommandGiverMixin(SensorMixin(ContainerMixin(ContainableMixin(Idea))))),
) {
  protected handleMessage(): void {}
  protected handleEnvelope(): void {}
}

const noop = (): CommandDefinition =>
  CommandDefinition.fromYaml(`verbs: [search]\ncontroller: NoopController\ndescription: stub\n`, '<test>');

describe('search <body> — what the pockets cover (D24a)', () => {
  let room: Room;
  let tolla: Searcher;
  let other: Searcher;
  let corpse: Corpse;
  let letter: Thing;
  let species: Species;
  let said: string[];

  const ctx = (actor: Searcher): CommandContext =>
    CommandApi.createCommandContext({
      commandGiver: actor as never,
      location: room as never,
      commandText: 'search corpse',
      executionId: 'test',
      commandId: 'test',
      verb: 'search',
      command: noop(),
    });
  const search = async (actor: Searcher, body: Stuff): Promise<void> => {
    const controller = makeStuff(() => new SearchController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute({ target: { stuff: body, raw: 'corpse' } } as never, ctx$)))(ctx(actor));
  };
  /** Into `body`'s coat's inner pocket — covered (the flip, W7: never loose on a body). */
  const pocketOn = async (body: Creature, thing: Stuff): Promise<void> => {
    const coat = makeStuff(() => new Garment());
    await coat.setPlacements([{ member: '/platform/placements/in', name: 'inner pocket', covered: true }]);
    coat.setSlotClaims({ '/nature/idea/species/BodyPlan/search-biped': ['torso'] });
    body.seatInSlot(coat, 'torso');
    ContainmentApi.move(thing as never, coat, 'inner pocket');
  };
  const finish = async (): Promise<void> => {
    WorldClockApi._advanceForTesting(6000);
    await new Promise((r) => setTimeout(r, 0));
  };

  beforeEach(async () => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    WorldClockApi.setScale(1);
    WorldClockApi._setNowProviderForTesting(() => 1000);
    SchedulerApi._clearAllForTesting();
    StuffApi.clearAll();
    const reg = await StuffApi.create(() => {
      const r = new EventRegistry();
      Stuff._stampTemplatePath(r, '/platform/idea/registry/EventRegistry');
      return r;
    });
    StuffApi.unregister(reg);
    StuffApi.register(reg);
    EventApi._setRegistryForTesting(reg);
    said = [];
    vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
      const b: Record<string, unknown> = {};
      b.topic = () => b;
      b.toSelf = (m: unknown) => {
        said.push(String(m));
        return b;
      };
      b.toPeers = () => b;
      b.send = () => undefined;
      return b as never;
    });

    const plan = makeStuff(() => new BodyPlan());
    plan.setName('search-biped');
    plan.setBaseMass(70);
    plan.setBaseStature(1.75);
    plan.setSlots([{ name: 'torso', accepts: 'WearableMixin', capacity: 4, covers: ['body'] }]);
    setFlatParts(plan, [{ key: 'body', parent: null, tissues: [] }]);
    stampTemplatePathForTest(plan, '/nature/idea/species/BodyPlan/search-biped');
    species = makeStuff(() => new Species());
    species.setBodyPlan(plan);
    stampTemplatePathForTest(species, '/nature/idea/species/test/search-human');

    room = makeStuff(() => new Room());
    tolla = makeStuff(() => new Searcher());
    other = makeStuff(() => new Searcher());
    ContainmentApi.move(tolla as never, room as never);
    ContainmentApi.move(other as never, room as never);
    corpse = makeStuffAtPath(() => new Corpse(), '/test/search/corpse');
    corpse.setSpecies(species);
    ContainmentApi.move(corpse as never, room as never);
    letter = makeStuffAtPath(() => new Thing(), '/test/search/letter');
    letter.setShortDescription('a letter');
    ContainmentApi.move(letter, corpse as never);
  });
  afterEach(() => {
    SchedulerApi._clearAllForTesting();
    WorldClockApi._resetForTesting();
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('⭐ unseen → searched → found (and takeable by sight); a second viewer still does not see it', async () => {
    expect(PerceptionApi.perceives(tolla, letter)).toBe(false);
    await search(tolla, corpse);
    await finish();
    expect(PerceptionApi.perceives(tolla, letter)).toBe(true);
    expect(said.join('\n')).toMatch(/turns up/);
    expect(PerceptionApi.perceives(other, letter)).toBe(false);
  });

  it('⭐ what is in the dead man\'s coat pocket is found (W9: the coat\'s contents, one level in)', async () => {
    const note = makeStuffAtPath(() => new Thing(), '/test/search/note');
    note.setShortDescription('a note');
    await pocketOn(corpse as never, note);
    expect(PerceptionApi.perceives(tolla, note)).toBe(false);
    await search(tolla, corpse);
    await finish();
    expect(PerceptionApi.perceives(tolla, note)).toBe(true);
    expect(PerceptionApi.perceives(other, note)).toBe(false);
  });

  it('⭐ moved to another holder, the find is inert', async () => {
    await search(tolla, corpse);
    await finish();
    expect(PerceptionApi.perceives(tolla, letter)).toBe(true);
    const bob = makeStuffAtPath(() => new Creature(), '/test/search/bob');
    bob.setSpecies(species);
    ContainmentApi.move(bob, room as never);
    await pocketOn(bob, letter);
    expect(PerceptionApi.perceives(tolla, letter)).toBe(false);
  });

  it('an interrupted search finds nothing', async () => {
    await search(tolla, corpse);
    SchedulerApi.cancelAll(tolla as never);
    await finish();
    expect(PerceptionApi.perceives(tolla, letter)).toBe(false);
  });

  it('⛔ a conscious body refuses before anything starts', async () => {
    const bob = makeStuffAtPath(() => new Creature(), '/test/search/bob-awake');
    bob.setSpecies(species);
    ContainmentApi.move(bob, room as never);
    await pocketOn(bob, letter);
    expect(TestHarnessApi.actAs(tolla, () => bob.searchRefusal(tolla))?.reason).toBe('resists');
    await search(tolla, bob);
    expect(said.join('\n')).toMatch(/won't let you/);
    await finish();
    expect(PerceptionApi.perceives(tolla, letter)).toBe(false);
  });
});
