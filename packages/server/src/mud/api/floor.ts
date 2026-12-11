/**
 * FloorApi — the Compact's legislature (floor S1, D1): bills and their
 * lifecycle, the houses' counts — and, as the build lands, certification,
 * the Prime Minister's window and the elections of the houses' Speakers.
 *
 * ⭐ **One institution, one facade.** A bill is a `bill` document the
 * legislature's register keeps (`/compact/legislature/bills/<n>`); each
 * version on the floor has one vote on the vote substrate (public, counted
 * by standing, its electorate the Compact characters); its discussion is a
 * subject (`bill-<n>`, under the law it amends or the floor). Nothing about
 * a bill is held in memory: its stage — seeking a second, on the floor,
 * lapsed, … — is derived from its versions, its events and the game clock
 * (D3, D12).
 *
 * Every act reads its actor from the execution context, never a parameter
 * (`lint:object-verbs`); a refusal and a reply alike come back as `{ ok,
 * reason, facts }`, worded by the reason's row. Who may do what is the
 * logic's answer (membership is standing, authorship is the record, the
 * seat is the office) — the views carry no validators.
 *
 * A thin forwarding shell: the logic lives in the hot-reloadable
 * {@link FloorLogic} singleton at `/platform/idea/api/floor`.
 */

import { fileURLToPath } from 'url';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { SecurityApi } from './security';
import type { Refusal } from '../lib/errors';
import type { DocumentDiffLine } from '../lib/document/Edition';
import { FloorLogic } from '../platform/idea/api/FloorLogic';

/** An act's answer: done or refused, worded by its reason row either way. */
export type FloorAnswer =
  | { ok: true; reason: string; facts: Record<string, unknown> }
  | { ok: false; reason: string; facts: Record<string, unknown> };

/** A house of the legislature by its word. */
export type HouseWord = 'Capital' | 'Labor' | 'Consumer';

/** One house's count of a bill's version on the floor, now — the figures its lines print. */
export interface HouseFigures {
  house: HouseWord;
  /** The weight behind support, and behind oppose, now (ramped), whole. */
  support: number;
  oppose: number;
  /** Each side's share of the house's total weight, a whole percent. */
  supportShare: number;
  opposeShare: number;
  /** The standing of everyone holding support or oppose (no ramp), whole. */
  present: number;
  /** The house's whole weight, whole. */
  total: number;
  /** The weight a quorum needs, whole. */
  needed: number;
  quorumMet: boolean;
  carries: boolean;
}

/** One bill as the docket lists it. */
export interface DocketBill {
  n: number;
  title: string;
  /** The name of who filed the version in question. */
  author: string;
  /** When that version was filed, in the floor's date words. */
  filed: string;
  /** Who seconded the version on the floor, by name; null while it seeks a second. */
  seconder: string | null;
  /** Each house's count, on the floor; null while it seeks a second. */
  houses: HouseFigures[] | null;
}

/** A bill that left the floor lately, and how. */
export interface RecentBill {
  n: number;
  how: 'lapsed-unseconded';
  /** For a lapse without a second: the days a bill waits for one. */
  days: number;
}

/** The docket (`bill`): the four lists. */
export interface FloorDocket {
  seeking: DocketBill[];
  floor: DocketBill[];
  awaiting: DocketBill[];
  recently: RecentBill[];
}

/** One named position on a bill: whose, and its weight (whole) in each house that weighs it. */
export interface BillPosition {
  name: string;
  weights: Array<{ house: HouseWord; weight: number }>;
}

/** A version by its number and filing date words. */
export interface BillVersionLine {
  version: number;
  filed: string;
}

/** One bill in full (`bill <n>`). */
export interface BillView {
  n: number;
  title: string;
  /** The version shown: the one on the floor, else the one seeking a second. */
  version: number;
  author: string;
  seconder: string | null;
  /** The version on the floor and the earlier ones — null for a bill of one version. */
  versions: { current: BillVersionLine; earlier: BillVersionLine[] } | null;
  /** The version's text, line by line. */
  text: string[];
  /** The law it amends, by title — null for a new law (no diff). */
  against: string | null;
  diff: DocumentDiffLine[];
  /** Each house's count, on the floor; null while it seeks a second. */
  houses: HouseFigures[] | null;
  supporting: BillPosition[];
  opposing: BillPosition[];
  /** The leaf its discussion is named by (`forum bill-12`). */
  discussion: string;
}

const LOGIC_PATH = '/platform/idea/api/floor';
const LOGIC_CLASS_FILE = fileURLToPath(new URL('../platform/idea/api/FloorLogic', import.meta.url));

/** Resolve the HMR-able FloorLogic singleton (sync). */
function logic(): FloorLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(LOGIC_CLASS_FILE, 'FloorLogic') as typeof FloorLogic | null) ??
        FloorLogic)(),
  );
}

export class FloorApi {
  /** The docket: seeking a second · on the floor (each house's count) · awaiting the PM · recently. Public. */
  public static docket(): Promise<FloorDocket> {
    return logic().docket();
  }

  /** One bill by the number typed — its text, its diff, each house's count, the positions by name. Public. */
  public static bill(which: string): Promise<BillView | Refusal> {
    return logic().bill(which);
  }

  /**
   * Draft a bill: a private `law` document in the actor's home
   * (`/home/<you>/bills/<name>`), a copy of the law `amends` names (by its
   * leaf), or a new law's skeleton. They write its text as any document.
   */
  public static draft(title: string, amends?: string): Promise<FloorAnswer> {
    return logic().draft(title, amends);
  }

  /**
   * File a draft (its author, as their Compact character): its text is
   * frozen into a bill seeking a second — or, for a draft made by `amend`,
   * into that bill's next version.
   */
  public static file(draft: string): Promise<FloorAnswer> {
    return logic().file(draft);
  }

  /** Second a bill: puts its version seeking a second on the floor. Another account's Compact character, with some standing. */
  public static second(which: string): Promise<FloorAnswer> {
    return logic().second(which);
  }

  /** Hold a position on a bill on the floor — support or oppose, in every house at once. */
  public static hold(which: string, side: 'support' | 'oppose'): Promise<FloorAnswer> {
    return logic().hold(which, side);
  }

  /** Drop the actor's position on a bill on the floor. */
  public static drop(which: string): Promise<FloorAnswer> {
    return logic().drop(which);
  }

  /** A new draft from a bill on the floor, to be filed beside it as its next version (G9). */
  public static amend(which: string): Promise<FloorAnswer> {
    return logic().amend(which);
  }
}

SecurityApi.decorateApiClass(FloorApi);
