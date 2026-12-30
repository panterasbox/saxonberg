/**
 * The shipped kinds of news (the inbox build, D5): every pack's `news` rows
 * read, each named for its file, worded by reason rows that ship and filed
 * by code that exists. The kind has no catalogue to check a row at install,
 * so a broken one is found here.
 */

import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { parse as parseYaml } from 'yaml';
import { describe, expect, it } from 'vitest';
import { NewsKind } from '../NewsKind';

const CONTENT = join(process.cwd(), '../content');
const MUD = join(process.cwd(), 'src/mud');

function yamlUnder(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return (readdirSync(dir, { recursive: true }) as string[]).filter((f) => f.endsWith('.yaml')).map((f) => f.slice(0, -5));
}

const kinds: NewsKind[] = [];
for (const pack of readdirSync(CONTENT)) {
  const manifest = join(CONTENT, pack, 'pack.yaml');
  const dir = join(CONTENT, pack, 'content/news');
  if (!existsSync(manifest) || !existsSync(dir)) continue;
  const root = (parseYaml(readFileSync(manifest, 'utf8')) as { root: string }).root;
  for (const at of yamlUnder(dir)) {
    kinds.push(new NewsKind(`${root}/news/${at}`, parseYaml(readFileSync(join(dir, `${at}.yaml`), 'utf8')) as Record<string, unknown>));
  }
}
const reasonWords = new Set(yamlUnder(join(CONTENT, 'platform/content/reasons')).map((r) => r.slice(r.lastIndexOf('/') + 1)));

describe('the shipped kinds of news', () => {
  it('are the platform’s eight, with the defaults `notify` prints', () => {
    const platform = kinds.filter((k) => k.getPath().startsWith('/platform/'));
    expect(Object.fromEntries(platform.map((k) => [k.getName(), k.getDefault()]))).toEqual({
      mentions: 'toast', replies: 'toast', followed: 'quiet', court: 'toast', bills: 'toast',
      standing: 'toast', headlines: 'line', security: 'toast',
    });
    const accounts = platform.filter((k) => k.getScope() === 'account').map((k) => k.getName()).sort();
    expect(accounts).toEqual(['court', 'headlines', 'security', 'standing']);
  });

  it('stand in the order `notify` prints them', () => {
    const platform = kinds.filter((k) => k.getPath().startsWith('/platform/')).sort((a, b) => a.getOrder() - b.getOrder());
    expect(platform.map((k) => k.getName())).toEqual([
      'mentions', 'replies', 'followed', 'court', 'bills', 'standing', 'headlines', 'security',
    ]);
  });

  it('are each named for their file, and no name is two kinds’', () => {
    for (const k of kinds) expect(k.getPath().endsWith(`/${k.getName()}`), k.getPath()).toBe(true);
    expect(new Set(kinds.map((k) => k.getName())).size).toBe(kinds.length);
  });

  it('are worded by reason rows that ship', () => {
    for (const k of kinds) {
      for (const code of k.getWords()) if (!code.startsWith('/')) expect(reasonWords.has(code), `${k.getPath()}: ${code}`).toBe(true);
    }
  });

  it('name producers that exist, under their own root', () => {
    for (const k of kinds.filter((x) => x.getPath().startsWith('/platform/'))) {
      for (const p of k.getProducers()) expect(existsSync(join(MUD, `${p.split('#')[0]!}.ts`)), p).toBe(true);
    }
    const mentions = kinds.find((k) => k.getName() === 'mentions')!;
    expect(mentions.getProducers()).toHaveLength(3);
  });
});

describe('a broken row is refused, naming what is wrong', () => {
  const good = { name: 'x', scope: 'character', default: 'line', atArrival: 'line' };
  it.each([
    [{ ...good, scope: 'world' }, /scope 'world'/],
    [{ ...good, default: 'loud' }, /default 'loud'/],
    [{ ...good, atArrival: undefined }, /atArrival/],
    [{ ...good, name: '' }, /no name/],
    [{ ...good, producers: ['/a/**'] }, /not a module's own id/],
    [{ ...good, words: 'one' }, /words must list/],
  ])('%#', (data, why) => {
    expect(() => new NewsKind('/a/news/x', data as Record<string, unknown>)).toThrow(why);
  });

  it('a producer outside the row’s own root is left out', () => {
    const k = new NewsKind('/trade/x/news/y', { ...good, producers: ['/trade/x/behavior/z#brain', '/trade/xy/a', '/lib/comms/Comms#CommsMixin'] });
    expect(k.getProducers()).toEqual(['/trade/x/behavior/z#brain']);
  });
});
