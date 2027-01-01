/**
 * **Marks on things: two independent axes.**
 *
 *   read = perceive(the marks) + decode(the script)
 *
 * `form` gates PERCEIVE (which senses reach the marks); `script` gates
 * DECODE (whether the reader knows the system). Collapsing them is what
 * this file exists to prevent — braille is the case that proves they are
 * two, being touch-only *and* its own system, where raised common
 * lettering is touch-and-vision in the ordinary one.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MarkedMixin, MARK_FORMS } from '../Marked';
import { CultureApi } from '../../../api/culture';
import Cast from '../../../platform/agent/Cast';
import Person from '../../../platform/idea/species/Person';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';
import { PerceptionApi } from '../../../api/perception';
import { StuffApi } from '../../../api/stuff';
import { ShadowApi } from '../../../api/shadow';
import Good from '../../stuff/Good';
import { makeStuff, makeStuffAtPath, withRootContext } from '../../security/__tests__/test-setup';

class Signpost extends MarkedMixin(Good) {}

const BRAILLE = '/platform/scripts/braille';
const CIPHER = '/platform/scripts/cipher';
const TALLY = '/culture/ninefold-hold/scripts/tally';
const HOLD = '/culture/ninefold-hold/languages/hold-tongue';

/** The script rows (and the language that names tally), as the store would serve them. */
function rememberScripts(): void {
  const scripts = CultureApi.scripts();
  scripts.remember(BRAILLE, scripts.parse({ name: 'braille' }, BRAILLE));
  scripts.remember(CIPHER, scripts.parse({ name: 'cipher' }, CIPHER));
  scripts.remember(
    TALLY,
    scripts.parse({ name: 'tally script', described: 'carved tally script' }, TALLY),
  );
  const languages = CultureApi.languages();
  const shipped = join(
    dirname(fileURLToPath(import.meta.url)),
    '../../../../../../content/cultures/documents/ninefold-hold/languages/hold-tongue.language.yaml',
  );
  languages.remember(HOLD, languages.parse(parseYaml(readFileSync(shipped, 'utf8')) as Record<string, unknown>, HOLD));
}

describe('the two axes are independent', () => {
  beforeEach(() => {
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
  });
  afterEach(() => vi.restoreAllMocks());
  beforeEach(rememberScripts);

  function sign(form?: string, script?: string): Signpost {
    const s = makeStuff(() => new Signpost());
    s.setMarkText('here lies nobody');
    if (form) s.setMarkForm(form);
    if (script) void s.setMarkScript(script);
    return s;
  }

  it('defaults are the ordinary case: inked, the common letters', () => {
    const s = sign();
    expect(s.getMarkForm()).toBe('inked');
    expect(s.getMarkScript()).toBe('');
    expect(s.requiresLightToRead()).toBe(true);
  });

  it('BRAILLE is the proof: same form as raised letters, different system', () => {
    const raised = sign('embossed');
    const braille = sign('embossed', BRAILLE);
    // Identical on the perceive axis…
    expect(raised.getMarkModalities()).toEqual(braille.getMarkModalities());
    expect(raised.requiresLightToRead()).toBe(false);
    expect(braille.requiresLightToRead()).toBe(false);
    // …and different on the decode axis. Under one field these would be
    // indistinguishable, which is the collapse this field undoes.
    expect(raised.getMarkScript()).not.toBe(braille.getMarkScript());
  });

  it('a CIPHER is the mirror image — ordinary ink, unknown system', () => {
    const c = sign('inked', CIPHER);
    expect(c.requiresLightToRead()).toBe(true); // perceive: unremarkable
    expect(c.getMarkScript()).toBe(CIPHER); // decode: the whole point
  });

  it('both axes refuse an unknown value rather than silently defaulting', async () => {
    const s = sign();
    expect(() => s.setMarkForm('carved-in-light')).toThrow(RangeError);
    // A script is a row: a path with no row is an authored citation that fails.
    await expect(s.setMarkScript('/platform/scripts/elvish')).rejects.toThrow();
  });

  it('the form vocabulary stays small and named', () => {
    expect(Object.keys(MARK_FORMS)).toEqual(['inked', 'embossed', 'both']);
  });
});

describe('the perceive gate is an INTERSECTION, both directions', () => {
  beforeEach(() => {
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
  });
  afterEach(() => vi.restoreAllMocks());

  function sign(form: string): Signpost {
    const s = makeStuff(() => new Signpost());
    s.setMarkText('mind the step');
    s.setMarkForm(form);
    return s;
  }

  it('EMBOSSED text is readable with no light at all', () => {
    // The mechanical payoff, and the reason an expedition pays for a
    // tactile book. Nothing about the environment is consulted.
    const reader = makeStuff(() => new Good());
    expect(PerceptionApi.canMakeOutMarks(reader, sign('embossed'))).toBe(true);
  });

  it('⚠ touch is NOT organ-modeled, so its absence must not deny', () => {
    // The regression this nearly shipped as: `sensoryPorts` describes
    // ORGANS (count, position — eyes, ears, a nose), so no shipped body
    // plan declares touch. A gate that required touch in the sensorium
    // made every embossed text unreadable by everyone.
    //
    // Asserted through the real biped seed's shape: vision, hearing,
    // smell — and no touch.
    const reader = makeStuff(() => new Good());
    const senses = PerceptionApi.sensorium(reader);
    expect(senses.some((m) => m.getName() === 'touch')).toBe(false);
    // …and embossed text still reads.
    expect(PerceptionApi.canMakeOutMarks(reader, sign('embossed'))).toBe(true);
  });

  it('marks with NO modality at all are unreadable by construction', () => {
    const s = sign('inked');
    vi.spyOn(s, 'getMarkModalities').mockReturnValue([]);
    const reader = makeStuff(() => new Good());
    expect(PerceptionApi.canMakeOutMarks(reader, s)).toBe(false);
  });

  it('`both` succeeds on either channel — one usable sense is enough', () => {
    const s = sign('both');
    expect(s.getMarkModalities()).toEqual(['vision', 'touch']);
    const reader = makeStuff(() => new Good());
    // Even with vision unusable, touch carries it.
    expect(PerceptionApi.canMakeOutMarks(reader, s)).toBe(true);
  });
});

describe('the read is the thing’s (Readable, controller-liquidity W8)', () => {
  beforeEach(() => {
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
  });
  afterEach(() => vi.restoreAllMocks());

  it('reads its marks to a reader who can make them out', async () => {
    const s = makeStuff(() => new Signpost());
    s.setMarkText('here lies nobody');
    vi.spyOn(PerceptionApi, 'canMakeOutMarks').mockReturnValue(true);
    const reader = makeStuff(() => new Good());
    expect(await s.readFor(reader)).toEqual({
      ok: true,
      facts: { kind: 'marks', text: 'here lies nobody', device: null, taught: null },
    });
  });

  it('refuses in the dark, an unknown script, and a page it does not have', async () => {
    const s = makeStuff(() => new Signpost());
    s.setMarkText('here lies nobody');
    const reader = makeStuff(() => new Good());
    vi.spyOn(PerceptionApi, 'canMakeOutMarks').mockReturnValue(false);
    expect(await s.readFor(reader)).toEqual({ ok: false, reason: 'too-dark-to-read' });
    vi.spyOn(PerceptionApi, 'canMakeOutMarks').mockReturnValue(true);
    rememberScripts();
    await s.setMarkScript(BRAILLE);
    expect(await s.readFor(reader)).toEqual({
      ok: false,
      reason: 'script-unknown',
      facts: { it: s, script: BRAILLE },
    });
    expect(await s.readFor(reader, { place: 'page 3' })).toEqual({ ok: false, reason: 'not-a-book' });
  });

  describe('decode asks the reader (culture-language D5)', () => {
    let seq = 0;
    async function board(): Promise<Signpost> {
      const s = makeStuff(() => new Signpost());
      s.setMarkText('The count is true.');
      s.setMarkForm('embossed');
      rememberScripts();
      await s.setMarkScript(TALLY);
      vi.spyOn(PerceptionApi, 'canMakeOutMarks').mockReturnValue(true);
      return s;
    }
    function person(): Cast {
      const c = makeStuffAtPath(() => new Cast(), `/world/_test/agent/reader-${seq++}`);
      c.setSpecies(makeStuffAtPath(() => new Person(), `/nature/idea/species/_test/people-${seq++}`));
      return c;
    }

    it('a script the reader knows of is NAMED, and its words withheld', async () => {
      const s = await board();
      expect(await s.readFor(person())).toEqual({
        ok: false,
        reason: 'script-named',
        facts: { it: s, described: 'carved tally script' },
      });
      // A non-Linguist (an animal, a thing) reads only the common letters.
      expect((await s.readFor(makeStuff(() => new Good()))).ok).toBe(false);
    });

    it('a reader whose language names the script reads the words', async () => {
      const s = await board();
      const knower = person();
      await withRootContext(knower, 'addLanguage', () => knower.addLanguage(HOLD));
      expect(await s.readFor(knower)).toEqual({
        ok: true,
        facts: { kind: 'marks', text: 'The count is true.', device: null, taught: null },
      });
    });

    it('a knower of the hold tongue still cannot read braille', async () => {
      const s = makeStuff(() => new Signpost());
      s.setMarkText('do not send the cart');
      rememberScripts();
      await s.setMarkScript(BRAILLE);
      vi.spyOn(PerceptionApi, 'canMakeOutMarks').mockReturnValue(true);
      const knower = person();
      await withRootContext(knower, 'addLanguage', () => knower.addLanguage(HOLD));
      expect((await s.readFor(knower)) as { reason?: string }).toMatchObject({ reason: 'script-unknown' });
    });
  });
});
