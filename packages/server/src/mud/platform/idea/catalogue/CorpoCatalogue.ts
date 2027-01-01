/**
 * CorpoCatalogue — singleton Idea owning the runtime corpos Catalog: the
 * authored megacorps and their product brands.
 *
 * Lives at `/platform/idea/catalogue/CorpoCatalogue`, per the singleton-in-`obj/` convention
 * (the `DisciplineCatalogue` / `SoulCatalogue` recipe). The caches are
 * transient instance state; the source of truth is the per-`Corpo` leaf
 * templates, each at its firm's own `/corpo/<firm>/idea/<firm>`, and the `Brand`
 * rows WHEREVER THEY LIE (a firm's marks at `/corpo/<firm>/brands/<mark>`, an
 * independent's beside its business) in the `content` collection — found by
 * their class, as the material roster is. Both are pure data (`key` / edges /
 * `owner`), so the catalogue loads descriptors directly from the template
 * docs — never cloning them as live Stuff.
 *
 * **Read-only canon.** Corpos and brands are authored as templates and
 * warmed at boot; there is no runtime mutation surface. The `rivals` edges
 * are stored and queryable; their consumption (the faction gameplay) is
 * deferred — the catalogue just exposes the graph.
 *
 * **Three caches.** A corpo map (keyed by durable `key`), a brand map keyed
 * by the mark's PATH, plus a derived **portfolio index** (corpo key → owned
 * brand paths) built once from the brand map at warm time — the "portfolio
 * is the forward edge" projection as a cheap precomputed inverted index. A
 * brand with an empty `owner` is an independent and contributes to no
 * corpo's portfolio.
 *
 * ⭐ A brand reference (`brand: volk`, `brand: /corpo/veshko/brands/volk`)
 * names a mark by path, or by a trailing part of it — its word — while that
 * names one mark (`GrammarApi.pathAmong`, the S7 rule). A word two marks
 * share names neither: the reference must give the path.
 *
 * Not a persisted record. The seed YAML is `{ class: /platform/idea/catalogue/CorpoCatalogue,
 * data: {} }`.
 */

import { Idea } from "../../../lib/stuff/Idea";
import { GrammarApi } from "../../../api/grammar";
import { Template } from "../../../lib/stuff/Template";
import Corpo, { type CorpoDescriptor } from "../corpo/Corpo";
import Brand, { type BrandDescriptor } from "../corpo/Brand";
import type { VetoResult } from "../../../lib/errors";
import type { EvictionContext } from '../../../lib/stuff/Stuff';

import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import { DocumentNotResidentError } from '../../../lib/errors';
const CorpoCatalogueBase = Idea;

export default class CorpoCatalogue extends CorpoCatalogueBase {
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
   * Transient runtime caches — corpos by durable `key`, brands by path.
   * `null` means "not
   * built yet"; warmed in `onCreate` (or lazily as an empty cold state
   * in a unit test that skips the clone pipeline). HMR drops them to `null`.
   */
  private corpoCache: Map<string, CorpoDescriptor> | null = null;
  private brandCache: Map<string, BrandDescriptor> | null = null;
  /** Every mark's path, sorted — the candidates a reference is named among. */
  private brandPaths: string[] = [];
  /** Derived forward edge: corpo key → owned brand paths. */
  private portfolioIndex: Map<string, string[]> | null = null;

  /** The authored descriptor for corpo `key`, or `null`. */
  public getCorpo(key: string): CorpoDescriptor | null {
    this.ensureCache();
    return this.corpoCache!.get(key) ?? null;
  }

  /**
   * The authored descriptor for the mark `ref` names — its path, or a
   * trailing part of it (its word) while that names one mark — or `null`.
   */
  public getBrand(ref: string): BrandDescriptor | null {
    this.ensureCache();
    const path = this.brandPathOf(ref);
    return path === null ? null : this.brandCache!.get(path) ?? null;
  }

  /** Whether `key` names a cataloged corpo. */
  public hasCorpo(key: string): boolean {
    this.ensureCache();
    return this.corpoCache!.has(key);
  }

  /** Whether `ref` names one cataloged mark. */
  public hasBrand(ref: string): boolean {
    return this.getBrand(ref) !== null;
  }

  /** Every authored corpo descriptor (defensive copies). */
  public allCorpos(): CorpoDescriptor[] {
    this.ensureCache();
    return [...this.corpoCache!.values()].map(cloneCorpo);
  }

  /** Every authored brand descriptor (defensive copies). */
  public allBrands(): BrandDescriptor[] {
    this.ensureCache();
    return [...this.brandCache!.values()].map(cloneBrand);
  }

  /**
   * The brand paths owned by corpo `key` (the forward edge). Empty for an
   * unknown corpo or one whose only brands are independent.
   */
  public portfolioOf(key: string): string[] {
    this.ensureCache();
    return [...(this.portfolioIndex!.get(key) ?? [])];
  }

  /** The `rivals` edge targets (corpo keys) for `key`. */
  public rivalsOf(key: string): string[] {
    return [...(this.getCorpo(key)?.rivals ?? [])];
  }

  /**
   * Warm the caches from the `content` collection. Two mongo queries at
   * boot, then the public surface is sync.
   */
  public override async onCreate(_context?: unknown): Promise<void> {
    await this.loadCacheFromTemplates();
  }

  /** Drop the caches; next access rebuilds. Fired by HMR on template churn. */
  public invalidateCache(): void {
    this.corpoCache = null;
    this.brandCache = null;
    this.brandPaths = [];
    this.portfolioIndex = null;
  }

  /** Singleton refusal — mirrors `DisciplineCatalogue.canDestruct`. */
  public canDestruct(): VetoResult {
    return {
      ok: false,
      reason:
        "CorpoCatalogue is a system singleton and cannot be destructed; " +
        "use forceDestruct (admin-gated) if you really mean it",
    };
  }

  /** The path a brand reference names (S7: by path, or by a unique suffix). */
  private brandPathOf(ref: string): string | null {
    if (this.brandCache!.has(ref)) return ref;
    const named = GrammarApi.pathAmong(ref, this.brandPaths);
    return named.kind === "one" ? named.one : null;
  }

  private ensureCache(): void {
    if (this.corpoCache !== null) return;
    // Reached only through `StuffApi.singleton`, whose onCreate warms it; a
    // cold read is an engine defect, never "no such" (documents D7).
    throw new DocumentNotResidentError('corpo', '/platform/idea/catalogue/CorpoCatalogue');
  }

  /**
   * Read the firms ({@link FIRM}) and every Brand row by its class, wherever it
   * lies, directly from the `content` collection; populate both caches (corpos by `key`, marks by path), then build the
   * portfolio index from the brand cache. Skips the runtime Stuff layer
   * entirely.
   */
  private async loadCacheFromTemplates(): Promise<void> {
    const corpoTemplates = await Template.findByClass(Corpo.CLASS_PATH);
    const corpos = new Map<string, CorpoDescriptor>();
    for (const tpl of corpoTemplates) {
      if (tpl.abstract === true) continue; // a kind (idea-rows D2.1)
      const key = FIRM.exec(tpl.path)?.[1];
      if (key === undefined) {
        console.warn(`CorpoCatalogue: ${tpl.path} is no firm. A firm's row is /corpo/<firm>/idea/<firm>, on the firm's own ground`);
        continue;
      }
      corpos.set(key, buildCorpoDescriptor(key, tpl.data));
    }

    const brandTemplates = await Template.findByClass(Brand.CLASS_PATH);
    const brands = new Map<string, BrandDescriptor>();
    const portfolio = new Map<string, string[]>();
    for (const tpl of brandTemplates) {
      if (tpl.abstract === true) continue; // a kind (idea-rows D2.1)
      const descriptor = buildBrandDescriptor(tpl.path, tpl.data);
      if (!descriptor) continue;
      brands.set(descriptor.path, descriptor);
      if (descriptor.owner.length > 0) {
        const bucket = portfolio.get(descriptor.owner) ?? [];
        bucket.push(descriptor.path);
        portfolio.set(descriptor.owner, bucket);
      }
    }
    const paths = [...brands.keys()].sort();
    // A word two marks share names neither — said once, here, so a stamped
    // word that stopped resolving is never silent.
    const byWord = new Map<string, string[]>();
    for (const path of paths) {
      const word = path.slice(path.lastIndexOf("/") + 1);
      byWord.set(word, [...(byWord.get(word) ?? []), path]);
    }
    for (const [word, shared] of byWord) {
      if (shared.length > 1) {
        console.warn(`CorpoCatalogue: the mark word '${word}' names ${shared.length} marks (${shared.join(", ")}); a reference must give the path`);
      }
    }

    this.corpoCache = corpos;
    this.brandCache = brands;
    this.brandPaths = paths;
    this.portfolioIndex = portfolio;
  }
}

/** Coerce a string array from loosely-typed template data. */
function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is string => typeof v === "string");
}

/** Read a string field, defaulting to `''`. */
function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/**
 * ⭐ A firm's own row: `/corpo/<firm>/idea/<firm>`. The folder names the firm,
 * and whoever holds `/corpo/<firm>` is the only one who can write it; a row of
 * the class anywhere else (a person's home) speaks for nobody.
 */
const FIRM = /^\/corpo\/([^/]+)\/idea\/\1$/;

/** Build a {@link CorpoDescriptor} from a firm's key and its row's `data`. */
function buildCorpoDescriptor(key: string, data: unknown): CorpoDescriptor {
  const d = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  return {
    key,
    label: typeof d.label === "string" && d.label.length > 0 ? d.label : key,
    sector: str(d.sector),
    ethos: str(d.ethos),
    aesthetic: str(d.aesthetic),
    temperament: str(d.temperament),
    description: str(d.description),
    rivals: stringArray(d.rivals),
  };
}

/** A firm's mark: `/corpo/<firm>/brands/<mark>` — the folder names the owner. */
const FIRM_MARK = /^\/corpo\/([^/]+)\/brands\/[^/]+$/;

/**
 * Build a {@link BrandDescriptor} from a mark row's path and `data`, or
 * `null` for a row with no path. The key is the path's leaf; the owner is
 * the firm whose folder the mark sits in, else the row's `owner` (default
 * `''`, the independent).
 */
function buildBrandDescriptor(path: string, data: unknown): BrandDescriptor | null {
  const key = path.slice(path.lastIndexOf("/") + 1);
  if (key.length === 0) return null;
  const d = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  return {
    path,
    key,
    name: typeof d.name === "string" && d.name.length > 0 ? d.name : key,
    owner: FIRM_MARK.exec(path)?.[1] ?? str(d.owner),
    government: str(d.government),
    category: str(d.category),
    positioning: str(d.positioning),
    descriptor: str(d.descriptor),
  };
}

/** Defensive copy so callers can't mutate the cached corpo descriptor. */
function cloneCorpo(d: CorpoDescriptor): CorpoDescriptor {
  return { ...d, rivals: [...d.rivals] };
}

/** Defensive copy of a brand descriptor (flat — a shallow spread suffices). */
function cloneBrand(d: BrandDescriptor): BrandDescriptor {
  return { ...d };
}
