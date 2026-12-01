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

  it('a malformed key is a defect and throws', () => {
    for (const bad of ['', 'place:', 'place:relative', 'channel:', 'relay:twitch', 'galaxy']) {
      expect(() => n(bad), bad).toThrow();
    }
  });

  it('labels', () => {
    expect(n('realm').label()).toBe('the realm');
    expect(n('place:/test/town/market-square').label()).toBe('market square');
    expect(n('relay:twitch:chan').label()).toBe('Twitch chat');
  });
});
