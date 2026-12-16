/**
 * MasterFollower — the box following master (live-ops S4).
 *
 * The integration with the outside ends here (P27): git's remote and the
 * client bundle store on one side, the mudlib's classified merges on the
 * other. This wave holds only the **build read** — {@link build}: which
 * commit is running, in words — and the tick that pulls master lands with
 * the follower proper (W6).
 *
 * ⭐ The version is read from the checkout, never stamped (D3): `HEAD`'s sha
 * and committer date through `GitApi.head()`. With no checkout (the Docker
 * image) it reads the image's stamp, `SAXONBERG_BUILD_SHA` /
 * `SAXONBERG_BUILD_AT`; with neither, the null build — every surface omits
 * the line rather than make one up.
 */

import { AppApi } from '../mud/api/app';
import { GitApi } from '../mud/api/git';
import { AppSettingKeys } from '../mud/lib/config/AppSettings';
import { BuildVersion } from '../mud/lib/update/BuildVersion';
import UpdateEvent from '../mud/lib/update/UpdateEvent';

export class MasterFollower {
  private static instance: MasterFollower;

  private constructor() {}

  public static get(): MasterFollower {
    if (!MasterFollower.instance) MasterFollower.instance = new MasterFollower();
    return MasterFollower.instance;
  }

  /**
   * ⭐ Read the running build and record it as `AppApi`'s version: the
   * checkout's `HEAD`, else the image's stamp, else the null build. `.N` is
   * the `boot` rows of the build's week written before this process started
   * (D18 — the boots in the week, less this one; a crash boot counts).
   *
   * Must run directly under a system root named `boot` or `update`
   * (`ExecutionContextApi.runRoot`, acting as that system) — `GitApi.head` and
   * `AppApi.recordVersion` admit nothing else.
   */
  public async build(): Promise<BuildVersion> {
    const head = (await GitApi.head()) ?? MasterFollower.imageStamp();
    const phase = AppApi.setting(AppSettingKeys.versionPhase);
    const bare = new BuildVersion(head ? { ...head, phase, restartsThisWeek: 0 } : null);
    let version = bare;
    if (bare.isKnown()) {
      const earlier = await UpdateEvent.find<UpdateEvent>({
        kind: 'boot',
        version: { $regex: `^${bare.weekName().replace('.', '\\.')}\\+` },
        at: { $lt: MasterFollower.processStartedAt() },
      });
      version = new BuildVersion({ sha: bare.sha, at: bare.at, phase, restartsThisWeek: earlier.length });
    }
    AppApi.recordVersion(version);
    return version;
  }

  /** The Docker image's stamp (no checkout there), or null. */
  private static imageStamp(): { sha: string; at: string } | null {
    const sha = (process.env.SAXONBERG_BUILD_SHA ?? '').trim();
    const at = (process.env.SAXONBERG_BUILD_AT ?? '').trim();
    return sha && at && !Number.isNaN(Date.parse(at)) ? { sha, at } : null;
  }

  /** When this process started (ms since the epoch) — every boot row before it is an earlier boot. */
  private static processStartedAt(): number {
    return Math.floor(performance.timeOrigin);
  }
}
