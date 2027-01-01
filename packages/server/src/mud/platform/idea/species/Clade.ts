/**
 * Clade — taxonomic scope unit.
 *
 * `Clade` is the canonical first non-spatial Zone subclass: it inherits
 * the folder-of-templates contract from `Zone` (so Species templates
 * live under Clade folders, e.g. `/nature/idea/species/animalia/.../sapiens`)
 * but does NOT inherit any spatial behavior. A Clade has no Set of
 * Locations, no `deriveExit`; its members are `Species`.
 *
 * Why bare-`Zone` and not `SpatialZone`: `Stuff.zone` is the nearest
 * spatial zone, not a generic folder reference. Clades participate
 * in the folder/leaf invariant
 * (`ZoneApi.isFolderClass('/platform/idea/species/Clade')` returns true via
 * `prototype instanceof Zone`) but `ZoneApi.isSpatialZoneClass`
 * returns false — so a species member's `Stuff.zone` reads `null`
 * instead of pointing at its kingdom.
 *
 * ⭐ **A rung of the tree a person can name** (species W5, plan D11). A
 * Clade names its `parent` by path (a constituent — it loads with the
 * Clade, so the chain up to the kingdom is resident whenever a species
 * is), and composes `FieldMarkedMixin` — its folk name (*something like a
 * cat*) and the marks it is told by — and `VisibleMixin` (a rung's plate).
 * A species names its nearest rung (`Species.clade`, a kingdom by default
 * on the family kinds); the folder a row sits in decides nothing. Rungs
 * are authored where something reads them (D16) — the four kingdoms have
 * no parent.
 *
 * Singleton-by-templatePath: every `/nature/idea/species/<kingdom>` template
 * resolves to the same instance via `StuffApi.singleton(path)`.
 */

import { Zone } from '../../../lib/zone/Zone';
import { SingletonMixin } from '../../../lib/stuff/Singleton';
import { VisibleMixin } from '../../../lib/description/Visible';
import { FieldMarkedMixin } from '../../../lib/species/FieldMarked';
import { StuffApi } from '../../../api/stuff';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { VetoResult } from '../../../lib/errors';
import type { FieldMeta } from '../../../lib/mixin';

import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
/** Taxonomic ranks a rung may hold. */
export type CladeRank =
  | 'kingdom'
  | 'phylum'
  | 'class'
  | 'order'
  | 'family'
  | 'genus'
  | 'species';

/** The ranks, broadest first — a typo in a row's `rank` is refused against it. */
const CLADE_RANKS: readonly CladeRank[] = ['kingdom', 'phylum', 'class', 'order', 'family', 'genus', 'species'];

/** How far a parent walk may climb before it is an authored cycle. */
const MAX_DEPTH = 16;

// ⭐⭐ **NOT `PropertiedMixin`, and it was here until the base-class
// narrowing (2026-09-30).** `Propertied` is a per-INSTANCE bag of
// runtime state — a quest flag, a buff, a circle membership — and this
// class is a `Singleton`: one instance for the whole world, shared by
// every holder of the thing it describes. A prop set on `oak` would be
// a prop on every oak there has ever been, which is not a per-instance
// store; it is a global with extra steps.
//
// ⭐ The tell was already written down. `race.md:280-290` records that
// it was composed for *"per-material damage resistance as
// content-defined prop keys … accessors removed until combat lands"* —
// and when combat landed, materials-response shipped resistance as
// FIRST-CLASS FIELDS instead. The mixin outlived the design that asked
// for it by two builds.
//
// ⚠ Verified empty, not merely unauthored: every `setProp` / `getProp`
// / `initProp` / `maskProp` receiver in the tree is a person
// (`BankingLogic`), an actor (`Climbable`/`Flyable`/`Swimmable`), a
// slot occupant (`Drivable`) or `EventRegistry` itself. None is a
// reference singleton.
export default class Clade extends VisibleMixin(
  SingletonMixin(
    FieldMarkedMixin(Zone),
  ),
) {
  /**
   * the clade vocabulary — a body was refused its own clade's rank.
   *
   * See `lib/security/BoundaryRole.ts` — this replaces a
   * hand-maintained list in `api/security.ts` /
   * `BootstrapManager`, and `lint:boundary-roles` holds the
   * `commons` census at its measured ceiling.
   */
  static boundaryRole: BoundaryRole = 'commons';

  /** Taxonomic rank — a kingdom unless the row says otherwise. */
  protected rank: CladeRank = 'kingdom';

  /** The path of the rung above this one; `null` on a kingdom. */
  protected parent: string | null = null;

  static fieldMeta: FieldMeta = {
    name: { persistent: true },
    rank: { persistent: true },
    parent: { persistent: true, ref: 'identity:constituent' },
  };

  public getRank(): CladeRank { return this.rank; }
  /** ⚠ Throws on a rank outside the vocabulary (P3). */
  public setRank(value: CladeRank): void {
    if (!CLADE_RANKS.includes(value)) {
      throw new Error(`Clade.setRank: unknown rank '${String(value)}' (one of ${CLADE_RANKS.join(', ')})`);
    }
    this.rank = value;
    this.forgetTreeNode();
  }

  /** The tree protocol (species W5): a rung hangs from its parent. */
  protected override treeParentPath(): string | null { return this.parent; }
  protected override treeRank(): string { return this.rank; }

  /** The rung above's path, without resolving it. */
  public getParentPath(): string | null { return this.parent; }

  /**
   * The rung above — a typed check, never a probe: anything at the path
   * that is not a `Clade` is no rung. `null` on a kingdom, or when the row
   * is not resident.
   */
  public getParent(): Clade | null {
    if (!this.parent) return null;
    const found = StuffApi.findByTemplatePath<Stuff>(this.parent);
    return found instanceof Clade ? found : null;
  }
  public setParent(value: string | null): void {
    this.parent = value && value.length > 0 ? value : null;
    this.forgetTreeNode();
  }

  /**
   * This rung and every rung above it, nearest first — the chain the rung
   * read walks. Stops at a missing row, and at {@link MAX_DEPTH} (an
   * authored cycle is a row error `lint:content-refs` and the census catch;
   * here it only must not hang).
   */
  public lineage(): Clade[] {
    const out: Clade[] = [];
    for (let at: Clade | null = this; at && out.length < MAX_DEPTH; at = at.getParent()) {
      if (out.includes(at)) break;
      out.push(at);
    }
    return out;
  }

  /** The kingdom this rung sits under — itself, for a kingdom. */
  public getKingdom(): Clade | null {
    return this.lineage().find((c) => c.getRank() === 'kingdom') ?? null;
  }

  /**
   * Clades are pinned singletons. `SpeciesApi.isAnimate` / `getKingdom`
   * walk a species' `clade` chain via sync `findByTemplatePath` and
   * assume the clade singletons stay live —
   * destroying one mid-session would silently break every
   * `requiresAnimate`-gated verb. Refuse destruct unconditionally;
   * `forceDestruct` (admin-gated) is the escape hatch.
   */
  public canDestruct(): VetoResult {
    return {
      ok: false,
      reason:
        `clade '${this.getName()}' is a system singleton and cannot ` +
        `be destructed; use forceDestruct (admin-gated) if you really mean it`,
    };
  }
}
