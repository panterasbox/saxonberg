/**
 * IntroduceController — the recognition instance-axis trigger (Wave 3).
 *
 * Covers: self-introduce upgrades in-earshot listeners' records (they
 * then render the speaker by name); third-party introduce by someone who
 * recognizes the subject; third-party introduce rejected when the
 * speaker doesn't know the subject; repeat-perception coalescing; NPC
 * (programmatic) dispatch.
 */

import "../../../../../../../test-bootstrap";
import { describe, it, expect } from 'vitest';
import IntroduceController from '../IntroduceController';
import { RECOGNITION, REGARD } from '../../../../../../lib/belief/BeliefStore';
import { BeliefStoreMixin } from '../../../../../../lib/belief/BeliefStore';
import { PerceptionMixin } from '../../../../../../lib/perception/Perception';
import { SensorMixin } from '../../../../../../lib/message/Sensor';
import { VocalMixin } from '../../../../../../lib/message/Vocal';
import { AcquaintanceMixin } from '../../../../../../lib/social/Acquaintance';
import { ContainableMixin } from '../../../../../../lib/spatial/Containable';
import { ContainerMixin } from '../../../../../../lib/spatial/Container';
import { NamedMixin } from '../../../../../../lib/description/Named';
import { VisibleMixin } from '../../../../../../lib/description/Visible';
import { OrganismMixin } from '../../../../../../lib/species/Organism';
import { PersonaMixin } from '../../../../../../lib/character/Persona';
import { Idea } from '../../../../../../lib/stuff/Idea';
import { ContainmentApi } from '../../../../../../api/containment';
import {
  CommandApi,
  type CommandContext,
  type CommandModel,
} from '../../../../../../api/command';
import { CommandDefinition } from '../../../../../../lib/command/CommandDefinition';
import {
  makeStuff,
  makeStuffAtPath,
  asModule,
} from '../../../../../../lib/security/__tests__/test-setup';
import type { MqlOneResult } from '../../../../../../api/mql';
import { TestHarnessApi } from '../../../../../../api/test-harness';

// A speaker / introducee: can speak, perceive, hold beliefs, and is a
// recognizable being (Organism + Named + Visible).
// ⚠ **PersonaMixin is what makes it a PERSON.** Recognition is a
// person-only gate — an animal cannot be a stranger, disguised, or
// impersonated, so a non-person organism publishes its name. A fixture
// that stands in for somebody must compose the thing that makes one.
class Person extends PersonaMixin(
  AcquaintanceMixin(VocalMixin(
    BeliefStoreMixin(
      PerceptionMixin(
        SensorMixin(
          OrganismMixin(VisibleMixin(NamedMixin(ContainableMixin(Idea)))),
        ),
      ),
    ),
  )),
) {}

class Room extends ContainerMixin(Idea) {}

let counter = 0;
function makePerson(name: string, appearance: string): Person {
  const p = makeStuffAtPath(() => new Person(), `/obj/npc/person-${counter++}`);
  p.setName(name);
  p.setShortDescription(appearance);
  return p;
}

function stubCommand(): CommandDefinition {
  return CommandDefinition.fromYaml(
    `verbs: [introduce]\ncontroller: social/IntroduceController\ndescription: stub\n`,
    '<test>',
  );
}

function context(speaker: Person, room: Room): CommandContext {
  return CommandApi.createCommandContext({
    // The fixture composes Vocal/BeliefStore but not the full
    // CommandGiver surface the dispatcher type wants; the controller
    // only reads `commandGiver` as the speaker, so a cast is honest.
    commandGiver: speaker as never,
    location: room as never,
    commandText: 'introduce',
    executionId: 'test',
    commandId: 'test',
    verb: 'introduce',
    command: stubCommand(),
  });
}

function ref(stuff: Person): MqlOneResult {
  return { stuff, raw: 'subject' } as MqlOneResult;
}

function model(subject?: Person): CommandModel {
  return (subject ? { subject: ref(subject) } : {}) as CommandModel;
}

describe('IntroduceController', () => {
  it('self-introduce upgrades in-earshot listeners; they then see the name', () => {
    const room = makeStuff(() => new Room());
    const tolla = makePerson('Tolla', 'tall stranger');
    const listener = makePerson('Pat', 'a short person');
    ContainmentApi.move(tolla, room);
    ContainmentApi.move(listener, room);

    const controller = makeStuff(() => new IntroduceController());
    ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(model(), ctx$)))(context(tolla, room));

    const rec = listener.recall(RECOGNITION, tolla.getTemplatePath()!);
    expect(rec?.knownAs).toBe('Tolla');
    expect(tolla.describeFor(listener)).toBe('Tolla');
  });

  it('a listener who never heard the intro still sees salient features', () => {
    const room = makeStuff(() => new Room());
    const elsewhere = makeStuff(() => new Room());
    const tolla = makePerson('Tolla', 'tall stranger');
    const absent = makePerson('Gus', 'a stout person');
    ContainmentApi.move(tolla, room);
    ContainmentApi.move(absent, elsewhere); // out of earshot

    const controller = makeStuff(() => new IntroduceController());
    ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(model(), ctx$)))(context(tolla, room));

    expect(absent.recall(RECOGNITION, tolla.getTemplatePath()!)).toBeNull();
    expect(tolla.describeFor(absent)).toBe('a tall stranger');
  });

  it('third-party introduce by someone who knows the subject upgrades listeners', () => {
    const room = makeStuff(() => new Room());
    const alice = makePerson('Alice', 'a woman');
    const bob = makePerson('Bob', 'tall stranger');
    const listener = makePerson('Pat', 'a short person');
    ContainmentApi.move(alice, room);
    ContainmentApi.move(bob, room);
    ContainmentApi.move(listener, room);

    // Alice already recognizes Bob.
    alice.know(RECOGNITION, bob.getTemplatePath()!, { knownAs: 'Bob' });

    const controller = makeStuff(() => new IntroduceController());
    ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(model(bob), ctx$)))(context(alice, room));

    expect(listener.recall(RECOGNITION, bob.getTemplatePath()!)?.knownAs).toBe(
      'Bob',
    );
    expect(bob.describeFor(listener)).toBe('Bob');
  });

  it('third-party introduce is rejected when the speaker does not know the subject', () => {
    const room = makeStuff(() => new Room());
    const alice = makePerson('Alice', 'a woman');
    const bob = makePerson('Bob', 'tall stranger');
    const listener = makePerson('Pat', 'a short person');
    ContainmentApi.move(alice, room);
    ContainmentApi.move(bob, room);
    ContainmentApi.move(listener, room);

    const controller = makeStuff(() => new IntroduceController());
    ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(model(bob), ctx$)))(context(alice, room));

    // No record written for the listener — Alice couldn't vouch.
    expect(listener.recall(RECOGNITION, bob.getTemplatePath()!)).toBeNull();
  });

  it('repeat-perception via learnIdentity coalesces to one advancing record', () => {
    const room = makeStuff(() => new Room());
    const watcher = makePerson('Watcher', 'an observer');
    const subject = makePerson('Subject', 'tall stranger');
    ContainmentApi.move(watcher, room);
    ContainmentApi.move(subject, room);

    asModule('/platform/idea/api/RecognitionLogic#RecognitionLogic', () => watcher.learnIdentityOf(subject, null));
    asModule('/platform/idea/api/RecognitionLogic#RecognitionLogic', () => watcher.learnIdentityOf(subject, null));

    expect(watcher.recallRealm(RECOGNITION).size).toBe(1);
    const rec = watcher.recall(RECOGNITION, subject.getTemplatePath()!);
    expect(rec?.knownAs).toBeNull(); // stranger, name not learned
    // Still renders salient features, not a record-less crash.
    expect(subject.describeFor(watcher)).toBe('a tall stranger');
  });

  it('a self-introduce is a `tell` each listener hears — no regard in code (tropes W4)', async () => {
    const room = makeStuff(() => new Room());
    const tolla = makePerson('Tolla', 'tall stranger');
    const listener = makePerson('Pat', 'a short person');
    ContainmentApi.move(tolla, room);
    ContainmentApi.move(listener, room);

    const controller = makeStuff(() => new IntroduceController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(model(), ctx$)))(context(tolla, room));

    // What being told means is *Making an Acquaintance*'s reading — a roster's.
    expect(listener.regardFor(tolla)).toBe(0);
    // The introducee holds no self-regard (skipped in the loop).
    expect(tolla.recall(REGARD, tolla.getTemplatePath()!)).toBeNull();
  });

  it('an introduce after repeat-perception upgrades the same record', () => {
    const room = makeStuff(() => new Room());
    const tolla = makePerson('Tolla', 'tall stranger');
    const listener = makePerson('Pat', 'a short person');
    ContainmentApi.move(tolla, room);
    ContainmentApi.move(listener, room);

    // Listener has seen Tolla around (stranger record) before the intro.
    asModule('/platform/idea/api/RecognitionLogic#RecognitionLogic', () => listener.learnIdentityOf(tolla, null));
    expect(listener.recall(RECOGNITION, tolla.getTemplatePath()!)?.knownAs).toBeNull();

    const controller = makeStuff(() => new IntroduceController());
    ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => controller.execute(model(), ctx$)))(context(tolla, room));

    // Same single record, now named.
    expect(listener.recallRealm(RECOGNITION).size).toBe(1);
    expect(listener.recall(RECOGNITION, tolla.getTemplatePath()!)?.knownAs).toBe(
      'Tolla',
    );
  });
});
