/**
 * EmoteGrammar — types + runtime for the emote-substrate's authoring
 * surface (slot vocabulary) and dispatch surface (binding + rendering).
 *
 * Authors describe each emote with a single Liquid template plus a slot
 * map. Slots are typed: `stuff` slots resolve via MQL to a Stuff ref,
 * `free` slots accept arbitrary text, and `enum` slots take a word from a
 * closed list — inline `values`, or a `vocabulary` document read by path
 * (the manner vocabulary, `/expression/vocabularies/manners`). An `open`
 * enum also takes any other words, which are then the person's own: the
 * FREE fills an emote-only hold refuses (moderation-go-live D15). At
 * dispatch time
 * `EmoteGrammarRunner.bind` walks the speaker's tokens against the slot
 * declarations; `EmoteGrammarRunner.render` produces per-audience prose
 * by pre-binding `actor` / `target` / `s` / `es` / `ies` differently for
 * self / peer / target.
 *
 * NOT a verb conjugator or template-cascade engine. One Liquid template
 * per emote handles all slot-presence permutations via Liquid
 * conditionals.
 */

import type { Stuff } from '../stuff/Stuff';
import { Mml } from '../../api/mml';
import { ProseApi } from '../../api/prose';
import { MqlApi } from '../../api/mql';
import { MixinApi } from '../../api/mixin';
import type { CommandGiver } from '../command/CommandGiver';
import type { Emote } from './Emote';

/**
 * Slot kind vocabulary. The slate's `literal` kind was dropped — it is
 * redundant with the template text the author writes. ⭐ `enum` is the
 * moderation foundation (moderation-go-live N11): a fill from its list is
 * authored bytes, which is what lets a person held to emotes keep dancing
 * *happily* and never *anything they type*.
 */
export type SlotKind = 'stuff' | 'free' | 'enum';

export interface EmoteSlot {
  kind: SlotKind;
  optional?: boolean;
  /**
   * For `stuff` slots only. Scope defaults to `'online'` (universal ESP
   * target delivery — the target needn't be in the room). Override with
   * a finer scope when desired.
   */
  scope?: string;
  /**
   * For `enum` slots: the path of an `emote-vocabulary` document whose
   * `words` the slot takes (read by path, kept by the `SoulCatalogue`).
   */
  vocabulary?: string;
  /** For `enum` slots: words taken inline, beside (or instead of) a vocabulary. */
  values?: string[];
  /**
   * For `enum` slots: also take words outside the list. They bind like a
   * `free` fill and are reported as free — an emote-only hold refuses
   * them; nobody else notices the difference.
   */
  open?: boolean;
}

export interface EmoteGrammar {
  slots: Record<string, EmoteSlot>;
  /** Single Liquid template handling all slot-presence permutations. */
  template: string;
  /**
   * Optional irregular-verb override. When absent the engine binds
   * `s` / `es` / `ies` per audience; authors using the helpers cover
   * the regular cases. When present, the renderer additionally binds
   * `verbForm` directly (`self` for `actor=you`, `third` for
   * `actor=name`).
   */
  verbForm?: { self: string; third: string };
}

export interface BoundEmote {
  target: Stuff | null;
  fills: Record<string, string>;
  /**
   * The slots filled with the person's own words: every `free` fill, and
   * an `open` enum's fill from outside its list (D15). An emote-only hold
   * refuses an emote with any.
   */
  freeSlots: string[];
}

export type Audience = 'self' | 'peer' | 'target';

export class EmoteGrammarRunner {
  /**
   * ⭐⭐ **A runner bound to the emote it runs.** `bind` and `render`
   * were statics taking the emote as their first argument — a verb whose
   * subject is a world object, which `lint:object-verbs` counts and the
   * author-surface projection drops. Binding the emote at construction
   * puts both verbs on an object, the shape `new Freshness(slot).load()`
   * and `new Condition(data).matchesItem(x)` already ship.
   */
  constructor(private readonly emote: Emote) {}

  /**
   * Bind a speaker's positional tokens against the emote's slot
   * declarations. Iterates slots in YAML order, trying to consume one
   * token per slot. Skip-on-mismatch for optional `stuff` slots that
   * fail to resolve. Required slots that don't bind raise.
   *
   * For `stuff` slots, target resolution uses `MqlApi.resolveOne` at
   * the slot's `scope` (default `'online'`). For `free` slots whose
   * declaration is the last one, the rest of the tokens are
   * consumed greedily.
   *
   * Heuristic: the conventional shape is `verb [stuff-slot] [free-slot]`
   * — i.e. one target then a manner clause. The binder honors that
   * with skip-on-mismatch on optional `stuff` slots so
   * `wave happily` (no target, manner is "happily") works against
   * the same grammar as `wave iffy` (target, no manner).
   */
  /** Does `target`, standing somewhere else, block `speaker` (D9)? */
  private static closedTo(speaker: Stuff, target: Stuff): boolean {
    if (!MixinApi.isContacts(target) || !target.blocks(speaker)) return false;
    return !(MixinApi.isSoul(speaker) && speaker.sharesPlaceWith(target));
  }

  public bind(tokens: string[], speaker: Stuff): BoundEmote {
    const emote = this.emote;
    if (!MixinApi.isCommandGiver(speaker)) {
      throw new Error(
        `EmoteGrammarRunner.bind: speaker ${speaker.stuffId} is not a CommandGiver`,
      );
    }
    const giver = speaker as Stuff & CommandGiver;
    const slots = Object.entries(emote.grammar.slots);
    const fills: Record<string, string> = {};
    let target: Stuff | null = null;
    let cursor = 0;

    const isLastSlot = (idx: number): boolean => idx === slots.length - 1;

    for (let i = 0; i < slots.length; i++) {
      const slotEntry = slots[i]!;
      const [name, spec] = slotEntry;
      if (cursor >= tokens.length) {
        if (spec.optional) continue;
        throw new EmoteBindError(
          `Missing required slot '${name}' for emote '${emote.verb}'.`,
        );
      }
      if (spec.kind === 'stuff') {
        const scope = spec.scope ?? 'online';
        const result = MqlApi.resolveOne(tokens[cursor]!, {
          commandGiver: giver,
          scope,
        });
        // ⭐ Someone elsewhere who blocks the speaker is not found
        // (moderation-go-live D9): the emote binds exactly as though they
        // were not in the world. In the room, the room carries it.
        const found =
          result.stuff && !EmoteGrammarRunner.closedTo(speaker, result.stuff) ? result.stuff : null;
        if (found) {
          fills[name] = found.getPresentation();
          if (!target) target = found;
          cursor++;
        } else if (spec.optional) {
          // Skip-on-mismatch: leave the cursor; next slot may consume it.
          continue;
        } else {
          throw new EmoteBindError(
            `Could not resolve '${tokens[cursor]}' for slot '${name}' on emote '${emote.verb}'.`,
          );
        }
      } else {
        // `free` and `enum` slots: greedy if last, single token otherwise.
        if (isLastSlot(i)) {
          fills[name] = tokens.slice(cursor).join(' ');
          cursor = tokens.length;
        } else {
          fills[name] = tokens[cursor]!;
          cursor++;
        }
        // A closed enum takes only its own words.
        if (spec.kind === 'enum' && spec.open !== true && !emote.slotAdmits(name, fills[name]!)) {
          throw new EmoteBindError(
            `'${fills[name]}' is not a ${name} '${emote.verb}' takes.`,
          );
        }
      }
    }
    return { target, fills, freeSlots: emote.freeSlotsOf(fills) };
  }

  /**
   * Render the emote for one audience. Pre-binds audience-specific
   * `actor` / `target` / `s` / `es` / `ies` variables (and `verbForm`
   * when the grammar carries one), then runs the template through
   * `ProseApi.format`. The Mml-aware output escape ensures Mml
   * fragments emit verbatim while raw strings (slot fills) get the
   * five-entity escape.
   */
  public render(bound: Omit<BoundEmote, 'freeSlots'>, audience: Audience, actor: Stuff): Mml {
    const ctx = buildRenderContext(this.emote, bound, audience, actor);
    return ProseApi.format(this.emote.grammar.template, ctx);
  }
}

export class EmoteBindError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EmoteBindError';
  }
}

function buildRenderContext(
  emote: Emote,
  bound: Omit<BoundEmote, 'freeSlots'>,
  audience: Audience,
  actor: Stuff,
): Record<string, unknown> {
  const actorName = Mml.actor(actor);
  const target = bound.target;
  const targetName = target ? Mml.actor(target) : null;

  const ctx: Record<string, unknown> = { ...bound.fills };

  if (audience === 'self') {
    ctx.actor = Mml.fromMarkup('You');
    ctx.actorPossessive = Mml.fromMarkup('your');
    ctx.s = '';
    ctx.es = '';
    ctx.ies = 'y';
  } else {
    ctx.actor = actorName;
    ctx.actorPossessive = Mml.fromMarkup(`${escapeName(actor)}'s`);
    ctx.s = 's';
    ctx.es = 'es';
    ctx.ies = 'ies';
  }

  if (target) {
    if (audience === 'target') {
      ctx.target = Mml.fromMarkup('you');
      ctx.targetPossessive = Mml.fromMarkup('your');
    } else {
      ctx.target = targetName;
      ctx.targetPossessive = Mml.fromMarkup(`${escapeName(target)}'s`);
    }
  }

  if (emote.grammar.verbForm) {
    ctx.verbForm =
      audience === 'self'
        ? emote.grammar.verbForm.self
        : emote.grammar.verbForm.third;
  }

  return ctx;
}

function escapeName(stuff: Stuff): string {
  // Escape the display name in HTML-safe form for the possessive
  // helpers. `Stuff.getPresentation()` returns a plain string;
  // wrapping in apostrophe-s without escaping would inject any
  // ampersand or angle-bracket lurking in a player name.
  const raw = stuff.getPresentation();
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
