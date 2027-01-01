/**
 * The baking trade's rows and the chain they sit in (docs/vocations.md § baker).
 *
 * Reads the YAML rather than cloning: what regresses here is the
 * authoring contract, and a clone wants a live DB and a hydrator.
 *
 * ⭐⭐ The claim that matters most is the LAST group: **five links carry
 * an extraction from a millstone to a plate, and every one of them fails
 * closed and silent.** A composition dropped anywhere produces a white
 * loaf from wholemeal flour with no error. Two of the five are kernel
 * seams (tested there); the two content ones are pinned here.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import YAML from 'yaml';
import { rowFile, documentFile, packFiles, shippedDocuments } from '@saxonberg/server/pack-roots';

const BAKING = '/trade/baking';
const MATS = '/trade/baking/idea/material/food';
// The dough states sit in their family's folder (row-folders W4); bread stays beside them.
const material = (m: string): string => `${MATS}/${m === 'bread' ? m : `dough/${m}`}`;
const FOOD = '/goods/cuisine/thing/food';
const shipped = (address: string): boolean => packFiles().some((f) => f.tree === 'content' && f.address === address);

/** A row as the game reads it: a dough extends the `dough` kind (idea-rows W4), whose lines sit under its own. */
function row(address: string): Record<string, unknown> {
  const doc = YAML.parse(readFileSync(rowFile(address), 'utf-8')) as {
    class?: string;
    extends?: string;
    data?: Record<string, unknown>;
  };
  const kind = typeof doc.extends === 'string' ? row(doc.extends) : {};
  return { ...kind, ...(doc.data ?? {}), __class: doc.class ?? kind.__class };
}
/** A shipped document: the file is the data. */
function document(address: string): Record<string, unknown> {
  return YAML.parse(readFileSync(documentFile(address), 'utf-8')) as Record<string, unknown>;
}
/** A baking recipe: the trade's own, or the cuisine pack's. */
function recipe(name: string): Record<string, unknown> {
  const at = [`${BAKING}/recipes/${name}`, `/goods/cuisine/recipes/baking/${name}`];
  const found = shippedDocuments('recipe').find((d) => at.includes(d.path));
  if (!found) throw new Error(`no baking recipe '${name}'`);
  return document(found.path);
}

describe('the five materials, and why there are exactly five', () => {
  it('dough, proofed, collapsed, bread, levain', () => {
    for (const m of [
      'dough',
      'proofed-dough',
      'collapsed-dough',
      'bread',
      'levain',
    ]) {
      expect(shipped(material(m)), m).toBe(true);
    }
  });

  it('⭐⭐ ONE bread row — no wholemeal twin, no white twin', () => {
    // ⚠ The eight-material shape is gone deliberately. What makes one
    // loaf different from another is its COMPOSITION, carried from the
    // mill; a material per band would make two extractions a hundredth
    // apart produce byte-identical objects.
    expect(shipped(`${MATS}/wholemeal-bread`)).toBe(false);
    expect(shipped(`${MATS}/white-bread`)).toBe(false);
    expect(shipped(`${MATS}/brown-bread`)).toBe(false);
  });

  it('⭐ the `bread` tag is what lint:doneness reads', () => {
    // Any row made of matter tagged `bread` must be on a class that can
    // STALE. A loaf on bare `Provision` would spoil and never go hard —
    // silently, and `lint:perishable` cannot see it because such a row
    // PASSES that gate.
    expect((row('/trade/baking/idea/material/food/bread').tags as string[])).toContain('bread');
  });

  it('every dough state is perishable — a wet dough goes off fast', () => {
    for (const m of ['dough', 'proofed-dough', 'collapsed-dough', 'bread', 'levain']) {
      const d = row(material(m));
      expect(d.spoilActivationEnergy, m).toBeGreaterThan(0);
      expect(d.waterActivity, m).toBeGreaterThan(0.6);
    }
  });
});

describe('⭐ the proof is a real ferment on the shipped substrate', () => {
  const profile = () =>
    document(`${BAKING}/maturation-profiles/bread-dough`);

  it('it rides MaturationProfile, matching the dough by TAG', () => {
    expect(profile().class).toBeUndefined(); // a document, not a row
    expect(profile().inputCategory).toBe('dough');
    expect((row(material('dough')).tags as string[])).toContain('dough');
  });

  it('⭐⭐ the cloth is the decision — wild flora if you leave it OFF', () => {
    // `spontaneousLagDays: 1` plus `Vat`'s Sealable face: open and the
    // air takes it in a day, closed and you must pitch from a crock. The
    // choice between the slow free leaven and the fast bought one is
    // made by whether you covered the bowl, and nobody explains it.
    expect(profile().spontaneousLagDays).toBe(1);
    expect(profile().wildStrain).toBe('sourdough');
  });

  it('⭐ THREE failures, and each has to read differently', () => {
    const p = profile();
    // cold HOLDS it (recoverable) …
    expect(p.stallBelowK).toBeGreaterThan(280);
    // … a scald KILLS it (not recoverable) …
    expect(p.killK).toBeGreaterThan(p.damageAboveK as number);
    // … and forgetting it turns it.
    expect(p.turnedMaterial).toBe(
      '/trade/baking/idea/material/food/dough/collapsed-dough',
    );
    expect(p.turnDays).toBeLessThan(1);
  });

  it('bread throws no lees — there is no sediment to rack off a dough', () => {
    expect(profile().leesFraction).toBe(0);
  });

  it('the levain is a CULTURE and needier than a barm', () => {
    const l = document(`${BAKING}/maturation-profiles/levain-culture`);
    expect(l.kind).toBe('culture');
    expect(l.strain).toBe('sourdough');
    // A sourdough starter is famously needier than the brewer's twelve
    // days — a baker who goes away for a week comes back to a dead crock.
    expect(l.starveDays).toBeLessThan(12);
  });
});

describe('the recipes', () => {
  it('⭐ dough is a BY-HAND build — flour, water, salt', () => {
    const d = recipe('dough');
    const slots = d.inputSlots as Array<Record<string, unknown>>;
    expect(slots.map((s) => s.category).sort()).toEqual(
      ['flour', 'salt', 'water'].sort(),
    );
    // ⚠ `category: flour` matches EITHER cereal by tag. A barley dough
    // is buildable and comes out flat — nothing refuses it; the physics
    // is the refusal.
    expect(d.outputMaterial).toBe('/trade/baking/idea/material/food/dough/dough');
    expect(d.outputTemplate).toBe('/trade/baking/thing/dough-trough');
  });

  it('⭐⭐ the loaf is a BULK-ONLY TANGIBLE — the kernel used to throw', () => {
    const l = recipe('lean-loaf');
    const slots = l.inputSlots as Array<Record<string, unknown>>;
    expect(l.outputApplication).toBe('tangible');
    // No item input anywhere: a loaf is baked out of a wet thing in a
    // trough, which no tangible recipe before this one was.
    expect(slots.every((s) => s.kind !== 'item')).toBe(true);
    expect(l.outputMaterial).toBe('/trade/baking/idea/material/food/bread');
  });

  it('⭐ the loaf wants PROOFED dough — the step is enforced by absence', () => {
    // A baker who skips the proof has nothing to bake. Not a check: the
    // recipe's input simply does not exist yet.
    const slots = recipe('lean-loaf').inputSlots as Array<
      Record<string, unknown>
    >;
    expect(slots[0]!.category).toBe('proofed-dough');
  });

  it('⭐ and the flatbread wants RAW dough — the fork that needs nothing', () => {
    const f = recipe('flatbread');
    const slots = f.inputSlots as Array<Record<string, unknown>>;
    expect(slots[0]!.category).toBe('dough');
    // No culture, no waiting, no gluten. It is what you make with barley
    // flour, or with no starter, or with no time — a real food rather
    // than a failure state.
    expect(f.holdS as number).toBeLessThan(recipe('lean-loaf').holdS as number);
  });

  it('⭐⭐ both baking recipes state a CEILING — you can burn bread', () => {
    for (const id of ['lean-loaf', 'flatbread']) {
      const r = recipe(id);
      expect(r.maxHeatK, id).toBeGreaterThan(r.requiresHeatK as number);
    }
  });
});

describe('the rows', () => {
  it('every loaf row is a `Loaf`, so every loaf can stale', () => {
    for (const l of ['lean-loaf', 'white-loaf', 'wholemeal-loaf', 'flatbread']) {
      expect(row(`${FOOD}/${l}`).__class, l).toBe(
        '/trade/baking/thing/Loaf',
      );
    }
  });

  it('⭐⭐ ONLY the counter loaves author a makeup, and it is a BAKER’S LINE', () => {
    // An NPC counter must be able to stock two loaves priced apart on
    // day one, before any player has milled anything. That is what these
    // rows are for — the white and (nutrition-and-fitness W4) the
    // wholemeal, the same three materials in different shares.
    const white = row(`${FOOD}/white-loaf`);
    const parts = white.makeup as Array<Record<string, unknown>>;
    expect(Array.isArray(parts)).toBe(true);
    // Flour, bran, and the hundredth of salt a loaf tastes of.
    expect(parts.length).toBe(3);
    const wholemeal = row(`${FOOD}/wholemeal-loaf`);
    const wparts = wholemeal.makeup as Array<Record<string, unknown>>;
    expect(wparts.map((p) => p.materialPath)).toEqual(parts.map((p) => p.materialPath));
    expect(wparts).not.toEqual(parts);

    // ⚠ And the lean loaf authors NONE. A player's loaf comes out of the
    // chain carrying whatever the miller decided; this row does not
    // presume to say, and "not knowing what you are made of" is not the
    // same as "being pale".
    expect(row(`${FOOD}/lean-loaf`).makeup).toBeUndefined();
  });

  it('⚠ nothing anywhere reads a `white` band', () => {
    // There is no `white` in any vocabulary the engine consults. The
    // row's keywords are how a person says it; the mechanism is
    // continuous underneath.
    const white = row(`${FOOD}/white-loaf`);
    expect(white._materialPath).toBe('/trade/baking/idea/material/food/bread');
    expect(row(`${FOOD}/lean-loaf`)._materialPath).toBe(
      white._materialPath,
    );
  });

  it('⭐ two loaves from one wheat show DIFFERENT amounts, and neither row authored one', () => {
    // The label derives from the parts: mg per serving × each part's
    // servings, which is its share of the loaf's mass over the row's
    // `servingKg` (`BlendLabel.amounts`, ceramics re-plan R1-D1). Same
    // arithmetic here, over the milling pack's two material rows, so the
    // claim is checked against the shipped numbers and not a stub.
    const MILL = `${MATS}/cereal`;
    const mats: Record<string, Record<string, unknown>> = {
      '/trade/milling/idea/material/food/cereal/wheat-flour': row('/trade/milling/idea/material/food/cereal/wheat-flour'),
      '/trade/milling/idea/material/food/cereal/bran': row('/trade/milling/idea/material/food/cereal/bran'),
    };
    const label = (name: string): Record<string, number> => {
      const r = row(`${FOOD}/${name}`);
      expect(r.nutrientAmounts).toBeUndefined();
      const out: Record<string, number> = {};
      for (const part of r.makeup as Array<{ materialPath: string; fraction: number }>) {
        // The pinch of salt feeds nobody.
        if (part.materialPath === '/nature/idea/material/mineral/salt') continue;
        const m = mats[part.materialPath] ?? {};
        // A row states its amounts per kilogram; the part weighs its share.
        const kg = part.fraction * (r.mass as number);
        for (const [tag, mgPerKg] of Object.entries((m.nutrientAmounts ?? {}) as Record<string, number>)) {
          out[tag] = (out[tag] ?? 0) + mgPerKg * kg;
        }
      }
      return out;
    };
    const white = label('white-loaf');
    const wholemeal = label('wholemeal-loaf');
    expect(wholemeal.fiber).toBeGreaterThan(white.fiber ?? 0);
    expect(wholemeal.protein).toBeGreaterThan(white.protein ?? 0);
    expect(white.carb).toBeGreaterThan(wholemeal.carb ?? 0);

    // ⭐ The label is what 0.8 kg can hold: flour and bran in the shares the
    // miller chose, less the hundredth that is the baker's salt.
    const flour = mats['/trade/milling/idea/material/food/cereal/wheat-flour']!.nutrientAmounts as Record<string, number>;
    const bran = mats['/trade/milling/idea/material/food/cereal/bran']!.nutrientAmounts as Record<string, number>;
    for (const [name, got, f, b] of [
      ['white', white, 0.772, 0.02],
      ['wholemeal', wholemeal, 0.642, 0.15],
    ] as const) {
      for (const tag of new Set([...Object.keys(flour), ...Object.keys(bran)])) {
        const was = (flour[tag] ?? 0) * f + (bran[tag] ?? 0) * b;
        expect(got[tag] ?? 0, `${name} ${tag}`).toBeCloseTo(was, 6);
      }
    }
  });

  it('the trough is a build vessel AND a ferment vessel', () => {
    expect(row(`${BAKING}/thing/dough-trough`).__class).toBe(
      '/trade/baking/thing/DoughTrough',
    );
    // ⭐ The crock is a `culture-jar` kind row (thing-rows W4); the kind is a `Vat`.
    const crock = YAML.parse(readFileSync(rowFile(`${BAKING}/thing/starter-crock`), 'utf-8')) as {
      extends?: string;
    };
    expect(crock.extends).toBe('/platform/thing/kind/culture-jar');
    const kind = YAML.parse(
      readFileSync(rowFile('/platform/thing/kind/culture-jar'), 'utf-8'),
    ) as { class?: string };
    expect(kind.class).toBe('/platform/thing/Vat');
  });
});

describe('the two concepts', () => {
  it('⭐ `retrogradation` states all THREE storage conditions', () => {
    // AC 19: a reader must be able to predict the bread box before ever
    // putting a loaf in one.
    const body = String(
      document(`${BAKING}/concepts/retrogradation`).body,
    ).toLowerCase();
    expect(body).toContain('counter');
    expect(body).toContain('cold');
    expect(body).toContain('frozen');
    expect(body).toContain('oven');
    // …and says the two clocks point OPPOSITE ways.
    expect(body).toContain('fastest');
    expect(body).toContain('backwards');
  });

  it('⭐ `gluten` explains why barley cannot make a loaf', () => {
    const body = String(
      document(`${BAKING}/concepts/gluten`).body,
    ).toLowerCase();
    expect(body).toContain('barley');
    expect(body).toContain('sheet');
    expect(body).toContain('flat');
  });

  it('both are help-concept DOCUMENTS (the file is the data), harvested by kind', () => {
    for (const k of ['gluten', 'retrogradation']) {
      const c = document(`${BAKING}/concepts/${k}`);
      expect(c.class).toBeUndefined();
      expect(typeof c.title).toBe('string');
    }
  });
});

describe('the Discipline', () => {
  it('⭐ baking SPECIALIZES cooking — a cook can follow a recipe', () => {
    const d = row(`${BAKING}/idea/Discipline/baking`);
    expect(d.__class).toBe('/platform/idea/Discipline');
    expect(d.key).toBe('baking');
    expect(d.specializes).toBe('cooking');
    expect(d.synergizes).toContain('milling');
  });
});
