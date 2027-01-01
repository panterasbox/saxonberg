/**
 * `TestHarnessApi.stage` — an argument `{ $stuff: <id> }` is the live object
 * of that id, so a setter that takes a person (`setRegard(subject, n)`) can be
 * staged over the wire, which carries only JSON (the tropes drive's petting
 * step). An id nothing answers to is refused, never passed through.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { TestHarnessApi } from '../../../../api/test-harness';
import { StuffApi } from '../../../../api/stuff';
import type { Stuff } from '../../../../lib/stuff/Stuff';

function fakeTarget(): { target: Stuff; setRegard: ReturnType<typeof vi.fn> } {
  const setRegard = vi.fn();
  const target = { setRegard, isDestroyed: () => false } as unknown as Stuff;
  return { target, setRegard };
}

describe('testharness stage — arguments that name live objects', () => {
  afterEach(() => vi.restoreAllMocks());

  it('resolves `{ $stuff }` to the live object and passes plain values through', async () => {
    const { target, setRegard } = fakeTarget();
    const person = { isDestroyed: () => false } as unknown as Stuff;
    vi.spyOn(StuffApi, 'singleton').mockResolvedValue(target);
    vi.spyOn(StuffApi, 'findById').mockImplementation((id: string) => (id === 'p1' ? person : undefined) as never);

    await TestHarnessApi.stage('/nature/agent/cat', 'setRegard', [{ $stuff: 'p1' }, 90]);

    expect(setRegard).toHaveBeenCalledWith(person, 90);
  });

  it('refuses an id nothing answers to', async () => {
    const { target, setRegard } = fakeTarget();
    vi.spyOn(StuffApi, 'singleton').mockResolvedValue(target);
    vi.spyOn(StuffApi, 'findById').mockReturnValue(undefined as never);

    await expect(TestHarnessApi.stage('/nature/agent/cat', 'setRegard', [{ $stuff: 'nobody' }, 90])).rejects.toThrow(
      /no live object 'nobody'/,
    );
    expect(setRegard).not.toHaveBeenCalled();
  });
});
