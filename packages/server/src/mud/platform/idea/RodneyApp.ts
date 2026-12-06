/**
 * RodneyApp — the broadcaster's app (stream arrival D17; the Broadcast app
 * until the broadcast build's review renamed it, 2026-12-06): installed on
 * your line, it gives you `program` and `rodney`, anywhere you go.
 *
 * ⭐ The verbs are the app's, not the body's. The body keeps the RUN — the
 * phase, the timers, the program it cites — because that is state, not an
 * affordance: a broadcaster whose phone dies mid-stream is still on air and
 * cannot steer until they charge it or reach a broadcast desk. A person
 * without the app, not at a desk, has neither verb.
 *
 * Reaches its person through their line (the Exchange build): the verbs sit
 * on the person's command line, and the dispatcher refuses them — naming
 * the carrier and the fix — when no carrier shows the line.
 * Row: `/platform/idea/app/rodney`; listed in the store by the platform
 * pack's `content/apps/rodney.yaml`.
 */

import App from './App';
import { TemplatePaths } from '../../lib/paths';
import type { CommandContributions } from '../../api/command';

export default class RodneyApp extends App {
  static readonly TEMPLATE_PATH = TemplatePaths.rodneyApp;

  /** Its verbs, given to the person whose line runs it. */
  static commandContributions: CommandContributions = {
    self: ['platform/cmd/stream/rodney.yaml', 'platform/cmd/stream/program.yaml'],
    peers: [],
    environment: [],
  };
}
