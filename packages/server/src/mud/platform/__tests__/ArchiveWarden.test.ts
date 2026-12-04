/**
 * ArchiveWarden (durable-record D9): one nightly run at the Archivist's
 * hour on the server's wall clock — scheduled only when copies are
 * configured or the reset is armed, re-armed without a restart.
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import ArchiveWarden from '../idea/ArchiveWarden';
import { ArchiveApi } from '../../api/archive';
import { RecordApi } from '../../api/record';
import { ScheduleApi } from '../../api/schedule';
import { StuffApi } from '../../api/stuff';
import { makeStuff } from '../../lib/security/__tests__/test-setup';

let schedule: { mode: 'off' | 'dry-run' | 'enforce'; hour: number };
let configured: boolean;

beforeEach(() => {
  vi.restoreAllMocks();
  schedule = { mode: 'off', hour: 4 };
  configured = false;
  vi.spyOn(ArchiveApi, 'resetSchedule').mockImplementation(() => schedule);
  vi.spyOn(ArchiveApi, 'copiesConfigured').mockImplementation(() => configured);
  vi.spyOn(ScheduleApi, 'schedule').mockReturnValue({ id: 1 } as never);
  vi.spyOn(ScheduleApi, 'cancel').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('the nightly run', () => {
  it('schedules nothing with the reset off and no copies configured', async () => {
    const w = makeStuff(() => new ArchiveWarden());
    await w.onCreate();
    expect(ScheduleApi.schedule).not.toHaveBeenCalled();
    expect(w.nextRunAt()).toBeNull();
  });

  it('schedules the next local 04:00 when the reset is armed', async () => {
    schedule = { mode: 'enforce', hour: 4 };
    const w = makeStuff(() => new ArchiveWarden());
    await w.onCreate();
    const at = new Date(w.nextRunAt()!);
    expect(at.getHours()).toBe(4);
    expect(at.getMinutes()).toBe(0);
    expect(w.nextRunAt()! - Date.now()).toBeGreaterThan(0);
    expect(w.nextRunAt()! - Date.now()).toBeLessThanOrEqual(24 * 3600_000);
  });

  it('schedules for the copy alone, with the reset off', async () => {
    configured = true;
    const w = makeStuff(() => new ArchiveWarden());
    await w.onCreate();
    expect(w.nextRunAt()).not.toBeNull();
  });

  it('a dry-run night counts and removes nothing; an off night does not reset', async () => {
    const wipe = vi.spyOn(RecordApi, 'wipe').mockResolvedValue({} as never);
    configured = true;
    const w = makeStuff(() => new ArchiveWarden());
    await w.onCreate();
    const fire = vi.mocked(ScheduleApi.schedule).mock.calls[0]![1] as () => void;
    fire();
    await vi.waitFor(() => expect(ScheduleApi.schedule).toHaveBeenCalledTimes(2));
    expect(wipe).not.toHaveBeenCalled();
    schedule = { mode: 'dry-run', hour: 4 };
    (vi.mocked(ScheduleApi.schedule).mock.calls[1]![1] as () => void)();
    await vi.waitFor(() => expect(wipe).toHaveBeenCalledWith({ dryRun: true }));
  });
});
