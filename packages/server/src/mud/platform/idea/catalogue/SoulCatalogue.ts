/**
 * SoulCatalogue — singleton Idea that owns the runtime verb→Emote cache.
 *
 * Lives at `/platform/idea/catalogue/SoulCatalogue`, sibling to `/platform/idea/catalogue/RecipeCatalogue` and
 * `/platform/idea/registry/EventRegistry` per the singleton-in-`obj/` convention. The
 * source of truth is the `documents` collection, `kind: 'emote'` — rows
 * the `expression` content pack installs (and an author mints at
 * `/emotes/<verb>`). The catalogue warms its verb→Emote map at
 * `onCreate` (after `PackApi.install` has reconciled the pack) and
 * serves dispatch-path lookups; the installer's go-live drops the cache
 * after a live `pack sync` touches the kind.
 *
 * The cache maps **canonical verbs only** — an emote's `searchTerms`
 * are indexed in a second map for `search`, never for `resolve`: `;hi`
 * does not dispatch, `soul search hi` finds `greet`.
 *
 * `mint` / `edit` / `delete` write-through to the document store AND
 * the cache so author edits land immediately (no restart needed within
 * the authoring process — see the cross-process HMR caveat in the
 * requirements doc).
 *
 * Not a persisted record itself. Seed YAML is `{ class:
 * /platform/idea/catalogue/SoulCatalogue, data: {} }`.
 */

import { Idea } from '../../../lib/stuff/Idea';
import { SecurityApi } from '../../../api/security';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { Emote } from '../../../lib/social/Emote';
import { DocumentApi } from '../../../api/document';
import type { EmoteCatalogueEntry } from '@saxonberg/types';
import type { VetoResult } from '../../../lib/errors';
import type { EvictionContext } from '../../../lib/stuff/Stuff';

import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
const SoulCatalogueBase = Idea;

// The catalogue's surface is reachable only through SoulApi → the
// SoulLogic singleton (the surface-architecture two-singleton shape):
// `FromModule('/api/soul#SoulApi')` admits the facade, `FromTemplate
// ('/platform/idea/api/soul')` admits the logic singleton (its actual caller after
// the conversion), and `SelfOnly` admits the internal self-calls
// (`onCreate`/`ensureCache` → `warmCache`). Any other caller is
// denied. Mirrors the AccessRegistry encapsulation pattern (soul had no
// gate before this build).
const SoulApiCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/api/soul#SoulApi'),
  SecurityPolicies.FromTemplate('/platform/idea/api/soul'),
  SecurityPolicies.SelfOnly
);

/**
 * Where `soul make` lands a minted emote: under the soul committee's own
 * extent (`/expression`, the `expression` pack's claim — content-packs
 * wave 3, D2b), so the document gate IS the title gate, and a pack file
 * that later ships the verb adopts the row by natural key exactly as
 * wave 2 designed.
 */
export const EMOTE_MINT_BRANCH = '/expression/emotes';

/** The document kind an emote is stored under. */
const EMOTE_KIND = 'emote';

export interface EmoteSpec {
  verb: string;
  /** Catalogue lookup words only — never dispatched. */
  searchTerms?: string[];
  grammar: Emote['grammar'];
  echo?: Emote['echo'];
  emoji?: string;
  tags?: string[];
  /** Signed renown valence (esteem + / notoriety −; default 0). */
  valence?: number;
}

/**
 * What `edit` takes: any field of the spec, and the grammar as a PARTIAL —
 * the named keys merge over the row's, so a new template keeps the slots
 * (controller-liquidity C72: `soul edit <verb> template …` used to wipe
 * them). `grammar.slots`, when given, replaces the slot list whole: its
 * order is the binding order, and a merge would reorder it.
 */
export type EmotePatch = Omit<Partial<EmoteSpec>, 'grammar'> & {
  grammar?: Partial<Emote['grammar']>;
};

export default class SoulCatalogue extends SoulCatalogueBase {
  /**
   * a seeded reference catalogue the engine reads to answer *what exists in the world* — every one of these was a verb that simply died inside a circle (`help`, `spells`, `recipes`/`craft`, `studio`, `competence`, `government`): a player standing in their own circle could not read the rulebook.
   *
   * ⭐ Declared, not enumerated. This was one of twenty-seven
   * template-path strings in `api/security.ts`, listed there
   * *"because each is a singleton rather than a class of many"* —
   * which a static on the class makes irrelevant. See
   * `lib/security/BoundaryRole.ts`.
   */
  static boundaryRole: BoundaryRole = 'commons';


  /**
   * Residency veto - a load-bearing process-lifetime singleton is
   * never culled by the self-eviction sweep.
   */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }
  /**
   * Canonical verb → Emote lookup table. `null` means "not warmed yet".
   * Canonical verbs ONLY — nothing else dispatches.
   *
   * TypeScript `private` per the domain-code default — the proxy
   * receiver can't reach `#`-private slots.
   */
  private cache: Map<string, Emote> | null = null;

  /** Search term (verb, tag, or `searchTerms` entry) → canonical verbs. */
  private bySearchTerm: Map<string, Set<string>> = new Map();

  /**
   * ⭐ Vocabulary path → its words (moderation-go-live D15): an `enum`
   * slot's `emote-vocabulary` document, read by path the first time a slot
   * names it and kept here. Dropped with the emote cache, so `soul reload`
   * (or a live edit of an emote) re-reads it.
   */
  private vocabularies: Map<string, readonly string[]> = new Map();

  public override async onCreate(_context?: unknown): Promise<void> {
    await this.warmCache();
  }

  /**
   * Reload the cache from Mongo. Called at boot via `onCreate` and
   * by external authors after bulk YAML changes. Idempotent.
   */
  @CallSecurity(SoulApiCallers)
  public async warmCache(): Promise<void> {
    const docs = await DocumentApi.listOfKind(EMOTE_KIND);
    const map = new Map<string, Emote>();
    for (const doc of docs) {
      let e: Emote;
      try {
        e = Emote.fromDocument(doc);
      } catch (err) {
        // A malformed row never takes the catalogue down: skip it loudly.
        console.warn(`SoulCatalogue: skipping ${doc.getPath()}: ${(err as Error).message}`);
        continue;
      }
      await this.attachVocabularies(e);
      map.set(e.verb, e);
    }
    this.cache = map;
    this.bySearchTerm = buildSearchIndex(map);
  }

  /**
   * Drop the cache. Next access rebuilds from Mongo. Fired by the
   * `reload` author verb when explicitly requested.
   */
  @CallSecurity(SoulApiCallers)
  public invalidateCache(): void {
    this.cache = null;
    this.vocabularies = new Map();
  }

  /** ⭐ The emote kind's service: an edited emote drops the cache; the next read re-warms. */
  public forget(_paths?: readonly string[]): void {
    this.cache = null;
    this.vocabularies = new Map();
  }

  /** An emote document's meaning, checked at install and at every save. */
  public parse(data: Record<string, unknown>, path: string): Emote {
    return Emote.fromData(data, path);
  }

  /**
   * Resolve a CANONICAL verb to its Emote record. Returns `null` when
   * nothing matches — a search term is not a verb (`;grin` where `grin`
   * is only a search term does nothing). Auto-warms the cache on first
   * access — safe to call from the dispatcher hot path.
   */
  @CallSecurity(SoulApiCallers)
  public async resolve(verb: string): Promise<Emote | null> {
    const map = await this.ensureCache();
    const e = map.get(verb.toLowerCase()) ?? null;
    // A disabled emote does not dispatch (`;wave` does nothing).
    return e && !e.disabled ? e : null;
  }

  /**
   * The record behind a verb, disabled included — the author face's
   * read (`soul show` says "disabled"); nothing dispatches from here.
   */
  @CallSecurity(SoulApiCallers)
  public async resolveAny(verb: string): Promise<Emote | null> {
    const map = await this.ensureCache();
    return map.get(verb.toLowerCase()) ?? null;
  }

  /**
   * Switch an emote off or on (the soul committee's `soul disable` /
   * `enable`): the row is written back with `disabled` set — an EDIT of
   * the row, so a later pack change over it is a conflict — and the
   * cache updated. False when no emote has the verb.
   */
  @CallSecurity(SoulApiCallers)
  public async setDisabled(verb: string, flag: boolean): Promise<boolean> {
    // Sandbox needs-a-guard (docs/subsystems/sandbox.md): field-visible
    // shared state; denied under circle scope with a receipt.
    SecurityApi.assertFieldMutation(this, 'setDisabled');
    const map = await this.ensureCache();
    const existing = await this.resolveAny(verb);
    if (!existing) return false;
    // ⚠ Write FIRST, then the cache: the write is title-gated, and a
    // refused write must leave the live catalogue as it was.
    const data = existing.toData();
    if (flag) data.disabled = true;
    else delete data.disabled;
    await DocumentApi.save(existing.path, EMOTE_KIND, data);
    existing.disabled = flag;
    map.set(existing.verb, existing);
    this.bySearchTerm = buildSearchIndex(map);
    return true;
  }

  /**
   * Every emote a term finds — by canonical verb, tag, or one of its
   * `searchTerms`. The author-face lookup (`soul search`); nothing here
   * dispatches.
   */
  @CallSecurity(SoulApiCallers)
  public async search(term: string): Promise<Emote[]> {
    const map = await this.ensureCache();
    const verbs = this.bySearchTerm.get(term.toLowerCase());
    if (!verbs) return [];
    return [...verbs].sort().map((v) => map.get(v)!).filter((e) => e && !e.disabled);
  }

  /** Every ENABLED emote — what dispatches, what the palette shows. */
  @CallSecurity(SoulApiCallers)
  public async all(): Promise<Emote[]> {
    const map = await this.ensureCache();
    const seen = new Set<Emote>();
    for (const e of map.values()) if (!e.disabled) seen.add(e);
    return [...seen];
  }

  /**
   * The catalogue projected for the client's emote picker.
   *
   * Canonical verbs only; an emote's `searchTerms` ride its entry (the
   * picker's typeahead corpus) and never become cells of their own.
   *
   * Slot order is `Object.entries` order over `grammar.slots`, which is
   * the order the author declared them in and the order
   * `EmoteGrammarRunner.bind` consumes tokens in. The picker offers its
   * controls in that same order, so what the player fills in binds the
   * way they expect.
   *
   * Player-readable by design: this is the READ face of the catalogue;
   * the mutations are the soul committee's (title over `/expression`).
   */
  @CallSecurity(SoulApiCallers)
  public async snapshot(): Promise<EmoteCatalogueEntry[]> {
    const emotes = await this.all();
    return emotes.map((e) => ({
      verb: e.verb,
      /*
       * ⚠ **A glyph-less emote stores `null`, not `undefined`.** The
       * field is declared `emoji?: string` and the seed YAML simply
       * omits it — but the round trip through Mongo brings it back as an
       * explicit `null`, so a `!== undefined` check passes and ships
       * `emoji: null` to the client. The picker, filtering on presence,
       * then drew a grid cell with a verb and no glyph: eight of them,
       * live.
       *
       * That is not cosmetic. The reaction registry is **glyph-gated** —
       * a glyph-less react is never tallied and never becomes a chip —
       * so a cell for one promises a chip that cannot appear.
       *
       * ⚠⚠ Found by DRIVING, and only by driving: every unit fixture
       * here had used `undefined`, which is not the shape the database
       * holds. A truthiness check covers all three.
       */
      ...(e.emoji ? { emoji: e.emoji } : {}),
      searchTerms: [...e.searchTerms],
      tags: [...e.tags],
      slots: Object.entries(e.grammar.slots).map(([name, spec]) => ({
        name,
        kind: spec.kind,
        required: spec.optional !== true,
        ...(spec.kind === 'enum' && spec.open === true ? { open: true } : {}),
        ...(spec.scope !== undefined ? { scope: spec.scope } : {}),
      })),
    }));
  }

  /**
   * Persist a new emote and add it to the cache. Throws when an Emote
   * with the same verb is already present. Reserved-name collision
   * checking against the player verb namespace is the caller's
   * responsibility (the controller does it).
   */
  @CallSecurity(SoulApiCallers)
  public async mint(spec: EmoteSpec): Promise<Emote> {
    // Sandbox needs-a-guard (docs/subsystems/sandbox.md): field-visible
    // shared state; denied under circle scope with a receipt.
    SecurityApi.assertFieldMutation(this, 'mint');
    const map = await this.ensureCache();
    if (map.has(spec.verb.toLowerCase())) {
      throw new Error(`Emote '${spec.verb}' already exists.`);
    }
    const record = new Emote();
    record.verb = spec.verb.toLowerCase();
    record.searchTerms = (spec.searchTerms ?? []).map((a) => a.toLowerCase());
    record.grammar = spec.grammar;
    record.echo = spec.echo ?? 'default';
    if (spec.emoji !== undefined) record.emoji = spec.emoji;
    record.tags = spec.tags ?? [];
    record.valence = spec.valence ?? 0;
    record.path = `${EMOTE_MINT_BRANCH}/${record.verb}`;
    await DocumentApi.save(record.path, EMOTE_KIND, record.toData());
    await this.attachVocabularies(record);
    map.set(record.verb, record);
    this.bySearchTerm = buildSearchIndex(map);
    return record;
  }

  /**
   * Edit fields on an existing emote. The grammar MERGES (see
   * {@link EmotePatch}); every other given field replaces. The edited row
   * is validated as a whole (`Emote.fromData`) and written BEFORE the
   * cache changes, so a refused or malformed edit leaves the live
   * catalogue untouched. Returns the updated Emote.
   */
  @CallSecurity(SoulApiCallers)
  public async edit(
    verb: string,
    patch: EmotePatch,
  ): Promise<Emote> {
    // Sandbox needs-a-guard (docs/subsystems/sandbox.md): field-visible
    // shared state; denied under circle scope with a receipt.
    SecurityApi.assertFieldMutation(this, 'edit');
    const map = await this.ensureCache();
    const existing = map.get(verb.toLowerCase());
    if (!existing) {
      throw new Error(`No emote '${verb}' to edit.`);
    }
    if (patch.verb !== undefined && patch.verb !== existing.verb) {
      throw new Error(
        `Cannot rename the verb; delete and re-mint to change the canonical name.`,
      );
    }
    const data = existing.toData();
    if (patch.searchTerms !== undefined) {
      data.searchTerms = patch.searchTerms.map((a) => a.toLowerCase());
    }
    if (patch.grammar !== undefined) {
      data.grammar = { ...existing.grammar, ...patch.grammar };
    }
    if (patch.echo !== undefined) data.echo = patch.echo;
    if (patch.emoji !== undefined) data.emoji = patch.emoji;
    if (patch.tags !== undefined) data.tags = patch.tags;
    if (patch.valence !== undefined) data.valence = patch.valence;
    const next = Emote.fromData(data, existing.path);

    await DocumentApi.save(next.path, EMOTE_KIND, next.toData());
    await this.attachVocabularies(next);
    map.set(next.verb, next);
    this.bySearchTerm = buildSearchIndex(map);
    return next;
  }

  @CallSecurity(SoulApiCallers)
  public async delete(verb: string): Promise<boolean> {
    // Sandbox needs-a-guard (docs/subsystems/sandbox.md): field-visible
    // shared state; denied under circle scope with a receipt.
    SecurityApi.assertFieldMutation(this, 'delete');
    const map = await this.ensureCache();
    const existing = await this.resolveAny(verb);
    if (!existing) return false;
    // The gated delete first; the cache follows only a delete that landed.
    await DocumentApi.delete(existing.path);
    map.delete(existing.verb);
    this.bySearchTerm = buildSearchIndex(map);
    return true;
  }

  /**
   * Singleton refusal — `Application` resolves us lazily via
   * `findByTemplatePath` and assumes we stay live for the process
   * lifetime. Mirrors `RecipeCatalogue.canDestruct`.
   */
  public canDestruct(): VetoResult {
    return {
      ok: false,
      reason:
        'SoulCatalogue is a system singleton and cannot be destructed; ' +
        'use forceDestruct (admin-gated) if you really mean it',
    };
  }

  /**
   * Give an emote the words of every vocabulary its `enum` slots name. A
   * vocabulary that is not installed is said once and admits nothing —
   * every fill of its slot then reads as the person's own words, which
   * fails closed for an emote-only hold and changes nothing for anyone
   * else.
   */
  private async attachVocabularies(e: Emote): Promise<void> {
    for (const path of e.vocabularyPaths()) {
      let words = this.vocabularies.get(path);
      if (words === undefined) {
        const doc = await DocumentApi.read(path);
        const raw = doc?.getData().words;
        words = Array.isArray(raw) ? raw.filter((w): w is string => typeof w === 'string') : [];
        if (doc === null) {
          console.warn(`SoulCatalogue: vocabulary ${path} (named by '${e.verb}') is not installed; it admits no word`);
        }
        this.vocabularies.set(path, words);
      }
      e.attachVocabulary(path, words);
    }
  }

  private async ensureCache(): Promise<Map<string, Emote>> {
    if (this.cache !== null) return this.cache;
    await this.warmCache();
    return this.cache!;
  }
}

/** term → canonical verbs, over each emote's verb, tags and searchTerms. */
function buildSearchIndex(map: Map<string, Emote>): Map<string, Set<string>> {
  const index = new Map<string, Set<string>>();
  const add = (term: string, verb: string): void => {
    const t = term.toLowerCase();
    let set = index.get(t);
    if (!set) index.set(t, (set = new Set()));
    set.add(verb);
  };
  for (const e of map.values()) {
    add(e.verb, e.verb);
    for (const t of e.tags) add(t, e.verb);
    for (const t of e.searchTerms) add(t, e.verb);
  }
  return index;
}
