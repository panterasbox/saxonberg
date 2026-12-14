/**
 * ⭐ `--in <body>` on the floor's three views, through the real binder
 * (bodies W11, D137, D138):
 *
 * - one `in` option at each verb binds before the subcommand word AND after
 *   it (a subcommand's scope includes the verb's options) — the approved
 *   transcript's `bill draft "…" --in moderators` and `election stand --in
 *   moderators "…"`; a field may not be declared at both levels (the
 *   uniqueness check), so the verb's one declaration is the whole answer;
 * - `election`'s house is no longer required by the parser, so a body of
 *   one house binds its statement and names in its place — and the
 *   Compact's line with no house still answers the binder's own reply: the
 *   model's `shape-fall-through` is noted exactly as the binder notes it.
 */

import '../../../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { CommandApi } from '../../../../../api/command';
import { CommandLineApi } from '../../../../../api/command-line';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import { Refusal } from '../../../../../lib/errors';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import type Place from '../../../../../lib/stuff/Place';
import type { CommandGiver } from '../../../../../lib/command/CommandGiver';

const VIEWS = join(__dirname, '..', '..', '..', '..', '..', '..', '..', '..', 'content', 'platform', 'content', 'platform', 'cmd', 'governance');

const ctx = {
  commandGiver: {} as Stuff & CommandGiver,
  location: {} as Place,
};

function view(verb: string): CommandDefinition {
  return CommandDefinition.fromYaml(readFileSync(join(VIEWS, `${verb}.yaml`), 'utf8'), `${verb}.yaml`);
}

function bound(text: string): Record<string, unknown> {
  const parsed = CommandLineApi.parsePipeline(text).commands[0]!;
  const r = CommandApi.assemble(parsed, view(parsed.verb), ctx);
  if (!('model' in r)) throw new Error(`"${text}" did not bind: ${JSON.stringify(r)}`);
  return r.model as Record<string, unknown>;
}

describe('--in on the floor’s views (D137)', () => {
  it('binds on the bare read and on the one-word reads', () => {
    expect(bound('bill --in moderators')).toMatchObject({ in: 'moderators' });
    expect(bound('bill 12 --in /guild/moderators')).toMatchObject({ which: '12', in: '/guild/moderators' });
    expect(bound('chamber --in moderators')).toMatchObject({ in: 'moderators' });
    expect(bound('election --in guild/moderators')).toMatchObject({ in: 'guild/moderators' });
  });

  it('binds after a subcommand word, as the transcript types it', () => {
    expect(bound('bill draft "Publish every tally" --in moderators')).toMatchObject({
      subcommand: 'draft',
      title: 'Publish every tally',
      in: 'moderators',
    });
    expect(bound('chamber certify 1 --in moderators')).toMatchObject({ subcommand: 'certify', which: '1', in: 'moderators' });
    expect(bound('bill support 3 --in moderators')).toMatchObject({ subcommand: 'support', which: '3', in: 'moderators' });
  });

  it('D138: a body of one house binds its statement and names where the house would be', () => {
    expect(bound('election stand --in moderators "I\'ll publish every case\'s tally the day it closes."')).toMatchObject({
      subcommand: 'stand',
      house: "I'll publish every case's tally the day it closes.",
      in: 'moderators',
    });
    expect(bound('election close --in moderators')).toMatchObject({ subcommand: 'close', in: 'moderators' });
    expect(bound('election vote --in moderators Wren Ash')).toMatchObject({ subcommand: 'vote', house: 'Wren', names: 'Ash' });
    // The Compact's, as before.
    expect(bound('election vote capital Wren Ash')).toMatchObject({ subcommand: 'vote', house: 'capital', names: 'Wren Ash' });
    expect(bound('election stand capital "a statement"')).toMatchObject({ house: 'capital', statement: 'a statement' });
  });

  it('⭐ the model’s “the line did not fit” is the binder’s own reply, word for word (the census’s bare subcommands)', () => {
    const context = CommandApi.createCommandContext({
      commandGiver: ctx.commandGiver,
      location: null,
      commandText: 'election close',
      executionId: 'e',
      commandId: 'c',
      verb: 'election',
      command: view('election'),
    });
    context.refuse(new Refusal('shape-fall-through', {}));
    expect(context.getNotes()).toEqual([
      {
        kind: 'command-rejected',
        reason: 'shape-fall-through',
        detail: 'election <stand|withdraw|close|keep|drop|vote|attest> [args...]',
      },
    ]);
    expect(context.getStatus()).toBe('declined');
  });
});
