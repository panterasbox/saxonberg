/**
 * CitizenMixin — **a played body is a citizen of the Compact**: it answers
 * for its account under the realm's moderation, and it has the realm's
 * institutions to use, wherever it stands (the court build merged the two,
 * 2026-12-04 — one host, one reason: membership).
 *
 * ⭐ **Membership is the agent's, not the place's.** A jurisdiction you are
 * IN is derived from where you stand, but the realm's membership holds
 * everywhere — in a cell, at the sign-in screen, in any epoch — so its verbs
 * cannot be granted by a place, and the realm's court cannot hang on a device
 * (an accused is never stranded). The fiction's jurisdictions are another
 * layer: their verbs come from the app each locality publishes
 * (docs/slates/society/locality-app-slate.md).
 *
 * **The rights: the verbs of membership** ({@link CitizenMixin.commandContributions}):
 * `court` (the realm's court — the docket, a case, pleading or contesting
 * your own), `office` (the Compact's seats — a public roster; `assign` and
 * `vacate` carry their own founding-authority validator), `committee` (who
 * holds title over a subdivision), `mod` (a seat's moderation acts — the
 * gate is the SEAT, so the verb is every citizen's and `ModerationApi`
 * refuses anyone whose seats grant nothing), `conduct` (the code, reports,
 * the public log) and `government` (the jurisdictions over where you stand
 * and your residency — until the localities publish their own apps). Each
 * was on `PersonaMixin` until the court build; Persona is the self you
 * author and claim, not what you belong to.
 *
 * **The duties: answering under moderation** (moderation-go-live N9, D2).
 * The one admission question every producer of text another player reads
 * asks of the speaker, at the moment the expression is composed and before
 * a byte leaves: {@link Citizen.expressionRefusal}. `say`, `shout`,
 * `whisper`, an emote, a channel post, a group or one-to-one DM, a call, a
 * broadcast, a relayed Twitch line — and the durable text others read
 * (D19): a forum post or reply, a press release, a wiki page, a status line,
 * a program's title, an on-air topic. Nine controllers deciding would be
 * P5, and a rule added later would miss one; a scene cannot ask, because a
 * scene does not know which bytes the player typed.
 *
 * ⭐ **Composed on `Avatar` only.** An NPC has no account, is never
 * sanctioned and never votes, sits or sues (the Compact is players-only by
 * arithmetic, identity.md), so a producer's `MixinApi.isCitizen(speaker)` is
 * the ordinary mixin narrowing — not a guard — and every host of this mixin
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
 * Module category: a mixin (`lib/governance/`). See
 * docs/subsystems/moderation.md and docs/subsystems/court.md.
 */

import type { MixinConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { Refusal } from '../errors';
import type { User } from '../identity/User';
import type { Container } from '../spatial/Container';
import type Exit from '../boundary/Exit';
import type { TraversalGuard } from '../boundary/Exit';
import { ModerationNode } from '../moderation/ModerationNode';
import type { ModerationSubject } from '../moderation/Sanction';
import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';
import { Mml } from '../../api/mml';
import { CommandApi, type CommandContributions } from '../../api/command';
import { ModerationApi } from '../../api/moderation';
import { MessageApi } from '../../api/message';
import { ExecutionContextApi } from '../../api/execution-context';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';

/** Only the moderation logic releases a held line (with the text the record kept). */
const FromModerationLogic = SecurityPolicies.FromModule('/platform/idea/api/ModerationLogic#ModerationLogic');

/** Only the floor's subscription source asks a body for its own part — for that body's own session. */
const FromFloorSource = SecurityPolicies.FromModule('/platform/idea/source/FloorSource');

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
interface CitizenHost {
  getUser(): User | undefined;
  getPlayerId(): string;
  getClientState<T = unknown>(key: string): T;
  setClientState(key: string, value: unknown): void;
  pushClientStateUpdate(key: string, value: unknown): void;
}

export interface Citizen {
  /** Who this body answers for: its account, else its guest principal. */
  moderationSubject(): ModerationSubject;
  /**
   * ⭐ May this expression leave? `null` means go; otherwise the refusal —
   * the notice of the act in force (what, which rule, which seat, until
   * when, how to contest it in the court). Asked by the producer before anything is sent;
   * the producer throws or returns it, and nothing reaches anyone.
   */
  expressionRefusal(expr: Expression): Refusal | null;
  /**
   * The notices the person is owed at the door: one per act in force on
   * their account, worded by its row.
   */
  owedNotices(): Promise<Mml[]>;
  /**
   * ⭐ The floor as THIS body reads it, for its own session's Govern screen
   * alone — the source's read run AS ITSELF: its own part (positions, its
   * secret ballots read back by its own slip, its seats; owner, 2026-12-11)
   * and any scope of a body named by `in`, read with this body's own right
   * to read it (bodies D178: a private body's read is never one viewer's
   * shared with another).
   */
  ownFloor<T>(read: () => Promise<T>): Promise<T>;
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
   *
   * ⚠ Not `releaseHeld`: that is `CarryingMixin`'s (let go of what the hands
   * hold), which a person also composes — the gated one shadowed it, and a
   * player going under threw a SecurityError out of Vitals and took the
   * server down (alpha-places drive run 5).
   */
  releaseHeldLine(commandText: string): Promise<void>;
  /**
   * ⭐ Project whether this person holds a seat that may moderate onto the
   * `moderates` client-state key (moderation-go-live W9) — the line menu's
   * **Moderate** item. Read at entry and pushed again when a hire lands;
   * a dismissal shows at the next entry (the item is a hint: the act is
   * gated on the seat again, and refuses with `moderation-not-seated`).
   */
  refreshModerates(): Promise<void>;
}

// mixin-order: outside EquanimityMixin -- onMoved: this layer's answer stands over the inner one's
export function CitizenMixin<TBase extends MixinConstructor>(Base: TBase) {
  // Declared-then-returned (the Posed shape) so `releaseHeldLine` may carry its
  // gate — a class EXPRESSION cannot carry a method decorator.
  class CitizenMixin extends Base implements Citizen {
    static _mixinName = 'CitizenMixin';

    /** ⭐ The verbs of membership in the Compact — read off a command giver's `self`. */
    static commandContributions: CommandContributions = {
      self: [
        'platform/cmd/civics/court.yaml',
        'platform/cmd/governance/office.yaml',
        // ⭐ The archive: innate to every citizen, as `office` is — its acts
        // are public. Nothing here opens a copy; that takes both key shares,
        // on the box.
        'platform/cmd/governance/archive.yaml',
        // ⭐ The legislature's bills: innate to every citizen (the floor
        // build) — everyone sits in all three houses; the acts are refused
        // by the model, never hidden.
        'platform/cmd/governance/bill.yaml',
        // ⭐ The houses: anyone reads them; only a house's Speaker acts.
        'platform/cmd/governance/chamber.yaml',
        // ⭐ The houses' elections: anyone reads them; a member stands,
        // closes nominations and votes; the Clerk of the Courts attests.
        'platform/cmd/governance/election.yaml',
        'platform/cmd/system/committee.yaml',
        'platform/cmd/system/mod.yaml',
        'platform/cmd/system/conduct.yaml',
        'platform/cmd/civics/government.yaml',
      ],
      peers: [],
      environment: [],
    };

    /** See {@link Citizen.refreshModerates}. */
    async refreshModerates(): Promise<void> {
      const host = this as unknown as CitizenHost;
      const moderates = await ModerationApi.moderates((this as unknown as Stuff).stuffId);
      if (host.getClientState<boolean>('moderates') === moderates) return;
      host.setClientState('moderates', moderates);
      host.pushClientStateUpdate('moderates', moderates);
    }

    moderationSubject(): ModerationSubject {
      const host = this as unknown as CitizenHost & Stuff;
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
     * See {@link Citizen.expressionRefusal}.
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

    /** See {@link Citizen.releaseHeldLine}. Run as this body's own command, so nothing compels it. */
    @CallSecurity(FromModerationLogic)
    async releaseHeldLine(commandText: string): Promise<void> {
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
      const user = (this as unknown as CitizenHost).getUser() as (User & { createdAt?: Date | string }) | undefined;
      const made = user?.createdAt;
      if (made === undefined || made === null) return null;
      const ms = new Date(made).getTime();
      return Number.isFinite(ms) ? ms : null;
    }

    /**
     * See {@link Citizen.ownFloor}. Run as this body itself, so the floor
     * reads THIS body's position, slip and seats — and a body's books with
     * THIS body's right to read them — and nobody else's. Only the floor's
     * source calls it, with its own read.
     */
    @CallSecurity(FromFloorSource)
    async ownFloor<T>(read: () => Promise<T>): Promise<T> {
      return ExecutionContextApi.runAsSelf(read);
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
     * See {@link Citizen.beforeTraverse}. Chains any inner
     * `beforeTraverse` (combat's flee) AFTER its own say, so a barred door
     * costs no parting shot.
     */
    beforeTraverse(via: Exit): TraversalGuard {
      const barred = this.placeBanAt(CitizenMixin.farSideNode(via));
      if (barred !== null) {
        // The notice is the `moderation-banned-here` row's; this hook is
        // sync, so the crossing words it (`traverse`, D25).
        const notice = barred.noticeFor(ModerationApi.now(), via.farSideName());
        return {
          ok: false,
          gate: 'veto',
          refusal: notice,
          context: { reason: notice.reason, entry: barred.entry() },
        };
      }
      const inner = (Base.prototype as { beforeTraverse?: (v: Exit) => TraversalGuard }).beforeTraverse;
      return typeof inner === 'function' ? inner.call(this, via) : { ok: true };
    }

    /** See {@link Citizen.onMoved}. Chains any inner `onMoved` witness first. */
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
        console.warn(`CitizenMixin: could not put ${bodyId} out of a banned place:`, err);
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
  return CitizenMixin;
}
