/**
 * The shipped house rules parse with their norms (sanitation R1, D143) —
 * tested beside the content (moved out of the kernel's norm suite at the
 * finalize audit, `lint:test-content`): the Sump's one norm, and the
 * lounge's two this pack's reference world sits beside.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import LawCatalogue from '@saxonberg/server/mud/platform/idea/catalogue/LawCatalogue';
import { makeStuff } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';

const CONTENT = fileURLToPath(new URL('../../../../../', import.meta.url));

function shipped(file: string): Record<string, unknown> {
  return YAML.parse(readFileSync(CONTENT + file, 'utf8')) as Record<string, unknown>;
}

describe('the shipped house rules (D143)', () => {
  const cat = (): LawCatalogue => makeStuff(() => new LawCatalogue());

  it("⭐ the lounge's house rules parse with three norms, the Sump's with one", () => {
    const lounge = cat().parse(shipped('panterasbox-lounge/content/law/house-rules.yaml'), '/world/lounge/law/house-rules');
    expect(lounge.getNorms().map((n) => [n.getCitation(), n.getAt(), n.getStates().upkeep, n.getStates().staffWash])).toEqual([
      ['house-rules/1.4', '/world/lounge/place/lounge', null, null],
      ['house-rules/2.4', '/world/lounge/place/bar', null, true],
      ['house-rules/3.1', '/world/lounge/place/restroom', 'clean', null],
    ]);
    expect(lounge.getNorms()[1]?.getRef().text).toBe('Staff wash their hands before they serve.');
    expect(lounge.getNorms()[2]?.getRef().text).toBe('Leave the restroom as clean as you found it.');
    const sump = cat().parse(shipped('test-fixtures/content/law/sump-house-rules.yaml'), '/world/terminus/law/sump-house-rules');
    expect(sump.getTitle()).toBe('House Rules of the Sump');
    expect(sump.getNorms().map((n) => [n.getAt(), n.getStates().upkeep])).toEqual([['/world/terminus/city/market/dive-bar', 'soiled']]);
    expect(sump.getNorms()[0]?.getRef().text).toBe('Nobody here minds the state of the restroom.');
  });

  it('P29: a norm sets no setting, pays nothing, schedules nothing', () => {
    const law = cat().parse(shipped('panterasbox-lounge/content/law/house-rules.yaml'), '/world/lounge/law/house-rules');
    expect([law.getParameters(), law.getAwards(), law.getSchedule()]).toEqual([[], [], []]);
  });
});
