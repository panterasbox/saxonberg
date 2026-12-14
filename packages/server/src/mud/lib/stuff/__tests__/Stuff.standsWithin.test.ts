/**
 * ⭐ `Stuff.standsWithin(extent)` (the MCP build, D6; W0.5) — the
 * jurisdiction rule's two "where is it" rungs, as one method two askers
 * share: the sandbox gate, and a token connection's extent check on the
 * body that would run a command. The path you ANSWER TO (identity, never
 * the lineage every character shares), or a host up your chain;
 * segment-wise; a host that throws is no host.
 */

import '../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { Idea } from '../Idea';
import type { Stuff } from '../Stuff';
import { makeStuffAtPath } from '../../security/__tests__/test-setup';

/** A Stuff whose host is whatever the test says. */
class Hosted extends Idea {
  public host: Stuff | null = null;
  public throws = false;
  override jurisdictionHost(): Stuff | null {
    if (this.throws) throw new Error('no answer');
    return this.host;
  }
}

const at = (row: string, identity?: string): Hosted => makeStuffAtPath(() => new Hosted(), row, identity);

describe('Stuff.standsWithin', () => {
  it('a thing whose identity is under the extent stands within it', () => {
    expect(at('/world/lot-7/bench').standsWithin('/world/lot-7')).toBe(true);
    expect(at('/world/lot-7').standsWithin('/world/lot-7')).toBe(true);
  });

  it('segment-wise: /world/lot-7 does not cover /world/lot-70', () => {
    expect(at('/world/lot-70/bench').standsWithin('/world/lot-7')).toBe(false);
  });

  it("a person stands where their host is, never by the row every body is cloned from", () => {
    const room = at('/world/lot-7/place/yard');
    const body = at('/platform/agent/PrimaryAvatar', '/platform/agent/Avatar/ana');
    body.host = room;
    expect(body.standsWithin('/world/lot-7')).toBe(true);
    expect(body.standsWithin('/platform/agent/PrimaryAvatar')).toBe(false);
    body.host = at('/world/plaza');
    expect(body.standsWithin('/world/lot-7')).toBe(false);
  });

  it('walks the whole chain: a cup on a table in a room', () => {
    const room = at('/world/lot-7/place/yard');
    const table = at('/stuff/thing/table');
    table.host = room;
    const cup = at('/stuff/thing/cup');
    cup.host = table;
    expect(cup.standsWithin('/world/lot-7')).toBe(true);
  });

  it('a host that throws is no host (fail closed)', () => {
    const body = at('/platform/agent/PrimaryAvatar', '/platform/agent/Avatar/ana');
    body.host = at('/world/lot-7/place/yard');
    body.throws = true;
    expect(body.standsWithin('/world/lot-7')).toBe(false);
  });

  it('nowhere is within nothing', () => {
    expect(at('/stuff/thing/cup').standsWithin('/world/lot-7')).toBe(false);
  });
});
