/**
 * TestHooks.hasLeftWorld — what the wire harness's `Session.signOut` waits on
 * (#190): the body worn under an identity is out of the world, not merely
 * asked to go.
 */

import '../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestHooks } from '../TestHooks';
import { StuffApi } from '../../mud/api/stuff';
import Location from '../../mud/lib/place/Location';
import { makeStuffAtPath } from '../../mud/lib/security/__tests__/test-setup';

const WORN = '/test/left/somebody';

describe('TestHooks.hasLeftWorld', () => {
  beforeEach(() => {
    process.env.AUTH_MODE = 'test';
  });
  afterEach(() => {
    process.env.AUTH_MODE = 'test';
    StuffApi.clearAll();
  });

  it('⭐ no while the body stands, yes once it is gone', async () => {
    const body = makeStuffAtPath(() => new Location(), WORN);
    await expect(TestHooks.hasLeftWorld(WORN)).resolves.toBe(false);
    StuffApi.destruct(body);
    await expect(TestHooks.hasLeftWorld(WORN)).resolves.toBe(true);
  });

  it('⛔ refuses outright when AUTH_MODE is not test', async () => {
    delete process.env.AUTH_MODE;
    await expect(TestHooks.hasLeftWorld(WORN)).rejects.toThrow(/test-only/i);
  });
});
