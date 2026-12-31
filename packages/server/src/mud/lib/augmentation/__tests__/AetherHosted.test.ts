/**
 * AetherHostedMixin — the update side of the aether hosting relation.
 * Asserts the back-ref surface and that a bare Idea (Biome-shaped) is
 * unaffected (the must-be-hosted invariant lives on the relation, not
 * on Idea).
 */

import "../../../../test-bootstrap";
import { describe, it, expect } from 'vitest';
import { AetherHostedMixin } from '../AetherHosted';
import { AetherMixin } from '../../message/Aether';
import { AetherHostMixin } from '../../augmentation/AetherHost';
import { Idea } from '../../stuff/Idea';
import { MixinApi } from '../../../api/mixin';
import { ProxyApi } from '../../../api/proxy';
import { makeStuff } from '../../security/__tests__/test-setup';

class TestUpdate extends AetherHostedMixin(Idea) {}
class TestHost extends AetherHostMixin(AetherMixin(Idea)) {}

describe('AetherHostedMixin', () => {
  it('starts unhosted; its host records the back-ref, and clears it when it lets go', () => {
    const update = makeStuff(() => new TestUpdate());
    const host = makeStuff(() => new TestHost());
    expect(update.isAetherHosted()).toBe(false);
    expect(update.getHost()).toBeNull();

    host.hostApp(update);
    expect(update.getHost()).toBe(host);
    expect(update.isAetherHosted()).toBe(true);

    host.unhostApp(update);
    expect(update.isDestroyed()).toBe(true);
    // The raw app, past the guard a destroyed one answers through.
    expect(ProxyApi.unwrap(update).getHost()).toBeNull();
  });

  it('a bare Idea composes no AetherHostedMixin (unaffected)', () => {
    const idea = makeStuff(() => new Idea());
    expect(MixinApi.isAetherHosted(idea)).toBe(false);
  });

  it('an AetherHostedMixin update narrows via the predicate', () => {
    const update = makeStuff(() => new TestUpdate());
    expect(MixinApi.isAetherHosted(update)).toBe(true);
  });
});
