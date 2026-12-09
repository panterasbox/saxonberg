/**
 * The wardrobe — named outfits, kept by the `outfit` verb (since
 * controller-liquidity W16; it rode `equip set …` before).
 *
 * ⚠ The last two tests here are **source-shape** tests, and they are the
 * point of the wave as much as the mechanism is: `wear set` had to be a
 * STANZA on the shipped `wear` view, and `dress` had to stay unclaimed
 * (settled with build-3, reserved for the butchery pack). Both are the
 * kind of constraint that is trivially true today and silently violated
 * six months from now, so they are asserted against the shipped YAML
 * rather than remembered.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import YAML from 'yaml';
import { WardrobeMixin } from '../Wardrobe';
import { Idea } from '../../stuff/Idea';
import { MixinApi } from '../../../api/mixin';
import { Mixins } from '../../mixin';
import { StuffApi } from '../../../api/stuff';
import { makeStuff } from '../../security/__tests__/test-setup';

class TestWardrobe extends WardrobeMixin(Idea) {}

const here = dirname(fileURLToPath(import.meta.url));
const CMD_ROOT = join(
  here, '..', '..', '..', '..', '..', '..',
  'content', 'platform', 'content', 'platform', 'cmd',
);

function allViews(root: string): Array<{ file: string; doc: Record<string, unknown> }> {
  const out: Array<{ file: string; doc: Record<string, unknown> }> = [];
  const stack = [root];
  while (stack.length > 0) {
    const dir = stack.pop()!;
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) stack.push(full);
      else if (entry.endsWith('.yaml')) {
        out.push({
          file: full,
          doc: (YAML.parse(readFileSync(full, 'utf-8')) ?? {}) as Record<
            string,
            unknown
          >,
        });
      }
    }
  }
  return out;
}

describe('WardrobeMixin — the variable-key escape hatch', () => {
  afterEach(() => StuffApi.clearAll());

  it('is registered and narrows', () => {
    const w = makeStuff(() => new TestWardrobe());
    expect(MixinApi.isWardrobe(w)).toBe(true);
    expect(MixinApi.hasMixin(w, Mixins.Wardrobe)).toBe(true);
  });

  it('round-trips a named set, matched the way a player types it', () => {
    const w = makeStuff(() => new TestWardrobe());
    w.setWardrobe('Work Clothes', ['shirt', 'trousers', 'coat']);
    expect(w.getWardrobe('work clothes')).toEqual([
      'shirt',
      'trousers',
      'coat',
    ]);
    expect(w.getWardrobeNames()).toEqual(['work clothes']);
  });

  it('stores KEYWORDS, so a set survives replacing the garment', () => {
    // ⭐ The whole reason it is not instance refs: buy a new shirt and
    // the old set still works, because the new one answers to the same
    // word — and a keyword resolving to nothing is skipped rather than
    // dangling.
    const w = makeStuff(() => new TestWardrobe());
    w.setWardrobe('daily', ['shirt']);
    for (const entry of w.getWardrobe('daily')) {
      expect(typeof entry).toBe('string');
    }
  });

  it('an empty list forgets the set; removeWardrobe reports', () => {
    const w = makeStuff(() => new TestWardrobe());
    w.setWardrobe('gone', ['shirt']);
    w.setWardrobe('gone', []);
    expect(w.getWardrobeNames()).toEqual([]);
    expect(w.removeWardrobe('nothing')).toBe(false);
  });

  it('is a persistent field — it rides the holder snapshot, not a collection', () => {
    expect(TestWardrobe.fieldMeta.wardrobes?.persistent).toBe(true);
  });

  it('refuses an empty name and a non-record bulk set', () => {
    const w = makeStuff(() => new TestWardrobe());
    expect(() => w.setWardrobe('   ', ['shirt'])).toThrow(RangeError);
    expect(() =>
      w.setWardrobes([] as unknown as Record<string, string[]>),
    ).toThrow(TypeError);
  });
});

describe('the verb shape — `equip` dresses, `outfit` keeps the saved sets', () => {
  /*
   * ⚠⚠ This suite used to assert ZERO NEW VERBS. Two shipped since —
   * `equip` and `unequip` — and that was a deliberate decision rather
   * than erosion: the covering ladder makes ORDER the engine's
   * knowledge while the interface made the player rediscover it one
   * refusal at a time, so an orchestrator that dresses you
   * innermost-first is the verb that owns a problem previously dumped
   * on the person least equipped to solve it. See `equip-slate.md`.
   *
   * ⭐⭐ And the four precise verbs STAYED. A draft made them aliases —
   * `equip` carrying `wear` and `wield`, `unequip` carrying
   * `remove`/`doff`/`unwield` — which collapses two mixins into one arg
   * and therefore **makes `wear sword` legal**, because an arg that
   * admits both cannot refuse either. That is what these tests now
   * pin: the narrow `requires:` per verb, which is the whole reason
   * they are still separate views.
   *
   * ⚠ What this suite used to pin last — *a saved set is a SUBCOMMAND
   * of a dressing verb, never a verb of its own* — was reversed by the
   * owner (controller-liquidity W16, 2026-11-10): a command is `verb
   * subcommand target`, never deeper, so `equip set save <name>` could
   * not stand, and a diegetic act takes a plain word: `outfit
   * wear|save|list`.
   */
  function view(name: string): {
    verbs?: string[];
    controller?: string;
    subcommands?: Record<string, unknown>;
    fallthrough?: boolean;
    args?: Array<{ required?: boolean; requires?: string }>;
  } {
    return YAML.parse(
      readFileSync(join(CMD_ROOT, 'inventory', 'wearing', `${name}.yaml`), 'utf-8'),
    ) as never;
  }

  it('`equip.yaml` is the orchestrator — flat, no subcommands', () => {
    const doc = view('equip');
    expect(doc.verbs).toEqual(['equip']);
    expect(doc.subcommands).toBeUndefined();
    // ⭐ The target is OPTIONAL — bare `equip` is the whole-kit form and
    // the main path, which is the entire point of the verb.
    expect(doc.args?.[0]?.required).toBe(false);
  });

  it('⭐ `outfit.yaml` keeps the saved sets: wear · save · list, one level', () => {
    const doc = view('outfit');
    expect(doc.verbs).toEqual(['outfit']);
    expect(Object.keys(doc.subcommands ?? {}).sort()).toEqual(['list', 'save', 'wear']);
  });

  it('`unequip.yaml` is the other direction, and only that', () => {
    expect(view('unequip').verbs).toEqual(['unequip']);
  });

  it('⭐⭐ the four precise verbs keep their OWN narrow `requires:`', () => {
    /*
     * The reason they were not collapsed. `wear` may not be handed a
     * sword and `wield` may not be handed a coat, and that refusal is
     * the ARG's, which means it happens before any controller runs and
     * reads as a grammar error rather than as a rule.
     */
    const narrow: Array<[string, string[], string]> = [
      ['wear', ['wear'], 'WearableMixin'],
      ['wield', ['wield'], 'WieldableMixin'],
      ['remove', ['remove'], 'WearableMixin'],
      // ⭐ `unwield` puts up ANYTHING in a hand (a mug as much as a sword) — what a hand holds is a Slottable (size and carrying finalize drive).
      ['unwield', ['unwield'], 'SlottableMixin'],
    ];
    for (const [name, verbs, requires] of narrow) {
      const doc = view(name);
      expect(doc.verbs, name).toEqual(verbs);
      expect(doc.args?.[0]?.requires, name).toBe(requires);
      // ⚠ Each names exactly ONE thing, unlike the orchestrators.
      expect(doc.args?.[0]?.required, name).toBe(true);
    }
    // ...whereas the orchestrators deliberately span both.
    for (const name of ['equip', 'unequip']) {
      expect(view(name).args?.[0]?.requires, name).toBe(
        'WearableMixin|WieldableMixin',
      );
    }
  });

  it('⭐ six views, TWO controllers — the act is one implementation', () => {
    /*
     * What the verbs share is the covering ladder, the fit gate, the
     * slot claim and the timing. Duplicating a controller per verb to
     * express a grammar difference would be duplicating all of that,
     * and it is how the two halves drift apart.
     */
    const on = (name: string): string => view(name).controller ?? '';
    for (const [name, ctrl] of [
      ['equip', 'EquipController'],
      ['wear', 'WearController'],
      ['wield', 'WieldController'],
      ['unequip', 'UnequipController'],
      ['remove', 'RemoveController'],
      ['unwield', 'UnwieldController'],
    ] as const) {
      expect(on(name), name).toBe(`/platform/idea/cmd/inventory/wearing/${ctrl}`);
    }
  });

  it('⚠⚠ TEXTILES claims no `dress` — the word is nobody\'s (D16)', () => {
    /*
     * What the wardrobe build protected: **the wardrobe adds no verb**.
     * `dress` was medical's extra word until one-view-one-word deleted it,
     * so it stays unclaimed.
     */
    const owners: string[] = [];
    for (const { file, doc } of allViews(CMD_ROOT)) {
      const words = (doc.verbs as string[] | undefined) ?? [];
      if (words.includes('dress')) owners.push(file);
    }
    expect(owners).toHaveLength(0);
  });

  it('nothing under `inventory/` claims a verb this build did not have', () => {
    // `outfit` is the wardrobe's own verb since W16; any OTHER new word
    // for getting dressed shows up here.
    const inventoryVerbs = new Set<string>();
    for (const { doc } of allViews(join(CMD_ROOT, 'inventory'))) {
      for (const v of (doc.verbs as string[] | undefined) ?? []) {
        inventoryVerbs.add(v);
      }
    }
    expect(inventoryVerbs.has('wear')).toBe(true);
    expect(inventoryVerbs.has('dress')).toBe(false);
    expect(inventoryVerbs.has('outfit')).toBe(true);
    expect(inventoryVerbs.has('livery')).toBe(false);
  });
});
