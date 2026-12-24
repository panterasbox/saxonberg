/**
 * Archetype — the authored residue of a venue archetype (content-packs
 * A13/A14; libations D11): what a venue of an industry needs, stated in
 * **capabilities the kernel already checks**, never furniture. Each
 * capability slot carries a **default binding** (a template path) so the
 * scaffold and the derived test venue can materialize it, while the
 * checker checks only the capability — the volcano-vent smithy satisfies
 * the contract without an exemption.
 *
 * Most of the floor is DERIVED on read from the industry's recipes
 * ({@link Archetype.describe}); this document is only what mechanics
 * cannot express. **Nothing at runtime gates on it**: a bar with no ice
 * bin is a legal, visible state (D11 — "no runtime enforcement").
 *
 * ⭐ **There is no `ArchetypeApi`.** An archetype describes and
 * materializes itself. The first cut shipped a four-method
 * `ArchetypeApi` + `ArchetypeLogic` pair whose every caller was a test —
 * the two production paths that touch archetypes (the pack installer's
 * validator, and the go-live re-warm) reach {@link Archetype.fromData}
 * and the catalogue directly, and always did. An Api exists to
 * ORCHESTRATE; this was a façade over a value-object and a catalogue
 * that were already the natural homes.
 *
 * The one concept this module defines — the value-object, its validation
 * and its two derived reads. Installed as the `archetype` document kind
 * (`content/archetypes/<id>.yaml`, natural key `archetypeId`); the
 * runtime index is `ArchetypeCatalogue`.
 */

import type { StoredDocument } from '../document/StoredDocument';
import type { Stuff } from '../stuff/Stuff';
import type { Container } from '../spatial/Container';
import type RecipeCatalogue from '../../platform/idea/catalogue/RecipeCatalogue';
import type { Postured } from '../slot/Postured';
import type { BulkAffordance } from '../bulk/Bulkable';
import type { Quantity } from '../quantity';
import { StuffApi } from '../../api/stuff';
import { MixinApi } from '../../api/mixin';
import { DocumentNotResidentError } from '../errors';
import { ContainmentApi } from '../../api/containment';
import { PerceptionApi } from '../../api/perception';
import { ParcelApi } from '../../api/parcel';
import { GrammarApi } from '../../api/grammar';
import { Placements } from '../spatial/Placement';

const RECIPES_PATH = '/platform/idea/catalogue/RecipeCatalogue';
/**
 * The platform's bare venue row — the DEFAULT
 * {@link ArchetypeData.materializesOnto}, no longer the only thing
 * {@link Archetype.materialize} can clone.
 */
const VENUE_PATH = '/platform/place/venue';

/**
 * One row of the EFFECTIVE floor: an authored slot, a derived one, or an
 * authored slot that a recipe also derives (then `derivedFrom` names the
 * recipes and `default` is the authored binding).
 */
export interface EffectiveRow {
  key: string;
  needs: CapabilityNeed;
  default: string | null;
  /** Recipe ids that derive this need; empty for pure residue. */
  derivedFrom: string[];
}

export interface ArchetypeDescription {
  archetypeId: string;
  label: string;
  industry: string | null;
  rows: EffectiveRow[];
}

/** One row of {@link Archetype.satisfies}: the need, and what met it. */
export interface SatisfactionRow {
  key: string;
  needs: CapabilityNeed;
  satisfied: boolean;
  /**
   * What satisfied the need, as a presentation phrase — *whatever
   * object* did it. The read is the capability, never the furniture:
   * a hearth and a range both answer `heatK`, and the report names the
   * one that actually did.
   */
  by: string | null;
}

/** {@link Archetype.satisfies}'s answer over one space or one holding. */
export interface Satisfaction {
  archetypeId: string;
  label: string;
  /** Every row satisfied. */
  satisfied: boolean;
  rows: SatisfactionRow[];
}

/**
 * What a capability slot needs — one predicate the kernel can evaluate
 * over a venue's contents:
 *
 * - `tool` — a `Tooled` fixture affording the capability (`tap`, `still`).
 * - `heatK` — a furnace whose held temperature reaches `n` K.
 * - `bulkSource` — a bulk holder of the material (a tag, keyword or
 *   path): an unbounded source (a tap) or a stocked holder.
 * - `surface` — a `Placing` host that offers `on`: a work surface. ⚠ The
 *   `on` is load-bearing — a compartment is a `Placing` host too, and
 *   it is not something you can work on.
 * - `seating` — at least `n` posture-bearing fixtures.
 * - `coldStorage` — somewhere cold, and ⭐ **cold is the word that
 *   matters on both rungs**: the VENUE itself when its own air is at or
 *   below `COLD_K` (a cellar, a walk-in — cold storage is a property of
 *   a SPACE), or an insulated, sealable HOLDER OF THINGS in it
 *   (`Thermal` + `Sealable` + `Container`) whose interior is that cold.
 *
 *   ⚠⚠ Both rungs were wrong until 2026-09-28, in opposite directions,
 *   and both silently. The space rung asked whether the room was
 *   `Thermal` and **no Location is** — a room carries an `Atmospheric`
 *   air, not a thermal body — so a 279 K brewing cold store authored
 *   for exactly this satisfied nothing, forever. The holder rung asked
 *   only *insulated and closable*, with **no temperature test at all**,
 *   so every bottle, flask and thermos in the game was "cold
 *   storage" and Dave's Bar reported its cold capability MET on the
 *   strength of an EMPTY ice bin at room temperature. A capability that
 *   answers wrongly is worse than one that is missing: a missing check
 *   is silent, a wrong one is confidently misleading.
 * - `rest` — a posture-bearing `lie` slot whose `restQuality` reaches
 *   `n`. What makes a bedroom a bedroom, and it is a real read: a body
 *   that sleeps on it recovers by `posture × restQuality`.
 * - `presence` — a thing answering to `<keyword>` is here. Deliberately
 *   the WEAKEST need in the vocabulary, and still the honest one for a
 *   bathroom: a toilet works (sanitation), but whether it flushes is its
 *   premises' water and drain, not anything in the room the checklist
 *   could read.
 * - `lightLux` — the space is illuminated to at least `n` lux. The
 *   `coldStorage` shape: a property of the SPACE, satisfied by whatever
 *   lights it. ⭐ The divergence slot — an archetype says *you need
 *   light underground*; one venue answers with cultivated glowcap and
 *   another with oil lamps, and neither is named here. The read is
 *   `vision.signalAt(space).intensity`, which is what `measure light`
 *   reads, so the archetype and the instrument agree by construction.
 * - `cultivation` — ⭐ **the ground itself admits cultivation at this
 *   scale** (`bed` | `field`), read through `ParcelApi.cultivationScaleAt`
 *   off the covering parcel's land use. The `lightLux` / `coldStorage`
 *   shape: a property of the SPACE rather than of anything standing in
 *   it, and the kernel already checks it — the smallholding build shipped
 *   the ceiling and nothing read it until the farmstead one did.
 *
 *   ⚠ It is deliberately not `presence: field`. A field object standing
 *   somewhere is a much weaker claim than *this ground is zoned for
 *   farming at scale*, and the archetype's whole job is to state the
 *   strongest thing the kernel can actually check.
 * - `vesselKind` — a bulk holder of the named vessel kind (`category`
 *   on `BulkableMixin` — the term bulk.md, `outputVesselKind` and the
 *   `vessel:` census prefix already use): the vat a ferment needs, a
 *   cooper's cask. An EMPTY one counts — the capability is the vessel,
 *   never its contents (fermentation W8: the defining capital of a
 *   winery is not a tool and not a bulk source). Named `vesselKind`,
 *   not `vessel`, because bare `Vessel` is the enterable-container
 *   CLASS (a boat) — a different thing entirely.
 */
export type CapabilityNeed =
  | { tool: string }
  | { heatK: number }
  | { bulkSource: string }
  | { surface: true }
  | { seating: number }
  | { coldStorage: true }
  | { rest: number }
  | { presence: string }
  | { lightLux: number }
  | { cultivation: string }
  | { vesselKind: string };

export interface CapabilitySlot {
  /** The slot's name in the archetype (`water`, `dispensing`, `cold`). */
  key: string;
  needs: CapabilityNeed;
  /** The template path the scaffold materializes for this slot. */
  default: string | null;
}

export interface ArchetypeData {
  archetypeId: string;
  label: string;
  /**
   * The `Recipe.discipline` whose recipes derive the rest of the floor.
   *
   * **Optional.** A venue archetype is mostly derived from an industry's
   * recipes and states only the residue; a ROOM archetype (a bedroom, a
   * bathroom) has no industry at all — it is residue the whole way down,
   * and there is nothing to derive. Absent means "derive nothing", not
   * "derive from everything".
   */
  industry: string | null;
  /**
   * ⭐ **What a scaffold of this archetype BUILDS.** A template path,
   * defaulting to the platform's bare venue row.
   *
   * `materialize()` has always returned `Stuff & Container` rather than a
   * room; the only thing that bound archetypes to locations was one
   * constant. Making it an authored field is what lets a **`haulage-rig`
   * archetype build a wagon** — the needs vocabulary already reaches
   * conveyances (the mining archetype's `haulage: { presence: pony }`),
   * and nothing in the checker ever cared whether the space was a room.
   */
  materializesOnto: string;
  /**
   * ⚠ **Where this archetype is REPORTED, which is not the same question
   * as where it is checked.**
   *
   * `analyze rooms` reports every industry-less archetype in the room you
   * stand in (the retired `survey`, controller-liquidity W17). That was
   * right while the industry-less archetypes were the four furnishing
   * ones; the moment a corridor, a depot, a rig, a coach and a livery join
   * them, five extra lines land on every reading in the game — in every
   * bedroom, for every player.
   *
   * | value | reported |
   * |---|---|
   * | `space` | the room you stand in (today's behaviour, the default) |
   * | `corridor` | the rooms of the corridor zone you stand in, at once — and never from a room that is not in one |
   * | `off-room` | never from a room. A rig and a coach are read by naming them |
   *
   * ⭐ The corridor space set is resolved **by zone**, not by lane, so the
   * kernel controller stays free of any pack import and the shipped
   * `valley-road` zone is READ rather than extended.
   */
  roomsScope: RoomsScope;
  capabilities: CapabilitySlot[];
}

/** See {@link ArchetypeData.roomsScope}. */
export const ROOMS_SCOPES = ['space', 'corridor', 'off-room'] as const;

export type RoomsScope = (typeof ROOMS_SCOPES)[number];

const NEED_KEYS = [
  'tool',
  'heatK',
  'bulkSource',
  'surface',
  'seating',
  'coldStorage',
  'rest',
  'presence',
  'lightLux',
  'cultivation',
  'vesselKind',
] as const;

function fail(archetypeId: string, msg: string): never {
  throw new Error(`archetype '${archetypeId}': ${msg}`);
}

function needOf(archetypeId: string, key: string, raw: unknown): CapabilityNeed {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    fail(archetypeId, `capability '${key}' needs an object under \`needs\``);
  }
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length !== 1) {
    fail(archetypeId, `capability '${key}' must state exactly ONE need (${NEED_KEYS.join(' | ')})`);
  }
  const [k, v] = entries[0]!;
  switch (k) {
    case 'cultivation':
      // ⚠ Validated against the shipped vocabulary rather than accepting
      // any string: `cultivation: fields` would otherwise be a slot that
      // could never be satisfied and would never say why.
      if (v !== 'bed' && v !== 'field') {
        fail(archetypeId, `capability '${key}': \`cultivation\` must be 'bed' or 'field'`);
      }
      return { cultivation: v } as CapabilityNeed;
    case 'tool':
    case 'bulkSource':
    case 'presence':
    case 'vesselKind':
      if (typeof v !== 'string' || v.length === 0) fail(archetypeId, `capability '${key}': \`${k}\` must be a non-empty string`);
      return { [k]: v } as CapabilityNeed;
    case 'heatK':
    case 'seating':
    case 'rest':
    case 'lightLux':
      if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) fail(archetypeId, `capability '${key}': \`${k}\` must be a positive number`);
      return { [k]: v } as CapabilityNeed;
    case 'surface':
    case 'coldStorage':
      if (v !== true) fail(archetypeId, `capability '${key}': \`${k}\` must be \`true\``);
      return { [k]: true } as CapabilityNeed;
    default:
      return fail(archetypeId, `capability '${key}': unknown need '${k}' (${NEED_KEYS.join(' | ')})`);
  }
}

export class Archetype {
  private constructor(private readonly data: ArchetypeData) {}

  static fromDocument(doc: StoredDocument): Archetype {
    return Archetype.fromData(doc.getData(), doc.getPath());
  }

  /**
   * The same validation over a bare `data` object at `path` (the pack
   * reader's use). ⭐ The archetype's id is its path's LEAF — the path is its
   * only name.
   */
  static fromData(data: Record<string, unknown>, path: string): Archetype {
    const id = path.slice(path.lastIndexOf('/') + 1);
    if (id.length === 0) {
      throw new Error(`archetype: document at '${path}' has no leaf to be its id`);
    }
    const label = typeof data.label === 'string' && data.label.length > 0 ? data.label : id;
    // Optional: a room archetype derives nothing (no recipes make a
    // bedroom). Present-but-empty is an authoring mistake, not a room.
    const rawIndustry = data.industry;
    if (rawIndustry !== undefined && rawIndustry !== null && (typeof rawIndustry !== 'string' || rawIndustry.length === 0)) {
      fail(id, "'industry', when present, must name the discipline whose recipes derive the floor");
    }
    const industry = typeof rawIndustry === 'string' ? rawIndustry : null;

    // What a scaffold builds. Absent ⇒ the bare venue row, so every
    // shipped archetype is byte-identical with the field unauthored.
    const rawOnto = data.materializesOnto;
    if (
      rawOnto !== undefined &&
      (typeof rawOnto !== 'string' || !rawOnto.startsWith('/'))
    ) {
      fail(id, "'materializesOnto', when present, must be a template path");
    }
    const materializesOnto =
      typeof rawOnto === 'string' ? rawOnto : VENUE_PATH;

    // Where it is REPORTED. Absent ⇒ today's behaviour.
    const rawScope = data.roomsScope;
    if (
      rawScope !== undefined &&
      !ROOMS_SCOPES.includes(rawScope as RoomsScope)
    ) {
      fail(
        id,
        `'roomsScope', when present, must be one of ${ROOMS_SCOPES.join(' | ')}`,
      );
    }
    const roomsScope =
      typeof rawScope === 'string' ? (rawScope as RoomsScope) : 'space';

    const rawCaps = data.capabilities ?? [];
    if (!Array.isArray(rawCaps)) fail(id, "'capabilities' must be a list");
    const seen = new Set<string>();
    const capabilities: CapabilitySlot[] = rawCaps.map((raw, i) => {
      if (!raw || typeof raw !== 'object') fail(id, `capabilities[${i}] must be an object`);
      const c = raw as Record<string, unknown>;
      const key = c.key;
      if (typeof key !== 'string' || key.length === 0) fail(id, `capabilities[${i}] needs a 'key'`);
      if (seen.has(key)) fail(id, `capability '${key}' is declared twice`);
      seen.add(key);
      const dflt = c.default;
      if (dflt !== undefined && dflt !== null && (typeof dflt !== 'string' || !dflt.startsWith('/'))) {
        fail(id, `capability '${key}': 'default' must be a template path`);
      }
      return { key, needs: needOf(id, key, c.needs), default: typeof dflt === 'string' ? dflt : null };
    });
    return new Archetype({
      archetypeId: id,
      label,
      industry,
      materializesOnto,
      roomsScope,
      capabilities,
    });
  }

  getArchetypeId(): string { return this.data.archetypeId; }
  getLabel(): string { return this.data.label; }
  getIndustry(): string | null { return this.data.industry; }
  /** See {@link ArchetypeData.materializesOnto}. */
  getMaterializesOnto(): string { return this.data.materializesOnto; }
  /** See {@link ArchetypeData.roomsScope}. */
  getRoomsScope(): RoomsScope { return this.data.roomsScope; }
  getCapabilities(): readonly CapabilitySlot[] { return this.data.capabilities; }

  /** A stable identity for a need, so a derived row merges with an authored one. */
  static needKey(need: CapabilityNeed): string {
    if ('tool' in need) return `tool:${need.tool}`;
    if ('heatK' in need) return 'heatK';
    if ('bulkSource' in need) return `bulkSource:${need.bulkSource}`;
    if ('surface' in need) return 'surface';
    if ('seating' in need) return 'seating';
    if ('rest' in need) return 'rest';
    if ('presence' in need) return `presence:${need.presence}`;
    if ('lightLux' in need) return 'lightLux';
    if ('vesselKind' in need) return `vesselKind:${need.vesselKind}`;
    return 'coldStorage';
  }

  toData(): ArchetypeData {
    return {
      ...this.data,
      capabilities: this.data.capabilities.map((c) => ({ ...c, needs: { ...c.needs } })),
    };
  }

  // ---- the two derived reads ------------------------------------------

  /**
   * The EFFECTIVE floor: this archetype's authored residue plus every
   * tool capability and heat requirement across its industry's recipes.
   *
   * A derived need that an authored slot already states merges into that
   * slot (keeping its key and default); a need no slot states becomes a
   * row of its own with no default — the archetype's completeness check
   * is exactly the list of those rows.
   */
  describe(): ArchetypeDescription {
    return {
      archetypeId: this.getArchetypeId(),
      label: this.getLabel(),
      industry: this.getIndustry(),
      rows: this.effectiveRows(),
    };
  }

  private effectiveRows(): EffectiveRow[] {
    const rows = new Map<string, EffectiveRow>();
    const order: string[] = [];
    for (const slot of this.getCapabilities()) {
      const k = Archetype.needKey(slot.needs);
      rows.set(k, { key: slot.key, needs: slot.needs, default: slot.default, derivedFrom: [] });
      order.push(k);
    }
    const add = (need: CapabilityNeed, recipeId: string): void => {
      const k = Archetype.needKey(need);
      const existing = rows.get(k);
      if (existing) {
        if ('heatK' in need && 'heatK' in existing.needs && need.heatK > existing.needs.heatK) {
          existing.needs = { heatK: need.heatK };
        }
        if (!existing.derivedFrom.includes(recipeId)) existing.derivedFrom.push(recipeId);
        return;
      }
      rows.set(k, { key: k, needs: need, default: null, derivedFrom: [recipeId] });
      order.push(k);
    };
    // No industry ⇒ nothing to derive. A bedroom is residue all the way
    // down; skipping the walk is the whole of "industry is optional".
    const industry = this.getIndustry();
    if (industry === null) return order.map((k) => rows.get(k)!);
    // ⭐ The industry's recipes come from the recipe dictionary, which
    // whatever asks (`analyze rooms`, the scaffold) loaded before asking — a miss
    // throws rather than deriving an empty floor.
    const recipes = StuffApi.findByTemplatePath<RecipeCatalogue>(RECIPES_PATH);
    if (!recipes) throw new DocumentNotResidentError('recipe', RECIPES_PATH);
    for (const r of recipes.allRecipes()) {
      if (r.getDiscipline() !== industry) continue;
      for (const cap of r.getToolCapabilities()) add({ tool: cap }, r.getRecipeId());
      const heat = r.getRequiresHeatK();
      if (heat > 0) add({ heatK: heat }, r.getRecipeId());
    }
    return order.map((k) => rows.get(k)!);
  }

  /**
   * **Does this space answer the archetype?** — the third derived read,
   * and the one a person asks (`analyze rooms`).
   *
   * Evaluated over the union of one or more spaces' direct contents AND
   * their fixtures, so a holding answers as a whole (a kitchen counter
   * in one room and a bed in another are one home) and a sconce on the
   * wall counts as much as a lamp on the floor. Per row: satisfied, and
   * BY WHAT — because the answer is the capability, never the furniture.
   * A studio corner with a hotplate, a board and a cold box reads as a
   * kitchen; the report names the hotplate.
   *
   * ⚠ **Nothing consumes this.** It is reported, never enforced: an
   * unrecognized room provisions, persists and functions identically,
   * and no multiplier anywhere reads a satisfaction. D15's whole point
   * is that a home you like is not a home that scores.
   */
  satisfies(space: (Stuff & Container) | readonly (Stuff & Container)[]): Satisfaction {
    const spaces = Array.isArray(space)
      ? (space as readonly (Stuff & Container)[])
      : [space as Stuff & Container];
    const pool: Stuff[] = [];
    for (const sp of spaces) {
      for (const item of sp.getContents()) pool.push(item);
      if (MixinApi.isAdornable(sp)) for (const f of sp.getFixtures()) pool.push(f);
    }
    const rows = this.effectiveRows().map((row) => {
      const by = satisfyingItem(row.needs, pool, spaces);
      return { key: row.key, needs: row.needs, satisfied: by !== null, by };
    });
    return {
      archetypeId: this.getArchetypeId(),
      label: this.getLabel(),
      satisfied: rows.every((r) => r.satisfied),
      rows,
    };
  }

  /**
   * The derived venue (A13.5, D11's *"the bar's own test venue is derived
   * from it"*): a bare venue room with each authored slot's default
   * binding cloned into it. Slots with no default are the archetype's own
   * honesty — a reader of {@link describe} names them.
   */
  async materialize(): Promise<Stuff & Container> {
    const venue = (await StuffApi.clone(
      this.data.materializesOnto,
    )) as Stuff & Container;
    for (const slot of this.getCapabilities()) {
      if (!slot.default) continue;
      const item = await StuffApi.clone(slot.default);
      if (MixinApi.isContainable(item) && item.getContainer() !== venue) {
        ContainmentApi.move(item as never, venue as never);
      }
    }
    return venue;
  }
}

/**
 * **The checker.** One need, one pool of candidate objects (a space's
 * contents + fixtures), and the spaces themselves for the needs that are
 * properties of a SPACE. Returns the presentation of whatever satisfied
 * it, or null.
 *
 * Every clause asks the kernel a question the kernel already answers —
 * that is the archetype contract: the volcano-vent smithy satisfies
 * `heatK` without an exemption, because nothing here knows what a forge
 * is.
 */
/**
 * The path the parcel registry knows a space by: an establishing
 * context's explicit key (a holding's room, `<extent>/<leaf>`) before the
 * row path — the sowing gate's own rule.
 */
function groundPathOf(space: Stuff): string {
  const keyed =
    MixinApi.isPersistable(space) && space.isPersistenceKeyExplicit()
      ? space.getPersistenceKey()
      : null;
  return keyed ?? space.getTemplatePath() ?? '';
}

function satisfyingItem(
  need: CapabilityNeed,
  pool: readonly Stuff[],
  spaces: readonly (Stuff & Container)[],
): string | null {
  if ('tool' in need) {
    const hit = pool.find((i) => MixinApi.isTool(i) && i.hasCapability(need.tool));
    return hit ? hit.getPresentation() : null;
  }
  if ('heatK' in need) {
    const want = need.heatK;
    const hit = pool.find(
      (i) => MixinApi.isBurner(i) && i.getHeldTemperatureK() >= want,
    );
    return hit ? hit.getPresentation() : null;
  }
  if ('bulkSource' in need) {
    const hit = pool.find((i) => holdsBulkOf(i, need.bulkSource));
    return hit ? hit.getPresentation() : null;
  }
  if ('surface' in need) {
    // ⚠ `on`, specifically. A compartment is a `Placing` host and is
    // not a work surface; a hook is a `Placing` host and is not one
    // either. What a bench claims is that you can set things ON it.
    const hit = pool.find(
      (i) => MixinApi.isPlacing(i) && i.getPlacements().includes(Placements.ON),
    );
    return hit ? hit.getPresentation() : null;
  }
  if ('seating' in need) {
    const seats = pool.filter((i) => posturedFor(i, 'sit') !== null);
    return seats.length >= need.seating
      ? seats.map((s) => s.getPresentation()).join(', ')
      : null;
  }
  if ('rest' in need) {
    const want = need.rest;
    const hit = pool.find((i) => {
      const slot = posturedFor(i, 'lie');
      return slot !== null && (i as Stuff & Postured).getRestQuality() >= want;
    });
    return hit ? hit.getPresentation() : null;
  }
  if ('presence' in need) {
    // By the one rule (naming overhaul D-C8) over each item's keywords.
    const named = GrammarApi.nameAmong(
      need.presence,
      pool
        .filter((i) => MixinApi.isPerceptible(i))
        .map((i) => ({
          value: i,
          keywords: (MixinApi.isPerceptible(i) ? [i.getPrimaryKeyword() ?? '', ...i.getKeywords()] : []).filter((k) => k !== '').map((k) => k.toLowerCase()),
          title: i.getPresentation(),
        })),
    );
    const hit = named.kind === 'one' ? named.one : named.kind === 'tie' ? named.tie[0]! : undefined;
    return hit ? hit.getPresentation() : null;
  }
  if ('lightLux' in need) {
    // A property of the SPACE, like coldStorage. Whatever lights it
    // answers — a glowcap bed, a sconce, a shaft of daylight — and the
    // report names the space, because the illuminance is the space's.
    const want = need.lightLux;
    const vision = PerceptionApi.modalityByName('vision');
    for (const sp of spaces) {
      const light = vision.signalAt(sp) as { intensity: Quantity<'lux'> } | null;
      if (light && light.intensity.rawValue() >= want) return sp.getPresentation();
    }
    return null;
  }
  if ('cultivation' in need) {
    // ⭐ A property of the GROUND (tracts build D36): the space's parcel
    // must admit this scale of cultivation, and at field scale the ground
    // must actually be marked into fields — zoned farmland nobody has
    // divided grows nothing yet. Reported, never enforced.
    for (const sp of spaces) {
      const scale = ParcelApi.cultivationScaleAt(groundPathOf(sp));
      if (need.cultivation === 'bed') {
        if (scale === 'bed' || scale === 'field') return sp.getPresentation();
        continue;
      }
      if (scale !== 'field') continue;
      if (!MixinApi.isSoil(sp) || MixinApi.isCultivable(sp)) continue;
      const marked = sp.soilParts().length;
      if (marked === 0) continue;
      const noun = sp.soilPartNoun();
      return `${sp.getPresentation()} (${GrammarApi.inWords(marked)} ${noun}${marked === 1 ? '' : 's'} marked)`;
    }
    return null;
  }
  if ('vesselKind' in need) {
    // The vessel kind, empty or full — the capability is the vessel.
    const hit = pool.find(
      (i) => MixinApi.isVesselKind(i) && i.getCategory() === need.vesselKind,
    );
    return hit ? hit.getPresentation() : null;
  }
  // coldStorage — a property of a SPACE first (a cellar, a walk-in), and
  // only then of a holder in it. See the header: BOTH rungs read cold.
  for (const sp of spaces) {
    // ⭐ A space's temperature is its AIR — `Atmospheric`, authored or
    // integrated — not a thermal body. No Location composes
    // `ThermalMixin`, and asking for one is why this rung answered
    // never.
    if (!MixinApi.isAtmospheric(sp)) continue;
    const airK = sp.getOwnTemperatureK();
    if (airK !== null && airK <= COLD_K) return sp.getPresentation();
  }
  // ⭐ A holder of THINGS (`Container`) — a bottle holds bulk, not
  // provisions, and was never cold storage however cold it got — that
  // is insulated (`Thermal`), closable (`Sealable`), and actually COLD
  // inside. An empty icebox in a warm kitchen is a box, not a larder.
  const box = pool.find(
    (i) =>
      MixinApi.isSealable(i) &&
      MixinApi.isContainer(i) &&
      // A passive insulated holder reads its CONTENTS (the icebox); an
      // actively-cooled holder is a tiny Atmospheric scope and reads its own
      // AIR (the powered ColdStore — it is Atmospheric, not Thermal). Both
      // read the same COLD word; neither names a class.
      ((MixinApi.isThermal(i) &&
        i.getContentsTemperature().rawValue() <= COLD_K) ||
        (MixinApi.isAtmospheric(i) &&
          (i.getOwnTemperatureK() ?? Number.POSITIVE_INFINITY) <= COLD_K)),
  );
  return box ? box.getPresentation() : null;
}

/** At or below this, a space is cold storage (≈ 10 °C — a cellar). */
const COLD_K = 283;

/** Does `item` hold, or endlessly supply, bulk matter answering `token`? */
function holdsBulkOf(item: Stuff, token: string): boolean {
  if (!MixinApi.isBulkable(item)) return false;
  const affordances: BulkAffordance[] = [];
  if (item.hasInteriorBulk()) affordances.push('interior');
  if (item.hasSurfaceBulk()) affordances.push('surface');
  for (const a of affordances) {
    const slot = item.getBulk(a);
    if (slot.available() <= 0) continue;
    const path = slot.getMaterialPath();
    // Match on the material's LEAF (`…/liquid/water` for `water`), or on
    // the vessel kind (`ice-bin`) — the two ways content names a source.
    if (path && (path === token || path.endsWith(`/${token}`))) return true;
    if (MixinApi.isVesselKind(item) && item.getCategory() === token) {
      return true;
    }
  }
  return false;
}

/** The Postured slot on `item` accepting `posture`, or null. */
function posturedFor(item: Stuff, posture: string): string | null {
  if (!MixinApi.isPostured(item)) return null;
  const slots = item.getSlotsAcceptingPosture(posture);
  return slots.length > 0 ? slots[0]! : null;
}

