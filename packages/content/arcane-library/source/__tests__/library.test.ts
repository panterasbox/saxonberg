/**
 * The arcane library's own suite (capability packs D9): every row the
 * pack ships names a class that resolves — the two loci into THIS
 * pack's `src/`, the item classes into arcana's, the rest into the
 * kernel — and every spell row's effects validate (a row `SpellCatalogue`
 * would drop is a broken row). The rung's own installability, without a
 * database: the same resolution `requires-kernel` runs at install.
 */

import "@saxonberg/server/test-bootstrap";
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import YAML from 'yaml';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { ModuleApi } from '@saxonberg/server/mud/api/module';
import { MagicEffects } from '@saxonberg/server/mud/lib/magic/Effect';
import { makeStuff, stampTemplatePathForTest } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import GlowlightMote from '../thing/GlowlightMote';
import SparkLocus from '../thing/SparkLocus';

const CONTENT = join(dirname(fileURLToPath(import.meta.url)), '../../content');
const SRC = join(dirname(fileURLToPath(import.meta.url)), '..');

function* yamlFiles(dir: string): Generator<string> {
  for (const e of readdirSync(dir)) {
    const full = join(dir, e);
    if (statSync(full).isDirectory()) yield* yamlFiles(full);
    else if (e.endsWith('.yaml')) yield full;
  }
}

interface Row { class?: string; extends?: string; abstract?: boolean; data?: Record<string, unknown> }

describe('the arcane library — every row installs', () => {
  const rows = [...yamlFiles(CONTENT)].map((f) => ({ file: f, row: YAML.parse(readFileSync(f, 'utf-8')) as Row }));

  /** A row's class, or its parent's when it extends one in this pack (the wand kind). */
  const classOf = (row: Row): string | undefined => {
    if (row.class) return row.class;
    const parent = rows.find((r) => r.file.endsWith(`${row.extends}.yaml`));
    return parent ? classOf(parent.row) : undefined;
  };

  it('ships forty-seven rows: 22 spells, 3 loci, 18 items, 3 draughts and the wand kind', () => {
    // 31 → 36: frost (injury) + the four magic-expression workings
    // (stonefist, stone-lance, windrazor, acid-splash) took the spell
    // count from 13 to 18. 36 → 40: a wand for each of those four
    // workings, so a non-caster can wield them (items 13 → 17).
    // ⭐ 41 → 43: the fire build's `conjure-flame` and the WORKED FLAME
    // it calls up — a third locus, and the first one that is a `Burner`
    // rather than a bare light. It takes no exemption from the physics
    // a hearth obeys: it cooks, it smokes if you choke it, and a room
    // with no air puts it out.
    // ⭐ 43 → 46: the underwater build's two held workings — `breathe-water`
    // and `keep-warm`, paid for by the caster while held — and a wand of
    // glowlight, the light a diver can raise where no spoken cast carries.
    // ⭐ 46 → 47: the WAND kind (thing-rows W7), the abstract row six of
    // the seven wands extend — a kind, not a thing.
    expect(rows).toHaveLength(47);
    expect(rows.filter((r) => r.row.abstract === true)).toHaveLength(1);
  });

  it('every class resolves — the loci into this pack, the item classes into arcana, the rest into the kernel', async () => {
    for (const { file, row } of rows) {
      const cls = classOf(row);
      expect(cls, file).toBeTruthy();
      const res = StuffApi.resolveClassFile(cls!);
      if (cls!.startsWith('/arcane-library/')) {
        expect(res.origin, file).toMatchObject({ root: '/arcane-library' });
        expect(res.file.startsWith(SRC), file).toBe(true);
      } else if (cls!.startsWith('/system/arcana/')) {
        expect(res.origin, file).toMatchObject({ root: '/system/arcana' });
      } else {
        expect(res.origin, file).toBe('kernel');
      }
      await expect(StuffApi.loadClassByPath(cls!), file).resolves.toBeTruthy();
    }
  });

  it("every spell row's effects validate, and the two loci-naming rows name this pack's rows", () => {
    const spells = rows.filter((r) => classOf(r.row) === '/platform/idea/magic/Spell');
    // 13 → 18: the injury build added `frost`, and the magic-expression
    // pass added the four channel workings magic never reached —
    // stonefist, stone-lance, windrazor, acid-splash. None names a locus
    // (the two loci below are unchanged), so only the count moves.
    // ⭐ 19 → 20: `conjure-flame`, which DOES name a locus — the third,
    // and the only one that burns.
    // ⭐ 20 → 22: `breathe-water` and `keep-warm` (underwater D18); no locus.
    expect(spells).toHaveLength(22);
    const named = new Set<string>();
    for (const { file, row } of spells) {
      for (const raw of row.data!.effects as unknown[]) {
        const e = MagicEffects.validate(raw);
        if (e.kind === 'emit-field') named.add(e.locus);
        if (e.kind === 'inject-channel' && e.channel === 'shock') named.add(e.locus!);
        expect(e, file).toBeTruthy();
      }
    }
    expect([...named].sort()).toEqual([
      '/stuff/thing/magic/glowlight-mote',
      '/stuff/thing/magic/spark-locus',
      '/stuff/thing/magic/worked-flame',
    ]);
    const paths = rows.map((r) => '/' + r.file.slice(CONTENT.length + 1).replace(/\.yaml$/, ''));
    for (const p of named) expect(paths).toContain(p);
  });

  it('the loci are what their spells need: a light source and an energized locus, stamped in this pack', () => {
    const mote = makeStuff(() => new GlowlightMote());
    stampTemplatePathForTest(mote, '/obj/test/mote');
    expect(MixinApi.isLightSource(mote)).toBe(true);
    const locus = makeStuff(() => new SparkLocus());
    stampTemplatePathForTest(locus, '/obj/test/locus');
    expect(MixinApi.isEnergized(locus)).toBe(true);
    expect(ModuleApi.lookup(GlowlightMote)).toBe('/arcane-library/thing/GlowlightMote');
    expect(ModuleApi.lookup(SparkLocus)).toBe('/arcane-library/thing/SparkLocus');
  });
});
