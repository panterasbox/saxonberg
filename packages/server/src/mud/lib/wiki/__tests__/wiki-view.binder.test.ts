/**
 * `wiki`'s argument shape, through the REAL binder (religion W7). Bare
 * `wiki <page>` takes a title as many words long as it is, and every
 * subcommand still answers to its own word first: a greedy page must not
 * swallow one, or an option.
 */
import '../../../../test-bootstrap';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';
import { CONTENT } from '../../../../../scripts/pack-roots';
import { CommandApi } from '../../../api/command';
import { CommandLineApi } from '../../../api/command-line';
import { CommandDefinition } from '../../command/CommandDefinition';
import type { Stuff } from '../../stuff/Stuff';
import type Place from '../../stuff/Place';
import type { CommandGiver } from '../../command/CommandGiver';
import { WikiPage } from '../WikiPage';

const SOURCE = readFileSync(join(CONTENT, 'platform/content/platform/cmd/system/wiki.yaml'), 'utf8');
const VIEW = CommandDefinition.fromYaml(SOURCE, 'wiki.yaml');
const RAW = YAML.parse(SOURCE) as { subcommands: Record<string, { args?: Array<{ name: string; required?: boolean; values?: string[] }>; examples?: Array<{ cmd: string }> }> };
const ctx = { commandGiver: {} as Stuff & CommandGiver, location: {} as Place };

function bind(line: string): Record<string, unknown> {
  const r = CommandApi.assemble(CommandLineApi.parsePipeline(line).commands[0]!, VIEW, ctx);
  if (!('model' in r)) throw new Error(`"${line}" did not bind: ${JSON.stringify(r)}`);
  return Object.fromEntries(Object.entries(r.model).filter(([, v]) => v !== undefined));
}

describe('wiki <page>, in as many words as the title has', () => {
  it.each([
    ['wiki oak', 'oak', 'oak'],
    ['wiki the promise', 'the promise', 'the-promise'],
    ['wiki "the promise"', '"the promise"', 'the-promise'],
    ["wiki you're better at it", "you're better at it", 'youre-better-at-it'],
    ['wiki main:the-promise', 'main:the-promise', 'the-promise'],
    ['wiki /wiki/main/the-promise', '/wiki/main/the-promise', 'the-promise'],
  ])('%s', (line, page, slug) => {
    expect(bind(line)).toEqual({ page });
    expect(WikiPage.parseRef(page, 'main')).toEqual({ namespace: 'main', name: slug });
  });

  it('an option before or after the title is still an option', () => {
    expect(bind('wiki the promise --spoiler 1')).toEqual({ page: 'the promise', spoiler: '1' });
    expect(bind('wiki --spoiler 1 the promise')).toEqual({ page: 'the promise', spoiler: '1' });
  });
});

describe('⭐ no subcommand is shadowed', () => {
  const words = Object.keys(RAW.subcommands);
  it.each(words)('wiki %s …', (word) => {
    const needed = (RAW.subcommands[word]!.args ?? []).filter((a) => a.required !== false);
    expect(bind(['wiki', word, ...needed.map((a, i) => a.values?.[0] ?? `w${i}`)].join(' ')).subcommand).toBe(word);
  });

  it.each(words.flatMap((w) => (RAW.subcommands[w]!.examples ?? []).map((e) => [e.cmd, w])))('its own example: %s', (cmd, word) => {
    expect(bind(cmd).subcommand).toBe(word);
  });

  it('no page a pack ships is called by a subcommand\'s word first', () => {
    // `wiki list of names` would be `wiki list`, today as before.
    expect(words).not.toContain('the');
    expect(words).not.toContain('tropes');
  });
});
