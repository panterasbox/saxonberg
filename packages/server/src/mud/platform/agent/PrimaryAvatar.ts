/**
 * ⭐⭐ **The body of record** — the avatar that lasts.
 *
 * The concrete twin of the abstract family root
 * ([lib/character/Avatar](../../lib/character/Avatar)). It is what the
 * seed row's `class:` names, what `PlayerApi` registers, what
 * `holder_snapshots` holds, and what the estate escheats. Its two
 * siblings — `ShadeAvatar` and `SandboxAvatar` — are the same person in another
 * phase of play, and each borrows this one's identity without taking
 * its place.
 *
 * ⭐ Everything a player can DO lives on the abstract root, where all
 * three bodies inherit it identically. What is here is exactly the
 * set of capabilities no other body has:
 *
 *   1. **it claims the registry slot** — `PlayerApi.registerAvatar`;
 *   2. **it drives the persistence spine** — restore-or-capture under
 *      its own identity path, plus the mortal-state backstop that
 *      makes *"a snapshot never hands back a body that cannot act"*
 *      unfalsifiable;
 *   3. **it saves on a timer** — the periodic autosave (sweep-2 H1): the
 *      only body with a record is the only body that saves.
 *
 * ⚠⚠ **Narrow on the ABSTRACT, not on this class.** `instanceof` this
 * class excludes shades and circle bodies, which are the same person;
 * an identity-keyed read that misses them is wrong, not merely narrow.
 * Import `Avatar` from `lib/character/Avatar` for every check that
 * means *is this somebody's body*.
 *
 * ⚠ Deliberately NOT a rung. An intermediary class between the root
 * and this one would hold a boolean its subclasses flip — an enum
 * wearing a class, which is the `Movable` mistake in a new costume. The
 * autosave is here because only this body has it, not because the
 * vessels switch it off.
 */

import Avatar, { type AvatarInitContext } from '../../lib/character/Avatar';
import { TemplatePaths } from '../../lib/paths';
import { PlayerApi } from '../../api/player';
import { ShellApi } from '../../api/shell';
import { ScheduleApi, type ScheduleHandle } from '../../api/schedule';
import { ExecutionContextApi } from '../../api/execution-context';
import { PersistableApi } from '../../api/persistable';
import { RecordApi } from '../../api/record';
import { StuffApi } from '../../api/stuff';
import { MixinApi } from '../../api/mixin';
import { ContainmentApi } from '../../api/containment';
import { DiagnosticApi } from '../../api/diagnostics';
import type { Stuff } from '../../lib/stuff/Stuff';

export default class PrimaryAvatar extends Avatar {
  /**
   * ⭐ The ONE authored row every played body is cloned from.
   *
   * It mirrors this class, as its two siblings' rows mirror theirs
   * (`/platform/agent/ShadeAvatar`,
   * `/platform/agent/sandbox/SandboxAvatar`).
   *
   * ⚠⚠ It lived at `/platform/agent/Avatar/seed` until 2026-10-01, and
   * both halves of that were fossils of a mechanism that no longer
   * exists. Back when a signup FORKED this row into a per-player row at
   * `/platform/agent/Avatar/<playerId>`, the namespace held rows and
   * `seed` was a reserved fake playerId guarding against colliding with
   * a real one. Writebacks are `holder_snapshots` now (the generalized
   * persistence spine), nothing forks anything, and
   * `/platform/agent/Avatar/` holds **no rows at all** — it is purely
   * the identity namespace. So the row was parked inside a namespace of
   * identities, wearing a fake id to avoid colliding with rows that
   * cannot exist.
   *
   * ⭐ The identity prefix itself is unchanged and stays
   * `/platform/agent/Avatar/<playerId>`: class is lineage, identity
   * path is identity, and the namespace is named for the FAMILY.
   */
  static readonly ROW_TEMPLATE_PATH = TemplatePaths.primaryAvatar;

  /**
   * Post-registration for **the body of record** — the only body that
   * claims the player's registry slot and the only one that writes a
   * snapshot. Both of those are capabilities of this one class, not a
   * rung in the hierarchy: there is no second body that registers, and
   * nothing to share them with.
   *
   * Stamps runtime-only references (user, playerId) from the
   * caller-supplied context, registers with PlayerApi so later lookups
   * by playerId resolve to this instance, and installs the v1
   * default-issuance loadout (currently just the AetherImplant in the
   * cranial slot) — before the spine on a first mint, after
   * materialize on a returning one.
   *
   * Default loadout install lives here — at clone time, alongside
   * the rest of the instance wiring — rather than in `Avatar.enter`
   * (which is session-start ceremony, not setup). When char-gen
   * ships, the loadout install moves there with the rest of
   * character creation.
   */
  public override async onCreate(
    context?: AvatarInitContext,
  ): Promise<void> {
    this.stampContext(context);

    // ⭐ The registry slot is CLAIMED HERE and nowhere else, because
    // this is the only body that holds it. A shade is registered later
    // by the death choreography, deliberately after the drained body
    // has been unregistered; a circle body never registers at all,
    // because the PARKED body of record keeps the slot for the whole
    // crossing. Neither needs to say no to anything — they simply do
    // not inherit the claim.
    //
    // Guests have no playerId and are not registered — they're
    // throwaway and looked up by nothing. (A guest's reserved-word name
    // comes from its transient template data, set by the applier.)
    if (this.playerId) {
      PlayerApi.registerAvatar(this);
    }

    // Born-with loadout BEFORE the spine only on a FIRST mint. A returning
    // avatar's snapshot carries its worn and carried gear (the phone in a
    // pocket), and the spine restore below re-places it. The returning path
    // runs the loadout AFTER materialize instead (below): the person's
    // installed list has already stood their apps up, and `installApp` is
    // idempotent, so nothing doubles; the wallet relinks its accounts.
    const spineKey = this.shouldPersist() ? this.getIdentityPath() : null;
    const hasSnapshot = spineKey
      ? await PersistableApi.hasRecord(spineKey, spineKey)
      : false;
    if (!hasSnapshot) {
      await this.installDefaultLoadout();
    }

    // Preserve the `onCreate` chain (the spine no longer auto-drives
    // here — D1). ⭐ Through the named seam, not `super.onCreate`:
    // the abstract root's own sequence is the VESSEL one (floor, chain,
    // calendar) and would install the floor a second time, before
    // materialize, which is the slot collision that bricks a relog.
    await this.chainOnCreate(context);

    // Drive the persistence spine LAST, after the born-with loadout is in
    // place, with an EXPLICIT key (D1). The key is this avatar's own
    // templatePath (`/platform/agent/Avatar/<playerId>`) — the self-owned singleton
    // owner, byte-identical to the pre-D1 scope-derived owner, so the record
    // `owner` column and the account-deletion cascade
    // (`deleteAllFor('/platform/agent/Avatar/<pid>')`) are unchanged. A returning login
    // materializes (restoring fields + carried inventory + worn gear + spawn
    // location, overriding the clone-time template defaults); a fresh signup
    // captures the first record. A guest's `shouldPersist()` is false, so
    // this is a no-op for guests.
    if (spineKey) {
      if (hasSnapshot) {
        await PersistableApi.materialize(this, spineKey);
        // A snapshot may never hand back a body that cannot act again.
        // Runs BEFORE the loadout re-provision below, which reads restored
        // gear and must not race the heal.
        await this.reconcileMortalState(spineKey);
        // Re-provision the born-with floor on top of the restored gear.
        // Idempotent (`installApp` by path); the wallet relinks.
        await this.installDefaultLoadout();
      } else {
        await PersistableApi.capture(this, spineKey);
      }
    }

    // ⭐ Re-arm the personal-calendar ping (D12): schedules are never
    // persisted, so a returning body re-books its next reminder from the
    // restored entries. An entry that came due while offline pings once
    // here (deferred-not-skipped). No-op for a fresh body with no entries.
    this.rescheduleCalendarPing();
  }

  /**
   * The terminal backstop that makes "a snapshot never hands back an
   * unusable body" unfalsifiable.
   *
   * A body whose snapshot carries `lifecycleState: 'dead'` cannot act:
   * `requiresAnimate` refuses `say`, `go`, `get` — forever, on every
   * subsequent login, because the dead state is itself persisted. That was
   * a live defect. Nothing in this build writes that state to a player
   * snapshot any more (the death choreography drains the body first and
   * records the arc on the identity instead), so reaching this method at
   * all means a record predates the fix or something upstream regressed.
   * Either way the only honest exit is to heal it — and to heal the
   * *record*, not just the instance, so the next login is clean too.
   *
   * Deliberately kept forever rather than deleted once the arc ships: it
   * costs one field read on a live path and it is what makes the invariant
   * hold against code that hasn't been written yet.
   */
  private async reconcileMortalState(spineKey: string): Promise<void> {
    if (this.getLifecycleState() !== "dead") return;

    console.warn(
      `Avatar.reconcileMortalState: healing a snapshot that restored ` +
        `${this.getPresentation()} (${spineKey}) as dead — a player body ` +
        `must never persist a dead lifecycle.`,
    );

    this.setLifecycleState("alive");
    this.setCauseOfDeath(null);
    this.resetVitalsToSpeciesBaseline();
    for (const condition of [...this.getConditions()]) {
      this.relieve(condition);
    }

    await this.recordDeed({
      template: "{{ who | name }} returned to the world.",
      vars: { who: this },
      tags: ["death", "recovery"],
    });

    await PersistableApi.capture(this, spineKey);
  }

  /**
   * Persistence opt-out (the spine's `shouldPersist` hook). A guest is
   * throwaway and persists nothing — the single point (alongside the
   * `save()` guard) that makes "zero guest persistence" hold across
   * materialize / capture / autosave / onDestruct.
   *
   * Chains to `super` so `PersistableMixin.markForRevert()` is real for an
   * Avatar. Without the chain the revert flag is dead here, and the death
   * choreography — which drains the body and marks it for revert *before*
   * destructing it — would let the capture-on-destruct backstop write the
   * drained body back over a good snapshot.
   */
  public override shouldPersist(): boolean {
    return !this.isGuest && super.shouldPersist();
  }

  /* ── the periodic save (sweep-2 H1) ── */

  /**
   * Periodic auto-save handle. Started when the session arms; cleared by
   * `onDestruct` (and by the death choreography, before its first await).
   * Mechanism is `ScheduleApi.recurring` — the purpose-built substrate
   * wrapper with `propagateAttribution: false` (the save isn't causally a
   * follow-on of login) and `mode: 'fixed-delay'` (drift-tolerant).
   *
   * TypeScript `private` (not `#`) per the domain-code default —
   * the mixin proxy receiver can't reach `#`-private slots.
   */
  private periodicSaveHandle: ScheduleHandle | null = null;

  /**
   * The body of record's session also saves on a timer: armed first, as it
   * always was, then the rest of the session.
   */
  protected override armSession(): void {
    this.startAutoSave();
    super.armSession();
  }

  /**
   * Install the periodic-save timer. Idempotent — calling twice is
   * a no-op. The interval is resolved once at install time from
   * the `world.autosave.interval` setting; mid-session changes do
   * not restart the timer in v1.
   */
  public startAutoSave(): void {
    if (this.isGuest) return; // Guests never persist — no autosave timer.
    if (this.periodicSaveHandle !== null) return;
    const intervalMs =
      ShellApi.resolveSetting<number>(this, "world.autosave.interval") ??
      5 * 60 * 1000;
    // ⭐ The body's own upkeep: it saves itself (tropes D3), with no act.
    this.periodicSaveHandle = ExecutionContextApi.runAsSelf(() => ScheduleApi.recurring(
      intervalMs,
      () => {
        // Fire-and-forget; errors logged but don't crash the session.
        void this.save().catch((err) => {
          console.error(
            `Avatar.autoSave: save failed for playerId=${this.playerId}:`,
            err,
          );
        });
      },
      { propagateAttribution: false, mode: "fixed-delay" },
    ));
  }

  /**
   * Cancel the periodic-save timer. Idempotent.
   */
  public stopAutoSave(): void {
    if (this.periodicSaveHandle !== null) {
      ScheduleApi.cancel(this.periodicSaveHandle);
      this.periodicSaveHandle = null;
    }
  }

  /**
   * @hook The timer goes with the body; the family's reaping follows.
   * Chains `super`.
   */
  public override onDestruct(): void {
    this.stopAutoSave();
    super.onDestruct();
  }

  /**
   * ⭐ The starting kit (aether-devices D11): what a NEW character is
   * handed at embody, after they are dressed — today one bound Hollis phone,
   * in a pocket. Each entry is cloned, titled to this person (bound when
   * the row says so — worthless to anyone else, unsellable), put on the
   * body by the movement primitive, and put away by `stow` (into the first
   * pocket it fits, never the floor). A body with no pocket keeps it in
   * hand.
   *
   * SKIP WITH A DIAGNOSTIC (P3), as `wearGarments` does: an entry that
   * cannot be minted costs that entry, never the enrolment.
   */
  public async receiveStartingKit(kit: readonly StartingKitEntry[]): Promise<void> {
    for (const entry of kit) {
      let item: Stuff | null = null;
      try {
        item = await StuffApi.clone(entry.item);
        if (!MixinApi.isContainable(item)) {
          throw new TypeError(`${entry.item} is not containable, so it cannot be carried`);
        }
        if (MixinApi.isChattel(item)) {
          const stamped = await item.stampChattel(this, { bound: entry.bound === true });
          if (!stamped.ok) throw new Error(`could not title it: ${stamped.reason}`);
        }
        ContainmentApi.move(item, this as never);
        if (entry.into === 'pocket' && MixinApi.isCarrying(this)) this.stow(item);
      } catch (err) {
        if (item) StuffApi.destruct(item);
        void DiagnosticApi.record({
          path: entry.item,
          severity: 'warning',
          message: `could not hand this to ${this.getIdentityPath()} at embody: ${
            err instanceof Error ? err.message : String(err)
          }`,
        }).catch(() => undefined);
      }
    }
  }
}

/** One line of the starting kit (`startingKit` in `config/char-gen.yaml`). */
export interface StartingKitEntry {
  /** The row path cloned. */
  item: string;
  /** Title it bound to the new person — never transferable (D10). */
  bound?: boolean;
  /** Where it goes: `pocket` puts it away; absent leaves it where the body puts it. */
  into?: 'pocket';
}
