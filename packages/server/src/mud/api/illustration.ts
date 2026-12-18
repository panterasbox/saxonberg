/**
 * IllustrationApi — ⭐ **images in the engine** (go-live #5; images plan,
 * image-provenance-slate §§ 9, 11–13): the one door for what an image is
 * drawn in, what hangs on a subject, its label, and — the PM's seat's —
 * commissioning and approving drafts.
 *
 * It answers the pens (every `illustration-pen` document any pack ships)
 * and the images (every `illustration` document a pack ships or the engine
 * files), both read whole at boot as this Api's needs, because the list,
 * the default pen and what hangs on a subject are synchronous reads —
 * `Visible.getIllustration()` asks {@link IllustrationApi.hungKey} for every
 * projected thing. The commission and the spend line join it in later
 * waves.
 *
 * A thin, gated forwarding shell over `IllustrationLogic`
 * (`/platform/idea/api/illustration`), the hot-reload boundary.
 *
 * See docs/subsystems/media.md.
 */

import { fileURLToPath } from 'url';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { SecurityApi, type ApiNeed } from './security';
import { IllustrationLogic } from '../platform/idea/api/IllustrationLogic';
import type { Pen } from '../lib/media/Pen';
import type { IllustrationLabel, IllustrationSet } from '@saxonberg/types';

const LOGIC_PATH = '/platform/idea/api/illustration';
const LOGIC_CLASS_FILE = fileURLToPath(new URL('../platform/idea/api/IllustrationLogic', import.meta.url));

/** Resolve the HMR-able IllustrationLogic singleton (sync). */
function logic(): IllustrationLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(LOGIC_CLASS_FILE, 'IllustrationLogic') as
        | typeof IllustrationLogic
        | null) ?? IllustrationLogic)(),
  );
}

export class IllustrationApi {
  private constructor() {}

  /**
   * ⭐ What this Api's reads stand on — every pen and every image, stood
   * ONCE at boot with every Api's needs (and by the call gate before an
   * async static), so the logic reads them synchronously. `Visible`
   * imports this Api, so it is decorated before the boot stands needs.
   */
  static readonly needs: readonly ApiNeed[] = [() => logic().standPens(), () => logic().standImages()];

  /**
   * Every pen, retired ones included, in the order `illustrate pens` lists
   * them — public, like the label. Async so the call gate stands this Api's needs on a first call
   * even when nothing imported the Api before the boot stood the rest.
   */
  static async pens(): Promise<readonly Pen[]> {
    return logic().pens();
  }

  /**
   * `illustrate pens` as the terminal shows it: one line per pen — name,
   * attribution, what it draws — in columns, in the order of {@link pens}.
   */
  static async penListing(): Promise<readonly string[]> {
    return logic().penListing();
  }

  /**
   * ⭐ The key of the image hanging on the node at `path` — the latest
   * hanging among the images that depict it (D2) — or null. Synchronous,
   * one lookup: the projection asks it for every thing it shows.
   */
  static hungKey(path: string): string | null {
    return logic().hungKey(path);
  }

  /**
   * The line an image carries wherever it is shown — *school of Art Deco ·
   * gpt-image-2.6, 2026* — or null for a key with no record. A key is one
   * image, so its line never changes.
   */
  static lineOf(key: string): string | null {
    return logic().lineOf(key);
  }

  /**
   * ⭐ The label (slate § 3) of the subject at `path` — a row's path, which
   * is also every live instance's: with an image hung, title · attribution ·
   * medium · commissioner · statement · recipe · history · exhibited at;
   * with none, what it is shown as. Public, like every label.
   */
  static async labelOf(path: string): Promise<IllustrationLabel> {
    return logic().labelOf(path);
  }

  /** Every subject under `path`, each captioned with its image or shown as having none. */
  static async setUnder(path: string): Promise<IllustrationSet> {
    return logic().setUnder(path);
  }
}

SecurityApi.decorateApiClass(IllustrationApi);
