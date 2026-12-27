/**
 * A floor laid to live on (food-and-drink D65): cushions over it. It
 * rests whoever lies down on nothing, keeps no dirt, and is what you see and
 * sit on in place of the ground.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Floor from '../../../platform/thing/Floor';
import Location from '../../place/Location';
import Material from '../../material/Material';
import { Creature } from '../../creature/Creature';
import { Postures } from '../../slot/Postured';
import { DirtKinds } from '../../cleanliness/DirtKind';
import { ContainmentApi } from '../../../api/containment';
import { StuffApi } from '../../../api/stuff';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';

/** A room floored as `data` says, and somebody in it on their back, holding nothing. */
function lain(data: { restQuality?: number; shedsSoil?: boolean; covering?: string }): { floor: Floor; body: Creature; room: Location } {
  const room = makeStuff(() => new Location());
  const oak = makeStuffAtPath(() => {
    const m = new Material();
    m.setName('oak');
    return m;
  }, `/test/cushioned/oak-${room.stuffId}`);
  const floor = makeStuff(() => new Floor());
  floor.setMaterial(oak);
  if (data.restQuality !== undefined) floor.setRestQuality(data.restQuality);
  if (data.shedsSoil !== undefined) floor.setShedsSoil(data.shedsSoil);
  if (data.covering !== undefined) floor.setCovering(data.covering);
  room.addFixture(floor, 'floor');
  const body = makeStuff(() => new Creature());
  ContainmentApi.move(body as never, room as never);
  body.setPosture(Postures.Lie);
  return { floor, body, room };
}

describe('the cushioned floor', () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => StuffApi.clearAll());

  it('⭐ rests somebody lying on nothing at all, and is not *the ground*', () => {
    const { body } = lain({ restQuality: 1.4 });
    expect(body.restRead()).toMatchObject({ quality: 1.4, reasons: [] });
  });

  it('any other floor is the ground it always was', () => {
    const { body, floor } = lain({});
    expect(body.restRead()).toMatchObject({ quality: 1, reasons: ['ground'] });
    // Filthy too: only a floor laid to be slept on is read as a bed is.
    floor.soil(DirtKinds.CRUMBS, 5);
    expect(body.restRead().quality).toBe(1);
  });

  it('somebody on their feet is not resting on it', () => {
    const { body } = lain({ restQuality: 1.4 });
    body.setPosture(Postures.Stand);
    expect(body.restRead().quality).toBe(1);
  });

  it('⭐ keeps no dirt, and a floor like any other does', () => {
    const { floor } = lain({ shedsSoil: true });
    floor.soil(DirtKinds.CRUMBS, 5);
    expect(floor.soilBand()).toBe('clean');
    expect(floor.takesSoil()).toBe(false);
    const { floor: boards } = lain({});
    boards.soil(DirtKinds.CRUMBS, 5);
    expect(boards.soilBand()).not.toBe('clean');
  });

  it('what is laid over it is what you see: no word of the ground beneath', () => {
    expect(lain({}).floor.groundPhrase()).toMatch(/^It is oak/);
    expect(lain({ covering: 'cushions' }).floor.groundPhrase()).toBeNull();
  });
});
