/**
 * ShadowChangedEvent: its KIND and payload shape. Who fires it is
 * `api/__tests__/shadow.test.ts` and `lib/disguise`'s suite; who hears it,
 * `api/__tests__/event.about.test.ts`.
 */

import { describe, it, expect } from 'vitest';
import { ShadowChangedEvent } from '../ShadowChangedEvent';

describe('ShadowChangedEvent', () => {
  it('carries kind, payload, and exposes static KIND', () => {
    const event = new ShadowChangedEvent({
      target: 'stuff-1',
      shadow: 'HoodShadow',
      cause: 'attach',
    });
    expect(event.kind).toBe('stuff.shadowChanged');
    expect(ShadowChangedEvent.KIND).toBe('stuff.shadowChanged');
    expect(event.payload).toEqual({
      target: 'stuff-1',
      shadow: 'HoodShadow',
      cause: 'attach',
    });
  });

  it('cause supports attach / detach / mutate', () => {
    for (const cause of ['attach', 'detach', 'mutate'] as const) {
      const event = new ShadowChangedEvent({
        target: 't',
        shadow: 's',
        cause,
      });
      expect(event.payload.cause).toBe(cause);
    }
  });
});
