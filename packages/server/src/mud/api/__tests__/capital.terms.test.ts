/**
 * The beta capital terms (capital-faucet D8, D17): posting is the switch —
 * a `post` line freezing the draft as an edition — and only the
 * Receiver-General's seat posts or withdraws. The crawl carries the terms
 * line only while posted, and only for a host on a receiving channel.
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StandingApi, type TermsPage } from '../standing';
import { CompactApi } from '../compact';
import { DocumentApi } from '../document';
import { PersistApi } from '../persist';
import { StuffApi } from '../stuff';
import { ExecutionContextApi } from '../execution-context';
import LedgerStandings from '../../platform/idea/standings/LedgerStandings';
import StandingLine from '../../lib/standing/StandingLine';
import Avatar from '../../platform/agent/PrimaryAvatar';
import { Stuff } from '../../lib/stuff/Stuff';
import { makeStuffAtPath } from '../../lib/security/__tests__/test-setup';

let saved: StandingLine[];
let draft: Record<string, unknown>;
let split: Record<string, unknown> | null;
let seated: Stuff | null;
let standings: LedgerStandings;
let receiver: Avatar;
let stranger: Avatar;

function asSystem<T>(fn: () => Promise<T> | T): Promise<T> {
  return ExecutionContextApi.runRoot(Stuff, 'test', async () => fn(), { acting: { system: 'test' } }) as Promise<T>;
}
function as<T>(who: Stuff, fn: () => Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(Stuff, 'test', fn, { acting: { actor: who } }) as Promise<T>;
}
function makeAvatar(id: string): Avatar {
  const av = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${id}`);
  av.setPlayerId(id);
  return av;
}

beforeEach(async () => {
  StuffApi.clearAll();
  saved = [];
  draft = { title: 'Beta capital terms', short: 'Short.', tickerLine: 'Support while we are live…', rate: 1, era: 'beta', sections: [] };
  split = null;
  vi.spyOn(PersistApi, 'isConnected').mockReturnValue(true);
  vi.spyOn(StandingLine, 'all').mockImplementation(async () => [...saved]);
  vi.spyOn(StandingLine, 'lastNumber').mockImplementation(async () => saved.reduce((m, l) => Math.max(m, l.n), 0));
  vi.spyOn(StandingLine.prototype, 'save').mockImplementation(async function (this: StandingLine) {
    saved.push(this);
  });
  vi.spyOn(DocumentApi, 'read').mockImplementation((async (path: string) => {
    if (path === '/compact/capital/terms/beta') return { getData: () => draft } as never;
    if (path === '/compact/capital/splits/twitch') return split ? ({ getData: () => split } as never) : null;
    if (path.includes('/editions/')) return { getData: () => ({ pages: [`frozen ${path}`] }) } as never;
    return null;
  }) as never);
  vi.spyOn(DocumentApi, 'pagesOf').mockImplementation((async () => ({ title: 'Beta capital terms', pages: [`rate ${draft['rate']}`] })) as never);
  vi.spyOn(DocumentApi, 'freezeEdition').mockImplementation(async (req) => `${req.source}/editions/${req.pages.join('|')}`);
  receiver = makeAvatar('wren');
  stranger = makeAvatar('ash');
  seated = receiver;
  vi.spyOn(CompactApi, 'holdsOffice').mockImplementation(async (who, office) => office === 'receiver-general' && who === seated);
  vi.spyOn(CompactApi, 'offices').mockResolvedValue([
    { getKey: () => 'receiver-general', getKeeps: () => ['fund'] },
    { getKey: () => 'prime-minister', getKeeps: () => ['make'] },
  ] as never);
  standings = makeStuffAtPath(() => new LedgerStandings(), '/platform/idea/standings/LedgerStandings');
  await asSystem(() => standings.warm());
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('posting is the switch', () => {
  it('at install the terms are the draft, not in effect', async () => {
    const page = (await StandingApi.terms('fund')) as TermsPage;
    expect(page.state).toBe('draft');
    expect(page.heading).toMatch(/not in effect/);
    expect(page.pages).toEqual(['rate 1']);
  });

  it('anyone but the Receiver-General is refused', async () => {
    expect(await as(stranger, () => StandingApi.post('fund'))).toEqual({ ok: false, reason: 'standing-post-not-seat', facts: {} });
    expect(await as(stranger, () => StandingApi.withdraw('fund'))).toMatchObject({ reason: 'standing-withdraw-not-seat' });
    expect(saved).toHaveLength(0);
  });

  it('the Receiver-General posts: a post line, version 1, the rate named', async () => {
    const answer = await as(receiver, () => StandingApi.post('fund'));
    expect(answer.ok).toBe(true);
    if (!answer.ok) return;
    expect(answer.lines[0]).toMatch(/^Posted: the beta capital terms, version 1, in effect from \d\d:\d\d — 1 unit per net US dollar\.$/);
    expect(answer.lines[1]).toBe('Support given while the stream is live now earns capital standing.');
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ n: 1, kind: 'post', version: 1, rate: 1, era: 'beta', by: { seat: 'receiver-general', playerId: 'wren' } });
    const page = (await StandingApi.terms('fund')) as TermsPage;
    expect(page).toMatchObject({ state: 'posted', version: 1, rate: 1 });
    expect(page.heading).toMatch(/^Beta capital terms — version 1, in effect since \d{4}-\d\d-\d\d \d\d:\d\d\.$/);
    expect(page.pages[0]).toMatch(/^frozen /);
  });

  it('an unchanged draft is not posted twice; a changed one is version 2', async () => {
    await as(receiver, () => StandingApi.post('fund'));
    expect(await as(receiver, () => StandingApi.post('fund'))).toEqual({ ok: false, reason: 'standing-draft-unchanged', facts: { version: 1 } });
    draft['rate'] = 2;
    const answer = await as(receiver, () => StandingApi.post('fund'));
    expect(answer.ok && answer.lines[0]).toMatch(/version 2, .* 2 units per net US dollar/);
  });

  it('withdraw stops it; withdrawing twice is refused; a restart reads the state back', async () => {
    await as(receiver, () => StandingApi.post('fund'));
    const answer = await as(receiver, () => StandingApi.withdraw('fund'));
    expect(answer.ok && answer.lines).toEqual([
      expect.stringMatching(/^Withdrawn: the beta capital terms, from \d\d:\d\d\. Nothing mints until terms are posted again\.$/),
      'Standing already earned is unchanged.',
    ]);
    expect(await as(receiver, () => StandingApi.withdraw('fund'))).toMatchObject({ reason: 'standing-nothing-to-withdraw' });
    // the fold is rebuilt from the ledger alone:
    await asSystem(() => standings.warm());
    const page = (await StandingApi.terms('fund')) as TermsPage;
    expect(page.state).toBe('withdrawn');
    expect(page.heading).toMatch(/withdrawn/);
  });

  it('vacant, the seat is the Prime Minister’s to exercise (holdsOffice walks it)', async () => {
    seated = stranger;
    expect((await as(stranger, () => StandingApi.post('fund'))).ok).toBe(true);
  });
});

describe('the crawl line (D17)', () => {
  const crawl = (channels: Record<string, string>) => StandingApi.crawlLineFor(channels);

  it('is gated to the stream logic', async () => {
    expect(() => crawl({ twitch: 'bobalu' })).toThrow(/denied/);
  });
});
