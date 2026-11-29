/**
 * ⭐⭐ The agents pass, driven — the blocking drive of agent-taxonomy
 * (requirements § The drive; plan § Test & gate strategy).
 *
 * What it proves in a running world, that the unit tests cannot: a seat's
 * work reaches whoever holds it and stops when they leave; a seat's kit is
 * put on and survives a restart once; a kind cannot be cloned; a child
 * keeps or removes what its parent does; and Dave keeps the bar from the
 * office, on his hours.
 *
 * Steps (requirements numbering; step 5 was cut with W6):
 *   1  nobody looks different                    instant · player
 *   2  the job comes from the seat               short   · player
 *   3  a new hire does the job and wears the kit short   · staged
 *   4  a vacancy takes its duties                short   · staged
 *   6  off shift, no duties                      short   · staged (clock)
 *   7  a parent's behavior survives              instant · staged
 *   8  removal is visible                        instant · staged
 *   9  a kind can't be cloned                    instant · staged
 *   10 no student is left                        instant · staged
 *   11 restart: one jacket, still stoking        short   · staged (owned world)
 *   B  the bar: Dave is in the office iff on shift; a fight in the bar
 *      brings him out while he's on                      short · staged
 *
 * The soak twin (a week of shifts) is
 * `agent-taxonomy.soak.dirty.wire.test.ts`.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  expectOk,
  isOwnedTestWorld,
  restartWorld,
  standIn,
  advanceWorldClock,
} from '../src/harness';

export const DIRTY_REASON =
  "dismisses the testbed works' smith and leaves a stand-in in her seat, " +
  'burns the works charcoal, and moves the world clock — nothing puts the ' +
  'roster back, so a second run meets a different smith';

declareFile({
  file: 'agent-taxonomy.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'generic-objects', 'saxonberg-lounge', 'terminus', 'trade-cooking', 'trade-fuel'],
  dirtyReason: DIRTY_REASON,
});

const TESTBED = '/world/testbed';
const WORKS = '/world/testbed/place/works';
const WORKS_HOUSE = '/world/testbed/idea/works';
const SMITH = '/world/testbed/agent/smith';
const STOKES = '/lib/behavior/stokes';
const JACKET = '/stuff/thing/clothes/field-jacket';
const BAR = '/world/lounge/place/bar';
const OFFICE = '/world/lounge/place/office';
const LOUNGE_HOUSE = '/world/lounge/idea/business';

let wiz: Session;
let founder: Session;

/**
 * Run a reading/staging EXPRESSION in `parcel` and hand back its JSON value
 * (controller-liquidity's `ev`). ⚠ One expression — the command line splits
 * on `;` and pipes on `||`. Targets are found by path or id inside the
 * snippet (`StuffApi.findByTemplatePath`), because `--on` reaches only what
 * the wizard can reach from where they stand.
 */
async function ev<T = unknown>(expr: string, parcel = TESTBED, s: Session = wiz): Promise<T> {
  const r = await s.cmd(`eval --parcel ${parcel} JSON.stringify(${expr})`);
  let said = (await r.said()).trim();
  const VALUE = /^\S+: ("(?:[^"\\]|\\.)*")\s*$/m;
  for (let i = 0; i < 8 && !VALUE.test(said) && !/\berror:|sandbox boundary denied/i.test(said); i++) {
    said += `\n${await s.listen(1_000)}`;
  }
  expect(said, `eval threw: ${expr}`).not.toMatch(/\berror:|sandbox boundary denied/i);
  const m = VALUE.exec(said);
  expect(m, `eval answered no value: ${said.slice(-400)}`).toBeTruthy();
  return JSON.parse(JSON.parse(m![1]!) as string) as T;
}

const byPath = (p: string): string => `StuffApi.findByTemplatePath('${p}')`;
const byId = (id: string): string => `StuffApi.findById('${id}')`;

/** The game hour now (0–23), from `testharness clock`. */
async function hour(): Promise<number> {
  const said = await wiz.prose('testharness clock');
  const m = /(\d\d):\d\d/.exec(said);
  if (!m) throw new Error(`clock: ${said}`);
  return Number(m[1]);
}

/** Advance the clock to the next `h`:00 (a jump of at most a game day). */
async function advanceTo(h: number): Promise<void> {
  const now = await hour();
  const by = (h - now + 24) % 24 || 24;
  await advanceWorldClock(`${by}h`);
}

const FORGE = byPath('/world/testbed/thing/forge');
/** Put the works forge out — the state `stokes` answers (it lights a cold bed). */
async function douse(): Promise<void> {
  await ev(`${FORGE}.douse() && 1`);
  expect(await lit(), 'the forge is out').toBe(false);
}
/** Is the works forge burning? ⭐ The signal that can fail: a doused forge is lit only by a hand. */
const lit = (): Promise<boolean> => ev<boolean>(`${FORGE}.isLit()`);

/** Fire one deliberation beat on `who` (an expression). */
async function beat(who: string): Promise<void> {
  await ev(`${who}.fireBeat('${STOKES}') && 1`);
  await new Promise((r) => setTimeout(r, 1_500));
}

const worn = (who: string): Promise<string[]> => ev<string[]>(`${who}.getContents().map(g => g.getTemplatePath())`);
/** Fire the seat's `idles` duty on `who` and return what the wizard heard (the gate's witness). */
async function idleHeard(who: string): Promise<string> {
  await ev(`${who}.fireBeat('/lib/behavior/idles') && 1`);
  return wiz.listen(4_000, { sinceDrain: true });
}
const BELLOWS = /checks the bellows/;

const lent = (who: string, brain = STOKES): Promise<boolean> =>
  ev<boolean>(`${who}.getBehaviors().some(b => b.brain === '${brain}')`);
const onShift = (who: string, house = WORKS_HOUSE, parcel = TESTBED, s: Session = wiz): Promise<boolean> =>
  ev<boolean>(`${who}.isOnShiftFor('${house}')`, parcel, s);

beforeAll(async () => {
  wiz = await standIn(WORKS, 'at-wiz', { wizard: true, committees: [TESTBED] });
  founder = await Session.open('founder', { startLocation: BAR, committees: ['/world/lounge'] });
  // The smith's day shift is [8, 18): stand the drive at 09:00.
  await advanceTo(9);
}, 300_000);

afterAll(() => {
  for (const s of [wiz, founder]) s?.close();
});

suite('1 — nobody looks different', () => {
  it('⭐ the testbed smith wears the person kind’s plain clothes AND her seat’s jacket', async () => {
    const look = await wiz.prose('look smith');
    // The jacket is outermost, so `look` lists it and not the shirt under it.
    expect(look, look).toMatch(/Wearing:.*trousers.*shoes.*field jacket/is);
    const on = await worn(byPath(SMITH));
    // ONE of each: the person kind merged by entry, not appended.
    expect(on.filter((p) => p.endsWith('/student-shirt')), on.join()).toHaveLength(1);
    expect(on.filter((p) => p === JACKET), on.join()).toHaveLength(1);
  });

  it('a testbed Extra that wore nothing is dressed now (RC2)', async () => {
    const on = await worn(byPath('/world/testbed/agent/attendant'));
    expect(on.join(), 'the attendant').toMatch(/student-shirt/);
  });
});

suite('2 — the job comes from the seat', () => {
  it('⭐ her row lists no `stokes`; she does it anyway, because the seat does', async () => {
    expect(await wiz.prose(`cat ${SMITH}`)).not.toContain(STOKES);
    expect(await lent(byPath(SMITH))).toBe(true);
    expect(await onShift(byPath(SMITH))).toBe(true);
    await douse();
    await beat(byPath(SMITH));
    await beat(byPath(SMITH));
    expect(await lit(), 'she lit the forge').toBe(true);
    // The forge is going, so `stokes` wants nothing: the beat goes to the
    // seat's other duty, which a watcher hears.
    expect(await idleHeard(byPath(SMITH)), 'on shift, the seat’s idle line').toMatch(BELLOWS);
  });
});

suite('6 — off shift, no duties', () => {
  it('⭐ after 18:00 she still holds the seat — and its work — but does not stoke', async () => {
    await advanceTo(19);
    expect(await onShift(byPath(SMITH))).toBe(false);
    expect(await lent(byPath(SMITH)), 'still lent: the GATE is what stops it').toBe(true);
    await douse();
    await beat(byPath(SMITH));
    await beat(byPath(SMITH));
    expect(await lit(), 'off shift, nobody lit it').toBe(false);
    // ⭐ The seat's OWN gate: `idles` checks no shift, so only `while: shift`
    // keeps its line unsaid now.
    expect(await idleHeard(byPath(SMITH)), 'off shift, the seat’s duty is silent').not.toMatch(BELLOWS);
    await advanceTo(9);
    expect(await onShift(byPath(SMITH)), 'back on at 09:00').toBe(true);
  });
});

let hireId = '';

suite('4 then 3 — a vacancy takes its duties; a new hire does the job', () => {
  it('⭐ 4: dismissed, the smith is lent nothing, her jacket comes off, and the forge goes unfed', async () => {
    expectOk(await wiz.cmd(`house dismiss smith at ${WORKS_HOUSE}`));
    await new Promise((r) => setTimeout(r, 2_000)); // the reconcile is scheduled
    expect(await lent(byPath(SMITH))).toBe(false);
    expect(await worn(byPath(SMITH))).not.toContain(JACKET);
    await douse();
    await beat(byPath(SMITH));
    await beat(byPath(SMITH));
    expect(await lit(), 'nobody lit the forge').toBe(false);
  });

  it('⭐ 3: a fresh stand-in, appointed, is on shift, feeds the forge and wears the jacket', async () => {
    const said = await (await wiz.cmd('clone /world/testbed/agent/stand-in --here')).said();
    hireId = /→ [^(]*\(([^)]+)\)/.exec(said)?.[1] ?? '';
    expect(hireId, said).not.toBe('');
    expectOk(await wiz.cmd(`house appoint #${hireId} to smith at ${WORKS_HOUSE}`));
    await new Promise((r) => setTimeout(r, 2_500));
    expect(await onShift(byId(hireId))).toBe(true);
    expect(await lent(byId(hireId))).toBe(true);
    expect(await worn(byId(hireId))).toContain(JACKET);
    expect(await wiz.prose('cat /world/testbed/agent/stand-in')).not.toContain(STOKES);
    await douse();
    await beat(byId(hireId));
    await beat(byId(hireId));
    expect(await lit(), 'the new hire lit the forge').toBe(true);
  });
});

suite('7, 8 — a parent’s behavior survives; a removal is visible', () => {
  async function cloneHere(path: string): Promise<string> {
    const said = await (await wiz.cmd(`clone ${path} --here`)).said();
    const id = /→ [^(]*\(([^)]+)\)/.exec(said)?.[1] ?? '';
    expect(id, said).not.toBe('');
    return id;
  }
  it('⭐ 7: the child keeps the kind’s `idles` beside its own `random-chatter`', async () => {
    const id = await cloneHere('/world/testbed/agent/kind-child-own');
    const brains = await ev<string[]>(`${byId(id)}.getBehaviors().map(b => b.brain)`);
    expect(brains).toContain('/lib/behavior/idles');
    expect(brains).toContain('/lib/behavior/random-chatter');
  });

  it('⭐ 8: the removing child has no `idles`, and `cat` says what went, from where, and why', async () => {
    const id = await cloneHere('/world/testbed/agent/kind-child-removes');
    expect(await ev<string[]>(`${byId(id)}.getBehaviors().map(b => b.brain)`)).not.toContain('/lib/behavior/idles');
    const cat = await wiz.prose('cat /world/testbed/agent/kind-child-removes');
    expect(cat).toContain('removed from /world/testbed/agent/kind-fixture');
    expect(cat).toContain('keeps their tunes to themselves');
  });
});

suite('9, 10 — a kind cannot be cloned; no student is left', () => {
  it('⭐ 9: cloning a kind is refused with the line, and nothing appears', async () => {
    // The testbed's own kind, by a wizard who holds the testbed; the person
    // kind, by the founder, who holds the commons (`clone` checks title first).
    for (const [who, kind] of [
      [wiz, '/world/testbed/agent/kind-fixture'],
      [founder, '/stuff/agent/person'],
    ] as const) {
      const r = await who.cmd(`clone ${kind} --here`);
      const said = await r.said();
      expect(said, said).toMatch(/is a kind, not a thing/);
      expect(r.status).not.toBe('ok');
    }
    expect(await wiz.prose('cat /stuff/agent/person')).toMatch(/abstract:\s+true/);
  });

  it('10: the student row is gone; the carcass and the key ring are things now', async () => {
    expect(await wiz.prose('cat /stuff/agent/costume/student')).toMatch(/no template|not found|nothing/i);
    expect(await wiz.prose('cat /trade/cooking/thing/hanging-carcass')).toContain('/trade/cooking/thing/hanging-carcass');
    expect(await wiz.prose('cat /world/terminus/eternal/duncan-hall/thing/master-ring')).toContain('master-ring');
  });
});

suite('B — the bar: Dave keeps it from the office, on his hours', () => {
  const DAVE = byPath('/world/lounge/agent/dave');
  const lounge = <T>(expr: string): Promise<T> => ev<T>(expr, '/world/lounge', founder);
  /** Where Dave is and whether he is on shift — `at` is null when he is out of the story. */
  async function daveNow(): Promise<{ at: string | null; on: boolean }> {
    return lounge(`(${DAVE} ? { at: ${DAVE}.getContainer() ? ${DAVE}.getContainer().getTemplatePath() : null, on: ${DAVE}.isOnShiftFor('${LOUNGE_HOUSE}') } : { at: null, on: false })`);
  }

  it('⭐ at every hour sampled, Dave is in the office exactly when he is on shift', async () => {
    let sawOn = false;
    for (const h of [11, 15, 21, 3]) {
      await advanceTo(h);
      const now = await daveNow();
      if (now.on) {
        sawOn = true;
        expect(now.at, `${h}:00 on shift`).toBe(OFFICE);
      } else {
        expect([OFFICE, BAR], `${h}:00 off shift, he is not on the premises`).not.toContain(now.at);
      }
    }
    expect(sawOn, 'Dave was never on shift at 11, 15, 21 or 3').toBe(true);
  });

  it('⭐ the owner seat lends him `enforces` with the bar as his floor, and he carries the head bartender’s `restocks` as cover', async () => {
    await advanceTo(11);
    const brains = await lounge<string[]>(`${DAVE}.getBehaviors().map(b => b.brain + ':' + ((b.config ? b.config.floor : '') ?? ''))`);
    expect(brains).toContain(`/lib/behavior/enforces:${BAR}`);
    expect(brains.some((b) => b.startsWith('/lib/behavior/restocks'))).toBe(true);
    // ⭐ And Mara, who holds the seat, carries it as her own.
    expect(await lounge<boolean>(`${byPath('/world/lounge/agent/mara')}.getBehaviors().some(b => b.brain === '/lib/behavior/restocks')`)).toBe(true);
  });

  it('⭐ a fight in the bar brings him out of the office', async () => {
    await advanceTo(11);
    const now = await daveNow();
    expect(now.on && now.at === OFFICE, 'Dave is on, in the office').toBe(true);
    // Two patrons, one swinging at the other: nothing to clone (the founder
    // holds no title over the testbed's rows).
    const a = await standIn(BAR, 'at-brawl-a');
    const b = await standIn(BAR, 'at-brawl-b');
    try {
      const me = (await b.queryOne('me', ['displayName'])) as { stuffId: string };
      expect((await a.cmd(`attack #${me.stuffId}`)).status, 'the fight starts').toBe('ok');
      await lounge(`${DAVE}.fireBeat('/lib/behavior/enforces') && 1`);
      await new Promise((r) => setTimeout(r, 3_000));
      expect((await daveNow()).at, 'he came out to the floor').toBe(BAR);
      await a.cmd('fight break');
    } finally {
      a.close();
      b.close();
    }
  });
});

suite('11 — restart: the kit is not doubled and the work goes on', () => {
  it.skipIf(!isOwnedTestWorld())('⭐ after a restart the hire wears ONE jacket and still holds the seat', async () => {
    await advanceTo(9);
    await restartWorld();
    wiz.close();
    founder.close();
    wiz = await standIn(WORKS, 'at-wiz2', { wizard: true, committees: [TESTBED] });
    founder = await Session.open('founder', { startLocation: BAR, committees: ['/world/lounge'] });
    // ⭐ By the seat, not by an id: a restart re-mints the instance. Whoever
    // stands in the works holding an employment there — and how many of the
    // seat's jackets each of them wears.
    const jackets = await ev<number[]>(
      `${byPath(WORKS)}.getContents().filter(o => o.getEmployment && o.getEmployment('${WORKS_HOUSE}') && ['quit', 'fired', 'vacated'].indexOf(o.getEmployment('${WORKS_HOUSE}').status) < 0).map(o => o.getContents().filter(g => g.getTemplatePath() === '${JACKET}').length)`,
    );
    expect(jackets, 'one holder, one jacket').toEqual([1]);
    const holderLent = await ev<boolean[]>(
      `${byPath(WORKS)}.getContents().filter(o => o.getEmployment && o.getEmployment('${WORKS_HOUSE}') && ['quit', 'fired', 'vacated'].indexOf(o.getEmployment('${WORKS_HOUSE}').status) < 0).map(o => o.getBehaviors().some(b => b.brain === '${STOKES}'))`,
    );
    expect(holderLent).toEqual([true]);
  });
});
