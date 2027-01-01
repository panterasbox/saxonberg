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
import { rowFile } from '../../../../scripts/pack-roots';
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
  ['platform/documents/pens/plain.illustration-pen.yaml', '/platform/pens/plain'],
  ['panterasbox-lounge/documents/pens/engraving.illustration-pen.yaml', '/world/lounge/pens/engraving'],
  ['panterasbox-lounge/documents/pens/poster.illustration-pen.yaml', '/world/lounge/pens/poster'],
  ['saxonberg/documents/pens/beaux-arts.illustration-pen.yaml', '/world/saxonberg/pens/beaux-arts'],
  ['nature/documents/pens/audubon.illustration-pen.yaml', '/nature/pens/audubon'],
  ['nature/documents/pens/portrait.illustration-pen.yaml', '/nature/pens/portrait'],
  ['tools/documents/pens/encyclopedie.illustration-pen.yaml', '/goods/tools/pens/encyclopedie'],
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

describe('the pen a thing is drawn in when nobody says', () => {
  it.each([
    '/goods/arms/thing/sword',
    '/goods/clothing/thing/blazer',
    '/goods/furniture/thing/fixture/sconce-lamp',
    '/goods/tableware/thing/bowl',
    '/goods/tools/thing/gear/broom',
    '/platform/thing/issued/Coin',
    '/nature/thing/sherds',
    '/system/arcana/thing/magic/wand-of-firebolt',
  ])('%s, a kind of thing, is the Encyclopédie\'s', (path) => {
    expect(rowFile(path)).toBeTruthy();
    expect(catalogue().defaultFor(path, 'thing')?.pen.getName()).toBe('the Encyclopédie');
  });
});

describe('illustrate pens', () => {
  it('lists the plain pen and the six content pens, in the transcript\'s order and words', async () => {
    const lines = (await run()).map((l) => l.trim().split(/\s{2,}/));
    expect(lines).toEqual([
      ['plain', 'original', 'everything, unless its content names a pen'],
      ['Art Deco (engraving)', 'school of Art Deco', "the lounge and Dave's Bar: places"],
      ['Art Deco (poster)', 'school of Art Deco', "the lounge and Dave's Bar: people"],
      ['Beaux-Arts', 'school of Beaux-Arts architectural rendering', 'Saxonberg'],
      ['Audubon', 'after John James Audubon', 'animal species'],
      ['the Deco portrait set', 'school of Art Deco', "the peoples' portraits"],
      ['the Encyclopédie', 'after the Encyclopédie', 'kinds of things'],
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
