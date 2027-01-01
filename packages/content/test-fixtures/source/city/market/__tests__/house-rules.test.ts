/**
 * The shipped house rules parse with their norms (sanitation R1, D143) —
 * tested beside the content (moved out of the kernel's norm suite at the
 * finalize audit, `lint:test-content`): the Sump's one norm, and the
 * lounge's four this pack's reference world sits beside.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import LawCatalogue from '@saxonberg/server/mud/platform/idea/catalogue/LawCatalogue';
import { TABLE_SETTING } from '@saxonberg/server/mud/lib/craft/PlaceSetting';
import { CraftingApi } from '@saxonberg/server/mud/api/crafting';
import { DocumentApi } from '@saxonberg/server/mud/api/document';
import { ParcelApi } from '@saxonberg/server/mud/api/parcel';
import { makeStuff } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';

const CONTENT = fileURLToPath(new URL('../../../../../', import.meta.url));

function shipped(file: string): Record<string, unknown> {
  return YAML.parse(readFileSync(CONTENT + file, 'utf8')) as Record<string, unknown>;
}

describe('the shipped house rules (D143)', () => {
  const cat = (): LawCatalogue => makeStuff(() => new LawCatalogue());

  it("⭐ the lounge's house rules parse with four norms, the Sump's with one", () => {
    const lounge = cat().parse(shipped('panterasbox-lounge/documents/law/house-rules.law.yaml'), '/world/lounge/law/house-rules');
    expect(lounge.getNorms().map((n) => [n.getCitation(), n.getAt(), n.getStated('upkeep'), n.getStated('staffWash'), n.getStated('setting')])).toEqual([
      ['house-rules/1.4', '/world/lounge/place/lounge', undefined, undefined, 'shared'],
      ['house-rules/1.5', '/world/lounge/place/side-room', undefined, undefined, 'shared'],
      ['house-rules/2.4', '/world/lounge/place/bar', undefined, true, undefined],
      ['house-rules/3.1', '/world/lounge/place/restroom', 'clean', undefined, undefined],
    ]);
    expect(lounge.getNorms()[2]?.getRef().text).toBe('Staff wash their hands before they serve.');
    expect(lounge.getNorms()[3]?.getRef().text).toBe('Leave the restroom as clean as you found it.');
    const sump = cat().parse(shipped('test-fixtures/documents/law/sump-house-rules.law.yaml'), '/world/terminus/law/sump-house-rules');
    expect(sump.getTitle()).toBe('House Rules of the Sump');
    expect(sump.getNorms().map((n) => [n.getAt(), n.getStated('upkeep')])).toEqual([['/world/terminus/city/market/dive-bar', 'soiled']]);
    expect(sump.getNorms()[0]?.getRef().text).toBe('Nobody here minds the state of the restroom.');
  });

  it('⭐ the towpath cottage asks for shoes off, and of nowhere else', () => {
    const [rule, ...rest] = cat()
      .parse(shipped('test-fixtures/documents/law/towpath-cottage-house-rules.law.yaml'), '/world/terminus/law/towpath-cottage-house-rules')
      .getNorms();
    expect(rest).toEqual([]);
    expect([rule?.getSubjects(), rule?.getStated('footwear'), rule?.getAt()]).toEqual([['footwear'], 'off', '/world/terminus/city/wharfside/cottage']);
  });

  it('⭐ the lounge lays its tables shared (articles 1.4 and 1.5), and the bar next to it says nothing of tables', async () => {
    const settings = CraftingApi.placeSettings();
    const path = '/base-library/place-settings/shared';
    settings.remember(path, settings.parse(shipped('base-library/documents/place-settings/shared.place-setting.yaml'), path));
    const law = { getPath: () => '/world/lounge/law/house-rules', getKind: () => 'law', getData: () => shipped('panterasbox-lounge/documents/law/house-rules.law.yaml') };
    vi.spyOn(DocumentApi, 'list').mockResolvedValue([law] as never);
    vi.spyOn(ParcelApi, 'coveringParcelOfSync').mockReturnValue({ getExtent: () => '/world/lounge', getParentParcel: () => null } as never);
    const rules = cat();
    expect(await rules.normAt(TABLE_SETTING, ['/world/lounge/place/lounge'])).toBe('shared');
    expect(await rules.normAt(TABLE_SETTING, ['/world/lounge/place/side-room'])).toBe('shared');
    expect(await rules.normAt(TABLE_SETTING, ['/world/lounge/place/bar'])).toBeNull();
    vi.restoreAllMocks();
  });

  it('P29: a norm sets no setting, pays nothing, schedules nothing', () => {
    const law = cat().parse(shipped('panterasbox-lounge/documents/law/house-rules.law.yaml'), '/world/lounge/law/house-rules');
    expect([law.getParameters(), law.getAwards(), law.getSchedule()]).toEqual([[], [], []]);
  });
});
