// ResidencyApi — the thin, gated forwarding shell over ResidencyLogic,
// the home for scheduled object self-maintenance (the real-time eviction
// sweep now; the deferred game-time reset sweep later — same shape).
// See docs/subsystems/residency.md.

import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { ResidencyLogic } from '../platform/idea/api/ResidencyLogic';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';
import type {
  EvictionReport,
  SpawnSweepReport,
  PinRollReport,
} from '../platform/idea/api/ResidencyLogic';
import type { WorldCensus } from '../lib/residency/Census';

export type { EvictionReport, SpawnSweepReport, PinRollReport, WorldCensus };

const LOGIC_PATH = '/platform/idea/api/residency';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/ResidencyLogic', import.meta.url),
);

/** Resolve the HMR-able ResidencyLogic singleton (sync). */
function logic(): ResidencyLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'ResidencyLogic',
      ) as typeof ResidencyLogic | null) ?? ResidencyLogic)(),
  );
}

export class ResidencyApi {
  /**
   * Run one eviction sweep now (test / manual seam). Returns a promise
   * that resolves once the sweep — including any persistable host's durable
   * capture before its cull — has completed.
   *
   * With `path`, only what stands there is let go, and what is in it before
   * it: every veto is asked as the sweep asks it, and `held` names the one
   * that kept it. How long it has been idle and the sweep's mode are not
   * asked, because the caller named it.
   */
  public static evictNow(path?: string): Promise<EvictionReport> {
    return logic().evictNow(path);
  }

  /**
   * Run one reset (repop) sweep now (test / manual seam). Resolves once
   * every enforced `ResettableMixin` object has restored itself.
   */
  public static resetNow(): Promise<void> {
    return logic().resetNow();
  }

  /**
   * Run one spawn sweep now — the boot seam (`AppBootstrap`, once, after
   * the manifest clones) and the test / manual seam. Draws per region
   * until the table declines (capped by `residency.spawn.perRegionCap`),
   * so a producer's floor stands at target in ONE sweep. Returns what it
   * did — including how many regions **declined** because they were
   * already at target, which is the observable half of authored placement
   * suppressing random spawning.
   */
  public static spawnNow(): Promise<SpawnSweepReport> {
    return logic().spawnNow();
  }

  /**
   * Run the **pin roll** now (test / manual seam): stand every pinned good
   * back up wherever it was standing. Resolve-or-mint, so re-running it
   * mints nothing that is already live. The boot arm is the
   * `ResidencyWarden`'s.
   */
  public static pinNow(): Promise<PinRollReport> {
    return logic().pinNow();
  }

  /**
   * **How much circulating stock exists, by region and census key.**
   *
   * *Circulation = what is reachable in the world now* — a wand in a
   * logged-off player's pack is a withdrawal until they log in. That is
   * the discovery slate's own stock model, and the right quantity for
   * the decision being made: both injection channels place into LIVE
   * regions, so live regional stock is what they must not over-fill.
   *
   * Computed once per sweep and shared, never per candidate.
   */
  public static takeCensus(): Promise<WorldCensus> {
    return logic().takeCensus();
  }
}

SecurityApi.decorateApiClass(ResidencyApi);
