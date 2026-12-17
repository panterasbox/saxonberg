/**
 * BlueprintCatalogue — singleton Idea owning the runtime blueprint index.
 *
 * Lives at `/platform/idea/catalogue/BlueprintCatalogue` (the singleton-in-`obj/` convention,
 * sibling to `RecipeCatalogue` / `SoulCatalogue`). Two layers feed it
 * (content-packs wave 2, D10), and BOTH live in memory — nothing is stored
 * but the curated documents (paths W1: the `blueprints` cache collection
 * retired, the audit's *delete — derivable*):
 *
 *   - the **derived skeleton** — one `concrete` {@link Blueprint} per
 *     distinct backing `class` across the template rows, derived at the
 *     catalogue's first use (dedup on signature) and again at every
 *     go-live;
 *   - the **curated overlay** — `documents {kind: 'blueprint'}` rows the
 *     `platform` pack ships (and `publishBlueprint` writes at
 *     `/blueprints/<id>`). {@link warm} blesses a derived blueprint from
 *     its curated document by signature, or holds a pure-composition
 *     curated blueprint beside them — the document is its source of truth.
 *
 * Read-only reference surface (blueprints are public composition metadata,
 * like recipes/topics), so methods are ungated — the `RecipeCatalogue`
 * precedent. The gating lives one layer up on `StudioApi`/`StudioLogic`.
 *
 * `upsert` keeps the cache consistent after a live `publishBlueprint`;
 * `invalidateCache` (the installer's go-live) re-warms.
 *
 * Not a persisted record — the seed YAML is `{ class: /platform/idea/catalogue/BlueprintCatalogue,
 * data: {} }`.
 */

import { Idea } from '../../../lib/stuff/Idea';
import { Blueprint, type CuratedBlueprintData } from '../../../lib/studio/Blueprint';
import { DocumentApi } from '../../../api/document';
import { StuffApi } from '../../../api/stuff';
import { TemplateApi } from '../../../api/template';
import type { AnyConstructor } from '../../../api/mixin';
import type { VetoResult } from '../../../lib/errors';
import type { EvictionContext } from '../../../lib/stuff/Stuff';

import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
const BlueprintCatalogueBase = Idea;

export default class BlueprintCatalogue extends BlueprintCatalogueBase {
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
   * Residency veto — a load-bearing process-lifetime singleton is never
   * culled by the self-eviction sweep.
   */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  /** blueprintId → Blueprint. `null` = not yet warmed. */
  private cache: Map<string, Blueprint> | null = null;

  /** signature → blueprintId (the dedup index). */
  private bySignature: Map<string, string> = new Map();

  /** Resolve a blueprint by its durable id, or null. */
  public getBlueprint(blueprintId: string): Blueprint | null {
    this.ensureCache();
    return this.cache!.get(blueprintId) ?? null;
  }

  /** Resolve a blueprint by its structural signature, or null. */
  public findBySignature(signature: string): Blueprint | null {
    this.ensureCache();
    const id = this.bySignature.get(signature);
    return id ? (this.cache!.get(id) ?? null) : null;
  }

  /** Every known blueprint. */
  public allBlueprints(): readonly Blueprint[] {
    this.ensureCache();
    return [...this.cache!.values()];
  }

  /** Whether `blueprintId` is known. */
  public knows(blueprintId: string): boolean {
    this.ensureCache();
    return this.cache!.has(blueprintId);
  }

  /**
   * Fold a just-published blueprint into the live cache + signature index
   * (a `publishBlueprint` maintenance hook, so a fresh publish is visible
   * without a full re-warm).
   */
  public upsert(blueprint: Blueprint): void {
    this.ensureCache();
    const id = blueprint.getBlueprintId();
    if (!id) return;
    this.cache!.set(id, blueprint);
    const sig = blueprint.getSignature();
    if (sig) this.bySignature.set(sig, id);
  }

  public override async onCreate(_context?: unknown): Promise<void> {
    await this.warm();
  }

  /** ⭐ The blueprint kind's service: an edit goes live by a full re-warm from both layers. */
  public async forget(_paths?: readonly string[]): Promise<void> {
    await this.warm();
  }

  /**
   * (Re)build the cache + signature index: derive the skeleton from the
   * template rows' classes, then lay the curated
   * `documents {kind: 'blueprint'}` overlay over it.
   */
  public async warm(): Promise<void> {
    const derived = await deriveSkeleton();
    const cache = new Map<string, Blueprint>();
    const bySignature = new Map<string, string>();
    const index = (bp: Blueprint): void => {
      const id = bp.getBlueprintId();
      if (!id) return;
      cache.set(id, bp);
      const sig = bp.getSignature();
      if (sig) bySignature.set(sig, id);
    };
    for (const bp of derived) index(bp);

    const docs = await DocumentApi.listOfKind('blueprint');
    for (const doc of docs) {
      let entry: CuratedBlueprintData;
      try {
        entry = Blueprint.curatedDataOf(doc);
      } catch (err) {
        console.warn(`BlueprintCatalogue: skipping ${doc.getPath()}: ${(err as Error).message}`);
        continue;
      }
      const { baseClass, mixinNames, cls } = await curatedParts(entry);
      const signature = Blueprint.signatureFromParts(baseClass, mixinNames, cls);
      const bySig = bySignature.get(signature);
      const derivedRow = bySig ? cache.get(bySig) : undefined;
      const drifted = cache.get(entry.blueprintId);
      const target = derivedRow ?? drifted;
      if (target && target !== derivedRow && drifted) {
        // A row holds this id under a DIFFERENT signature — the class's
        // mixin set drifted. Re-point the cache row's composition.
        drifted.signature = signature;
        drifted.baseClass = baseClass;
        drifted.mixinNames = mixinNames;
      }
      if (target) {
        // Bless the derived blueprint from its curated document.
        applyCurated(target, entry);
        index(target);
        continue;
      }
      // No class produced this composition: a curated blueprint whose
      // source of truth is the document.
      const bp = new Blueprint();
      bp.blueprintId = entry.blueprintId;
      bp.signature = signature;
      bp.baseClass = baseClass;
      bp.mixinNames = mixinNames;
      bp.kind = entry.kind ?? 'composition';
      applyCurated(bp, entry);
      index(bp);
    }
    this.cache = cache;
    this.bySignature = bySignature;
  }

  private ensureCache(): void {
    // A read before warm may start empty so the resolve surface returns null
    // rather than throwing. `== null` also covers an instance whose field
    // initializers didn't run (HMR / white-box construction).
    if (this.cache == null) this.cache = new Map();
    if (this.bySignature == null) this.bySignature = new Map();
  }

  /** Singleton refusal (mirrors RecipeCatalogue / SoulCatalogue). */
  public canDestruct(): VetoResult {
    return {
      ok: false,
      reason:
        'BlueprintCatalogue is a system singleton and cannot be destructed; ' +
        'use forceDestruct (admin-gated) if you really mean it',
    };
  }
}

/** Attach a curated entry's identity to a blueprint (derived or in-memory). */
function applyCurated(bp: Blueprint, entry: CuratedBlueprintData): void {
  bp.name = entry.name ?? bp.getName() ?? entry.blueprintId;
  bp.kind = entry.kind ?? bp.getKind();
  if (entry.classPath) bp.classPath = entry.classPath;
  bp.parent = entry.parent ?? '';
  bp.description = entry.description ?? '';
  bp.blessed = entry.blessed ?? true;
}

/**
 * A curated entry's structural parts: a concrete kind naming a class (and
 * no explicit mixin list) is INTROSPECTED for the true base + mixin set,
 * so a curated name attaches to the derived skeleton rather than
 * duplicating it with a hand-enumerated, possibly-drifted list.
 */
async function curatedParts(
  entry: CuratedBlueprintData,
): Promise<{ baseClass: string; mixinNames: string[]; cls?: AnyConstructor }> {
  let baseClass = entry.baseClass;
  let mixinNames = [...new Set(entry.mixinNames ?? [])].sort();
  let cls: AnyConstructor | undefined;
  if (entry.classPath && mixinNames.length === 0) {
    try {
      const ctor = (await StuffApi.loadClassByPath(entry.classPath)) as AnyConstructor;
      baseClass = Blueprint.baseClassOf(ctor);
      mixinNames = Blueprint.mixinNamesOf(ctor);
      // ⭐ The class's own views — or a curated entry on a class that
      // affords a verb would never find the row its class derived.
      cls = ctor;
    } catch (err) {
      console.warn(
        `BlueprintCatalogue: curated '${entry.blueprintId}' classPath ` +
          `${entry.classPath} unresolvable: ${(err as Error).message}`,
      );
    }
  }
  return { baseClass, mixinNames, cls };
}

/**
 * The derived skeleton: one `concrete` blueprint per distinct backing
 * `class` path, deduped on the introspected signature (the first class the
 * template store lists keeps it). Class paths that fail to resolve are skipped and
 * reported once — the domain rows that name them are never touched
 * (CMS-authored templates share that collection).
 */
async function deriveSkeleton(): Promise<Blueprint[]> {
  let classPaths: string[];
  try {
    classPaths = await TemplateApi.distinctClasses();
  } catch (err) {
    console.warn(
      `BlueprintCatalogue: could not enumerate template classes: ${(err as Error).message}`,
    );
    return [];
  }
  const out: Blueprint[] = [];
  const signatures = new Set<string>();
  const ids = new Set<string>();
  const unresolvable: string[] = [];
  for (const classPath of classPaths) {
    let ctor: AnyConstructor;
    try {
      ctor = (await StuffApi.loadClassByPath(classPath)) as AnyConstructor;
    } catch {
      unresolvable.push(classPath);
      continue;
    }
    const signature = Blueprint.signatureOf(ctor);
    if (signatures.has(signature)) continue; // dedup on signature
    const id = derivedId(classPath);
    if (ids.has(id)) continue;
    const bp = new Blueprint();
    bp.blueprintId = id;
    bp.signature = signature;
    bp.baseClass = Blueprint.baseClassOf(ctor);
    bp.mixinNames = Blueprint.mixinNamesOf(ctor);
    bp.kind = 'concrete';
    bp.classPath = classPath;
    bp.blessed = false;
    bp.name = classPath.split('/').filter(Boolean).pop() ?? classPath;
    out.push(bp);
    signatures.add(signature);
    ids.add(id);
  }
  if (unresolvable.length > 0) {
    console.info(
      `BlueprintCatalogue: ${unresolvable.length} domain row class(es) ` +
        `no longer resolve and have no blueprint. The domain rows are NOT ` +
        `touched (CMS-authored templates share this collection). To remove them:\n` +
        `  db.domain.deleteMany({ class: { $in: ${JSON.stringify(unresolvable)} } })`,
    );
  }
  return out;
}

/** Deterministic, unique id for a derived skeleton blueprint (stable across boots). */
function derivedId(classPath: string): string {
  return 'bp-' + classPath.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
