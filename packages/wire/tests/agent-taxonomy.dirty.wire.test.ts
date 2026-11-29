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

/** Run `code` against `target` in `parcel`; the said result, trimmed. */
async function stage(target: string, code: string, parcel = TESTBED, s: Session = wiz): Promise<string> {
  const r = await s.cmd(`eval --parcel ${parcel} --on ${target} return ${code}`);
  const said = (await r.said()).trim();
  expect(r.status, `eval --on ${target}: ${JSON.stringify(r.notes)} ${said}`).toBe('ok');
  return said;
}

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

/** The charcoal in the works forge's bed, kg. */
async function fuel(): Promise<number> {
  return Number(await stage('forge', 'this.fuelRemaining().toFixed(3)'));
}

/** Fire one deliberation beat on the works' smith-seat holder. */
async function beat(keyword: string): Promise<void> {
  await stage(keyword, `this.fireBeat('${STOKES}')`);
  await new Promise((r) => setTimeout(r, 1_500));
}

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
    const worn = await wiz.prose('look smith');
    expect(worn, worn).toMatch(/shirt/i);
    expect(worn, worn).toMatch(/trousers/i);
    expect(worn, worn).toMatch(/jacket/i);
    // ONE shirt: the person kind merged by entry, not appended.
    expect((worn.match(/shirt/gi) ?? []).length, worn).toBe(1);
  });

  it('a testbed Extra that wore nothing is dressed now (RC2)', async () => {
    const said = await stage('smith', `this.getContainer().getContents().length`);
    expect(Number(said)).toBeGreaterThan(0);
    const attendant = await wiz.prose(`eval --parcel ${TESTBED} --on attendant return this.getContents().map(g => g.getTemplatePath()).join(',')`);
    expect(attendant).toMatch(/student-shirt/);
  });
});

suite('2 — the job comes from the seat', () => {
  it('⭐ her row lists no `stokes`; she does it anyway, because the seat does', async () => {
    const row = await wiz.prose(`cat ${SMITH}`);
    expect(row).not.toContain(STOKES);
    expect(await stage('smith', `this.getBehaviors().some(b => b.brain === '${STOKES}')`)).toBe('true');
    expect(await stage('smith', `this.isOnShiftFor('${WORKS_HOUSE}')`)).toBe('true');
    const before = await fuel();
    await beat('smith');
    await beat('smith');
    expect(await fuel(), 'the forge was fed').toBeGreaterThan(before);
  });
});

let hireId = '';

suite('4 then 3 — a vacancy takes its duties; a new hire does the job', () => {
  it('⭐ 4: dismissed, the smith is lent nothing and the forge goes unfed', async () => {
    expectOk(await wiz.cmd(`house dismiss smith at ${WORKS_HOUSE}`));
    await new Promise((r) => setTimeout(r, 1_500)); // the reconcile is scheduled
    expect(await stage('smith', `this.getBehaviors().some(b => b.brain === '${STOKES}')`)).toBe('false');
    // Her jacket was the house's: it came off with the seat.
    const worn = await stage('smith', `this.getContents().map(g => g.getTemplatePath()).join(',')`);
    expect(worn).not.toContain(JACKET);
    const before = await fuel();
    await beat('smith');
    await beat('smith');
    expect(await fuel(), 'nobody fed the forge').toBeLessThanOrEqual(before);
  });

  it('⭐ 3: a fresh stand-in, appointed, is on shift, feeds the forge and wears the jacket', async () => {
    const said = await (await wiz.cmd('clone /world/testbed/agent/stand-in --here')).said();
    hireId = /→ [^(]*\(([^)]+)\)/.exec(said)?.[1] ?? '';
    expect(hireId, said).not.toBe('');
    expectOk(await wiz.cmd(`house appoint #${hireId} to smith at ${WORKS_HOUSE}`));
    await new Promise((r) => setTimeout(r, 2_000));
    expect(await stage(`#${hireId}`, `this.isOnShiftFor('${WORKS_HOUSE}')`)).toBe('true');
    expect(await stage(`#${hireId}`, `this.getBehaviors().some(b => b.brain === '${STOKES}')`)).toBe('true');
    const worn = await stage(`#${hireId}`, `this.getContents().map(g => g.getTemplatePath()).join(',')`);
    expect(worn).toContain(JACKET);
    // The stand-in's own row says nothing about smithing.
    expect(await wiz.prose('cat /world/testbed/agent/stand-in')).not.toContain(STOKES);
    const before = await fuel();
    await beat(`#${hireId}`);
    await beat(`#${hireId}`);
    expect(await fuel(), 'the new hire fed the forge').toBeGreaterThan(before);
  });
});

suite('6 — off shift, no duties', () => {
  it('⭐ after 18:00 the hire still holds the seat but does not stoke', async () => {
    await advanceTo(19);
    expect(await stage(`#${hireId}`, `this.isOnShiftFor('${WORKS_HOUSE}')`)).toBe('false');
    expect(await stage(`#${hireId}`, `this.getBehaviors().some(b => b.brain === '${STOKES}')`)).toBe('true');
    const before = await fuel();
    await beat(`#${hireId}`);
    await beat(`#${hireId}`);
    expect(await fuel(), 'off shift, nobody fed it').toBeLessThanOrEqual(before);
  });
});

suite('7, 8 — a parent’s behavior survives; a removal is visible', () => {
  it('⭐ 7: the child keeps the kind’s `idles` beside its own `random-chatter`', async () => {
    const said = await (await wiz.cmd('clone /world/testbed/agent/kind-child-own --here')).said();
    const id = /→ [^(]*\(([^)]+)\)/.exec(said)?.[1] ?? '';
    expect(id, said).not.toBe('');
    const brains = await stage(`#${id}`, `this.getBehaviors().map(b => b.brain).join(',')`);
    expect(brains).toContain('/lib/behavior/idles');
    expect(brains).toContain('/lib/behavior/random-chatter');
  });

  it('⭐ 8: the removing child has no `idles`, and `cat` says what went, from where, and why', async () => {
    const said = await (await wiz.cmd('clone /world/testbed/agent/kind-child-removes --here')).said();
    const id = /→ [^(]*\(([^)]+)\)/.exec(said)?.[1] ?? '';
    expect(id, said).not.toBe('');
    expect(await stage(`#${id}`, `this.getBehaviors().map(b => b.brain).join(',')`)).not.toContain('idles');
    const cat = await wiz.prose('cat /world/testbed/agent/kind-child-removes');
    expect(cat).toContain('removed from /world/testbed/agent/kind-fixture');
    expect(cat).toContain('keeps their tunes to themselves');
  });
});

suite('9, 10 — a kind cannot be cloned; no student is left', () => {
  it('⭐ 9: cloning the person kind (and the test kind) is refused with the line, and nothing appears', async () => {
    for (const kind of ['/stuff/agent/person', '/world/testbed/agent/kind-fixture']) {
      const r = await wiz.cmd(`clone ${kind} --here`);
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
  async function dave(code: string): Promise<string> {
    return stage('dave', code, '/world/lounge', founder);
  }
  /** Where Dave is and whether he is on shift — or null when he is out of the story. */
  async function daveNow(): Promise<{ at: string; on: boolean } | null> {
    const r = await founder.cmd(`eval --parcel /world/lounge --on dave return this.getContainer()?.getTemplatePath() + '|' + this.isOnShiftFor('${LOUNGE_HOUSE}')`);
    const said = (await r.said()).trim();
    if (r.status !== 'ok') return null; // not loaded: out of the story
    const [at, on] = said.split('|');
    return { at: at ?? '', on: on === 'true' };
  }

  it('⭐ at every hour sampled, Dave is in the office exactly when he is on shift', async () => {
    let sawOn = false;
    for (const h of [11, 15, 21, 3]) {
      await advanceTo(h);
      const now = await daveNow();
      if (now?.on) {
        sawOn = true;
        expect(now.at, `${h}:00 on shift`).toBe(OFFICE);
      } else if (now) {
        expect([OFFICE, BAR], `${h}:00 off shift, he is not on the premises`).not.toContain(now.at);
      }
    }
    expect(sawOn, 'Dave was never on shift at 11, 15, 21 or 3').toBe(true);
  });

  it('⭐ the owner seat lends him `enforces` with the bar as his floor, and the head-bartender seat is covered by him', async () => {
    await advanceTo(11);
    const brains = await dave(`this.getBehaviors().map(b => b.brain + ':' + ((b.config ?? {}).floor ?? '')).join(',')`);
    expect(brains).toContain(`/lib/behavior/enforces:${BAR}`);
    // Mara holds the head-bartender seat; Dave carries its `restocks` as cover.
    expect(brains).toContain('/lib/behavior/restocks');
    expect(await stage('dave', `this.getContainer().getTemplatePath()`, '/world/lounge', founder)).toBe(OFFICE);
  });

  it('⭐ a fight in the bar brings him out of the office', async () => {
    await advanceTo(11);
    const a = await standIn(BAR, 'at-brawl-a');
    try {
      const said = await (await founder.cmd('clone /world/testbed/agent/stand-in --here')).said();
      const id = /→ [^(]*\(([^)]+)\)/.exec(said)?.[1] ?? '';
      expect(id, said).not.toBe('');
      await a.cmd(`attack #${id}`);
      await dave(`this.fireBeat('/lib/behavior/enforces')`);
      await new Promise((r) => setTimeout(r, 3_000));
      expect(await dave(`this.getContainer().getTemplatePath()`)).toBe(BAR);
      await a.cmd('fight break');
    } finally {
      a.close();
    }
  });
});

suite('11 — restart: the kit is not doubled and the work goes on', () => {
  it.skipIf(!isOwnedTestWorld())('⭐ after a restart the hire wears ONE jacket and still holds the seat', async () => {
    await advanceTo(9);
    await restartWorld();
    wiz.close();
    wiz = await standIn(WORKS, 'at-wiz2', { wizard: true, committees: [TESTBED] });
    const worn = await stage(`#${hireId}`, `this.getContents().map(g => g.getTemplatePath()).join(',')`);
    expect(worn.split(',').filter((p) => p === JACKET), worn).toHaveLength(1);
    expect(await stage(`#${hireId}`, `this.getBehaviors().some(b => b.brain === '${STOKES}')`)).toBe('true');
  });
});
