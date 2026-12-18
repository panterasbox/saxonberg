/**
 * TreatController / UndressController — the medic vertical.
 *
 * treat: consumes a reachable dressing (gated on isDressing, not
 * instanceof Bandage), sets the wound `dressed` + arrests the bleed, mints
 * a medicine deed into the treater's Transcript, and the outcome grades by
 * competence (low vs high). undress: the clot gate — a premature removal
 * (above CLOT_SEVERITY) reopens the bleed; after clot it is safe.
 *
 * Mongo is faked (the PracticeController harness) so the Transcript writes;
 * MessageApi.scene is stubbed.
 */

import "../../../../../../test-bootstrap";
import { spySaveMany } from '../../../../../lib/persistence/__tests__/pm-fake';
import { AdvancementMixin } from "../../../../../lib/advancement/Advancement";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { rememberDisciplines } from '../../../../../lib/advancement/__tests__/discipline-fixtures';
import TreatController from '../TreatController';
import UndressController from '../UndressController';
import Bandage from '../../../../thing/Bandage';
import { DressingMixin } from '../../../../../lib/vitals/Dressing';
import Good from '../../../../../lib/stuff/Good';
import Place from '../../../../../lib/stuff/Place';
import { Creature } from '../../../../../lib/creature/Creature';
import { MessageApi } from '../../../../../api/message';
import { GrammarApi } from '../../../../../api/grammar';
import { ContainmentApi } from '../../../../../api/containment';
import { StuffApi } from '../../../../../api/stuff';
import { WorldClockApi } from '../../../../../api/worldclock';
import '../../../registry/WorldClockRegistry'; // registers the class the reconcile probes for
import { PersistenceManager } from '../../../../../../backend/PersistenceManager';
import {
  makeStuff,
  stampTemplatePathForTest,
  asSystem,
} from '../../../../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { Quantity } from '../../../../../lib/quantity';
import type { CommandContext } from '../../../../../api/command';
import type { Trauma } from '../../../Condition';
import BodyPlan from '../../../species/BodyPlan';
import Species from '../../../../../lib/species/Species';
import { OUTCOMES, type Outcome } from '../../../../../lib/advancement/ActSignature';
import { standShippedConditions } from '../../../../../lib/vitals/__tests__/conditions';
import { standMaterials, TEST_TISSUES } from '../../../../../lib/material/__tests__/materials';
import { TestHarnessApi } from '../../../../../api/test-harness';
import { setFlatParts } from '../../../../../lib/species/__tests__/flat-body';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';
import { CommandApi } from '../../../../../api/command';
import { Mml } from '../../../../../api/mml';
import ReasonCatalogue from '../../../catalogue/ReasonCatalogue';

// A dressing-capable item that is NOT a Bandage — proves the gate is
// `isDressing`, not `instanceof Bandage`.
class CleanRag extends DressingMixin(Good) {
  static _mixinName = 'CleanRag';
}

let store: Map<string, Record<string, unknown>>;
let idCounter = 0;

function fakeMongo(): void {
  store = new Map();
  idCounter = 0;
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(
    async (_c: string, query: Record<string, unknown>) =>
      [...store.values()].filter((d) =>
        Object.entries(query).every(([k, v]) => d[k] === v)
      ) as never
  );
  vi.spyOn(pm, 'save').mockImplementation(
    async (_c: string, doc: Record<string, unknown>) => {
      const id = (doc._id as string | undefined) ?? `id-${idCounter++}`;
      store.set(id, { ...doc, _id: id });
      return id;
    }
  );
  spySaveMany(pm);
}

/** What the treater read, and what the room saw — flattened. */
let selfSaid: string[] = [];
let peersSaw: string[] = [];
function stubScene(): void {
  selfSaid = [];
  peersSaw = [];
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.toSelf = (m: unknown) => {
      selfSaid.push(Mml.flatten(String(m)));
      return b;
    };
    b.toPeers = (m: unknown) => {
      peersSaw.push(Mml.flatten(String(m)));
      return b;
    };
    b.send = () => {};
    return b as never;
  });
}

/** A shipped medicine reason row, worded as the game words it (one-clock W4). */
function wordRow(code: string, facts: Readonly<Record<string, unknown>>, dir = 'medicine'): { line: Mml; topic: string } | null {
  const file = fileURLToPath(new URL(`../../../../../../../../content/platform/content/reasons/${dir}/${code}.yaml`, import.meta.url));
  const data = parseYaml(readFileSync(file, 'utf8')) as Record<string, unknown>;
  const row = makeStuff(() => new ReasonCatalogue()).parse(data, `/platform/reasons/${dir}/${code}`);
  expect(row.mismatch(facts)).toBeNull();
  return { line: row.say(facts), topic: row.getTopic() };
}

let note: ReturnType<typeof vi.fn>;
let refused: ReturnType<typeof vi.fn>;
function ctxFor(actor: unknown, location: unknown): CommandContext {
  note = vi.fn();
  refused = vi.fn();
  return { commandGiver: actor, location, note, refuse: refused } as unknown as CommandContext;
}

function woundOf(c: Creature): Trauma {
  return c.getConditions().find((x) => x.kind === 'trauma') as Trauma;
}

beforeEach(async () => {

  await standShippedConditions(); // load-on-use W6: the shipped roster, as a world loads it with the body
  // A credit or a band read stands on the discipline dictionary (D11).
  await rememberDisciplines();
  installV1QuantityMarshallers();
  fakeMongo();
  WorldClockApi._setNowProviderForTesting(() => 100);
  stubScene();
  vi.spyOn(CommandApi, 'wordReason').mockImplementation(async (code, facts) => wordRow(code, facts));
  standMaterials(TEST_TISSUES); // body-plan tissues (load-on-use W8)
});
afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
  StuffApi.clearAll();
});

/**
 * A medic in a room, `dressing` to hand beside them, with a bleeding foot
 * wound. ⚠ On the floor, not carried: the fixture creature has no hands and
 * no plan, and since size and carrying W8 a body that does not carry takes
 * nothing (`move` refuses) — the carried case is TreatController.pouch.test.ts.
 */
function medicWith(dressing: Good, path: string, severity = 1.5): {
  medic: MedicCreature;
  room: Place;
} {
  const room = makeStuff(() => new Place());
  const medic = makeStuff(() => new MedicCreature());
  stampTemplatePathForTest(medic, path);
  ContainmentApi.move(medic, room);
  ContainmentApi.move(dressing, room);
  medic.afflict({
    kind: 'trauma',
    type: 'laceration',
    site: 'body.leg.left.foot',
    severity,
    bleeding: true,
  });
  return { medic, room };
}

// The medicine-band read + the treat credit run ON the medic since the
// OO sweep — compose the transcript face onto the fixture creature.
class MedicCreature extends AdvancementMixin(Creature) {}

describe('TreatController', () => {
  it('⭐ the patient decides: a reason with no words, and a plan that runs now', async () => {
    const { medic } = medicWith(makeStuff(() => new CleanRag()), '/test/medic-plan');
    const plan = medic.treatmentPlanFor({ by: medic, offered: null });
    expect(plan.ok).toBe(true);
    if (plan.ok) expect(plan.durationMs).toBe(0);
    const rock = makeStuff(() => new Good());
    const bare = makeStuff(() => new MedicCreature());
    expect(bare.treatmentPlanFor({ by: bare, offered: rock })).toMatchObject({
      ok: false,
      reason: 'no-wound',
    });
  });

  it('consumes any isDressing item, sets dressed, arrests the bleed, mints a deed', async () => {
    const rag = makeStuff(() => new CleanRag()); // not a Bandage
    const { medic, room } = medicWith(rag, '/platform/agent/Avatar/medic-a');
    const ctrl = makeStuff(() => new TreatController());

    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({}, ctx$)))(ctxFor(medic, room));

    const w = woundOf(medic);
    expect(w.dressed).toBe(true);
    expect(w.bleeding).toBe(false);
    // The dressing was consumed.
    expect(StuffApi.findById(rag.stuffId)).toBeFalsy();
    // A nursing deed was written.
    const rows = await asSystem(() => medic.transcriptEntries('nursing'));
    expect(rows.length).toBeGreaterThanOrEqual(1);
    expect(rows.every((r) => r.kind === 'deed')).toBe(true);
  });

  it('a Bandage is a valid dressing too', async () => {
    const bandage = makeStuff(() => new Bandage());
    const { medic, room } = medicWith(bandage, '/platform/agent/Avatar/medic-b');
    const ctrl = makeStuff(() => new TreatController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({}, ctx$)))(ctxFor(medic, room));
    expect(woundOf(medic).dressed).toBe(true);
    expect(StuffApi.findById(bandage.stuffId)).toBeFalsy();
  });

  it('rejects when there is no wound to dress', async () => {
    const room = makeStuff(() => new Place());
    const medic = makeStuff(() => new MedicCreature());
    stampTemplatePathForTest(medic, '/platform/agent/Avatar/medic-c');
    ContainmentApi.move(medic, room);
    ContainmentApi.move(makeStuff(() => new Bandage()), room);
    const ctrl = makeStuff(() => new TreatController());

    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({}, ctx$)))(ctxFor(medic, room));
    // ⭐ Worded by its row (one-clock G4): the controller passes it on.
    expect(refused).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'no-wound', facts: expect.objectContaining({ self: 'yes' }) }),
    );
    expect(Mml.flatten(String(wordRow('no-wound', { self: 'yes', patient: medic })!.line))).toBe(
      "You aren't in any danger you can stop right now.",
    );
  });

  it('grades the outcome by competence — high beats low', async () => {
    const standardOutcome = (rows: { difficulty: string; outcome: Outcome }[]) =>
      rows.find((r) => r.difficulty === 'standard')!.outcome;

    // Low: an untrained treater.
    const low = medicWith(makeStuff(() => new Bandage()), '/platform/agent/Avatar/low');
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new TreatController()).execute({}, ctx$)))(ctxFor(low.medic, low.room));
    const lowRows = await asSystem(() => low.medic.transcriptEntries('nursing'));
    const lowOutcome = standardOutcome(lowRows);

    // High: seed nursing competence with hard/critical deeds (difficulty
    // 'hard' so the treat's 'standard' row is distinguishable).
    const high = medicWith(makeStuff(() => new Bandage()), '/platform/agent/Avatar/high');
    for (let i = 0; i < 10; i++) {
      await high.medic.creditDeed({
        discipline: 'nursing',
        difficulty: 'hard',
        outcome: 'critical',
      });
    }
    expect(await high.medic.competenceBandFor('nursing')).not.toBe(
      'untrained'
    );
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new TreatController()).execute({}, ctx$)))(ctxFor(high.medic, high.room));
    const highRows = await asSystem(() => high.medic.transcriptEntries('nursing'));
    const highOutcome = standardOutcome(highRows);

    expect(OUTCOMES.indexOf(highOutcome)).toBeGreaterThan(
      OUTCOMES.indexOf(lowOutcome)
    );
  });
});

describe('UndressController — the clot gate', () => {
  it('premature removal (above the clot threshold) reopens the bleed', async () => {
    const { medic, room } = medicWith(
      makeStuff(() => new Bandage()),
      '/platform/agent/Avatar/undress-a',
      2
    );
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new TreatController()).execute({}, ctx$)))(ctxFor(medic, room));
    expect(woundOf(medic).dressed).toBe(true);

    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new UndressController()).execute({}, ctx$)))(ctxFor(medic, room));
    const w = woundOf(medic);
    expect(w.dressed).toBe(false);
    expect(w.bleeding).toBe(true); // severity 2 > CLOT → reopened
  });

  it('a clotted (low-severity) wound is safe to undress', async () => {
    const { medic, room } = medicWith(
      makeStuff(() => new Bandage()),
      '/platform/agent/Avatar/undress-b',
      2
    );
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new TreatController()).execute({}, ctx$)))(ctxFor(medic, room));
    // Simulate the dressed wound having clotted (severity decayed low).
    woundOf(medic).severity = 0.2;

    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new UndressController()).execute({}, ctx$)))(ctxFor(medic, room));
    const w = woundOf(medic);
    expect(w.dressed).toBe(false);
    expect(w.bleeding).toBeFalsy(); // clotted → safe
  });

  it('the body answers directly: nothing dressed refuses; two dressed is a choice (W8)', async () => {
    const { medic, room } = medicWith(
      makeStuff(() => new Bandage()),
      '/platform/agent/Avatar/undress-c',
      2
    );
    expect(medic.undressWound()).toEqual({ ok: false, reason: 'no-dressing' });
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new TreatController()).execute({}, ctx$)))(ctxFor(medic, room));
    const first = woundOf(medic);
    const second = { ...first, part: 'body.head', severity: 0.5 } as Trauma;
    (medic.getConditions() as Trauma[]).push(second);
    const answer = medic.undressWound();
    expect(answer.ok).toBe('choose');
    if (answer.ok !== 'choose') return;
    expect(answer.facts.preferred).toBe(first);
    const done = medic.undressWound(answer.facts.preferred);
    expect(done.ok).toBe(true);
    expect(first.dressed).toBe(false);
    expect(second.dressed).toBe(true);
  });
});

/**
 * Stabilization — the first time a non-combat Discipline decides whether
 * someone lives.
 *
 * The distinction the whole seam turns on: `treat` on a dying body
 * RESCUES, it does not HEAL. Whatever drove them under is untouched, so a
 * body still below its threshold falls back into the window on the next
 * reconcile. Stabilizing someone in a snowdrift buys them time, not a
 * life.
 */
describe('TreatController — stabilization', () => {
  /** A patient in the dying window, and a medic with a dressing. */
  function dyingPatient(): {
    medic: MedicCreature;
    patient: Creature;
    room: Place;
    dressing: Good;
  } {
    const room = makeStuff(() => new Place());
    const medic = makeStuff(() => new MedicCreature());
    stampTemplatePathForTest(medic, '/platform/agent/Avatar/medic-stab');
    const patient = makeStuff(() => new MedicCreature());
    stampTemplatePathForTest(patient, '/platform/agent/Avatar/patient-stab');
    patient.setLifecycleState('alive');
    const dressing = makeStuff(() => new Bandage());
    // ⭐ A boiled bandage (cleanliness D14): a dressing is as good as it
    // is clean, and these tests are about the rescue, not the linen.
    dressing.recordHeat(373, 300);
    ContainmentApi.move(medic, room);
    ContainmentApi.move(patient, room);
    ContainmentApi.move(dressing, room);
    return { medic, patient, room, dressing };
  }

  it('pulls a dying body out of the window — with NO wound to dress', async () => {
    const { medic, patient, room } = dyingPatient();
    // Dying of cold: there is nothing to bandage, and the old controller
    // would have refused with "no wound to dress".
    patient.beginDying('hypothermia', 300);
    expect(patient.isDying()).toBe(true);

    const ctrl = makeStuff(() => new TreatController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({ target: { stuff: patient } } as never, ctx$)))(ctxFor(medic, room));

    expect(patient.isDying()).toBe(false);
    expect(patient.getLifecycleState()).not.toBe('dead');
  });

  it('rescued is NOT healed — what was killing them is untouched', async () => {
    const { medic, patient, room } = dyingPatient();
    // Bleeding out: blood already on the floor, wound still open.
    patient.setVitalSign('bloodVolume', Quantity.of(0.4, 'L'));
    patient.afflict({
      kind: 'trauma',
      type: 'laceration',
      site: 'body.arm.left',
      severity: 8,
      bleeding: true,
    });
    patient.beginDying('exsanguination', 300);

    const ctrl = makeStuff(() => new TreatController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({ target: { stuff: patient } } as never, ctx$)))(ctxFor(medic, room));

    // ⭐ First aid (one-clock D2): bare hands press the bleed shut — the
    // bandage beside them is for later — and the body is out of the window…
    expect(patient.isDying()).toBe(false);
    expect(patient.getLifecycleState()).not.toBe('dead');
    const p = patient.getPresentation();
    expect(selfSaid.at(-1)).toBe(
      `You press both hands hard over ${p}'s wound. The bleeding slows to a seep.\n` +
        `${GrammarApi.cap(p)} is no longer dying. The wound still needs stitching.`,
    );
    expect(peersSaw.at(-1)).toBe(`${GrammarApi.cap(medic.getPresentation())} presses both hands over ${p}'s wound.`);
    const cut = woundOf(patient);
    expect(cut.bleeding).toBe(false);
    expect(cut.dressed).not.toBe(true);

    // …but the blood is still gone. The medic bought time, not a cure:
    // the body stays down on low blood until fluids or a transfusion, and
    // with nothing left bleeding the floor does not re-open the window
    // (R2, covered end-to-end in dying-per-driver).
    expect(patient.getVitalSign('bloodVolume').rawValue()).toBeLessThanOrEqual(
      patient.getVitalBand('bloodVolume').survivableMin,
    );
  });

  it('mints a nursing deed for the stabilization', async () => {
    const { medic, patient, room } = dyingPatient();
    patient.beginDying('hypothermia', 300);

    const ctrl = makeStuff(() => new TreatController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({ target: { stuff: patient } } as never, ctx$)))(ctxFor(medic, room));

    const rows = await asSystem(() => medic.transcriptEntries('nursing'));
    expect(rows.length).toBeGreaterThanOrEqual(1);
    expect(rows.every((r) => r.kind === 'deed')).toBe(true);
  });

  it('a failed attempt does not stabilize — and still spends the dressing', async () => {
    const { medic, patient, room, dressing } = dyingPatient();
    patient.beginDying('hypothermia', 300);
    // A worthless dressing in untrained hands → the failure outcome.
    vi.spyOn(
      dressing as unknown as { getDressingQuality(): number },
      'getDressingQuality',
    ).mockReturnValue(0);

    const ctrl = makeStuff(() => new TreatController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({ target: { stuff: patient } } as never, ctx$)))(ctxFor(medic, room));

    expect(patient.isDying()).toBe(true);
    expect(StuffApi.findById(dressing.stuffId)).toBeFalsy();
  });

  it('a body that is neither wounded nor dying is still refused', async () => {
    const { medic, patient, room } = dyingPatient();
    const ctrl = makeStuff(() => new TreatController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({ target: { stuff: patient } } as never, ctx$)))(ctxFor(medic, room));
    expect(refused).toHaveBeenCalledWith(expect.objectContaining({ reason: 'no-wound' }));
    const said = Mml.flatten(String(wordRow('no-wound', { patient })!.line));
    expect(said).toMatch(/ isn't in any danger you can stop right now\.$/);
  });
});

/* ─────────── W9: resolution.by — a burn wants fluid, a cut a bandage ─────────── */

describe('TreatController — the treatment matches the condition', () => {
  /** A medic in a room, carrying `item`, with the given wound. */
  function medicWithWound(
    item: Good | null,
    wound: Trauma,
    path: string,
  ): { medic: MedicCreature; room: Place } {
    const room = makeStuff(() => new Place());
    const medic = makeStuff(() => new MedicCreature());
    stampTemplatePathForTest(medic, path);
    ContainmentApi.move(medic, room);
    if (item) ContainmentApi.move(item, room);
    medic.afflict(wound);
    return { medic, room };
  }

  it('⭐⭐ a bandage on a BURN is refused, and TOLD WHY', async () => {
    // The teaching. Before this, `treat` picked the worst wound and
    // applied whatever was to hand, so a bandage on a burn worked exactly
    // as well as water on it — and `Condition.resolution` /
    // `TraumaBehavior.resolution` had no reader anywhere in the tree.
    const bandage = makeStuff(() => new Bandage());
    const burn: Trauma = {
      kind: 'trauma',
      type: 'burn',
      site: 'body.torso',
      severity: 1.5,
    };
    const { medic, room } = medicWithWound(
      bandage,
      burn,
      '/platform/agent/Avatar/medic-burn',
    );
    const ctrl = makeStuff(() => new TreatController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({}, ctx$)))(ctxFor(medic, room));

    expect(note).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'wrong-treatment' }),
    );
    // …and the refusal NAMES what it wants, which is the whole point.
    const detail = String(
      (note.mock.calls[0]![0] as { detail: string }).detail,
    );
    expect(detail).toContain('water');
    // Nothing happened to the burn, and the bandage is still there.
    expect(burn.dressed).toBeFalsy();
    expect(StuffApi.findById(bandage.stuffId)).toBeTruthy();
  });

  it('⭐ a bandage on a FRACTURE is refused — it wants setting (recovery D4)', async () => {
    const bandage = makeStuff(() => new Bandage());
    const fracture: Trauma = {
      kind: 'trauma',
      type: 'fracture',
      site: 'body.leg.left',
      severity: 1.5,
    };
    const { medic, room } = medicWithWound(
      bandage,
      fracture,
      '/platform/agent/Avatar/medic-fracture',
    );
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new TreatController()).execute({}, ctx$)))(ctxFor(medic, room));
    expect(note).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'wrong-treatment' }),
    );
    const detail = String(
      (note.mock.calls[0]![0] as { detail: string }).detail,
    );
    expect(detail).toContain('setting');
    expect(fracture.dressed).toBeFalsy(); // untouched — a bandage does nothing
  });

  it('⭐ a bandage on an INTERIOR wound is refused — there is nothing to dress', async () => {
    // ⚠ The wound TYPE here is a `puncture`, which resolves by `dressing`
    // like any other bleed — so without the site gate a player could
    // bandage a punctured liver. What makes a wound undressable is WHERE
    // it is, and that fact lives on the body plan, not on the trauma.
    const plan = makeStuff(() => new BodyPlan());
    plan.setName('treat-biped');
    setFlatParts(plan, [
      { key: 'body.torso', parent: null, tissues: [] },
      {
        key: 'body.torso.liver',
        parent: 'body.torso',
        governs: ['clearance'],
        tissues: [{ tissuePath: '/stuff/idea/material/tissue/flesh', share: 1.0 }],
      },
    ]);
    stampTemplatePathForTest(plan, '/stuff/idea/species/BodyPlan/treat-interior');
    const species = makeStuff(() => new Species());
    species.setBodyPlan(plan);
    stampTemplatePathForTest(species, '/stuff/idea/species/test/treat-interior');

    const bandage = makeStuff(() => new Bandage());
    const inside: Trauma = {
      kind: 'trauma',
      type: 'puncture',
      site: 'body.torso.liver',
      severity: 2,
      bleeding: true,
    };
    const { medic, room } = medicWithWound(
      bandage,
      inside,
      '/platform/agent/Avatar/medic-interior',
    );
    medic.setSpecies(species);
    const ctrl = makeStuff(() => new TreatController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({}, ctx$)))(ctxFor(medic, room));

    expect(note).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'wound-interior' }),
    );
    expect(inside.dressed).toBeFalsy();
    expect(inside.bleeding).toBe(true);
  });

  it('a bandage on a CUT still works, exactly as before', async () => {
    const bandage = makeStuff(() => new Bandage());
    const cut: Trauma = {
      kind: 'trauma',
      type: 'laceration',
      site: 'body.arm.left',
      severity: 1.2,
      bleeding: true,
    };
    const { medic, room } = medicWithWound(
      bandage,
      cut,
      '/platform/agent/Avatar/medic-cut',
    );
    const ctrl = makeStuff(() => new TreatController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({}, ctx$)))(ctxFor(medic, room));
    expect(note).not.toHaveBeenCalled();
    expect(cut.dressed).toBe(true);
  });

  it('⚠ a bruise wants TIME, and says so — neither a bandage nor water', async () => {
    const bandage = makeStuff(() => new Bandage());
    const bruise: Trauma = {
      kind: 'trauma',
      type: 'contusion',
      site: 'body.torso',
      severity: 0.8,
    };
    const { medic, room } = medicWithWound(
      bandage,
      bruise,
      '/platform/agent/Avatar/medic-bruise',
    );
    const ctrl = makeStuff(() => new TreatController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({}, ctx$)))(ctxFor(medic, room));
    const detail = String(
      (note.mock.calls[0]![0] as { detail: string }).detail,
    );
    expect(detail).toContain('rest');
  });

  it('⚠ a foreign body wants EXTRACTION — a bandage seals the thing in (D6)', async () => {
    const bandage = makeStuff(() => new Bandage());
    const embedded: Trauma = {
      kind: 'trauma',
      type: 'foreign-body',
      site: 'body.leg.left.foot',
      severity: 2,
      foreignBody: 'a poisoned needle',
      bleeding: true,
    };
    const { medic, room } = medicWithWound(
      bandage,
      embedded,
      '/platform/agent/Avatar/medic-embed',
    );
    const ctrl = makeStuff(() => new TreatController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({}, ctx$)))(ctxFor(medic, room));
    const detail = String(
      (note.mock.calls[0]![0] as { detail: string }).detail,
    );
    expect(detail).toContain('extraction');
  });

  it('the mismatch is reported even with nothing to hand (bare hands are `medicine`)', async () => {
    // ⭐ Bare hands are a treatment, not an absence — which is what lets
    // `treat` reach an illness at all. `tendInfection` had been complete
    // and commented in this file since it was written, WITH NO CALLER.
    // ⚠ A cut that has stopped bleeding: a BLEEDING one is pressed by hand
    // now (one-clock G1 a, below).
    const cut: Trauma = {
      kind: 'trauma',
      type: 'laceration',
      site: 'body.arm.left',
      severity: 1.2,
      bleeding: false,
    };
    const { medic, room } = medicWithWound(
      null,
      cut,
      '/platform/agent/Avatar/medic-bare',
    );
    const ctrl = makeStuff(() => new TreatController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({}, ctx$)))(ctxFor(medic, room));
    const detail = String(
      (note.mock.calls[0]![0] as { detail: string }).detail,
    );
    expect(detail).toContain('bandage');
  });

  it('⭐ G1 a: bare hands on your own bleed, not yet a dying clock — pressure, in your own words', async () => {
    const cut: Trauma = {
      kind: 'trauma',
      type: 'laceration',
      site: 'body.arm.left',
      severity: 1.2,
      bleeding: true,
    };
    const { medic, room } = medicWithWound(null, cut, '/platform/agent/Avatar/medic-self-press');
    const ctrl = makeStuff(() => new TreatController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({}, ctx$)))(ctxFor(medic, room));
    expect(selfSaid.at(-1)).toBe('You clamp a hand over your own wound and hold it. The bleeding slows.');
    // No room line for your own wound: the transcript gives none.
    expect(peersSaw).toEqual([]);
    expect(woundOf(medic).bleeding).toBe(false);
    expect(woundOf(medic).dressed).not.toBe(true);
  });

  it('⭐ the breath and the heart, in the transcript\'s words (one-clock D2)', () => {
    const patient = makeStuff(() => new MedicCreature());
    const by = makeStuff(() => new MedicCreature());
    const p = patient.getPresentation();
    const w = (code: string, facts: Record<string, unknown>): string => Mml.flatten(String(wordRow(code, facts)!.line));
    expect(w('first-aid-rescue-breathing', { patient })).toBe(`You tilt ${p}'s head back and breathe into it. It coughs, and breathes.`);
    expect(w('first-aid-rescue-breathing', { patient, they: 'yes' })).toMatch(/ cough, and breathe\.$/);
    expect(w('first-aid-rescue-breathing-seen', { by, patient })).toBe(`${GrammarApi.cap(by.getPresentation())} breathes into ${p}'s mouth.`);
    expect(w('first-aid-chest-compressions', { patient })).toBe(`You press hard and fast on ${p}'s chest. Its heart catches.`);
    expect(w('first-aid-chest-compressions-seen', { by, patient })).toBe(
      `${GrammarApi.cap(by.getPresentation())} presses hard on ${p}'s chest, again and again.`,
    );
  });

  it('⭐ a line that opens with a thing names it, capitalized (D10, #307 — was `[Stuff id]`)', () => {
    const patient = makeStuff(() => new MedicCreature());
    const P = GrammarApi.cap(patient.getPresentation());
    const w = (code: string, facts: Record<string, unknown>, dir?: string): string =>
      Mml.flatten(String(wordRow(code, facts, dir)!.line));
    expect(w('not-lying', { patient })).toBe(`${P} is not lying still.`);
    expect(w('no-such-part', { patient, label: 'it' })).toBe(`${P} has nothing for it to take.`);
    expect(w('no-wound', { patient })).toBe(`${P} isn't in any danger you can stop right now.`);
    expect(w('first-aid-saved-pressure', { patient })).toBe(`${P} is no longer dying. The wound still needs stitching.`);
    expect(w('bound', { target: patient }, 'command')).toBe(`${P} is bound to you — nobody else can own it.`);
  });
});
