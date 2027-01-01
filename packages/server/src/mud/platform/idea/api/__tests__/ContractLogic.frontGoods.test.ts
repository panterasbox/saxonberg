/**
 * ⭐ Play's goods (front-page D81 — *goods and gigs, any house*) —
 * `ContractApi.frontGoods`: the open supply orders every house posted, on
 * any board, highest pay first, in the page's words (*Ale, a keg*), each
 * with its buyer's public name and its pay, the top `limit` with how many
 * there are.
 *
 * B6: an order on a board kept for a group is left off; nothing in the
 * answer names a claimant, a path or an id; an order this cannot word is
 * left off (logged), never guessed.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ContractApi } from '../../../../api/contract';
import { StuffApi } from '../../../../api/stuff';
import { PersistApi } from '../../../../api/persist';
import { TemplateApi } from '../../../../api/template';
import { GrammarApi } from '../../../../api/grammar';
import { ContractRecord } from '../../../../lib/employment/ContractRecord';
import { Template } from '../../../../lib/stuff/Template';
import { makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import BusinessEntity from '../../Business';

const BOARD = '/test/thing/works-board';
const BENCH = '/test/thing/receiving-bench';
const HOUSE = '/stuff/idea/Business/test-bar';
const KEG = '/test/thing/ale-keg';
const BOTTLE = '/test/thing/gin-bottle';
const BAG = '/test/thing/limes';
const ICE = '/test/thing/ice';
const ICE_MATERIAL = '/test/idea/material/ice';
const PAPER = '/test/thing/toilet-paper';

/** The rows the read follows: the board, the exemplars, a material. */
const ROWS: Record<string, Record<string, unknown>> = {
  [BOARD]: {},
  [KEG]: { shortDescription: 'keg of ale', interiorAmount: 20 },
  [BOTTLE]: { shortDescription: 'bottle of gin', interiorAmount: 0.75 },
  [BAG]: { shortDescription: 'bag of limes', props: [{ template: '/test/thing/lime', count: 10 }] },
  [ICE]: { shortDescription: 'bag of ice', interiorAmount: 5.45, interiorMaterial: ICE_MATERIAL },
  [ICE_MATERIAL]: { density: 917 },
  // A roll: the sheet row as a 200-sheet stack (the commons toilet paper).
  [PAPER]: { shortDescription: 'sheet of toilet paper', quantity: 200 },
};

let rows: Record<string, Record<string, unknown>>;
let live: ContractRecord[];

function gig(id: string, category: string, unit: string, count: number, reward: number, issuer = HOUSE): ContractRecord {
  const r = new ContractRecord();
  r.contractId = id;
  r.state = 'open';
  r.boardPath = BOARD;
  r.issuer = { kind: 'business', templatePath: issuer };
  r.claimant = '';
  r.rewardMinor = reward * 100;
  r.postedAt = Number(id.replace(/\D/g, '')) || 0;
  r.clause = { condition: { template: 'supply', item: { kind: 'category', category, unit }, destinationPath: BENCH, count } } as never;
  return r;
}

function house(): BusinessEntity {
  const bar = makeStuffAtPath(() => new BusinessEntity(), HOUSE);
  bar.setName("Dave's Bar");
  bar.parLines = [
    { category: 'ale', unit: 'L', level: 60, exemplar: KEG },
    { category: 'gin', unit: 'L', level: 6, exemplar: BOTTLE },
    { category: 'lime', unit: 'count', level: 48, exemplar: BAG },
    { category: 'ice', unit: 'kg', level: 10, exemplar: ICE },
    { category: 'soda-water', unit: 'L', level: 6 },
    { category: 'toilet-paper', unit: 'count', level: 600, exemplar: PAPER },
  ] as never;
  bar.positions = [
    { key: 'bartender', label: '', wageRate: 0 },
    {
      key: 'head-bartender',
      label: '',
      wageRate: 0,
      purchases: true,
      duties: [{ brain: '/lib/behavior/restocks', trigger: 'candidate', config: { board: BOARD, bench: BENCH, reward: 3 } }],
    },
  ] as never;
  return bar;
}

/** What the contracts table answers a query with. */
function kept(answer: (query: Record<string, unknown>) => ContractRecord[]): void {
  vi.spyOn(ContractRecord, 'find').mockImplementation((async (query: Record<string, unknown>) => answer(query)) as never);
}

beforeEach(() => {
  StuffApi.clearAll();
  rows = { ...ROWS };
  live = [];
  vi.spyOn(PersistApi, 'isConnected').mockReturnValue(true);
  kept((query) => (query['clause.condition.template'] === 'supply' ? live : []));
  vi.spyOn(Template, 'findByPath').mockImplementation(async (path: string) =>
    rows[path] ? ({ path, data: rows[path] } as never) : null,
  );
  vi.spyOn(TemplateApi, 'presentationOf').mockImplementation(async (path: string) => {
    const stem = rows[path]?.shortDescription;
    return typeof stem === 'string' ? GrammarApi.phrase(stem) : null;
  });
  house();
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

/** The rows' words alone. */
function words(answer: { rows: { words: string }[] }): string[] {
  return answer.rows.map((r) => r.words);
}

describe('ContractApi.frontGoods — Play\'s goods (front-page D81)', () => {
  it('⭐ highest pay first, the top `limit`, in the words of the house\'s par line\'s exemplar, each naming its buyer', async () => {
    live = [
      gig('g1', 'gin', 'L', 6, 23),
      gig('g2', 'ale', 'L', 18, 33),
      gig('g3', 'lime', 'count', 48, 9),
      gig('g4', 'ice', 'kg', 9, 7),
    ];
    expect(await ContractApi.frontGoods(3)).toEqual({
      rows: [
        { words: 'Ale, a keg', buyer: "Dave's Bar", pay: 33 },
        { words: 'Gin, eight bottles', buyer: "Dave's Bar", pay: 23 },
        { words: 'Limes, five bags', buyer: "Dave's Bar", pay: 9 },
      ],
      total: 4,
    });
  });

  it("⭐ a countable good is said in the plural, a mass good keeps its form (owner, W5b)", async () => {
    // A coupe is one itself; a bar of soap is a measure of a mass good.
    rows['/test/thing/coupe'] = { shortDescription: 'coupe' };
    rows['/test/thing/soap'] = { shortDescription: 'bar of soap' };
    const bar = StuffApi.findByTemplatePath(HOUSE) as unknown as BusinessEntity;
    bar.parLines = [
      ...(bar.parLines as never[]),
      { category: 'copper-mug', unit: 'count', level: 4, exemplar: '/test/thing/coupe' },
      { category: 'soap', unit: 'count', level: 4, exemplar: '/test/thing/soap' },
    ] as never;
    live = [
      gig('g1', 'lime', 'count', 10, 9),
      gig('g2', 'copper-mug', 'count', 2, 8),
      gig('g3', 'soap', 'count', 2, 7),
      gig('g4', 'gin', 'L', 1.5, 6),
    ];
    expect(words(await ContractApi.frontGoods(5))).toEqual([
      'Limes, a bag',
      'Copper mugs, two coupes',
      'Soap, two bars',
      'Gin, two bottles',
    ]);
  });

  it('⭐ a stack row that names itself is ordered in those: *Toilet paper, three rolls* (the owner, 2026-12-24)', async () => {
    rows[PAPER] = { ...rows[PAPER], stackNoun: 'roll' };
    live = [gig('g1', 'toilet-paper', 'count', 450, 2)];
    expect(words(await ContractApi.frontGoods(3))).toEqual(['Toilet paper, three rolls']);
    live = [gig('g1', 'toilet-paper', 'count', 200, 2)];
    expect(words(await ContractApi.frontGoods(3))).toEqual(['Toilet paper, a roll']);
  });

  it('a stack row that names nothing is one piece of its quantity: whole stacks, said in its units (W6b)', async () => {
    // 450 sheets short is three 200-sheet rolls, as the keeper's counter
    // counts a stack — never "four hundred fifty sheets", never "a sheet".
    live = [gig('g1', 'toilet-paper', 'count', 450, 2)];
    expect(words(await ContractApi.frontGoods(3))).toEqual(['Toilet paper, six hundred sheets']);
    live = [gig('g1', 'toilet-paper', 'count', 200, 2)];
    expect(words(await ContractApi.frontGoods(3))).toEqual(['Toilet paper, two hundred sheets']);
  });

  it('kilos are the exemplar\'s interior at its material\'s density (a five-kilo bag of ice)', async () => {
    live = [gig('g1', 'ice', 'kg', 9, 7)];
    expect(words(await ContractApi.frontGoods(3))).toEqual(['Ice, two bags']);
  });

  it('B6: an order on a board kept for a group is left off — members-only gigs never leave', async () => {
    rows['/test/thing/guild-board'] = { audience: '/guild/test' };
    const kept = gig('g1', 'ale', 'L', 18, 40);
    kept.boardPath = '/test/thing/guild-board';
    live = [kept, gig('g2', 'gin', 'L', 6, 23)];
    expect(await ContractApi.frontGoods(3)).toEqual({ rows: [{ words: 'Gin, eight bottles', buyer: "Dave's Bar", pay: 23 }], total: 1 });
  });

  it('nothing open → no rows; a claimed one, a player\'s and a delivery are not Play\'s', async () => {
    expect(await ContractApi.frontGoods(3)).toEqual({ rows: [], total: 0 });
    const claimed = gig('g1', 'ale', 'L', 18, 33);
    claimed.state = 'claimed';
    const players = gig('g2', 'ale', 'L', 18, 40);
    players.issuer = { kind: 'player', templatePath: '/platform/agent/Avatar/p1' };
    const delivery = gig('g3', 'ale', 'L', 18, 50);
    delivery.clause = { condition: { template: 'delivery', item: { kind: 'template', path: KEG }, destinationPath: BENCH } } as never;
    live = [claimed, players, delivery];
    expect(await ContractApi.frontGoods(3)).toEqual({ rows: [], total: 0 });
  });

  it('P3: an order it cannot word (no par line, no exemplar) is left off and logged, never guessed', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    live = [gig('g1', 'soda-water', 'L', 2, 7), gig('g2', 'tonic', 'L', 2, 6), gig('g3', 'ale', 'L', 18, 33)];
    expect(await ContractApi.frontGoods(3)).toEqual({ rows: [{ words: 'Ale, a keg', buyer: "Dave's Bar", pay: 33 }], total: 1 });
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('⭐ any house: each order names its own buyer, on whatever board it hangs', async () => {
    const other = makeStuffAtPath(() => new BusinessEntity(), '/stuff/idea/Business/test-cafe');
    other.setName('the Cafe');
    other.parLines = [{ category: 'ale', unit: 'L', level: 20, exemplar: KEG }] as never;
    rows['/test/thing/cafe-board'] = {};
    const cafes = gig('g2', 'ale', 'L', 18, 30, '/stuff/idea/Business/test-cafe');
    cafes.boardPath = '/test/thing/cafe-board';
    live = [gig('g1', 'ale', 'L', 18, 33), cafes];
    expect(await ContractApi.frontGoods(3)).toEqual({
      rows: [
        { words: 'Ale, a keg', buyer: "Dave's Bar", pay: 33 },
        { words: 'Ale, a keg', buyer: 'the Cafe', pay: 30 },
      ],
      total: 2,
    });
  });

  it('B6: the answer carries words, a house\'s name and numbers only — no id, claimant, path or person', async () => {
    live = [gig('g1', 'ale', 'L', 18, 33)];
    const text = JSON.stringify(await ContractApi.frontGoods(3));
    expect(text).not.toMatch(/g1|Avatar|\/test\/|\/(?:stuff|goods|nature|platform)\//);
  });
});

describe("ContractApi.frontCouriers — Play's courier runs, as posted (front-page D83)", () => {
  const TITLE = "Courier: whatever needs stocking, from Market Street";
  let runs: ContractRecord[];

  function run(id: string, reward: number, title = TITLE): ContractRecord {
    const r = gig(id, 'ale', 'L', 1, reward);
    r.title = title;
    r.clause = { condition: { template: 'courier', item: { kind: 'identity', identityPath: HOUSE }, destinationPath: BENCH } } as never;
    return r;
  }

  beforeEach(() => {
    runs = [];
    // The house still needs something it buys from a supplier, so each run
    // stays open at the read.
    const bar = StuffApi.findByTemplatePath(HOUSE) as unknown as BusinessEntity;
    bar.parLines = bar.parLines.map((l) => ({ ...l, supplier: '/test/idea/supplier' })) as never;
    live = [gig('g0', 'ale', 'L', 18, 30)];
    kept((query) => {
      if (query.contractId !== undefined) return runs.filter((r) => r.contractId === query.contractId);
      if (query['clause.condition.template'] === 'supply') return live;
      return query.state === 'open' ? runs : [];
    });
  });

  it("⭐ each open run as posted — its title, the house's public name, its reward as a fixed sum — highest first", async () => {
    runs = [run('r1', 3), run('r2', 5, "Courier: whatever needs stocking, from Rejection")];
    expect(await ContractApi.frontCouriers(3)).toEqual({
      rows: [
        { words: "Courier: whatever needs stocking, from Rejection", house: "Dave's Bar", pay: '5z' },
        { words: TITLE, house: "Dave's Bar", pay: '3z' },
      ],
      total: 2,
    });
    expect((await ContractApi.frontCouriers(1)).rows).toHaveLength(1);
  });

  it('B6: a run on a board kept for a group is left off; one with no title is left off and said', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    rows['/test/thing/guild-board'] = { audience: '/guild/test' };
    const kept = run('r1', 9);
    kept.boardPath = '/test/thing/guild-board';
    runs = [kept, run('r2', 4, ''), run('r3', 3)];
    expect(await ContractApi.frontCouriers(3)).toEqual({ rows: [{ words: TITLE, house: "Dave's Bar", pay: '3z' }], total: 1 });
    expect(warn.mock.calls.some((c) => /cannot word courier run r2/.test(String(c[0])))).toBe(true);
    const text = JSON.stringify(await ContractApi.frontCouriers(3));
    expect(text).not.toMatch(/\/test\/|\/(?:stuff|goods|nature|platform)\/|r3/);
  });
});
