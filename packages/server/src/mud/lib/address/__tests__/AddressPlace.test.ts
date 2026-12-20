/**
 * ⭐⭐ `AddressApi.resolvePlace` — the ONE way a player names a place.
 *
 * ⚠⚠ Why it exists: this ladder was living in two controllers and they
 * had drifted. `job post` knew `here`/reachable/path; `ship` knew
 * reachable/path — and a shipment's destination is BY DEFINITION out of
 * reach, so a literal template path was the only working form and both
 * of `ship`'s own help examples were lies. Nothing caught it because
 * the drive never shipped anything.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AddressApi } from '../../../api/address';
import { StuffApi } from '../../../api/stuff';
import AddressRegistry from '../../../platform/idea/registry/AddressRegistry';
import Locality from '../../../platform/idea/Locality';
import { Idea } from '../../stuff/Idea';
import type { Stuff } from '../../stuff/Stuff';
import { makeStuffAtPath } from '../../security/__tests__/test-setup';

const REGISTRY = '/platform/idea/registry/AddressRegistry';

/** A Locality at `/address/<address>` (its address IS its path — paths W11) that answers to `name`. */
function locality(name: string, address: string): Locality {
  return makeStuffAtPath(() => {
    const l = new Locality();
    l.setName(name);
    return l;
  }, `/address/${address}`);
}

describe('AddressApi.resolvePlace', () => {
  let asker: Stuff;

  beforeEach(async () => {
    // One index per test — `resolvePlace` is async now and its gate readies
    // the index by its path, which must name exactly one (load-on-use W5).
    StuffApi.clearAll();
    AddressApi._resetRegistryRefForReload();
    makeStuffAtPath(() => new AddressRegistry(), REGISTRY);
    // Index by hand — `onCreate` walks the shipped Locality roster,
    // which is content this unit test has no business standing up.
    asker = makeStuffAtPath(() => new Idea(), '/stuff/test/asker');
  });
  afterEach(() => vi.restoreAllMocks());

  it('⭐ names a remote place by the NAME it is known by', async () => {
    const rejection = locality('Rejection', 'terminus/rejection');
    AddressApi.registerLocality(rejection);
    expect(await AddressApi.resolvePlace('Rejection', asker)).toBe(
      '/address/terminus/rejection',
    );
    // Case-insensitively — nobody capitalizes at a shipping desk.
    expect(await AddressApi.resolvePlace('rejection', asker)).toBe(
      '/address/terminus/rejection',
    );
  });

  it('names one by its ADDRESS in the namespace', async () => {
    const rejection = locality('Rejection', 'terminus/rejection');
    AddressApi.registerLocality(rejection);
    expect(await AddressApi.resolvePlace('terminus/rejection', asker)).toBe(
      '/address/terminus/rejection',
    );
  });

  it('⚠⚠ a NAME COLLISION resolves to the BROADER place, deterministically', async () => {
    // Two Localities may share a name (the realm and its city both
    // were called Terminus until 2026-11-20). A plain Map would let
    // whichever indexed last win — silently, and differently on every boot.
    const city = locality('Terminus', 'terminus/city');
    const town = locality('Terminus', 'terminus');
    AddressApi.registerLocality(city);
    AddressApi.registerLocality(town);
    expect(await AddressApi.resolvePlace('Terminus', asker)).toBe(
      '/address/terminus',
    );
    // …and the order of registration cannot change the answer.
    AddressApi.registerLocality(city);
    expect(await AddressApi.resolvePlace('Terminus', asker)).toBe(
      '/address/terminus',
    );
  });

  it('takes a durable path verbatim, and answers nothing for a name nobody knows', async () => {
    expect(await AddressApi.resolvePlace('/test/place/pithead-yard', asker)).toBe(
      '/test/place/pithead-yard',
    );
    expect(await AddressApi.resolvePlace('Narnia-on-Sea', asker)).toBe('');
  });

  it('`here` is where the asker stands', async () => {
    expect(await AddressApi.resolvePlace('here', asker, '/test/place/quay')).toBe(
      '/test/place/quay',
    );
  });
});
