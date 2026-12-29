/**
 * ⭐ A body's calendar (front-page D8) — `FloorLogic.calendarOf`, white-box
 * over the raw logic (`ProxyApi.RAW_TARGET`, the sanctioned seam):
 *
 * - derived from its elections on the read: a held seat is no row, a vacant
 *   seat with nominations open (an election filed or none yet) an undated
 *   row, a vote open a dated one — when it opened, when it closes, in ms;
 * - named by the body's calendar name (`the Compact`, G3), else *the <name>*;
 * - ⭐ answered for any reader — it never asks `mayRead` (B6: names and
 *   instants only);
 * - a path that keeps no body answers the floor's own refusal.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { FloorLogic } from '../FloorLogic';
import { StuffApi } from '../../../../api/stuff';
import { ProxyApi } from '../../../../api/proxy';
import { ElectionLedger } from '../../../../lib/governance/ElectionLedger';
import { Body } from '../../../../lib/governance/Body';
import { Refusal } from '../../../../lib/errors';

const house = (key: string, short: string) => ({
  key,
  name: `${short} House`,
  short,
  roll: { kind: 'stock' as const, stock: key as 'capital' | 'labor' | 'consumer' },
  counts: 'votes-act/4.4',
  seat: { title: 'Speaker', name: null, office: `speaker-${key}-house` },
});
const shape = {
  houses: [house('capital', 'Capital'), house('labor', 'Labor'), house('consumer', 'Consumer')],
  passes: 2,
  rule: {},
  executive: { office: 'prime-minister', veto: true },
  attests: { office: 'clerk-of-the-courts' },
  laws: '/compact/law',
  crawl: true,
  resultsFeed: null,
};
const COMPACT = new Body('/compact/legislature', { name: 'legislature', calendarName: 'the Compact', ...shape });

function rig(opts: { body?: Body | Refusal; held?: string[]; filed?: string[] } = {}) {
  const proto = FloorLogic.prototype as unknown as Record<string, unknown>;
  const asked: string[] = [];
  vi.spyOn(proto as never, 'body' as never).mockImplementation((async (path: string) => {
    asked.push(path);
    const b = opts.body ?? COMPACT;
    if (b instanceof Refusal) throw b;
    return b;
  }) as never);
  const reconcile = vi.spyOn(proto as never, 'reconcile' as never).mockImplementation((async () => {}) as never);
  const readRefusal = vi.spyOn(proto as never, 'readRefusal' as never);
  vi.spyOn(proto as never, 'windows' as never).mockImplementation((() => ({ certifyWindowS: 3600 })) as never);
  vi.spyOn(proto as never, 'seatHeld' as never).mockImplementation((async (_b: Body, h: { key: string }) =>
    (opts.held ?? ['consumer']).includes(h.key)) as never);
  vi.spyOn(proto as never, 'seatNameOf' as never).mockImplementation((async (h: { name: string }) => `Speaker of the ${h.name}`) as never);
  vi.spyOn(proto as never, 'openElection' as never).mockImplementation((async (_b: Body, h: { key: string }) =>
    (opts.filed ?? ['capital', 'labor']).includes(h.key) ? { house: h.key, n: 1, events: [] } : null) as never);
  // Capital's vote is open; Labor's nominations.
  vi.spyOn(ElectionLedger.prototype, 'phase').mockImplementation(function (this: ElectionLedger) {
    const key = (this as unknown as { record: { house: string } }).record.house;
    return (key === 'capital'
      ? { kind: 'voting', vote: '/v/1', runoff: false, closedAtS: 1_000, closesAtS: 605_800, candidates: [] }
      : { kind: 'nominations', candidates: [], closing: null, reopened: null }) as never;
  });
  const proxy = StuffApi.createSync(() => new FloorLogic());
  const raw = (proxy as never as Record<symbol, FloorLogic>)[ProxyApi.RAW_TARGET]!;
  return { raw, asked, reconcile, readRefusal };
}

afterEach(() => vi.restoreAllMocks());

describe("FloorLogic.calendarOf — a body's calendar (front-page D8)", () => {
  it('⭐ a dated row while a vote is open, an undated one while nominations are, none for a held seat', async () => {
    const { raw, reconcile, readRefusal } = rig();
    expect(await raw.calendarOf('/compact/legislature')).toEqual({
      path: '/compact/legislature',
      name: 'the Compact',
      rows: [
        {
          house: 'capital',
          label: 'Speaker of the Capital House',
          phase: 'vote',
          openedAtMs: 1_000_000,
          closesAtMs: 605_800_000,
          entry: 'Speaker of the Capital House — the vote closes',
        },
        { house: 'labor', label: 'Speaker of the Labor House', phase: 'nominations' },
      ],
      undated: 'Election for the Speaker of the Labor House.',
    });
    expect(reconcile).toHaveBeenCalled();
    // Public: anyone may follow any body's calendar.
    expect(readRefusal).not.toHaveBeenCalled();
  });

  it('a vacant seat with no election filed yet is open for nominations', async () => {
    const { raw } = rig({ held: [], filed: [] });
    const cal = await raw.calendarOf('/compact/legislature');
    expect(cal instanceof Refusal ? [] : cal.rows.map((r) => [r.house, r.phase])).toEqual([
      ['capital', 'nominations'],
      ['labor', 'nominations'],
      ['consumer', 'nominations'],
    ]);
    expect(cal instanceof Refusal ? null : cal.undated).toBe(
      'Elections for the Speakers of all three houses. Every seat is vacant.',
    );
  });

  it("⭐ the undated row's words (G5): the houses still undated by name; none → no row", async () => {
    // Capital's vote is open, Labor's and Consumer's nominations: the other two houses.
    const two = await rig({ held: [], filed: ['capital'] }).raw.calendarOf('/compact/legislature');
    expect(two instanceof Refusal ? null : two.undated).toBe('Elections for the Speakers of the Labor and Consumer Houses.');
    vi.restoreAllMocks();
    // Only the vote is open; every other seat held: no undated row at all.
    const none = await rig({ held: ['labor', 'consumer'], filed: ['capital'] }).raw.calendarOf('/compact/legislature');
    expect(none instanceof Refusal ? 'refused' : none.undated).toBeUndefined();
  });

  it('no path reads the default body; a body with no calendar name is called the <name>', async () => {
    const guild = new Body('/guild/moderators', { name: "Moderators' Guild", calendarName: null, ...shape });
    const { raw, asked } = rig({ body: guild, held: ['capital', 'labor', 'consumer'] });
    expect(await raw.calendarOf()).toEqual({ path: '/guild/moderators', name: "the Moderators' Guild", rows: [] });
    expect(asked).toEqual(['/compact/legislature']);
  });

  it("a path that keeps no body answers the floor's refusal; a bare word is no body's", async () => {
    const { raw } = rig({ body: new Refusal('floor-no-such-body', { word: '/test/no-calendar' }) });
    const lounge = await raw.calendarOf('/test/no-calendar');
    expect(lounge instanceof Refusal && lounge.reason).toBe('floor-no-such-body');
    const word = await raw.calendarOf('legislature');
    expect(word instanceof Refusal && word.reason).toBe('floor-no-such-body');
  });
});
