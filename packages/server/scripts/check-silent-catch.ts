/**
 * check-silent-catch — ⭐ **a catch that says nothing is a refusal nobody
 * hears** (failure-model D7; the catch half of the silent-write census).
 *
 * Counts every `catch` clause in the kernel and every pack `source/` (tests
 * excluded) whose block does none of:
 *  - `throw` (rethrow, or throw something truer);
 *  - report it — `reportFailure`, `DiagnosticApi.record`, `.refuse(`;
 *  - answer a refusal — an `ok: false` or a `Refusal`;
 *  - say why it may be silent — a `@quiet <why>` comment in the block (a
 *    deliberate skip: *generator already complete*, *best-effort push*).
 *
 * Census, then ratchet: today's count is the ceiling; it may fall and may
 * never rise.
 *
 *   tsx scripts/check-silent-catch.ts --lint     # CI gate
 *   tsx scripts/check-silent-catch.ts --report   # the roster
 */

import { join, relative } from "path";
import ts from "typescript";
import { MUD, mudSourceFiles, parseTs, ratchet } from "./pack-roots";

const REPO_ROOT = join(MUD, "../../../..");

/** Silent catches — measured 2026-11-18 (failure-model W4). */
export const SILENT_CATCH_CEILING = 939; // lazy-places W-B2: −3, a board asks no far terminal, and the town's commons say when one will not stand. // lazy-places W-B1: −2, the grid and the forage walk ask a way for its far side without a throw to swallow. // pack-folders −4 and lazy-places −2 together; lazy-places W-A2: −1, re-pinned — a kept door stands its far side instead of catching one that does not. // lazy-places W-A1: −1, re-pinned — a way installed from a row compares paths instead of catching a far side that is not loaded. // master merge (religion, !945): this branch's 1 and religion's 1 under 952, measured. // religion merge (sweep-2, 2026-12-30): master 952 − religion 1, measured. // master merge (sweep-2, !937): −1, this branch's: `QuantityApi.measureOf` answers null instead of catching. // sweep-2 review: −1 (a leaving wage that fails is thrown to whoever ended the job, D206). // sweep-2 W9: −1 (the doneness gauge kept a dial reader of its own). // sweep-2 W7: −2, re-pinned — the active-member count says why it falls back (`@quiet`), and the presence country read lost its catch with its walk. // sweep-2 W6c: −1, re-pinned — a player's place that will not stand is told, not swallowed (#373). // master merge (cms, 2026-12-23): master 960 (cms W1 −2) − sanitation W3 2 = 958, measured. // cms W1: −2, re-pinned — `edit` and `cp` (content) word a thrown Refusal (a token's bounds, a stale version) by its row instead of catching every failure into a message. // sanitation W3: −2, re-pinned — the water fixture's premises and supply resolution moved to `SuppliedMixin` and its dial catches say why (`@quiet`). // master merge (standing !890, species !889, 2026-12-18): master 964 − paths W1 2 = 962, measured. // paths W1: −2, the blueprint cache's reap loop went with the cache (measured and pinned at W0). // master merge (species !889): base 984, standing −4, species −3, money sweep −13 → 964. // standing W1: −4, re-pinned — the consumer and labor logics' setting and band readers retired with their aggregates (one ledger for three chambers). // master merge (money sweep !887): base 984, species −3, money sweep −13 → 968, measured. // money-sweep finalize: −1, re-pinned — the counter buying from a seller maps only a refusal to "the house cannot pay" (a defect propagates). // money-sweep W5: −2, re-pinned — the ferry fare and the supplier-terms payment no longer swallow a failure (a refusal is worded or written as arrears, a defect propagates). // money-sweep W4: −8, re-pinned — the credential-then-cash ladders (settleSale, PricedOffer, the TPA fare, the lot sale) became one `settle … any`, and a refusal passes through while a defect propagates. // money-sweep W3: −1, re-pinned — the deposit controller words a thrown Refusal by its row instead of catching every failure into its own line. money-sweep W1: −1, re-pinned — the coin's plural-form catch went with `describeDenomination`. // species code-complete: −3, re-pinned (game code) — the five tolerant sentience reads retired for `isPerson()` (D5: mixin.ts innate read, Hazard, Metabolic, Vitals, CombatLogic.safeIsSentient) and the wiki subject index's warm now rejects to a reporting `.catch`; +2 new (RecognitionLogic.readFamiliarAfter's unset-setting default, bandOf's refused-band floor). // floor × audience-writes merge: both builds' cuts (floor −10, audience-writes W2 −1 — renown's group scope reads memory), re-pinned. // floor W2: −10, re-pinned — the Subject/Board/Channel records, their managed backing groups and the pack subject writer retired (a subject is a document). // floor W1: −1, re-pinned — the conviction store (ConvictionLogic) is deleted. privacy-holes test:near: −1, re-pinned — Respiration.warmWaterBands rethrows anything but a cold discipline dictionary (a refusal no longer floors a swimmer). privacy-holes W1: −1, re-pinned — Store.allClaims rethrows a closed book's Refusal instead of answering empty. power-utility W4: −2, re-pinned — the street-lighting money leg (its affordability read and its refused appropriation) is retired. power-utility W3: −2, re-pinned — the grid's compile problems and no-clock reads say why (`@quiet`), and the ledger's name and utility reads stopped catching. // sleep × moderation-go-live merge: −1, re-pinned. moderation-go-live × cast-in-winter merge: both builds' cuts (W2 −1, cast-in-winter −2), re-pinned at the measured count. moderation-go-live W2: −1, re-pinned (the catalog-emote dispatch now words a thrown Refusal instead of swallowing it into unknown-verb). master merge (tropes W4 −1) re-pinned at the measured count; front-page-sources × agent-taxonomy merge: both builds' cuts (−1, −2). agent-taxonomy W2: −2, re-pinned (the clone verb now words a thrown Refusal instead of swallowing it into a message). front-page-sources W3: −1. persistence-model (after the master merge): −6, re-pinned — this build's retirements (the keyless hydration sources, the ice sheet's and plant's records, the hull book's capture, the offstage move). naming overhaul master merge: master (matter-model-overlaps) at 1017, less B3a's −1 deleted online-provider resolve. matter-model-overlaps pre-merge audit: −2, re-pinned — the Ship and Building `bareWearPerDay` cold-cache readers went to the one default on `Faced`. matter-model-overlaps W4: −1. W3: −2. master merge (navigation-server, call-security-performance): +6. failure-model drive: −1. Was 1017 at W4. · pack-folders: −4, re-pinned — the installer's walk and its mixin read, the offline views' list and the dorm's themes no longer take a file they cannot read for none. // master merge (religion, !945): this branch's 1 and religion's 1 under 952, measured. // religion merge (sweep-2, 2026-12-30): master 952 − religion 1, measured. // master merge (sweep-2, !937): −1, this branch's: `QuantityApi.measureOf` answers null instead of catching. // sweep-2 review: −1 (a leaving wage that fails is thrown to whoever ended the job, D206). // sweep-2 W9: −1 (the doneness gauge kept a dial reader of its own). // sweep-2 W7: −2, re-pinned — the active-member count says why it falls back (`@quiet`), and the presence country read lost its catch with its walk. // sweep-2 W6c: −1, re-pinned — a player's place that will not stand is told, not swallowed (#373). // master merge (cms, 2026-12-23): master 960 (cms W1 −2) − sanitation W3 2 = 958, measured. // cms W1: −2, re-pinned — `edit` and `cp` (content) word a thrown Refusal (a token's bounds, a stale version) by its row instead of catching every failure into a message. // sanitation W3: −2, re-pinned — the water fixture's premises and supply resolution moved to `SuppliedMixin` and its dial catches say why (`@quiet`). // master merge (standing !890, species !889, 2026-12-18): master 964 − paths W1 2 = 962, measured. // paths W1: −2, the blueprint cache's reap loop went with the cache (measured and pinned at W0). // master merge (species !889): base 984, standing −4, species −3, money sweep −13 → 964. // standing W1: −4, re-pinned — the consumer and labor logics' setting and band readers retired with their aggregates (one ledger for three chambers). // master merge (money sweep !887): base 984, species −3, money sweep −13 → 968, measured. // money-sweep finalize: −1, re-pinned — the counter buying from a seller maps only a refusal to "the house cannot pay" (a defect propagates). // money-sweep W5: −2, re-pinned — the ferry fare and the supplier-terms payment no longer swallow a failure (a refusal is worded or written as arrears, a defect propagates). // money-sweep W4: −8, re-pinned — the credential-then-cash ladders (settleSale, PricedOffer, the TPA fare, the lot sale) became one `settle … any`, and a refusal passes through while a defect propagates. // money-sweep W3: −1, re-pinned — the deposit controller words a thrown Refusal by its row instead of catching every failure into its own line. money-sweep W1: −1, re-pinned — the coin's plural-form catch went with `describeDenomination`. // species code-complete: −3, re-pinned (game code) — the five tolerant sentience reads retired for `isPerson()` (D5: mixin.ts innate read, Hazard, Metabolic, Vitals, CombatLogic.safeIsSentient) and the wiki subject index's warm now rejects to a reporting `.catch`; +2 new (RecognitionLogic.readFamiliarAfter's unset-setting default, bandOf's refused-band floor). // floor × audience-writes merge: both builds' cuts (floor −10, audience-writes W2 −1 — renown's group scope reads memory), re-pinned. // floor W2: −10, re-pinned — the Subject/Board/Channel records, their managed backing groups and the pack subject writer retired (a subject is a document). // floor W1: −1, re-pinned — the conviction store (ConvictionLogic) is deleted. privacy-holes test:near: −1, re-pinned — Respiration.warmWaterBands rethrows anything but a cold discipline dictionary (a refusal no longer floors a swimmer). privacy-holes W1: −1, re-pinned — Store.allClaims rethrows a closed book's Refusal instead of answering empty. power-utility W4: −2, re-pinned — the street-lighting money leg (its affordability read and its refused appropriation) is retired. power-utility W3: −2, re-pinned — the grid's compile problems and no-clock reads say why (`@quiet`), and the ledger's name and utility reads stopped catching. // sleep × moderation-go-live merge: −1, re-pinned. moderation-go-live × cast-in-winter merge: both builds' cuts (W2 −1, cast-in-winter −2), re-pinned at the measured count. moderation-go-live W2: −1, re-pinned (the catalog-emote dispatch now words a thrown Refusal instead of swallowing it into unknown-verb). master merge (tropes W4 −1) re-pinned at the measured count; front-page-sources × agent-taxonomy merge: both builds' cuts (−1, −2). agent-taxonomy W2: −2, re-pinned (the clone verb now words a thrown Refusal instead of swallowing it into a message). front-page-sources W3: −1. persistence-model (after the master merge): −6, re-pinned — this build's retirements (the keyless hydration sources, the ice sheet's and plant's records, the hull book's capture, the offstage move). naming overhaul master merge: master (matter-model-overlaps) at 1017, less B3a's −1 deleted online-provider resolve. matter-model-overlaps pre-merge audit: −2, re-pinned — the Ship and Building `bareWearPerDay` cold-cache readers went to the one default on `Faced`. matter-model-overlaps W4: −1. W3: −2. master merge (navigation-server, call-security-performance): +6. failure-model drive: −1. Was 1017 at W4.

/** What makes a catch block speak. */
const SPEAKS = [
  /\bthrow\b/,
  /\breportFailure\(/,
  /DiagnosticApi\.record\(/,
  /\.refuse\(/,
  /\bok:\s*false\b/,
  /\bRefusal\b/,
  /@quiet\b/,
];

function census(): string[] {
  const rows: string[] = [];
  for (const { file } of mudSourceFiles()) {
    if (file.includes("__tests__")) continue;
    const sf = parseTs(file);
    const text = sf.getFullText();
    const visit = (node: ts.Node): void => {
      if (ts.isCatchClause(node)) {
        const body = text.slice(node.block.getFullStart(), node.block.getEnd());
        if (!SPEAKS.some((re) => re.test(body))) {
          const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
          rows.push(`${relative(REPO_ROOT, file)}:${line}`);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  return rows;
}

function main(): void {
  const mode = process.argv.find((a) => a.startsWith("--")) ?? "--lint";
  const rows = census();
  if (mode === "--report") {
    console.log(`${rows.length} silent catch(es)`);
    for (const r of rows) console.log(`  ${r}`);
    return;
  }
  const ok = ratchet(
    "lint:silent-catch",
    "silent catches",
    rows.length,
    SILENT_CATCH_CEILING,
    rows.slice(-40),
    "Rethrow it, report it (CommandApi.reportFailure / DiagnosticApi.record), answer a refusal, " +
      "or — if silence is right — say why in a `// @quiet <why>` comment in the block.",
  );
  if (!ok) process.exit(1);
}

if (process.argv[1] && /check-silent-catch\.ts$/.test(process.argv[1])) {
  main();
}
