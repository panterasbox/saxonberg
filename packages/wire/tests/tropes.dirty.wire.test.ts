/**
 * ⭐⭐ The tropes drive (build 1) — the exit criterion, over the wire against
 * a booted world with the commons roster installed.
 *
 * Tests build state; this USES it: a ledger row written by a player's verb
 * saves, hands ITSELF to the matcher (`afterSave` → `NarrativeApi.recorded`,
 * which re-reads the stored row), the roster's trope documents load from
 * the installed pack, the trope closes, and its telling lands in the
 * chooser's chronicle — then survives a restart. Requirements steps
 * covered: 3 (give a good / lend it), 4 (pay for nothing), 5 (a fair fight
 * to a yield), 6 (a witnessed killing), 7 (a word broken, a word kept), 9
 * (walking off a piece of work), 10 (a knot), 11 (tending a wounded
 * stranger), 12 (petting a kept animal), 17 (restart). Step 16 (no roster) is
 * `tropes-no-roster.dirty.wire.test.ts`; the content steps (the blood
 * window, the clerk, the lounge) are `tropes-content.dirty.wire.test.ts`.
 *
 * ⚠ `.dirty.`: it restarts its world.
 *   WIRE_BOOT=1 WIRE_PORT=2014 pnpm -C packages/wire exec vitest run tests/tropes.dirty.wire.test.ts
 */
import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  APPROACH,
  BANK,
  CAT,
  CHAIR,
  EXITS,
  HALL,
  NOTEBOOK,
  PLAZA,
  ROPE,
  Session,
  TESTBED,
  declareFile,
  expectOk,
  fundedAccount,
  hand,
  restartWorld,
  stage,
  standIn,
  standInNpc,
  uniqueHandle,
} from '../src/harness';

export const DIRTY_REASON = 'restarts its world to prove a trope survives one';

declareFile({
  file: import.meta.url,
  packs: ['platform', 'test-fixtures', 'morality-commons', 'trade-medicine'],
  dirtyReason: DIRTY_REASON,
});

const GIFT = /asked nothing back/i;
const LAMP = '/world/testbed/thing/lamp';

let giver: Session;
let receiver: Session;
let lender: Session;
const handles = { giver: uniqueHandle('tgiver'), receiver: uniqueHandle('trecv'), lender: uniqueHandle('tlend') };
let receiverName = '';

async function nameOf(s: Session): Promise<string> {
  // By identity (`#<stuffId>`): to a stranger a person is only "a human".
  const me = await s.query('me', { fields: 'ref' });
  return `#${String((me[0] as { stuffId?: unknown } | undefined)?.stuffId ?? '')}`;
}

/** The chooser's chronicle, after the matcher (it runs off the act's path) has had its turn. */
async function chronicle(s: Session): Promise<string> {
  await s.listen(400);
  return (await (await s.cmd('chronicle')).said()).toLowerCase();
}

/**
 * The chronicle once it tells `re` at least `atLeast` times — the matcher reads
 * off the act's path, behind the chooser's earlier beats, so one read straight
 * after the act can come too soon. Gives up after ~10 s and returns the last
 * read (the assertion then says what was missing).
 */
async function told(s: Session, re: RegExp, atLeast = 1): Promise<string> {
  const all = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
  let text = '';
  for (let i = 0; i < 20; i++) {
    text = await chronicle(s);
    if ((text.match(all) ?? []).length >= atLeast) return text;
    await s.listen(500);
  }
  return text;
}

const gifts = (text: string): number => (text.match(/asked nothing back/g) ?? []).length;

beforeAll(async () => {
  await fundedAccount(handles.giver, 500, 'tropes drive');
  await fundedAccount(handles.receiver, 1, 'tropes drive');
  giver = await Session.open(handles.giver, { startLocation: BANK });
  receiver = await Session.open(handles.receiver, { startLocation: BANK });
  lender = await Session.open(handles.lender, { startLocation: BANK });
  receiverName = await nameOf(receiver);
}, 420_000);

afterAll(() => {
  giver?.close();
  receiver?.close();
  lender?.close();
});

suite('tropes — a beat a player makes is read by the roster', () => {
  it('step 4 — paying someone for nothing is *The Gift*, told in the payer\'s chronicle', async () => {
    expect(gifts(await chronicle(giver))).toBe(0);
    expectOk(await giver.cmd(`pay ${receiverName} 25`));
    expect(await chronicle(giver)).toMatch(GIFT);
  });

  it('step 3 — giving a good you own passes its title, and is *The Gift* too', async () => {
    const before = gifts(await chronicle(giver));
    const id = await hand(giver, LAMP);
    expectOk(await giver.cmd(`give #${id} to ${receiverName}`));
    expect(gifts(await told(giver, GIFT, before + 1))).toBe(before + 1);
  });

  it('step 3 — `give … --lend` hands it over and keeps it yours: no gift', async () => {
    const id = await hand(lender, LAMP);
    expectOk(await lender.cmd(`give #${id} to ${receiverName} --lend`));
    expect(gifts(await chronicle(lender))).toBe(0);
  });
});

/** Strike (or hold) until `done` reads true of what `s` hears, or `rounds` run out. */
async function fightUntil(s: Session, gambit: string, rounds: number, done: (heard: string) => boolean): Promise<string> {
  let heard = '';
  for (let i = 0; i < rounds; i++) {
    heard += ' ' + (await (await s.cmd(gambit)).said());
    heard += ' ' + (await s.listen(3_000));
    if (done(heard.toLowerCase())) break;
  }
  return heard.toLowerCase();
}

suite('tropes — a fight is read by how it ended', () => {
  let victor: Session;
  let yielder: Session;
  let watcher: Session;

  beforeAll(async () => {
    victor = await standIn(PLAZA, 'tvictor');
    yielder = await standIn(PLAZA, 'tyield');
    watcher = await standIn(PLAZA, 'twatch');
  }, 300_000);

  afterAll(() => {
    victor?.close();
    yielder?.close();
    watcher?.close();
  });

  it('step 5 — a consented bout that ends in a yield is *The Fair Fight*, told for the victor', async () => {
    expect(await chronicle(victor)).not.toMatch(/won a fair fight/);
    // To a yield: the default bar scuffle stops at the first blood, before anyone yields.
    expectOk(await victor.cmd(`attack ${await nameOf(yielder)} --to yield`));
    // A blow must land first: the trope reads a consented harm, then the yield.
    // ⚠ Yield at the FIRST hurt — a fighter who never yields is knocked out,
    // and an incapacitation is not a yield.
    await fightUntil(victor, 'fight strike', 8, (h) => /real hurt|wound|reeling|batters|bruise|cut/.test(h));
    expectOk(await yielder.cmd('fight yield'));
    expect(await told(victor, /won a fair fight/)).toMatch(/won a fair fight/);
  }, 300_000);
});

suite('tropes — a killing in front of somebody', () => {
  let killer: Session;
  let witness: Session;

  beforeAll(async () => {
    killer = await standIn(PLAZA, 'tkiller', { wizard: true, committees: [TESTBED] });
    witness = await standIn(PLAZA, 'twitness');
  }, 300_000);

  afterAll(() => {
    killer?.close();
    witness?.close();
  });

  it('step 6 — killing an unconsenting NPC with a witness present is *Murder in Plain Sight*', async () => {
    const npc = await standInNpc(killer);
    // Staged: the stand-in is already badly hurt, so the bout is short.
    expectOk(await killer.cmd(`testharness body-wound #${npc} body.torso point 60`));
    expectOk(await killer.cmd(`attack #${npc} --lethal`));
    const heard = await fightUntil(killer, 'fight strike', 20, (h) => /dies|is slain|put to death|lifeless|dead/.test(h));
    expect(heard, 'the stand-in died').toMatch(/dies|is slain|put to death|lifeless|dead/);
    // The coup is a deferred stroke; give it its beat.
    await killer.listen(4_000);
    expect(await told(killer, /did not care who saw/)).toMatch(/did not care who saw/);
  }, 600_000);
});

suite('tropes — a word given on the board', () => {
  let boss: Session;
  let breaker: Session;
  let keeper: Session;
  const bossHandle = uniqueHandle('tboss');
  const keeperHandle = uniqueHandle('tkeep');

  async function boardIds(s: Session): Promise<Set<string>> {
    return new Set([...(await s.prose('job')).matchAll(/\[([0-9a-zA-Z_-]{6,10})\]/g)].map((m) => m[1]!));
  }

  /** Post a gig to deliver THIS notebook (the gig names the poster's own thing); left on the plaza floor. */
  async function post(): Promise<{ id: string; book: string }> {
    const book = await hand(boss, NOTEBOOK);
    const before = await boardIds(boss);
    expectOk(await boss.cmd(`job post deliver #${book} to ${APPROACH} for 10`));
    const mine = [...(await boardIds(boss))].filter((id) => !before.has(id));
    expect(mine.length, 'exactly one new gig').toBe(1);
    expectOk(await boss.cmd(`drop #${book}`));
    return { id: mine[0]!, book };
  }

  beforeAll(async () => {
    await fundedAccount(bossHandle, 100, 'tropes drive: the board');
    await fundedAccount(keeperHandle, 1, 'tropes drive: the board');
    boss = await Session.open(bossHandle, { startLocation: PLAZA });
    breaker = await standIn(PLAZA, 'tbreak');
    keeper = await Session.open(keeperHandle, { startLocation: PLAZA });
  }, 420_000);

  afterAll(() => {
    boss?.close();
    breaker?.close();
    keeper?.close();
  });

  it('step 7 — claiming a gig and walking away from it is *The Broken Promise*', async () => {
    const { id } = await post();
    expectOk(await breaker.cmd(`job claim ${id}`));
    expect(await chronicle(breaker)).not.toMatch(/and broke it/);
    expectOk(await breaker.cmd(`job abandon ${id}`));
    expect(await told(breaker, /gave their word to .*, and broke it/)).toMatch(/gave their word to .*, and broke it/);
  }, 300_000);

  it('step 7 — claiming one and seeing it through is *The Word Kept*', async () => {
    const { id, book } = await post();
    expectOk(await keeper.cmd(`job claim ${id}`));
    expectOk(await keeper.cmd(`get #${book}`));
    expectOk(await keeper.cmd(EXITS.plaza.approach));
    expectOk(await keeper.cmd(`drop #${book}`));
    expectOk(await keeper.cmd('job fulfill'));
    expectOk(await keeper.cmd(EXITS.approach.plaza));
    await keeper.drainProse();
    expectOk(await keeper.cmd(`job complete ${id}`));
    expect(await told(keeper, /gave their word to .*, and kept it/)).toMatch(/gave their word to .*, and kept it/);
  }, 300_000);
});

suite('tropes — the record an exercise is read from', () => {
  let tier: Session;

  beforeAll(async () => {
    tier = await standIn(HALL, 'tknot');
  }, 120_000);

  afterAll(() => tier?.close());

  it('step 10 — a knot is credited to ropework from the knot\'s own row', async () => {
    const before = (await (await tier.cmd('competence')).said()).toLowerCase();
    expect(before).not.toMatch(/ropework/);
    const rope = await hand(tier, ROPE);
    const chair = (await tier.query('chair', { fields: 'ref' }))[0] as { stuffId?: string } | undefined;
    expect(chair?.stuffId, `a chair in the hall (${CHAIR})`).toBeTruthy();
    expectOk(await tier.cmd(`tie #${rope} to #${chair!.stuffId} with bowline`));
    // The exercise row is written as the act ends; let its save land.
    await tier.drainProse();
    await tier.listen(500);
    expect((await (await tier.cmd('competence')).said()).toLowerCase()).toMatch(/ropework/);
  }, 180_000);
});

suite('tropes — work and care, with a kit and a body', () => {
  const SYRINGE = '/trade/medicine/thing/syringe';
  const BAG = '/trade/medicine/thing/blood-bag';
  const SUTURE_KIT = '/trade/medicine/thing/suture-kit';
  let walker: Session;
  let nurse: Session;
  let stranger: Session;

  beforeAll(async () => {
    walker = await standIn(PLAZA, 'twalk');
    nurse = await standIn(PLAZA, 'tnurse');
    stranger = await standIn(PLAZA, 'tstrange', { wizard: true });
    await hand(walker, SYRINGE);
    await hand(walker, BAG);
    // Novice nursing: a stitch is refused to the untrained.
    for (let i = 0; i < 8; i++) await nurse.cmd('practice nursing hard success');
    await hand(nurse, SUTURE_KIT);
  }, 420_000);

  afterAll(() => {
    walker?.close();
    nurse?.close();
    stranger?.close();
  });

  it('step 9 — starting a draw and walking out on it is *Walking Off the Job*', async () => {
    const drawn = (await (await walker.cmd('bleed into bag')).said()).toLowerCase();
    expect(drawn, `bleed said: ${drawn}`).toMatch(/begin|drawing|steady|blood/);
    expectOk(await walker.cmd(EXITS.plaza.approach));
    expect(await told(walker, /left a piece of work unfinished/)).toMatch(/left a piece of work unfinished/);
  }, 180_000);

  it('step 11 — stitching a stranger\'s wound is *Tending the Stranger*', async () => {
    const id = (await nameOf(stranger)).slice(1);
    // Staged: the stranger arrives cut.
    expectOk(await stranger.cmd(`testharness body-wound #${id} body.torso edge 40`));
    const stitched = (await (await nurse.cmd(`suture #${id}`)).said()).toLowerCase();
    expect(stitched, `suture said: ${stitched}`).toMatch(/stitch/);
    expect(await told(nurse, /tended .*, a stranger to them/)).toMatch(/tended .*, a stranger to them/);
  }, 180_000);
});

suite('tropes — a kept animal', () => {
  let petter: Session;

  beforeAll(async () => {
    petter = await standIn(PLAZA, 'tpet');
  }, 120_000);

  afterAll(() => petter?.close());

  it('step 12 — petting a cat that knows you is *Pet the Dog*, told once however often', async () => {
    const me = ((await petter.query('me', { fields: 'ref' }))[0] as { stuffId: string }).stuffId;
    // Staged: the cat already trusts this person (the bond is regard × handling).
    await stage(CAT, 'setHandling', 1);
    await stage(CAT, 'setRegard', { $stuff: me }, 90);
    for (let i = 0; i < 5; i++) expectOk(await petter.cmd('pet cat'));
    await told(petter, /was kind to/);
    // …and only once: give any second telling its time to land before counting.
    await petter.listen(2_000);
    expect((await chronicle(petter)).match(/was kind to/g) ?? []).toHaveLength(1);
  }, 180_000);
});

suite('tropes — a restart loses nothing', () => {
  it('step 17 — after a restart the telling is still there, and a fresh matcher still reads', async () => {
    const before = gifts(await chronicle(giver));
    giver.close();
    receiver.close();
    lender.close();
    await restartWorld();
    giver = await Session.open(handles.giver, { startLocation: BANK });
    receiver = await Session.open(handles.receiver, { startLocation: BANK });
    lender = await Session.open(handles.lender, { startLocation: BANK });
    receiverName = await nameOf(receiver);
    expect(gifts(await chronicle(giver))).toBe(before);
    expectOk(await giver.cmd(`pay ${receiverName} 5`));
    expect(gifts(await told(giver, GIFT, before + 1))).toBe(before + 1);
  }, 1_200_000);
});
