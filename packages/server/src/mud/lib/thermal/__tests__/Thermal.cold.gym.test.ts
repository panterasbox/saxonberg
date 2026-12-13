/**
 * ⭐⭐ **The cold bench** — what standing in the cold costs a body, checked
 * against published figures (cast-in-winter D4).
 *
 * Three tables:
 *
 * 1. **The anchor.** One clo, one met, still air is thermally neutral at
 *    21 °C: that is the clo's definition (Gagge, 1941). Tolerance ±1 K.
 * 2. **Required insulation** (ISO 11079, IREQ-neutral, still air): the
 *    clothing at which the budget stops shivering, at 70, 115 and 175 W/m²
 *    and +10, 0, −10 and −20 °C. ⚠ The standard's tables were not to hand;
 *    the targets are its dry heat balance,
 *    `I_total = (33 − t_a) / (0.155 · 0.75·M) − 0.7` clo (the 0.7 is the
 *    still-air layer), and the tolerance is ±0.4 clo or ±20 %, whichever
 *    is larger. The model's own skin is ISO 11079's neutral skin
 *    (`35.7 − 0.0285·M`), so the two are independent routes to one number.
 * 3. **Twelve hours** at four insulation levels and four temperatures: the
 *    floor (a dressed body survives a winter night unheated) and the shape
 *    (more clothing is never worse; the hard cases fail by COOLING).
 *
 * Insulation is supplied directly (`bodyInsulation()` overridden): what
 * shipped garments are worth is `textiles`' and the ensemble table's.
 * Not in `pnpm test`: a bench, and it runs in the gym job.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { Creature } from "../../creature/Creature";
import { Quantity } from "../../quantity";
import { THERMAL_DEFAULTS } from "../Thermal";
import { WorldClockApi } from "../../../api/worldclock";
import "../../../platform/idea/registry/WorldClockRegistry";
import { makeStuff } from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import { standShippedConditions } from "../../vitals/__tests__/conditions";

const HOUR = 3600;
const K = 273.15;
/** The shipped `coreTemperature` band's floor — 27.9 °C. */
const SURVIVABLE_MIN_K = 301;
const MET = THERMAL_DEFAULTS.MET_W_PER_M2;

let clockS = 0;

/**
 * A 70 kg endotherm with a fixed worn insulation. `bodyInsulation()` is
 * overridden rather than dressed: see the header.
 */
function bodyAt(ambientK: number, clo: number, effort = 0): Creature {
  class BenchBody extends Creature {
    static _mixinName = "ColdBenchBody";
    bodyInsulation(): Quantity<"clo"> {
      return Quantity.of(clo, "clo");
    }
    sustainedEffort(): number {
      return effort;
    }
  }
  return makeStuff(() => {
    const c = new BenchBody();
    c.setMass(Quantity.of(70, "kg"));
    (c as unknown as { setEffectiveAmbientK(k: number): void })
      .setEffectiveAmbientK(ambientK);
    return c;
  }) as unknown as Creature;
}

function advance(c: Creature, gameSec: number): void {
  let remaining = gameSec;
  while (remaining > 0) {
    const s = Math.min(600, remaining);
    clockS += s;
    c.reconcileThermalRegulation(); // the body's own wake (organism-biology D17): a read no longer integrates
    remaining -= s;
  }
}

const core = (c: Creature): number =>
  c.getVitalSign("coreTemperature").rawValue();
const sat = (c: Creature): number =>
  c.getReserve("satiation")?.current.rawValue() ?? 0;

interface Row {
  label: string;
  clo: number;
  ambientK: number;
  /**
   * ⚠⚠ The spend rate measured over the FIRST game hour, not averaged
   * over twelve.
   *
   * The first version of this bench averaged over the whole run and
   * every one of sixteen rows read 8.3 %/h — a naked body at 21 °C and
   * a coated one at −5 °C alike. That is not a finding about
   * temperature; it is `100 % ÷ 12 h`. Every row emptied the tank, so
   * the average measured the TANK and not the cold, and the
   * clothing-matters assertion would have passed vacuously against a
   * completely broken model. Measure the rate while there is still fuel
   * to spend.
   */
  firstHourPct: number;
  satAfter12h: number;
  coreAfter12h: number;
  /**
   * ⚠⚠ `!isDead()`, NOT `isAlive()`.
   *
   * `isAlive()` is `lifecycleState === 'alive'` and `lifecycleState`
   * defaults to the EMPTY STRING on a body nothing has explicitly
   * birthed — so it reads false for every fixture in this file, forever,
   * whatever the cold does. The second version of this bench used it and
   * reported a body sitting at 99 % satiation and a 36.9 °C core as
   * DEAD. `Organism.ts` documents the trap in as many words; the bench
   * fell into it anyway.
   */
  alive: boolean;
  /** Core below the species `survivableMin` — the hypothermia line. */
  hypothermic: boolean;
}

/** The named insulation levels, coldest kit first. */
const KIT: ReadonlyArray<{ label: string; clo: number }> = [
  { label: "naked", clo: 0 },
  { label: "shirt + trousers", clo: 0.6 },
  { label: "outfit (dressed as the cast ships)", clo: 1.0 },
  { label: "outfit + wool coat", clo: 2.0 },
];

/** The temperatures the realm will actually produce once W3 lands. */
const AIR: ReadonlyArray<{ label: string; k: number }> = [
  { label: "21 °C — the old indoor decree", k: 294 },
  { label: "8 °C — a winter night outdoors", k: 281 },
  { label: "0 °C — a hard frost", k: 273 },
  { label: "−5 °C — a bad one", k: 268 },
];

function run(clo: number, ambientK: number): Row {
  const c = bodyAt(ambientK, clo);
  const before = sat(c);
  advance(c, HOUR);
  const afterOne = sat(c);
  advance(c, 11 * HOUR);
  return {
    label: "",
    clo,
    ambientK,
    firstHourPct: before - afterOne,
    satAfter12h: sat(c),
    coreAfter12h: core(c),
    alive: !(c as unknown as { isDead(): boolean }).isDead(),
    hypothermic: core(c) < SURVIVABLE_MIN_K,
  };
}

/** Does a body of this clo, at this air and this many W/m², shiver? */
function shivers(clo: number, ambientK: number, wPerM2: number): boolean {
  return bodyAt(ambientK, clo, wPerM2 / MET - 1).heatBudget().shiverW > 0;
}

/** The least clo at which the budget stops shivering (a bisection on clo). */
function requiredClo(ambientK: number, wPerM2: number): number {
  let lo = 0;
  let hi = 10;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (shivers(mid, ambientK, wPerM2)) lo = mid;
    else hi = mid;
  }
  return hi;
}

/** ISO 11079's dry heat balance, clo (the header). */
const ireqTarget = (ta: number, wPerM2: number): number =>
  Math.max(0, (33 - ta) / (0.155 * 0.75 * wPerM2) - 0.7);

describe("⭐⭐ the cold bench — the budget against published figures", () => {
  beforeEach(async () => {
    installV1QuantityMarshallers();
    await standShippedConditions();
    WorldClockApi._resetForTesting();
    clockS = 1_200;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
  });
  afterEach(() => WorldClockApi._resetForTesting());

  it("⭐ the anchor: 1 clo, 1 met, still air is neutral at 21 °C (±1 K)", () => {
    // The warmest air at which the body still shivers is the neutral line.
    let lo = 250;
    let hi = 310;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (shivers(1, mid, MET)) lo = mid;
      else hi = mid;
    }
    // eslint-disable-next-line no-console -- the number IS the artifact
    console.log(`  anchor: 1 clo, 1 met neutral at ${(hi - K).toFixed(2)} °C`);
    expect(Math.abs(hi - (K + 21))).toBeLessThanOrEqual(1);
  });

  it("⭐ required insulation reproduces ISO 11079 within ±0.4 clo or ±20 %", () => {
    const lines = ["", "  IREQ (clo)   W/m²   +10 °C        0 °C       −10 °C       −20 °C", ""];
    for (const w of [70, 115, 175]) {
      const cells: string[] = [];
      for (const c of [10, 0, -10, -20]) {
        const got = requiredClo(K + c, w);
        const want = ireqTarget(c, w);
        cells.push(`${got.toFixed(2)}/${want.toFixed(2)}`.padStart(11));
        expect(Math.abs(got - want), `${w} W/m² at ${c} °C: ${got.toFixed(2)} vs ${want.toFixed(2)}`)
          .toBeLessThanOrEqual(Math.max(0.4, 0.2 * want));
      }
      lines.push(`               ${String(w).padStart(4)}  ${cells.join("  ")}`);
    }
    // eslint-disable-next-line no-console -- the table IS the artifact
    console.log(lines.join("\n"));
  });

  it("⭐ work warms and rest does not: the same clothes, the same air", () => {
    // Step 2's arithmetic: a body working at two met holds the core in
    // air that has a resting one shivering.
    expect(shivers(1, K + 10, MET)).toBe(true);
    expect(shivers(1, K + 10, 2 * MET)).toBe(false);
  });

  it("twelve hours: the floor, and clothing never makes it worse", () => {
    const rows: Row[] = [];
    const lines: string[] = ["", "  cold bench — 70 kg endotherm, 12 game hours", ""];
    lines.push("  air                              kit                       %/h(1st)  sat@12h  core   alive  hypo");
    for (const air of AIR) {
      for (const kit of KIT) {
        const r = run(kit.clo, air.k);
        r.label = `${air.label} / ${kit.label}`;
        rows.push(r);
        lines.push(
          `  ${air.label.padEnd(32)} ${kit.label.padEnd(24)} ` +
            `${r.firstHourPct.toFixed(2).padStart(9)} ` +
            `${r.satAfter12h.toFixed(0).padStart(8)} ` +
            `${(r.coreAfter12h - K).toFixed(1).padStart(6)} ` +
            `${r.alive ? "  yes" : "   NO"}` +
            `${r.hypothermic ? "   HYPO" : "      -"}`,
        );
      }
      lines.push("");
    }
    // eslint-disable-next-line no-console -- the table IS the artifact
    console.log(lines.join("\n"));
    const find = (ambientK: number, clo: number): Row =>
      rows.find((r) => r.ambientK === ambientK && r.clo === clo)!;

    // The floor: a dressed body through an unheated winter night.
    const winterNight = find(281, 1.0);
    expect(winterNight.alive).toBe(true);
    expect(winterNight.satAfter12h).toBeGreaterThan(40);
    expect(winterNight.hypothermic).toBe(false);
    // A naked body indoors does not starve.
    expect(find(294, 0).alive).toBe(true);
    expect(find(294, 0).firstHourPct).toBeLessThan(6);
    // More clo is never a worse outcome.
    for (const air of AIR) {
      for (let i = 1; i < KIT.length; i++) {
        const less = find(air.k, KIT[i - 1]!.clo);
        const more = find(air.k, KIT[i]!.clo);
        expect(more.coreAfter12h).toBeGreaterThanOrEqual(less.coreAfter12h - 1e-6);
        expect(more.satAfter12h).toBeGreaterThanOrEqual(less.satAfter12h - 0.5);
      }
    }
    // The hard case fails by COOLING, not by starving.
    const hard = find(268, 0);
    expect(hard.satAfter12h).toBeGreaterThan(5);
    expect(hard.coreAfter12h).toBeLessThan(THERMAL_DEFAULTS.SETPOINT_K - 5);
    // One clo indoors costs nothing for warmth.
    expect(find(294, 1.0).firstHourPct).toBeLessThan(1.5);
  });
});
