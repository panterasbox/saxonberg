/**
 * Every seeded wiki page's subject must name a **real template**.
 *
 * ⚠ The gap this closes, found by a human looking at the running
 * page: `main:oak` shipped bound to `/stuff/idea/material/oak`, which does
 * not exist — the material is `/stuff/idea/material/wood/oak`. The flagship
 * demonstration of the live architecture panel rendered an error
 * message where the panel should be, on the one page whose entire job
 * is to show the panel working.
 *
 * Two things made it survivable, and both are worth naming:
 *
 *  - `wiki dangling` reported it correctly the whole time. The
 *    machinery was right; nobody ran it. A report only helps if
 *    something *runs* it, which is what this file is.
 *  - The seed's own comment rationalised the miss ("may not exist on
 *    every deploy, and that is FINE… exercises the honest path"),
 *    which is how a typo acquires a design justification and stops
 *    looking like a typo.
 *
 * Checked against the real template tree on disk — seeds plus every
 * content pack — rather than against a fixture, because a fixture
 * would agree with whatever the seed says. This is the same
 * enumeration `scripts/check-instanceable-placement.ts` performs.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync, existsSync } from 'fs';
import { join, dirname, relative, resolve } from 'path';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { Mixins } from '../lib/mixin';

const HERE = dirname(fileURLToPath(import.meta.url));
const MUD = resolve(HERE, '..');
const SERVER_ROOT = resolve(MUD, '../..');
const REPO_ROOT = resolve(SERVER_ROOT, '../..');
const SEEDS = join(MUD, 'seeds');
const CONTENT = join(REPO_ROOT, 'packages/content');
/** The starter pages ship in the `wiki-starter` pack as frontmatter `.md`. */
const WIKI_DIR = join(CONTENT, 'wiki-starter/content/wiki');

const SKIP = new Set(['node_modules', '.git', 'dist', 'build', 'coverage']);

function* walk(dir: string): Generator<string> {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const e of entries) {
    if (SKIP.has(e) || e.startsWith('.')) continue;
    const p = join(dir, e);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (e.endsWith('.yaml')) yield p;
  }
}

/** Every template path the repo seeds — `seeds/` plus each pack. */
function templatePaths(): Set<string> {
  const out = new Set<string>();
  const add = (root: string, file: string): void => {
    out.add(
      '/' + relative(root, file).replace(/\.yaml$/, '').split('\\').join('/'),
    );
  };
  for (const f of walk(SEEDS)) add(SEEDS, f);
  if (existsSync(CONTENT)) {
    for (const pack of readdirSync(CONTENT)) {
      const root = join(CONTENT, pack, 'content');
      if (existsSync(root)) for (const f of walk(root)) add(root, f);
    }
  }
  return out;
}

interface SeedEntry {
  page: string;
  subject?: { kind?: string; ref?: string; refs?: string[] } | null;
  body?: string;
}

function seededPages(): SeedEntry[] {
  const out: SeedEntry[] = [];
  for (const ns of readdirSync(WIKI_DIR)) {
    const dir = join(WIKI_DIR, ns);
    if (!statSync(dir).isDirectory()) continue;
    for (const f of readdirSync(dir)) {
      if (!f.endsWith('.md')) continue;
      const text = readFileSync(join(dir, f), 'utf8');
      const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text)!;
      const front = YAML.parse(m[1]!) as { subject?: SeedEntry['subject'] };
      out.push({ page: `${ns}:${f.replace(/\.md$/, '')}`, subject: front.subject ?? null, body: m[2] ?? '' } as SeedEntry);
    }
  }
  return out;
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
    expect(known.has('/stuff/idea/material/wood/oak')).toBe(true);
    expect(known.has('/stuff/idea/material/oak')).toBe(false);
  });
});
