/**
 * Held, never silent (aether-devices D8) and reading needs sight (D9).
 *
 * A line that cannot leave is held with a refusal that names the fix,
 * and re-run as typed when the person can send; the held lines are a
 * persistent field on the person. What cannot be taken as it arrives is
 * missed: a message is kept on the recipient's phone list as it is sent,
 * read when their line showed it and unread when it did not (the inbox
 * build, D8), and a broadcast is kept only for whoever missed it.
 */

import "../../../../test-bootstrap";
import { setFlatSenses } from '../../species/__tests__/flat-body';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StuffApi } from '../../../api/stuff';
import { MixinApi } from '../../../api/mixin';
import { ScheduleApi } from '../../../api/schedule';
import { MessageApi } from '../../../api/message';
import { ModuleApi } from '../../../api/module';
import { ExecutionContextApi } from '../../../api/execution-context';
import { TestHarnessApi } from '../../../api/test-harness';
import { SocialApi, type NotificationSpec } from '../../../api/social';
import Species from '../../species/Species';
import BodyPlan from '../../../platform/idea/species/BodyPlan';
import { OrganismMixin } from '../../species/Organism';
import { AetherMixin } from '../../message/Aether';
import { HasLineMixin } from '../../augmentation/HasLine';
import { AetherHostMixin } from '../../augmentation/AetherHost';
import { CredentialWalletMixin } from '../../credential/CredentialWallet';
import { SensorMixin } from '../../message/Sensor';
import { NamedMixin } from '../../description/Named';
import { SlottedMixin } from '../../slot/Slotted';
import Good from '../../stuff/Good';
import AetherImplant from '../../../platform/thing/AetherImplant';
import App from '../../../platform/idea/App';
import { CommsMixin, type Comms } from '../Comms';
import { CommandGiverMixin } from '../../command/CommandGiver';
import {
  makeStuff,
  stampTemplatePathForTest,
} from '../../security/__tests__/test-setup';
import { buildAllModalities } from '../../perception/modalities/__tests__/test-helpers';
import type { Stuff } from '../../stuff/Stuff';
import type { MessageFrame } from '@saxonberg/types';
import type { FieldMeta } from '../../mixin';
import type { AnyConstructor } from '../../../api/mixin';

class Person extends CommsMixin(CommandGiverMixin(SlottedMixin(
  HasLineMixin(AetherHostMixin(CredentialWalletMixin(AetherMixin(SensorMixin(NamedMixin(OrganismMixin(Good))))))),
))) {
  static fieldMeta: FieldMeta = {};
  override staticSlots = [
    { name: 'cranial', accepts: 'SlottableMixin' as const },
  ];
  public received: MessageFrame[] = [];
  public ran: string[] = [];
  /** The person's hook, as `Avatar` has it. */
  protected override filterMessage(frame: MessageFrame): MessageFrame | null {
    if (this.missesFrame(frame)) return null;
    return super.filterMessage(frame);
  }
  protected override handleMessage(frame: unknown): void {
    this.received.push(frame as MessageFrame);
  }
  /** Record what the flush re-runs instead of dispatching it. */
  override async executeCommand(line: string): Promise<void> {
    this.ran.push(line);
  }
}

function withPath<T extends Stuff>(obj: T, path: string): T {
  stampTemplatePathForTest(obj, path);
  return obj;
}

let seq = 0;
function makePerson(name: string): Person & Comms {
  const biped = withPath(
    makeStuff(() => new BodyPlan()),
    `/stuff/idea/species/BodyPlan/biped-held-${seq}`,
  );
  setFlatSenses(biped, [
    { modality: 'vision', count: 2, position: 'frontal' },
    { modality: 'hearing', count: 2, position: 'lateral' },
  ]);
  biped.setSlots([{ name: 'cranial', accepts: 'SlottableMixin' }]);
  const species = withPath(
    makeStuff(() => new Species()),
    `/stuff/idea/species/animalia/held-${seq}`,
  );
  seq += 1;
  species.setBodyPlan(biped);
  const p = makeStuff(() => new Person()) as Person & { setSpecies(s: Species): void };
  p.setSpecies(species);
  p.setName(name);
  return p as unknown as Person & Comms;
}

async function seatImplant(p: Person, messages = true): Promise<AetherImplant> {
  const implant = makeStuff(() => new AetherImplant());
  p.occupy(implant, 'cranial');
  await p.openLine();
  if (messages) await p.installApp(App.MESSAGES_PATH);
  return implant;
}

function dmFrame(text: string): MessageFrame {
  return {
    id: `f-${text}`,
    topic: 'speech.comms',
    tags: ['audience:target'],
    body: `Bob → you: ${text}`,
    meta: { timestamp: 0, modality: 'verbal-esp' },
  } as MessageFrame;
}

const saidTo = (p: Person): string => p.received.map((f) => String(f.body ?? '')).join('\n');

describe('held, never silent', () => {
  beforeEach(() => {
    StuffApi.clearAll();
    buildAllModalities();
    vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) =>
      withPath(makeStuff(() => new App()), path)) as never);
    // Flushes run on the next tick; run them now so the test can read them.
    vi.spyOn(ScheduleApi, 'schedule').mockImplementation(((_ms: number, fn: () => void) => {
      fn();
      return {} as never;
    }) as never);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('each refusal names its fix and says the line is held', async () => {
    const ana = makePerson('Ana');
    const none = ana.sendOrHold('dm bob hi');
    // The row `aether-none` words the fix and the hold (failure-model D11).
    expect(none).toMatchObject({ ok: false, reason: 'aether-none', why: 'none', held: true, facts: { kept: 'yes' } });

    const implant = await seatImplant(ana, false);
    void implant;
    const noApp = ana.sendOrHold('dm bob again');
    expect(noApp?.reason).toBe('aether-no-messages');
    expect(ana.heldOutbound).toEqual(['dm bob hi', 'dm bob again']);
  });

  it('the held lines re-run in order once the person can send', async () => {
    const ana = makePerson('Ana');
    ana.sendOrHold('dm bob one');
    ana.sendOrHold('dm bob two');
    await seatImplant(ana);
    // Any frame the person receives notices the hold can move.
    MessageApi.scene(ana as unknown as Stuff).topic('world.tick').toSelf('tick').send();
    await vi.waitFor(() => expect(ana.ran).toEqual(['dm bob one', 'dm bob two']));
    expect(ana.heldOutbound).toEqual([]);
    expect(saidTo(ana)).toMatch(/Sending what you held: dm bob one/);
  });

  it('the cap refuses and says the line was not kept', () => {
    const ana = makePerson('Ana');
    for (let i = 0; i < 50; i++) ana.sendOrHold(`dm bob ${i}`);
    const r = ana.sendOrHold('dm bob overflow');
    expect(r?.held).toBe(false);
    expect(r?.facts).toEqual({ app: 'Messages', cap: '50' });
    expect(ana.heldOutbound).toHaveLength(50);
  });

  it('⭐ a frame nothing can show is missed: not kept on the body, and never replayed', async () => {
    const ana = makePerson('Ana');
    ana.onMessage(dmFrame('first'));
    expect(ana.received).toHaveLength(0);
    await seatImplant(ana);
    await ana.flushHeld();
    expect(saidTo(ana)).not.toMatch(/first|While you were away/);
    ana.onMessage(dmFrame('second'));
    expect(ana.received.map((f) => f.id)).toEqual(['f-second']);
  });

  it('the held lines are a persistent field on the person (they ride the snapshot), and nothing inbound is', () => {
    const fields = MixinApi.getAllPersistentFields(Person as unknown as AnyConstructor);
    expect(fields).toContain('heldOutbound');
    expect(fields.filter((f) => /^heldInbound/.test(f))).toEqual([]);
  });

  it('a held line written back by a restore re-runs (the restart)', async () => {
    const ana = makePerson('Ana');
    // What a restore writes: the persisted list, onto a fresh body.
    ana.heldOutbound = ['dm bob after the restart'];
    await seatImplant(ana);
    await ana.flushHeld();
    expect(ana.ran).toEqual(['dm bob after the restart']);
  });
});

describe('⭐ what is sent is kept where they read it (the inbox build, D8)', () => {
  const MESSAGES = '/platform/idea/app/messages';
  let filed: { who: string; spec: NotificationSpec }[];

  beforeEach(() => {
    StuffApi.clearAll();
    buildAllModalities();
    filed = [];
    vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) =>
      withPath(makeStuff(() => new App()), path)) as never);
    vi.spyOn(SocialApi, 'notification').mockImplementation(async (who, spec) => void filed.push({ who, spec }));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  /** A person whose line runs Messages, at an identity. */
  async function at(name: string, tuned = true): Promise<Person> {
    const p = makePerson(name);
    vi.spyOn(p, 'getIdentityPath').mockReturnValue(`/platform/agent/Avatar/${name.toLowerCase()}`);
    if (tuned) await seatImplant(p);
    else await p.installApp(MESSAGES);
    return p;
  }
  const messages = (p: Person): App => p.getHostedApps().find((a) => a.getTemplatePath() === MESSAGES) as App;

  it('a dm is filed on Messages for each recipient, in the sender’s name: read where it was shown, unread where not', async () => {
    const ana = await at('Ana');
    const bob = await at('Bob');
    const cal = await at('Cal', false);
    await ana.tell([bob, cal], 'the plan is set');
    expect(filed).toEqual([
      { who: '/platform/agent/Avatar/bob', spec: expect.objectContaining({ app: MESSAGES, key: 'message', from: '/platform/agent/Avatar/ana', facts: { text: 'the plan is set' }, shown: true }) },
      { who: '/platform/agent/Avatar/cal', spec: expect.objectContaining({ shown: false }) },
    ]);
    expect(saidTo(bob)).toMatch(/the plan is set/);
    expect(saidTo(cal)).toBe('');
  });

  it('⭐ quiet prints nothing and still keeps it; toast pops it up', async () => {
    const ana = await at('Ana');
    const bob = await at('Bob');
    messages(bob)._notifyLevel = 'quiet';
    await ana.tell(bob, 'hush');
    expect(saidTo(bob)).toBe('');
    expect(filed[0]!.spec).toMatchObject({ shown: false, facts: { text: 'hush' } });
    messages(bob)._notifyLevel = 'toast';
    await ana.tell(bob, 'ding');
    expect(bob.received.at(-1)!.tags).toContain('attention:toast');
    messages(bob)._notifyLevel = 'line';
    await ana.tell(bob, 'plain');
    expect(bob.received.at(-1)!.tags).not.toContain('attention:toast');
  });

  it('⭐ a broadcast is kept only for whoever could not be shown it', async () => {
    const ana = await at('Ana');
    const bob = await at('Bob');
    const cal = await at('Cal', false);
    await ana.announce([ana, bob, cal], 'the gates close at ten', '/world/testbed');
    expect(saidTo(bob)).toMatch(/the gates close at ten/);
    expect(filed.map((f) => f.who)).toEqual(['/platform/agent/Avatar/cal']);
    expect(filed[0]!.spec).toMatchObject({ app: MESSAGES, key: 'message', facts: { text: 'the gates close at ten' }, shown: false });
  });

  it('⭐ only the person sends in their name, or reads whom they keep and who wrote to them, though somebody holds their body', async () => {
    const ana = await at('Ana');
    const bob = await at('Bob');
    const kept = { here: [], away: [{ identity: '/platform/agent/Avatar/cal', name: 'Cal' }], count: 1 };
    const acts: Record<string, () => Promise<unknown>> = {
      tell: async () => ana.tell(bob, 'x'),
      message: async () => ana.message(kept, 'x'),
      announce: async () => ana.announce([bob], 'x', '/'),
      addressees: async () => ana.addressees([], 'cal'),
      whoToAnswer: async () => ana.whoToAnswer(false),
    };
    class Script {}
    ModuleApi._stampForTest(Script, '/test/somebody/idea/Script#Script');
    for (const [method, act] of Object.entries(acts)) {
      // Bob's own code, and a script of his: he is the one acting.
      for (const by of [bob, new Script()]) {
        await expect(TestHarnessApi.actAs(bob, () => ExecutionContextApi.run(null, by as never, 'act', undefined, async () => act()))).rejects.toThrow(
          new RegExp(method),
        );
      }
    }
    expect(filed).toEqual([]);
    // Her own act, whoever's code runs it (a verb's controller).
    await TestHarnessApi.actAs(ana, () => ExecutionContextApi.run(null, new Script() as never, 'act', undefined, async () => ana.message(kept, 'soon')));
    expect(filed).toEqual([{ who: '/platform/agent/Avatar/cal', spec: expect.objectContaining({ from: '/platform/agent/Avatar/ana', facts: { text: 'soon' } }) }]);
  });

  it('⭐ a folded spoiler is kept folded', async () => {
    const ana = await at('Ana');
    const cal = await at('Cal', false);
    await ana.tell(cal, 'psst <spoiler>the boss is a mimic</spoiler>');
    expect(filed[0]!.spec.facts.text).toBe('psst <spoiler level="1">the boss is a mimic</spoiler>');
  });
});

describe('reading needs sight (D9)', () => {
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

  it('an implant (known) delivers even when the person cannot see', async () => {
    const ana = makePerson('Ana');
    await seatImplant(ana);
    const { PerceptionApi } = await import('../../../api/perception');
    vi.spyOn(PerceptionApi, 'canPerceive').mockReturnValue(false);
    expect(ana.receptionRefusal(dmFrame('x'))).toBeNull();
  });

  it('a screen (read) waits while the person cannot see', async () => {
    const ana = makePerson('Ana');
    const implant = await seatImplant(ana);
    implant.manifestsAs = 'read';
    expect(ana.receptionRefusal(dmFrame('x'))).toBeNull();
    // The fixture has no vitals; losing sight stands in for unconsciousness
    // (the drive stages the real condition).
    const { PerceptionApi } = await import('../../../api/perception');
    vi.spyOn(PerceptionApi, 'canPerceive').mockReturnValue(false);
    expect(ana.receptionRefusal(dmFrame('x'))).toBe('cannot-see');
  });
});

describe('asleep — the mind is open, a phone is not (sleep D6)', () => {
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

  /** The fixture has no vitals: stand in a sleeper's read (the drive and
   * `Vitals.sleep.test` stage the real condition). */
  function asleep(p: Person): void {
    const isVitals = MixinApi.isVitals.bind(MixinApi);
    vi.spyOn(MixinApi, 'isVitals').mockImplementation(((o: Stuff) => o === (p as unknown as Stuff) || isVitals(o)) as never);
    (p as unknown as { getConsciousness(): string }).getConsciousness = () => 'asleep';
    (p as unknown as { isSleeping(): boolean }).isSleeping = () => true;
  }

  it('through a worn tuner that needs no eyes (known), a sleeper sends', async () => {
    const ana = makePerson('Ana');
    await seatImplant(ana);
    asleep(ana);
    expect(ana.sendOrHold('dm bob in my sleep')).toBeNull();
  });

  it('through only a phone (read), the send is held, named asleep', async () => {
    const ana = makePerson('Ana');
    const phone = await seatImplant(ana);
    phone.manifestsAs = 'read';
    asleep(ana);
    expect(ana.sendOrHold('dm bob zzz')).toMatchObject({ ok: false, reason: 'aether-asleep', why: 'asleep', held: true });
    expect(ana.receptionRefusal(dmFrame('x'))).toBe('cannot-see');
  });
});
