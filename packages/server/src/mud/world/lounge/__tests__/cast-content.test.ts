/**
 * Content-integrity tests for Dave's Bar cast seeds. Validates that the
 * authored NPC templates reference a shared archetype class (the thin
 * `NPC` — the
 * crafting lane made the bartenders order-fulfillers) and that every
 * `behaviors[].brain` path resolves to a real brain module — the same
 * `StuffApi.resolveExport` check the CMS save-gate runs, so a typo'd
 * brain path in content is caught here rather than silently at spawn.
 *
 * ⭐ **The cast is who the lounge's rooms place** — the files named by a
 * place's `cast:` list — not every row in the agent folder. Pilot (Dave's
 * lambret, species W5) sits beside the cast but no room casts him until
 * go-live #4; he is an animal, so the archetype rule (which is about
 * PEOPLE) does not apply to him — the last test covers him on his own
 * terms.
 */

import "../../../../test-bootstrap";
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import YAML from 'yaml';
import { StuffApi } from '../../../api/stuff';
import { DialogueEffectRegistry } from '../../../lib/npc/DialogueEffects';
import { VENUE_LIST_EFFECT, CALL_OUT_EFFECT } from '../../../lib/employment/VenueEffects';
import { DialogueTreeSchema } from '../../../lib/npc/tree';
import { rowFile, packFiles } from '../../../../../scripts/pack-roots';

/** The rows of one of the lounge's folders, by their name there. */
const rowsIn = (prefix: string): Map<string, string> =>
  new Map(
    packFiles()
      .filter((f) => f.tree === 'content' && f.address.startsWith(prefix) && !f.address.slice(prefix.length).includes('/'))
      .map((f) => [f.address.slice(prefix.length), f.file]),
  );
const PLACES = rowsIn('/world/lounge/place/');
const BAR_YAML = rowFile('/world/lounge/place/bar');
const AGENT_PREFIX = '/world/lounge/agent/';
const AGENTS = rowsIn(AGENT_PREFIX);

interface Spec {
  brain: string;
  trigger: string;
  config?: Record<string, unknown>;
}
interface CastDoc {
  class: string;
  data: { name?: string; _speciesPath?: string; behaviors?: Spec[] };
}

/** Every row path a lounge place names under `cast:`. */
function castPaths(): string[] {
  const paths = new Set<string>();
  for (const file of PLACES.values()) {
    const doc = YAML.parse(readFileSync(file, 'utf8')) as {
      data?: { cast?: string[] };
    };
    for (const p of doc.data?.cast ?? []) paths.add(p);
  }
  return [...paths];
}
/** The cast's rows — who the rooms place, not the whole folder. */
function castFiles(): string[] {
  return castPaths()
    .filter((p) => p.startsWith(AGENT_PREFIX))
    .map((p) => p.slice(AGENT_PREFIX.length));
}
/** Rows in the agent folder that no room casts. */
function uncastFiles(): string[] {
  const cast = new Set(castFiles());
  return [...AGENTS.keys()].filter((f) => !cast.has(f));
}
function load(name: string): CastDoc {
  return YAML.parse(readFileSync(rowFile(`${AGENT_PREFIX}${name}`), 'utf8')) as CastDoc;
}

describe("Dave's Bar cast seeds", () => {
  it('authors the full cast', () => {
    const names = castFiles()
      .map((f) => load(f).data.name)
      .sort();
    expect(names).toEqual(['Ambrose Ennick', 'Bev Castellane', 'Dave', 'Jory Merrow', 'Stew', 'Tolla Ninthall', 'Wren Harrowtide']);
  });

  it('every place-cast row exists in the agent folder', () => {
    for (const f of castFiles()) expect(AGENTS.has(f), f).toBe(true);
  });

  it('every cast member uses a shared archetype class (no bespoke per-NPC subclass)', () => {
    // The cast composes behavior as data over a shared class — one of the
    // two identity rungs (`Cast` / `Extra`). ⭐ The bar staff are plain
    // `Cast` since the trades-and-labor build: what lets the one on shift
    // serve an `order` is the house's `fulfills` SEAT, whom the crafting
    // lane made order-fulfillers. Never a per-NPC subclass.
    const allowed = [
      '/platform/agent/Cast',
      '/platform/agent/Extra',
    ];
    for (const f of castFiles()) {
      expect(allowed, f).toContain(load(f).class);
    }
  });

  it('the cast spans multiple species (not all human)', () => {
    const species = new Set(
      castFiles().map((f) => load(f).data._speciesPath)
    );
    expect(species.size).toBeGreaterThanOrEqual(3);
  });

  it('every behavior brain path resolves to a real brain', async () => {
    for (const f of castFiles()) {
      const specs = load(f).data.behaviors ?? [];
      // ⭐ Stew has none of his own: his round is the cleaner seat's duty (sanitation W9).
      if (f !== 'stew') expect(specs.length).toBeGreaterThan(0);
      for (const spec of specs) {
        const resolved = await StuffApi.resolveExport(spec.brain, 'brain');
        expect(resolved, `${f}: ${spec.brain}`).not.toBeNull();
      }
    }
  });

  it('every authored dialogue tree is structurally valid (save-gate parity)', () => {
    // The domain effects the trees name, registered as their live owners do
    // (`NPC.onCreate`; the TPA terminal's `onCreate` for `tpa-ticket`, whose
    // own shape the tpa pack tests — a stand-in here).
    DialogueEffectRegistry.register('venue-list', VENUE_LIST_EFFECT);
    DialogueEffectRegistry.register('call-out', CALL_OUT_EFFECT);
    DialogueEffectRegistry.register('tpa-ticket', { apply: () => undefined });
    let trees = 0;
    for (const f of castFiles()) {
      for (const spec of load(f).data.behaviors ?? []) {
        if (spec.trigger !== 'engage') continue;
        trees++;
        expect(DialogueTreeSchema.validate(spec.config), f).toEqual([]);
      }
    }
    // Every bartender is conversational (Tolla's tree and four short ones).
    expect(trees).toBeGreaterThan(0);
  });

  // ⭐ All-or-nothing: a refused ticket THROWS (the tpa pack's test), so the
  // ticket must come before the list — a newcomer is never listed without
  // one, and can ask again (the /finalize audit of eternal-city).
  it("Dave hands the ticket BEFORE he lists a runner, joining that same list", () => {
    const text = readFileSync(rowFile(`${AGENT_PREFIX}dave`), 'utf8');
    const doc = YAML.parse(text) as { data: { behaviors?: Spec[] } };
    let hires = 0;
    const walk = (x: unknown): void => {
      if (Array.isArray(x)) {
        const verbs = x.map((e) => (e as { verb?: string })?.verb);
        const list = verbs.indexOf('venue-list');
        if (list >= 0) {
          hires++;
          const ticket = verbs.indexOf('tpa-ticket');
          expect(ticket).toBeGreaterThanOrEqual(0);
          expect(ticket).toBeLessThan(list);
          const t = x[ticket] as { joins?: string };
          expect(t.joins).toBe((x[list] as { path?: string }).path);
        }
        x.forEach(walk);
      } else if (x && typeof x === 'object') {
        Object.values(x).forEach(walk);
      }
    };
    walk(doc.data.behaviors);
    expect(hires).toBe(2);
  });

  it("⭐ a row beside the cast that no room casts is an animal, not an uncast person — Pilot", async () => {
    // The archetype rule above is for PEOPLE (`Cast` / `Extra`). A kept
    // animal is neither rung — it is the `KeptAnimal` body, and it is
    // placed later (go-live #4) rather than cast now. A PERSON row left
    // out of every `cast:` list would be a lost cast member; this catches it.
    const uncast = uncastFiles();
    expect(uncast).toEqual(['pilot']);
    for (const f of uncast) {
      const doc = load(f);
      expect(doc.class, f).toBe('/platform/agent/KeptAnimal');
      // Any brain it names still resolves (it names none of its own today).
      for (const spec of doc.data.behaviors ?? []) {
        expect(await StuffApi.resolveExport(spec.brain, 'brain'), `${f}: ${spec.brain}`).not.toBeNull();
      }
    }
  });

  it('the bar casts the six cast templates (its `cast:` list)', () => {
    const bar = YAML.parse(readFileSync(BAR_YAML, 'utf8')) as {
      data: { cast?: string[] };
    };
    // The crafting fixtures (back-bar + bottles/tools `onto` it + the
    // menu) ride `props:`; the troupe is declared under `cast:`.
    const paths = bar.data.cast ?? [];
    for (const npc of [
      '/world/lounge/agent/ambrose',
      '/world/lounge/agent/bev',
      '/world/lounge/agent/dave',
      '/world/lounge/agent/jory',
      '/world/lounge/agent/stew',
      '/world/lounge/agent/tolla',
      '/world/lounge/agent/wren',
    ]) {
      expect(paths, npc).toContain(npc);
    }
  });
});
