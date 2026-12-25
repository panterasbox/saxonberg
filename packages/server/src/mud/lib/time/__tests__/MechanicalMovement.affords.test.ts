/**
 * ⭐ `wind` and `adjust` are the movement's: whatever composes
 * `MechanicalMovementMixin` offers them with nothing more to say, through
 * the binder's validator on the REAL views, and a thing without a movement
 * is refused in the verb's words.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeAll } from 'vitest';
import { CommandApi, type CommandContributions } from '../../../api/command';
import Good from '../../stuff/Good';
import Watch from '../../../platform/thing/Watch';
import { MechanicalMovementMixin } from '../MechanicalMovement';
import { TimekeepingMixin } from '../Timekeeping';
import { makeStuff } from '../../security/__tests__/test-setup';
import type { Stuff } from '../../stuff/Stuff';

const TURN = 'platform/cmd/device/turn.yaml';

/** A timepiece with no lid and nothing of its own to say. */
class MantelClock extends MechanicalMovementMixin(Good) {}
/** One that offers a verb of its own as well: its static does not hide the movement's. */
class MusicBox extends MechanicalMovementMixin(Good) {
  static override commandContributions: CommandContributions = {
    self: [],
    inventory: [TURN],
    environment: [TURN],
    peers: [],
  };
}
/** An accurate face: it tells the time and has nothing to wind. */
class AetherClock extends TimekeepingMixin(Good) {}

async function check(verb: string, s: Stuff): Promise<unknown> {
  const view = CommandApi.getCommand(`platform/cmd/device/${verb}.yaml`);
  if (view === null) throw new Error(`no view for ${verb}`);
  await CommandApi.resolveValidators(view);
  const fn = view.args[0]!._resolvedValidators![0]! as (v: unknown, f: string) => unknown;
  return fn({ stuff: s, raw: 'it' }, 'target');
}

beforeAll(async () => {
  await CommandApi.preloadAll();
});

describe('wind and adjust bind any mechanical timepiece', () => {
  for (const verb of ['wind', 'adjust']) {
    it(`⭐ ${verb}: a watch, a clock, and one with a verb of its own`, async () => {
      expect(await check(verb, makeStuff(() => new Watch()))).toBeUndefined();
      expect(await check(verb, makeStuff(() => new MantelClock()))).toBeUndefined();
      expect(await check(verb, makeStuff(() => new MusicBox()))).toBeUndefined();
    });

    it(`${verb}: a face with no movement is refused in the verb's words`, async () => {
      expect(String(await check(verb, makeStuff(() => new AetherClock())))).toMatch(
        new RegExp(`^You can't ${verb} `),
      );
    });
  }
});
