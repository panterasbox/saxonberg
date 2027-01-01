/**
 * The species pages (species W7, N19): one page per people of the kit and
 * per rung of the tree that has a folk name, each bound to its row as a
 * typed `template` subject, so the creature card's chip has somewhere to go
 * (`wiki troll`) and the page's `<composition>` shows the row's own
 * portrait and what it is.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { documentFile, shippedDocuments, packFiles } from '../../../../../scripts/pack-roots';

const PAGES = '/wiki/main/';
const SPECIES = '/nature/idea/species/';

interface Front {
  title: string;
  subject?: { kind: string; ref: string };
}

function front(slug: string): { front: Front; body: string } {
  const page = parse(readFileSync(documentFile(`${PAGES}${slug}`), 'utf8')) as Front & { body: string };
  return { front: page, body: page.body };
}

const ROWS = packFiles().filter((f) => f.tree === 'content' && f.pack === 'nature' && f.address.startsWith(SPECIES));
const ADDRESSES = new Set(ROWS.map((f) => f.address));
const slugs = shippedDocuments('wiki')
  .filter((d) => d.pack === 'nature' && d.path.startsWith(PAGES) && ((parse(readFileSync(d.file, 'utf8')) as Front).subject?.ref ?? '').startsWith(SPECIES))
  .map((d) => d.path.slice(PAGES.length));
const subjects = new Map(slugs.map((s) => [front(s).front.subject?.ref, s]));

describe('⭐ the species pages', () => {
  it.each(slugs)('%s is about a row that exists, and composes it', (slug) => {
    const { front: f, body } = front(slug);
    expect(f.subject?.kind).toBe('template');
    const ref = f.subject!.ref;
    expect(ADDRESSES.has(ref), `${ref} has no row`).toBe(true);
    expect(body).toContain(`<composition kind="template" of="${ref}"/>`);
  });

  it('`wiki troll` names the troll', () => {
    expect(front('troll').front.subject?.ref).toBe(
      '/nature/idea/species/animalia/chordata/mammalia/primates/hominidae/homo/trollius',
    );
  });

  it('every people of the kit, and every rung with a folk name, has its page', () => {
    expect(ROWS.length).toBeGreaterThan(0);
    for (const { file, address: path } of ROWS) {
      const text = readFileSync(file, 'utf8');
      const row = parse(text) as { extends?: string; class?: string; data?: { folkName?: string } };
      const people = row.extends === '/nature/idea/species/kind/hominid' || row.class === '/platform/idea/species/ConstructedPerson';
      const named = typeof row.data?.folkName === 'string';
      if (people || named) expect(subjects.get(path), `no page about ${path}`).toBeDefined();
    }
  });
});
