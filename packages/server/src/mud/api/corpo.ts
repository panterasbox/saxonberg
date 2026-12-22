/**
 * CorpoApi — the gated surface for the corpos substrate: the authored
 * megacorps, their product brands, and the per-product **mark**.
 *
 * A `Corpo` is a reference-identity (the `Material` / `Species` /
 * `Discipline` shape); a `Brand` resolves to one owning corpo, or to none
 * (the independent). A branded Stuff carries a brand `key`, the queryable
 * mark resolving to its brand and (transitively) its corpo — so every
 * product is truthfully owned. The mark is **diegetic brand-ownership**,
 * orthogonal to the `AuthoringEvent` provenance ledger.
 *
 * Thin forwarding shell: the logic lives in the hot-reloadable
 * {@link CorpoLogic} singleton at `/platform/idea/api/corpo`, reached synchronously
 * via `StuffApi.singletonSync`; it reads the warmed `CorpoCatalogue`.
 * `dest /platform/idea/api/corpo` reloads it.
 *
 * The player-facing approval vector / faction gameplay is deferred — this
 * surface is read-only canon + mark resolution.
 */

import type { ApiNeed } from './security';
import type { Stuff } from "../lib/stuff/Stuff";
import type { CorpoDescriptor } from "../platform/idea/corpo/Corpo";
import type { BrandDescriptor } from "../platform/idea/corpo/Brand";
import { StuffApi } from "./stuff";
import { TemplatePaths } from "../lib/paths";
import { HotReloadApi } from "./hot-reload";
import { CorpoLogic } from "../platform/idea/api/CorpoLogic";
import { fileURLToPath } from "url";
import { SecurityApi } from './security';

export type { CorpoDescriptor, BrandDescriptor };

const LOGIC_PATH = "/platform/idea/api/corpo";
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL("../platform/idea/api/CorpoLogic", import.meta.url)
);

/** Resolve the HMR-able CorpoLogic singleton (sync). */
function logic(): CorpoLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        "CorpoLogic"
      ) as typeof CorpoLogic | null) ?? CorpoLogic)()
  );
}

export class CorpoApi {
  /**
   * ⭐ What this Api's reads stand on — stood ONCE at boot with every Api's
   * needs (`AppBootstrap`, load-on-use W10), so no caller ever readies it.
   */
  static readonly needs: readonly ApiNeed[] = [TemplatePaths.corpoCatalogue];

  /**
   * Resolve a brand reference — a mark's path, or its word while that names
   * one mark — to its owning corpo. An independent brand (`owner === ''`)
   * and an unknown reference both resolve to `null` — the
   * legible absence of a corpo mark.
   */
  public static corpoOfBrand(brandKey: string): CorpoDescriptor | null {
    return logic().corpoOfBrand(brandKey);
  }

  /**
   * The corpo a branded Stuff is marked with (reads the mark via the
   * method contract, then resolves brand → corpo). `null` when the Stuff
   * isn't branded or the brand is independent.
   */
  public static corpoOf(obj: Stuff): CorpoDescriptor | null {
    return logic().corpoOf(obj);
  }

  /** The brand a branded Stuff is marked with, or `null`. */
  public static brandOf(obj: Stuff): BrandDescriptor | null {
    return logic().brandOf(obj);
  }


  /**
   * The authored descriptor for the mark a reference names — its path
   * (`/corpo/veshko/brands/volk`), or its word (`volk`) while that names one
   * mark (paths W5) — or `null`.
   */
  public static getBrand(brandKey: string): BrandDescriptor | null {
    return logic().getBrand(brandKey);
  }

  /** The authored descriptor for corpo `key`, or `null`. */
  public static getCorpo(corpoKey: string): CorpoDescriptor | null {
    return logic().getCorpo(corpoKey);
  }

  /**
   * A corpo's brand portfolio (the forward edge) — every brand the corpo
   * owns, resolved to descriptors. Empty for an unknown corpo or one whose
   * only brands are independent.
   */
  public static portfolioOf(corpoKey: string): BrandDescriptor[] {
    return logic().portfolioOf(corpoKey);
  }

  /**
   * A corpo's rivals (the fault-line map) — its `rivals` edge resolved to
   * corpo descriptors. Authored canon; no runtime consumer this build.
   */
  public static rivalsOf(corpoKey: string): CorpoDescriptor[] {
    return logic().rivalsOf(corpoKey);
  }

  /** Every authored corpo descriptor. */
  public static listCorpos(): CorpoDescriptor[] {
    return logic().listCorpos();
  }

  /** Every authored brand descriptor. */
  public static listBrands(): BrandDescriptor[] {
    return logic().listBrands();
  }
}

SecurityApi.decorateApiClass(CorpoApi);
