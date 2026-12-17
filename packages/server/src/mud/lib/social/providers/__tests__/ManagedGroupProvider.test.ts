/**
 * `ManagedGroupProvider` — the change listeners of the groups kept at paths
 * (paths D5): a listener hears its own group's changes and no other's, a
 * cancelled one hears nothing, and one that throws is logged and never
 * stops the others (#265's catch).
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { ManagedGroupProvider } from '../ManagedGroupProvider';

afterEach(() => vi.restoreAllMocks());

describe('ManagedGroupProvider', () => {
  it('tells only the listeners of the group that changed', () => {
    const p = new ManagedGroupProvider();
    const a = vi.fn();
    const b = vi.fn();
    p.onChange('/home/a/groups/x', a);
    p.onChange('/home/a/groups/y', b);
    p.fireChange('/home/a/groups/x');
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).not.toHaveBeenCalled();
  });

  it('a cancelled listener hears nothing', () => {
    const p = new ManagedGroupProvider();
    const a = vi.fn();
    p.onChange('/g', a).cancel();
    p.fireChange('/g');
    expect(a).not.toHaveBeenCalled();
  });

  it('a listener that throws is logged and the others still hear', () => {
    const p = new ManagedGroupProvider();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const after = vi.fn();
    p.onChange('/g', () => {
      throw new Error('boom');
    });
    p.onChange('/g', after);
    p.fireChange('/g');
    expect(after).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith('ManagedGroupProvider: change listener threw:', expect.any(Error));
  });
});
