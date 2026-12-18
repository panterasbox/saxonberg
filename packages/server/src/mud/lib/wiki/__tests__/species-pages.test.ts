/**
 * The species pages (species W7, N19): one page per people of the kit and
 * per rung of the tree that has a folk name, each bound to its row as a
 * typed `template` subject, so the creature card's chip has somewhere to go
 * (`wiki troll`) and the page's `<composition>` shows the row's own
 * portrait and what it is.
 */

import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const PACK = fileURLToPath(new URL('../../../../../../content/species-and-names/content/', import.meta.url));
const PAGES = join(PACK, 'wiki/main');

interface Front {
  title: string;
  subject?: { kind: string; ref: string };
}

function front(slug: string): { front: Front; body: string } {
  const text = readFileSync(join(PAGES, `${slug}.md`), 'utf8');
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text)!;
  return { front: parse(m[1]!) as Front, body: m[2]! };
}

function rows(dir = join(PACK, 'stuff/idea/species')): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...rows(p));
    else if (name.endsWith('.yaml')) out.push(p);
  }
  return out;
}

const slugs = readdirSync(PAGES).filter((f) => f.endsWith('.md')).map((f) => f.replace(/\.md$/, ''));
const subjects = new Map(slugs.map((s) => [front(s).front.subject?.ref, s]));

describe('⭐ the species pages', () => {
  it.each(slugs)('%s is about a row that exists, and composes it', (slug) => {
    const { front: f, body } = front(slug);
    expect(f.subject?.kind).toBe('template');
    const ref = f.subject!.ref;
    expect(existsSync(join(PACK, `${ref}.yaml`)), `${ref} has no row`).toBe(true);
    expect(body).toContain(`<composition kind="template" of="${ref}"/>`);
  });

  it('`wiki troll` names the troll', () => {
    expect(front('troll').front.subject?.ref).toBe(
      '/stuff/idea/species/animalia/chordata/mammalia/primates/hominidae/homo/trollius',
    );
  });

  it('every people of the kit, and every rung with a folk name, has its page', () => {
    for (const file of rows()) {
      const text = readFileSync(file, 'utf8');
      const row = parse(text) as { extends?: string; class?: string; data?: { folkName?: string } };
      const path = '/' + relative(PACK, file).replace(/\.yaml$/, '');
      const people = row.extends === '/stuff/idea/species/kind/hominid' || row.class === '/platform/idea/species/ConstructedPerson';
      const named = typeof row.data?.folkName === 'string';
      if (people || named) expect(subjects.get(path), `no page about ${path}`).toBeDefined();
    }
  });
});
