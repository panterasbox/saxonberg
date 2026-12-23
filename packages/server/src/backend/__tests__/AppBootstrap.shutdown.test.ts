/**
 * #197 — the stop keeps the open play buckets. The stop arrives under the
 * `stop` root (`Backend.requestStop`), and `StandingApi.flushPlay` admits
 * only a call made directly under a `shutdown` root: run through
 * `runAsSystem` it was pushed ABOVE the stop's root and refused at every
 * stop, so the last minutes of play were lost on each restart.
 */

import '../../test-bootstrap';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { AppBootstrap } from '../AppBootstrap';
import { ExecutionContextApi } from '../../mud/api/execution-context';
import { WorldClockApi } from '../../mud/api/worldclock';
import { RecordApi } from '../../mud/api/record';
import { PersistableApi } from '../../mud/api/persistable';
import { LaborLogic } from '../../mud/platform/idea/api/LaborLogic';
import UpdateEvent from '../../mud/lib/update/UpdateEvent';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('AppBootstrap.shutdown under the stop root (#197)', () => {
  it('⭐ the play buckets are flushed — the shutdown gate admits the call', async () => {
    vi.spyOn(WorldClockApi, 'shutdown').mockResolvedValue(undefined);
    vi.spyOn(RecordApi, 'flush').mockResolvedValue(undefined as never);
    vi.spyOn(PersistableApi, 'captureAtShutdown').mockResolvedValue({ captured: 0, failed: 0, ms: 0 });
    vi.spyOn(UpdateEvent.prototype, 'save').mockResolvedValue(undefined as never);
    const flushed = vi.spyOn(LaborLogic.prototype, 'flush').mockResolvedValue(0);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await ExecutionContextApi.runRoot(null, 'system:stop', () => AppBootstrap.shutdown(null), {
      acting: { system: 'stop' },
    });

    expect(errors.mock.calls.filter(([m]) => String(m).includes('play-bucket flush failed'))).toEqual([]);
    expect(flushed).toHaveBeenCalledTimes(1);
  });
});
