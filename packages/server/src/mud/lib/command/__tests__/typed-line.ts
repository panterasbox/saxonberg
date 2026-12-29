/**
 * A typed line through the SHIPPED view and the real binder, down to the model
 * a controller is handed: the seam a controller test that builds its own model
 * never walks.
 */

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { CommandApi, type CommandContext, type CommandModel } from '../../../api/command';
import { CommandLineApi } from '../../../api/command-line';
import type { MqlManyResult } from '../../../api/mql';
import type { NamedMatter } from '../../../api/crafting';
import type { Stuff } from '../../stuff/Stuff';
import { makeStuff } from '../../security/__tests__/test-setup';
import { CommandController } from '../CommandController';
import { CommandDefinition } from '../CommandDefinition';

const CONTENT = fileURLToPath(new URL('../../../../../../content/', import.meta.url));

export type Typed =
  | { ok: true; model: CommandModel; ctx: CommandContext }
  | { ok: false; why: string; ctx: CommandContext };

class Reader extends CommandController {
  execute(): void {}
  public read(list?: readonly MqlManyResult[]): NamedMatter[] { return this.namesListed(list); }
}
/** What every controller makes of a list slot. */
export const namesListed = (list?: readonly MqlManyResult[]): NamedMatter[] => makeStuff(() => new Reader()).read(list);

/** `view` is its path under `packages/content/`. */
export async function typed(line: string, view: string, me: Stuff, room: Stuff): Promise<Typed> {
  const command = CommandDefinition.fromYaml(readFileSync(CONTENT + view, 'utf8'), view);
  const parsed = CommandLineApi.parsePipeline(line).commands[0]!;
  const ctx = CommandApi.createCommandContext({
    commandGiver: me as never, location: room as never, commandText: line, executionId: 't', commandId: 't', verb: parsed.verb, command,
  });
  const bound = CommandApi.assemble(parsed, command, { commandGiver: me as never, location: room as never });
  if (!('model' in bound)) return { ok: false, why: JSON.stringify(bound), ctx };
  const { model, prep } = bound as { model: CommandModel; prep?: Record<string, string> };
  const r = await CommandApi.resolveModel(model, ctx, prep ?? {});
  if (r.result === 'failed') return { ok: false, why: JSON.stringify(ctx.getNotes()), ctx };
  return { ok: true, model: r.resolved, ctx };
}
