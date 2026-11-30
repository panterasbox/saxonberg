/**
 * ModeratedMixin — **a player body answers for its account under
 * moderation** (moderation-go-live N9, D2).
 *
 * The one admission question every producer of text another player reads
 * asks of the speaker, at the moment the expression is composed and before
 * a byte leaves: {@link Moderated.expressionRefusal}. `say`, `shout`,
 * `whisper`, an emote, a channel post, a group or one-to-one DM, a call, a
 * broadcast, a relayed Twitch line — and the durable text others read
 * (D19): a forum post or reply, a press release, a wiki page, a status line,
 * a program's title, an on-air topic. Nine controllers deciding would be
 * P5, and a rule added later would miss one; a scene cannot ask, because a
 * scene does not know which bytes the player typed.
 *
 * ⭐ **Composed on `Avatar` only.** An NPC has no account and is never
 * sanctioned, so a producer's `MixinApi.isModerated(speaker)` is the
 * ordinary mixin narrowing — not a guard — and every host of this mixin
 * can be sanctioned.
 *
 * In order, the question asks (W1 built the second, W2 the third; the
 * others land with their waves): the host's filter → **the subject's acts in force that
 * cover where the expression lands** (a mute refuses everything; an
 * emote-only hold refuses any typed text and any free slot) → the node's
 * mode → automod.
 *
 * ⭐ **The record is the truth, and the live cache is the registry's.**
 * The body keeps no copy of its sanctions: it reads its account's warmed
 * acts from `ModerationApi.activeSanctions` on every question, so every
 * body of an account sees an act the moment it lands, with nothing to
 * restamp, and a lapsed mute is lapsed because its end passed — nothing
 * lifts it.
 *
 * Module category: a mixin (`lib/moderation/`). See
 * docs/subsystems/moderation.md.
 */

import type { MixinConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { Refusal } from '../errors';
import type { User } from '../identity/User';
import { ModerationNode } from './ModerationNode';
import type { ModerationSubject } from './Sanction';
import { MixinApi } from '../../api/mixin';
import { Mml } from '../../api/mml';
import { CommandApi } from '../../api/command';
import { ModerationApi } from '../../api/moderation';

/**
 * ⭐ One expression, as its producer composed it — what moderation needs
 * to know about it and nothing else.
 */
export interface Expression {
  /** Speech (any typed words) or an emote (authored bytes, maybe with fills). */
  kind: 'speech' | 'emote';
  /**
   * Where it lands. Absent: where the speaker stands. A DM, a forum post
   * or a press release lands at no place and no channel — `realm`, which
   * only a realm-wide act covers.
   */
  node?: ModerationNode;
  /** The producer's words for that node (`Help`), for the notice. */
  where?: string;
  /** The bytes the person typed, or null when every byte is authored. */
  text: string | null;
  /** The slots filled with the person's own words (an emote's manner). */
  freeSlots: readonly string[];
  /** One person, privately — a one-to-one DM (the host filter exempts it). */
  private: boolean;
}

/**
 * The account behind the body. ⚠ Supplied by the HOST, which is always an
 * `Avatar` (this mixin composes nowhere else); the inner composition this
 * mixin wraps does not declare them.
 */
interface ModeratedHost {
  getUser(): User | undefined;
  getPlayerId(): string;
}

export interface Moderated {
  /** Who this body answers for: its account, else its guest principal. */
  moderationSubject(): ModerationSubject;
  /**
   * ⭐ May this expression leave? `null` means go; otherwise the refusal —
   * the notice of the act in force (what, which rule, which seat, until
   * when, how to appeal). Asked by the producer before anything is sent;
   * the producer throws or returns it, and nothing reaches anyone.
   */
  expressionRefusal(expr: Expression): Refusal | null;
  /**
   * The notices the person is owed at the door: one per act in force on
   * their account, worded by its row.
   */
  owedNotices(): Promise<Mml[]>;
}

export function ModeratedMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class ModeratedMixin extends Base implements Moderated {
    static _mixinName = 'ModeratedMixin';

    moderationSubject(): ModerationSubject {
      const host = this as unknown as ModeratedHost & Stuff;
      const user = host.getUser();
      const userId = user ? String((user as { _id?: unknown })._id ?? '') : '';
      const playerId = host.getPlayerId();
      const name = MixinApi.isNamed(host) ? host.getName() : '';
      return {
        // A guest has no account and may have no character id either: its
        // principal is the body itself, which dies with the session.
        key: userId !== '' ? `account:${userId}` : `guest:${playerId !== '' ? playerId : host.stuffId}`,
        playerId: playerId !== '' ? playerId : null,
        name,
      };
    }

    /**
     * See {@link Moderated.expressionRefusal}.
     *
     * @nothing no act in force covers where the expression lands, and the
     * node's mode admits it: it goes.
     */
    expressionRefusal(expr: Expression): Refusal | null {
      const key = this.moderationSubject().key;
      const node = expr.node ?? this.standingNode();
      const now = ModerationApi.now();
      for (const sanction of ModerationApi.activeSanctions(key)) {
        if (!sanction.covers(node)) continue;
        // The words for where the act holds: the producer's, when the act
        // is held exactly where the line lands; else the act's own node.
        const where =
          sanction.node().equals(node) && expr.where ? expr.where : sanction.node().label();
        switch (sanction.act()) {
          case 'mute':
            return sanction.noticeFor(now, where);
          case 'emote-only':
            if (expr.text !== null || expr.freeSlots.length > 0) {
              return sanction.noticeFor(now, where);
            }
            continue;
          default:
            // A ban is the mover's question (D6) and a slow hold is
            // automod's; neither refuses a line by itself.
            continue;
        }
      }
      // The node's own mode: emote-only, or slow (D15, W2).
      return ModerationApi.modeRefusal(key, node.key(), expr.text !== null || expr.freeSlots.length > 0, expr.where);
    }

    async owedNotices(): Promise<Mml[]> {
      const key = this.moderationSubject().key;
      const now = ModerationApi.now();
      const out: Mml[] = [];
      for (const sanction of ModerationApi.activeSanctions(key)) {
        const notice = sanction.noticeFor(now);
        const worded = await CommandApi.wordReason(notice.reason, notice.facts);
        if (worded) out.push(worded.line);
        else out.push(Mml.text(`Moderation entry ${sanction.entry()} is in force on your account.`));
      }
      return out;
    }

    /** The node where this body stands — its enclosing place — else the realm. */
    private standingNode(): ModerationNode {
      const self = this as unknown as Stuff;
      const place = MixinApi.isContainable(self) ? self.getEnclosingPlace() : null;
      const path = place ? (place.getIdentityPath() ?? place.getTemplatePath()) : null;
      return path && path.startsWith('/') ? new ModerationNode(`place:${path}`) : new ModerationNode('realm');
    }
  };
}
