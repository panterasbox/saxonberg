/**
 * ⭐ The viewer's own part of the floor (W8b, owner 2026-12-11) —
 * `FloorLogic.mine`, white-box over the raw logic (`ProxyApi.RAW_TARGET`,
 * the sanctioned seam; its gate is the facade's, tested in FloorSource):
 *
 * - the position the actor's own identity path holds on each bill on the
 *   floor — not anybody else's, and nothing on a bill off the floor;
 * - the ranking they cast in each open Speaker vote, by name, read through
 *   `VoteApi.ownRanking` (their own slip) — only for a vote in its voting
 *   phase, and only on a vacant seat;
 * - the seats, asked as the law asks them (the executive's office by `CompactApi.holdsOffice`, a house's seat by its own record — paths D9);
 * - a character that is not its account's Compact character holds no
 *   position and no ballot, and is never asked for one;
 * - ⭐ `myBodies` (bodies D157): the default body first, for everyone, then
 *   each other body whose roll admits the actor, by name.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { FloorLogic } from '../FloorLogic';
import { StuffApi } from '../../../../api/stuff';
import { ProxyApi } from '../../../../api/proxy';
import { CompactApi } from '../../../../api/compact';
import { VoteApi } from '../../../../api/vote';
import { DocumentApi } from '../../../../api/document';
import { DiagnosticApi } from '../../../../api/diagnostics';
import { BillLedger } from '../../../../lib/governance/BillLedger';
import { ElectionLedger } from '../../../../lib/governance/ElectionLedger';
import { Body } from '../../../../lib/governance/Body';
import type { FloorMine } from '@saxonberg/types';

const ASH = '/platform/agent/Avatar/ash-1';
const WREN = '/platform/agent/Avatar/wren-1';

/** The Compact's body, as its document declares it (bodies W9). */
const house = (key: string, short: string) => ({
  key,
  name: `${short} House`,
  short,
  roll: { kind: 'stock' as const, stock: key as 'capital' | 'labor' | 'consumer' },
  counts: 'votes-act/4.4',
  seat: { title: 'Speaker', name: null, office: `speaker-${key}-house` },
});
const COMPACT = new Body('/compact/legislature', {
  name: 'legislature',
  calendarName: 'the Compact',
  houses: [house('capital', 'Capital'), house('labor', 'Labor'), house('consumer', 'Consumer')],
  passes: 2,
  rule: {},
  executive: { office: 'prime-minister', veto: true },
  attests: { office: 'clerk-of-the-courts' },
  laws: '/compact/law',
  crawl: true,
  resultsFeed: null,
});

function rig(opts: { compact?: boolean; seats?: string[] } = {}) {
  const proto = FloorLogic.prototype as unknown as Record<string, unknown>;
  const body = { getIdentityPath: () => ASH };
  vi.spyOn(proto as never, 'member' as never).mockImplementation((() => ({
    body,
    subject: ASH,
    homeKey: 'ash-1',
    compact: opts.compact ?? true,
    playerIds: ['ash-1'],
    accountKey: 'account:ash',
  })) as never);
  vi.spyOn(proto as never, 'reconcile' as never).mockImplementation((async () => {}) as never);
  vi.spyOn(proto as never, 'body' as never).mockImplementation((async () => COMPACT) as never);
  vi.spyOn(proto as never, 'windows' as never).mockImplementation((() => ({ certifyWindowS: 3600 })) as never);
  vi.spyOn(proto as never, 'nowS' as never).mockImplementation((() => 1000) as never);
  // Bills 12 and 13 on the floor (votes 112, 113), 14 seeking a second.
  vi.spyOn(proto as never, 'openBills' as never).mockImplementation((async () => [12, 13, 14].map((n) => ({ n, events: [] }))) as never);
  vi.spyOn(BillLedger.prototype, 'stateAt').mockImplementation(function (this: BillLedger) {
    const n = (this as unknown as { record: { n: number } }).record.n;
    return { onFloor: n === 14 ? null : { second: { vote: 100 + n } } } as never;
  });
  vi.spyOn(proto as never, 'positionsFor' as never).mockImplementation((async (_body: Body, vote: number) =>
    vote === 112
      ? [
          { subject: WREN, answer: 1, sinceS: 0 },
          { subject: ASH, answer: 2, sinceS: 0 },
        ]
      : [{ subject: WREN, answer: 2, sinceS: 0 }]) as never);
  // Capital: seat held. Labor: voting (vote 7, Wren and Ash standing). Consumer: nominations.
  vi.spyOn(proto as never, 'seatHeld' as never).mockImplementation((async (_body: Body, h: { key: string }) => h.key === 'capital') as never);
  vi.spyOn(proto as never, 'openElection' as never).mockImplementation((async (_body: Body, h: { key: string }) => ({
    house: h.key,
    n: 1,
    events: [],
  })) as never);
  vi.spyOn(ElectionLedger.prototype, 'phase').mockImplementation(function (this: ElectionLedger) {
    const house = (this as unknown as { record: { house: string } }).record.house;
    return (house === 'labor' ? { kind: 'voting', vote: '/v/7' } : { kind: 'nominations' }) as never;
  });
  vi.spyOn(ElectionLedger.prototype, 'opening').mockImplementation((() => ({ candidates: [WREN, ASH] })) as never);
  vi.spyOn(proto as never, 'nameOf' as never).mockImplementation((async (s: string) => (s === WREN ? 'Wren' : 'Ash')) as never);
  const own = vi.spyOn(VoteApi, 'ownRanking').mockImplementation(async (n) => (n === '/v/7' ? [2, 1] : null));
  const seats = opts.seats ?? [];
  const holds = vi.spyOn(CompactApi, 'holdsOffice').mockImplementation(async (who, key) => who === (body as never) && seats.includes(key));
  // ⭐ A Speaker's seat is the body's own (paths D9): held by its election's record, read by identity.
  vi.spyOn(proto as never, 'holdsSeatOf' as never).mockImplementation((async (_b: Body, h: { key: string }, who: unknown) =>
    who === (body as never) && seats.includes(`speaker-${h.key}-house`)) as never);
  const proxy = StuffApi.createSync(() => new FloorLogic());
  const raw = (proxy as never as Record<symbol, FloorLogic>)[ProxyApi.RAW_TARGET]!;
  return { raw, own, holds };
}

afterEach(() => vi.restoreAllMocks());

describe("FloorLogic.mine — the viewer's own part (W8b)", () => {
  it("⭐ their own position on each bill on the floor, their own ballot by name, no seat", async () => {
    const { raw, own } = rig();
    expect(await raw.mine()).toEqual({
      positions: [{ n: 12, side: 'oppose' }],
      ballots: [{ key: 'labor', names: ['Ash', 'Wren'] }],
      seats: [],
      executive: false,
    });
    // Asked only of the vote in its voting phase, on a vacant seat.
    expect(own.mock.calls).toEqual([['/v/7']]);
  });

  it('the seats, as the law asks them', async () => {
    const { raw, holds } = rig({ seats: ['speaker-labor-house', 'prime-minister'] });
    const m = (await raw.mine()) as FloorMine;
    expect(m.seats).toEqual(['labor']);
    expect(m.executive).toBe(true);
    // The executive by its office; the Speakers by the body's own seats (paths D9).
    expect(holds.mock.calls.map((c) => c[1])).toEqual(['prime-minister']);
  });

  it('not the Compact character: no position, no ballot asked for, the seats as they are', async () => {
    const { raw, own } = rig({ compact: false, seats: ['prime-minister'] });
    expect(await raw.mine()).toEqual({ positions: [], ballots: [], seats: [], executive: true });
    expect(own).not.toHaveBeenCalled();
  });
});

describe('FloorLogic.myBodies — the rail lists your bodies (bodies D157)', () => {
  const guildHouse = {
    key: 'members',
    name: "Moderators' Guild",
    short: "Moderators' Guild",
    roll: { kind: 'position' as const, position: 'member' },
    counts: 'votes-act/4.5',
    seat: { title: 'Guild Master', name: "Guild Master of the Moderators' Guild", office: null },
  };
  const guild = (path: string, name: string) =>
    new Body(path, { name, calendarName: null, houses: [{ ...guildHouse, name, short: name }], passes: 1, rule: {}, executive: null, attests: null, laws: `${path}/rules`, crawl: false, resultsFeed: null });
  const BODIES = new Map<string, Body>([
    ['/guild/moderators', guild('/guild/moderators', "Moderators' Guild")],
    ['/compact/legislature', COMPACT],
    ['/guild/archivists', guild('/guild/archivists', "Archivists' Guild")],
    ['/guild/bakers', guild('/guild/bakers', "Bakers' Guild")],
  ]);

  function rigBodies(onRollOf: string[]) {
    const { raw } = rig({ compact: false });
    vi.spyOn(proto() as never, 'body' as never).mockImplementation((async (path: string) => BODIES.get(path)!) as never);
    vi.spyOn(DocumentApi, 'listOfKind').mockImplementation((async () =>
      [...BODIES.keys()].map((path) => ({ getPath: () => path }))) as never);
    // ⭐ A roll read fresh, never this walk's kept one: no walk runs for the rail.
    vi.spyOn(proto() as never, 'rollFor' as never).mockImplementation((() => {
      throw new Error('myBodies read a walk-kept roll');
    }) as never);
    vi.spyOn(proto() as never, 'rollRef' as never).mockImplementation(((body: Body) => ({ body: body.getPath() })) as never);
    vi.spyOn(VoteApi, 'rollOf').mockImplementation((async (ref: { body: string }) =>
      onRollOf.includes(ref.body) ? [{ accountKey: 'account:ash', subject: ASH, scalar: 1 }] : []) as never);
    return raw;
  }
  const proto = () => FloorLogic.prototype as unknown as Record<string, unknown>;

  it('⭐ a member: the Compact first, then each body whose roll admits them, by name', async () => {
    const raw = rigBodies(['/guild/moderators', '/guild/archivists']);
    expect(await raw.myBodies()).toEqual([
      { path: '/compact/legislature', name: 'legislature', isDefault: true },
      { path: '/guild/archivists', name: "Archivists' Guild", isDefault: false },
      { path: '/guild/moderators', name: "Moderators' Guild", isDefault: false },
    ]);
  });

  it('⭐ D216 (audit #4): a body that will not bind is skipped with a diagnostic — the list still answers', async () => {
    const raw = rigBodies(['/guild/moderators', '/guild/archivists']);
    vi.spyOn(proto() as never, 'body' as never).mockImplementation((async (path: string) => {
      if (path === '/guild/archivists') throw new Error('body /guild/archivists: houses must list at least one house');
      return BODIES.get(path)!;
    }) as never);
    const record = vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined as never);
    expect(await raw.myBodies()).toEqual([
      { path: '/compact/legislature', name: 'legislature', isDefault: true },
      { path: '/guild/moderators', name: "Moderators' Guild", isDefault: false },
    ]);
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ path: '/guild/archivists', channel: 'content-error', severity: 'error' }),
    );
  });

  it('somebody on no other roll: the Compact alone — even not its Compact character', async () => {
    const raw = rigBodies([]);
    expect(await raw.myBodies()).toEqual([{ path: '/compact/legislature', name: 'legislature', isDefault: true }]);
  });
});
