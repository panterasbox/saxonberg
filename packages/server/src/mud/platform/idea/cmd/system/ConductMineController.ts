/**
 * ConductMineController — `conduct mine` — the acts on your own account,
 * the offender's read of the record (moderation-go-live W5). The same
 * layout as `conduct log`, over the `mine` view.
 */

import ConductLogController from './ConductLogController';

export default class ConductMineController extends ConductLogController {
  protected override view(): 'public' | 'mine' {
    return 'mine';
  }
}
