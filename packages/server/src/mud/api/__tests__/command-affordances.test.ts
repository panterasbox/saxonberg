/**
 * `CommandApi.resolveAffordances` — the server-side answer behind the
 * client's radial menu: *what can this viewer do with this object,
 * right now?*
 *
 * Two properties matter more than the verb list itself, and both are
 * pinned here:
 *
 *  - **Every gate deletes.** A verb or a mixin the viewer is not
 *    entitled to know about is ABSENT, never present-and-flagged. A
 *    response that admits a hidden verb exists leaks the fact that it
 *    exists.
 *  - **Resolution changes nothing.** An open radial resolves
 *    repeatedly; a validator with a side effect would turn hovering
 *    into an action.
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { CommandApi } from '../command';
import { Idea } from '../../lib/stuff/Idea';
import { Agent } from '../../lib/stuff/Agent';
import { CommandGiverMixin, type CommandGiver } from '../../lib/command/CommandGiver';
import { ContainableMixin } from '../../lib/spatial/Containable';
import { ContainerMixin } from '../../lib/spatial/Container';
import { SensorMixin } from '../../lib/message/Sensor';
import { PerceptionMixin } from '../../lib/perception/Perception';
import { NamedMixin } from '../../lib/description/Named';
import { VisibleMixin } from '../../lib/description/Visible';
import { TangibleMixin } from '../../lib/material/Tangible';
import { WearableMixin } from '../../lib/slot/Wearable';
import { WieldableMixin } from '../../lib/slot/Wieldable';
import { SlottableMixin } from '../../lib/slot/Slottable';
import { IdentifiableMixin } from '../../lib/identification/Identifiable';
import { BeliefStoreMixin, IDENTIFICATION } from '../../lib/belief/BeliefStore';
import { OrganismMixin } from '../../lib/species/Organism';
import { SplittableMixin } from '../../lib/ground/Splittable';
import PortionedFood from '../../platform/thing/PortionedFood';
import Provision from '../../platform/thing/Provision';
import { ContainmentApi } from '../containment';
import Clade from '../../platform/idea/species/Clade';
import Species from '../../lib/species/Species';
import BodyPlan from '../../platform/idea/species/BodyPlan';
import { StuffApi } from '../stuff';
import {
  makeStuff,
  stampTemplatePathForTest,
} from '../../lib/security/__tests__/test-setup';
import type { Stuff } from '../../lib/stuff/Stuff';

/**
 * ⚠⚠ The fixture that makes this file mean anything.
 *
 * `requiresAnimate` guards most acting verbs, and it reports a live
 * body inanimate until its species + kingdom clade are resolvable. The
 * first version of these tests used a bare `Idea` viewer, so EVERY verb
 * came back `disabled` with one nonsense reason — and every assertion
 * still passed, because "everything is disabled" is a perfectly
 * well-formed menu. A green suite proved nothing at all.
 */
let seq = 0;
function animalSpecies(): Species {
  seq += 1;
  if (!StuffApi.findByTemplatePath('/nature/idea/species/animalia')) {
    const animalia = makeStuff(() => new Clade());
    stampTemplatePathForTest(animalia, '/nature/idea/species/animalia');
    animalia.setName('Animalia');
    animalia.setRank('kingdom');
  }
  const plan = makeStuff(() => new BodyPlan());
  stampTemplatePathForTest(plan, `/nature/idea/species/BodyPlan/aff-${seq}`);
  plan.setSlots([{ name: 'cranial', accepts: 'SlottableMixin' }]);
  const s = makeStuff(() => new Species());
  stampTemplatePathForTest(s, `/nature/idea/species/animalia/aff-${seq}`);
  s.setClade('/nature/idea/species/animalia');
  s.setBodyPlan(plan);
  return s;
}

// ⭐ On the `Agent` branch, because `MixinApi.isOpenContainer` asks the
// BRANCH now (`Stuff.isAgent`) rather than three mixin proxies for it.
// A command giver that extended `Idea` passed the old `isCommandGiver`
// check and would now be a transparent container — its pockets public.
// The fixture models a person, so it belongs on the branch people are on.
const ViewerBase = CommandGiverMixin(
  BeliefStoreMixin(
    OrganismMixin(
      PerceptionMixin(
        SensorMixin(ContainerMixin(ContainableMixin(NamedMixin(Agent)))),
      ),
    ),
  ),
);

class Viewer extends ViewerBase {
  static override commandContributions = {
    self: ['platform/cmd/inventory/put.yaml', 'platform/cmd/inventory/drop.yaml', 'platform/cmd/perception/look.yaml'],
    inventory: [],
    environment: [],
    peers: [],
  };
  protected override handleMessage(_frame: unknown): void {
    /* discard */
  }
}

/** An ordinary carryable thing. Affords nothing of its own. */
class Widget extends VisibleMixin(
  TangibleMixin(NamedMixin(ContainableMixin(Idea))),
) {}

/** A thing that answers `split` — a protocol mixin in its composition. */
class SplitBlock extends SplittableMixin(
  VisibleMixin(TangibleMixin(NamedMixin(ContainableMixin(Idea)))),
) {}

/**
 * A thing that contributes a verb of its own — the case where the
 * affordance is a fact ABOUT THE OBJECT rather than about the viewer.
 */
class Lever extends VisibleMixin(
  TangibleMixin(NamedMixin(ContainableMixin(Idea))),
) {
  static commandContributions = {
    self: [],
    inventory: [],
    environment: ['platform/cmd/inventory/drop.yaml'],
    // A verb of its own beside it in the room — it once rode `TangibleMixin`'s
    // room-wide `throw`, which the which audit retired.
    peers: ['platform/cmd/device/switch.yaml'],
  };
}

class Room extends ContainerMixin(Idea) {}

function viewerOf(v: Viewer): Stuff & CommandGiver {
  return v as unknown as Stuff & CommandGiver;
}

function makeAnimateViewer(): Viewer {
  const v = makeStuff(() => new Viewer());
  v.setName('Alice');
  v.setSpecies(animalSpecies());
  // `isAnimate` is kingdom AND lifecycle: Animalia + 'alive'. The
  // default is the empty string, which is neither.
  v.setLifecycleState('alive');
  return v;
}

beforeAll(async () => {
  // Resolves every verb's declared validators from disk onto the
  // definitions. Without it `runValidators` has nothing to run and the
  // whole surface would report a cheerful, meaningless `enabled`.
  await CommandApi.preloadAll();
});

describe('resolveAffordances — the shape of the answer', () => {
  it('answers with verbs and the target\'s active composition', async () => {
    const room = makeStuff(() => new Room());
    const viewer = makeAnimateViewer();
    const widget = makeStuff(() => new Widget());
    widget.setName('a widget');
    ContainmentApi.move(viewer, room);
    ContainmentApi.move(widget, viewer);

    const out = await CommandApi.resolveAffordances(widget, viewerOf(viewer));
    expect(out).not.toBeNull();
    expect(Array.isArray(out!.verbs)).toBe(true);
    // Composition is the ACTIVE mixin set — what the thing is right
    // now, not what its class declared.
    const names = out!.composition.map((c) => c.name);
    expect(names).toContain('TangibleMixin');
    expect(names).toContain('ContainableMixin');
    // A noun mixin is a noun chip.
    expect(out!.composition.find((c) => c.name === 'TangibleMixin')).toEqual({
      name: 'TangibleMixin',
      kind: 'mixin',
    });
  });

  it('presents a protocol mixin as the verbs it serves (D8b)', async () => {
    const room = makeStuff(() => new Room());
    const viewer = makeAnimateViewer();
    const block = makeStuff(() => new SplitBlock());
    block.setName('a block');
    ContainmentApi.move(viewer, room);
    ContainmentApi.move(block, room);

    const out = (await CommandApi.resolveAffordances(block, viewerOf(viewer)))!;
    const entry = out.composition.find((c) => c.name === 'SplittableMixin');
    expect(entry?.kind).toBe('protocol');
    // The verbs are read off the views that `requires:` it — the same
    // derivation `CommandApi.verbsRequiring` answers.
    expect(entry?.verbs).toEqual(CommandApi.verbsRequiring('SplittableMixin'));
  });

  it('⭐ a pizza on the table affords `cut` to somebody holding nothing, and an egg does not', async () => {
    const room = makeStuff(() => new Room());
    const viewer = makeAnimateViewer();
    const pizza = makeStuff(() => new PortionedFood());
    pizza.setKeywords(['pizza']);
    pizza.setPortions(8);
    pizza.setPortionNoun('slice');
    const egg = makeStuff(() => new Provision());
    for (const s of [viewer, pizza, egg]) ContainmentApi.move(s, room);
    expect(viewer.getContents()).toEqual([]);

    const verbsOf = async (thing: Stuff): Promise<Map<string, string>> =>
      new Map((await CommandApi.resolveAffordances(thing, viewerOf(viewer)))!.verbs.map((v) => [v.verb, v.state]));
    expect((await verbsOf(pizza)).get('cut')).toBe('enabled');
    expect(viewer.getAvailableCommands().some((c) => c.verbs?.includes('cut'))).toBe(true);
    ContainmentApi.move(pizza, makeStuff(() => new Room()));
    expect(viewer.getAvailableCommands().some((c) => c.verbs?.includes('cut'))).toBe(false);
  });

  it('every entry carries one of the three states', async () => {
    const room = makeStuff(() => new Room());
    const viewer = makeAnimateViewer();
    const widget = makeStuff(() => new Widget());
    ContainmentApi.move(viewer, room);
    ContainmentApi.move(widget, viewer);

    const out = (await CommandApi.resolveAffordances(widget, viewerOf(viewer)))!;
    for (const entry of out.verbs) {
      expect(['enabled', 'disabled', 'pending-operand']).toContain(entry.state);
      if (entry.state === 'disabled') expect(entry.reason).toBeTruthy();
      if (entry.state === 'pending-operand') expect(entry.operand).toBeTruthy();
    }
  });
});

describe('⭐ pending-operand — the state that keeps a radial honest', () => {
  it('`put` is pending-operand, never plainly enabled', async () => {
    // `put <item> in <target>`: the item binds from the menu's subject,
    // but the container is an operand no radial can know. Reporting
    // this `enabled` would promise a click that then stalls.
    const room = makeStuff(() => new Room());
    const viewer = makeAnimateViewer();
    const widget = makeStuff(() => new Widget());
    ContainmentApi.move(viewer, room);
    ContainmentApi.move(widget, viewer);

    const out = (await CommandApi.resolveAffordances(widget, viewerOf(viewer)))!;
    const put = out.verbs.find((v) => v.verb === 'put');
    expect(put).toBeDefined();
    expect(put!.state).toBe('pending-operand');
    expect(put!.operand).toBe('target');
  });
});

describe('⚠ disabled reasons are the validator\'s own words', () => {
  it('carries the refusing validator\'s text verbatim', async () => {
    // `drop` requires the thing be in your inventory. Leave the widget
    // on the floor and the refusal must be the validator's sentence —
    // not a second, driftable copy of it written here.
    const room = makeStuff(() => new Room());
    const viewer = makeAnimateViewer();
    const widget = makeStuff(() => new Widget());
    widget.setName('a widget');
    ContainmentApi.move(viewer, room);
    ContainmentApi.move(widget, room);

    const out = (await CommandApi.resolveAffordances(widget, viewerOf(viewer)))!;
    const disabled = out.verbs.filter((v) => v.state === 'disabled');
    for (const entry of disabled) {
      expect(typeof entry.reason).toBe('string');
      expect(entry.reason!.length).toBeGreaterThan(0);
      // The fallback string means NO validator spoke — if every
      // disabled verb hits it, the reasons aren't really being read.
      expect(entry.reason).not.toBe('');
    }
    expect(
      disabled.some((e) => e.reason !== 'You cannot do that here.'),
    ).toBe(true);
  });
});

describe('⚠⚠ resolution mutates nothing', () => {
  it('repeated resolution is byte-identical and leaves no trace', async () => {
    const room = makeStuff(() => new Room());
    const viewer = makeAnimateViewer();
    const widget = makeStuff(() => new Widget());
    ContainmentApi.move(viewer, room);
    ContainmentApi.move(widget, viewer);

    const first = await CommandApi.resolveAffordances(widget, viewerOf(viewer));
    for (let i = 0; i < 25; i++) {
      await CommandApi.resolveAffordances(widget, viewerOf(viewer));
    }
    const last = await CommandApi.resolveAffordances(widget, viewerOf(viewer));

    // Same answer every time — no accumulating state, no drift.
    expect(JSON.stringify(last)).toBe(JSON.stringify(first));
    // And the world is where we left it.
    expect(widget.getContainer()).toBe(viewer);
  });
});

describe('the target\'s own verbs vs the viewer\'s', () => {
  it('a verb the TARGET contributes appears in its menu', async () => {
    const room = makeStuff(() => new Room());
    const viewer = makeAnimateViewer();
    const lever = makeStuff(() => new Lever());
    lever.setName('a lever');
    ContainmentApi.move(viewer, room);
    ContainmentApi.move(lever, room);

    const out = (await CommandApi.resolveAffordances(lever, viewerOf(viewer)))!;
    expect(out.verbs.map((v) => v.verb)).toContain('drop');
  });

  it('⭐ a verb BOTH offer is the subject\'s, whichever came first (client-surface D7, slate bug 5)', async () => {
    const room = makeStuff(() => new Room());
    const viewer = makeAnimateViewer();
    const lever = makeStuff(() => new Lever());
    lever.setName('a lever');
    ContainmentApi.move(viewer, room);
    ContainmentApi.move(lever, room);
    const giver = viewerOf(viewer);
    const real = giver.getAffordances();
    const own = real.find((a) => a.source?.stuffId === lever.stuffId);
    expect(own).toBeDefined();
    // The same verb offered by the ACTOR, ahead of the subject's in the list.
    const actorCopy = { ...own!, source: viewer as unknown as Stuff };
    vi.spyOn(giver, 'getAffordances').mockReturnValue([actorCopy, ...real]);

    const out = (await CommandApi.resolveAffordances(lever, giver))!;
    const drop = out.verbs.find((v) => v.verb === own!.command.verbs[0]);
    expect(drop?.source).toBe('subject');
  });
});

/**
 * A thing that posts its verb to its PEERS — the animal's shape: every
 * pet verb is a `peers` contribution of the animal itself.
 */
class Pet extends VisibleMixin(
  TangibleMixin(NamedMixin(ContainableMixin(Idea))),
) {
  static commandContributions = {
    self: [],
    inventory: [],
    environment: [],
    peers: ['platform/cmd/social/people/pet.yaml'],
  };
}
/** An open container standing in the room — a bowl. */
class Bowl extends VisibleMixin(
  TangibleMixin(NamedMixin(ContainerMixin(ContainableMixin(Idea)))),
) {}

describe('⭐ peers reach one level into an OPEN container standing in the room (fishing)', () => {
  const verbsOf = (v: Viewer): string[] =>
    viewerOf(v).getAvailableCommands().flatMap((c) => c.verbs);

  it('a peers verb from inside a bowl on the floor reaches whoever stands there — both ways', () => {
    const room = makeStuff(() => new Room());
    const viewer = makeAnimateViewer();
    const bowl = makeStuff(() => new Bowl());
    const pet = makeStuff(() => new Pet());
    ContainmentApi.move(viewer, room);
    ContainmentApi.move(bowl, room);
    expect(verbsOf(viewer)).not.toContain('pet');
    // The animal goes INTO the bowl: the room's people get its verb.
    ContainmentApi.move(pet, bowl);
    expect(verbsOf(viewer)).toContain('pet');
    // And somebody arriving later gets it too.
    const later = makeAnimateViewer();
    ContainmentApi.move(later, room);
    expect(verbsOf(later)).toContain('pet');
    // Out of the bowl and out of the room: gone.
    ContainmentApi.move(pet, makeStuff(() => new Room()));
    expect(verbsOf(viewer)).not.toContain('pet');
    expect(verbsOf(later)).not.toContain('pet');
  });

  it('⚠ a CLOSED container hides its contents\' verbs, as the scope hides the things', () => {
    // A command giver is never an "open container" — its contents are
    // its inventory, not the room's: an animal in your ARMS is
    // `environment` business, not `peers`.
    const room = makeStuff(() => new Room());
    const viewer = makeAnimateViewer();
    const other = makeAnimateViewer();
    const pet = makeStuff(() => new Pet());
    ContainmentApi.move(viewer, room);
    ContainmentApi.move(other, room);
    ContainmentApi.move(pet, other);
    expect(verbsOf(viewer)).not.toContain('pet');
  });
});

/**
 * A thing whose nature is not obvious — the spoiler case. An
 * unidentified wand must not advertise `recharge`.
 */
class Wand extends IdentifiableMixin(
  VisibleMixin(TangibleMixin(NamedMixin(ContainableMixin(Idea)))),
) {
  static commandContributions = {
    self: [],
    inventory: [],
    environment: ['platform/cmd/inventory/drop.yaml'],
    peers: [],
  };
}

describe('⚠⚠ the spoiler gate DELETES, it does not flag', () => {
  it('an unidentified thing tells you nothing about itself', async () => {
    const room = makeStuff(() => new Room());
    const viewer = makeAnimateViewer();
    const wand = makeStuff(() => new Wand());
    wand.setName('a slender rod');
    ContainmentApi.move(viewer, room);
    ContainmentApi.move(wand, room);

    const out = (await CommandApi.resolveAffordances(wand, viewerOf(viewer)))!;

    // No composition at all — not a redacted one. A list with holes
    // in it announces that there is something to hide.
    expect(out.composition).toEqual([]);
    // And none of the verbs the WAND contributes. Your own verbs
    // survive: `look` is a fact about you, not about the wand.
    expect(out.verbs.map((v) => v.verb)).toContain('look');
  });

  it('the same thing, once identified, reports both', async () => {
    const room = makeStuff(() => new Room());
    const viewer = makeAnimateViewer();
    const wand = makeStuff(() => new Wand());
    // ⚠ Belief keys on the TEMPLATE PATH, so an unstamped fixture can
    // never be identified — the record would have nothing to key on.
    stampTemplatePathForTest(wand, '/stuff/thing/gear/test-wand');
    wand.setName('a slender rod');
    ContainmentApi.move(viewer, room);
    ContainmentApi.move(wand, room);

    // The viewer now knows what it is.
    viewer.know(IDENTIFICATION, wand.getTemplatePath()!, { typeKnown: true });

    const out = (await CommandApi.resolveAffordances(wand, viewerOf(viewer)))!;
    const names = out.composition.map((c) => c.name);
    expect(names).toContain('IdentifiableMixin');
    expect(names).toContain('TangibleMixin');
  });
});

/**
 * ⚠⚠ **A view nobody contributes is a verb nobody can type.**
 *
 * `help wear` prints a full entry — `help` reads the CATALOGUE — while
 * dispatch needs the verb AFFORDED by something in reach. So a shipped
 * view with no contributor anywhere in the tree is a dead verb that
 * *documents itself*, and nothing fails: no test, no lint, no boot
 * warning. The tailoring pack shipped exactly that twice in one build
 * (`measure figure` behind a `MeasureBook` with no static; the four
 * equip views behind nothing at all).
 *
 * ⭐ These are facts about the FILES, deliberately — the same shape as
 * `trade-cooking`'s `kitchen-affordances` test. Behavior can be made to
 * work with a helper; the claim here is that the wiring exists.
 */
describe('⚠⚠ every equip view has something that affords it', () => {
  const EQUIP_VIEWS = [
    'platform/cmd/inventory/wearing/wear.yaml',
    'platform/cmd/inventory/wearing/remove-carefully.yaml',
    'platform/cmd/inventory/wearing/remove.yaml',
    'platform/cmd/inventory/wearing/wield.yaml',
    'platform/cmd/inventory/wearing/unwield.yaml',
    'platform/cmd/inventory/wearing/equip.yaml',
    'platform/cmd/inventory/wearing/unequip.yaml',
  ] as const;

  it('WearableMixin and WieldableMixin between them contribute them all', () => {
    const contributed = new Set<string>();
    for (const m of [WearableMixin, WieldableMixin]) {
      const host = m(
        SlottableMixin(ContainableMixin(NamedMixin(Idea))) as never,
      ) as unknown as { commandContributions?: Record<string, string[]> };
      const c = host.commandContributions ?? {};
      for (const axis of ['self', 'inventory', 'environment', 'peers']) {
        for (const v of c[axis] ?? []) contributed.add(v);
      }
    }
    for (const view of EQUIP_VIEWS) {
      expect(contributed, `nothing affords ${view}`).toContain(view);
    }
  });

  it('⭐ the INVENTORY axis carries them — you wear what you are holding', () => {
    // `WieldableMixin` declared `environment` only while its own
    // docstring said "a wieldable IN INVENTORY affords `wield`". The
    // axis and the sentence disagreed, and the sentence was right.
    const host = WieldableMixin(
      SlottableMixin(ContainableMixin(NamedMixin(Idea))) as never,
    ) as unknown as { commandContributions?: Record<string, string[]> };
    expect(host.commandContributions?.inventory ?? []).toContain(
      'platform/cmd/inventory/wearing/wield.yaml',
    );
  });
});
