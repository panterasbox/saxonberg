/**
 * autoLookOnArrival — substrate-level test that the arrival look fires
 * the `look` verb (client-surface D10 — it was `sense`). `FocusedMixin`'s
 * since sweep-2 W5: every caller asks `MixinApi.isFocused` first, and a
 * body with no focus is asked for no look.
 *
 * The four on-entry call sites (Avatar.enter, Mobile.traverse,
 * Mobile.teleport, Goto -l fallback) all delegate to this one
 * method, so verifying the verb text here gates all four.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, vi, afterEach } from 'vitest';
import { ShellApi } from '../../../api/shell';
import { MixinApi } from '../../../api/mixin';
import { MobileMixin } from '../Mobile';
import { ContainerMixin } from '../Container';
import { ContainableMixin } from '../Containable';
import { CommandGiverMixin } from '../../command/CommandGiver';
import { FocusedMixin } from '../../command/Focused';
import { SensorMixin } from '../../message/Sensor';
import { NamedMixin } from '../../description/Named';
import { Idea } from '../../stuff/Idea';
import { makeStuff } from '../../security/__tests__/test-setup';
import type { ExecuteCommandOpts } from '../../../api/command';
import type { FieldMeta } from '../../mixin';

// ⭐ The production order (sweep-2 W5): `FocusedMixin` composes OUTSIDE
// `MobileMixin` (ShelledCharacter over Character over Actor), so its look is
// the one that runs and Mobile's default answers for a body with no focus.
const Base = FocusedMixin(
  MobileMixin(
    ContainerMixin(
      ContainableMixin(
        CommandGiverMixin(SensorMixin(NamedMixin(Idea))),
      ),
    ),
  ),
);

class CapturingMobile extends Base {
  static fieldMeta: FieldMeta = {};
  public forced: Array<{ text: string; forced: boolean }> = [];
  public override async executeCommand(
    text: string,
    opts: ExecuteCommandOpts = {},
  ): Promise<void> {
    this.forced.push({ text, forced: opts.forced ?? false });
  }
}

/** An NPC's shape: a command giver that keeps no focus (`Character`-based). */
const NpcBase = MobileMixin(
  ContainerMixin(ContainableMixin(CommandGiverMixin(SensorMixin(NamedMixin(Idea))))),
);

class CapturingNpc extends NpcBase {
  static fieldMeta: FieldMeta = {};
  public forced: Array<{ text: string; forced: boolean }> = [];
  public override async executeCommand(
    text: string,
    opts: ExecuteCommandOpts = {},
  ): Promise<void> {
    this.forced.push({ text, forced: opts.forced ?? false });
  }
}

const Place = ContainerMixin(NamedMixin(Idea));
class Room extends Place {
  static fieldMeta: FieldMeta = {};
}

describe('Mobile.autoLookOnArrival', () => {
  it('forces the `look` verb (client-surface D10)', async () => {
    const mover = makeStuff(() => new CapturingMobile());
    await mover.autoLookOnArrival();
    expect(mover.forced).toEqual([{ text: 'look', forced: true }]);
  });

  afterEach(() => vi.restoreAllMocks());

  it('⭐ runs the player\'s own `movement.arrivalCommand` instead, when set', async () => {
    vi.spyOn(ShellApi, 'resolveSetting').mockImplementation(((_s: unknown, key: string) =>
      key === 'movement.arrivalCommand' ? 'look --brief' : undefined) as never);
    const mover = makeStuff(() => new CapturingMobile());
    await mover.autoLookOnArrival();
    expect(mover.forced).toEqual([{ text: 'look --brief', forced: true }]);
  });

  it('runs nothing when the setting is empty', async () => {
    vi.spyOn(ShellApi, 'resolveSetting').mockImplementation(((_s: unknown, key: string) =>
      key === 'movement.arrivalCommand' ? '  ' : undefined) as never);
    const mover = makeStuff(() => new CapturingMobile());
    await mover.autoLookOnArrival();
    expect(mover.forced).toEqual([]);
  });

  // ⭐ Only a mover who reads a look gets one (alpha-places W9 fix): every
  // NPC errand runs `teleport`, and a body with no focus could only decline
  // the look (`empty-result[target]`).
  it('an NPC (no focus) has no look to give', () => {
    const npc = makeStuff(() => new CapturingNpc());
    expect(MixinApi.isFocused(npc)).toBe(false);
  });

  it("an NPC's errand teleport dispatches no look; a player's does", async () => {
    const from = makeStuff(() => new Room());
    const to = makeStuff(() => new Room());
    const npc = makeStuff(() => new CapturingNpc());
    const player = makeStuff(() => new CapturingMobile());
    npc.teleport(from, { silent: true });
    player.teleport(from, { silent: true });
    npc.teleport(to, { errand: true });
    player.teleport(to);
    await new Promise((r) => setImmediate(r));
    expect(npc.getContainer()).toBe(to);
    expect(npc.forced).toEqual([]);
    expect(player.forced).toEqual([{ text: 'look', forced: true }]);
  });
});
