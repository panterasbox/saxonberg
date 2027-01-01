/**
 * The cellars brain stays bounded and verb-driven — the farms.bounded
 * shape: a source test asserting the brain's contract facts (literal
 * player verbs only, batch bounds, state reads never act, home in
 * `finally`) so a refactor that breaks the doctrine fails loudly.
 */

import "../../../../test-bootstrap";
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SRC = readFileSync(
  fileURLToPath(new URL('../cellars.ts', import.meta.url)),
  'utf8',
);

describe('the cellars brain — bounded, literal, home in finally', () => {
  it('acts only through literal player verbs', () => {
    for (const verb of [
      '`get ${CommandLineApi.word(vk)}`',
      '`fill ${CommandLineApi.word(vk)} from vat`',
      '`close ${CommandLineApi.word(vk)}`',
      "'wallet use house'",
      '`shelf consign ${CommandLineApi.word(vk)} --ask ${ask}`',
      '`order ${CommandLineApi.word(which)}`',
      '`pour bucket into vat`',
      '`pour jar into vat`',
      '`buy ${CommandLineApi.word(kw)}`',
      // ⭐ The still leg (W6). `order ${distills.recipe}` USED to be here
      // and is gone with the recipe it named: `distill` retired when the
      // still became a fractionating host, because a still does not have
      // one output. The leg runs the pot with literal verbs now — charge,
      // light, and pour a measured step at a time into whichever vessel
      // the hand's own nose says this is.
      '`pour ${charge} into ${stillKey}`',
      '`light ${stillKey}`',
      '`pour ${stillKey} into ${target} --amount ${stepL}L`',
    ]) {
      expect(SRC).toContain(verb);
    }
    // Config-authored keywords may ride a template literal; a LIVE
    // object read may not — no command is built from world state.
    expect(SRC).not.toMatch(/forceCommand\([^)]*\$\{keywordOf/);
  });

  it('every leg is bounded', () => {
    expect(SRC).toContain('.slice(0, batch)');
    expect(SRC).toContain('i < CRUSHES_PER_BEAT');
    expect(SRC).toContain('i < count');
    expect(SRC).toContain('if (!held) break;');
    expect(SRC).toContain('if (inputsInReach(home, inputKeyword) < inputMin) break;');
  });

  it('the hand comes home in finally, from both away legs', () => {
    const matches = SRC.match(/finally \{\s*\n\s*hand\.teleport\(home/g);
    expect(matches?.length).toBe(4); // bottle, cold-store, consignHeld, buy
  });

  it('home is the authored floor, never wherever the hand is', () => {
    expect(SRC).toContain('StuffApi.findByTemplatePath(homePath)');
    expect(SRC).toContain(
      'if (hand.getContainer() !== home) hand.teleport(home',
    );
  });
});
