/**
 * check-world-reads — ⭐ **every elevation is a reviewed change**
 * (privacy-holes D4).
 *
 * `AccessApi.asWorld(system, read)` runs a read as the named system, so a
 * gated read inside it admits the engine's machinery when no owner of the
 * data is acting. It is the one door the logic tier has for that, and a
 * door that is cheap to walk through is how a private read quietly becomes
 * a public one. So every call site is counted against a ceiling: a new one
 * fails here until its wave raises the ceiling and says why (the closure is
 * the read and nothing else; what leaves it is a derived fact, never the
 * rows).
 *
 * Counted: every call expression `AccessApi.asWorld(…)` in the kernel and
 * in every pack `src/` (tests excluded — a test may elevate freely).
 *
 * Census, then ratchet: the ceiling may fall and may only rise with a
 * reviewed site.
 *
 *   tsx scripts/check-world-reads.ts --lint     # CI gate
 *   tsx scripts/check-world-reads.ts --report   # the roster
 */

import { join, relative } from "path";
import ts from "typescript";
import { MUD, mudSourceFiles, parseTs, ratchet } from "./pack-roots";

const REPO_ROOT = join(MUD, "../../../..");

/** `AccessApi.asWorld(` call sites — opened at 0 (privacy-holes W0). */
export const WORLD_READS_CEILING = 13; // species: +1 (12 -> 13), owner ruling 2026-12-16 — RecognitionLogic.bandOf reads the VIEWER's natural-history band inside a line someone else caused; the closure is that one read and only the band leaves (as LocomotionLogic.waterBand). // floor bodies W11: +1 (11 -> 12) — see the line below. floor W1: floor W1: −1, re-pinned — the conviction tally and the Compact lock read as the world no more (the store is deleted; the lock asks VoteApi.holdsOpenPosition), and the house roll reads once (StandingApi.rollOf, was InfluenceApi.rollOf). privacy-holes W1: +1 — ContractLogic.appendToPapers reads the paper it appends to (an append lands inside another party's command; what leaves is the prior lines, written straight back).
// privacy-holes W4: +7 (1 -> 8) — the reads of D6/D7 the world makes inside someone else's command, each a derived fact: EmploymentLogic.operatingAccountOf (has the house any ledger rows), ContractLogic.completedTermsOf (the borrower's purchase count), ContractLogic.recoverNote and PlayerLogic.escheat (an absent member's balance figure), CompactLogic.compactLockOf (has the account's character open stakes), ConvictionLogic.weightOf (each holder's standing scalar in a tally or a quorum — one site for both), TestHarnessLogic.stageStandingHistory (a past player's reception count).
// privacy-holes W5: +2 (8 -> 10) — the competence band reads a mechanic takes of ANOTHER body, which `privacy.competence` would otherwise refuse: CombatLogic.snapshotBandsImpl (every combatant's band, used in the contest), EmploymentLogic.workingBand (one read for the tariff's fulfilling hand and an organization's applicant — a thing and a mixin, which cannot elevate themselves, so they ask EmploymentApi; the plan's two reads folded into one, so +2 not +3). Caller audit: workingBand's only callers are Tariff.washPlan and Organization.requirementRefusal (its Api gate admits nothing else); snapshotBandsImpl's only caller is the fight's open.
// privacy-holes test:near: +1 (10 -> 11) — LocomotionLogic.waterBand: a body's own swimming and diving bands, which its float, stroke and tread run on (D87). Without it a private player warmed inside someone else's act (led, pushed, a tick a stranger started) was silently floored to untrained — privacy changing physics. Caller audit: LocomotionApi.waterBand's gate (FromMixin Respiration + where the body named is the caller) admits only a body's own RespirationMixin; its one caller is Respiration.warmWaterBands; what leaves is the band, kept on the body.
// floor bodies W11: +1 (11 -> 12) — FloorLogic.asWorld (bodies D152, D180). Owner ruling 2026-12-12: one audited site; its closures read only the body's own bills, elections, laws and room; the person's right to read is asked once at every public read before anything is returned (`FloorLogic.readRefusal`, and the act's admission for the acts). A wake (no actor) walks the books through it without asking; the floor source reads a body's scopes per viewer (D178), never sharing a private body's read.
// privacy-holes audit: +1 (11 -> 12) — ConsumerLogic.standingOfImpl reads the subject's renown scalar as the world (D98): `privacy.standing` and `privacy.renown` are separate choices, and standing's input must not refuse a reader the subject shows standing to. Caller audit: standingOfImpl's only caller is ConsumerLogic.standingOf, which asks `requireShown(subject, 'standing')` first; its caller is StandingApi.standingOf (ConsumerApi and InfluenceApi folded in, capital-faucet review — the same gate runs) and ConvictionLogic.weightOf's existing world read; what leaves is one number, multiplied into the standing.

function census(): string[] {
  const rows: string[] = [];
  for (const { file } of mudSourceFiles()) {
    if (file.includes("__tests__")) continue;
    const sf = parseTs(file);
    const visit = (node: ts.Node): void => {
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === "asWorld" &&
        ts.isIdentifier(node.expression.expression) &&
        node.expression.expression.text === "AccessApi"
      ) {
        const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
        rows.push(`${relative(REPO_ROOT, file)}:${line}`);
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
    console.log(`${rows.length} world read(s)`);
    for (const r of rows) console.log(`  ${r}`);
    return;
  }
  const ok = ratchet(
    "lint:world-reads",
    "AccessApi.asWorld call sites",
    rows.length,
    WORLD_READS_CEILING,
    rows,
    "Each elevation is a reviewed change: the closure must be the read and nothing else, and " +
      "only a derived fact may leave it. Raise WORLD_READS_CEILING with the site named in the wave.",
  );
  if (!ok) process.exit(1);
}

if (process.argv[1] && /check-world-reads\.ts$/.test(process.argv[1])) {
  main();
}
