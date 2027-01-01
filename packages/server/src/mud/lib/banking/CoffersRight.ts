/**
 * CoffersRight — by what right money leaves a piece of ground's coffers
 * (alpha-money D5). The Compact's own, the treasury's account, are coffers too.
 *
 * A door of `BankingLogic` SAYS which right it is posting under; `clearCoffers`,
 * the one function that reads it, asks whether whoever is acting HAS it, and the
 * ledger row keeps the word ({@link CoffersRights.word}). Nothing outside that
 * logic makes one, and no door passes who is acting: that is read in one place,
 * at the act.
 */

import type { LedgerKind, PnlCategory } from "./LedgerEntry";
import type { Stuff } from "../stuff/Stuff";

/** What the engine itself may pay out of coffers, and nobody's say-so. */
export type EngineCause =
  /** A shift's wage, set aside by the hour; a piece rate, and what a house owes a worker on its book. */
  | "wage"
  /** A counter paying for what it sold or bought: its supplier, or the seller at it. */
  | "supplier"
  /** A premises' power, and what a utility pays for it. */
  | "utility"
  /** A branch ordering coin for its own drawer. */
  | "till"
  /** What a house pays for a thing it ruined. */
  | "damages"
  /** A job the house posted: its stake, its board's fee, the run beside its orders. */
  | "posted-job"
  /** ⚠ The treasury's three, until alpha-money W8 and W10 retire them. */
  | "arrival"
  | "advance"
  | "unclaimed";

export type CoffersRight =
  /** Whoever holds the ground. `ask` names what another member said yes to, where there is another. */
  | { by: "holder"; ask: string | null }
  /** The Minister of Finance, out of the treasury. */
  | { by: "minister" }
  /** The Governor of the Central Bank, taking money out of the world, from the treasury. */
  | { by: "governor" }
  /** A seat that buys, buying: for what, and the good itself where a player is selling it. */
  | { by: "seat"; duty: "stock"; good?: Stuff; priceMinor?: number }
  | { by: "engine"; cause: EngineCause };

/** What one engine cause may do: what it posts, whose code must be running, and out of whose coffers. */
interface EngineRule {
  kinds: readonly LedgerKind[];
  categories: readonly PnlCategory[];
  /** One of these modules is on the call stack. Empty: the leg itself is the fact, and the door's own gate says whose. */
  within: readonly string[];
  /** Only out of the treasury. */
  treasuryOnly?: true;
}

const CONTRACTS = "/platform/idea/api/ContractLogic#ContractLogic";
const EMPLOYMENT = "/platform/idea/api/EmploymentLogic#EmploymentLogic";

export const ENGINE_RULES: Readonly<Record<EngineCause, EngineRule>> = {
  wage: { kinds: ["wage", "withdraw", "escrow-hold"], categories: ["wages", "piecework"], within: [EMPLOYMENT] },
  supplier: { kinds: ["payment"], categories: ["terms"], within: [] },
  utility: { kinds: ["payment", "drain"], categories: ["utility"], within: [] },
  till: { kinds: ["transfer"], categories: ["float"], within: [] },
  damages: { kinds: ["wage"], categories: ["damages"], within: ["/platform/thing/Tariff"] },
  "posted-job": { kinds: ["escrow-hold"], categories: ["escrow"], within: [CONTRACTS] },
  arrival: { kinds: ["withdraw"], categories: ["arrival"], within: [CONTRACTS], treasuryOnly: true },
  advance: { kinds: ["advance"], categories: ["advance"], within: [CONTRACTS], treasuryOnly: true },
  unclaimed: {
    kinds: ["repayment"],
    categories: ["unclaimed"],
    within: [CONTRACTS, "/platform/idea/api/PlayerLogic#PlayerLogic"],
    treasuryOnly: true,
  },
};

/** What a row says of money that went out of coffers and came straight back: it needed no right. */
export const RETURNED_RIGHT = "engine:returned";

/** …and of the tax on a sale the coffers were just paid for, which takes nothing they held. */
export const SALES_TAX_RIGHT = "engine:sales-tax";
