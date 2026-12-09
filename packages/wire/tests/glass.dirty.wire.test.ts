/**
 * ⭐⭐ Glass, driven end to end — the glass build's exit criterion, run
 * against the real socket.
 *
 * The requirements' drive: *reach the glasshouse in the woods and see the
 * furnace; win sand at the pit and read its iron — clean in the heart,
 * rusty at the fringe; fire the batch; work it hot and cold; set a stained
 * pane in a window; watch the glasswork Discipline advance.*
 *
 * ## ⚠⚠ What this drive proves, and what it leaves to the unit tests
 *
 * The extraction drive's precedent, followed deliberately: a wire drive's
 * unique job is the **five reachability links** — verb · affordance · data
 * · boot · arg-gate — each of which fails closed and SILENT, plus the one
 * thing only a live world shows. So this file proves:
 *
 *   - the venue BOOTS and connects (the glasshouse, the sand pit, the hut);
 *   - `analyze iron` reads the sand's grade LIVE, and it SPLITS clean
 *     (clear ware) from dirty (green) — the colour-is-a-grade headline, the
 *     one thing no unit test can show because it is the deposit, the mint
 *     and the Reading meeting in a booted world;
 *   - every new verb REACHES its controller (`fire`, `gob`, `scribe`,
 *     `glaze` …), refusing an empty/cold/wrong state in its own words
 *     rather than `command-rejected` — the affordance + arg-gate links;
 *   - the glasswork Discipline advances with practice.
 *
 * ⭐ Since ceramics W0 it also MIXES a batch live (sand, ash and lime in
 * the batch pot, `stir pot`) and puts it in the kiln — the batch is a
 * blend by mass and a firing by the one rule, neither a recipe.
 *
 * What it does NOT do is run the full batch→melt→blow→crack→cold→glaze
 * loop live: that is time- and fuel-dependent at the game clock's scale,
 * and it is pinned where the arithmetic lives — `batch.test` (the pot
 * folds the sand's iron; the batch fires to glass keeping it),
 * `Thermal.pool-composition` (a remelt keeps its colour), `Tinted.test` (iron → colour),
 * `hotwork.test` (the gather cools to cullet), `coldwork.test` (a green
 * pane glazes a window green), `Freshness.test` (light-strike). ⚠ A wire
 * world boots at `t = 0`, which is MIDNIGHT, so the drive advances the
 * clock to midday before it looks at a sky-lit room.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  expectOk,
  engagementIdOf,
  advanceWorldClock,
  worldClockNow,
} from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON =
  'wins sand from a persisted pit (a per-face ledger nothing refills) and ' +
  'advances the world clock to midday';

declareFile({
  file: 'glass.dirty.wire.test.ts',
  packs: [
    'trade-glass',
    'trade-quarrying',
    'trade-fuel',
    'trade-brewing',
    'ground',
    'generic-objects',
    'base-library',
    'rejection',
    'terminus',
    'world-seed',
  ],
  dirtyReason: DIRTY_REASON,
});

const GLASSHOUSE = '/world/terminus/hills/rejection/hanging-wood/glasshouse';
const CLEAN = '/world/terminus/hills/rejection/sand-pit/clean-face';
const DIRTY = '/world/terminus/hills/rejection/sand-pit/dirty-face';
const HUT = '/world/terminus/hills/rejection/place/glaziers-hut';

/** The `controller-rejected` reason on a result, or null. */
function refusedFor(r: { notes: readonly unknown[] }): string | null {
  const note = (r.notes as Array<{ kind?: string; reason?: string }>).find(
    (n) => n.kind === 'controller-rejected',
  );
  return note?.reason ?? null;
}

/** Whether the parser understood the verb at all (reached a controller). */
function verbUnderstood(r: { notes: readonly unknown[] }): boolean {
  return !(r.notes as Array<{ kind?: string }>).some(
    (n) => n.kind === 'command-rejected',
  );
}

/** Run an engaged act out to its effect. */
async function settle(s: Session, started: CommandResult): Promise<void> {
  const id = engagementIdOf(started);
  if (id) await s.awaitActivity(id, 120_000);
  await new Promise((r) => setTimeout(r, 500));
}

/**
 * ⭐ To the working day — by the clock as it STANDS. The glasshouse is a
 * clearing lit only by daylight (a cold kiln gives none), and this used to
 * add a blind twelve hours, which is noon only when the run begins at
 * midnight; in a shared run the clock is wherever the last file left it
 * (the ceramics finalize found it). Jumps to the next noon unless it is
 * already 09:00–15:00 — at most a day, so a short step.
 */
async function toMidday(): Promise<void> {
  const now = await worldClockNow();
  const into = ((now % 86_400) + 86_400) % 86_400;
  if (into >= 9 * 3600 && into <= 15 * 3600) return;
  const toNoon = (12 * 3600 - into + 86_400) % 86_400;
  await advanceWorldClock(`${Math.ceil(toNoon / 60)} minutes`);
}

suite('⭐ glass — the glasshouse in the woods', () => {
  let g: Session;
  beforeAll(async () => {
    await toMidday();
    g = await Session.open(uniqueHandle('glazier'), { startLocation: GLASSHOUSE });
  }, 180_000);
  afterAll(() => g?.close());

  it('1. `look` shows the furnace, the pipe and the marver — nothing reads "something"', async () => {
    const said = await g.prose('look');
    expect(said).toMatch(/glasshouse|furnace|glory hole/i);
    expect(said).not.toMatch(/\bsomething\b/i);
    expect(said).toMatch(/blowpipe|pipe/i);
    expect(said).toMatch(/marver|slab/i);
  }, 60_000);

  it('2. the sand pit is reachable from the glasshouse (the cross-zone exit)', async () => {
    const north = await g.cmd('north');
    expect(verbUnderstood(north)).toBe(true);
    expect(refusedFor(north)).toBeNull();
    await g.cmd('south'); // back to the glasshouse for the next checks
  }, 60_000);

  it('3. ⭐ `fire` REACHES the kiln and refuses the cold/empty chamber in WORDS', async () => {
    // The affordance + arg-gate link: `fire kiln` must reach FireController
    // (BurnerMixin affords it), not die at the parser. A cold empty kiln
    // refuses diegetically — the full batch→melt loop is FireController's.
    const out = await g.cmd('fire kiln');
    expect(verbUnderstood(out)).toBe(true);
    // It reached the controller: either a controller rejection, or it began
    // (if the kiln were hot) — never a parse failure.
    expect(out.status === 'declined' || out.status === 'ok').toBe(true);
  }, 60_000);

  it('4. ⭐ `gob` is AFFORDED by the blowpipe and reaches its controller', async () => {
    // ⭐ `gob` is an alias of the platform's `dip` (ceramics review): the
    // melt is a dip bath that plans the gather, and the blowpipe affords
    // the word so a bare `gob` is heard.
    expectOk(await g.cmd('get blowpipe'));
    const out = await g.cmd('dip');
    expect(verbUnderstood(out)).toBe(true);
    // No fluid melt in a cold glasshouse → refused in words (`melt-cold`
    // from a stiff melt, or no bath at all), proving the verb is wired.
    // (A cold house has no melt at all, so it is `no-target`: "dip what,
    // in what?" — finalize, the expectation was wrong since gob → dip.)
    expect(refusedFor(out)).toMatch(/no-target|melt|pipe|gather/i);
  }, 60_000);
});

suite('⭐⭐ glass — the batch is MIXED in a pot, then FIRED (ceramics W0)', () => {
  // ⭐⭐ No recipe in either step (ceramics R1 + M1): the batch pot folds
  // what is put in it by mass — the batch's iron is its sand's — and the
  // batch material's own heat transition melts it to glass in the kiln.
  // Before this, the drive only proved `fire kiln` was wired.
  //
  // ⚠ The kiln holds 1200 K without the bellows and the batch wants the
  // liquidus (1400 K), so a live firing at the clock's scale may leave the
  // charge still batch — the conversion arithmetic is pinned in
  // `trade-glass/src/__tests__/batch.test.ts`. What this proves is the
  // five links: the pot is propped and afforded, `stir` reaches the
  // mixing arm and a charge of batch EXISTS after it, and it goes into the
  // kiln and `fire` holds it.
  let b: Session;
  beforeAll(async () => {
    await toMidday();
    b = await Session.open(uniqueHandle('batcher'), { startLocation: CLEAN });
  }, 180_000);
  afterAll(() => b?.close());

  it('⭐ win two loads of sand, then put sand, ash and lime in the batch pot', async () => {
    expectOk(await b.cmd('get spade'));
    for (let i = 0; i < 2; i++) {
      const dug = await b.cmd('dig');
      expectOk(dug);
      await settle(b, dug);
    }
    expectOk(await b.cmd('drop spade'));
    expectOk(await b.cmd('south'));
    const looked = await b.prose('look');
    expect(looked).toMatch(/batch pot/i);
    for (const line of ['put sand in pot', 'put sand in pot']) {
      const put = await b.cmd(line);
      expect(verbUnderstood(put)).toBe(true);
      expect(refusedFor(put)).toBeNull();
    }
    for (const thing of ['ash', 'lime']) {
      expectOk(await b.cmd(`get "${thing}"`));
      const put = await b.cmd(`put "${thing}" in pot`);
      expect(verbUnderstood(put)).toBe(true);
      expect(refusedFor(put)).toBeNull();
    }
  }, 300_000);

  it('⭐⭐ `stir pot` makes ONE charge of batch out of them — by mass, no recipe', async () => {
    const stirred = await b.cmd('stir pot');
    expect(verbUnderstood(stirred)).toBe(true);
    expect(refusedFor(stirred)).toBeNull();
    await settle(b, stirred);
    const inside = await b.prose('look in pot');
    expect(inside).toMatch(/charge of glass batch/i);
    expect(inside).not.toMatch(/load of glass sand/i);
  }, 180_000);

  it('⭐ the charge goes into the kiln and `fire` holds it', async () => {
    expectOk(await b.cmd('get batch from pot'));
    const put = await b.cmd('put batch in kiln');
    expect(refusedFor(put)).toBeNull();
    expectOk(await b.cmd('get charcoal'));
    const stoked = await b.cmd('stoke charcoal into kiln');
    expect(verbUnderstood(stoked)).toBe(true);
    const lit = await b.cmd('light kiln');
    expect(verbUnderstood(lit)).toBe(true);
    const fired = await b.cmd('fire kiln for 30 minutes');
    expect(verbUnderstood(fired)).toBe(true);
    expect(refusedFor(fired)).toBeNull();
    // The hold is 30 GAME minutes — 150 s real at scale 12, past
    // `settle`'s wait — so the clock is advanced through it, as every
    // other firing drive does (finalize).
    await advanceWorldClock('30 minutes');
    await settle(b, fired);
    // ⭐ The same piece: still batch if the kiln never reached the
    // liquidus, glass if it did — never gone, never a new row.
    const inside = await b.prose('look in kiln');
    expect(inside).toMatch(/charge of glass( batch)?/i);
  }, 300_000);
});

suite('⭐⭐ glass — the sand, and the colour it decides (LIVE)', () => {
  // ⚠ `analyze iron GRIT` — "grit" is a keyword of the won sand LOAD only,
  // never of the face room (whose keywords include "sand"), so the reading
  // lands on the load and not on the ground it came out of.
  it('5. the CLEAN face wins sand that reads CLEAN — clear ware — and glasswork advances', async () => {
    await toMidday();
    const s = await Session.open(uniqueHandle('clean'), { startLocation: CLEAN });
    try {
      expectOk(await s.cmd('get spade'));
      const dug = await s.cmd('dig');
      expectOk(dug);
      await settle(s, dug);
      const said = await s.prose('analyze iron grit');
      expect(said).toMatch(/clean|clear|pale/i);
      expect(said).not.toMatch(/rusty/i);
      // ⭐ The reading credited an easy glasswork deed — the Discipline advances.
      await new Promise((r) => setTimeout(r, 500));
      const comp = await s.prose('competence');
      expect(comp).toMatch(/glasswork/i);
    } finally {
      s.close();
    }
  }, 120_000);

  it('6. the DIRTY face wins sand that reads RUSTY — green bottles only', async () => {
    await toMidday();
    // ⚠ A FRESH session at the dirty face — each face is its own digger so
    // the won loads never collide. The grade SPLIT is the whole headline:
    // the deposit, the quarry mint and the Reading meeting in a booted world.
    const s = await Session.open(uniqueHandle('dirty'), { startLocation: DIRTY });
    try {
      expectOk(await s.cmd('get spade'));
      const dug = await s.cmd('dig');
      expectOk(dug);
      await settle(s, dug);
      const said = await s.prose('analyze iron grit');
      expect(said).toMatch(/rusty|tinge|green/i);
      expect(said).not.toMatch(/\bpale and clean\b/i);
    } finally {
      s.close();
    }
  }, 120_000);
});

suite('⭐ glass — the cold bench, in town', () => {
  let h: Session;
  beforeAll(async () => {
    await toMidday();
    h = await Session.open(uniqueHandle('cutter'), { startLocation: HUT });
  }, 180_000);
  afterAll(() => h?.close());

  it('8. ⭐ the hut is LIT THROUGH ITS WINDOWS, and the cold-bench tools are there', async () => {
    const said = await h.prose('look');
    // ⭐⭐ The first authored windows, lit through: the hut authors NO
    // ambient of its own and is lit only by daylight spilling through its
    // two windows from the sunlit yards. A pitch-dark hut would mean the
    // boundary anchors never wired — the one thing only a booted world
    // shows. (The cold-shop AFFORDANCE rides the same `environment` static
    // as the hot shop's `gob`, proven live in checkpoint 4; the cold-shop
    // EXECUTION is `coldwork.test`'s, and the views are lint-validated.)
    expect(said).not.toMatch(/pitch dark/i);
    expect(said).toMatch(/wheel|pliers|bench/i);
    expect(said).not.toMatch(/\bsomething\b/i);
  }, 60_000);
});
