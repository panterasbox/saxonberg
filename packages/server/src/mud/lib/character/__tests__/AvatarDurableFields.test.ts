/**
 * ⭐⭐ What of a character endures (durable-record D3, D4, D17), proved
 * THROUGH THE STORE with a real body.
 *
 * `AVATAR_DURABLE_FIELDS` names slices by key; a key that is not the one
 * the capture writes would reduce every character to nothing, silently.
 * So this captures a real `PrimaryAvatar`, runs the real reset over the
 * record, and stands a fresh shell up from what is left.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import PrimaryAvatar from '../../../platform/agent/PrimaryAvatar';
import Species from '../../../platform/idea/species/Species';
import BodyPlan from '../../../platform/idea/species/BodyPlan';
import TemplateApplier from '../../../platform/idea/TemplateApplier';
import { AVATAR_DURABLE_FIELDS } from '../Avatar';
import { Document } from '../../persistence/Document';
import { Collections } from '../../persistence/Collections';
import { PersistableApi } from '../../../api/persistable';
import { RecordApi } from '../../../api/record';
import { AccessApi } from '../../../api/access';
import { PackApi } from '../../../api/pack';
import { BankingApi } from '../../../api/banking';
import { StuffApi } from '../../../api/stuff';
import { ParcelApi } from '../../../api/parcel';
import {
  makeStuff,
  makeStuffAtPath,
  stampTemplatePathForTest,
} from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { installRecordTestDb, type RecordTestDb } from '../../persistence/__tests__/record-test-db';

let db: RecordTestDb;

function species(): Species {
  const plan = makeStuff(() => new BodyPlan());
  stampTemplatePathForTest(plan, '/stuff/idea/species/BodyPlan/durable');
  plan.setSlots([{ name: 'cranial', accepts: 'SlottableMixin' }]);
  const s = makeStuff(() => new Species());
  stampTemplatePathForTest(s, '/stuff/idea/species/animalia/durable');
  s.setBodyPlan(plan);
  return s;
}

function body(playerId: string): PrimaryAvatar {
  const key = PrimaryAvatar.getTemplatePath(playerId);
  const b = makeStuff(() => new PrimaryAvatar());
  stampTemplatePathForTest(b, key);
  b.setPlayerId(playerId);
  b.setSpecies(species());
  return b;
}

describe('⭐⭐ a character outlives the night, reduced to what char-gen chose', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    db = installRecordTestDb();
    db.reset();
    installV1QuantityMarshallers();
    Document.setMarshallerResolver(() => undefined, async () => undefined);
    vi.spyOn(ParcelApi, 'ownerOf').mockResolvedValue({ kind: 'group', name: 'lounge' });
    vi.spyOn(AccessApi, 'reseedSystemGroups').mockResolvedValue(undefined);
    vi.spyOn(PackApi, 'reprovision').mockResolvedValue([]);
    vi.spyOn(BankingApi, 'rewarm').mockResolvedValue(undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    makeStuffAtPath(() => new TemplateApplier(), TemplateApplier.templatePath);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('every durable (slice, field) pair is one a real capture writes', async () => {
    const b = body('pid-d-1');
    b.setName('Wren');
    await PersistableApi.capture(b, b.getIdentityPath()!);

    const [row] = db.all(Collections.HolderSnapshots);
    const state = row!.state as Record<string, { fields?: Record<string, unknown> }>;
    const missing = AVATAR_DURABLE_FIELDS.filter(
      ({ mixin, field }) => !(state[mixin]?.fields && field in state[mixin]!.fields!),
    ).map(({ mixin, field }) => `${mixin}.${field}`);
    expect(missing, 'named in AVATAR_DURABLE_FIELDS, but no capture writes it there').toEqual([]);
  });

  it('the reset keeps the name, drops the rest, keeps writtenAt, and a fresh shell reads it back', async () => {
    const b = body('pid-d-2');
    b.setName('Wren');
    b.setLongDescription('tall, with ink on her hands');
    const key = b.getIdentityPath()!;
    await PersistableApi.capture(b, key);
    const writtenAt = db.all(Collections.HolderSnapshots)[0]!.writtenAt;
    StuffApi.destruct(b);

    await RecordApi.wipe({ dryRun: false });

    const [row] = db.all(Collections.HolderSnapshots);
    expect(row!.shed).toBe(true);
    expect(row!.writtenAt).toBe(writtenAt);
    const kept = new Set(AVATAR_DURABLE_FIELDS.map((f) => f.mixin));
    expect(Object.keys(row!.state as object).filter((k) => !kept.has(k))).toEqual([]);
    expect(await PersistableApi.isShed(key, key)).toBe(true);

    const fresh = body('pid-d-2');
    await PersistableApi.materialize(fresh, key);
    expect(fresh.getName()).toBe('Wren');
    expect(fresh.getLongDescription()).toBe('tall, with ink on her hands');
  });

  it('the next whole capture clears the mark', async () => {
    const b = body('pid-d-3');
    const key = b.getIdentityPath()!;
    await PersistableApi.capture(b, key);
    await RecordApi.wipe({ dryRun: false });
    expect(await PersistableApi.isShed(key, key)).toBe(true);

    await PersistableApi.capture(b, key);
    expect(await PersistableApi.isShed(key, key)).toBe(false);
  });
});
