/**
 * Tests for User (a Document — plain persisted record, NOT a Stuff).
 *
 * Covers:
 * - Persistent fields configuration (includes playerIds ownership list)
 * - Collection name configuration
 * - User instances are plain objects (no stuffId / no StuffApi registration)
 */

import "../../../../test-bootstrap";
import { describe, it, expect } from 'vitest';
import { User } from '../User';
import { MixinApi } from '../../../api/mixin';

describe('User', () => {
  describe('collectionName', () => {
    it('should have correct MongoDB collection name', () => {
      expect(User.collectionName).toBe('users');
    });
  });

  describe('persistentFields', () => {
    it('should include playerIds (authoritative character-ownership list)', () => {
      expect(MixinApi.getAllPersistentFields(User)).toContain('playerIds');
    });

    it('should be exactly playerIds + the Compact character + the age mark — no provider keys (account links D31, front-page D13)', () => {
      expect(MixinApi.getAllPersistentFields(User)).toEqual([
        'playerIds',
        'compactPlayerId',
        'over13',
      ]);
    });
  });

  describe('User instance', () => {
    it('should initialize playerIds to an empty array', () => {
      const user = new User();
      expect(Array.isArray(user.playerIds)).toBe(true);
      expect(user.playerIds).toEqual([]);
    });

    it('should have _id field (undefined until saved)', () => {
      const user = new User();
      expect(user).toHaveProperty('_id');
      expect(user._id).toBeUndefined();
    });

    it('should be a plain object, not a registered Stuff (no stuffId)', () => {
      const user = new User();
      expect((user as unknown as { stuffId?: unknown }).stuffId).toBeUndefined();
    });

    it('should initialize createdAt and updatedAt timestamps', () => {
      const user = new User();
      expect(user.createdAt).toBeInstanceOf(Date);
      expect(user.updatedAt).toBeInstanceOf(Date);
    });

    it('should allow appending to playerIds', () => {
      const user = new User();
      user.playerIds.push('slot-1', 'slot-2');
      expect(user.playerIds).toEqual(['slot-1', 'slot-2']);
    });
  });

  describe('the Compact character (front-page-sources D1)', () => {
    it('is the first character when the account never chose', () => {
      const user = new User();
      user.playerIds.push('a', 'b');
      expect(user.compactCharacterId()).toBe('a');
    });

    it('is the chosen character while it is on the account', () => {
      const user = new User();
      user.playerIds.push('a', 'b');
      user.setCompactCharacter('b');
      expect(user.compactCharacterId()).toBe('b');
    });

    it('falls back to the first character when the chosen one left the account', () => {
      const user = new User();
      user.playerIds.push('a', 'b');
      user.compactPlayerId = 'gone';
      expect(user.compactCharacterId()).toBe('a');
    });

    it('is null for an account with no character', () => {
      expect(new User().compactCharacterId()).toBeNull();
    });

    it("refuses to designate a character the account does not own", () => {
      const user = new User();
      user.playerIds.push('a');
      expect(() => user.setCompactCharacter('stranger')).toThrow();
    });
  });
});
