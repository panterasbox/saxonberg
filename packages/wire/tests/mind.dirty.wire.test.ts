/**
 * ⭐⭐ The mind drive — the exit criterion for the mind build (its blocking
 * drive: the requirements' eighteen steps, retired with the plan into git
 * history; the subsystem is docs/subsystems/mind.md).
 *
 * Every mind carries one meter, equanimity: fear spends it, the body slows
 * its recovery, sleep, company and a liked mouthful restore it, and it is
 * felt as a word (`unsettled · frayed · ragged`) on the BODY row. Its
 * readers: a fight's edge, magic's composure, mana's recovery, a long act's
 * stretch. A shock on a ragged mind is the break, a faint.
 *
 * ⭐ Staged, never waited for: `testharness mind <body> <word>` sets a mind,
 * `testharness pool` a body's reserve, `advanceWorldClock` the hour. No
 * step is a span (the week in the field is mind.soak.dirty.wire.test.ts).
 * Each checkpoint asserts the positive state it depends on.
 *
 * It stands in the testbed: people log in at the HALL and the SHAFT HEAD;
 * the mind fixtures (Pell, Bram the bold, Wren the shy, a hireling) and the
 * stand-in are cloned where a step needs them; the wolf is the shaft head's.
 *
 * ⚠ `.dirty.`: it frightens, feeds, tires and kills testbed people and an
 * animal, leaves trait claims on its clones, and restarts the world.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  standIn,
  declareFile,
  plain,
  expectOk,
  nourish,
  dress,
  hand,
  tire,
  stage,
  advanceWorldClock,
  restartWorld,
  HALL,
  SHAFT_HEAD,
  TESTBED,
  BED,
} from '../src/harness';

export const DIRTY_REASON =
  'frightens, feeds, tires and kills testbed people and an animal, leaves trait claims ' +
  'and drink tolerance on its characters, and restarts the world; a re-run finds them as it left them';

declareFile({
  file: 'mind.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'generic-objects', 'species-and-names', 'base-library', 'arcana', 'trade-distilling', 'morality-commons', 'arcane-library'],
  dirtyReason: DIRTY_REASON,
});

const PLAIN = '/world/testbed/agent/mind-witness/mind-plain';
const BOLD = '/world/testbed/agent/mind-witness/mind-bold';
const SHY = '/world/testbed/agent/mind-witness/mind-shy';
const PORTER = '/world/testbed/agent/porter';
const STAND_IN = '/world/testbed/agent/stand-in';
const WOLF = '/world/testbed/agent/wolf';
const GIN = '/world/testbed/thing/dram';
const PRIMER = '/world/testbed/thing/primer';

let wiz: Session;
const opened: Session[] = [];
const log = (label: string, text: string): void => console.info(`[mind drive] ${label}: ${text.slice(0, 900)}`);
const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function say(s: Session, text: string): Promise<string> {
  return plain(await (await s.cmd(text)).said());
}

/** A wizard eval on the testbed, its value JSON-shaped. */
async function ev<T = unknown>(expr: string): Promise<T> {
  return evAs<T>(wiz, `--parcel ${TESTBED} `, expr);
}

/** An eval by `who` (a wizard), its value JSON-shaped; `scope` is its parcel flag, or '' for its own circle. */
async function evAs<T = unknown>(who: Session, scope: string, expr: string): Promise<T> {
  const r = await who.cmd(`eval ${scope}JSON.stringify(${expr})`);
  let said = (await r.said()).trim();
  const VALUE = /^\S+: ("(?:[^"\\]|\\.)*")\s*$/m;
  for (let i = 0; i < 8 && !VALUE.test(said) && !/\berror:|sandbox boundary denied/i.test(said); i++) {
    said += `\n${await who.listen(1_000)}`;
  }
  expect(said, `eval threw: ${expr}`).not.toMatch(/\berror:|sandbox boundary denied/i);
  const m = VALUE.exec(said);
  expect(m, `eval answered no value: ${said.slice(-400)}`).toBeTruthy();
  return JSON.parse(JSON.parse(m![1]!) as string) as T;
}

interface Mind { pct: number; band: string; edge: number; mana: number; stretch: number; fainted: boolean }

/** The mind as `testharness body` reports it — the wizard's read, never the player's. */
async function mindOf(handle: string): Promise<Mind | null> {
  const out = plain(await (await wiz.cmd(`testharness body ${handle}`)).said()).replace(/&quot;/g, '"');
  const m = /"mind":(\{[^}]*\}|null)/.exec(out);
  expect(m, `no mind in the body report: ${out.slice(0, 300)}`).toBeTruthy();
  return JSON.parse(m![1]!) as Mind | null;
}

/** Stage a mind's word (`testharness mind`). */
async function stageMind(handle: string, level: string): Promise<void> {
  const out = await say(wiz, `testharness mind ${handle} ${level}`);
  expect(out, out).toMatch(/mind —/);
}

/** Clone a fixture into the wizard's room and answer its `#id`. */
async function cloneHere(path: string): Promise<string> {
  const before = await ev<string[]>(`StuffApi.findAllByTemplatePath('${path}').map((s) => s.stuffId)`);
  expectOk(await wiz.cmd(`clone ${path} --here`));
  const after = await ev<string[]>(`StuffApi.findAllByTemplatePath('${path}').map((s) => s.stuffId)`);
  const fresh = after.find((id) => !before.includes(id));
  expect(fresh, `clone of ${path} made nothing`).toBeTruthy();
  return `#${fresh}`;
}

/** Move the wizard to a place (staging). */
async function wizTo(place: string): Promise<void> {
  await say(wiz, `goto ${place}`);
}

/** Open a fresh player at a place. */
async function player(prefix: string, where: string): Promise<Session> {
  const s = await Session.open(`wire-mind-${prefix}-${Date.now().toString(36)}`, { startLocation: where });
  opened.push(s);
  await s.drainProse();
  return s;
}

/** A body's runtime id, from the wizard's body report. */
async function idOfPlayer(handle: string): Promise<string> {
  const out = plain(await (await wiz.cmd(`testharness body ${handle}`)).said()).replace(/&quot;/g, '"');
  const m = /"id":"([^"]+)"/.exec(out);
  expect(m, `no id in the body report: ${out.slice(0, 200)}`).toBeTruthy();
  return m![1]!;
}

/** An opened bottle of gin in the wizard's room — `#<id>` (the testbed's dram). */
async function openBottle(): Promise<string> {
  return cloneHere(GIN);
}

/** What `s` hears within `ms`. */
const hear = (s: Session, ms = 2_500): Promise<string> => s.listen(ms, { sinceDrain: true }).then(plain);

beforeAll(async () => {
  wiz = await standIn(HALL, 'mind-wiz', { wizard: true, committees: [TESTBED] });
  opened.push(wiz);
  await wiz.drainProse();
  expectOk(await wiz.cmd('settings set eval.timeoutMs 60000'));
}, 120_000);

afterAll(async () => {
  for (const s of opened) if (s.isOpen()) s.close();
});

suite('mind — one meter on every mind', () => {
  let ada: Session;

  it('1 · a fresh person is steady: no word on the BODY row', async () => {
    ada = await player('ada', HALL);
    const m = await mindOf(ada.handle);
    expect(m?.band).toBe('steady');
    expect(m?.pct).toBe(100);
    const card = JSON.stringify(ada.connectionClientState() ?? {});
    expect(card).not.toMatch(/"mind":"(unsettled|frayed|ragged)"/);
  });

  it('2 · a fright unsettles, spoken once; a bold twin given the same fright stays steady', async () => {
    await ada.drainProse();
    // A wound of fright size (severity 0.2–0.5) — read back from the report.
    const out = await say(wiz, `testharness body-wound ${ada.handle} body.arm.left edge 1.2`);
    log('wound', out);
    const heard = await hear(ada, 3_000);
    log('ada heard', heard);
    const m = await mindOf(ada.handle);
    expect(m?.band, `ada after a wound: ${JSON.stringify(m)}`).toBe('unsettled');
    expect(heard.match(/You feel unsettled\./g)?.length ?? 0).toBe(1);
    // A wounded body bleeds; signed out it is frozen — so her death cannot
    // shock the hall in a later step.
    ada.close();

    await wizTo(SHAFT_HEAD);
    const pell = await cloneHere(PLAIN);
    const bram = await cloneHere(BOLD);
    for (const who of [pell, bram]) await say(wiz, `eval --parcel ${TESTBED} StuffApi.findById('${who.slice(1)}').jolt('fright', 'staged')`);
    await pause(1_500);
    const p = await mindOf(pell);
    const b = await mindOf(bram);
    log('pell / bram', `${JSON.stringify(p)} / ${JSON.stringify(b)}`);
    expect(p?.band).toBe('unsettled');
    expect(b?.band).toBe('steady');
    expect(b!.pct).toBeGreaterThan(p!.pct);
  });

  it('3 · the body slows recovery: fed and rested lifts within the hour; hungry and weary does not', async () => {
    // ⭐ Dressed, and held at a room's 295 K settled before the bodies arrive
    // (W10b; the one-clock step 3 precedent). The testbed hall's doors stand
    // open on a 268 K winter plaza, where a body shivers even in a winter
    // coat — and seated at 293 K in that coat it still shivers by a few watts
    // (need 87 W against 84 usable). Either way the cold feed's drag (×0.75,
    // read since sanitation W0 brings the heat budget current before the
    // hour's slices) — not the meal — would decide what this step reads.
    expect(await say(wiz, 'testharness air-pin 295')).toMatch(/held at 295 K/);
    try {
      await advanceWorldClock('2 hours');
      const fed = await player('fed', HALL);
      const lean = await player('lean', HALL);
      for (const s of [fed, lean]) await dress(s);
      await nourish(fed);
      for (const s of [fed, lean]) {
        await say(s, 'sit');
        await stageMind(s.handle, '68');
      }
      await say(wiz, `testharness pool ${lean.handle} satiation 10`);
      await say(wiz, `testharness pool ${lean.handle} sleep 30`);
      await fed.drainProse();
      await advanceWorldClock('1 hour');
      await nourish(fed);
      const f = await mindOf(fed.handle);
      const l = await mindOf(lean.handle);
      log('fed / lean', `${JSON.stringify(f)} / ${JSON.stringify(l)}`);
      expect(f?.band).toBe('steady');
      expect(l?.band).toBe('unsettled');
      expect(await hear(fed, 3_000)).toMatch(/You feel steady again\./);
    } finally {
      await say(wiz, 'testharness air-unpin');
    }
  }, 420_000);

  it('4, 5 · company — a two-way exchange — restores, less for the shy', async () => {
    await wizTo(HALL);
    const pell = await cloneHere(PLAIN);
    const wren = await cloneHere(SHY);
    for (const h of [pell, wren]) await stageMind(h, '37');
    log('pell staged', JSON.stringify(await mindOf(pell)));
    const talker = await player('talk', HALL);
    log('pell after the talker arrives', JSON.stringify(await mindOf(pell)));
    // One-way first: the talker speaks, the hands only listen — no company yet.
    await say(talker, "say Long day, isn't it.");
    await advanceWorldClock('15 minutes');
    const p0 = await mindOf(pell);
    log('pell after one-way', JSON.stringify(p0));
    // Now they answer: an exchange.
    for (const h of [pell, wren]) await say(wiz, `force ${h} say It is.`);
    await pause(1_000);
    await advanceWorldClock('30 minutes');
    const p = await mindOf(pell);
    const w = await mindOf(wren);
    log('pell / wren', `${JSON.stringify(p)} / ${JSON.stringify(w)}`);
    expect(p!.pct).toBeGreaterThan(w!.pct);
    expect(w!.pct).toBeGreaterThan(p0!.pct - 1);
  });

  it('6 · a long act begun frayed takes longer, and says so; at steady it takes its own time', async () => {
    await wizTo(HALL);
    const reader = await player('reader', HALL);
    const calm = await player('calm', HALL);
    await stageMind(reader.handle, 'frayed');
    const said: string[] = [];
    for (const s of [reader, calm]) {
      const book = await cloneHere(PRIMER);
      expectOk(await s.cmd(`get ${book}`));
      await s.drainProse();
      const r = await s.cmd(`study ${book}`);
      expectOk(r);
      said.push(plain(await r.said()));
      log(`study ${s.handle}`, said[said.length - 1]!);
    }
    expect(said[0]).toMatch(/You can't settle to it; this will take longer\./);
    expect(said[1]).not.toMatch(/can't settle/);
    expect((await mindOf(reader.handle))?.stretch).toBe(1.5);
    expect((await mindOf(calm.handle))?.stretch).toBe(1);
  });

  it('7 · the edge dulls: a frayed fighter reads a lower edge than a matched steady one', async () => {
    const a = await player('fa', HALL);
    const b = await player('fb', HALL);
    await stageMind(a.handle, 'frayed');
    expect((await mindOf(a.handle))?.edge).toBeCloseTo(0.85);
    expect((await mindOf(b.handle))?.edge).toBe(1);
  });

  it('8 · magic: a ragged mind reads half the mana recovery and a weaker composure', async () => {
    const c = await player('cast', HALL);
    await stageMind(c.handle, 'ragged');
    const m = await mindOf(c.handle);
    expect(m?.mana).toBe(0.5);
    expect(m?.edge).toBeCloseTo(0.7);
  });

  it('9 · the break: ragged, a player, a Cast and a hireling faint at a death; the room sees it; they come round ragged; a steady witness only frays', async () => {
    // The Cast NPC is the testbed's porter, Hobb — the step stands wherever he is.
    const where = await ev<string>(`StuffApi.findByTemplatePath('${PORTER}').getContainer()?.getTemplatePath() ?? ''`);
    log('hobb stands in', where);
    expect(where).not.toBe('');
    await wizTo(where);
    const pl = await player('faint', where);
    // The Cast NPC is the testbed's rostered porter, Hobb, who stands here —
    // woken and rested first (a sleeper takes no fright).
    await tire(PORTER, 100);
    const pell = `#${await ev<string>(`StuffApi.findByTemplatePath('${PORTER}').stuffId`)}`;
    log('wake hobb', await say(pl, 'wake hobb'));
    await say(wiz, `force ${pell} wake`);
    log('hobb is', await ev<string>(`StuffApi.findByTemplatePath('${PORTER}').getConsciousness()`));
    const hire = await cloneHere(PLAIN);
    const extra = await cloneHere(STAND_IN);
    const victim = await cloneHere(STAND_IN);
    const witness = await player('witness', where);
    for (const h of [pl.handle, pell, hire]) await stageMind(h, 'ragged');
    await witness.drainProse();
    await pl.drainProse();
    await say(wiz, `testharness body-kill ${victim}`);
    await pause(2_000);
    const plHeard = await hear(pl, 2_000);
    const room = await hear(witness, 1_000);
    log('fainter heard', plHeard);
    log('room', room);
    log('the three', JSON.stringify([await mindOf(pl.handle), await mindOf(pell), await mindOf(hire)]));
    expect(plHeard).toMatch(/Your nerve goes\./);
    // The faint is under a minute of GAME time — seconds of wire time — so the
    // room's lines are the record: the player, the porter and the hand drop.
    expect((room.match(/drops? to the floor/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(await mindOf(extra)).toBeNull();
    const w = await mindOf(witness.handle);
    expect(w?.fainted).toBe(false);
    expect(['unsettled', 'frayed']).toContain(w?.band);
    await advanceWorldClock('1 minute');
    await pause(2_000);
    expect(plHeard + (await hear(pl, 2_000))).toMatch(/You come round on the floor, shaking\./);
    for (const h of [pl.handle, pell, hire]) {
      const m = await mindOf(h);
      expect(m?.fainted, h).toBe(false);
      expect(m?.band, h).toBe('ragged');
    }
  });

  it('10 · the break never fires while dying, and does not kill', async () => {
    await wizTo(SHAFT_HEAD);
    const d = await player('dying', SHAFT_HEAD);
    await stageMind(d.handle, 'ragged');
    const dId = await idOfPlayer(d.handle);
    await ev(`(StuffApi.findById('${dId}').beginDying('drive', 600), true)`);
    expect(await ev<boolean>(`StuffApi.findById('${dId}').isDying()`)).toBe(true);
    const victim = await cloneHere(STAND_IN);
    await say(wiz, `testharness body-kill ${victim}`);
    await pause(2_000);
    const m = await mindOf(d.handle);
    log('dying', JSON.stringify(m));
    expect(m?.fainted ?? false).toBe(false);
    d.close();
  });

  it('11, 12 · a drink lifts the word now; a tolerant drinker gets less', async () => {
    await wizTo(HALL);
    const sober = await player('gin', HALL);
    const old = await player('old', HALL);
    for (const s of [sober, old]) await stageMind(s.handle, '40');
    await say(wiz, `testharness pool ${old.handle} alcohol-tolerance 80`);
    await sober.drainProse();
    const g1 = await openBottle();
    const g2 = await openBottle();
    log('drink', await say(sober, `drink ${g1} --amount 50ml`));
    await say(old, `drink ${g2} --amount 50ml`);
    const heard = await hear(sober, 2_000);
    log('drinker heard', heard);
    expect(heard).toMatch(/takes the edge off/);
    const a = await mindOf(sober.handle);
    const b = await mindOf(old.handle);
    expect(a!.pct).toBeGreaterThan(b!.pct);
    expect(b!.pct).toBeGreaterThanOrEqual(40);
  });

  it('11 · a night slept drunk restores less, with the line', async () => {
    await wizTo(HALL);
    const drunk = await player('drunk', HALL);
    const dry = await player('dry', HALL);
    for (const s of [drunk, dry]) await stageMind(s.handle, '20');
    for (let i = 0; i < 2; i++) log('drunk drinks', await say(drunk, `drink ${await openBottle()} --amount 50ml`));
    // ⭐ Both go to bed with nothing to wake them (sanitation W10): the gin's
    // water would wake the drinker at *need to go now* mid-night (D44), and
    // this step measures the night, not the bladder. The gin is absorbed over
    // game minutes (the digestion buffer), so its water reaches the bladder
    // first; then both are emptied.
    await advanceWorldClock('30 minutes');
    for (const s of [drunk, dry]) {
      const id = await idOfPlayer(s.handle);
      await stage(`#${id}`, 'setBladderL', 0);
      await stage(`#${id}`, 'setBowelKg', 0);
    }
    for (const s of [drunk, dry]) {
      await say(s, 'lie');
      await say(s, 'sleep');
    }
    await advanceWorldClock('3 hours');
    for (const s of [drunk, dry]) await say(s, 'wake');
    const heard = await hear(drunk, 2_000);
    const a = await mindOf(drunk.handle);
    const b = await mindOf(dry.handle);
    log('drunk / dry', `${JSON.stringify(a)} / ${JSON.stringify(b)} ${heard}`);
    expect(b!.pct).toBeGreaterThan(a!.pct);
    expect(heard).toMatch(/did you less good than it should have/);
  });

  it('13 · against the grain, with the moral pack: the telling, then the word moves', async () => {
    await wizTo(HALL);
    const miser = await player('miser', HALL);
    const friend = await player('friend', HALL);
    const lean = await say(wiz, `testharness trait ${miser.handle} generosity -70`);
    log('lean', lean);
    expect(lean).toMatch(/entrenched/);
    const me = await friend.query('me', { fields: 'ref' });
    const friendId = `#${String((me[0] as { stuffId?: unknown } | undefined)?.stuffId ?? '')}`;
    const lamp = await hand(miser, '/world/testbed/thing/lamp');
    await miser.drainProse();
    expectOk(await miser.cmd(`give #${lamp} to ${friendId}`));
    let heard = '';
    for (let i = 0; i < 10 && !/You feel unsettled\./.test(heard); i++) heard += await hear(miser, 1_000);
    log('miser heard', heard);
    expect(heard).toMatch(/asked nothing back/);
    expect(heard).toMatch(/You feel unsettled\./);
    expect(heard).not.toMatch(/heart is hammering/);
    expect((await mindOf(miser.handle))?.band).toBe('unsettled');
  });

  it('15 · the circle: a fright there does not follow you out', async () => {
    const DORM = '/stuff/place/room/bedroom';
    // A wizard, so it can name its own circle body from inside (`eval`'s
    // `this`, run in its own circle) — an MQL `me` from inside a circle trips #219.
    const c = await Session.open(`wire-mind-circle-${Date.now().toString(36)}`, { startLocation: DORM, wizard: true });
    opened.push(c);
    await c.drainProse();
    // The person's own body, before the crossing parks it.
    const fieldId = await idOfPlayer(c.handle);
    const crossed = await c.cmd('go wardrobe');
    expect(crossed.status, `the crossing: ${JSON.stringify(crossed.notes)}`).toBe('ok');
    // The circle body is the one the player now plays — named by its id (a
    // handle names the person's own body).
    const circleId = await evAs<string>(c, '', 'this.stuffId');
    log('the circle body', circleId);
    expect(circleId).not.toBe('');
    expect(circleId).not.toBe(fieldId);
    // The fright inside, staged from inside: the field-scoped harness may not
    // reach a circle body (the boundary), but the circle's own eval may.
    await evAs(c, '', `(this.joltSoon('shock', 'staged'), true)`);
    await pause(1_500);
    const inside = await evAs<number>(c, '', 'this.equanimityLevelPct()');
    log('inside the circle', String(inside));
    expect(inside).toBeLessThan(100);
    // The person's own body waits outside, parked, untouched by what happened
    // to the circle body (the exit discards the circle's copy; its allowlist is
    // pinned by a unit test). Walking out is #219.
    const field = (await mindOf(`#${fieldId}`))?.pct ?? null;
    log('the body outside', String(field));
    expect(field).toBe(100);
    c.close();
  });

  it('14 · the shade keeps the word, recovers on its own, and keeps it across a disconnect', async () => {
    await wizTo(HALL);
    const sh = await player('shade', HALL);
    await stageMind(sh.handle, 'frayed');
    await say(wiz, `testharness body-kill ${sh.handle}`);
    await pause(3_000);
    const handle = sh.handle;
    const m0 = await mindOf(handle);
    log('shade', JSON.stringify(m0));
    expect(m0?.band).toBe('frayed');
    sh.close();
    await pause(2_000);
    const back = await Session.open(handle, { startLocation: HALL });
    opened.push(back);
    const m1 = await mindOf(handle);
    log('shade after a disconnect', JSON.stringify(m1));
    expect(m1?.band).toBe('frayed');
  });

  it('16 · an animal: a frightened wolf fights at a lower edge, and never faints', async () => {
    await wizTo(SHAFT_HEAD);
    const wolf = await ev<string>(`StuffApi.findByTemplatePath('${WOLF}').stuffId`);
    // ⭐ Brought current first (W10b): the wolf is read by nobody between the
    // drive's clock jumps, so a stage over a stale stamp was recovered away by
    // the read that followed it (step 3's settling hours tipped it).
    await mindOf(`#${wolf}`);
    await stageMind(`#${wolf}`, 'ragged');
    const m = await mindOf(`#${wolf}`);
    expect(m?.edge).toBeCloseTo(0.7);
    const victim = await cloneHere(STAND_IN);
    await say(wiz, `testharness body-kill ${victim}`);
    await pause(2_000);
    expect((await mindOf(`#${wolf}`))?.fainted).toBe(false);
    await stageMind(`#${wolf}`, 'steady');
  });

  it('17 · logout is a night: a bed restores more than the ground', async () => {
    const bedH = `wire-mind-bed-${Date.now().toString(36)}`;
    const groundH = `wire-mind-ground-${Date.now().toString(36)}`;
    const inBed = await Session.open(bedH, { startLocation: HALL });
    const onGround = await Session.open(groundH, { startLocation: SHAFT_HEAD });
    opened.push(inBed, onGround);
    await say(inBed, `lie ${BED.split('/').pop()}`);
    await say(onGround, 'lie');
    for (const s of [inBed, onGround]) await stageMind(s.handle, '5');
    inBed.close();
    onGround.close();
    await pause(3_000);
    await advanceWorldClock('2 hours');
    const a = await Session.open(bedH, { startLocation: HALL });
    const b = await Session.open(groundH, { startLocation: SHAFT_HEAD });
    opened.push(a, b);
    const ma = await mindOf(bedH);
    const mb = await mindOf(groundH);
    log('bed / ground', `${JSON.stringify(ma)} / ${JSON.stringify(mb)}`);
    expect(ma?.band).toBe('steady');
    expect(ma!.pct).toBeGreaterThan(mb!.pct);
  });

  it('18 · a restart keeps it', async () => {
    const h = `wire-mind-restart-${Date.now().toString(36)}`;
    const s = await Session.open(h, { startLocation: HALL });
    await stageMind(s.handle, 'frayed');
    s.close();
    await pause(2_000);
    await restartWorld();
    wiz = await standIn(HALL, 'mind-wiz2', { wizard: true, committees: [TESTBED] });
    opened.push(wiz);
    const back = await Session.open(h, { startLocation: HALL });
    opened.push(back);
    const m = await mindOf(h);
    log('after restart', JSON.stringify(m));
    // The clock does not run while the world is down, so a restart costs no
    // time: the level comes back as it was.
    expect(m?.band).toBe('frayed');
  }, 900_000);
});
