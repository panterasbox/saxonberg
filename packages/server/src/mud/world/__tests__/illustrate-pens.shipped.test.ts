/**
 * `illustrate pens` (images plan W0): the pens, one line each — name,
 * attribution, what it draws — read off the SHIPPED pen rows, in the
 * requirements' transcript's words and order. A test of shipped content, so
 * it lives with the world's tests (lint:test-content).
 */

import '../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { parse } from 'yaml';
import IllustratePensController from '../../platform/idea/cmd/author/illustrate/IllustratePensController';
import PenCatalogue from '../../platform/idea/catalogue/PenCatalogue';
import IllustrationCatalogue from '../../platform/idea/catalogue/IllustrationCatalogue';
import { MessageApi } from '../../api/message';
import { StuffApi } from '../../api/stuff';
import { Idea } from '../../lib/stuff/Idea';
import { makeStuff, makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import { TestHarnessApi } from '../../api/test-harness';
import type { CommandContext } from '../../api/command';

const CONTENT = new URL('../../../../../content/', import.meta.url);

/** Every shipped pen row: its file, and the path it lands at. */
const SHIPPED: Array<[file: string, path: string]> = [
  ['platform/content/platform/pens/plain.yaml', '/platform/pens/plain'],
  ['panterasbox-lounge/content/world/lounge/pens/engraving.yaml', '/world/lounge/pens/engraving'],
  ['panterasbox-lounge/content/world/lounge/pens/poster.yaml', '/world/lounge/pens/poster'],
  ['saxonberg/content/world/saxonberg/pens/beaux-arts.yaml', '/world/saxonberg/pens/beaux-arts'],
  ['species-and-names/content/stuff/pens/audubon.yaml', '/stuff/pens/audubon'],
  ['species-and-names/content/stuff/pens/portrait.yaml', '/stuff/pens/portrait'],
  ['generic-objects/content/generic-objects/pens/encyclopedie.yaml', '/generic-objects/pens/encyclopedie'],
  ['base-library/content/stuff/pens/watercolor.yaml', '/stuff/pens/watercolor'],
];

const catalogue = (): PenCatalogue =>
  StuffApi.singletonSync('/platform/idea/catalogue/PenCatalogue', () => new PenCatalogue());

let told: string[];

beforeEach(() => {
  for (const [file, path] of SHIPPED) {
    const data = parse(readFileSync(new URL(file, CONTENT), 'utf8')) as Record<string, unknown>;
    catalogue().remember(path, catalogue().parse(data, path));
  }
  // The rows are resident as the boot's read leaves them; no store here.
  vi.spyOn(PenCatalogue.prototype, 'ensureAll').mockResolvedValue();
  vi.spyOn(IllustrationCatalogue.prototype, 'ensureAll').mockResolvedValue();
  told = [];
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.toSelf = (m: unknown) => {
      told.push(String((m as { toString(): string }).toString()));
      return b;
    };
    b.send = () => {};
    return b as never;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  catalogue().forget();
});

async function run(): Promise<string[]> {
  const actor = makeStuffAtPath(() => new Idea(), '/platform/agent/Avatar/dev');
  const ctrl = makeStuff(() => new IllustratePensController());
  const context = { commandGiver: actor as never, note: vi.fn() } as unknown as CommandContext;
  await TestHarnessApi.actAs(context.commandGiver, () => ctrl.execute({} as never, context));
  return told.join('\n').split('\n');
}

describe('illustrate pens', () => {
  it('lists the plain pen and the seven content pens, in the transcript\'s order and words', async () => {
    const lines = (await run()).map((l) => l.trim().split(/\s{2,}/));
    expect(lines).toEqual([
      ['plain', 'original', 'everything, unless its content names a pen'],
      ['Art Deco (engraving)', 'school of Art Deco', "the lounge and Dave's Bar: places"],
      ['Art Deco (poster)', 'school of Art Deco', "the lounge and Dave's Bar: people"],
      ['Beaux-Arts', 'school of Beaux-Arts architectural rendering', 'Saxonberg'],
      ['Audubon', 'after John James Audubon', 'animal species'],
      ['the Deco portrait set', 'school of Art Deco', "the peoples' portraits"],
      ['the Encyclopédie', 'after the Encyclopédie', 'kinds of things'],
      ['storybook watercolor', "school of children's storybook watercolor", 'retired'],
    ]);
  });

  it('aligns its columns, the longest attribution two spaces from what it draws', async () => {
    const lines = await run();
    const drawsAt = lines.map((l) => l.lastIndexOf('  ') + 2);
    const beaux = lines.find((l) => l.includes('Beaux-Arts architectural rendering'))!;
    expect(beaux).toContain('rendering  Saxonberg');
    expect(new Set(lines.map((l) => l.indexOf(l.trim().split(/\s{2,}/)[1]!))).size).toBe(1);
    expect(drawsAt.filter((at) => at === drawsAt[0]).length).toBe(lines.length - 1);
  });
});
