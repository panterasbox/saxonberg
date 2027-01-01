/**
 * `fends` brain — ⭐⭐ **a person looks after their own body** (cast-in-winter
 * D12): cold, thirst, hunger, needing to go (sanitation D28) and tiredness
 * (organism-sleep D14) as candidates in the one deliberation every NPC
 * already has, weighed against its work by urgency.
 *
 * The brain decides nothing: `NPC.worstDiscomfort()` says which presses and
 * how much, `NPC.seeTo(kind)` dresses for it and goes where it is answered
 * (the house's amenities, else the town's commons) and uses it by the
 * verbs a player uses, and `NPC.returnFromFending()` brings the body back to
 * where it was called from once nothing presses. One act a beat.
 *
 * ⭐ Declared once, on the person kind (`/platform/agent/person`), inherited by
 * every person row and visible there; a person who must not fend says
 * `{ remove: /lib/behavior/fends, why: … }` on their own row.
 *
 * ⭐ **Not presence-gated** (cast-in-winter W7): a body nobody watches
 * still drinks, eats and goes to the fire, on the nightly beat — by the
 * same acts, so its records are the ordinary ones and a watcher arriving
 * finds it where its needs put it. (The plan's arithmetic settle, D15, is
 * deferred to unobserved-economy-slate; this is the honest coarse twin.)
 */

import type { EngagementSlot } from '../activity/Engaged';
import type { BrainContext, BrainStatics } from './brain';
import type { TaskKind } from './Urgency';
import { Urgency } from './Urgency';
import { NPC } from '../npc/NPC';

export const brain = class {
  static label = 'fends';
  static kind: TaskKind = 'body';
  static summary =
    'Looks after its own body: dresses for the cold from the house pegs, ' +
    'goes to the fire when chilled, drinks and eats where its house or ' +
    'town provides, steps away to the restroom when it needs to go, goes to bed ' +
    'when tired (unless on watch), and goes back to its post.';
  static consumes: readonly string[] = ['water', 'food', 'warmth', 'rest'];
  static claims: readonly EngagementSlot[] = ['body'];
  static presenceGated = false;
  static ambient = false;

  static urgency(ctx: BrainContext): Urgency {
    const host = ctx.host;
    if (!(host instanceof NPC)) return new Urgency('idle');
    // Out of the story is out of time: nowhere has no thirst to see to.
    if (host.isOutOfStory()) return new Urgency('idle');
    const worst = host.worstDiscomfort();
    // ⭐ A restroom errand ends when it is done (sanitation W10): the rest is
    // seen to from the post — a hand cold in an unheated lounge never came back.
    // It presses: the post is unattended until it is back (another wanted
    // task — the rail — kept a barkeep standing in the restroom).
    if (host.isAwayForRelief() && worst?.kind !== 'relief') return new Urgency('pressing', 'goes back to work');
    // Nobody gets up from their supper for a small thing, or to go and stand about.
    if (host.currentMeal() !== null && (!worst || worst.urgency.band === 'wanted')) return new Urgency('idle');
    if (worst) return worst.urgency;
    // Nothing presses, and it is away from where it was: go back.
    return host.isAwayFending() ? new Urgency('wanted', 'goes back to work') : new Urgency('idle');
  }

  static async act(ctx: BrainContext): Promise<void> {
    const host = ctx.host;
    if (!(host instanceof NPC)) return;
    const worst = host.worstDiscomfort();
    if (worst && !(host.isAwayForRelief() && worst.kind !== 'relief')) {
      await host.seeTo(worst.kind);
      return;
    }
    await host.returnFromFending();
  }
} satisfies BrainStatics;
