import { describe, expect, it } from 'vitest';
import { SerialQueue } from '../SerialQueue';

/** A promise the test resolves by hand. */
function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe('SerialQueue', () => {
  it('runs one key in arrival order, each section after the last has settled', async () => {
    const q = new SerialQueue();
    const gate = deferred();
    const seen: string[] = [];
    const a = q.run('k', async () => {
      seen.push('a:start');
      await gate.promise;
      seen.push('a:end');
      return 'a';
    });
    const b = q.run('k', () => {
      seen.push('b');
      return 'b';
    });
    await Promise.resolve();
    expect(seen).toEqual(['a:start']);
    gate.resolve();
    expect(await a).toBe('a');
    expect(await b).toBe('b');
    expect(seen).toEqual(['a:start', 'a:end', 'b']);
  });

  it('never makes one key wait on another', async () => {
    const q = new SerialQueue();
    const gate = deferred();
    const held = q.run('x', () => gate.promise);
    expect(await q.run('y', () => 7)).toBe(7);
    gate.resolve();
    await held;
  });

  it("an earlier failure rejects only its own caller and does not break the chain", async () => {
    const q = new SerialQueue();
    const failed = q.run('k', () => {
      throw new Error('boom');
    });
    const after = q.run('k', async () => 'still runs');
    await expect(failed).rejects.toThrow('boom');
    expect(await after).toBe('still runs');
  });

  it('allSettled waits for every section queued at the call, and never rejects', async () => {
    const q = new SerialQueue();
    const gate = deferred();
    let done = false;
    const slow = q.run('k', async () => {
      await gate.promise;
      done = true;
    });
    const failing = q.run('j', () => Promise.reject(new Error('no')));
    const idle = q.allSettled();
    gate.resolve();
    await idle;
    expect(done).toBe(true);
    await expect(failing).rejects.toThrow('no');
    await slow;
  });
});
