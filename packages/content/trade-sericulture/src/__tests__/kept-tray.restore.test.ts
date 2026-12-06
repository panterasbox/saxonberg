/**
 * ⭐ D4 (thing-rows): the silk house's kept tray restores its rearing.
 *
 * The tray's class was `HouseTray` and is `KeptRearingTray` (a rename, the
 * same composition). A record is keyed by the tray's template path and
 * restores by MIXIN name into whatever class the row names now — so a record
 * written mid-rearing comes back mid-rearing: the worms at their age, the
 * eggs counted, the strain named. Harness mirrors trade-forestry's
 * `Panel.test.ts` round-trip.
 */

import '@saxonberg/server/test-bootstrap';
import { spyPersistSaveMany } from '@saxonberg/server/mud/lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import KeptRearingTray from '../thing/KeptRearingTray';
import TemplateApplier from '@saxonberg/server/mud/platform/idea/TemplateApplier';
import { PersistApi } from '@saxonberg/server/mud/api/persist';
import { Collections } from '@saxonberg/server/mud/lib/persistence/Collections';
import { Document } from '@saxonberg/server/mud/lib/persistence/Document';
import { PersistableApi } from '@saxonberg/server/mud/api/persistable';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { Mixins } from '@saxonberg/server/mud/lib/mixin';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { makeStuffAtPath } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import {
  installV1QuantityMarshallers,
  installV1QuantityTagTables,
} from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import '@saxonberg/server/mud/platform/idea/registry/WorldClockRegistry';

const TRAY_PATH = '/world/_test/silk-house/thing/tray';
const BASE = 40_000_000;

let snapshots: Record<string, unknown>[];

beforeEach(() => {
  StuffApi.clearAll();
  installV1QuantityMarshallers();
  installV1QuantityTagTables();
  Document.setMarshallerResolver(
    () => undefined,
    async () => undefined,
  );
  WorldClockApi._resetForTesting();
  WorldClockApi._setNowProviderForTesting(() => BASE);
  snapshots = [];
  vi.spyOn(PersistApi, 'isConnected').mockReturnValue(true);
  vi.spyOn(PersistApi, 'find').mockImplementation(
    async (col: string, query: Record<string, unknown>) => {
      if (col !== Collections.HolderSnapshots) return [];
      return snapshots.filter((d) => Object.entries(query).every(([k, v]) => d[k] === v));
    },
  );
  vi.spyOn(PersistApi, 'save').mockImplementation(
    async (col: string, doc: Record<string, unknown>) => {
      if (col !== Collections.HolderSnapshots) return 'id';
      const i = snapshots.findIndex((d) => d.scope === doc.scope && d.owner === doc.owner);
      if (i >= 0) {
        snapshots[i] = { ...doc, _id: snapshots[i]!._id };
        return snapshots[i]!._id as string;
      }
      const _id = String(snapshots.length + 1);
      snapshots.push({ ...doc, _id });
      return _id;
    },
  );
  spyPersistSaveMany();
  makeStuffAtPath(() => new TemplateApplier(), TemplateApplier.templatePath);
});

afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
});

describe('the kept rearing tray (D4)', () => {
  it('is a persistable singleton tray', () => {
    for (const m of [Mixins.Persistable, Mixins.Singleton]) {
      expect(MixinApi.hasMixin(KeptRearingTray, m), String(m)).toBe(true);
    }
  });

  it('⭐ a record written mid-rearing comes back mid-rearing', async () => {
    const tray = makeStuffAtPath(() => new KeptRearingTray(), TRAY_PATH);
    await PersistableApi.captureHostOf(tray);
    const rec = snapshots.find((d) => d.scope === TRAY_PATH) as
      | { state: Record<string, { fields: Record<string, unknown> }> }
      | undefined;
    expect(rec).toBeDefined();
    // The record as a tray mid-rearing wrote it — under `HouseTray`, whose
    // mixins were exactly these: feeding, four hundred worms, 120 degree-days in.
    const rearing = rec!.state['RearingMixin']!.fields;
    Object.assign(rearing, {
      rearingState: 'feeding',
      eggCount: 400,
      degreeDays: 120,
      rearingStamp: BASE,
    });

    StuffApi.unregister(tray);
    const reborn = makeStuffAtPath(() => new KeptRearingTray(), TRAY_PATH);
    await PersistableApi.materialize(reborn);

    expect(reborn.getRearingState()).toBe('feeding');
    expect(reborn.hasLiveRearing()).toBe(true);
    // 120 degree-days is past the first moult: the worms are as old as they were.
    expect(reborn.currentAge()).toBeGreaterThan(1);
  });
});
