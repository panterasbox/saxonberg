/**
 * ReportsMineController — `reports mine` — the acts on your own account,
 * the offender's read of the record (moderation-go-live W5). The same
 * layout as `reports log`, over the `mine` view.
 */

import ReportsLogController from './ReportsLogController';

export default class ReportsMineController extends ReportsLogController {
  protected override view(): 'public' | 'mine' {
    return 'mine';
  }
}
