/**
 * Every seeded wiki page's subject must name a **real template**.
 *
 * ⚠ The gap this closes, found by a human looking at the running
 * page: `main:oak` shipped bound to `/nature/idea/material/oak`, which does
 * not exist — the material is `/nature/idea/material/wood/oak`. The flagship
 * demonstration of the live architecture panel rendered an error
 * message where the panel should be, on the one page whose entire job
 * is to show the panel working.
 *
 * Two things made it survivable, and both are worth naming:
 *
 *  - `wiki dangling` reported it correctly the whole time. The
 *    machinery was right; nobody ran it. A report only helps if
 *    something *runs* it, which is what this file is.
 *  - The seed's own comment rationalized the miss ("may not exist on
 *    every deploy, and that is FINE… exercises the honest path"),
 *    which is how a typo acquires a design justification and stops
 *    looking like a typo.
 *
 * Checked against the real template tree on disk — every row of every
 * content pack — rather than against a fixture, because a fixture
 * would agree with whatever the seed says. This is the same
 * enumeration `scripts/check-instanceable-placement.ts` performs.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import YAML from 'yaml';
import { Mixins } from '../lib/mixin';
import { shippedDocuments, packFiles } from '../../../scripts/pack-roots';

/** Every template path the packs ship. */
function templatePaths(): Set<string> {
  return new Set(packFiles().filter((f) => f.tree === 'content').map((f) => f.address));
}

interface SeedEntry {
  page: string;
  subject?: { kind?: string; ref?: string; refs?: string[] } | null;
  body?: string;
}

function seededPages(): SeedEntry[] {
  return shippedDocuments('wiki')
    .filter((d) => d.pack === 'wiki-starter')
    .map((d) => {
      const { subject, body } = YAML.parse(readFileSync(d.file, 'utf8')) as Pick<SeedEntry, 'subject' | 'body'>;
      return { page: d.path.slice('/wiki/'.length).replace('/', ':'), subject: subject ?? null, body: body ?? '' };
    });
}

describe('shipped wiki subjects (the wiki-starter pack)', () => {
  it('the pack parses and ships pages', () => {
    expect(seededPages().length).toBeGreaterThan(0);
  });

  it('⭐ every `template` subject resolves to a real template', () => {
    const known = templatePaths();
    const broken = seededPages()
      .filter((p) => p.subject?.kind === 'template')
      .filter((p) => !known.has(String(p.subject?.ref)))
      .map((p) => `${p.page} → ${p.subject?.ref}`);
    expect(broken).toEqual([]);
  });

  it('⭐ every `<composition of="…">` in a body names a real subject', () => {
    // The frontmatter subject and the in-body panel are separate refs
    // and can disagree — the panel is what the reader actually sees.
    //
    // ⚠ Two KINDS of ref, and this gate checked only one. It read every
    // `of=` as a template path, which was true while the starter pack
    // shipped nothing but template panels; the first `kind="mixin"` page
    // failed it for naming a mixin correctly. A mixin ref is checked
    // against the mixin registry instead, which is the same guarantee
    // for the same reason: a ref nothing resolves renders as
    // "(nothing yet)", and an empty panel is indistinguishable from a
    // true one.
    const known = templatePaths();
    const mixinNames = new Set(Object.values(Mixins).map(String));
    const broken: string[] = [];
    for (const page of seededPages()) {
      const body = String(
        (page as unknown as { body?: string }).body ?? '',
      );
      for (const m of body.matchAll(/<composition\b[^>]*\bof="([^"]+)"/g)) {
        const ref = m[1]!;
        const ok = ref.startsWith('/')
          ? known.has(ref)
          : ref.endsWith('Mixin') && mixinNames.has(ref);
        if (!ok) broken.push(`${page.page} → ${ref}`);
      }
    }
    expect(broken).toEqual([]);
  });

  it('⭐ every `mixin` and `composition` subject names a kernel mixin (cms D12)', () => {
    // The subject writes the page's reference block and panel now, so a
    // typo'd ref is an empty panel exactly as a typo'd in-body one was.
    const mixinNames = new Set(Object.values(Mixins).map(String));
    const subjects = seededPages().filter((p) => p.subject?.kind === 'mixin' || p.subject?.kind === 'composition');
    expect(subjects.length).toBeGreaterThan(5);
    const broken = subjects
      .flatMap((p) => (p.subject?.kind === 'mixin' ? [p.subject.ref] : (p.subject?.refs ?? [])).map((r) => [p.page, String(r)] as const))
      .filter(([, r]) => !mixinNames.has(r))
      .map(([page, r]) => `${page} → ${r}`);
    expect(broken).toEqual([]);
    expect(subjects.some((p) => p.page === 'main:container-and-sealable')).toBe(true);
  });

  it('⚠ the mixin half of that gate is not vacuous either', () => {
    // A typo'd mixin name renders an empty panel, exactly like a typo'd
    // template path. Prove the check can fail.
    const mixinNames = new Set(Object.values(Mixins).map(String));
    expect(mixinNames.has('AtmosphericMixin')).toBe(true);
    expect(mixinNames.has('AtmosfericMixin')).toBe(false);
  });

  it('the enumeration finds the tree at all — the guard is not vacuous', () => {
    // A path bug here would empty `known`, and an empty `known` makes
    // the two assertions above fail loudly rather than pass silently
    // — but only if the enumeration is right, so check a template
    // both halves depend on.
    const known = templatePaths();
    expect(known.size).toBeGreaterThan(100);
    expect(known.has('/nature/idea/material/wood/oak')).toBe(true);
    expect(known.has('/nature/idea/material/oak')).toBe(false);
  });
});
