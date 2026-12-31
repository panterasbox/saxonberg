/**
 * AetherHostMixin — the hosting relation chokepoints
 * (`hostApp`/`unhostApp`), the source-of-truth collection, and
 * the must-be-hosted orphan invariant.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, vi } from 'vitest';
import { AetherHostMixin, type AetherHost } from '../AetherHost';
import { AetherHostedMixin } from '../AetherHosted';
import { Idea } from '../../stuff/Idea';
import type { Stuff } from '../../stuff/Stuff';
import { StuffApi } from '../../../api/stuff';
import {
  asModule,
  makeStuff,
  stampTemplatePathForTest,
} from '../../security/__tests__/test-setup';

class TestUpdate extends AetherHostedMixin(Idea) {}
class TestHost extends AetherHostMixin(Idea) {}

function host(): TestHost & AetherHost {
  return makeStuff(() => new TestHost()) as unknown as TestHost & AetherHost;
}

describe('AetherHostMixin hosting relation', () => {
  it('hostApp wires both sides', () => {
    const h = host();
    const u = makeStuff(() => new TestUpdate());
    h.hostApp(u);
    expect(u.getHost()).toBe(h);
    expect(h.hostsApp(u)).toBe(true);
    expect(h.getHostedApps()).toContain(u);
  });

  it('hostApp is idempotent', () => {
    const h = host();
    const u = makeStuff(() => new TestUpdate());
    h.hostApp(u);
    h.hostApp(u);
    expect(h.getHostedApps().length).toBe(1);
  });

  it('unhostApp with no other host destructs the orphan', () => {
    const h = host();
    const u = makeStuff(() => new TestUpdate());
    h.hostApp(u);
    expect(h.unhostApp(u)).toBe(true);
    expect(h.hostsApp(u)).toBe(false);
    expect(h.getHostedApps().length).toBe(0);
    expect(u.isDestroyed()).toBe(true);
  });

  it('unhostApp of a non-app is a no-op', () => {
    const h = host();
    const u = makeStuff(() => new TestUpdate());
    expect(h.unhostApp(u)).toBe(false);
    expect(u.isDestroyed()).toBe(false);
  });

  it('post-spawn gain then lose', () => {
    const h = host();
    const u = makeStuff(() => new TestUpdate());
    h.hostApp(u);
    expect(h.hostsApp(u)).toBe(true);
    h.unhostApp(u);
    expect(h.hostsApp(u)).toBe(false);
  });

  it('⭐ an app has one host for life: nobody else hosts it, while it is hosted or after', () => {
    const h = host();
    const other = host();
    const u = makeStuff(() => new TestUpdate());
    h.hostApp(u);
    expect(() => other.hostApp(u)).toThrow(/one host/);
    expect(u.getHost()).toBe(h);
    expect(other.getHostedApps()).toEqual([]);
    h.unhostApp(u);
    expect(() => other.hostApp(u)).toThrow(/one host/);
    expect(other.getHostedApps()).toEqual([]);
  });

  it('⛔ only the host it is given to may say so: no other code sets, hosts, unhosts or drops', () => {
    const h = host();
    const other = host();
    const u = makeStuff(() => new TestUpdate());
    h.hostApp(u);
    const eval_ = <T>(fn: () => T): T => asModule('/platform/idea/EvalScript', fn);
    expect(() => eval_(() => u.setHost(other))).toThrow(/denied/i);
    expect(() => eval_(() => u.setHost(null))).toThrow(/denied/i);
    expect(() => eval_(() => other.hostApp(u))).toThrow(/denied/i);
    expect(() => eval_(() => h.unhostApp(u))).toThrow(/denied/i);
    eval_(() => h._dropHostedApp(u));
    expect(h.hostsApp(u)).toBe(true);
    // Written over, the fields say nothing: who hosts it is no field.
    const anyU = u as unknown as Record<string, unknown>;
    anyU._host = other;
    (other as unknown as { _hostedApps: unknown[] })._hostedApps.push(u);
    expect(u.getHost()).toBe(h);
    expect(u.isHostedBy(h)).toBe(true);
    expect(u.isHostedBy(other)).toBe(false);
  });

  it('destructing the host destructs its apps', () => {
    const h = host();
    const u = makeStuff(() => new TestUpdate());
    h.hostApp(u);
    StuffApi.destruct(h as unknown as Stuff);
    expect(u.isDestroyed()).toBe(true);
  });
});

describe('AetherHostMixin installed list (aether-devices D2)', () => {
  // installApp clones from a row path; the clone is stubbed to a stamped
  // app so the host's own bookkeeping is what is under test.
  const A = '/platform/idea/test/app/alpha';
  const B = '/platform/idea/test/app/beta';

  it('installApp records, hosts, and is idempotent by path', async () => {
    const h = host();
    const clone = vi.spyOn(StuffApi, 'clone').mockImplementation(
      async (path: string) => {
        const u = makeStuff(() => new TestUpdate());
        stampTemplatePathForTest(u, path);
        return u as never;
      },
    );
    const a1 = await h.installApp(A);
    const a2 = await h.installApp(A);
    expect(a1).toBe(a2);
    expect(clone).toHaveBeenCalledTimes(1);
    expect(h.getInstalledApps()).toEqual([A]);
    expect(h.hasApp('alpha')).toBe(true);
    expect(h.hasApp('beta')).toBe(false);
    clone.mockRestore();
  });

  it('uninstallApp removes the record and destroys the instance', async () => {
    const h = host();
    const clone = vi.spyOn(StuffApi, 'clone').mockImplementation(
      async (path: string) => {
        const u = makeStuff(() => new TestUpdate());
        stampTemplatePathForTest(u, path);
        return u as never;
      },
    );
    const a = await h.installApp(A);
    expect(h.uninstallApp(h.getInstalledApps().find((at) => at.endsWith('/alpha'))!)).toBe(true);
    expect(h.hasApp('alpha')).toBe(false);
    expect(h.getHostedApps()).not.toContain(a);
    expect(a.isDestroyed()).toBe(true);
    expect(h.uninstallApp(h.getInstalledApps().find((at) => at.endsWith('/alpha'))!)).toBe(false);
    clone.mockRestore();
  });

  it('setInstalledApps reconciles the live set without doubling (a restore)', async () => {
    const h = host();
    const clone = vi.spyOn(StuffApi, 'clone').mockImplementation(
      async (path: string) => {
        const u = makeStuff(() => new TestUpdate());
        stampTemplatePathForTest(u, path);
        return u as never;
      },
    );
    await h.installApp(A);
    // The restore phase writes the recorded list back through the setter.
    await h.setInstalledApps([A, B]);
    expect(h.getInstalledApps()).toEqual([A, B]);
    expect(h.getHostedApps().map((u) => u.getTemplatePath())).toEqual([A, B]);
    expect(clone).toHaveBeenCalledTimes(2); // A once, B once — never A twice
    await h.setInstalledApps([B]);
    expect(h.hasApp('alpha')).toBe(false);
    expect(h.getHostedApps()).toHaveLength(1);
    clone.mockRestore();
  });
});
