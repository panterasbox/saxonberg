/**
 * The creature card's species chip (species D18, G14): a body with no
 * picture of its own projects the rung this viewer reads it at, and the
 * page the chip opens — the NEAREST rung at or above the read that has one;
 * with none anywhere above, a chip that opens nothing.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { OrganismMixin } from '../Organism';
import { Idea } from '../../stuff/Idea';
import { MixinApi } from '../../../api/mixin';
import { StuffApi } from '../../../api/stuff';
import { WikiApi } from '../../../api/wiki';
import { GrammarApi } from '../../../api/grammar';
import type { SubscribableFieldDescriptor } from '../../../api/subscription';
import type { Stuff } from '../../stuff/Stuff';
import type { RungRead } from '../Organism';

const Body = OrganismMixin(Idea);
const rung = (Body as unknown as { subscribableFields: SubscribableFieldDescriptor[] }).subscribableFields.find(
  (d) => d.name === 'rung',
)!;

const PROCYONIDAE = '/nature/idea/species/animalia/chordata/mammalia/carnivora/procyonidae';
const CARNIVORA = '/nature/idea/species/animalia/chordata/mammalia/carnivora';
const MAMMALIA = '/nature/idea/species/animalia/chordata/mammalia';

/** The tree above procyonidae, as `FieldMarked.treeNode()` answers it. */
const PARENT: Record<string, string | null> = {
  [PROCYONIDAE]: CARNIVORA,
  [CARNIVORA]: MAMMALIA,
  [MAMMALIA]: null,
};

function read(node: string, words: string): RungRead {
  return { node, folkName: words, phrase: GrammarApi.properPhrase(words), marks: [], how: 'familiar', mistaken: false };
}

function body(opts: { own?: string; read: RungRead | null }): Stuff {
  return {
    getIllustration: () => opts.own ?? null,
    rungFor: () => opts.read,
  } as unknown as Stuff;
}

const viewer = {} as never;

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(MixinApi, 'isOrganism').mockReturnValue(true as never);
  vi.spyOn(MixinApi, 'isVisible').mockReturnValue(true as never);
  vi.spyOn(MixinApi, 'isFieldMarked').mockReturnValue(true as never);
  vi.spyOn(StuffApi, 'findByTemplatePath').mockImplementation(((path: string) => ({
    treeNode: () => ({ parentPath: PARENT[path] ?? null }),
  })) as never);
});

describe('⭐ the species chip', () => {
  it('the porter: no picture of his own, and a troll chip that opens the troll page', () => {
    const TROLL = '/nature/idea/species/animalia/chordata/mammalia/primates/hominidae/homo/trollius';
    vi.spyOn(WikiApi, 'pageAbout').mockImplementation((p) => (p === TROLL ? 'troll' : null));
    expect(rung.read!(body({ read: read(TROLL, 'troll') }), viewer)).toEqual({
      folkName: 'troll',
      node: TROLL,
      page: 'troll',
    });
  });

  it('a body with its OWN picture shows that, and no chip', () => {
    vi.spyOn(WikiApi, 'pageAbout').mockReturnValue('troll');
    expect(rung.read!(body({ own: 'agent/katie.png', read: read('/x', 'troll') }), viewer)).toBeUndefined();
  });

  it('⭐ G14: a rung with no page opens the nearest one above it', () => {
    vi.spyOn(WikiApi, 'pageAbout').mockImplementation((p) => (p === MAMMALIA ? 'mammalia' : null));
    expect(rung.read!(body({ read: read(PROCYONIDAE, 'something like a cat') }), viewer)).toEqual({
      folkName: 'something like a cat',
      node: PROCYONIDAE,
      page: 'mammalia',
    });
  });

  it('⚠ G14: with no page anywhere above, the chip names the rung and opens nothing', () => {
    vi.spyOn(WikiApi, 'pageAbout').mockReturnValue(null);
    expect(rung.read!(body({ read: read(PROCYONIDAE, 'something like a cat') }), viewer)).toEqual({
      folkName: 'something like a cat',
      node: PROCYONIDAE,
    });
  });

  it('a body the viewer cannot place projects nothing', () => {
    vi.spyOn(WikiApi, 'pageAbout').mockReturnValue('troll');
    expect(rung.read!(body({ read: null }), viewer)).toBeUndefined();
  });
});
