/**
 * ⭐⭐ The floor's words, pinned (bodies plan W9 step 1): every one of the
 * floor's reason rows (`reasons/floor/**`), rendered with the Compact's
 * facts and compared, byte for byte, to a stored text
 * (`floor-rows.golden.txt`). The bodies extraction moves the houses' and
 * seats' names out of the rows' templates and into their facts
 * (`{{ house }} House` → `{{ houseName }}`, `Speaker` → `{{ seat }}`, …);
 * this census is what proves the Compact's every line is unchanged by it.
 *
 * ⭐ The facts are one table, by fact NAME, holding the Compact's values —
 * the names the extraction gives a house and its seats included. Each row
 * is rendered with only the facts it declares, so a template that names a
 * fact its row does not declare fails the parse, and a row that stops
 * declaring a name it prints renders differently and fails the compare.
 *
 * Each row renders in several variants so its branches are pinned: every
 * fact given · only the required ones · every number zero · and each value
 * of a fact that selects a branch (`how`, `side`, `stage`).
 *
 * To re-record after an approved change of words (never to make a drift
 * pass): `FLOOR_GOLDEN_WRITE=1 pnpm -C packages/server exec vitest run
 * src/mud/platform/idea/api/__tests__/FloorRows.golden.test.ts`.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { readFileSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';
import ReasonCatalogue from '../../catalogue/ReasonCatalogue';
import { Mml } from '../../../../api/mml';
import { makeStuff } from '../../../../lib/security/__tests__/test-setup';
import { shippedDocuments } from '../../../../../../scripts/pack-roots';

const ROOT = '/platform/reasons/floor/';
const GOLDEN = fileURLToPath(new URL('./floor-rows.golden.txt', import.meta.url));

/** The Compact's facts, by name — a house is the Capital House, its seat the Speaker's. */
const TEXT: Readonly<Record<string, string>> = {
  // The house and its seat, as the Compact names them.
  house: 'Capital',
  houseName: 'Capital House',
  seat: 'Speaker',
  seatName: 'Speaker of the Capital House',
  seats: 'Speakers',
  executive: 'Prime Minister',
  attester: 'Clerk of the Courts',
  houseCount: 'three',
  keys: 'capital, labor and consumer',
  body: 'legislature',
  // Everything else a line prints. A date is a `<when>`'s words, the civic
  // form (front-page D4) — the rows do not see the instant.
  n: '12',
  name: 'Wren',
  names: 'Wren, Ash',
  author: 'Wren',
  seconder: 'Ash',
  speaker: 'Wren',
  clerk: 'Rowan',
  title: 'Publish every tally',
  reason: 'a recusal',
  statement: "I'll publish every count the day it's certified.",
  at: 'Thu Jan 7, 6:00 PM',
  until: 'Tue Jan 12, 6:00 PM',
  deadline: 'Sun Jan 10, 6:00 PM',
  certifies: 'Sun Jan 10, 6:00 PM',
  filed: 'Sat Jan 2, 9:15 AM',
  since: 'Sun Jan 3, 11:40 AM',
  seated: 'Fri Jan 8, 6:00 PM',
  closed: 'Mon Jan 5, 6:00 PM',
  date: 'Tue Jan 12, 6:00 PM',
  total: '3,000',
  quorum: '1,000',
  present: '1,200',
  needed: '1,000',
  members: '9',
  weight: '40',
  weights: 'Capital 40 · Labor 12',
  supportWeight: '1,400',
  opposeWeight: '300',
  houses: 'Labor House · Consumer House',
  path: '/home/wren-1/bills/publish-every-tally',
  paths: '/guild/moderators, /test/moderators',
  law: 'standing-act',
  leaf: 'bill-12',
  word: 'guild',
  waiting: 'bill 3',
  items: 'bill 3, bill 4',
  shares: 'Wren 55% · Ash 45%',
  out: 'Ash',
  rounds: 'Round 1: Wren 55% · Ash 45% of the weight cast.',
  rankings: 'Wren > Ash',
  readers: 'public',
  attested: 'yes',
  full: 'yes',
  closing: 'support 60% · not carried',
  ballot: 'Wren, Ash',
  line: 'Wren — I will publish every count.',
  current: 'version 2, filed Mon Jan 4, 8:00 AM',
  earlier: 'version 1, filed Sat Jan 2, 9:15 AM',
  carried: 'Thu Jan 7, 6:00 PM',
  side: 'support',
  stage: 'lapsed',
  how: 'signed',
  // Standing W10 — a house's method, its tests, recusal and delegation.
  provision: '4.1',
  kind: 'double-majority',
  failed: 'head',
  kept: 'Capital and Consumer Houses',
  // Owner, 2026-12-17 — a chain's delegator names whom they named.
  through: 'Tolla',
};

/** A text fact a branch reads: each value it is rendered with, beyond the table's. */
const BRANCHES: Readonly<Record<string, readonly string[]>> = {
  how: ['signed', 'silence', 'overridden', 'passed'],
  side: ['support', 'oppose'],
  stage: ['lapsed', 'enacted'],
  kind: ['standing', 'double-majority', 'heads'],
  failed: ['standing', 'head'],
};

/** A number fact's value (any other is 12). */
const NUMBER: Readonly<Record<string, number>> = {
  n: 12,
  support: 60,
  oppose: 20,
  version: 2,
  count: 2,
  days: 14,
  share: 55,
  place: 1,
  onFloor: 1,
  keep: 30,
  carried: 1,
  speaker: 1,
};

type Facts = Record<string, unknown>;

/** The floor's rows, in the stored text's order: by file name. */
function shippedRows(): Array<{ file: string; path: string }> {
  const key = (path: string): string => `${path}.yaml`;
  return shippedDocuments('reason')
    .filter((d) => d.path.startsWith(ROOT))
    .sort((a, b) => (key(a.path) < key(b.path) ? -1 : 1));
}

/** The variants one row is rendered in: a label and its facts. */
function variants(declared: Readonly<Record<string, { kind: string; optional: boolean }>>): Array<[string, Facts]> {
  const all: Facts = {};
  const required: Facts = {};
  const zero: Facts = {};
  for (const [name, spec] of Object.entries(declared)) {
    let value: unknown;
    if (spec.kind === 'number') value = NUMBER[name] ?? 12;
    else if (spec.kind === 'text') {
      value = TEXT[name];
      if (value === undefined) throw new Error(`the golden has no Compact value for the text fact '${name}' — add one`);
    } else throw new Error(`the golden does not render a '${spec.kind}' fact ('${name}')`);
    all[name] = value;
    if (!spec.optional) required[name] = value;
    zero[name] = spec.kind === 'number' ? 0 : value;
  }
  const out: Array<[string, Facts]> = [
    ['all', all],
    ['required', required],
    ['zero', zero],
  ];
  for (const [name, values] of Object.entries(BRANCHES)) {
    if (declared[name]?.kind !== 'text') continue;
    for (const v of values) out.push([`${name}=${v}`, { ...all, [name]: v }]);
  }
  return out;
}

function render(): string {
  const catalogue = makeStuff(() => new ReasonCatalogue());
  const lines: string[] = [];
  for (const { file, path } of shippedRows()) {
    const data = parseYaml(readFileSync(file, 'utf8')) as Record<string, unknown>;
    const code = path.split('/').pop() ?? path;
    const row = catalogue.parse(data, path);
    lines.push(`## ${code} [${row.getTopic()}]`);
    for (const [label, facts] of variants(row.getFacts())) {
      expect(row.mismatch(facts), `${code} (${label})`).toBeNull();
      lines.push(`${label}: ${Mml.flatten(row.say(facts).toString())}`);
    }
  }
  return `${lines.join('\n')}\n`;
}

describe('the floor\'s words — every row with the Compact\'s facts (bodies W9 census)', () => {
  it('renders every floor row exactly as the stored text', () => {
    const now = render();
    if (process.env.FLOOR_GOLDEN_WRITE === '1') writeFileSync(GOLDEN, now);
    expect(now).toBe(readFileSync(GOLDEN, 'utf8'));
  });

  it('covers every row under reasons/floor', () => {
    expect(shippedRows().length).toBe(164); // W12: + floor-draft-other-body (D196); audit #3: + floor-law-exists (D215); standing W10: + the 7 count/ and delegation/ rows; standing review (owner 12-17): + the 7 delegation, chain and cap rows
  });
});
