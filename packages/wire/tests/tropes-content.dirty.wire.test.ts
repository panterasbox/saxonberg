/**
 * ⭐⭐ The tropes drive's content half (build 1) — the steps that need the
 * world's own places: the infirmary's blood window, the ward's kit, the
 * terminal's clerk and the lounge. The scaffold half is
 * `tropes.dirty.wire.test.ts`.
 *
 * Requirements steps covered: 1 (give blood), 2 (give blood when the bank is
 * short), 13 (the clerk's courteous, rude and confessing choices), 18 (the
 * places in their own light; the bar as before). These are the steps whose
 * subject IS content — a blood window, a clerk's dialogue, the lounge — which
 * the scaffold has none of; every step that needs only a kit and a body
 * (9, 11) stands in the scaffold.
 *
 * ⚠ Step 2's shortage is the world's own: the window's vault is empty at
 * boot, so every lot is short until somebody stocks it. Step 1's "ordinary
 * week" therefore reads *The Gift of Blood* on the same gift; that it fires
 * WITHOUT *Answering the Call* when the lot is full is the matcher's unit
 * test (`where: { receiverNeed: short }`), not this drive's.
 *
 * ⚠ `.dirty.`: it draws blood into the window's bank, which the world does
 * not regenerate.
 *   WIRE_BOOT=1 WIRE_PORT=2014 pnpm -C packages/wire exec vitest run tests/tropes-content.dirty.wire.test.ts
 */
import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { Session, advanceWorldClock, declareFile, expectOk, hand, uniqueHandle, worldClockNow } from '../src/harness';

export const DIRTY_REASON = 'gives blood to the window, which nothing takes back out';

declareFile({
  file: import.meta.url,
  packs: [
    'platform',
    'test-fixtures',
    'trade-medicine',
    'panterasbox-lounge',
    'morality-commons',
    'generic-objects',
    'species-and-names',
    'base-library',
  ],
  dirtyReason: DIRTY_REASON,
});

const WARD = '/world/terminus/city/infirmary/ward';
const OFFICE = '/world/terminus/city/terminal/place/office';
/**
 * ⚠⚠ Where Tootie actually stands on shift — the Wharfside embankment, not
 * her ticket office. A pre-existing defect this drive found: the city-budget
 * Business lists the embankment as an operating location (for the works
 * keeper), and the roster's call sends its clerk there too. Reported, not
 * fixed here (employment's, not this build's); the drive talks to her where
 * she is, because the dialogue is what this step checks.
 */
const TOOTIE_ON_SHIFT = '/world/terminus/city/wharfside/bank';
const HALL = '/world/terminus/city/terminal/place/hall';
const BAR = '/world/lounge/place/bar';

const DARK = /pitch dark|too dark|can't see|cannot see a thing/i;
const SYRINGE = '/trade/medicine/thing/syringe';
const BAG = '/trade/medicine/thing/blood-bag';
const DAY = 86_400;

/** Mid-morning: Tootie and Dave are on shift, and the terminal is in daylight. */
async function daylight(): Promise<void> {
  const h = (((await worldClockNow()) % DAY) + DAY) % DAY / 3600;
  if (h >= 9 && h < 15) return;
  await advanceWorldClock(`${Math.round(((10 - h + 24) % 24) * 60)} minutes`);
}

beforeAll(async () => {
  await daylight();
}, 300_000);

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

const lc = async (s: Session, text: string): Promise<string> => (await (await s.cmd(text)).said()).toLowerCase();

/** Answer the dialogue wheel with the first line matching `want`. */
async function choose(s: Session, want: RegExp): Promise<void> {
  type Choice = { response?: string };
  type Body = { promptId?: string; outcome?: { notes?: Array<{ kind?: string; choices?: Choice[] }> } };
  for (let i = 0; i < 5; i++) {
    const p = (await s.awaitPrompt(10_000)) as unknown as Body & { payload?: Body };
    const body = p.payload?.promptId ? p.payload : p;
    const choices = body.outcome?.notes?.find((n) => n.kind === 'prompt-choice')?.choices ?? [];
    if (choices.length === 0) continue;
    const pick = choices.find((c) => want.test(JSON.stringify(c)));
    expect(pick, `no choice matching ${want} among ${JSON.stringify(choices)}`).toBeDefined();
    s.answerPrompt(body.promptId!, pick!.response ?? '');
    return;
  }
  throw new Error(`choose: no choice wheel arrived for ${want}`);
}

suite('tropes — blood given at the window', () => {
  let donor: Session;

  beforeAll(async () => {
    donor = await Session.open(uniqueHandle('tdonor'), { startLocation: WARD });
    // Each brings their own kit: the ward's one syringe is not a drive's to race for.
    await hand(donor, SYRINGE);
    await hand(donor, BAG);
  }, 300_000);

  afterAll(() => donor?.close());

  it('steps 1–2 — your own blood given to a short bank is *The Gift of Blood* and *Answering the Call*', async () => {
    const before = await chronicle(donor);
    expect(before).not.toMatch(/gave blood/);
    const drawn = await lc(donor, 'bleed into bag');
    expect(drawn, `bleed said: ${drawn}`).toMatch(/begin|drawing|steady|blood/);
    // The draw is a durative step: let its game minutes pass.
    await advanceWorldClock('5 minutes');
    await donor.listen(1_000);
    expectOk(await donor.cmd('donate bag'));
    await told(donor, /gave blood, and asked nothing for it/);
    const text = await told(donor, /gave blood when it was needed/);
    expect(text).toMatch(/gave blood, and asked nothing for it/);
    expect(text).toMatch(/gave blood when it was needed/);
    // ⚠ `traits` names an axis only past the pronounced threshold (25), and one
    // gift writes 2 — so a single gift reads "still taking shape", as it did
    // before this build. The write's size is the matcher's unit test; the soak
    // drive (S1) reads the axis rise across a year.
    expect(await lc(donor, 'traits')).not.toMatch(/\d/);
  }, 300_000);
});

suite('tropes — what you say to the clerk', () => {
  let traveler: Session;

  beforeAll(async () => {
    traveler = await Session.open(uniqueHandle('tclerk'), { startLocation: TOOTIE_ON_SHIFT });
  }, 180_000);

  afterAll(() => traveler?.close());

  it('step 13 — owning up to Tootie is *The Confession*; the rude line is no confession', async () => {
    expectOk(await traveler.cmd('talk tootie'));
    await choose(traveler, /lost my travel card/i);
    await choose(traveler, /didn't lose it/i);
    await choose(traveler, /Fair\. Thanks, Tootie/i);
    expect(await told(traveler, /owned up to/)).toMatch(/owned up to/);

    expectOk(await traveler.cmd('talk tootie'));
    await choose(traveler, /spare me the patter/i);
    await traveler.listen(1_000);
    expect((await chronicle(traveler)).match(/owned up to/g) ?? []).toHaveLength(1);
  }, 180_000);
});

suite('tropes — nothing else moved', () => {
  let visitor: Session;

  afterAll(() => visitor?.close());

  it('step 18 — the ward and the terminal are lit and described as before', async () => {
    for (const place of [WARD, HALL, OFFICE]) {
      visitor?.close();
      visitor = await Session.open(uniqueHandle('tlook'), { startLocation: place });
      const look = await lc(visitor, 'look');
      expect(look, `${place}: ${look.slice(0, 200)}`).not.toMatch(DARK);
      expect(look.length, `${place} is described`).toBeGreaterThan(80);
    }
  }, 300_000);

  it('step 18 — the barkeep talks as before', async () => {
    visitor?.close();
    visitor = await Session.open(uniqueHandle('tdave'), { startLocation: BAR });
    expect(await lc(visitor, 'look')).not.toMatch(DARK);
    // To a stranger Dave is "a steady, watchful dwarf tending bar".
    expectOk(await visitor.cmd('talk dwarf'));
    // Whoever has the bar on this shift answers with their own wheel; the
    // check is that the dialogue still engages and a line can be chosen.
    await choose(visitor, /./);
  }, 180_000);
});
