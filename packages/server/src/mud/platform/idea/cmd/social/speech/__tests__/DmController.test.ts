/**
 * DmController — comms is the person's; Messages is the app on their line
 * (the Exchange build).
 *
 * Covers: dm goes through an implant showing a line with Messages; refuses
 * naming `apps install messages` when Messages is uninstalled; sends again
 * on reinstall; a shade-like born-tuned person sends from their own host;
 * an unattuned recipient drops the frame (reception gate unchanged).
 */

import "../../../../../../../test-bootstrap";
import { setFlatSenses } from '../../../../../../lib/species/__tests__/flat-body';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import DmController from '../DmController';
import { StuffApi } from '../../../../../../api/stuff';
import {
  CommandApi,
  type CommandContext,
  type CommandModel,
} from '../../../../../../api/command';
import { CommandDefinition } from '../../../../../../lib/command/CommandDefinition';
import Species from '../../../../../../lib/species/Species';
import BodyPlan from '../../../../species/BodyPlan';
import { OrganismMixin } from '../../../../../../lib/species/Organism';
import { AetherMixin } from '../../../../../../lib/message/Aether';
import { HasLineMixin, type HasLine } from '../../../../../../lib/augmentation/HasLine';
import { AetherHostMixin } from '../../../../../../lib/augmentation/AetherHost';
import { CredentialWalletMixin } from '../../../../../../lib/credential/CredentialWallet';
import { SensorMixin } from '../../../../../../lib/message/Sensor';
import { NamedMixin } from '../../../../../../lib/description/Named';
import { SlottedMixin } from '../../../../../../lib/slot/Slotted';
import Good from '../../../../../../lib/stuff/Good';
import AetherImplant from '../../../../../thing/AetherImplant';
import App from '../../../../App';
import { CommsMixin, type Comms } from '../../../../../../lib/comms/Comms';
import {
  makeStuff,
  stampTemplatePathForTest,
} from '../../../../../../lib/security/__tests__/test-setup';
import { buildAllModalities } from '../../../../../../lib/perception/modalities/__tests__/test-helpers';
import type { Stuff } from '../../../../../../lib/stuff/Stuff';
import type { MessageFrame } from '@saxonberg/types';
import type { MqlManyResult } from '../../../../../../api/mql';
import type { FieldMeta } from '../../../../../../lib/mixin';
import { TestHarnessApi } from '../../../../../../api/test-harness';

class Actor extends CommsMixin(SlottedMixin(
  HasLineMixin(AetherHostMixin(CredentialWalletMixin(AetherMixin(SensorMixin(NamedMixin(OrganismMixin(Good))))))),
)) {
  static fieldMeta: FieldMeta = {};
  override staticSlots = [
    { name: 'cranial', accepts: 'SlottableMixin' as const },
  ];
  public received: MessageFrame[] = [];
  protected override handleMessage(frame: unknown): void {
    this.received.push(frame as MessageFrame);
  }
}

function withPath<T extends Stuff>(obj: T, path: string): T {
  stampTemplatePathForTest(obj, path);
  return obj;
}

let seq = 0;
/** Build an embodied Sensor actor; `attuned` occupies the implant. */
function makeActor(name: string, attuned: boolean): Actor & HasLine & Comms {
  const biped = withPath(
    makeStuff(() => new BodyPlan()),
    `/stuff/idea/species/BodyPlan/biped-dm-test-${seq}`,
  );
  setFlatSenses(biped, [
    { modality: 'vision', count: 2, position: 'frontal' },
    { modality: 'hearing', count: 2, position: 'lateral' },
  ]);
  biped.setSlots([{ name: 'cranial', accepts: 'SlottableMixin' }]);
  const species = withPath(
    makeStuff(() => new Species()),
    `/stuff/idea/species/animalia/dm-test-${seq}`,
  );
  seq += 1;
  species.setBodyPlan(biped);
  const actor = makeStuff(() => new Actor()) as Actor & {
    setSpecies: (s: Species) => void;
  };
  actor.setSpecies(species);
  actor.setName(name);
  if (attuned) {
    const implant = makeStuff(() => new AetherImplant());
    (actor as unknown as Actor).occupy(implant, 'cranial');
  }
  return actor as unknown as Actor & HasLine & Comms;
}

/** Open `a`'s line with Messages on it. */
async function lineWithMessages(a: HasLine): Promise<HasLine> {
  await a.openLine();
  const line = a;
  await line.installApp(App.MESSAGES_PATH);
  return line;
}

/** An attuned actor whose line runs Messages. */
async function withMessages(name: string): Promise<Actor & HasLine & Comms> {
  const a = makeActor(name, true);
  await lineWithMessages(a);
  return a;
}

function dmModel(recipient: Stuff): CommandModel {
  return {
    target: { stuff: [recipient], raw: 'bob' } as MqlManyResult,
    message: 'hello',
  } as unknown as CommandModel;
}

function context(speaker: Stuff, commandSource: Stuff): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: speaker as never,
    location: null,
    commandText: 'dm bob hello',
    executionId: 'test',
    commandId: 'test',
    verb: 'dm',
    command: CommandDefinition.fromYaml(
      `verbs: [dm]\ncontroller: social/DmController\ndescription: stub\n`,
      '<test>',
    ),
    commandSource,
  });
}

describe('DmController', () => {
  beforeEach(() => {
    StuffApi.clearAll();
    buildAllModalities();
    vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) =>
      withPath(makeStuff(() => new App()), path)) as never);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  async function dm(alice: Stuff, bob: Stuff): Promise<CommandContext> {
    const controller = makeStuff(() => new DmController());
    const ctx = context(alice, alice);
    await TestHarnessApi.actAs(ctx.commandGiver, () => controller.execute(dmModel(bob) as never, ctx));
    return ctx;
  }

  const heard = (a: Stuff): boolean =>
    (a as unknown as Actor).received.some((f) => f.topic === 'speech.comms');

  it('sends through an implant with Messages installed', async () => {
    const alice = await withMessages('Alice');
    const bob = await withMessages('Bob');
    const ctx = await dm(alice, bob);
    expect(heard(bob)).toBe(true);
    expect(ctx.getNotes().some((n) => n.kind === 'controller-rejected' || n.kind === 'refused')).toBe(false);
  });

  it('refuses naming the fix when Messages is uninstalled; reinstall sends', async () => {
    const alice = await withMessages('Alice');
    const bob = await withMessages('Bob');
    alice.uninstallApp(App.MESSAGES_PATH);

    const ctx = await dm(alice, bob);
    expect(heard(bob)).toBe(false);
    expect(
      ctx.getNotes().some(
        (n) => n.kind === 'refused' && n.reason === 'aether-no-messages',
      ),
    ).toBe(true);
    // The words are the `aether-no-messages` row's, said at emit (D11).

    await alice.installApp(App.MESSAGES_PATH);
    await dm(alice, bob);
    expect(heard(bob)).toBe(true);
  });

  it('refuses naming a phone when nothing tunes the sender', async () => {
    const alice = makeActor('Alice', false);
    const bob = await withMessages('Bob');
    const ctx = await dm(alice, bob);
    expect(heard(bob)).toBe(false);
    expect(
      ctx.getNotes().some((n) => n.kind === 'refused' && n.reason === 'aether-none'),
    ).toBe(true);
  });

  it('a born-tuned person sends, their line reached by nature', async () => {
    // Tuned by nature: the species carries the sense (the shade's shape).
    const alice = makeActor('Alice', false);
    (alice as unknown as { getSpecies(): Species }).getSpecies().setInnateMixins(['AetherMixin']);
    await lineWithMessages(alice);
    const bob = await withMessages('Bob');
    await dm(alice, bob);
    expect(heard(bob)).toBe(true);
  });

  it('the cohort lands on the people (reply finds it)', async () => {
    const alice = await withMessages('Alice');
    const bob = await withMessages('Bob');
    await dm(alice, bob);
    expect(bob.getLastInboundCohort()).toEqual([alice]);
    expect(alice.getLastOutboundCohort()).toEqual([bob]);
  });

  it('an unattuned recipient drops the dm frame (reception gate)', async () => {
    const alice = await withMessages('Alice');
    const bob = makeActor('Bob', false); // no implant → no verbal-esp
    await dm(alice, bob);
    expect(heard(bob)).toBe(false);
    // The sender still hears their own echo (they are attuned).
    expect(heard(alice)).toBe(true);
  });
});
