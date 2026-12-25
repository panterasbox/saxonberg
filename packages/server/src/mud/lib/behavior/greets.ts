/**
 * `greets` brain — witness trigger on `arrival`: when a player enters
 * the host's room, greet them (directed at the arriver). Claims
 * `attention` (held briefly via a BehaviorBeat), so a concurrently
 * wandering brain yields while the NPC greets.
 *
 * config: `{ lines: Array<string | { line, in?, guard? }> }` — a bare
 * string is a line anyone may get; an entry may name the language it is
 * said `in` (a language row's path) and a `guard` over the arriver, read by
 * the dialogue tree's one evaluator (`GuardFacts`): Tolla greets a regular
 * (regard ≥ 20) with *"Dakk brund."* in the hold tongue and a stranger with
 * a line of the trade tongue (culture-language W8). One line is drawn from
 * the entries whose guards pass. An entry marked `aloud: true` is said to
 * the room rather than to the arriver — the approved *"Tolla Ninthall says
 * in the hold tongue, "Dakk brund.""* has no listener named in it.
 */

import type { EngagementSlot } from '../activity/Engaged';
import type { BrainContext, BrainStatics } from './brain';
import type { TaskKind } from './Urgency';
import type { DialogueGuard } from '../npc/tree';
import { GuardFacts } from '../npc/tree';
import { CultureApi } from '../../api/culture';

/** One greeting as a row authors it. */
type GreetingEntry = string | { line: string; in?: string; guard?: DialogueGuard[]; aloud?: boolean };

export const brain = class {
  static label = 'greets';
  static kind: TaskKind = 'social';
  static summary =
    'Greets somebody arriving in the room with one line from an authored ' +
    'pool, once per arrival.';
  static claims: readonly EngagementSlot[] = ['attention'];

  static async act(ctx: BrainContext): Promise<void> {
    const entries = Array.isArray(ctx.config.lines)
      ? (ctx.config.lines as GreetingEntry[])
      : [];
    const target = ctx.perceived?.subject;
    const facts = target ? new GuardFacts(ctx.host, target) : null;
    const pool: { line: string; in?: string; aloud?: boolean }[] = [];
    for (const entry of entries) {
      if (typeof entry === 'string') {
        pool.push({ line: entry });
      } else if (typeof entry.line === 'string') {
        // A guarded line is about somebody: with nobody to read, it is not said.
        if (entry.guard?.length && !(facts && (await facts.passes(entry.guard)))) continue;
        pool.push({ line: entry.line, ...(entry.in ? { in: entry.in } : {}), ...(entry.aloud === true ? { aloud: true } : {}) });
      }
    }
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (!pick) return;
    // An authored citation: a language that is not there throws (P3).
    const language = pick.in ? await CultureApi.languages().ensure(pick.in) : undefined;
    ctx.say(pick.line, pick.aloud ? undefined : target, language);
  }
} satisfies BrainStatics;
