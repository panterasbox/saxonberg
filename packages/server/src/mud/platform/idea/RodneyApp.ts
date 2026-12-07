/**
 * RodneyApp — the broadcaster's app (stream arrival D17; the Broadcast app
 * until the broadcast build's review renamed it, 2026-12-06): installed on
 * your line, it gives you `program` and `rodney`, anywhere you go.
 *
 * ⭐⭐ **The stream is the app's** (broadcast W7, D45–D50): it composes
 * `BroadcastMixin` (the run — phase, timers, ticker, alerts, the program
 * it cites, both token hashes) and `BroadcastRecordMixin` (the log), and
 * the person's line keeps its persistent fields beside the installed list
 * (`AetherHostMixin.captureSlice`). Nobody who has not installed Rodney
 * carries any of it. A broadcaster whose phone dies mid-stream is still on
 * air — the line is theirs, not the phone's — and steers again when they
 * charge it or reach a broadcast desk, which only REACHES an installed
 * Rodney (the owner's G1).
 *
 * Uninstalling: refused on air (G2, `app-on-air`); otherwise it forgets
 * everything it kept — the stream state, the program it runs and both
 * tokens, revoked (G3). The program document is not the app's and stays.
 *
 * Reaches its person through their line (the Exchange build): the verbs sit
 * on the person's command line, and the dispatcher refuses them — naming
 * the carrier and the fix — when no carrier shows the line.
 * Row: `/platform/idea/app/rodney`; listed in the store by the platform
 * pack's `content/apps/rodney.yaml`.
 */

import App, { type UninstallRefusal } from './App';
import { BroadcastMixin } from '../../lib/livestream/Broadcast';
import { BroadcastRecordMixin } from '../../lib/livestream/BroadcastRecord';
import { TemplatePaths } from '../../lib/paths';
import { CallSecurity } from '../../lib/security/decorators';
import type { CommandContributions } from '../../api/command';

export default class RodneyApp extends BroadcastRecordMixin(BroadcastMixin(App)) {
  static readonly TEMPLATE_PATH = TemplatePaths.rodneyApp;

  /** Its verbs, given to the person whose line runs it. */
  static commandContributions: CommandContributions = {
    self: ['platform/cmd/stream/rodney.yaml', 'platform/cmd/stream/program.yaml'],
    peers: [],
    environment: [],
  };

  /**
   * On air, refused; off air, the tokens are revoked and the rest dies with the instance.
   * @nothing `null` is "no refusal": off air, the uninstall proceeds.
   */
  @CallSecurity(App.RELEASE_CALLERS)
  override async releaseForUninstall(): Promise<UninstallRefusal | null> {
    if (this.getStreamPhase() !== 'offline') return { reason: 'app-on-air', facts: {} };
    await this.forgetTokens();
    return null;
  }
}
