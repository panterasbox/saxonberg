/**
 * WhoController — the online roster render + filters. The roster source
 * (`SocialApi.online`) and the per-row composer (`SocialApi.composeRow`)
 * are stubbed; the emitted scene body is captured by stubbing
 * `MessageApi.scene` (the `StandingController` test precedent).
 */

import "../../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import WhoController from '../WhoController';
import { SocialApi, type RosterRow } from '../../../../../../api/social';
import { MessageApi } from '../../../../../../api/message';
import { Mml } from '../../../../../../api/mml';
import { StuffApi } from '../../../../../../api/stuff';
import { makeStuff } from '../../../../../../lib/security/__tests__/test-setup';
import type { Stuff } from '../../../../../../lib/stuff/Stuff';
import type { CommandContext } from '../../../../../../api/command';
import { MixinApi } from '../../../../../../api/mixin';
import { TestHarnessApi } from '../../../../../../api/test-harness';

let captured: string;

function captureBody(): void {
  captured = '';
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    // ⭐ `meta({ carded: true })` — the marker `shell.result` filters on.
    b.meta = () => b;
    b.toSelf = (body: Mml) => {
      captured = body.toString();
      return b;
    };
    b.send = () => {};
    return b as never;
  });
}

function ctxFor(giver: Stuff): CommandContext {
  return { commandGiver: giver, note: vi.fn() } as unknown as CommandContext;
}

const ROWS: Record<string, RosterRow> = {
  tolla: {
    handle: '/platform/agent/Avatar/tolla',
    header: 'Tolla',
    country: 'Brazil',
    status: 'idle',
    recognized: true,
  },
  stranger: {
    handle: '/platform/agent/Avatar/kenji',
    header: 'a tall stranger',
    country: 'Japan',
    recognized: false,
  },
};

function person(id: keyof typeof ROWS): Stuff {
  return { stuffId: id } as unknown as Stuff;
}

beforeEach(() => captureBody());
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('WhoController', () => {
  beforeEach(() => {
    vi.spyOn(SocialApi, 'online').mockReturnValue([
      person('tolla'),
      person('stranger'),
    ] as never);
    vi.spyOn(MixinApi, 'isNotifyPolicy').mockReturnValue(true);
  });

  it('lists every online person, lensed, with country and a notable status', async () => {
    const viewer = {
      stuffId: 'v1',
      composeRosterRow: (t: { stuffId: string }) =>
        ROWS[t.stuffId as keyof typeof ROWS]!,
    } as unknown as Stuff;
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new WhoController()).execute({} as never, ctx$)))(ctxFor(viewer));
    expect(captured).toContain('Online — 2');
    expect(captured).toContain('Tolla');
    expect(captured).toContain('Brazil');
    expect(captured).toContain('idle');
    expect(captured).toContain('a tall stranger');
    expect(captured).toContain('Japan');
  });

  it('--country narrows on the already-public country field', async () => {
    const viewer = {
      stuffId: 'v1',
      composeRosterRow: (t: { stuffId: string }) =>
        ROWS[t.stuffId as keyof typeof ROWS]!,
    } as unknown as Stuff;
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new WhoController()).execute({ country: 'brazil' } as never, ctx$)))(ctxFor(viewer));
    expect(captured).toContain('Tolla');
    expect(captured).not.toContain('Japan');
  });
});
