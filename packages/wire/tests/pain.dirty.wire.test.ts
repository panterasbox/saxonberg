/**
 * ⭐⭐ The pain drive — the exit criterion for the pain build.
 *
 * Tests build state; this USES it. Pain is a derived read (nothing stored):
 * a wound or a hurting condition, through the nerves, under relief. The
 * body TELLS you (the BODY row's word and a cue naming the place); others
 * SEE it (a wince, a medic's placement); a painkiller dulls both; a
 * conscious patient on the table is eased by it. Every step that reads
 * "no pain" also checks the body is conscious — an unconscious body reads
 * none, which would pass for the wrong reason.
 *
 * ⭐ It stands in the scaffold (`/world/testbed`, docs/testing.md § The
 * scaffold) and stages what it consumes: the passage trap is re-armed, the
 * wounds are staged through their channel's own fold, the tea is brewed
 * from a handed pot and bark. The content consumers the requirements name
 * — the Delve's step-dart, the infirmary garden — are the browser walk's
 * (`e2e/tests/pain-walk.spec.ts`), where a player meets them.
 *
 * ⚠ `.dirty.`: it leaves wounded test characters behind (purged by the
 * runner) and lights the shop hearth.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  expectOkOr,
  hand,
  stage,
  restartWorld,
  isOwnedTestWorld,
  BANK,
  SHOP,
  CELLAR,
  PASSAGE,
  TRAP,
  EXITS,
} from '../src/harness';

export const DIRTY_REASON =
  'leaves wounded, dosed test characters (the runner purges them) and lights ' +
  'the shop hearth; a re-run stages its own trap and fire';

declareFile({
  file: 'pain.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'trade-medicine', 'species-and-names'],
  dirtyReason: DIRTY_REASON,
});

/** A lit room to be seen in (the bank's lamp). */
const WARD = BANK;
const ANALGESIA = '/platform/idea/Condition/metabolism/analgesia';
const ALCOHOL = '/platform/idea/Condition/metabolism/alcohol';
const VENOM = '/platform/idea/Condition/metabolism/venom';
const SPLINT = '/trade/medicine/thing/splint';
const POT = '/trade/medicine/thing/steeping-pot';
const BARK = '/trade/medicine/thing/willow-bark';
const KIT = '/trade/medicine/thing/surgical-kit';

let wiz: Session;
const opened: Session[] = [];

async function open(tag: string, where: string): Promise<Session> {
  const s = await Session.open(uniqueHandle(tag), { startLocation: where });
  opened.push(s);
  await s.drainProse();
  return s;
}

/** The BODY row's pain word, or `null` when the row carries none. */
async function painWord(s: Session): Promise<string | null> {
  const rows = await s.query('me', { fields: ['bodyState'] });
  const b = (rows[0] as { bodyState?: { pain?: string } } | undefined)?.bodyState;
  return b?.pain ?? null;
}

/** A command's prose, plus whatever the body said just after it (the cue
 * rides the alarm, a beat behind the command's own narration). */
async function doAndHear(s: Session, text: string, ms = 1500): Promise<string> {
  // ⚠ What the body said since this session's last command first: a cue
  // booked by someone else's act (a wizard's staging, a clock jump) lands
  // between commands, and `cmd` clears the buffer when it starts.
  const pending = await s.listen(ms, { sinceDrain: true });
  const said = plain(await (await s.cmd(text)).said());
  if (pending) return `${pending}\n${said}\n${await s.listen(ms, { sinceDrain: true })}`;
  const after = await s.listen(ms, { sinceDrain: true });
  return `${said}\n${after}`;
}

/** What the wizard's body read says about `who` (JSON, best effort). */
async function bodyOf(who: Session): Promise<string> {
  return plain(await (await wiz.cmd(`testharness body ${who.handle}`)).said())
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');
}

/** A body named for another viewer: `#<id>` (a handle is not a name others see). */
async function ref(s: Session): Promise<string> {
  const rows = await s.query('me', { fields: ['bodyState'] });
  return `#${String((rows[0] as { stuffId?: string } | undefined)?.stuffId ?? '')}`;
}

async function conscious(s: Session): Promise<void> {
  const a = plain(await (await s.cmd('assess')).said()).toLowerCase();
  expect(a, `${s.handle} should be conscious: ${a}`).not.toMatch(/unconscious|you are dying|is dying/);
}

async function wound(who: Session, part: string, channel: string, magnitude: number): Promise<string> {
  const r = await wiz.cmd(`testharness body-wound ${who.handle} ${part} ${channel} ${magnitude}`);
  return plain(await r.said());
}

async function afflict(who: Session, path: string, stage?: number): Promise<string> {
  const r = await wiz.cmd(`testharness afflict ${who.handle} ${path}${stage === undefined ? '' : ` ${stage}`}`);
  return plain(await r.said());
}

const log = (label: string, text: string): void => console.info(`[pain drive] ${label}: ${text.slice(0, 900)}`);

beforeAll(async () => {
  wiz = await Session.open('founder', { startLocation: WARD, wizard: true });
  opened.push(wiz);
  await wiz.drainProse();
}, 300_000);

afterAll(() => {
  for (const s of opened) s.close();
});

suite('pain — the body tells you, others see it, relief dulls it', () => {
  let walker: Session; // the dart
  let patient: Session; // the rupture
  let medic: Session; // competent in medicine
  let onlooker: Session; // untrained

  it('1 · ⭐⭐ a trap hurts, in the dark — the BODY row gains a word and the cue names a foot', async () => {
    await stage(TRAP, 'setHazardState', 'armed');
    walker = await open('paintrap', CELLAR);
    await walker.cmd('remove boots');
    expect(await painWord(walker), 'whole, the row says nothing').toBeNull();
    const heard = await doAndHear(walker, `go ${EXITS.cellar.passage}`);
    log('step 1 heard', heard);
    log('step 1 body', await bodyOf(walker));
    await conscious(walker);
    expect(await painWord(walker), 'the row carries a pain word').not.toBeNull();
    expect(heard, 'the cue names the foot').toMatch(/Your (left|right) foot is (sore|hurting|agony)\./);
  }, 120_000);

  it('2 · in the dark the body still says it (the row and the cue need no light)', async () => {
    const look = plain(await (await walker.cmd('look')).said()).toLowerCase();
    log('step 2 look', look);
    expect(look, 'the passage is dark').toMatch(/dark|cannot see|can't see/);
    expect(await painWord(walker)).not.toBeNull();
  }, 60_000);

  it('3 · ⭐ look at yourself — the hurt, how it hurts, and where', async () => {
    const me = plain(await (await walker.cmd('look me')).said());
    log('step 3 look me', me);
    expect(me).toMatch(/You feel a stinging pain in your (left|right) foot\./);
  }, 60_000);

  it('4 · ⭐⭐ an injury inside — hurts deep in the torso, named as a region', async () => {
    // ⚠ Staged as a deep BRUISE of the liver: a blow to the liver itself
    // bruises it (`body-wound` on an organ), and a rupture comes only by
    // the depth ladder through a fractured torso, whose own pain would be
    // the worst hurt. A bruised liver is the case the owner named — an
    // internal injury with no obvious wound.
    patient = await open('painpt', WARD);
    medic = await open('paindoc', WARD);
    onlooker = await open('painsee', WARD);
    for (let i = 0; i < 8; i++) await medic.cmd('practice medicine hard success');
    log('step 4 wound', await wound(patient, 'body.torso.liver', 'blunt', 3));
    const heard = await patient.listen(2000, { sinceDrain: true });
    log('step 4 heard', heard);
    log('step 4 body', await bodyOf(patient));
    await conscious(patient);
    expect(await painWord(patient)).toMatch(/hurting|in agony/);
    expect(heard).toMatch(/Something deep in your torso is (hurting|agony)\./);
  }, 180_000);

  it('5 · ⭐ the wince — someone else sees real pain', async () => {
    const seen = plain(await (await onlooker.cmd(`look ${await ref(patient)}`)).said());
    log('step 5 look', seen);
    expect(seen).toMatch(/They are (wincing|in agony)\./);
  }, 60_000);

  it('6 · ⭐ the medic places it — an untrained eye the worst place, a competent one the character', async () => {
    const plainEye = plain(await (await onlooker.cmd(`assess ${await ref(patient)}`)).said());
    log('step 6 untrained', plainEye);
    expect(plainEye).toMatch(/is (in pain|in agony) — deep in the torso\./);
    const trained = plain(await (await medic.cmd(`assess ${await ref(patient)}`)).said());
    log('step 6 competent', trained);
    expect(trained).toMatch(/is (hurting|in agony) — an ache somewhere deep in the torso\./);
  }, 60_000);

  it('7 · ⭐⭐ willow tea — the pain is dulled, the wound is not', async () => {
    // The player path: a pot of water and the willow's bark, steeped, and a
    // dose taken from it. ⚠ DRINKING the pot reaches no band (a finding for
    // clinical-medicine: a drink's dose is divided by body mass) — `dose`
    // is the remedy's verb.
    const before = plain(await (await medic.cmd(`assess ${await ref(patient)}`)).said());
    await hand(patient, POT);
    await hand(patient, BARK);
    const steep = plain(await (await patient.cmd('steep bark in pot')).said());
    const ready = await patient.listen(15_000);
    const dose = plain(await (await patient.cmd('dose me with pot')).said());
    log('step 7 brew', `${steep} || ${ready} || ${dose}`);
    expect(dose, 'the dose is taken').toMatch(/dose of analgesia/i);
    const heard = await doAndHear(patient, 'assess');
    log('step 7 heard', heard);
    await conscious(patient);
    expect(heard).toMatch(/The pain is dulled\./);
    // Sore, or nothing at all: the bruise mends a little while the bark
    // steeps, and a dulled bruise near the edge reads no word.
    expect([null, 'sore']).toContain(await painWord(patient));
    const after = plain(await (await medic.cmd(`assess ${await ref(patient)}`)).said());
    expect(after, 'the bruise is still there').toMatch(/a bruise on body\.torso\.liver/);
    expect(before).toMatch(/a bruise on body\.torso\.liver/);
  }, 240_000);

  it('8 · ⭐ the mask hides the sign — no wince now, though the organ is torn', async () => {
    const seen = plain(await (await onlooker.cmd(`look ${await ref(patient)}`)).said());
    log('step 8 look', seen);
    expect(seen).not.toMatch(/wincing|in agony/);
    const plainEye = plain(await (await onlooker.cmd(`assess ${await ref(patient)}`)).said());
    expect(plainEye).not.toMatch(/in pain|in agony/);
  }, 60_000);

  it('9 · ⭐ a splint — agony down to sore', async () => {
    const c = await open('painsplint', WARD);
    // A blunt break at the threshold (1.5) — a closed fracture a splint sets
    // (F1: the compound line was 1.5 too, so none ever could; it is 2.5).
    log('step 9 wound', await wound(c, 'body.arm.left', 'blunt', 1.5));
    log('step 9 body', await bodyOf(c));
    await conscious(c);
    const was = await painWord(c);
    await hand(c, SPLINT);
    const heard = await doAndHear(c, 'splint');
    log('step 9 splint', heard);
    expect(was).toMatch(/hurting|in agony/);
    expect(await painWord(c)).toBe('sore');
  }, 120_000);

  it('10 · ⭐ frostbite — numb while frozen, burning once warmed', async () => {
    const d = await open('painfrost', SHOP);
    expectOkOr(await d.cmd('light hearth'), 'already-burning');
    log('step 10 wound', await wound(d, 'body.arm.left.hand', 'cold', 2));
    log('step 10 body', await bodyOf(d));
    await conscious(d);
    expect(await painWord(d), 'frozen: numb').toBeNull();
    const heard = await doAndHear(d, 'warm by hearth');
    log('step 10 warm', heard);
    expect(await painWord(d)).toMatch(/hurting|in agony|sore/);
    const me = plain(await (await d.cmd('look me')).said());
    expect(me).toMatch(/You feel a burning pain in your left hand\./);
  }, 120_000);

  it('11 · ⭐ nerves — a broken low spine: the foot feels nothing, the arm still does', async () => {
    const e = await open('painnerve', WARD);
    log('step 11 spine', await wound(e, 'body.torso.spine.lower', 'blunt', 4));
    log('step 11 foot', await wound(e, 'body.leg.left.foot', 'edge', 1.5));
    log('step 11 arm', await wound(e, 'body.arm.right.hand', 'edge', 1.5));
    log('step 11 body', await bodyOf(e));
    await conscious(e);
    const me = plain(await (await e.cmd('look me')).said());
    log('step 11 look me', me);
    expect(me).toMatch(/in your right hand/);
    expect(me).not.toMatch(/in your left foot/);
  }, 120_000);

  it('12 · a drink dulls it', async () => {
    const g = await open('paindrink', WARD);
    await wound(g, 'body.arm.left', 'edge', 1.5);
    const was = await painWord(g);
    // ⚠ Staged: a test world has no bar tab to run up quickly; the drink's
    // relief by band is the unit test's (Vitals.pain), this is the body path.
    log('step 12 drink', await afflict(g, ALCOHOL, 3));
    const heard = await doAndHear(g, 'assess');
    log('step 12 heard', heard);
    await conscious(g);
    expect(was).not.toBeNull();
    expect(heard).toMatch(/The pain is dulled\./);
  }, 120_000);

  it('13 · ⭐ on the table — a conscious patient is eased by relief', async () => {
    await hand(medic, KIT);
    const p1 = await open('painop1', WARD);
    const p2 = await open('painop2', WARD);
    for (const p of [p1, p2]) {
      // The same bleeding cut on both, so only the relief differs
      // (bleed-control addresses a bleed of severity 2.5 or worse).
      await wound(p, 'body.arm.left', 'edge', 3);
      await p.cmd('lie');
    }
    await afflict(p2, ANALGESIA);
    const length = async (p: Session): Promise<number> => {
      const r = await medic.cmd(`operate ${await ref(p)} for bleed-control`);
      const said = plain(await r.said());
      const started = (r.notes as Array<{ kind?: string; duration?: number }>).find((n) => n.kind === 'engagement-started');
      log(`step 13 ${p.handle}`, `${said} — ${String(started?.duration)}`);
      await medic.cmd('stop');
      return started?.duration ?? NaN;
    };
    const undulled = await length(p1);
    const dulled = await length(p2);
    expect(undulled, 'the operation began on the undulled patient').toBeGreaterThan(0);
    expect(dulled, 'the operation began on the dulled patient').toBeGreaterThan(0);
    // ×1.5 conscious and undulled; ×1.2 under willow tea's 0.6 relief.
    expect(dulled / undulled).toBeCloseTo(1.2 / 1.5, 1);
  }, 180_000);

  it('14 · a venom hurts with no place', async () => {
    const f = await open('painvenom', WARD);
    log('step 14 afflict', await afflict(f, VENOM));
    const heard = await doAndHear(f, 'assess');
    log('step 14 heard', heard);
    await conscious(f);
    expect(await painWord(f)).toMatch(/sore|hurting|in agony/);
    expect(heard).toMatch(/You (are sore|are hurting|are in agony)\.|You feel a burning ache\./);
  }, 120_000);

  it('15 · ⭐⭐ restart — the pain is still there, and the first read is silent', async () => {
    if (!isOwnedTestWorld()) return;
    // A fresh body with a wound that outlasts the restart and does not bleed
    // (the trap's walker has been bleeding since step 1).
    const r = await open('painrestart', WARD);
    log('step 15 wound', await wound(r, 'body.arm.left', 'blunt', 5));
    await doAndHear(r, 'assess');
    const handle = r.handle;
    const before = await painWord(r);
    expect(before, 'hurt before the restart').toBe('in agony');
    for (const s of opened) s.close();
    opened.length = 0;
    const stop = await restartWorld();
    expect(stop?.killed ?? false).toBe(false);
    wiz = await Session.open('founder', { startLocation: WARD, wizard: true });
    opened.push(wiz);
    const back = await Session.open(handle, { startLocation: WARD });
    opened.push(back);
    const heard = await doAndHear(back, 'assess');
    log('step 15 after restart', `${back.arrival()} || ${heard}`);
    expect(await painWord(back)).toBe(before);
    expect(heard).toMatch(/You feel a sharp, deep pain in your left arm\./);
    expect(heard, 'the first read is silent').not.toMatch(/Your left arm is/);
  // ⚠ Above the harness's boot budget (WIRE_BOOT_TIMEOUT, 900 s): a loaded
  // machine reboots slowly, and a step limit under the budget fails a boot
  // that would have come up (the sweep's drive, 2026-11-29).
  }, 1_200_000);

  it('16 · ⭐ it eases — a small wound mends and the body says so once', async () => {
    const h = await open('painease', WARD);
    await wound(h, 'body.arm.left', 'blunt', 1.4);
    const was = await painWord(h);
    log('step 16 body', await bodyOf(h));
    expectOk(await wiz.cmd('testharness clock-advance 6h'));
    const heard = await doAndHear(h, 'assess');
    log('step 16 heard', heard);
    expect(was).not.toBeNull();
    expect(heard).toMatch(/The pain has eased\./);
    expect(await painWord(h)).toBeNull();
  }, 180_000);

  it('17 · relief wears off — the word climbs back, with no new line', async () => {
    const j = await open('painwear', WARD);
    await wound(j, 'body.arm.left', 'blunt', 2); // a fracture — it does not bleed
    await afflict(j, ANALGESIA, 1);
    const during = await doAndHear(j, 'assess');
    const dulled = await painWord(j);
    expect(during).toMatch(/The pain is dulled\./);
    expectOk(await wiz.cmd('testharness clock-advance 15m'));
    const heard = await doAndHear(j, 'assess');
    log('step 17 heard', `${dulled} → ${heard}`);
    log('step 17 body', await bodyOf(j));
    await conscious(j);
    const after = await painWord(j);
    expect(heard, 'the relief has gone').not.toMatch(/The pain is dulled\./);
    expect(heard, 'no new crossing line').not.toMatch(/Your left arm is/);
    expect(dulled, 'dulled: a fracture under tea').toBe('hurting');
    expect(after, `the word climbs back: ${dulled} → ${after}`).toBe('in agony');
  }, 180_000);
});
