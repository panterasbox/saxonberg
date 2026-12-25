/**
 * Unit tests for the canned brains' decision logic. Each brain is a
 * stateless strategy: given a `BrainContext`, it emits through the
 * context's helpers. We drive `act()` with a fake context whose
 * `say`/`emote`/`emoteFree` are spies, so brain logic is tested without
 * a live host. Movement brains (wanders/patrols) guard on the
 * host's mixins and no-op against a plain fake host — their traversal is
 * covered in Behaved.test.ts with a real host.
 */

// Import-ORDER, not wiring: this file composes a mixin at module
// scope, and the mixin's own module sits in an import cycle that only
// resolves once the graph is loaded in bootstrap order. The global
// `setupFiles` used to do that incidentally for all 964 files; with it
// gone, the four files relying on it say so. Removing this line fails
// the file at COLLECTION ("MixinName is not a function"), which is why
// it survived unnoticed — see docs/testing.md § The four cycle files.
import "../../../../test-bootstrap";
import { describe, it, expect, vi } from 'vitest';
import type { BrainContext, BrainStatics } from '../brain';
import { brain as idles } from '../idles';
import { brain as randomChatter } from '../random-chatter';
import { brain as greets } from '../greets';
import { brain as reacts } from '../reacts';
import { brain as wanders } from '../wanders';
import { brain as patrols } from '../patrols';
import type { Stuff } from '../../stuff/Stuff';
import { BrainMoves } from '../BrainMoves';

function fakeCtx(
  config: Record<string, unknown>,
  perceived?: BrainContext['perceived']
): BrainContext & {
  say: ReturnType<typeof vi.fn>;
  emote: ReturnType<typeof vi.fn>;
  emoteFree: ReturnType<typeof vi.fn>;
} {
  const host = { stuffId: 'host-1' } as unknown as Stuff;
  return {
    host,
    config,
    state: {},
    perceived,
    trigger: { source: 'cadence', raw: 'cadence:1s' },
    say: vi.fn(),
    emote: vi.fn(async () => undefined),
    ...new BrainMoves(host, config).members(),
    emoteFree: vi.fn(),
  };
}

describe('idles brain', () => {
  it('samples a say entry from the pool', () => {
    const ctx = fakeCtx({ pool: [{ kind: 'say', value: 'hi' }] });
    void idles.act(ctx);
    expect(ctx.say).toHaveBeenCalledWith('hi');
  });

  it('samples an emote entry', () => {
    const ctx = fakeCtx({ pool: [{ kind: 'emote', value: 'wave' }] });
    void idles.act(ctx);
    expect(ctx.emote).toHaveBeenCalledWith('wave');
  });

  it('defaults unknown kind to a free-form emote', () => {
    const ctx = fakeCtx({ pool: [{ value: 'polishes a glass' }] });
    void idles.act(ctx);
    expect(ctx.emoteFree).toHaveBeenCalledWith('polishes a glass');
  });

  it('no-ops on an empty pool', () => {
    const ctx = fakeCtx({ pool: [] });
    void idles.act(ctx);
    expect(ctx.say).not.toHaveBeenCalled();
    expect(ctx.emoteFree).not.toHaveBeenCalled();
  });

  it('declares the label and no slot claims', () => {
    expect(idles.label).toBe('idles');
    expect((idles as BrainStatics).claims).toBeUndefined();
  });
});

describe('random-chatter brain', () => {
  it('says a line from the list and claims voice', () => {
    const ctx = fakeCtx({ lines: ['nice weather'] });
    randomChatter.act(ctx);
    expect(ctx.say).toHaveBeenCalledWith('nice weather');
    expect(randomChatter.claims).toEqual(['voice']);
  });

  it('no-ops with no lines', () => {
    const ctx = fakeCtx({ lines: [] });
    randomChatter.act(ctx);
    expect(ctx.say).not.toHaveBeenCalled();
  });
});

describe('greets brain', () => {
  it('greets the arriving subject and claims attention', async () => {
    const subject = { stuffId: 'player-1' } as unknown as Stuff;
    const ctx = fakeCtx(
      { lines: ['welcome in'] },
      { frame: { topic: 'act.move' } as never, subject }
    );
    await greets.act(ctx);
    expect(ctx.say).toHaveBeenCalledWith('welcome in', subject, undefined);
    expect(greets.claims).toEqual(['attention']);
  });
});

describe('reacts brain', () => {
  it('emotes back at the perceived actor', () => {
    const subject = { stuffId: 'player-1' } as unknown as Stuff;
    const ctx = fakeCtx(
      { reactions: [{ emote: 'nod' }] },
      { frame: { topic: 'act.emote' } as never, subject }
    );
    void reacts.act(ctx);
    expect(ctx.emote).toHaveBeenCalledWith('nod', subject);
  });

  it('falls back to a spoken response', () => {
    const ctx = fakeCtx(
      { reactions: [{ respond: 'ha!' }] },
      { frame: {} as never, subject: { stuffId: 'p' } as unknown as Stuff }
    );
    void reacts.act(ctx);
    expect(ctx.say).toHaveBeenCalledWith('ha!', expect.anything());
  });
});

describe('movement brains guard on host mixins', () => {
  it('wanders no-ops against a non-Mobile host', async () => {
    const ctx = fakeCtx({ avoid: [] });
    await wanders.act(ctx);
    expect(wanders.claims).toEqual(['body']);
    expect(wanders.requiresFree).toEqual(['attention']);
  });

  it('patrols no-ops against a non-Mobile host', async () => {
    const ctx = fakeCtx({ route: ['north'] });
    await patrols.act(ctx);
    expect(patrols.requiresFree).toEqual(['attention']);
  });

  // ⛔ `shifts` retired 2026-09-30 — presence and cover are the roster
  // tick's (`EmploymentLogic.shiftMove.test.ts`). It polled every 30 s to
  // notice an hourly flip.
});
