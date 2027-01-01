/**
 * gen:authorship (standing plan D28–D29), proved on a fixture repository
 * built in a temp directory: a row's shares are its surviving lines by
 * commit author; a `Mechanical:` commit and a listed ignore-rev pass their
 * lines through; an agent's commit credits its human co-authors equally;
 * deletion earns nothing; the cache re-blames only what changed.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync } from 'child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, existsSync } from 'fs';
import { dirname, join } from 'path';
import { tmpdir } from 'os';
import { generateAuthorship } from '../gen-authorship';
import { bindingsIn, lawClauses, sha256 } from '../law-bindings';
import { PackLayout } from '../../src/mud/lib/pack/PackLayout';

let repo: string;

function git(...args: string[]): string {
  return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf-8' });
}

function write(rel: string, body: string): void {
  const file = join(repo, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, body);
}

/** Commit everything as `email`, with `message` (trailers included). */
function commit(email: string, message: string): string {
  git('add', '-A');
  execFileSync('git', ['-C', repo, 'commit', '-q', '-m', message], {
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: email.split('@')[0],
      GIT_AUTHOR_EMAIL: email,
      GIT_COMMITTER_NAME: 'box',
      GIT_COMMITTER_EMAIL: 'box@example.test',
    },
  });
  return git('rev-parse', 'HEAD').trim();
}

/** The repo-relative file of an address, in a pack at its own ground. */
const inPack = (pack: string, root: string, address: string): string =>
  `packages/content/${pack}/${new PackLayout(root).fileOf('content', address)}`;
const BAR = inPack('lounge', '/test', '/test/place/bar');
const rowsOf = async () => (await generateAuthorship({ repo })).file.rows;

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'authorship-'));
  git('init', '-q');
  git('config', 'commit.gpgsign', 'false');
  write('packages/content/lounge/pack.yaml', 'id: lounge\nroot: /test\n');
  write(BAR, 'one: 1\ntwo: 2\nthree: 3\nfour: 4\n');
  commit('wren@example.test', 'the bar');
});
afterEach(() => rmSync(repo, { recursive: true, force: true }));

describe('gen:authorship', () => {
  it('⭐ names a row by its address and credits its surviving lines by author', async () => {
    write(BAR, 'one: 1\ntwo: 2\nthree: 3\nfour: 4\nfive: 5\n');
    commit('pell@example.test', 'a line');
    write('packages/content/lounge/README.md', 'not a row\n');
    const layout = new PackLayout('/test');
    write(`packages/content/lounge/${layout.fileOf('documents', '/test/recipes/stew', 'recipe')}`, 'name: Stew\n');
    write(`packages/content/lounge/${layout.fileOf('source', '/test/thing/Cup')}`, 'export default class Cup {}\n');
    write('packages/content/kinds/pack.yaml', 'id: kinds\nroot: /kinds\n');
    write(`packages/content/kinds/${new PackLayout('/kinds').fileOf('documents', '/kinds/recipe', 'kind')}`, 'title: Recipe\n');
    commit('pell@example.test', 'not rows');
    const result = await generateAuthorship({ repo });
    expect(result.file.commit).toBe(git('rev-parse', 'HEAD').trim());
    expect(result.file.rows).toEqual({
      '/test/place/bar': [
        { id: 'wren@example.test', lines: 4 },
        { id: 'pell@example.test', lines: 1 },
      ],
    });
    expect(result.file.bindings).toEqual({});
  });

  it('deletion earns nothing — a deleted line survives nowhere', async () => {
    write(BAR, 'one: 1\n');
    commit('pell@example.test', 'cut it down');
    expect((await rowsOf())['/test/place/bar']).toEqual([{ id: 'wren@example.test', lines: 1 }]);
  });

  it('⭐ a `Mechanical:` commit passes its lines through to who wrote them before', async () => {
    write(BAR, 'one: 1\ntwo: 2\nthree: 3\nfour: 44\n');
    commit('pell@example.test', 'renumber\n\nMechanical: a value sweep');
    expect((await rowsOf())['/test/place/bar']).toEqual([{ id: 'wren@example.test', lines: 4 }]);
  });

  it('a commit listed in .git-blame-ignore-revs passes its lines through too', async () => {
    write(BAR, 'one: 1\ntwo: 2\nthree: 3\nfour: 44\n');
    const sweep = commit('pell@example.test', 'renumber');
    write('.git-blame-ignore-revs', `# the census\n${sweep}\n`);
    commit('wren@example.test', 'ignore the sweep');
    expect((await rowsOf())['/test/place/bar']).toEqual([{ id: 'wren@example.test', lines: 4 }]);
  });

  it('⭐ an agent\'s commit credits its human co-authors in equal parts; with none, nobody', async () => {
    write('tools/authorship/agents.txt', '# agents\nbot@example.test\n');
    write(BAR, 'one: 1\ntwo: 2\nthree: 3\nfour: 4\nfive: 5\nsix: 6\n');
    commit('bot@example.test', 'two lines\n\nCo-Authored-By: Pell <pell@example.test>\nCo-Authored-By: Juno <JUNO@example.test>\nCo-Authored-By: Bot <bot@example.test>');
    write(BAR, 'one: 1\ntwo: 2\nthree: 3\nfour: 4\nfive: 5\nsix: 6\nseven: 7\n');
    commit('bot@example.test', 'alone');
    expect((await rowsOf())['/test/place/bar']).toEqual([
      { id: 'wren@example.test', lines: 4 },
      { id: 'juno@example.test', lines: 1 },
      { id: 'pell@example.test', lines: 1 },
    ]);
  });

  it('an in-game commit is named as it is (the game maps it to its player)', async () => {
    write(BAR, 'one: 1\ntwo: 2\nthree: 3\nfour: 4\nfive: 5\n');
    commit('p123@saxonberg.local', 'from the game');
    expect((await rowsOf())['/test/place/bar']).toContainEqual({ id: 'p123@saxonberg.local', lines: 1 });
  });

  it('⭐ the cache re-blames only a changed file; --pack keeps to one pack', async () => {
    write('packages/content/other/pack.yaml', 'id: other\nroot: /stuff\n');
    write(inPack('other', '/stuff', '/stuff/thing/cup'), 'a: 1\n');
    commit('pell@example.test', 'a cup');
    const cache = join(repo, '.generated', 'cache.json');
    const out = join(repo, '.generated', 'authorship.json');
    expect(await generateAuthorship({ repo, cache, out })).toMatchObject({ blamed: 2, cached: 0 });
    expect(existsSync(out)).toBe(true);
    write(BAR, 'one: 1\ntwo: 2\nthree: 3\nfour: 4\nfive: 5\n');
    commit('pell@example.test', 'a line');
    const again = await generateAuthorship({ repo, cache, out });
    expect(again).toMatchObject({ blamed: 1, cached: 1 });
    expect(JSON.parse(readFileSync(out, 'utf-8')).rows['/stuff/thing/cup']).toEqual([{ id: 'pell@example.test', lines: 1 }]);
    const one = await generateAuthorship({ repo, cache, packs: ['other'] });
    expect(Object.keys(one.file.rows)).toEqual(['/stuff/thing/cup']);
  });

  it('⭐ the bindings pass (W8): a binding blamed over its member, verified only at its current code and test', async () => {
    const LAW = 'packages/server/src/mud/lib/governance/LawBinding.ts';
    const BANK = 'packages/server/src/mud/Bank.ts';
    const TEST = 'packages/server/src/mud/__tests__/money.law.test.ts';
    const RECORD = 'packages/server/src/schema/law-verification.json';
    const lawText = "export const LawClause = { MoneyConserved: 'money-act/2.1' } as const;\n";
    const bank = (body: string): string => `class Bank {\n  @law(LawClause.MoneyConserved)\n  public settle(): number {\n${body}\n  }\n}\n`;
    const testText = "lawTest(LawClause.MoneyConserved, 'conserves', async () => {});\n";
    write(LAW, lawText);
    write(BANK, bank('    return 1;'));
    write(TEST, testText);
    commit('wren@example.test', 'the bank');
    write(BANK, bank('    const x = 1;\n    return x;'));
    const pellsLine = commit('pell@example.test', 'one more line');
    const [site] = bindingsIn(join(repo, BANK), bank('    const x = 1;\n    return x;'), lawClauses(lawText), [], repo);
    const record = (digest: string) => ({
      bindings: [{ clause: 'money-act/2.1', binding: 'money-act/2.1#settle', module: BANK, member: 'Bank.settle', test: `${TEST} › conserves`, testFile: TEST, bindingDigest: digest, testDigest: sha256(testText) }],
    });
    write(RECORD, JSON.stringify(record(site!.digest)));
    commit('wren@example.test', 'verified');
    const [credit] = (await generateAuthorship({ repo })).file.bindings['money-act/2.1']!;
    expect(credit).toEqual({
      binding: 'money-act/2.1#settle', module: BANK, member: 'Bank.settle', coverage: null, credits: null,
      verified: true, verifiedAt: pellsLine, test: `${TEST} › conserves`,
      shares: [{ id: 'wren@example.test', lines: 3 }, { id: 'pell@example.test', lines: 2 }],
    });
    // A record at a stale digest verifies nothing.
    write(RECORD, JSON.stringify(record('stale')));
    commit('wren@example.test', 'stale');
    const [stale] = (await generateAuthorship({ repo })).file.bindings['money-act/2.1']!;
    expect(stale).toMatchObject({ verified: false, verifiedAt: null, test: null });
  });
});
