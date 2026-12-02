/**
 * The Exchange build W9a: a fork slice's applier may be asynchronous (an app
 * stands up by a clone), and the fork is complete when the returned promise
 * resolves; the synchronous merge path refuses one, loudly (P3).
 */

import '../../../../test-bootstrap';
import { describe, it, expect, afterEach } from 'vitest';
import { ForkableMixin } from '../Forkable';
import { Idea } from '../../stuff/Idea';
import { StuffApi } from '../../../api/stuff';
import { PersistableApi } from '../../../api/persistable';
import { makeStuff } from '../../security/__tests__/test-setup';

class Slow extends ForkableMixin(Idea) {
  value = 0;
  forkSlice_Slow(): number {
    return this.value;
  }
  mergeSlice_Slow(v: number): Promise<void> {
    return new Promise((done) =>
      setTimeout(() => {
        this.value = v;
        done();
      }, 5),
    );
  }
}

afterEach(() => StuffApi.clearAll());

describe('an asynchronous fork slice', () => {
  it('applies, and the fork is complete when forkRuntimeState resolves', async () => {
    const a = makeStuff(() => new Slow());
    const b = makeStuff(() => new Slow());
    a.value = 7;
    await PersistableApi.forkRuntimeState(a, b);
    expect(b.value).toBe(7);
  });

  it('applyForkedState returns nothing when every applier is synchronous', () => {
    const b = makeStuff(() => new Slow());
    expect(b.applyForkedState({ Other: 1 })).toBeUndefined();
  });

  it('a synchronous merge of an asynchronous slice throws', () => {
    const a = makeStuff(() => new Slow());
    const b = makeStuff(() => new Slow());
    expect(() => PersistableApi.mergeRuntimeState(a, b, ['Slow'])).toThrow(/merged asynchronously/);
  });
});
