/**
 * Content-integrity tests for Dave's Bar cast seeds. Validates that the
 * authored NPC templates reference a shared archetype class (the thin
 * `NPC` — the
 * crafting lane made the bartenders order-fulfillers) and that every
 * `behaviors[].brain` path resolves to a real brain module — the same
 * `StuffApi.resolveExport` check the CMS save-gate runs, so a typo'd
 * brain path in content is caught here rather than silently at spawn.
 */

import "../../../../test-bootstrap";
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { StuffApi } from '../../../api/stuff';
import { DialogueEffectRegistry } from '../../../lib/npc/DialogueEffects';
import { VENUE_LIST_EFFECT, CALL_OUT_EFFECT } from '../../../lib/employment/VenueEffects';
import { DialogueTreeSchema } from '../../../lib/npc/tree';

const NPC_DIR = fileURLToPath(
  new URL('../../../../../../content/panterasbox-lounge/content/world/lounge/agent/', import.meta.url)
);
const BAR_YAML = fileURLToPath(
  new URL('../../../../../../content/panterasbox-lounge/content/world/lounge/place/bar.yaml', import.meta.url)
);

interface Spec {
  brain: string;
  trigger: string;
  config?: Record<string, unknown>;
}
interface CastDoc {
  class: string;
  data: { name?: string; _speciesPath?: string; behaviors?: Spec[] };
}

function castFiles(): string[] {
  return readdirSync(NPC_DIR).filter((f) => f.endsWith('.yaml'));
}
function load(file: string): CastDoc {
  return YAML.parse(readFileSync(`${NPC_DIR}${file}`, 'utf8')) as CastDoc;
}

describe("Dave's Bar cast seeds", () => {
  it('authors the full cast', () => {
    const names = castFiles()
      .map((f) => load(f).data.name)
      .sort();
    expect(names).toEqual(['Augie', 'Dave', 'Mara', 'Remy', 'Sloane']);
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
      expect(specs.length).toBeGreaterThan(0);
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
    // At least one cast member is conversational (Mara).
    expect(trees).toBeGreaterThan(0);
  });

  // ⭐ All-or-nothing: a refused ticket THROWS (the tpa pack's test), so the
  // ticket must come before the list — a newcomer is never listed without
  // one, and can ask again (the /finalize audit of eternal-city).
  it("Dave hands the ticket BEFORE he lists a runner, joining that same list", () => {
    const text = readFileSync(`${NPC_DIR}dave.yaml`, 'utf8');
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

  it('the bar casts the five cast templates (its `cast:` list)', () => {
    const bar = YAML.parse(readFileSync(BAR_YAML, 'utf8')) as {
      data: { cast?: string[] };
    };
    // The crafting fixtures (back-bar + bottles/tools `onto` it + the
    // menu) ride `props:`; the troupe is declared under `cast:`.
    const paths = bar.data.cast ?? [];
    for (const npc of [
      '/world/lounge/agent/augie',
      '/world/lounge/agent/dave',
      '/world/lounge/agent/mara',
      '/world/lounge/agent/remy',
      '/world/lounge/agent/sloane',
    ]) {
      expect(paths, npc).toContain(npc);
    }
  });
});
