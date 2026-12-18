/**
 * IllustrationApi — ⭐ **images in the engine** (go-live #5; images plan,
 * image-provenance-slate §§ 9, 11–13): the one door for what an image is
 * drawn in, what hangs on a subject, its label, and — the PM's seat's —
 * commissioning and approving drafts.
 *
 * Today (W0) it answers the pens: every `illustration-pen` document any
 * pack ships, read whole at boot as this Api's need, because the list and
 * the default pen are synchronous reads. The record, the label, the
 * commission and the spend line join it in later waves.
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
   * ⭐ What this Api's reads stand on — every pen, stood ONCE at boot with
   * every Api's needs (and by the call gate before an async static), so
   * the logic reads them synchronously.
   */
  static readonly needs: readonly ApiNeed[] = [() => logic().standPens()];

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
}

SecurityApi.decorateApiClass(IllustrationApi);
