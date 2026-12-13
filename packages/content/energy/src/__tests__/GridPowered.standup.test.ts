/**
 * ⭐ A grid appliance stands the grid up OUTSIDE the read that found it
 * missing, and never latches dark for want of it (#305).
 *
 * The first read of a lamp is usually the LIGHT WALK, which holds the world
 * still; standing the catalogue up is a clone — a write. In a test world the
 * walk threw `WalkWriteError` (*the light walk wrote while the world was held
 * still*), the stand-up failed, and the lamp kept `null` for its catalogue
 * for good: dark until it was moved, whatever stood up later.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import SwitchedAppliance from './switched-appliance';
import { GRID_CATALOGUE_PATH } from '../idea/GridCatalogue';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { ExecutionContextApi } from '@saxonberg/server/mud/api/execution-context';
import Thing from '@saxonberg/server/mud/lib/stuff/Thing';
import { makeStuff, makeStuffAtPath } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';

/** A standing grid whose every node is live — what the meter reads. */
class LiveGrid extends Thing {
  energizedAtSync(): boolean {
    return true;
  }
  isOnOwnSupplySync(): boolean {
    return false;
  }
  isShedSync(): boolean {
    return false;
  }
  lineLiveSync(): boolean {
    return true;
  }
  postPlace(): void {}
  async ensureCompiled(): Promise<void> {}
}

/** A switched-on grid load (a fixed lamp was one; W10 retired it). */
function lamp(): SwitchedAppliance {
  const l = makeStuff(() => new SwitchedAppliance());
  l.setOn(true);
  return l;
}

describe('a grid appliance and the catalogue it reads', () => {
  beforeEach(() => {
    StuffApi.clearAll();
    installV1QuantityMarshallers();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('the first read inside the light walk stands nothing up inside it', async () => {
    const heldAtStandUp: boolean[] = [];
    vi.spyOn(StuffApi, 'singleton').mockImplementation((async () => {
      heldAtStandUp.push(ExecutionContextApi.worldHeldStill);
      throw new Error('no grid in this test');
    }) as unknown as typeof StuffApi.singleton);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const l = lamp();
    const release = ExecutionContextApi.holdWorldStill('light walk');
    try {
      expect(l.isPowered()).toBe(false);
    } finally {
      release();
    }
    await vi.waitFor(() => expect(heldAtStandUp.length).toBeGreaterThan(0));
    expect(heldAtStandUp, 'the stand-up ran inside the walk').not.toContain(true);
  });

  it('a lamp whose stand-up failed reads the grid once it stands — not dark for good', async () => {
    vi.spyOn(StuffApi, 'singleton').mockRejectedValueOnce(new Error('lost the race'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const l = lamp();
    expect(l.isPowered()).toBe(false); // nothing stands: off-grid, and the stand-up fails
    await new Promise((r) => setTimeout(r, 0));
    // The meter resolves a feeder (as a lamp in a metered room does).
    const p = l as unknown as { _resolved: boolean; _powerBand: string; _powerNodeRef: string | null };
    p._resolved = true;
    p._powerBand = 'domestic';
    p._powerNodeRef = 'main:street';
    // Another lamp's stand-up lands the grid.
    makeStuffAtPath(() => new LiveGrid(), GRID_CATALOGUE_PATH);
    expect(l.isPowered()).toBe(true);
  });
});
