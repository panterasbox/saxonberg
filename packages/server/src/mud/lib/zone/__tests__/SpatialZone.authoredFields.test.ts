/**
 * ⚠⚠ **Every key a shipped zone row authors must be declared in some
 * zone class's `fieldMeta` — because the failure is SILENT.**
 *
 * `fieldMeta` is what the applier reflects through. An undeclared key
 * in a `data:` block is not an error and not a warning: it is discarded,
 * and the zone comes up as though the author had written nothing. This
 * has now cost two separate things:
 *
 *  - `deposit:` was authored on Rejection's region zone, a plain
 *    `CartesianZone`, and vanished. `Working.getDeposit()` answered
 *    `null`, `facesOf()` returned nothing, and `hew west` said *"you
 *    can't cut 'west' here"* in a room whose own prose says there is
 *    green in the face. Found by DRIVING — no unit test could have
 *    caught it, because every fixture set the field on the object.
 *  - `address:` was the documented step 2 of `AddressLogic`'s resolve
 *    (*"spatial-zone fallthrough"*), and **no zone class had ever
 *    declared it**, so the `source: 'zone'` branch of a shipped enum was
 *    unreachable and every zone-scoped address silently resolved to
 *    nothing.
 *
 * A test that only checked the two fields we just added would pass
 * forever while the next one rotted the same way, so this reads the
 * SHIPPED ROWS and checks every key they use.
 */

import '../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import YAML from 'yaml';
import { Zone } from '../Zone';
import { SpatialZone } from '../SpatialZone';
import { StuffApi } from '../../../api/stuff';
import { MixinApi } from '../../../api/mixin';
import type { AnyConstructor } from '../../../api/mixin';

const HERE = dirname(fileURLToPath(import.meta.url));
const CONTENT = join(HERE, '..', '..', '..', '..', '..', '..', 'content');

/**
 * The fields a given zone class can actually carry — ⭐ **derived from
 * the row's OWN class, never from a list here.**
 *
 * An earlier cut enumerated four zone classes and immediately reported
 * two false offenders, because `WikiNamespaceZone` declares `protection`
 * and was not in the list. That is the same mistake in miniature that
 * this test exists to catch, so it does not get to make it: resolve the
 * class the row names and ask `MixinApi.getAllFieldMeta`, which walks the
 * chain exactly as the applier does.
 */
async function fieldsOf(classPath: string): Promise<Set<string> | null> {
  try {
    const ctor = (await StuffApi.loadClassByPath(classPath)) as AnyConstructor;
    return new Set(Object.keys(MixinApi.getAllFieldMeta(ctor)));
  } catch {
    return null; // Unresolvable class — `lint:instanceable`'s problem.
  }
}

/** Every shipped `.yaml` under every pack's `content/`. */
function shippedRows(): Array<{ file: string; doc: Record<string, unknown> }> {
  const out: Array<{ file: string; doc: Record<string, unknown> }> = [];
  const walk = (dir: string, rel: string): void => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) {
        if (entry === 'node_modules') continue;
        walk(full, `${rel}/${entry}`);
        continue;
      }
      if (!entry.endsWith('.yaml')) continue;
      try {
        const doc = YAML.parse(readFileSync(full, 'utf8')) as Record<string, unknown>;
        if (doc && typeof doc === 'object') out.push({ file: `${rel}/${entry}`, doc });
      } catch {
        // A row that does not parse is another gate's problem.
      }
    }
  };
  for (const pack of readdirSync(CONTENT)) {
    const content = join(CONTENT, pack, 'content');
    try {
      if (statSync(content).isDirectory()) walk(content, pack);
    } catch {
      // No content dir — a capability pack that ships only `src/`.
    }
  }
  return out;
}

describe('a zone row cannot author a field the hydrator will discard', () => {
  it('⭐ every key on every shipped ZONE row is declared in fieldMeta', async () => {
    const offenders: string[] = [];
    let checked = 0;

    for (const { file, doc } of shippedRows()) {
      const cls = typeof doc.class === 'string' ? doc.class : '';
      if (!/Zone$/.test(cls)) continue;
      const data = doc.data as Record<string, unknown> | undefined;
      if (!data) continue;
      const declared = await fieldsOf(cls);
      if (declared === null) continue;
      checked += 1;
      for (const key of Object.keys(data)) {
        if (!declared.has(key)) offenders.push(`${file}: ${key}`);
      }
    }

    // ⚠ A scan that matched nothing would pass identically (testing.md
    // check 1). Rejection alone ships four zone rows.
    expect(checked).toBeGreaterThanOrEqual(4);
    expect(offenders, `undeclared zone keys:\n  ${offenders.join('\n  ')}`).toEqual([]);
  });

  it('⚠ the two that were silently discarded are declared now', async () => {
    const declared = (await fieldsOf('/platform/idea/zone/CartesianZone'))!;
    // `deposit` — vanished off a plain CartesianZone; cost a live drive.
    expect(declared.has('deposit')).toBe(true);
    // `_address` (was `address`) — AddressLogic's documented step 2, unreachable until now.
    expect(declared.has('_address')).toBe(true);
    // `groundCharacter` — the third. `trade-farming` shipped three
    // controllers reading it and no zone class declaring it, so the
    // authored half of the soil field was unreachable. Found the same
    // way `deposit` was: by cold-booting and reading the diagnostics.
    expect(declared.has('groundCharacter')).toBe(true);
  });

  /**
   * ⭐⭐ **The general form of the bug, and the reason it happened a third
   * time.** The scan above reads shipped ROWS, so it can only catch a
   * field somebody actually authored. `groundCharacter` was authored
   * nowhere — the READER shipped first, against a field that did not
   * exist, and the row that would have tripped the gate was never
   * written because the feature looked finished.
   *
   * So this reads the other end: every literal name any code asks
   * `lookupField` for must be declared on some zone class. The declared
   * set is DERIVED from the classes shipped rows actually name (never a
   * list here — the mistake this file exists to catch).
   */
  it('⭐⭐ every field NAME any code looks up is declared somewhere', async () => {
    const zoneClasses = new Set<string>();
    for (const { doc } of shippedRows()) {
      const cls = typeof doc.class === 'string' ? doc.class : '';
      if (/Zone$/.test(cls)) zoneClasses.add(cls);
    }
    const declared = new Set<string>();
    for (const cls of zoneClasses) {
      for (const key of (await fieldsOf(cls)) ?? []) declared.add(key);
    }
    expect(zoneClasses.size).toBeGreaterThanOrEqual(2);

    const looked = new Map<string, string>();
    const walkSrc = (dir: string, rel: string): void => {
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) {
          if (entry === 'node_modules' || entry === '__tests__') continue;
          walkSrc(full, `${rel}/${entry}`);
          continue;
        }
        if (!entry.endsWith('.ts')) continue;
        const src = readFileSync(full, 'utf8');
        for (const m of src.matchAll(
          /lookupField(?:<[^>]*>)?\(\s*['"]([A-Za-z0-9_]+)['"]/g,
        )) {
          looked.set(m[1]!, `${rel}/${entry}`);
        }
      }
    };
    walkSrc(join(HERE, '..', '..', '..'), 'server/mud');
    for (const pack of readdirSync(CONTENT)) {
      const src = join(CONTENT, pack, 'src');
      try {
        if (statSync(src).isDirectory()) walkSrc(src, `${pack}/src`);
      } catch {
        // A content-only pack ships no `src/`.
      }
    }

    // ⚠ A scan that matched nothing would pass identically.
    expect(looked.size).toBeGreaterThanOrEqual(4);
    const offenders = [...looked]
      .filter(([name]) => !declared.has(name))
      .map(([name, file]) => `${name} (read by ${file})`);
    expect(
      offenders,
      `lookupField names no zone class declares:\n  ${offenders.join('\n  ')}`,
    ).toEqual([]);
  });

  it('⭐ and the resolver step they feed reads them off a SpatialZone', () => {
    const meta = (SpatialZone as unknown as { fieldMeta: Record<string, unknown> })
      .fieldMeta;
    // On SpatialZone rather than Zone, for the reason stocks/favours are:
    // a FolderZone is a namespace root, and "the street address of /wiki"
    // is not a question.
    expect(meta._address).toBeDefined();
    expect(meta.deposit).toBeDefined();
    expect(meta.groundCharacter).toBeDefined();
    const base = (Zone as unknown as { fieldMeta: Record<string, unknown> }).fieldMeta;
    expect(base._address).toBeUndefined();
    expect(base.deposit).toBeUndefined();
    expect(base.groundCharacter).toBeUndefined();
  });

  it('⭐ geography sits on SpatialZone — the region in space — and not on Zone', () => {
    // Every zone flavour inherits `Zone`, so a field there is offered for a
    // FolderZone (`/wiki`), a Clade (Animalia) and the HomeZone: none has a
    // height or a latitude. A region authors them once and every room
    // beneath agrees through the walk; a city with no rooms of its own
    // (Terminus) is a spatial zone holding none.
    const base = (Zone as unknown as { fieldMeta: Record<string, unknown> }).fieldMeta;
    const spatial = (SpatialZone as unknown as {
      fieldMeta: Record<string, { authorable?: boolean }>;
    }).fieldMeta;
    for (const key of ['elevation', 'latitude', 'continentality', 'climateOffsetK']) {
      expect(base[key], `${key} on Zone`).toBeUndefined();
      expect(spatial[key]?.authorable, `${key} on SpatialZone`).toBe(true);
    }
    // …and `wire` is the wire roots' alone.
    expect(base.wire).toBeUndefined();
  });
});
