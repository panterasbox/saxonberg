/**
 * MasterFollower's build read (live-ops W1, D3, D18) and the gates on the
 * statics it stands on: `GitApi.head` and `AppApi.recordVersion` refuse a
 * plain call and admit a system root named `boot` or `update` — world code
 * can neither call them nor plant such a root.
 */

import "../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MasterFollower } from '../MasterFollower';
import { PersistenceManager } from '../PersistenceManager';
import { GitApi } from '../../mud/api/git';
import { AppApi } from '../../mud/api/app';
import { ExecutionContextApi } from '../../mud/api/execution-context';
import { AppSettings, AppSettingKeys } from '../../mud/lib/config/AppSettings';
import { BuildVersion } from '../../mud/lib/update/BuildVersion';
import { Collections } from '../../mud/lib/persistence/Collections';
import { SecurityError } from '../../mud/lib/security/errors';

/** A fresh system root, as the boot sequence and the follower's tick plant it. */
const asRoot = <T>(system: string, fn: () => T): T =>
  ExecutionContextApi.runRoot(null, `system:${system}`, fn, { acting: { system } });

describe('MasterFollower.build', () => {
  let bootRows: Record<string, unknown>[];
  let asked: Record<string, unknown> | null;

  beforeEach(async () => {
    vi.restoreAllMocks();
    AppSettings._resetForTesting();
    bootRows = [];
    asked = null;
    vi.spyOn(PersistenceManager.get(), 'find').mockImplementation(async (collection, query) => {
      if (collection === Collections.AppSettings) {
        return [{ _id: 's', values: { [AppSettingKeys.versionPhase]: 'alpha' } }];
      }
      if (collection === Collections.UpdateEvents) {
        asked = query as Record<string, unknown>;
        return bootRows;
      }
      return [];
    });
    await AppSettings.warm();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    AppSettings._resetForTesting();
  });

  it('refuses GitApi.head and AppApi.recordVersion outside a boot or update root', () => {
    expect(() => GitApi.head()).toThrow(SecurityError);
    expect(() => AppApi.recordVersion(BuildVersion.NONE)).toThrow(SecurityError);
    expect(() => asRoot('archive', () => GitApi.head())).toThrow(SecurityError);
  });

  it("reads this checkout's HEAD under the boot root and records it as AppApi's version", async () => {
    bootRows = [{ _id: 'a', kind: 'boot' }, { _id: 'b', kind: 'boot' }];
    const v = await asRoot('boot', () => MasterFollower.get().build());
    expect(v.isKnown()).toBe(true);
    expect(v.sha).toMatch(/^[0-9a-f]{40}$/);
    expect(v.label()).toMatch(/^Saxonberg \d{4}\.\d{2} · alpha$/);
    // .N: the week's boot rows from before this process (D18).
    expect(v.restartsThisWeek).toBe(2);
    expect(v.tag()).toBe(`${v.weekName()}.2`);
    expect(asked).toMatchObject({ kind: 'boot', version: { $regex: `^${v.weekName().replace('.', '\\.')}\\+` } });
    expect(AppApi.version().stamp()).toBe(v.stamp());
  });

  it('the tick may read it too', async () => {
    const v = await asRoot('update', () => MasterFollower.get().build());
    expect(v.isKnown()).toBe(true);
    expect(v.restartsThisWeek).toBe(0);
  });

  it("AppApi.version() wears the phase setting as it stands now", async () => {
    await asRoot('boot', () => MasterFollower.get().build());
    AppSettings.getCached().setValue(AppSettingKeys.versionPhase, 'beta');
    expect(AppApi.version().short()).toMatch(/ · beta$/);
  });
});
