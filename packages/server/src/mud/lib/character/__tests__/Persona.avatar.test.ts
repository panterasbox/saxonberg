/**
 * `PersonaMixin.avatarImage` — the player's own mark, a MEDIA KEY, never a
 * URL (front-page-sources, the masthead's avatar).
 */
import "../../../../test-bootstrap";
import { describe, it, expect } from 'vitest';
import { Character } from '../Character';
import { Refusal } from '../../errors';
import { makeStuff } from '../../security/__tests__/test-setup';

class TestCharacter extends Character {}

function refusalOf(fn: () => void): string | null {
  try {
    fn();
    return null;
  } catch (err) {
    return err instanceof Refusal ? err.reason : `threw ${String(err)}`;
  }
}

describe('PersonaMixin — the avatar image', () => {
  it('starts with none; a media key is kept, its leading slash dropped', () => {
    const c = makeStuff(() => new TestCharacter());
    expect(c.getAvatarImage()).toBeNull();
    c.setAvatarImage('/avatar/bobalu-smallberries.png');
    expect(c.getAvatarImage()).toBe('avatar/bobalu-smallberries.png');
  });

  it.each([
    'https://evil.example/tracker.png',
    'avatar/../../secrets.png',
    'avatar/notes.txt',
    'data:image/png;base64,AAAA',
    'avatar/with space.png',
  ])('refuses %s as not a key, and keeps what it had', (bad) => {
    const c = makeStuff(() => new TestCharacter());
    c.setAvatarImage('avatar/mine.png');
    expect(refusalOf(() => c.setAvatarImage(bad))).toBe('avatar-not-a-key');
    expect(c.getAvatarImage()).toBe('avatar/mine.png');
  });

  it('clears with null or an empty string', () => {
    const c = makeStuff(() => new TestCharacter());
    c.setAvatarImage('avatar/mine.png');
    c.setAvatarImage('');
    expect(c.getAvatarImage()).toBeNull();
    c.setAvatarImage('avatar/mine.png');
    c.setAvatarImage(null);
    expect(c.getAvatarImage()).toBeNull();
  });
});
