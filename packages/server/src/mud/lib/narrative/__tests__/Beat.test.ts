/**
 * ⭐⭐ The detected-beat vocabulary is PUBLIC CONTRACT (tropes D29): this test
 * pins the list at its version. Changing a beat fails here until
 * `BEAT_VOCABULARY_VERSION` is bumped and this pin updated in the same
 * change — every roster reads these words.
 */
import { describe, it, expect } from 'vitest';
import { BEAT_VOCABULARY_VERSION, DETECTED_BEATS, DETECTED_BEAT_NAMES } from '../Beat';

describe('the beat vocabulary (D29)', () => {
  it('is version 6, and exactly these beats with these roles', () => {
    expect(BEAT_VOCABULARY_VERSION).toBe(6);
    expect(
      Object.fromEntries(DETECTED_BEAT_NAMES.map((b) => [b, [...DETECTED_BEATS[b].roles, DETECTED_BEATS[b].durable]])),
    ).toEqual({
      attempt: ['worker', 'for', true],
      aid: ['helper', 'helped', true],
      give: ['giver', 'receiver', true],
      exchange: ['seller', 'buyer', true],
      harm: ['harmer', 'harmed', true],
      kill: ['killer', 'killed', true],
      yield: ['yielder', 'victor', true],
      spare: ['sparer', 'spared', true],
      promise: ['promiser', 'promisee', true],
      keep: ['promiser', 'promisee', true],
      break: ['promiser', 'promisee', true],
      abandon: ['abandoner', 'charge', true],
      resolve: ['resolver', true],
      'hazard-left': ['leaver', 'met', true],
      tripped: ['tripper', 'leaver', true],
      provide: ['provider', 'provided', false],
      'share-meal': ['eater', 'companion', false],
      'finish-plate': ['eater', 'cook', false],
      'leave-place': ['host', false],
      tell: ['teller', 'told', false],
      soil: ['soiler', 'affected', false],
      tidy: ['tidier', 'for', false],
      'entered-shod': ['guest', 'holder', false],
      'entered-unshod': ['guest', 'holder', false],
      trace: ['carrier', 'sick', false],
    });
  });
});
