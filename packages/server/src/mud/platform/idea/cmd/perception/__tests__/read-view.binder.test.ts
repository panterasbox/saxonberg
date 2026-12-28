/**
 * `read`'s argument shape, through the REAL binder (religion W0): one object
 * slot (the written thing), then ONE greedy `place` the text itself reads, and
 * six options. Every written thing in the world shares this verb, so the
 * matrix is every form on the religion requirements' command sheet plus the
 * forms signs, sheets and pages already answer to.
 *
 * ⚠ The verb is the shipped view's; the slots are the ones W2 and W3 give it,
 * held here until they do. The wave that changes the view deletes
 * {@link SLOTS} and reads the view whole.
 */

import '../../../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { CommandApi } from '../../../../../api/command';
import { CommandLineApi } from '../../../../../api/command-line';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import type Place from '../../../../../lib/stuff/Place';
import type { CommandGiver } from '../../../../../lib/command/CommandGiver';

const READ = join(
  __dirname,
  '..', '..', '..', '..', '..', '..', '..', '..',
  'content', 'platform', 'content', 'platform', 'cmd', 'perception', 'read.yaml',
);

/** What replaces the view's `page` slot. */
const SLOTS = `
  - name: place
    type: string
    required: false
    greedy: true
options:
  next: { type: boolean, description: "Turn to the next page" }
  back: { type: boolean, description: "Turn back a page" }
  contents: { type: boolean, description: "List what is in it" }
  find: { type: string, description: "Every place these words appear" }
  phone: { type: boolean, description: "Your phone's copy" }
  in: { type: string, field: language, description: "The same place in a translation" }
`;

function readView(): CommandDefinition {
  const shipped = readFileSync(READ, 'utf8');
  const target = shipped.slice(0, shipped.indexOf('  # ⭐ A book reads at a page'));
  expect(target.length).toBeLessThan(shipped.length);
  return CommandDefinition.fromYaml(target + SLOTS, 'read.yaml');
}

const ctx = { commandGiver: {} as Stuff & CommandGiver, location: {} as Place };

/** The bound model without its empty slots. */
function bind(line: string): Record<string, unknown> {
  const parsed = CommandLineApi.parsePipeline(line).commands[0]!;
  const r = CommandApi.assemble(parsed, readView(), ctx);
  if (!('model' in r)) throw new Error(`"${line}" did not bind: ${JSON.stringify(r)}`);
  return Object.fromEntries(Object.entries(r.model).filter(([, v]) => v !== undefined));
}

describe('⭐ read: one written thing, then a place the text reads', () => {
  const sheet: Array<[string, Record<string, unknown>]> = [
    ['read jeruel', { target: 'jeruel' }],
    ['read jeruel kings 14', { target: 'jeruel', place: 'kings 14' }],
    ['read jeruel kings 14:3', { target: 'jeruel', place: 'kings 14:3' }],
    ['read jeruel leviticus', { target: 'jeruel', place: 'leviticus' }],
    ['read constitution II.4', { target: 'constitution', place: 'II.4' }],
    ['read jeruel page 2000', { target: 'jeruel', place: 'page 2000' }],
    ['read jeruel --next', { target: 'jeruel', next: true }],
    ['read jeruel --back', { target: 'jeruel', back: true }],
    ['read jeruel --contents', { target: 'jeruel', contents: true }],
    ['read jeruel --find coat', { target: 'jeruel', find: 'coat' }],
    ['read jeruel --find "wyvern hide"', { target: 'jeruel', find: 'wyvern hide' }],
    ['read jeruel --phone', { target: 'jeruel', phone: true }],
    ['read jeruel kings 14 --phone', { target: 'jeruel', place: 'kings 14', phone: true }],
    ['read count --in trade', { target: 'count', language: 'trade' }],
    ['read count 3 --in trade --phone', { target: 'count', place: '3', language: 'trade', phone: true }],
    // An option before the words binds the same model.
    ['read --phone jeruel kings 14', { target: 'jeruel', place: 'kings 14', phone: true }],
  ];
  for (const [line, model] of sheet) it(line, () => expect(bind(line)).toEqual(model));
});

describe('the forms every written thing already answers to', () => {
  const shipped: Array<[string, Record<string, unknown>]> = [
    ['read sign', { target: 'sign' }],
    ['read the sign', { target: 'sign' }],
    ['read it', { target: 'it' }],
    ['read notebook page 3', { target: 'notebook', place: 'page 3' }],
    ['read "city directory" page 3', { target: 'city directory', place: 'page 3' }],
    ['read "city directory"', { target: 'city directory' }],
    ['read "torn-out page"', { target: 'torn-out page' }],
    ['read 2nd notebook page 3', { target: '2nd notebook', place: 'page 3' }],
    // A sign is given the ask and says it has no pages (`not-a-book`): the
    // binder hands the words on, and the thing answers.
    ['read sign extra', { target: 'sign', place: 'extra' }],
  ];
  for (const [line, model] of shipped) it(line, () => expect(bind(line)).toEqual(model));
});

describe('what the shape does with words nobody quoted', () => {
  it('⚠ an unquoted name of two words is a name and a place, never a lost word', () => {
    expect(bind('read city directory')).toEqual({ target: 'city', place: 'directory' });
  });

  it('⚠ an option takes one word: a second word falls to the place', () => {
    expect(bind('read jeruel --find wyvern hide')).toEqual({ target: 'jeruel', find: 'wyvern', place: 'hide' });
  });

  it('a bare `read` names no thing and does not bind', () => {
    expect(() => bind('read')).toThrow(/did not bind/);
  });
});
