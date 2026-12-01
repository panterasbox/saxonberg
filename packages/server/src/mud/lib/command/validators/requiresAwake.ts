/**
 * requiresAwake — verb-level precondition (sleep D4). Refuses the command
 * while the giver is ASLEEP — and only then: an unconscious or dying body
 * passes, so the perception and posture verbs that carry this (and not
 * `requiresConscious`) keep working for a dying player.
 *
 * ⭐ Asleep, the body is taken: `look`, `stand`, `open`, `wear` and the
 * other body verbs refuse with *"You are asleep."*; the mind's verbs
 * (`dm`, `reply`, `chat`, `help`, `wake`, …) do not carry it.
 * `lint:command-views` requires every view to list this or
 * `requiresConscious`, unless its category or the named list exempts it,
 * so a verb added later cannot silently work asleep.
 *
 * Sibling of `requiresConscious`, which also refuses the asleep case with
 * the same words. A non-vitals giver (no body) passes.
 */

import type { CommandValidator } from "../../../api/command";
import { MixinApi } from "../../../api/mixin";

const validator: CommandValidator = (context) => {
  const giver = context.commandGiver;
  if (!MixinApi.isVitals(giver)) return undefined;
  // The record first (cheap, and safe on any vitals host); then the answer,
  // so a sleeper who is also under reads as unconscious, not asleep.
  if (!giver.isSleeping()) return undefined;
  return giver.getConsciousness() === "asleep" ? "You are asleep." : undefined;
};

export default validator;
