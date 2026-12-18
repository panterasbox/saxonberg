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
import PenCatalogue from '../platform/idea/catalogue/PenCatalogue';
import IllustrationCatalogue from '../platform/idea/catalogue/IllustrationCatalogue';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import { CallSecurity } from '../lib/security/decorators';
import type { Pen } from '../lib/media/Pen';
import type { AnyActRefusal } from '../lib/craft/ActPlan';
import type { IllustrationLabel, IllustrationSet, IllustrationSpend } from '@saxonberg/types';

/** What a commission may say beside its subject; each absent → the default. */
export interface CommissionOptions {
  /** The pen's key (`--pen poster`); absent → the subject's default pen (D10). */
  pen?: string;
  /** How many drafts, 1–4; absent → 1. */
  count?: number;
  /** Why this pen for this subject, for this image's label; absent → the pen's. */
  statement?: string;
}

/** A commission begun — its draft numbers and the line said at once — or refused. */
export type CommissionAnswer = { ok: true; drafts: number[]; lines: string[] } | AnyActRefusal;

/** A draft hung — the line said — or refused. */
export type ApproveAnswer = { ok: true; lines: string[] } | AnyActRefusal;

/** The budget line, or a `--since` that is not a day. */
export type SpendAnswer = { ok: true; spend: IllustrationSpend } | AnyActRefusal;

/**
 * ⚠ Who may ask to commission or approve: the two verbs' controllers, and
 * the MCP's REST routes (`backend/IllustrationRoutes`, D15) — a call made by
 * the boundary itself, directly under the root `runAsSessionPlayer`
 * plants. Who may DO it is the logic's, at the act.
 */
const COMMISSIONERS = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/cmd/author/illustrate/IllustrateCommissionController'),
  SecurityPolicies.FromModule('/platform/idea/cmd/author/illustrate/IllustrateApproveController'),
  SecurityPolicies.NetworkBoundary,
);

const LOGIC_PATH = '/platform/idea/api/illustration';
/** The two catalogues this Api's reads stand on — rowless, reached by their paths (the logic's own). */
const PEN_CATALOGUE = '/platform/idea/catalogue/PenCatalogue';
const IMAGE_CATALOGUE = '/platform/idea/catalogue/IllustrationCatalogue';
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
  static readonly needs: readonly ApiNeed[] = [
    // ⚠ The catalogues themselves, not a gated logic method: the boot stands
    // needs from outside this class (`StuffApi.ready`), so a method gated to
    // this Api refuses it and the world does not start (the images drive).
    () => StuffApi.singletonSync(PEN_CATALOGUE, () => new PenCatalogue()).ensureAll(),
    () => StuffApi.singletonSync(IMAGE_CATALOGUE, () => new IllustrationCatalogue()).ensureAll(),
  ];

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
   * gpt-image-2.6, 2026* — with the node it `depicts` (so a site that knows
   * only the key, a wiki image, can open its card), or null for a key with
   * no record. A key is one image, so its line never changes.
   */
  static lineOf(key: string): { line: string; depicts: string } | null {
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

  /**
   * ⭐ Commission drafts of the subject at `path` (images plan D6–D12):
   * filed at once as being drawn, drawn in the background, the commissioner
   * told when they are ready or failed. **No actor argument** — whoever is
   * acting is derived from the act, and asked, at the act, to hold the Prime
   * Minister's seat (D16). The subject answers what it is drawn from
   * (`illustrationSubject()`); a role or a player answers why not.
   */
  @CallSecurity(COMMISSIONERS)
  static async commission(path: string, opts: CommissionOptions = {}): Promise<CommissionAnswer> {
    return logic().commission(path, opts);
  }

  /**
   * ⭐ Hang draft `draft` on the subject at `path`: it is what everyone sees
   * of it at once, and the image it replaced moves into its history. The
   * seat is asked as for {@link commission}. Records an authoring event for
   * whoever hung it (G9).
   */
  @CallSecurity(COMMISSIONERS)
  static async approve(path: string, draft: number): Promise<ApproveAnswer> {
    return logic().approve(path, draft);
  }

  /**
   * The image budget line — public, the state's books: in all and this
   * month, or since a day (`YYYY-MM-DD`), and by pen.
   */
  static async spend(since?: string): Promise<SpendAnswer> {
    return logic().spend(since);
  }
}

SecurityApi.decorateApiClass(IllustrationApi);
