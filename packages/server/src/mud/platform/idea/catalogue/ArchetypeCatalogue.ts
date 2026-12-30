/**
 * ArchetypeCatalogue — singleton Idea owning the runtime archetype index.
 *
 * Lives at `/platform/idea/catalogue/ArchetypeCatalogue` (the `RecipeCatalogue`
 * shape). The source of truth is `documents {kind: 'archetype'}` (each
 * industry pack ships its own under `content/archetypes/`); this
 * catalogue warms a transient cache from it and resolves archetypes by
 * id. The installer's go-live re-warms it after a live `pack sync`
 * touches the kind.
 *
 * Read-only reference surface (an archetype is public knowledge — the
 * floor an industry states), so methods are ungated — the
 * `SoulCatalogue` precedent.
 *
 * Not a persisted record — the seed YAML is `{ class:
 * /platform/idea/catalogue/ArchetypeCatalogue, data: {} }`.
 */

import { Idea } from '../../../lib/stuff/Idea';
import { Archetype } from '../../../lib/archetype/Archetype';
import { DocumentApi } from '../../../api/document';
import { DocumentNotResidentError, type VetoResult } from '../../../lib/errors';
import type { EvictionContext } from '../../../lib/stuff/Stuff';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';

const ArchetypeCatalogueBase = Idea;

export default class ArchetypeCatalogue extends ArchetypeCatalogueBase {
  /** An industry's floor is public reference data; nothing a player types changes it. */
  static boundaryRole: BoundaryRole = 'commons';

  /** Residency veto — a load-bearing process-lifetime singleton is never culled. */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  /** archetypeId → Archetype. `null` = not yet warmed. */
  private cache: Map<string, Archetype> | null = null;

  /** Resolve an archetype by id, or null. */
  public getArchetype(archetypeId: string): Archetype | null {
    this.ensureCache();
    return this.cache!.get(archetypeId) ?? null;
  }

  /** Every known archetype. */
  public allArchetypes(): readonly Archetype[] {
    this.ensureCache();
    return [...this.cache!.values()];
  }

  public override async onCreate(_context?: unknown): Promise<void> {
    // An industry archetype's floor derives from its industry's recipes
    // (CraftingApi's dictionary, stood at boot).
    await this.warm();
  }

  /** ⭐ The archetype kind's service: an edit goes live by a re-warm (a sync read surface). */
  public async forget(_paths?: readonly string[]): Promise<void> {
    await this.warm();
  }

  /** An archetype document's meaning, checked at install and at every save. */
  public parse(data: Record<string, unknown>, path: string): Archetype {
    return Archetype.fromData(data, path);
  }

  /** (Re)build the cache from `documents {kind: archetype}`. */
  public async warm(): Promise<void> {
    const docs = await DocumentApi.listOfKind('archetype');
    const cache = new Map<string, Archetype>();
    const pathOf = new Map<string, string>();
    for (const doc of docs) {
      let a: Archetype;
      try {
        a = Archetype.fromDocument(doc);
      } catch (err) {
        // A malformed row never takes the catalogue down: skip it loudly.
        console.warn(`ArchetypeCatalogue: skipping ${doc.getPath()}: ${(err as Error).message}`);
        continue;
      }
      // ⭐ One id, one archetype (paths W4): the install and the store's
      // write both refuse a second, so meeting one here is a defect — never
      // a silent overwrite of the first.
      const first = pathOf.get(a.getArchetypeId());
      if (first !== undefined) {
        throw new Error(
          `ArchetypeCatalogue: archetype '${a.getArchetypeId()}' is shipped twice — ${first} and ${doc.getPath()}`,
        );
      }
      pathOf.set(a.getArchetypeId(), doc.getPath());
      cache.set(a.getArchetypeId(), a);
    }
    this.cache = cache;
  }

  private ensureCache(): void {
    // Never "empty": reached only through `StuffApi.singleton`, whose
    // `onCreate` warms it. A cold sync read is an engine defect.
    if (this.cache === null) {
      throw new DocumentNotResidentError('archetype', '/platform/idea/catalogue/ArchetypeCatalogue');
    }
  }

  /** Singleton refusal (mirrors RecipeCatalogue). */
  public canDestruct(): VetoResult {
    return {
      ok: false,
      reason:
        'ArchetypeCatalogue is a system singleton and cannot be destructed; ' +
        'use forceDestruct (admin-gated) if you really mean it',
    };
  }
}
