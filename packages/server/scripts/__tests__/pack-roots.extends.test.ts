/**
 * The lint family's shared inheritance reader.
 *
 * ⚠⚠ Each case here feeds the reader a row it should REJECT or resolve
 * a particular way. A gate proved only against clean input is a gate
 * this repo has already shipped broken and silently passing — and the
 * whole point of this reader is that fifteen gates used to skip a
 * class-less child without a word.
 */
import { describe, it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, dirname } from 'path';
import YAML from 'yaml';
import {
  templateRows,
  effectiveRow,
  effectiveDoc,
  effectiveRows,
  inheritanceIndex,
  fieldMetaKeys,
  fieldMetaEntries,
  isTemplateRelPath,
} from '../pack-roots';

/** A throwaway content tree: `<tmp>/packages/content/<pack>/content/…`. */
function tree(files: Record<string, Record<string, unknown>>): {
  serverSrc: string;
  contentDir: string;
  fileOf: (rel: string) => string;
} {
  const root = mkdtempSync(join(tmpdir(), 'pack-roots-'));
  const contentDir = join(root, 'content');
  const packContent = join(contentDir, 'p', 'content');
  for (const [rel, body] of Object.entries(files)) {
    const file = join(packContent, rel);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, YAML.stringify(body));
  }
  // An empty server src — no seeds; no pack ships a kind declaration, so
  // the kind-dir derivation is its five literals, which is enough here.
  const serverSrc = join(root, 'src');
  mkdirSync(join(serverSrc, 'mud', 'seeds'), { recursive: true });
  return {
    serverSrc,
    contentDir,
    fileOf: (rel) => join(packContent, rel),
  };
}

describe('effectiveRow', () => {
  it('a child takes its parent’s class and hydrator, and merges data', () => {
    const t = tree({
      'a/parent.yaml': { class: '/x/Y', data: { a: 1, b: 2 } },
      'a/child.yaml': { extends: '/a/parent', data: { b: 9, c: 3 } },
    });
    const rows = templateRows(t.serverSrc, t.contentDir);
    const eff = effectiveRow('/a/child', rows);
    expect(eff.error).toBeNull();
    expect(eff.class).toBe('/x/Y');
    expect(eff.data).toEqual({ a: 1, b: 9, c: 3 });
    expect(eff.chain).toEqual(['/a/parent']);
  });

  it('REJECTS a parent no row ships', () => {
    const t = tree({ 'a/child.yaml': { extends: '/a/ghost', data: {} } });
    const eff = effectiveRow('/a/child', templateRows(t.serverSrc, t.contentDir));
    expect(eff.error).toMatch(/which no row ships/);
  });

  it('REJECTS a cycle', () => {
    const t = tree({
      'a/x.yaml': { extends: '/a/y', data: {} },
      'a/y.yaml': { extends: '/a/x', data: {} },
    });
    const eff = effectiveRow('/a/x', templateRows(t.serverSrc, t.contentDir));
    expect(eff.error).toMatch(/cyclic/);
  });

  it('REJECTS a chain deeper than the cap', () => {
    const files: Record<string, Record<string, unknown>> = {};
    for (let i = 0; i < 40; i++) {
      files[`a/r${i}.yaml`] = { extends: `/a/r${i + 1}`, data: {} };
    }
    files['a/r40.yaml'] = { class: '/x/Y', data: {} };
    const t = tree(files);
    const eff = effectiveRow('/a/r0', templateRows(t.serverSrc, t.contentDir));
    expect(eff.error).toMatch(/deeper than 32/);
  });

  it('a chain that states no class anywhere resolves to a null class', () => {
    const t = tree({
      'a/p.yaml': { data: { a: 1 } },
      'a/c.yaml': { extends: '/a/p', data: {} },
    });
    const eff = effectiveRow('/a/c', templateRows(t.serverSrc, t.contentDir));
    expect(eff.error).toBeNull();
    expect(eff.class).toBeNull();
  });
});

describe('effectiveRow — the declared merge rules', () => {
  it('⚠ `never` means the parent’s value is NOT copied', () => {
    // The live case: every `Biome` field declares it, because biome
    // resolves per read. A shallow merge that ignored the rule handed
    // `lint:envelope` a child biome carrying its ancestor's
    // `_defaultTemperature` — a decree nobody had authored.
    const t = tree({
      'b/parent.yaml': { class: '/x/Biome', data: { _defaultTemperature: 294, name: 'p' } },
      'b/child.yaml': { extends: '/b/parent', data: { name: 'c' } },
    });
    const rules = (): Map<string, { inherit?: 'never' }> =>
      new Map([['_defaultTemperature', { inherit: 'never' as const }]]);
    const eff = effectiveRow('/b/child', templateRows(t.serverSrc, t.contentDir), rules);
    expect(eff.data).toEqual({ name: 'c' });
  });

  it('`by-key` merges an object key by key', () => {
    const t = tree({
      'b/parent.yaml': { class: '/x/Y', data: { details: { a: 1, b: 2 } } },
      'b/child.yaml': { extends: '/b/parent', data: { details: { b: 9 } } },
    });
    const rules = (): Map<string, { inherit?: 'by-key' }> =>
      new Map([['details', { inherit: 'by-key' as const }]]);
    const eff = effectiveRow('/b/child', templateRows(t.serverSrc, t.contentDir), rules);
    expect(eff.data.details).toEqual({ a: 1, b: 9 });
  });
});

describe('fieldMetaEntries', () => {
  it('⚠ reads an `inherit` rule on an entry preceded by a COMMENT line', () => {
    // Anchoring the scan on `,`/`{` read exactly this shape as "declares
    // no rule", which is how the false envelope finding happened.
    const entries = fieldMetaEntries(`
      static fieldMeta: FieldMeta = {
        // ── Readings an instrument takes ──
        _defaultTemperature: { persistent: true, inherit: 'never', spoiler: 1 },
        props: { instruction: true, inherit: 'by-entry' },
        plain: { persistent: true },
      };
    `);
    expect(entries.get('_defaultTemperature')).toEqual({ inherit: 'never' });
    expect(entries.get('props')).toEqual({ inherit: 'by-entry', stateBearing: true });
    expect(entries.get('plain')).toEqual({});
  });
});

describe('effectiveDoc — the gate shim', () => {
  it('gives a class-less child the class a gate selects on', () => {
    const t = tree({
      'a/parent.yaml': { class: '/x/Y', data: {} },
      'a/child.yaml': { extends: '/a/parent', data: { k: 1 } },
    });
    const idx = inheritanceIndex(t.serverSrc, t.contentDir);
    const raw = { extends: '/a/parent', data: { k: 1 } };
    const doc = effectiveDoc(t.fileOf('a/child.yaml'), raw, idx);
    expect(doc.class).toBe('/x/Y');
    // …and a parentless row passes through as the very same object.
    const plain = { class: '/x/Y', data: {} };
    expect(effectiveDoc(t.fileOf('a/parent.yaml'), plain, idx)).toBe(plain);
  });
});

describe('fieldMetaKeys', () => {
  it('reads the top-level keys only, never a nested entry’s properties', () => {
    const keys = fieldMetaKeys(`
      static fieldMeta: FieldMeta = {
        path: { persistent: true },
        props: { persistent: true, instruction: true, inherit: 'by-entry' },
        'quoted-key': { persistent: true },
      };
    `);
    expect(keys).toEqual(['path', 'props', 'quoted-key']);
  });
});

describe('isTemplateRelPath', () => {
  const kinds = new Set(['emotes', 'recipes', 'settings']);
  it('skips a kind dir and skips cmd/ at ANY depth', () => {
    expect(isTemplateRelPath('emotes/body/bow.yaml', kinds)).toBe(false);
    expect(isTemplateRelPath('platform/cmd/shell/edit.yaml', kinds)).toBe(false);
    expect(isTemplateRelPath('platform/thing/can.yaml', kinds)).toBe(true);
    expect(isTemplateRelPath('home.yaml', kinds)).toBe(true);
  });
});

describe('fieldMetaEntries — entryKey (agent-taxonomy D1)', () => {
  it('reads a multi-line entry’s inherit rule and entry key', () => {
    const src = `class X { static fieldMeta = {
      // a comment
      behaviors: {
        persistent: true,
        inherit: 'by-entry',
        entryKey: 'brain',
      },
      costume: { persistent: true, inherit: 'by-entry' },
    }; }`;
    const m = fieldMetaEntries(src);
    expect(m.get('behaviors')).toEqual({ inherit: 'by-entry', entryKey: 'brain' });
    expect(m.get('costume')).toEqual({ inherit: 'by-entry' });
  });

  it('⭐ the shipped Behaved declaration reads as by-entry on brain', () => {
    const idx = inheritanceIndex();
    expect(idx.rules('/platform/agent/Cast').get('behaviors')).toMatchObject({
      inherit: 'by-entry',
      entryKey: 'brain',
    });
  });
});

describe('effectiveRows (#213)', () => {
  const t = tree({
    'stuff/thing/kind/blade.yaml': { abstract: true, class: '/x/Blade', data: { edge: 3 } },
    'stuff/thing/knife.yaml': { extends: '/stuff/thing/kind/blade', data: { name: 'knife' } },
    'trade/x/thing/axe.yaml': { class: '/x/Axe', data: {} },
    'trade/x/idea/cmd/system/GoController.yaml': { class: '/x/GoController' },
  });
  const idx = inheritanceIndex(t.serverSrc, t.contentDir);

  it('folds the chain and skips a kind: the child is found by the class it inherits', () => {
    const rows = effectiveRows(idx);
    const knife = rows.find((r) => r.path === '/stuff/thing/knife');
    expect(knife?.class).toBe('/x/Blade');
    expect(knife?.data).toEqual({ edge: 3, name: 'knife' });
    expect(knife?.raw.class).toBeUndefined();
    expect(rows.some((r) => r.path === '/stuff/thing/kind/blade')).toBe(false);
  });

  it('yields a kind when asked, narrows by prefix, and reads controller rows only on request', () => {
    expect(effectiveRows(idx, { includeAbstract: true }).some((r) => r.path === '/stuff/thing/kind/blade')).toBe(true);
    expect(effectiveRows(idx, { under: '/trade/x' }).map((r) => r.path)).toEqual(['/trade/x/thing/axe']);
    expect(effectiveRows(idx).some((r) => r.path.includes('/idea/cmd/'))).toBe(false);
    const withCtl = effectiveRows(idx, { controllers: true, contentDir: t.contentDir });
    expect(withCtl.find((r) => r.path === '/trade/x/idea/cmd/system/GoController')?.class).toBe('/x/GoController');
  });
});
