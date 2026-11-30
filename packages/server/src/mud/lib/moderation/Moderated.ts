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
 * In order, the question asks: the host's filter (W6; a one-to-one DM is
 * exempt) → **the subject's acts in force that cover where the expression
 * lands** (a mute refuses everything; an emote-only hold refuses any typed
 * text and any free slot) → the node's mode (W2) → automod (W6: a slow
 * hold, a first-hour link, a flood; the circuit breaker counts what it
 * admits).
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
import type { Container } from '../spatial/Container';
import type Exit from '../boundary/Exit';
import type { TraversalGuard } from '../boundary/Exit';
import { ModerationNode } from './ModerationNode';
import type { ModerationGrant, ModerationSubject } from './Sanction';
import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';
import { Mml } from '../../api/mml';
import { CommandApi } from '../../api/command';
import { ModerationApi } from '../../api/moderation';
import { MessageApi } from '../../api/message';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';

/** Only the moderation logic releases a held line (with the text the record kept). */
const FromModerationLogic = SecurityPolicies.FromModule('/platform/idea/api/ModerationLogic#ModerationLogic');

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
  /** What those free slots were filled with — the host's filter reads these words too. */
  fills?: readonly string[];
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
  moderationGrants(): Promise<ModerationGrant[]>;
  getClientState<T = unknown>(key: string): T;
  setClientState(key: string, value: unknown): void;
  pushClientStateUpdate(key: string, value: unknown): void;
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
  /**
   * ⭐ The place ban is the MOVER's say (D6): walking into a place an act
   * in force bars you from is refused here, at `traverse` step 2, before
   * anything moves — and before a fight's parting shot.
   */
  beforeTraverse(via: Exit): TraversalGuard;
  /**
   * ⭐ Every other way in (W4 census: a teleport, `goto`, a TPA ride, a
   * spell, a current, a restore at login, being carried): arriving where a
   * ban holds puts the body out again, told why. The ban is *a place you
   * cannot be*, so it is asked wherever the body comes to stand.
   */
  onMoved(from: (Stuff & Container) | null, to: (Stuff & Container) | null): void;
  /**
   * ⭐ A line automod held, released by a seat (`mod entry <#> --release`):
   * the command this person typed runs again as their own — their words,
   * their body, nothing changed. Only the moderation logic may ask it, and
   * only with the text the record kept.
   */
  releaseHeld(commandText: string): Promise<void>;
  /**
   * ⭐ Project whether this person holds a seat that may moderate onto the
   * `moderates` client-state key (moderation-go-live W9) — the line menu's
   * **Moderate** item. Read at entry and pushed again when a hire lands;
   * a dismissal shows at the next entry (the item is a hint: the act is
   * gated on the seat again, and refuses with `moderation-not-seated`).
   */
  refreshModerates(): Promise<void>;
}

export function ModeratedMixin<TBase extends MixinConstructor>(Base: TBase) {
  // Declared-then-returned (the Posed shape) so `releaseHeld` may carry its
  // gate — a class EXPRESSION cannot carry a method decorator.
  class ModeratedMixin extends Base implements Moderated {
    static _mixinName = 'ModeratedMixin';

    /** See {@link Moderated.refreshModerates}. */
    async refreshModerates(): Promise<void> {
      const host = this as unknown as ModeratedHost;
      const moderates = (await host.moderationGrants()).length > 0;
      if (host.getClientState<boolean>('moderates') === moderates) return;
      host.setClientState('moderates', moderates);
      host.pushClientStateUpdate('moderates', moderates);
    }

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
      const subject = this.moderationSubject();
      const key = subject.key;
      const node = expr.node ?? this.standingNode();
      const now = ModerationApi.now();
      // 1. The host's filter (D12) — every shared surface; a one-to-one DM
      // is exempt. Its refusals count toward automod's flag.
      if (!expr.private) {
        for (const words of [expr.text, ...(expr.fills ?? [])]) {
          if (words === null || words === undefined) continue;
          const filtered = ModerationApi.hostFilterRefusal(words);
          if (filtered === null) continue;
          ModerationApi.automodRefusal(node.key(), subject, { text: null, accountCreatedAt: null, filtered: true });
          return filtered;
        }
      }
      // 2. The acts in force on the account that cover where it lands.
      for (const sanction of ModerationApi.activeSanctions(key)) {
        if (!sanction.covers(node)) continue;
        // The words for where the act holds: the producer's, when the act
        // is held exactly where the line lands; else the act's own node.
        const where =
          sanction.node().equals(node) && expr.where ? expr.where : sanction.node().label();
        switch (sanction.act()) {
          case 'mute':
            return sanction.noticeFor(now, where);
          case 'ban':
            // A ban from a channel (or the realm) bars posting there; a
            // place ban is the mover's question (D6) — a body is never
            // standing where one holds, so it says nothing to a line.
            if (sanction.node().kind() === 'place') continue;
            if (!sanction.holdsCharacter(this.moderationSubject().playerId)) continue;
            return sanction.noticeFor(now, where);
          case 'emote-only':
            if (expr.text !== null || expr.freeSlots.length > 0) {
              return sanction.noticeFor(now, where);
            }
            continue;
          default:
            // A slow hold is automod's; it refuses no line by itself.
            continue;
        }
      }
      // 3. The node's own mode: emote-only, or slow (D15, W2).
      const mode = ModerationApi.modeRefusal(key, node.key(), expr.text !== null || expr.freeSlots.length > 0, expr.where);
      if (mode !== null) return mode;
      // 4. Automod (D16): a slow hold, a first-hour link, a flood; the breaker counts what it admits.
      return ModerationApi.automodRefusal(node.key(), subject, {
        text: expr.text,
        accountCreatedAt: this.accountCreatedAt(),
        ...(expr.where !== undefined ? { where: expr.where } : {}),
      });
    }

    /** See {@link Moderated.releaseHeld}. Run as this body's own command, so nothing compels it. */
    @CallSecurity(FromModerationLogic)
    async releaseHeld(commandText: string): Promise<void> {
      const self = this as unknown as Stuff;
      MessageApi.scene(self)
        .topic('session.notice')
        .toSelf(Mml.compose`A moderator released the line automod held: ${commandText}`)
        .send();
      if (MixinApi.isCommandGiver(self)) await self.executeCommand(commandText);
    }

    /**
     * When the account was made (real ms) — automod's first hour — or null
     * when the body carries no account record (an NPC never asks; a unit
     * world's body may have none).
     */
    private accountCreatedAt(): number | null {
      const user = (this as unknown as ModeratedHost).getUser() as (User & { createdAt?: Date | string }) | undefined;
      const made = user?.createdAt;
      if (made === undefined || made === null) return null;
      const ms = new Date(made).getTime();
      return Number.isFinite(ms) ? ms : null;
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

    /**
     * See {@link Moderated.beforeTraverse}. Chains any inner
     * `beforeTraverse` (combat's flee) AFTER its own say, so a barred door
     * costs no parting shot.
     */
    beforeTraverse(via: Exit): TraversalGuard {
      const barred = this.placeBanAt(ModeratedMixin.farSideNode(via));
      if (barred !== null) {
        // ⚠ A crossing's refusal is prose (`TraversalGuard.reason`), and
        // this hook is sync, so the notice's facts are set in the
        // `moderation-banned-here` row's own sentence here.
        const f = barred.noticeFor(ModerationApi.now(), via.farSideName()).facts as Record<string, unknown>;
        return {
          ok: false,
          gate: 'veto',
          reason:
            `You are banned from ${String(f.where)} by ${String(f.seat)} (${String(f.rule)}), ` +
            `${String(f.until)}. To appeal, type \`conduct appeal ${barred.entry()}\`.`,
          context: { reason: 'moderation-banned-here', entry: barred.entry() },
        };
      }
      const inner = (Base.prototype as { beforeTraverse?: (v: Exit) => TraversalGuard }).beforeTraverse;
      return typeof inner === 'function' ? inner.call(this, via) : { ok: true };
    }

    /** See {@link Moderated.onMoved}. Chains any inner `onMoved` witness first. */
    onMoved(from: (Stuff & Container) | null, to: (Stuff & Container) | null): void {
      const sup = (Base.prototype as {
        onMoved?: (f: (Stuff & Container) | null, t: (Stuff & Container) | null) => void;
      }).onMoved;
      if (typeof sup === 'function') sup.call(this, from, to);
      if (to === null) return;
      if (this.placeBanAt(this.standingNode()) === null) return;
      const bodyId = (this as unknown as Stuff).stuffId;
      // After the move that brought it here has finished: the walk out is
      // a move of its own.
      void ModerationApi.enforcePlaceBan(bodyId).catch((err: unknown) => {
        console.warn(`ModeratedMixin: could not put ${bodyId} out of a banned place:`, err);
      });
    }

    /**
     * The ban in force that bars this body from `node`, or null.
     *
     * @nothing no place ban covering `node` holds this character: it may stand there.
     */
    private placeBanAt(node: ModerationNode | null) {
      if (node === null || node.kind() !== 'place') return null;
      const subject = this.moderationSubject();
      for (const s of ModerationApi.activeSanctions(subject.key)) {
        if (s.act() !== 'ban' || s.node().kind() !== 'place') continue;
        if (s.covers(node) && s.holdsCharacter(subject.playerId)) return s;
      }
      return null;
    }

    /**
     * Where a way leads, as a node, WITHOUT resolving it: the resident far
     * side's own path when it is standing, else the path the way names.
     * ⚠ A deferred way (a dorm door, a floor stair) names its class
     * template, not the instance — a ban on the building's extent still
     * covers it; a ban on one instanced room is asked by `onMoved` on
     * arrival instead.
     */
    private static farSideNode(via: Exit): ModerationNode | null {
      const path = via.getDestinationTemplatePath();
      if (!path || !path.startsWith('/')) return null;
      const live = StuffApi.findByIdentityPath(path)[0] ?? StuffApi.findByTemplatePath(path);
      const own = live ? (live.getIdentityPath() ?? live.getTemplatePath()) : null;
      return new ModerationNode(`place:${own && own.startsWith('/') ? own : path}`);
    }

    /** The node where this body stands — its enclosing place — else the realm. */
    private standingNode(): ModerationNode {
      const self = this as unknown as Stuff;
      const place = MixinApi.isContainable(self) ? self.getEnclosingPlace() : null;
      const path = place ? (place.getIdentityPath() ?? place.getTemplatePath()) : null;
      return path && path.startsWith('/') ? new ModerationNode(`place:${path}`) : new ModerationNode('realm');
    }
  }
  return ModeratedMixin;
}
