/**
 * ScrewPress — ⭐ a press worked by a screw (ceramics S16, D25): a heavy
 * frame with a platen on a threaded spindle, and a bed things are set `on`.
 * Each turn of the bar drives the platen down harder — `newtonsPerTurn` more
 * — onto whatever mould stands on the bed, up to `maxTurns`, when the screw
 * will go no further. `turn back press` slackens it off.
 *
 * ⭐ It loads a mould exactly as a weight put ON the mould does: the mould
 * asks its placement host what it bears on it (`Placing.bearingLoadN`,
 * read by `MouldMixin.loadN`), so a
 * cheese hoop on the bed drains faster and drier than a stone could press
 * it, and a tile mould charged with tempered clay is pressed — and the tile
 * releases — the moment the screw beats the clay's stiffness.
 *
 * ⭐ **And it is a TOOL a recipe can ask for** (thing-rows D18): every
 * screw press offers `press` (`ToolMixin`, the capability set here for the
 * class — an array is never a derivable row default, so it is not an
 * initializer the row gate could read, and no row states it), and wears
 * as it works (`DurableMixin`). The winery's basket presses are rows over
 * it; so a crush recipe can be run at the cheese press or the tile press
 * too (R6).
 *
 * Instanceable (rows over it: the creamery's cheese press, the foundry's
 * tile press, the winery's presses), so it lives in `platform/thing/`.
 */
import Good from '../../lib/stuff/Good';
import { PlacingMixin } from '../../lib/spatial/Placing';
import type { FieldMeta } from '../../lib/mixin';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { Containable } from '../../lib/spatial/Containable';
import { TurnableMixin } from '../../lib/craft/Turnable';
import { ToolMixin } from '../../lib/craft/Tool';
import { DurableMixin } from '../../lib/material/Durable';
import type { TurnOutcome, TurnRefusal, TurnTightness } from '../../lib/craft/Turnable';
import { PersistableApi } from '../../api/persistable';
import { MixinApi } from '../../api/mixin';
import Sheet from './Sheet';
import { Placements } from '../../lib/spatial/Placement';

// ⭐ It is TURNED (`TurnableMixin`), which is also what affords `turn`.
export default class ScrewPress extends TurnableMixin(
  ToolMixin(
    PlacingMixin(
      DurableMixin(Good),
    ),
  ),
) {
  public override fixedInPlace = true;

  static fieldMeta: FieldMeta = {
    newtonsPerTurn: { persistent: true, authorable: true },
    maxTurns: { persistent: true, authorable: true },
    turns: { persistent: true, runtimeState: true },
  };

  /** How much harder each turn of the bar drives the platen, N. */
  public newtonsPerTurn = 1500;
  /** The screw goes no further than this many turns down. */
  public maxTurns = 8;
  /** Turns taken down on the screw now. */
  public turns = 0;

  constructor() {
    super();
    // Every screw press offers `press` (D18) — the class's, not a row's.
    this.capabilities = [{ kind: 'press' }];
  }

  public getNewtonsPerTurn(): number {
    return this.newtonsPerTurn;
  }
  public setNewtonsPerTurn(value: number): void {
    this.newtonsPerTurn = Number.isFinite(value) && value > 0 ? value : 0;
  }
  public getMaxTurns(): number {
    return this.maxTurns;
  }
  public setMaxTurns(value: number): void {
    this.maxTurns = Number.isFinite(value) && value >= 1 ? Math.floor(value) : 1;
  }
  public getTurns(): number {
    return this.turns;
  }

  /** ⭐ The force the platen bears down with on what stands on the bed, N. */
  public pressForceN(): number {
    return this.turns * this.newtonsPerTurn;
  }

  /** ⭐ What the platen bears on a thing standing on the bed. */
  public override bearingLoadN(item: Stuff & Containable): number {
    return item.getPlacement()?.name === Placements.ON ? Math.max(0, this.pressForceN()) : 0;
  }

  /** The moulds standing on the bed. */
  private moulds(): Stuff[] {
    return this.getPlaced(Placements.ON).filter((s) => MixinApi.isMould(s as Stuff)) as Stuff[];
  }

  public override async turnBy(_actor: Stuff, back: boolean): Promise<TurnOutcome | TurnRefusal> {
    const moulds = this.moulds();
    // ⭐ Bank the set at the OLD load before the load changes — a drain set
    // integrates its progress by the load it was under.
    for (const m of moulds) if (MixinApi.isMould(m)) m.reconcileSetting();
    if (back) {
      if (this.turns === 0) return { ok: false, reason: 'already-slack' };
      this.turns = 0;
      await PersistableApi.captureHostOf(this as unknown as Stuff).catch(() => undefined);
      return { ok: true, facts: { kind: 'slackened' } };
    }
    if (this.turns >= this.maxTurns) return { ok: false, reason: 'screwed-down' };
    this.turns += 1;
    // ⭐ A screw left down is state the room must keep: save the host now
    // (the die's precedent) — a turn made since the room's last save came
    // back from a restart undone (the ceramics drive, 35).
    await PersistableApi.captureHostOf(this as unknown as Stuff).catch(() => undefined);
    // ⭐ A post of wet sheets on the bed gives up its water (paper W2): a
    // sheet pressed before it dries lies flat; one dried unpressed cockles.
    const posted = this.getPlaced(Placements.ON).filter((s): s is Sheet => s instanceof Sheet);
    let squeezed = 0;
    for (const sheet of posted) if (sheet.pressOut()) squeezed += sheet.getQuantity();
    const released: Stuff[] = [];
    for (const m of moulds) {
      if (!MixinApi.isMould(m)) continue;
      const out = await m.pressRelease();
      if (out !== null) released.push(out);
    }
    const tight: TurnTightness =
      this.turns >= this.maxTurns ? 'as-tight' : this.turns > this.maxTurns / 2 ? 'hard-down' : 'snug';
    if (squeezed > 0) return { ok: true, facts: { kind: 'squeezed', tight, sheets: squeezed } };
    if (released.length > 0) return { ok: true, facts: { kind: 'released', tight, released: released[0]! } };
    return { ok: true, facts: { kind: 'pressed', tight, mould: moulds[0] ?? null } };
  }
}
