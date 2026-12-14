/**
 * ⭐ A terminal is a card (client-surface D6): every mode entry ensures a
 * PRIMARY terminal, `cockpit terminal` retargets it or opens another
 * beside it, each terminal has its own bar, and the primary can be moved
 * but never closed or put in the tray.
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import CockpitTerminalController from '../../platform/idea/cmd/shell/cockpit/CockpitTerminalController';
import { CardApi } from '../card';
import { StuffApi } from '../stuff';
import { EventApi } from '../event';
import { ShadowApi } from '../shadow';
import { MessageApi } from '../message';
import { MixinApi } from '../mixin';
import { SubscriptionApi } from '../subscription';
import { ChatApi } from '../chat';
import { SubjectApi } from '../subject';
import Subject from '../../lib/forum/Subject';
import { makeHarness, makeContext, type Harness } from './card-harness';
import { makeStuff } from '../../lib/security/__tests__/test-setup';
import type { CardPayload } from '@saxonberg/types';
import { TestHarnessApi } from '../test-harness';

beforeEach(() => {
  StuffApi.clearAll();
  ShadowApi._clearAllForTesting();
  EventApi._clearAllForTesting();
  SubscriptionApi._clearAllForTesting();
  CardApi._clearAllForTesting();
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const b: Record<string, unknown> = {};
    for (const k of ['topic', 'tags', 'toSelf']) b[k] = () => b;
    b.send = () => {};
    return b as never;
  });
  // ⭐ A terminal on a channel asks whether it is private (D8) — off the
  // open, unawaited. A channel is a subject's chat, named by its path (the
  // floor build, D21), and private when its readers are: the test supplies
  // the subject seam — `/home/p1/secret` is a home's (private), every other
  // path a public band.
  vi.spyOn(SubjectApi, 'subjectAt').mockImplementation(async (path: string) =>
    new Subject(path, { title: path.slice(path.lastIndexOf('/') + 1), surfaces: { 'open-chat': {} } }),
  );
  vi.spyOn(SubjectApi, 'readersWord').mockImplementation(async (path: string) =>
    path.startsWith('/home/') ? 'private' : 'public',
  );
  vi.spyOn(ChatApi, 'catalogue').mockResolvedValue({ resolveHandle: () => null } as never);
});
afterEach(() => vi.restoreAllMocks());

type TerminalPayload = Extract<CardPayload, { kind: 'terminal' }>;
const terminals = (h: Harness) =>
  h.interactive.listCards().filter((c) => c.cardId === 'terminal');
const payloadOf = (h: Harness, instanceId: string): TerminalPayload => {
  const opened = h.ofType('card-opened').find((e) => e.instanceId === instanceId);
  const touched = h.ofType('card-touched').filter((e) => e.instanceId === instanceId && e.payload);
  return ((touched[touched.length - 1]?.payload ?? opened?.payload) as TerminalPayload);
};

function run(h: Harness, model: Record<string, unknown>) {
  const ctx = makeContext(h, { commandText: 'cockpit terminal', verbs: ['cockpit'] });
  TestHarnessApi.actAs(ctx.commandGiver, () => makeStuff(() => new CockpitTerminalController()).execute(model as never, ctx));
  return ctx.getNotes();
}

describe('the primary terminal', () => {
  it('⭐ a mode entry mints ONE primary terminal, and re-entry retargets it', async () => {
    const h = await makeHarness();
    h.interactive.applyCardArrangement([], {});
    h.interactive.applyCardArrangement([], { view: 'Chat' });
    const ts = terminals(h);
    expect(ts).toHaveLength(1);
    expect(ts[0]!.role).toBe('primary');
    expect(payloadOf(h, ts[0]!.instanceId).filter).toEqual({ view: 'Chat' });
    expect(payloadOf(h, ts[0]!.instanceId).primary).toBe(true);
    // ⭐ The role rides the OPEN: the client learns it from nothing else
    // (`card-arranged` reports shape), and the stage looks for it.
    const opened = h.ofType('card-opened').find((e) => e.instanceId === ts[0]!.instanceId);
    expect((opened as { role?: string } | undefined)?.role).toBe('primary');
  });

  it('a bare re-arrange of cards touches no terminal (B15)', async () => {
    const h = await makeHarness();
    h.interactive.applyCardArrangement([{ cardId: 'who' }]);
    expect(terminals(h)).toHaveLength(0);
  });

  it('⛔ the primary cannot be closed or minimized, and a rearrange never closes it', async () => {
    const h = await makeHarness();
    h.interactive.applyCardArrangement([], {});
    const id = terminals(h)[0]!.instanceId;
    expect(h.interactive.arrangeCard(id, 'close').refused).toBe('primary-terminal');
    expect(h.interactive.arrangeCard(id, 'minimize').refused).toBe('primary-terminal');
    h.interactive.applyCardArrangement([{ cardId: 'news' }]);
    expect(terminals(h).map((t) => t.instanceId)).toEqual([id]);
  });
});

describe('cockpit terminal', () => {
  it('⭐ retargets the primary to a channel, keeping its bar', async () => {
    const h = await makeHarness();
    h.interactive.applyCardArrangement([], {});
    const id = terminals(h)[0]!.instanceId;
    const bar = payloadOf(h, id).barId;
    expect(run(h, { target: '#general' })).toEqual([]);
    expect(terminals(h)).toHaveLength(1);
    expect(payloadOf(h, id).filter).toEqual({ channel: 'general' });
    expect(payloadOf(h, id).barId).toBe(bar);
  });

  it('⭐ --beside opens a SECOND terminal with its own bar (AC 5)', async () => {
    const h = await makeHarness();
    h.interactive.applyCardArrangement([], {});
    run(h, { target: '#general', beside: true });
    const ts = terminals(h);
    expect(ts).toHaveLength(2);
    const bars = ts.map((t) => payloadOf(h, t.instanceId).barId);
    expect(new Set(bars).size).toBe(2);
    expect(ts.filter((t) => t.role === 'primary')).toHaveLength(1);
  });

  it('`primary <card>` moves the role; the old primary may then close', async () => {
    const h = await makeHarness();
    h.interactive.applyCardArrangement([], {});
    const first = terminals(h)[0]!.instanceId;
    run(h, { target: '#general', beside: true });
    const second = terminals(h).find((t) => t.instanceId !== first)!.instanceId;
    expect(run(h, { target: 'primary', cardId: second })).toEqual([]);
    expect(terminals(h).find((t) => t.instanceId === second)!.role).toBe('primary');
    expect(h.interactive.arrangeCard(first, 'close').refused).toBeNull();
  });

  it('refuses by name: an unknown view, a missing target, a non-terminal primary', async () => {
    const h = await makeHarness();
    h.interactive.applyCardArrangement([{ cardId: 'who' }], {});
    vi.spyOn(MixinApi, 'isClientState').mockReturnValue(false);
    expect(run(h, { target: 'Nonesuch' })[0]).toMatchObject({ reason: 'unknown-view' });
    expect(run(h, {})[0]).toMatchObject({ reason: 'missing-arg' });
    expect(run(h, { target: 'primary', cardId: 'who' })[0]).toMatchObject({
      reason: 'not-a-terminal',
    });
  });

  it('⭐ a terminal on a private subject’s chat is marked private (D8)', async () => {
    const h = await makeHarness();
    h.interactive.applyCardArrangement([], {});
    const id = terminals(h)[0]!.instanceId;
    run(h, { target: '#/home/p1/secret' });
    await vi.waitFor(() => {
      const touched = h.ofType('card-touched').filter((e) => e.instanceId === id);
      expect((touched[touched.length - 1] as { private?: boolean } | undefined)?.private).toBe(true);
    });
    run(h, { target: '#/platform/help' });
    await vi.waitFor(() => {
      const touched = h.ofType('card-touched').filter((e) => e.instanceId === id);
      expect((touched[touched.length - 1] as { private?: boolean } | undefined)?.private).toBe(false);
    });
  });

  it('`All` is always a view', async () => {
    const h = await makeHarness();
    h.interactive.applyCardArrangement([], { view: 'Chat' });
    run(h, { target: 'all' });
    expect(payloadOf(h, terminals(h)[0]!.instanceId).filter).toEqual({ view: 'All' });
  });
});
