/**
 * check-laws — the gate FIRES on each broken shape and stays quiet on a
 * sound one (standing W8): an edited binding, an edited clause test, a
 * binding with no passing test, a stale record, an id that names no
 * provision, a decorator that reached past SecurityApi, a reader of the
 * marks off the gate, and two bindings of one clause with one member name.
 */

import { describe, it, expect } from 'vitest';
import { checkLaws, type LawsInput } from '../check-laws';
import { bindingsIn, sha256, type LawBindingSite } from '../law-bindings';

const CLAUSES = new Map([['MoneyConserved', 'money-act/2.1']]);
const TEST_FILE = 'packages/server/src/x/money.law.test.ts';
const TEST_TEXT = "lawTest(LawClause.MoneyConserved, 'a sale conserves', async () => {});";

const BANK = `
class Bank {
  @law(LawClause.MoneyConserved)
  public settle(): number {
    return 1;
  }
}`;

function sites(text: string, problems: string[] = []): LawBindingSite[] {
  return bindingsIn('/repo/packages/server/src/mud/Bank.ts', text, CLAUSES, problems);
}

function input(over: Partial<LawsInput> = {}): LawsInput {
  const [site] = sites(BANK);
  return {
    bindingModule: "import { SecurityApi } from '../../api/security';",
    clauses: CLAUSES,
    provisions: new Set(['money-act/2.1']),
    sites: [site!],
    problems: [],
    verification: {
      bindings: [
        {
          clause: 'money-act/2.1',
          binding: site!.binding,
          module: site!.module,
          member: site!.member,
          test: `${TEST_FILE} › a sale conserves`,
          testFile: TEST_FILE,
          bindingDigest: site!.digest,
          testDigest: sha256(TEST_TEXT),
        },
      ],
    },
    testText: (file) => (file === TEST_FILE ? TEST_TEXT : null),
    modules: [{ file: 'packages/server/src/mud/api/security.ts', text: 'SecurityApi._markLawMethod' }],
    laws: [{ file: 'money-act.yaml', text: 'title: Money' }],
    ...over,
  };
}

describe('lint:laws', () => {
  it('reads a binding as its clause, its member, its span', () => {
    const [site] = sites(BANK);
    expect(site).toMatchObject({ binding: 'money-act/2.1#settle', clause: 'money-act/2.1', member: 'Bank.settle', start: 3, end: 6 });
  });

  it('stays quiet on a binding verified at its current code and test', () => {
    expect(checkLaws(input())).toEqual([]);
  });

  it('⭐ an edited binding fails until its test runs again', () => {
    const edited = sites(BANK.replace('return 1;', 'return 2;'));
    expect(checkLaws(input({ sites: edited }))).toEqual([expect.stringMatching(/settle .*the binding changed since its test last passed/)]);
  });

  it('an edited or missing clause test fails', () => {
    expect(checkLaws(input({ testText: () => TEST_TEXT + ' ' }))).toEqual([expect.stringMatching(/its clause test changed/)]);
    expect(checkLaws(input({ testText: () => null }))).toEqual([expect.stringMatching(/its clause test is gone/)]);
  });

  it('a binding no passing test ran fails, and so does a record no code binds', () => {
    expect(checkLaws(input({ verification: { bindings: [] } }))).toEqual([expect.stringMatching(/has no passing clause test on record/)]);
    expect(checkLaws(input({ sites: [] }))).toEqual([expect.stringMatching(/records money-act\/2\.1#settle, which no code binds/)]);
  });

  it('an id that names no provision fails', () => {
    expect(checkLaws(input({ provisions: new Set() }))).toEqual([expect.stringMatching(/LawClause\.MoneyConserved = 'money-act\/2\.1' names no provision/)]);
  });

  it('the binding stays inert: SecurityApi alone; nobody but the gate touches the marks', () => {
    expect(checkLaws(input({ bindingModule: "import { SecurityApi } from '../../api/security';\nimport { AppApi } from '../../api/app';" }))).toEqual([
      expect.stringMatching(/imports '\.\.\/\.\.\/api\/app'/),
    ]);
    const modules = [{ file: 'packages/server/src/mud/platform/idea/api/StandingLogic.ts', text: "readJson('law-verification.json'); SecurityApi._markLawMethod" }];
    expect(checkLaws(input({ modules }))).toEqual([expect.stringMatching(/touches _markLawMethod/), expect.stringMatching(/reads law-verification\.json/)]);
  });

  it('a decorator that names no LawClause member, or two bindings of one clause by one member name, fails', () => {
    const problems: string[] = [];
    sites("class A {\n  @law('money-act/2.1' as never)\n  public settle(): void {}\n}", problems);
    expect(problems).toEqual([expect.stringMatching(/must name its clause as LawClause/)]);
    const [one] = sites(BANK);
    const [two] = sites(BANK.replace('class Bank', 'class Till'));
    expect(checkLaws(input({ sites: [one!, two!] }))).toEqual([expect.stringMatching(/Till\.settle .* and Bank\.settle .* both bind money-act\/2\.1/)]);
  });

  it('a law cites code that is there (sweep-2 audit 3 #14)', () => {
    const modules = [
      { file: 'packages/server/src/mud/api/security.ts', text: 'SecurityApi._markLawMethod' },
      { file: 'packages/server/src/mud/api/material.ts', text: 'export class MaterialApi {\n  public static killOver(a: number): number { return a; }\n}' },
      // it says killOver in a comment, and calls somebody else's: it has none
      { file: 'packages/server/src/mud/lib/material/Freshness.ts', text: '/** killOver(x) */\nexport function FreshnessMixin(Base) { return class FreshnessMixin extends Base { cool() { MaterialApi.killOver(1); } }; }' },
      { file: 'packages/server/src/mud/lib/material/Burning.ts', text: 'export function BurningMixin(Base) { return class BurningMixin extends Base { heatOf = 1; }; }' },
      { file: 'packages/server/src/mud/platform/idea/material/Fuel.ts', text: 'export class Fuel extends BurningMixin(Material) {}' },
      { file: 'packages/server/src/mud/platform/idea/material/Material.ts', text: 'export class Material extends Idea {}' },
    ];
    const law = (deliberation: string) => [{ file: 'food.yaml', text: `articles:\n  - provisions:\n      - id: "1.1"\n        deliberation: ${deliberation}\n` }];
    const fail = (deliberation: string) => checkLaws(input({ modules, laws: law(deliberation) }));
    expect(fail('[MaterialApi.killOver — the one threshold; spoilage.md § 2; Math.min]')).toEqual([]);
    expect(fail('["Material.heatOf, a capability of what burns"]')).toEqual([]);
    expect(fail('[Freshness.killOver]')).toEqual([expect.stringMatching(/food\.yaml cites Freshness\.killOver/)]);
    expect(fail('[HeadSeed.tailFactor]')).toHaveLength(1);
    expect(checkLaws(input({ laws: [] }))).toEqual([expect.stringMatching(/nothing was checked/)]);
  });
});
