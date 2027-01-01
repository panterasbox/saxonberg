/**
 * CuttingTool — what `cut` is done WITH.
 *
 * ⭐⭐ **The instrument affords the verb, never the furniture.** Every
 * other trade in this build already worked this way — `spin` comes from
 * `SpinningTool` (a drop spindle *or* a wheel), `weave` from `Loom` (a
 * hand loom *or* a broad loom) — and tailoring was the one place a verb
 * hung off a room fixture. That made `cut` impossible anywhere but a
 * shop, which is wrong: shears and a length of cloth are enough to cut
 * a shirt out in a field, and the reason not to is that you waste cloth
 * doing it.
 *
 * ⭐ So both rungs are rows over THIS class and nothing else changes:
 * `shears` (portable, rate 1, coarse) and `cutting-table` (fixed,
 * rate 2, fine). A tool variant is pure seed data — the drop-spindle
 * row says so in as many words.
 *
 * ⚠ The verb affordance is a STATIC ON THE CLASS; a row's
 * `commandContributions:` is dead silently.
 *
 * ⭐⭐ **And it PLANS the cut** (storage-and-ice D16): `cut` is one kernel
 * verb over a cut-plan protocol, and the bolt is the weaver's — the
 * pattern is the tailor's. So the shears are the `CutPlanner` for cloth
 * (`CutPlannerMixin`, the kernel's tool-side cut protocol):
 * the tight/ordinary/generous choice, the spoilage a coarse instrument
 * costs, the `--for` stamp and the offcuts all live here, moved whole from
 * tailoring's retired `cut` controller.
 */


import Tool from '@saxonberg/server/mud/platform/thing/Tool';
import type { CommandContributions } from '@saxonberg/server/mud/api/command';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { Container } from '@saxonberg/server/mud/lib/spatial/Container';
import type { Containable } from '@saxonberg/server/mud/lib/spatial/Containable';
import { CutPlannerMixin } from '@saxonberg/server/mud/lib/craft/CutPlanner';
import {
  type CutAnswer,
  type CutDone,
  type CutRefusal,
  type CutRequest,
} from '@saxonberg/server/mud/lib/craft/Cuttable';
import type { ActDone } from '@saxonberg/server/mud/lib/craft/ActPlan';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { AppApi } from '@saxonberg/server/mud/api/app';
import { Grade } from '@saxonberg/server/mud/lib/craft/Grade';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import Hide from '@saxonberg/content-trade-tanning/source/thing/Hide';

/** ⭐ The kernel `cut` (storage-and-ice D16) — afforded by the instrument. */
const CUTTING = ['platform/cmd/crafting/cut.yaml'];

const PIECES_ROW = '/trade/tailoring/thing/pieces';
const OFFCUT_ROW = '/trade/tailoring/thing/offcuts';
const LEATHER_OFFCUT_ROW = '/trade/tanning/thing/leather-offcuts';
const BASE_MS_KEY = 'tailoring.cut.baseMs';
const BASE_MS = 40 * 60 * 1000;

/** The two derived measurements of a body the fit model uses. */
export interface Measurements {
  bodyPlan: string;
  stature: number;
  girth: number;
  /** The foot, meters; `0` for a body with none to measure. */
  foot: number;
}

export default class CuttingTool extends CutPlannerMixin(Tool) {
  static commandContributions: CommandContributions = {
    environment: CUTTING,
    peers: CUTTING,
  };

  /**
   * ⭐ **The decision is optimization under waste.** A pattern is a 2D
   * solution to a 3D problem, and cloth is expensive: `--tight` uses the
   * least cloth and leaves NO seam allowance; `--generous` uses more and
   * buys a future alteration. A coarse instrument (no `control: fine`)
   * costs an extra unit of cloth — rung zero is possible and bad. `--for`
   * stamps a body's measurements; nobody is stock. `null` for anything
   * that is not cloth: these shears have nothing to say about it. ⭐ A hide
   * tanned through is cut the same way, by weight: what is left of it is
   * still a hide.
   */
  public override async cutPlanFor(target: Stuff, req: CutRequest): Promise<CutAnswer | null> {
    const have = unitsIn(target);
    if (have === null) return null;
    if (req.into !== null) return { ok: false, reason: 'not-cuttable' };
    const cloth = target;
    const tight = req.options.tight === true;
    const generous = req.options.generous === true;
    const pattern = tight ? 2 : generous ? 4 : 3;
    const allowance = tight ? 0 : generous ? 2 : 1;

    const instrument = bestCutting(req.tools) ?? (this as unknown as Stuff & Tool);
    const fine = instrument.capabilityControl('cutting') === 'fine';
    const spoilage = fine ? 0 : 1;
    const units = pattern + spoilage;
    if (have < units) {
      return { ok: false, reason: 'too-little-cloth', facts: { pattern, units, waste: spoilage > 0 } };
    }
    const subject = req.options.for ?? null;
    const measured = subject ? measurementsOf(subject) : null;
    const rate = instrument.hasCapability('cutting') ? instrument.capabilityRate('cutting') : 1;
    const durationMs = Math.round(dial(BASE_MS_KEY, BASE_MS) / (rate || 1));
    const actor = req.actor;
    return {
      ok: true,
      durationMs,
      effortW: 250,
      facts: { kind: 'pattern', cloth, subject: measured ? subject : null, waste: spoilage > 0 },
      onComplete: () => finishCut(actor, cloth, units, allowance, measured),
    };
  }
}

/**
 * The two derived measurements of a body — the same pair the fit model
 * uses, read here rather than restated. Shared by `alter` and the figure
 * reading (it moved here from tailoring's retired `cut` controller).
 */
export function measurementsOf(subject: Stuff): Measurements | null {
  if (!MixinApi.isOrganism(subject)) return null;
  const species = subject.getSpecies();
  const plan = species?.getBodyPlan();
  if (!species || !plan) return null;
  const stature = subject.bornMeasure('stature') ?? 0;
  const massKg = MixinApi.isTangible(subject) ? subject.getMass().rawValue() : 0;
  if (!(stature > 0) || !(massKg > 0)) return null;
  return {
    bodyPlan: plan.getTemplatePath() ?? '',
    stature,
    girth: Math.sqrt(massKg / stature),
    foot: subject.bornMeasure('foot') ?? 0,
  };
}

/** How much of a hide one unit of a pattern takes, kg. */
const HIDE_KG_PER_UNIT = 0.5;
const HIDE_FORM = 'hide';

/** Is this a whole skin, tanned through to leather? A green one is not cut. */
function isLeather(target: Stuff): target is Hide {
  return target instanceof Hide && target.getMaterial()?.hasTag('leather') === true;
}

/** The units a pattern can be cut from: cloth's own, a hide's by weight; `null` for anything else. */
function unitsIn(target: Stuff): number | null {
  if (isLeather(target)) return Math.floor(target.getMass().rawValue() / HIDE_KG_PER_UNIT);
  if (!MixinApi.isStackable(target)) return null;
  return MixinApi.isConstructed(target) && target.getConstruction()?.isCovering() ? target.getQuantity() : null;
}

/** Take `units` off it; what is left stays what it was. */
function takeFrom(target: Stuff, units: number): void {
  const left = (unitsIn(target) ?? 0) - units;
  if (left <= 0) StuffApi.destruct(target);
  else if (isLeather(target)) target.setMass(Quantity.of(target.getMass().rawValue() - units * HIDE_KG_PER_UNIT, 'kg'));
  else if (MixinApi.isStackable(target)) target.setQuantity(left);
}

/** The best-rated cutting instrument among the tools the binder bound. */
function bestCutting(tools: readonly Stuff[]): (Stuff & Tool) | null {
  let best: (Stuff & Tool) | null = null;
  let bestRate = -Infinity;
  for (const t of tools) {
    if (!MixinApi.isTool(t) || !t.hasCapability('cutting')) continue;
    const rate = t.capabilityRate('cutting');
    if (rate > bestRate) {
      best = t as unknown as Stuff & Tool;
      bestRate = rate;
    }
  }
  return best;
}

/** ⚠⚠ A module function — the plan's closure outlives the controller. */
async function finishCut(
  giver: Stuff,
  cloth: Stuff,
  units: number,
  allowance: number,
  measured: Measurements | null,
): Promise<ActDone<CutDone, CutRefusal>> {
  // Read before it is cut: the last of it is gone once it is.
  const leather = isLeather(cloth);
  const form = leather ? HIDE_FORM : MixinApi.isConstructed(cloth) ? cloth.getConstructionForm() : '';
  const mat = MixinApi.isTangible(cloth) ? cloth.getMaterial() : null;
  const band = MixinApi.isGraded(cloth) ? cloth.getGradeBand() : null;
  takeFrom(cloth, units);

  // ⚠ A failed mint throws: the engaged completion logs it and says
  // nothing (as before), the cloth already spent.
  const pieces = await StuffApi.clone<Stuff>(PIECES_ROW);
  if (MixinApi.isGraded(pieces) && band) pieces.setGrade(Grade.of(band));
  if (MixinApi.isConstructed(pieces) && form) await pieces.setConstructionForm(form);
  // ⭐ The material travels: a coat cut from fine linen IS fine linen.
  if (MixinApi.isTangible(pieces) && mat) pieces.setMaterial(mat);
  // ⭐⭐ The stamp — the whole reason `cut` takes a subject.
  if (MixinApi.isWearable(pieces) && measured) {
    pieces.setCutTo(measured.bodyPlan, measured.stature, measured.girth, measured.foot);
  }
  if (MixinApi.isWearable(pieces)) pieces.setSeamAllowance(allowance);
  if (MixinApi.isContainable(pieces) && MixinApi.isContainer(giver)) {
    ContainmentApi.move(pieces as Stuff & Containable, giver as Stuff & Container);
  }
  // ⭐ Offcuts — and a generous cut leaves more of them.
  const offcutUnits = Math.max(1, allowance + 1);
  const offcuts = await StuffApi.clone<Stuff>(leather ? LEATHER_OFFCUT_ROW : OFFCUT_ROW);
  if (MixinApi.isStackable(offcuts)) offcuts.setQuantity(offcutUnits);
  if (MixinApi.isContainable(offcuts) && MixinApi.isContainer(giver)) {
    ContainmentApi.move(offcuts as Stuff & Containable, giver as Stuff & Container);
  }
  return { ok: true, facts: { kind: 'pattern', allowance, offcuts: offcutUnits } };
}

function dial(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    if (raw === '' || raw == null) return fallback;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
}
