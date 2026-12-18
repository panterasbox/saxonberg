/**
 * PointController — `point <creature>` is IO only (the 2026-12-17 ruling):
 * it calls `AcquaintanceMixin.pointOut` once and renders a refusal by its row.
 * What is said and who learns it is the model's (RecognitionLogic.tell).
 */

import '../../../../../../test-bootstrap';
import { describe, it, expect, vi } from 'vitest';
import PointController from '../PointController';
import { AcquaintanceMixin } from '../../../../../lib/social/Acquaintance';
import { SensorMixin } from '../../../../../lib/message/Sensor';
import { ContainableMixin } from '../../../../../lib/spatial/Containable';
import { ContainerMixin } from '../../../../../lib/spatial/Container';
import { NamedMixin } from '../../../../../lib/description/Named';
import { Idea } from '../../../../../lib/stuff/Idea';
import { CommandApi, type CommandModel } from '../../../../../api/command';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import { makeStuff } from '../../../../../lib/security/__tests__/test-setup';
import type { MqlOneResult } from '../../../../../api/mql';
import { TestHarnessApi } from '../../../../../api/test-harness';

class Person extends AcquaintanceMixin(SensorMixin(ContainableMixin(NamedMixin(Idea)))) {}
class Room extends ContainerMixin(Idea) {}

function run(teller: Person, subject: Person) {
  const ctx = CommandApi.createCommandContext({
    commandGiver: teller as never,
    location: makeStuff(() => new Room()) as never,
    commandText: 'point cat',
    executionId: 'test',
    commandId: 'test',
    verb: 'point',
    command: CommandDefinition.fromYaml(
      'verbs: [point]\ncontroller: perception/PointController\ndescription: stub\n',
      '<test>',
    ),
  });
  const model = { subject: { stuff: subject, raw: 'cat' } as MqlOneResult } as CommandModel;
  const controller = makeStuff(() => new PointController());
  TestHarnessApi.actAs(teller, () => controller.execute(model as never, ctx));
  return ctx;
}

describe('PointController', () => {
  it('calls pointOut once with the creature', () => {
    const teller = makeStuff(() => new Person());
    const cat = makeStuff(() => new Person());
    const spy = vi.spyOn(teller, 'pointOut').mockReturnValue({ ok: true, facts: undefined });
    const ctx = run(teller, cat);
    expect(spy).toHaveBeenCalledWith(cat);
    expect(ctx.getNotes()).not.toContainEqual(expect.objectContaining({ kind: 'refused' }));
  });

  it('renders the model\'s refusal by its row (`point-not-known`)', () => {
    const teller = makeStuff(() => new Person());
    const cat = makeStuff(() => new Person());
    vi.spyOn(teller, 'pointOut').mockReturnValue({ ok: false, reason: 'point-not-known', facts: { subject: cat } });
    const ctx = run(teller, cat);
    expect(ctx.getNotes()).toContainEqual(expect.objectContaining({ kind: 'refused', reason: 'point-not-known' }));
  });
});
