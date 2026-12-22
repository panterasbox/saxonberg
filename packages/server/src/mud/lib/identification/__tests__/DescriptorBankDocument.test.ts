/**
 * **A descriptor bank is a document, and a wand looks exactly as it did**
 * (paths W1, drive 6).
 *
 * The banks were rows in their own `descriptor_banks` collection, primed
 * into a static cache at install and looked up by the item class's WORD
 * (`wand`). They are `descriptor-bank` documents now, at their pack's path
 * (`/system/arcana/descriptor-banks/wand`), read through
 * `DescriptorBankCatalogue` the first time an item cites one. The look is
 * derived from the bank's key and its pools alone — so as long as the key
 * (the path's leaf) and the pools read the same, every draw is the same.
 *
 * This proves it for the shipped banks: the retired installer's reading of
 * each file (reproduced here, verbatim in its normalization) and the
 * document's reading render a seeded wand identically, across generations,
 * in name, paragraph and parts.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import YAML from 'yaml';
import { WorldClockApi } from '../../../api/worldclock';
import { MagicApi } from '../../../api/magic';
import { DocumentApi } from '../../../api/document';
import { Appearance } from '../Appearance';
import { DescriptorBank } from '../DescriptorBank';
import { IdentifiableMixin } from '../Identifiable';
import { VisibleMixin } from '../../description/Visible';
import { DetailedMixin } from '../../description/Detailed';
import { ContainableMixin } from '../../spatial/Containable';
import { BeliefStoreMixin } from '../../belief/BeliefStore';
import { PerceptionMixin } from '../../perception/Perception';
import { SensorMixin } from '../../message/Sensor';
import { Idea } from '../../stuff/Idea';
import { StoredDocument } from '../../document/StoredDocument';
import type { Stuff } from '../../stuff/Stuff';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';

class Viewer extends BeliefStoreMixin(PerceptionMixin(SensorMixin(Idea))) {}
class Wand extends IdentifiableMixin(DetailedMixin(VisibleMixin(ContainableMixin(Idea)))) {}

const BANKS_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../../../../content/arcana/content/descriptor-banks',
);
const BANK_ROOT = '/system/arcana/descriptor-banks';
const WAND = `${BANK_ROOT}/wand`;

/** Every shipped bank file: its leaf and its parsed YAML. */
function shippedBanks(): Array<{ name: string; data: Record<string, unknown> }> {
  return readdirSync(BANKS_DIR)
    .filter((f) => f.endsWith('.yaml'))
    .map((f) => ({
      name: f.replace(/\.yaml$/, ''),
      data: YAML.parse(readFileSync(join(BANKS_DIR, f), 'utf-8')) as Record<string, unknown>,
    }));
}

/**
 * The retired installer's reading of a bank file (PackLogic's
 * `descriptor-banks` reader before W1): key = the basename, prose trimmed,
 * a detail kept only when it is non-empty text, trimmed.
 */
function legacyReading(name: string, doc: Record<string, unknown>): Record<string, unknown> {
  const strings = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  const details: Record<string, string> = {};
  const raw = doc.unidentifiedDetails;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof v === 'string' && v.trim().length > 0) details[k] = v.trim();
    }
  }
  return {
    key: name,
    primary: strings(doc.primary),
    secondary: strings(doc.secondary),
    primaryAxis: typeof doc.primaryAxis === 'string' ? doc.primaryAxis : '',
    secondaryAxis: typeof doc.secondaryAxis === 'string' ? doc.secondaryAxis : '',
    unidentifiedLong: typeof doc.unidentifiedLong === 'string' ? doc.unidentifiedLong.trim() : '',
    unidentifiedDetails: details,
  };
}

function docAt(path: string, data: Record<string, unknown>): StoredDocument {
  const d = new StoredDocument();
  d.path = path;
  d.kind = 'descriptor-bank';
  d.data = data;
  return d;
}

let seq = 0;

/** A wand cited the way a row cites it — by the bank's path, read on the cite. */
async function seededWand(): Promise<Wand> {
  const w = makeStuffAtPath(() => new Wand(), `/obj/test/doc-wand-${seq++}`);
  w.setShortDescription('a wand');
  w.setIdentifiedName('a wand of firebolt');
  await w.setDescriptorClass(WAND);
  return w;
}

describe('descriptor banks as documents', () => {
  beforeEach(() => {
    WorldClockApi._resetForTesting();
    WorldClockApi._setNowProviderForTesting(() => 100000);
    Appearance.clearMemo();
    const banks = shippedBanks();
    vi.spyOn(DocumentApi, 'read').mockImplementation(async (path: string) => {
      const hit = banks.find((b) => `${BANK_ROOT}/${b.name}` === path);
      return hit ? docAt(path, hit.data) : null;
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    WorldClockApi._resetForTesting();
    Appearance.clearMemo();
  });

  it('reads every shipped bank exactly as the retired installer stored it', () => {
    for (const { name, data } of shippedBanks()) {
      const path = `${BANK_ROOT}/${name}`;
      const bank = MagicApi.descriptorBanks().parse(data, path);
      const { path: read, ...fields } = { ...bank };
      expect(read).toBe(path);
      expect(fields).toEqual(legacyReading(name, data));
    }
  });

  it('⭐ citing the bank by path reads it, and a seeded wand looks the same as before', async () => {
    const wand = await seededWand();
    // The item's own window position, so before and after compare one item.
    const seed = wand.getTurnoverSeed();
    const viewer = makeStuff(() => new Viewer()) as unknown as Stuff;
    const legacy = Object.assign(new DescriptorBank(), legacyReading('wand', shippedBanks().find((b) => b.name === 'wand')!.data));
    for (const [generation, progress] of [[0, 0], [3, 0], [3, 0.9], [11, 0.5]] as const) {
      const before = Appearance.renderFor('wand', generation, progress, seed, legacy).descriptor;
      expect(wand.renderAppearance(generation, progress)).toBe(before);
      expect(before.length).toBeGreaterThan(0);
    }
    // Pinned, so a change to the draw itself is seen too.
    expect(Appearance.descriptorFor('wand', 3, MagicApi.descriptorBanks().need(WAND))).toBe('curved banded');
    expect(wand.renderUnidentifiedLong(3, 0)).toContain(`${wand.renderAppearance(3, 0)} rod`);
    expect(wand.renderUnidentifiedLong(3, 0)).not.toContain('{');
    const parts = wand.unidentifiedDetailRootFor(viewer)!;
    expect([...parts.keys()].sort()).toEqual(['grip', 'tip']);
    expect(parts.get('grip')!.vision).toBe((legacy.unidentifiedDetails as Record<string, string>).grip);
  });

  it('a bank no document backs fails loudly at the cite, and the look falls back', async () => {
    const w = makeStuffAtPath(() => new Wand(), `/obj/test/doc-wand-${seq++}`);
    await expect(w.setDescriptorClass(`${BANK_ROOT}/missing`)).rejects.toThrow(/no descriptor-bank document/);
    expect(w.renderAppearance(3, 0)).toBe('');
  });

  it("an edit's go-live re-reads a resident bank and drops the memoized draws", async () => {
    const wand = await seededWand();
    expect(wand.renderAppearance(3, 0).length).toBeGreaterThan(0);
    vi.mocked(DocumentApi.read).mockImplementation(async (path: string) =>
      path === WAND ? docAt(path, { primary: ['edited'], primaryAxis: 'ornament' }) : null,
    );
    await MagicApi.descriptorBanks().forget([WAND]);
    expect(wand.renderAppearance(3, 0)).toBe('edited');
  });
});
