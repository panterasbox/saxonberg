/**
 * ModerationNode — the one coverage rule (moderation-go-live D5): the realm
 * covers everything, a place covers itself and its sub-paths, a channel or a
 * relay covers only itself.
 */
import '../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { ModerationNode } from '../ModerationNode';

const n = (k: string): ModerationNode => new ModerationNode(k);

describe('ModerationNode.covers', () => {
  it('the realm covers every node', () => {
    for (const k of ['realm', 'place:/test/a', 'channel:abc', 'relay:twitch:chan']) {
      expect(n('realm').covers(n(k)), k).toBe(true);
    }
  });

  it('a place covers itself and the places beneath it — never a sibling with a shared prefix', () => {
    const town = n('place:/test/town');
    expect(town.covers(n('place:/test/town'))).toBe(true);
    expect(town.covers(n('place:/test/town/square'))).toBe(true);
    expect(town.covers(n('place:/test/townhall'))).toBe(false);
    expect(town.covers(n('place:/test'))).toBe(false);
    expect(town.covers(n('realm'))).toBe(false);
  });

  it('a trailing slash names the same place', () => {
    expect(n('place:/test/town/').key()).toBe('place:/test/town');
    expect(n('place:/test/town/').covers(n('place:/test/town/x'))).toBe(true);
  });

  it('a channel and a relay cover only themselves; a place never covers a channel', () => {
    expect(n('channel:abc').covers(n('channel:abc'))).toBe(true);
    expect(n('channel:abc').covers(n('channel:abd'))).toBe(false);
    expect(n('relay:twitch:a').covers(n('relay:twitch:a'))).toBe(true);
    expect(n('relay:twitch:a').covers(n('relay:twitch:b'))).toBe(false);
    expect(n('place:/').covers(n('channel:abc'))).toBe(false);
  });

  it("⭐ `channels:` covers the channels whose path is at or beneath it — never a place, a sibling or an id (standing D41)", () => {
    const post = n('channels:/test/post/channels/');
    expect(post.key()).toBe('channels:/test/post/channels');
    expect(post.kind()).toBe('channels');
    expect(post.covers(n('channel:/test/post/channels/help'))).toBe(true);
    expect(post.covers(n('channel:/test/post/channels'))).toBe(true);
    expect(post.covers(n('channel:/test/post/channelsX'))).toBe(false);
    expect(post.covers(n('channel:help-id'))).toBe(false);
    expect(post.covers(n('place:/test/post/channels/help'))).toBe(false);
    expect(post.covers(n('relay:twitch:a'))).toBe(false);
    expect(post.covers(n('channels:/test/post/channels'))).toBe(true);
    expect(post.covers(n('channels:/test/post/channels/sub'))).toBe(false);
    // A place never covers a channel, and the realm covers it.
    expect(n('place:/test/post/channels').covers(n('channel:/test/post/channels/help'))).toBe(false);
    expect(n('realm').covers(post)).toBe(true);
  });

  it('⭐ `coveredBy` and `storedWithin` are `covers`, asked from below and of the record', () => {
    const keys = [
      'realm', 'place:/', 'place:/test', 'place:/test/bar', 'place:/test/barn', 'place:/test/bar/back',
      'channels:/', 'channels:/test', 'channels:/test/bar', 'channel:/test', 'channel:/test/bar',
      'channel:/testly', 'channel:help', 'relay:twitch:wren', 'relay:twitch:wrenna',
    ];
    const holds = (stored: ReturnType<ModerationNode['storedWithin']>, key: string): boolean =>
      stored === null || stored.some((c) => (typeof c === 'string' ? c === key : key >= c.$gte && key < c.$lt));
    for (const a of keys) {
      const above = new ModerationNode(a);
      for (const b of keys) {
        const below = new ModerationNode(b);
        expect([a, b, below.coveredBy().includes(a)]).toEqual([a, b, above.covers(below)]);
        expect([a, b, holds(above.storedWithin(), b)]).toEqual([a, b, above.covers(below)]);
      }
    }
  });

  it('a malformed key is a defect and throws', () => {
    for (const bad of ['', 'place:', 'place:relative', 'channel:', 'channels:', 'channels:relative', 'relay:twitch', 'galaxy']) {
      expect(() => n(bad), bad).toThrow();
    }
  });

  it('labels', () => {
    expect(n('realm').label()).toBe('the realm');
    expect(n('place:/test/town/market-square').label()).toBe('market square');
    expect(n('relay:twitch:chan').label()).toBe('Twitch chat');
  });
});
