/**
 * ⭐ `remove`, bound against the real views in the order a wearable offers
 * them. A name with a space in it is quoted, here as in `wear` and `drop`, and
 * the line that was not is told so: its second word is never the manner.
 */

import '../../../../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { CommandApi } from '../../../../../../api/command';
import { CommandLineApi } from '../../../../../../api/command-line';
import { CommandDefinition } from '../../../../../../lib/command/CommandDefinition';
import { WearableMixin } from '../../../../../../lib/slot/Wearable';
import { SlottableMixin } from '../../../../../../lib/slot/Slottable';
import { ContainableMixin } from '../../../../../../lib/spatial/Containable';
import { Idea } from '../../../../../../lib/stuff/Idea';
import type { Stuff } from '../../../../../../lib/stuff/Stuff';
import type Place from '../../../../../../lib/stuff/Place';
import type { CommandGiver } from '../../../../../../lib/command/CommandGiver';

const PACK = join(__dirname, ...Array<string>(9).fill('..'), 'content', 'platform', 'content');
const wearable = WearableMixin(SlottableMixin(ContainableMixin(Idea)) as never) as unknown as {
  commandContributions: { inventory: string[] };
};
const offered = (verb: string): CommandDefinition[] =>
  wearable.commandContributions.inventory
    .map((rel) => CommandDefinition.fromYaml(readFileSync(join(PACK, rel), 'utf8'), rel))
    .filter((def) => def.verbs.includes(verb));

/** As the dispatcher does: the first view that binds runs; with none, the first quoted line is offered. */
function typed(line: string): Record<string, unknown> {
  const parsed = CommandLineApi.parsePipeline(line).commands[0]!;
  let quote: string | undefined;
  for (const view of offered(parsed.verb)) {
    const r = CommandApi.assemble(parsed, view, { commandGiver: {} as Stuff & CommandGiver, location: {} as Place });
    if ('model' in r) return r.model as Record<string, unknown>;
    expect(r.error, line).toBe('shape');
    if (r.error === 'shape') quote ??= r.quoteLine;
  }
  return { quote };
}

describe('`remove` binds a name and nothing after it', () => {
  it('⭐ two words unquoted are one name to quote, never a name and a manner', () => {
    expect(typed('remove canvas shoes')).toEqual({ quote: 'remove "canvas shoes"' });
    expect(typed('remove the canvas shoes')).toEqual({ quote: 'remove the "canvas shoes"' });
    expect(typed('wear canvas shoes'), 'as `wear` says').toEqual({ quote: 'wear "canvas shoes"' });
  });

  it('one word, a quoted name, an id, a path of them and `all` bind whole', () => {
    for (const [line, target] of [
      ['remove shoes', 'shoes'],
      ['remove the shoes', 'shoes'],
      ['remove "canvas shoes"', 'canvas shoes'],
      ['remove #abc123', '#abc123'],
      ['remove me:i:shoes:worn', 'me:i:shoes:worn'],
      ['remove all shoes', 'all shoes'],
      ['remove 2nd ring', '2nd ring'],
    ] as const) {
      const model = typed(line);
      expect(model, line).toMatchObject({ target });
      expect(model.manner, line).toBeUndefined();
    }
  });

  it('⭐ `carefully` is the one word that may follow', () => {
    expect(typed('remove gloves carefully')).toMatchObject({ target: 'gloves', manner: 'carefully' });
    expect(typed('remove "rubber gloves" carefully')).toMatchObject({ target: 'rubber gloves', manner: 'carefully' });
    expect(typed('remove rubber gloves carefully')).toEqual({ quote: 'remove "rubber gloves" carefully' });
  });
});
