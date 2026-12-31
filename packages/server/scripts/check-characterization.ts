/**
 * check-characterization — ⭐⭐ **only a trope characterizes** (tropes D24).
 *
 * Who a character IS — a trait, the regard others hold them in, their
 * renown — changes in exactly one place: the trope matcher
 * (`NarrativeLogic`), reading a row a roster pack ships. A number written
 * into code beside an act decides in the kernel what is generous or cruel;
 * this gate makes that unwriteable. Counts, across the kernel and every
 * pack `src/` (tests excluded), by the TypeScript AST:
 *
 *   - `.imprintFromTrope(` outside `NarrativeLogic` — ceiling 0;
 *   - `RenownApi.append(` outside `NarrativeLogic` / `RenownLogic` /
 *     `TestHarnessLogic` — ceiling 0;
 *   - `.adjustRegard(` / `.setRegard(` outside `NarrativeLogic` and the
 *     belief store itself — ceiling 2, the two NAMED residuals (D27);
 *   - files calling `NarrativeApi.occurred(` — the NON-durable beat seats
 *     (a kept animal, a listener's memory, the blood bank; since sanitation
 *     W6 the dirt, the hands and an illness's source; since W7 a shift's
 *     end; since food-and-drink a person's meal) — ceiling 8;
 *     every durable beat arrives as its own saved row (`recorded`), and
 *     build 2's incident memory retires these;
 *   - and, as data, `verb: regard` dialogue effects in content rows —
 *     ceiling 15 (the lounge's 14 and Katie's 1, untouched until the cast's
 *     motives, tropes build 2; was 16 — the lounge lost one with Dave's
 *     dialogue in the agents pass, re-pinned at the master merge).
 *
 * A ceiling may fall; it never rises without a caller audit
 * (docs/lint-family.md § ratchet lesson 4).
 *
 *   tsx scripts/check-characterization.ts --lint
 */
import { readFileSync } from 'fs';
import { join, relative } from 'path';
import ts from 'typescript';
import { CONTENT, MUD, mudSourceFiles, parseTs, ratchet, walkYamlFiles } from './pack-roots';

const REPO_ROOT = join(MUD, '../../../..');

export const TRAIT_WRITE_CEILING = 0;
export const RENOWN_WRITE_CEILING = 0;
/**
 * The two named regard residuals, and the build that retires each:
 *   - lib/npc/DialogueConversation.ts — the `regard` dialogue effect (the
 *     lounge cast and Katie) → tropes build 2, the cast's motives;
 *   - lib/husbandry/Bonded.ts — the hand-fed bond (the bond IS regard ×
 *     handling; mechanics, not a reading) → stays.
 */
export const REGARD_WRITE_CEILING = 2;
export const REGARD_EFFECT_ROW_CEILING = 13; // master merge (sanitation !918, 2026-12-24): 13, measured — culture-language W8's cast restart took 15 → 13 (the old four rows went; Tolla carries one regard effect); sanitation left the count at master's 15 and added none.
/**
 * The non-durable beat seats → tropes build 2. ⚠ Raised 3 → 6 by sanitation
 * W6 (D17), by this caller audit — every file that calls
 * `NarrativeApi.occurred`, and why each is the one place the beat's facts
 * live at that moment:
 *   - lib/husbandry/Bonded.ts — a kept animal's care (`provide`);
 *   - lib/belief/BeliefStore.ts — a listener's memory (`tell`, asserted);
 *   - lib/commerce/DonationBank.ts — the blood gift (`give`);
 *   - lib/cleanliness/Soilable.ts — the dirt remembers who left it (`leftBy`):
 *     `soil` when the next body in finds it past the place's norm, `tidy`
 *     when somebody else cleans it;
 *   - lib/cleanliness/Hygiene.ts — hands carrying their own restroom dirt out
 *     of a restroom, seen (`soil`, what: hands), and shoes on or off where a
 *     house rule speaks of them (`entered-shod`, `entered-unshod`): the body
 *     at the door is where both facts are, and the file was a seat already;
 *   - lib/vitals/Vitals.ts — an infection that remembers whose hands carried
 *     it, at symptom onset (`trace`);
 *   - lib/employment/Employed.ts — ⚠ raised 6 → 7 by sanitation W7 (D21): a
 *     shift judged at its end (`judgeShift`, `soil`/`tidy` with `duty:
 *     shift`). The holder is the one object holding the shift's transient
 *     tally, the seat's `keeps` and the employer; its only caller is the
 *     employment engine (`EmploymentLogic`, at `clock off` and at a rostered
 *     hand's shift end in the roster tick).
 *   - lib/metabolism/Dining.ts — ⚠ raised 7 → 8 by food-and-drink W16 (D64,
 *     agreed with the plan): a meal finished (`share-meal`, `finish-plate`,
 *     `provide`) or a mouthful taken from a hand (`provide`). The eater's body
 *     is the one object holding eater, cook, company and giver at that moment;
 *     its callers are its own meal's end and its own answer to an offer.
 * None is a controller, an Api or a pack.
 */
export const NON_DURABLE_SEAT_CEILING = 8;

const MATCHER = 'packages/server/src/mud/platform/idea/api/NarrativeLogic.ts';
const RENOWN_OWNERS = new Set([
  MATCHER,
  'packages/server/src/mud/platform/idea/api/RenownLogic.ts',
  'packages/server/src/mud/platform/idea/api/TestHarnessLogic.ts',
]);
const REGARD_OWNERS = new Set([MATCHER, 'packages/server/src/mud/lib/belief/BeliefStore.ts']);

interface Site {
  rel: string;
  line: number;
  what: string;
}

const seatFiles = new Set<string>();

function census(): { traits: Site[]; renown: Site[]; regard: Site[] } {
  const traits: Site[] = [];
  const renown: Site[] = [];
  const regard: Site[] = [];
  for (const { file } of mudSourceFiles()) {
    const rel = relative(REPO_ROOT, file);
    const sf = parseTs(file);
    const visit = (node: ts.Node): void => {
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
        const name = node.expression.name.text;
        const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
        if (name === 'imprintFromTrope' && rel !== MATCHER) traits.push({ rel, line, what: name });
        if (
          name === 'append' &&
          ts.isIdentifier(node.expression.expression) &&
          node.expression.expression.text === 'RenownApi' &&
          !RENOWN_OWNERS.has(rel)
        ) {
          renown.push({ rel, line, what: 'RenownApi.append' });
        }
        if (
          name === 'occurred' &&
          ts.isIdentifier(node.expression.expression) &&
          node.expression.expression.text === 'NarrativeApi'
        ) {
          seatFiles.add(rel);
        }
        if ((name === 'adjustRegard' || name === 'setRegard') && !REGARD_OWNERS.has(rel)) {
          regard.push({ rel, line, what: name });
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  return { traits, renown, regard };
}

/** `verb: regard` effects in content rows — the authored residual. */
function regardRows(): Site[] {
  const out: Site[] = [];
  for (const file of walkYamlFiles(CONTENT)) {
    const text = readFileSync(file, 'utf8');
    text.split('\n').forEach((line, i) => {
      if (/verb:\s*regard\b/.test(line)) out.push({ rel: relative(REPO_ROOT, file), line: i + 1, what: 'verb: regard' });
    });
  }
  return out;
}

const fmt = (s: Site): string => `${s.rel}:${s.line}  ${s.what}`;
const ADVICE =
  '⭐ Only a trope characterizes: write the reading as a `trope` row a roster pack ships\n' +
  '  (docs/subsystems/narrative.md), and hand the matcher the beat — never a number in code.';

const { traits, renown, regard } = census();
const rows = regardRows();
const ok = [
  ratchet('check-characterization', 'trait writes outside the matcher', traits.length, TRAIT_WRITE_CEILING, traits.map(fmt), ADVICE),
  ratchet('check-characterization', 'renown writes outside the matcher and renown', renown.length, RENOWN_WRITE_CEILING, renown.map(fmt), ADVICE),
  ratchet('check-characterization', 'regard writes outside the matcher (the named residuals)', regard.length, REGARD_WRITE_CEILING, regard.map(fmt), ADVICE),
  ratchet('check-characterization', 'non-durable beat seats (files calling NarrativeApi.occurred)', seatFiles.size, NON_DURABLE_SEAT_CEILING, [...seatFiles].sort(),
    '⭐ A durable beat arrives as its saved row (`BeatSource` + `afterSave` → `NarrativeApi.recorded`); give a new beat a ledger.'),
  ratchet('check-characterization', '`verb: regard` dialogue effects in content', rows.length, REGARD_EFFECT_ROW_CEILING, rows.map(fmt),
    "⭐ A dialogue choice ASSERTS a beat (`{ verb: assert, beat: honor, degree: plain }`); the roster's tropes read it."),
].every(Boolean);
if (!ok) process.exit(1);
