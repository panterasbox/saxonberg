/**
 * ConductMineController — `conduct mine` — the acts on your own account,
 * the offender's read of the record (moderation-go-live W5). The same
 * layout as `conduct log`, over the `mine` view, with no seats' rates
 * under it (those are the public log's).
 */

import ConductLogController from './ConductLogController';
import type { SeatRate } from '../../../../../api/court';

export default class ConductMineController extends ConductLogController {
  protected override view(): 'public' | 'mine' {
    return 'mine';
  }

  protected override async rates(): Promise<SeatRate[]> {
    return [];
  }
}
