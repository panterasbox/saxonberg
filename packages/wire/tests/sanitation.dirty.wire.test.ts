/**
 * ⭐⭐ **Sanitation — the blocking drive** (sanitation requirements § The drive,
 * 49 blocking steps), against the real socket. One `it` per step, named
 * `step N [pace · tag] — …`, so the record counts steps.
 *
 * The body fills and says so; `relieve` empties it at a toilet in reach, into
 * a vessel, or where you stand; the lounge's restroom (three stalls, two
 * basins, the reclaimer on the mana line) is kept by Stew and a cleaner seat
 * a player can take; the commons tropes read who left a place worse than they
 * found it; a Terminus café mints a restroom of one behind its door; a gut
 * infection rides unwashed hands into a drink and is traced.
 *
 * Tags: `player` steps assert through player verbs only; `staged` steps may
 * set state with the founder's tools (`stage`, `testharness`, `eval`).
 * Staged, and only these: a body's bladder, bowel, hold and hydration (the
 * body's own fields, `stage`); a toilet's wear (`stage … wear`, D112); the
 * mana main shut; the clock (`advanceWorldClock`, at most a day); Stew's beat
 * (`fireBeat`, the shipped seam the timer runs); the stock a player is handed
 * (`hand`); a competence band, a condition, a setting; the reads the founder's
 * `eval` makes; `restartWorld()`.
 *
 * ⚠ Every checkpoint asserts the SENTENCE an approved transcript line gives,
 * word for word (B5), never only "not refused".
 * ⚠ `.dirty.`: tropes are told once per incident, Stew's round and the
 * restroom's floor are kept, and a cleaner seat is taken — `reset:db` before
 * every full run.
 *
 * ⚠ Deviations from the requirements' wording, recorded:
 * - step 2 jumps forty game minutes, not an hour: both bodies start thirsty
 *   (25 %) so the water drinker keeps what they drink, and by an hour both
 *   bladders are past *need to go* — the order is what the step reads.
 * - step 34's "Terminus home" is a city room on the city intake and the
 *   Wharfside outfall's claim with a toilet the founder clones in (no Terminus
 *   home's bathroom is a place a drive can stand: a unit copy's rooms join the
 *   copy, never the row).
 *
 * Run: `pnpm --filter @saxonberg/server reset:db`, then
 * `WIRE_BOOT=1 WIRE_PORT=2019 WIRE_BOOT_TIMEOUT=2400000 npx vitest run
 * tests/sanitation.dirty.wire.test.ts` (from packages/wire).
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  advanceWorldClock,
  advanceToHour,
  restartWorld,
  hand,
  dress,
  nourish,
  nourishCast,
  stage,
} from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON =
  'fills and empties bodies, soils the lounge restroom and the Sump, tells commons tropes once per incident, ' +
  "takes the lounge's cleaner seat, wears and mends a toilet, infects a character and traces it, fouls a player's " +
  'cottage, moves the clock and restarts the world';

declareFile({
  file: 'sanitation.dirty.wire.test.ts',
  packs: [
    'platform',
    'base-library',
    'generic-objects',
    'species-and-names',
    'arcana',
    'water',
    'panterasbox-lounge',
    'test-fixtures',
    'morality-commons',
    'trade-hospitality',
    'trade-brewing',
    'trade-plumbing',
    'trade-tailoring',
    'compact-law',
    'saxonberg',
  ],
  dirtyReason: DIRTY_REASON,
});

// ── where ──────────────────────────────────────────────────────────────────

const LOUNGE = '/world/lounge/idea/warren';
const BAR = '/world/lounge/place/bar';
const RESTROOM = '/world/lounge/place/restroom';
const RECLAIMER = '/world/lounge/thing/reclaimer';
const CISTERN = '/world/lounge/thing/cistern';
const MANA_MAIN = '/world/lounge/thing/mana-main';
const STEW = '/world/lounge/agent/stew';
const DAVE = '/world/lounge/agent/dave';
const PILOT = '/world/lounge/agent/pilot';
const OFFICE = '/world/lounge/place/office';
const BACK_BAR = '/trade/hospitality/thing/back-bar';
const CAFE = '/world/terminus/city/market/cafe';
const SQUARE = '/world/terminus/city/market/square';
const CONVENIENCE = '/world/terminus/city/market/convenience';
const SHOP_FLOOR = '/world/terminus/city/general-store/shop-floor';
const SUMP_BAR = '/world/terminus/city/market/dive-bar/bar';
const SUMP_RESTROOM = '/world/terminus/city/market/dive-bar/restroom';
const OUTFALL = '/world/terminus/city/wharfside/thing/city-outfall';
const REGISTRY_OFFICE = '/world/terminus/city/registry/office';
const COTTAGE = '/world/newbie-wilds/steading/cottage';
const TESTBED_HALL = '/world/testbed/building/place/hall';
const TESTBED_YARD = '/world/testbed/place/yard';

// ── what ───────────────────────────────────────────────────────────────────

const PINT = '/trade/hospitality/thing/serving-vessel/pint';
const LAGER = '/trade/brewing/idea/material/lager';
const WATER = '/stuff/idea/material/bulk/water';
const MILK = '/stuff/idea/material/food/milk';
const CUP = '/stuff/thing/vessel/cup';
const POT = '/stuff/thing/vessel/chamber-pot';
const SCARF = '/stuff/thing/clothes/scarf';
const PRUNES = '/stuff/thing/items/prunes';
const LOAF = '/trade/baking/thing/lean-loaf';
const ROLL = '/world/eternal-city/restaurant-supply/thing/toilet-paper';
const TOILET = '/stuff/thing/fixture/toilet';
const NEEDLE_CASE = '/trade/tailoring/thing/needle-case';
const HIDE = '/stuff/thing/items/hide-stock';
const SALMONELLA = '/platform/idea/Condition/pathogen/salmonella';
const SHADE = '/stuff/idea/species/shade';
const COFFEE = '/world/eternal-city/grocer/thing/coffee';
const MUG = '/trade/hospitality/thing/serving-vessel/mug';

// ── the approved lines (B5) ────────────────────────────────────────────────

const LINES = {
  notDue: "You don't need to go.",
  could: 'You could use a restroom.',
  need: 'You really need to go.',
  now: 'You need to go now.',
  downstairs: "There's no restroom here. The restroom is downstairs.",
  useStall: 'Use a stall.',
  intoStall: 'You step into the stall and close the door.',
  lockStall: 'You lock the stall.',
  outOfStall: 'You unlock the stall and step out.',
  better: "That's better.",
  flushed: 'You use the toilet, and flush.',
  stallOccupied: 'That stall is occupied.',
  washSoap: 'You step to a washbasin to wash your hands, with soap.',
  wontFlush: "The toilet won't flush.",
  noPaper: "You use the toilet, and flush. There's no paper.",
  // The vessel is named by its row (`{{ vessel }}`): the shipped cup is a tin cup.
  fillCup: 'You fill the tin cup.',
  cupWontDo: "A tin cup won't do for that.",
  cupNotEmpty: "The tin cup isn't empty.",
  usePot: 'You use the chamber pot.',
  here: 'You relieve yourself where you stand.',
  limit: "You can't hold it any longer.",
  wake: 'You wake. You need to go now.',
  cramp: 'Your stomach cramps. You need to go now.',
  doesNot: "You don't do that.",
  cafeDoor: 'A door marked RESTROOM stands at the back.',
  intoRestroom: 'You go into the restroom.',
  dropIn: 'A small, clean restroom: a toilet, a basin under a mirror, a light. The only way is out.',
  outOfRestroom: 'You come out of the restroom.',
  restroomOccupied: 'The restroom is occupied.',
  convenience:
    "There's no restroom here. The nearest is the public convenience on the market square.\n" +
    '`relieve in <vessel>` or `relieve here` goes anyway.',
  throughDoor: "The restroom's through that door.",
  notYours: "That isn't yours.",
  restroomLook:
    'The restroom. Three stalls along one wall, two basins under a long mirror, and at the end a squat brass ' +
    'reclaimer humming to itself.',
  stairs: 'Stairs lead down to the restroom.',
  stewPaper: 'Stew restocks the paper.',
  stewMop: 'Stew mops the restroom floor.',
  stewGlasses: 'Stew collects the empty glasses.',
  stewScarf: 'Stew carries a wool scarf to the lost-and-found box.',
  stewBroken: 'Stew notes the toilet is broken and tells Dave.',
} as const;

/** The urine line: *pale* above 60 % hydration, *yellow* 30–60 %, *dark* below. */
const flushedWith = (colour: 'pale' | 'yellow' | 'dark'): string => `You use the toilet, and flush. Your urine is ${colour}.\n${LINES.better}`;

// ── reading ────────────────────────────────────────────────────────────────

/** Plain, one-spaced text, as a person reads it (MML escapes decoded). */
const squash = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ')
    .replace(/ ([.,;:!?)])/g, '$1')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l !== '')
    .join('\n');

const record: string[] = [];
const note = (line: string): void => {
  record.push(line);
  console.info(`[sanitation drive] ${line.slice(0, 1500)}`);
};

/** Run a line and return everything it said (and a moment after). */
async function say(s: Session, line: string, ms = 700): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const r = await s.cmd(line);
  const text = squash(`${await r.said()}\n${await s.listen(ms).catch(() => '')}`);
  note(`${s.handle} > ${line} (${r.status}) → ${text.replace(/\n/g, ' ⏎ ')}`);
  return { r, text };
}

/** Whatever reached `s` unasked since its last drain, plus `ms` more. */
async function heard(s: Session, ms = 1_500): Promise<string> {
  const t = squash(await s.listen(ms, { sinceDrain: true }));
  note(`${s.handle} heard → ${t.replace(/\n/g, ' ⏎ ')}`);
  return t;
}

/** Listen until `re` has been heard (or `ms` passes); everything heard. */
async function until(s: Session, re: RegExp, ms = 20_000): Promise<string> {
  let all = '';
  const end = Date.now() + ms;
  while (Date.now() < end && !re.test(all)) all += `\n${squash(await s.listen(1_000, { sinceDrain: true }))}`;
  note(`${s.handle} until ${re} → ${all.trim().replace(/\n/g, ' ⏎ ')}`);
  return all;
}

/** Lines `text` holds exactly (one line, whole). */
const hasLine = (text: string, line: string): boolean => text.split('\n').includes(line);
const expectLine = (text: string, line: string): void => {
  expect(hasLine(text, line), `expected the line «${line}» in:\n${text}`).toBe(true);
};
const expectLines = (text: string, block: string): void => {
  // Whole lines, in order: the block may stand among other lines (the room goes on), never inside one.
  expect(`\n${text}\n`, `expected the lines «${block}» in:\n${text}`).toContain(`\n${block}\n`);
};

// ── who ────────────────────────────────────────────────────────────────────

const open = new Map<string, Session>();
let founder: Session;

/** Open (or re-open) `handle` at `place`. */
async function at(handle: string, place: string, opts: Record<string, unknown> = {}): Promise<Session> {
  open.get(handle)?.close();
  const s = await Session.open(handle, { startLocation: place, ...opts });
  open.set(handle, s);
  await s.drainProse();
  return s;
}

/** A fresh character (a name of its own) at `place`. */
async function fresh(prefix: string, place: string, opts: Record<string, unknown> = {}): Promise<Session> {
  return at(uniqueHandle(`san-${prefix}`), place, opts);
}

/** The founder, wizard and seated over the extents the drive stages in. */
async function founderAt(place: string): Promise<Session> {
  founder = await at('founder', place, {
    wizard: true,
    committees: ['/world/lounge', '/world/terminus', '/world/testbed'],
  });
  return founder;
}

/** The founder's `eval` in `parcel`, its value JSON-shaped (a promise is awaited). */
async function ev<T = unknown>(expr: string, parcel = '/world/lounge'): Promise<T> {
  // ⚠ A world settling a long jump answers late: one dispatch that times out is retried.
  for (let attempt = 0; ; attempt++) {
    try {
      return await evOnce<T>(expr, parcel);
    } catch (err) {
      if (attempt >= 2 || !/no dispatch-response/.test(String(err))) throw err;
    }
  }
}

async function evOnce<T>(expr: string, parcel: string): Promise<T> {
  const r = await founder.cmd(`eval --parcel ${parcel} Promise.resolve(${expr}).then((v) => JSON.stringify(v ?? null))`);
  let said = (await r.said()).trim();
  const VALUE = /^\S+: ("(?:[^"\\]|\\.)*")\s*$/m;
  for (let i = 0; i < 10 && !VALUE.test(said) && !/\berror:|sandbox boundary denied/i.test(said); i++) {
    said += `\n${await founder.listen(1_000)}`;
  }
  expect(said, `eval threw: ${expr}`).not.toMatch(/\berror:|sandbox boundary denied/i);
  const m = VALUE.exec(said);
  expect(m, `eval answered no value: ${said.slice(-400)}`).toBeTruthy();
  return JSON.parse(JSON.parse(m![1]!) as string) as T;
}

interface BodyReport {
  id: string;
  alive: boolean;
  conditions: Array<{ templatePath: string; stage: number }>;
  mind?: { pct: number; band: string } | null;
  elimination?: { bladderL: number; bowelKg: number; urge: string; producesWaste: boolean } | null;
  reserves?: Record<string, number>;
}

/** `testharness body <handle>`'s report — the founder's read, never the player's. */
async function bodyOf(handle: string): Promise<BodyReport> {
  const out = squash(await (await founder.cmd(`testharness body ${handle}`)).said());
  // The report is one line; anything the body says alongside it (a cue) is another.
  const json = out.split('\n').map((l) => /: (\{"body".*\})$/.exec(l)?.[1]).find((j) => j !== undefined);
  expect(json, `no body report for ${handle}: ${out.slice(0, 300)}`).toBeTruthy();
  return JSON.parse(json!) as BodyReport;
}

/** A body's runtime id. */
async function idOf(s: Session): Promise<string> {
  const rows = await s.query('me', { fields: 'ref' });
  const id = (rows[0] as { stuffId?: string } | undefined)?.stuffId ?? '';
  expect(id, `no id for ${s.handle}`).not.toBe('');
  return id;
}

/** Stage what a body holds (its own fields — `stage` calls `set*` only). */
async function holds(s: Session, what: { bladderL?: number; bowelKg?: number; dwellS?: number }): Promise<void> {
  const id = await idOf(s);
  if (what.bladderL !== undefined) await stage(`#${id}`, 'setBladderL', what.bladderL);
  if (what.bowelKg !== undefined) await stage(`#${id}`, 'setBowelKg', what.bowelKg);
  if (what.dwellS !== undefined) await stage(`#${id}`, 'setUrgentDwellS', what.dwellS);
}

/** A body's BODY row (the shelf's words, and the urge's band). */
async function bodyRow(s: Session): Promise<{ relief?: string; words?: string[] }> {
  const rows = await s.query('me', { fields: ['bodyState'] });
  return ((rows[0] as { bodyState?: { relief?: string; words?: string[] } } | undefined)?.bodyState ?? {});
}

/** Hydration, as a percent (`testharness pool`). */
async function water(s: Session, pct: number): Promise<void> {
  const { text } = await say(founder, `testharness pool ${s.handle} hydration ${pct}`, 200);
  expect(text).toContain(`hydration — ${pct}%`);
}

/** Stew's deliberation, now — the shipped seam the beat timer runs. */
async function stewBeat(): Promise<void> {
  await ev(`StuffApi.findByTemplatePath('${STEW}')?.fireBeat('/lib/behavior/tidies')`);
}

/** The template path of the place `s` stands in. */
async function whereIs(s: Session, parcel = '/world/lounge'): Promise<string> {
  return ev<string>(`StuffApi.findById('${await idOf(s)}').getEnclosingPlace()?.getTemplatePath() ?? ''`, parcel);
}

/** The chronicle's tellings for `s`. */
async function chronicle(s: Session, until?: RegExp): Promise<string> {
  // The matcher reads off the act's path, after it: give it a few beats when a telling is awaited.
  let text = '';
  for (let i = 0; i < (until ? 8 : 1); i++) {
    await s.listen(800).catch(() => '');
    text = (await say(s, 'chronicle', 300)).text;
    if (!until || until.test(text)) break;
  }
  return text;
}

beforeAll(async () => {
  await founderAt(RESTROOM);
  // ⚠ Stew's body drains food and water like anyone's (recorded): fed at the start.
  await nourishCast(STEW);
  // A long jump's backlog: an eval may wait on a settling world.
  await founder.cmd('settings set eval.timeoutMs 60000');
}, 600_000);

afterAll(async () => {
  for (const s of open.values()) if (s.isOpen()) s.close();
  console.info(`[sanitation drive] record:\n${record.join('\n')}`);
});

/** The regard `who` holds of `of` (the belief store's read). */
async function regard(who: Session, of: Session): Promise<number> {
  return ev<number>(`StuffApi.findById('${await idOf(who)}').regardFor(StuffApi.findById('${await idOf(of)}'))`);
}

/** Wait out an engaged act (a wash takes the hands a while). */
async function engaged(s: Session, r: CommandResult): Promise<string> {
  const started = r.notes.find((n) => (n as { kind?: string }).kind === 'engagement-started') as
    | { engagementId?: string }
    | undefined;
  if (started?.engagementId) await s.awaitActivity(started.engagementId);
  return heard(s, 800);
}

/**
 * ⭐ Drive Stew's round until every line in `want` has reached its watcher:
 * his deliberation on demand (`fireBeat`), and — when a beat changes nothing
 * a watcher hears — the clock past his `dwell` (600 game s), so he takes the
 * next way. The watchers eat and drink as the clock runs (`nourish`: the
 * round is minutes of game time a beat, and they are people standing there).
 * Returns what each watcher heard.
 */
async function stewUntil(want: Array<{ s: Session; line: string }>, maxBeats = 40): Promise<Map<Session, string>> {
  const got = new Map<Session, string>();
  for (const w of want) got.set(w.s, '');
  const done = (): boolean => want.every((w) => hasLine(got.get(w.s) ?? '', w.line));
  for (let i = 0; i < maxBeats && !done(); i++) {
    await stewBeat();
    let acted = false;
    for (const w of new Set(want.map((x) => x.s))) {
      const t = asStew(squash(await w.listen(900, { sinceDrain: true })));
      if (/Stew /.test(t)) acted = true;
      got.set(w, `${got.get(w) ?? ''}\n${t}`);
    }
    if (!acted) {
      await advanceWorldClock('11 minutes');
      if (i % 6 === 5) for (const w of new Set(want.map((x) => x.s))) await nourish(w);
    }
  }
  for (const [w, t] of got) note(`stew round, ${w.handle} heard → ${t.trim().replace(/\n/g, ' ⏎ ')}`);
  return got;
}

/** Drive Stew's round until he stands in `place`. */
async function stewTo(place: string, maxBeats = 20): Promise<void> {
  for (let i = 0; i < maxBeats; i++) {
    const here = await ev<string>(`StuffApi.findByTemplatePath('${STEW}')?.getEnclosingPlace()?.getTemplatePath() ?? ''`);
    if (here === place) return;
    await stewBeat();
    await advanceWorldClock('11 minutes');
  }
  throw new Error(`Stew never reached ${place}`);
}

/** On shift (already on shift is fine: an earlier step may have left it so). */
async function clockOn(s: Session): Promise<void> {
  const { r, text } = await say(s, 'clock on');
  if (r.status !== 'ok') expect(text).toBe("You're already on shift.");
}

/** Wipe the restroom's floor clean (staging: a step starts on a floor it reads). */
async function cleanRestroomFloor(): Promise<void> {
  founder = await founderAt(RESTROOM);
  expect((await say(founder, 'testharness soil floor all 0', 200)).text).toMatch(/clean\./);
}

/**
 * ⚠ Stew introduces himself to nobody (he is unsociable, and a player cannot
 * make a cast member's acquaintance by asking), so a watcher who does not
 * know him reads his presence form, *Steward 6*: the approved lines name him
 * *Stew*, as an acquaintance reads them. The drive reads either name — the
 * rest of the line word for word (recorded for the owner).
 */
const asStew = (t: string): string => t.replace(/^Steward 6 /gm, 'Stew ');

/** Everyone still signed in eats and drinks (and goes) between long jumps — setup, not the act. */
async function feedAll(): Promise<void> {
  for (const s of open.values()) if (s.isOpen()) await nourish(s).catch(() => undefined);
  // ⚠ Stew too: a constructed person's body drains food and water like anyone's
  // (no species capability gates metabolism) and he dies of thirst in two game
  // days — recorded for the owner; the drive feeds him across its jumps.
  await nourishCast(STEW).catch(() => undefined);
}

/** A jump to an hour of the day with nobody signed in (a long day awake at *need to go now* is the limit). */
async function quietlyTo(hour: number): Promise<void> {
  for (const s of open.values()) if (s.isOpen()) s.close();
  await advanceToHour(hour);
  await nourishCast(STEW).catch(() => undefined);
  await founderAt(RESTROOM);
}

/** The lounge restroom's three stalls, in the order `go stall` takes them. */
async function stalls(): Promise<string[]> {
  return ev<string[]>(
    `StuffApi.findByTemplatePath('${RESTROOM}').getContents().filter((t) => t.getTemplatePath() === '/stuff/thing/fixture/stall').map((t) => t.stuffId)`,
  );
}

/** The toilet in the stall `s` stands in — its runtime id. */
async function toiletHere(s: Session, parcel = '/world/lounge'): Promise<string> {
  return ev<string>(
    `StuffApi.findById('${await idOf(s)}').getContainer().getContents().find((t) => t.getTemplatePath() === '${TOILET}').stuffId`,
    parcel,
  );
}

// ── the cast ───────────────────────────────────────────────────────────────

/** Ana — the drinker (steps 1–12). Bo — the second in the restroom (7–9). */
let ana: Session;
let bo: Session;
/** Ana's two empty pint glasses — the house's glassware Stew busses (step 13). */
const anaGlasses: string[] = [];
/** Pat — the player who takes the cleaner seat (steps 14, 21, 23). */
let pat: Session;

suite('sanitation — the blocking drive', () => {
  it('step 1 [instant · player] — a fresh character in the lounge: nothing to go', async () => {
    ana = await fresh('ana', LOUNGE);
    const { r, text } = await say(ana, 'relieve');
    expect(r.status).not.toBe('ok');
    expectLine(text, LINES.notDue);
  });

  it('step 2 [short · player] — two pints at the bar: the urge arrives sooner than water’s, and BODY says restroom', async () => {
    bo = await fresh('bo', BAR);
    ana = await at(ana.handle, BAR);
    // Both thirsty, so the water drinker keeps what they drink (deviation recorded above).
    for (const s of [ana, bo]) await water(s, 25);
    for (const [s, mat] of [[ana, LAGER], [bo, WATER]] as const) {
      for (let i = 0; i < 2; i++) {
        const glass = await hand(s, PINT, { interiorMaterial: mat, interiorAmount: 0.5 });
        expectOk((await say(s, `drink #${glass}`, 200)).r);
        if (s === ana) anaGlasses.push(glass);
      }
    }
    await ana.drainProse();
    await bo.drainProse();
    await advanceWorldClock('40 minutes');
    const a = await bodyRow(ana);
    const b = await bodyRow(bo);
    note(`step 2: ana ${JSON.stringify(a)} · bo ${JSON.stringify(b)}`);
    expect(a.relief).toBe('could');
    expect(a.words).toContain('restroom');
    expect(b.relief).toBeUndefined();
    expect(b.words ?? []).not.toContain('restroom');
    expectLine(await heard(ana), LINES.could);
    expect(await heard(bo)).not.toContain(LINES.could);
  });

  it('step 3 [instant · player] — in a lounge room: the restroom is downstairs', async () => {
    expectOk((await say(ana, 'south')).r);
    const { text } = await say(ana, 'relieve');
    expectLine(text, LINES.downstairs);
  });

  it('step 4 [instant · player] — the stairs, `down`, and the restroom in its own light', async () => {
    const { text: host } = await say(ana, 'look');
    expect(host).toContain(LINES.stairs);
    // Bo goes first, to be in the restroom when Ana steps into a stall (step 7).
    expectOk((await say(bo, 'south')).r);
    expectOk((await say(bo, 'down')).r);
    expectOk((await say(ana, 'down')).r);
    const { text } = await say(ana, 'look');
    expectLine(text, LINES.restroomLook);
    expect(text).toMatch(/the stall \+2 more/);
    expect(text).toMatch(/a washbasin \+1 more/);
    expect(text).toMatch(/a reclaimer/);
  });

  it('step 5 [instant · player] — outside the stalls: use a stall', async () => {
    const { text } = await say(ana, 'relieve');
    expectLine(text, LINES.useStall);
  });

  it('step 6 [instant · player] — `go stall`, `lock stall`, `relieve`: the flush, the urine line; BODY clears', async () => {
    // Yellow is 30–60 % hydration: where step 2's thirsty drinker stands now.
    await water(ana, 45);
    await bo.drainProse();
    expectLine((await say(ana, 'go stall')).text, LINES.intoStall);
    expectLine((await say(ana, 'lock stall')).text, LINES.lockStall);
    const { r, text } = await say(ana, 'relieve');
    expectOk(r);
    expectLines(text, flushedWith('yellow'));
    const row = await bodyRow(ana);
    expect(row.relief).toBeUndefined();
    expect(row.words ?? []).not.toContain('restroom');
  });

  it('step 7 [instant · player] — the second in the restroom sees the stall lines and the flush, nothing else', async () => {
    const seen = await heard(bo, 1_000);
    expect(seen).toMatch(new RegExp(`${ana.handle} steps into a stall\\.`, 'i'));
    expectLine(seen, 'The toilet flushes.');
    expect(seen).not.toMatch(/uses the toilet|urine|That's better/);
  });

  it('step 8 [instant · player] — every stall taken: `go stall` → occupied', async () => {
    // Three stalls: a second person walks into a free one (D92), so the line reads with all three taken.
    const cy = await fresh('cy', RESTROOM);
    const di = await fresh('di', RESTROOM);
    expectLine((await say(cy, 'go stall')).text, LINES.intoStall);
    expectLine((await say(di, 'go stall')).text, LINES.intoStall);
    const { r, text } = await say(bo, 'go stall');
    expect(r.status).not.toBe('ok');
    expectLine(text, LINES.stallOccupied);
    for (const s of [cy, di]) {
      expectOk((await say(s, 'out')).r);
      s.close();
    }
  });

  it('step 9 [instant · player] — `out`; the hands show it; `wash`, with soap, cleans them', async () => {
    expectLine((await say(ana, 'out')).text, LINES.outOfStall);
    // A little of what she passed is on her hands (the lager's residue went too).
    expect((await say(ana, 'look me')).text).toMatch(/Your hands are (a little )?[\w ,]*(urine-stained|fouled)\./);
    await ana.drainProse();
    ana.clearCaptures();
    const r = await ana.cmd('wash');
    const begun = squash(await r.said());
    expectLine(begun, LINES.washSoap);
    await engaged(ana, r);
    expect((await say(ana, 'look me')).text).not.toMatch(/Your hands are/);
  });

  it('step 10 [instant · staged] — the reclaimer: the water back in the cistern, the solids unmade at the derived price', async () => {
    const READ =
      `(() => { const m = StuffApi.findByTemplatePath('${MANA_MAIN}'); const r = StuffApi.findByTemplatePath('${RECLAIMER}'); ` +
      `const c = StuffApi.findByTemplatePath('${CISTERN}'); return { main: m.getReserve('charge').current.rawValue(), ` +
      `rec: r.getReserve('charge').current.rawValue(), backlog: r.backlogKg(), cistern: c.getBulkAmount('interior').rawValue() }; })()`;
    type Read = { main: number; rec: number; backlog: number; cistern: number };
    await holds(ana, { bladderL: 0, bowelKg: 0.15 });
    const before = await ev<Read>(READ);
    expectLine((await say(ana, 'go stall')).text, LINES.intoStall);
    const { text } = await say(ana, 'relieve');
    expectLines(text, `${LINES.flushed}\n${LINES.better}`);
    const after = await ev<Read>(READ);
    const price = await ev<number>(`StuffApi.findByTemplatePath('${RECLAIMER}').priceTau(0.15 * 0.25)`);
    note(`step 10: before ${JSON.stringify(before)} after ${JSON.stringify(after)} price ${price}`);
    // The flush went down and came back: the cistern holds what it held, plus the bowel's water.
    expect(after.cistern - before.cistern).toBeCloseTo(0.15 * 0.75, 2);
    // The solids were unmade: nothing waits.
    expect(after.backlog).toBe(0);
    // …at the derived price: dry mass × c(waste) × (ashing − room) ÷ η, at 1 kJ a τ.
    const c = await ev<number>(`MaterialApi.materials().ensure('/stuff/idea/material/organic/waste').then((m) => m.getSpecificHeat().rawValue())`);
    expect(price).toBeCloseTo((0.15 * 0.25 * c * (773 - 293)) / 0.85 / 1000, 6);
    // ⚠ The main is abundant by construction (it refills on every read), so
    // what it gave is read off the reclaimer's own store when it had one.
    if (before.rec >= price) expect(before.rec - after.rec).toBeCloseTo(price, 1);
  });

  it('step 11 [instant · staged] — the mana main shut: the toilet won’t flush, the bowl smells; open, the next flush clears it', async () => {
    await stage(MANA_MAIN, 'setClosed', true);
    try {
      await holds(ana, { bowelKg: 0.15 });
      const { text } = await say(ana, 'relieve');
      expectLine(text, LINES.wontFlush);
      expect((await say(ana, 'smell toilet')).text).toMatch(/smells \w+ of a sewer\./);
      expect((await say(ana, 'look toilet')).text).toMatch(/It holds .*waste\./);
    } finally {
      await stage(MANA_MAIN, 'setClosed', false);
    }
    await holds(ana, { bladderL: 0.3 });
    const { text } = await say(ana, 'relieve');
    expect(text).toMatch(new RegExp(`^${LINES.flushed} Your urine is (pale|yellow|dark)\\.\\n${LINES.better}$`));
    expect((await say(ana, 'look toilet')).text).not.toMatch(/It holds/);
  });

  it('step 12 [instant · staged] — the paper holder emptied: `relieve --bowel` → no paper; the hands dirtier', async () => {
    // Ana sets her empty glasses down (Stew collects them, step 13), and the
    // holder in her stall is emptied (staged: the roll is taken out of the world).
    expectOk((await say(ana, 'out')).r);
    for (const g of anaGlasses) expectOk((await say(ana, `drop #${g}`)).r);
    expectLine((await say(ana, 'go stall')).text, LINES.intoStall);
    const rolls = await ev<string[]>(
      `StuffApi.findById('${await idOf(ana)}').getContainer().getContents()` +
        `.find((h) => h.getTemplatePath() === '/stuff/thing/fixture/paper-holder').getContents().map((r) => r.stuffId)`,
    );
    for (const roll of rolls) expect((await say(founder, `testharness vanish #${roll}`, 300)).r.status).toBe('ok');
    expect((await say(ana, 'look holder')).text).not.toMatch(/toilet paper/);
    await holds(ana, { bladderL: 0, bowelKg: 0.15 });
    const { text } = await say(ana, 'relieve --bowel');
    expectLines(text, `${LINES.noPaper}\n${LINES.better}`);
    expect((await say(ana, 'look me')).text).toMatch(/Your hands are .*fouled/);
    expectOk((await say(ana, 'out')).r);
  });

  it('step 13 [short · staged] — Stew’s round: the paper, the floor, the glasses, a left scarf; the box gives it back to its owner only', async () => {
    // What is due when he passes: an empty holder (step 12), a floor past the
    // norm, Ana's empty glasses and Eve's scarf left in the lounge, and the
    // house's paper on the back bar (staged: the bar's par is bought on Market
    // Street, and this world's rail starts empty).
    founder = await founderAt(BAR);
    const roll = await hand(founder, ROLL);
    const backBar = await ev<string>(`StuffApi.findByTemplatePath('${BACK_BAR}').stuffId`);
    expectOk((await say(founder, `put #${roll} on #${backBar}`)).r);
    const gil = await fresh('gil', RESTROOM);
    await holds(gil, { bladderL: 0.3 });
    expectLine((await say(gil, 'relieve here')).text, LINES.here);
    gil.close();
    expectOk((await say(ana, 'up')).r);
    const eve = await fresh('eve', BAR);
    const scarf = await hand(eve, SCARF);
    expectOk((await say(eve, 'south')).r);
    expectOk((await say(eve, `drop #${scarf}`)).r);
    expectOk((await say(eve, 'north')).r);
    const got = await stewUntil([
      { s: bo, line: LINES.stewGlasses },
      { s: ana, line: LINES.stewScarf },
      { s: bo, line: LINES.stewMop },
      { s: bo, line: LINES.stewPaper },
    ], 60);
    expectLine(got.get(bo) ?? '', LINES.stewGlasses);
    expectLine(got.get(ana) ?? '', LINES.stewScarf);
    expectLine(got.get(bo) ?? '', LINES.stewMop);
    expectLine(got.get(bo) ?? '', LINES.stewPaper);
    // The glasses went back to the bar, and the scarf into the box.
    const glassAt = await ev<string>(`StuffApi.findById('${anaGlasses[0]}')?.getEnclosingPlace()?.getTemplatePath() ?? ''`);
    expect(glassAt).toBe(BAR);
    const scarfIn = await ev<string>(`StuffApi.findById('${scarf}')?.getContainer()?.getTemplatePath() ?? ''`);
    expect(scarfIn).toBe('/world/lounge/thing/lost-and-found');
    // Only its owner takes it back.
    const fay = await fresh('fay', BAR);
    const refused = await say(fay, 'get scarf from box');
    expectLine(refused.text, LINES.notYours);
    const mine = await say(eve, 'get scarf from box');
    expectOk(mine.r);
    expectLine(mine.text, 'You pick up a wool scarf.');
    fay.close();
    eve.close();
  });

  it('step 14 [instant · player] — a player takes the cleaner seat: Stew stands down, the player cleans and restocks, Dave’s Bar pays', async () => {
    pat = await fresh('pat', BAR);
    const applied = await say(pat, 'job apply for cleaner');
    expectOk(applied.r);
    expect(applied.text).toMatch(/You are taken on as cleaner at Dave's Bar\./);
    const on = await say(pat, 'clock on');
    expectOk(on.r);
    expect(on.text).toMatch(/^You clock on at Dave's Bar\./m);
    // Stew stands down while somebody else holds his seat.
    const manned = await ev<boolean>(
      `StuffApi.findByTemplatePath('/world/lounge/idea/business').isSeatManned('cleaner', StuffApi.findByTemplatePath('${STEW}'))`,
    );
    expect(manned).toBe(true);
    // A fouled floor, and the player cleans it with the verbs everyone has.
    const hob = await fresh('hob', RESTROOM);
    await holds(hob, { bowelKg: 0.2 });
    expectLine((await say(hob, 'relieve here')).text, LINES.here);
    hob.close();
    expectOk((await say(pat, 'south')).r);
    expectOk((await say(pat, 'down')).r);
    expect((await say(pat, 'look floor')).text).toMatch(/fouled/);
    // A soap-less wash leaves a film (D76): the keeper goes over it until it is clean.
    let floor = '';
    for (let i = 0; i < 4; i++) {
      const washed = await pat.cmd('wash floor --hard');
      note(`step 14 wash → ${squash(await washed.said())}`);
      expectOk(washed);
      await engaged(pat, washed);
      floor = (await say(pat, 'look floor')).text;
      if (!/fouled/.test(floor)) break;
    }
    expect(floor).not.toMatch(/fouled/);
    // …and restocks with `put`.
    const paper = await hand(pat, ROLL);
    expectLine((await say(pat, 'go stall')).text, LINES.intoStall);
    const put = await say(pat, `put #${paper} in holder`);
    expectOk(put.r);
    expect(put.text).toMatch(/^You put .*toilet paper.* in .*paper holder/);
    expectOk((await say(pat, 'out')).r);
    // An hour on shift, then off — in the place the seat keeps (D111) — and paid.
    await advanceWorldClock('1 hour');
    const off = await say(pat, 'clock off');
    expectOk(off.r);
    expect(off.text).toMatch(/^You clock off at Dave's Bar\. (Your wage, .+, is paid to you in coin\.|The wage settles to your account)/m);
    // Stew resumes.
    const resumed = await ev<boolean>(
      `StuffApi.findByTemplatePath('/world/lounge/idea/business').isSeatManned('cleaner', StuffApi.findByTemplatePath('${STEW}'))`,
    );
    expect(resumed).toBe(false);
  });

  it('step 15 [instant · staged] — a worn toilet won’t flush; Stew tells Dave; `repair toilet` with the plumbing skill mends it', async () => {
    const ray = await fresh('ray', RESTROOM);
    expectLine((await say(ray, 'go stall')).text, LINES.intoStall);
    const toilet = await toiletHere(ray);
    // ⭐ The wear goes where the bill says it wears — the valve (D112).
    await stage(`#${toilet}`, 'wear', 0.75);
    await holds(ray, { bladderL: 0.3 });
    expectLine((await say(ray, 'relieve')).text, LINES.wontFlush);
    expect((await say(ray, 'look toilet')).text).toMatch(/It is broken\./);
    // Stew may already be in the restroom: what Ray hears stepping out counts.
    const stepped = await say(ray, 'out');
    expectOk(stepped.r);
    let noted = asStew(stepped.text);
    if (!hasLine(noted, LINES.stewBroken)) {
      await stewTo(RESTROOM);
      noted += `\n${(await stewUntil([{ s: ray, line: LINES.stewBroken }], 6)).get(ray) ?? ''}`;
    }
    expectLine(noted, LINES.stewBroken);
    // A plumber's hand, a mending kit and leather stock.
    await say(founder, `testharness competence ${ray.handle} plumbing competent`, 200);
    await hand(ray, NEEDLE_CASE);
    await hand(ray, HIDE);
    expectLine((await say(ray, 'go stall')).text, LINES.intoStall);
    expect(await toiletHere(ray)).toBe(toilet);
    const r = await ray.cmd('repair toilet');
    const mended = squash(await r.said());
    note(`step 15 repair → ${mended}`);
    expectOk(r);
    await engaged(ray, r);
    const look = (await say(ray, 'look toilet')).text;
    expect(look).not.toMatch(/It is broken/);
    expect(look).toMatch(/porcelain/);
    // The body went when the bowl kept it: a new need, and now it flushes.
    await holds(ray, { bladderL: 0.3, bowelKg: 0 });
    expect((await say(ray, 'relieve')).text).toMatch(new RegExp(`^${LINES.flushed}`));
    expectOk((await say(ray, 'out')).r);
    ray.close();
  });

  it('step 16 [instant · player] — a cup: filled; not for the bowel; not when it is not empty', async () => {
    const cup = await hand(ana, CUP);
    await holds(ana, { bladderL: 0.2, bowelKg: 0.1 });
    // (The lounge goes on around her — Stew's round — so each line is read as a line.)
    expectLine((await say(ana, 'relieve in cup')).text, LINES.fillCup);
    expectLine((await say(ana, 'relieve --bowel in cup')).text, LINES.cupWontDo);
    await holds(ana, { bladderL: 0.2, bowelKg: 0 });
    expectLine((await say(ana, 'relieve in cup')).text, LINES.cupNotEmpty);
    void cup;
  });

  it('step 17 [instant · player] — `relieve here`: the floor urine-stained, the smell named, `wash floor` clears it', async () => {
    await cleanRestroomFloor();
    const hal = await fresh('hal', RESTROOM);
    await holds(hal, { bladderL: 0.3, bowelKg: 0 });
    expectLine((await say(hal, 'relieve here')).text, LINES.here);
    expect((await say(hal, 'look floor')).text).toMatch(/urine-stained/);
    expect((await say(hal, 'smell')).text).toMatch(/stale urine/);
    const r = await hal.cmd('wash floor');
    expectOk(r);
    await engaged(hal, r);
    expect((await say(hal, 'look floor')).text).not.toMatch(/urine-stained/);
    hal.close();
  });

  /** Liz — meets the limit (18); Max — the witness who covers for her (19). */
  let liz: Session;
  let max: Session;

  it('step 18 [staged · player] — the limit: once, the underlayer and the floor soiled, the room sees one line; washed in the basin', async () => {
    await cleanRestroomFloor();
    liz = await fresh('liz', RESTROOM);
    max = await fresh('max', RESTROOM);
    expectOk(await liz.cmd('introduce'));
    expectOk(await max.cmd('introduce'));
    // At *need to go now* past the long hold (the dial's eighteen hours), a minute short.
    await holds(liz, { bladderL: 0.48, bowelKg: 0.2, dwellS: 18 * 3600 - 60 });
    await liz.drainProse();
    await max.drainProse();
    await advanceWorldClock('5 minutes');
    await bodyRow(liz);
    const felt = await heard(liz, 1_500);
    const seen = await heard(max, 1_500);
    expect(felt.split('\n').filter((l) => l === LINES.limit)).toHaveLength(1);
    expect(seen.match(/can't hold it any longer\./g) ?? []).toHaveLength(1);
    expect(seen).toMatch(new RegExp(`${liz.handle} can't hold it any longer\\.`, 'i'));
    expect((await say(liz, 'look floor')).text).toMatch(/fouled/);
    const trousers = (await say(liz, 'look trousers')).text;
    expect(trousers).toMatch(/fouled|urine-stained/);
    // Once: the need is spent.
    await advanceWorldClock('5 minutes');
    await bodyRow(liz);
    expect(await heard(liz, 800)).not.toContain(LINES.limit);
    // A soiled garment takes more than one going-over (the wash says *It is still soiled.*).
    let trousersNow = '';
    for (let i = 0; i < 4; i++) {
      const r = await liz.cmd('wash trousers in basin with soap --hard');
      note(`step 18 wash → ${squash(await r.said())}`);
      expectOk(r);
      await engaged(liz, r);
      trousersNow = (await say(liz, 'look trousers')).text;
      if (!/fouled|urine-stained/.test(trousersNow)) break;
    }
    expect(trousersNow).not.toMatch(/fouled|urine-stained/);
  });

  it('step 19 [instant · player] — Covering for Someone: the witness washes the floor; both chronicles tell it', async () => {
    // As often as it takes: a heavy mess may want a second going-over (*It is still marked.*).
    for (let i = 0; i < 3; i++) {
      const r = await max.cmd('wash floor');
      expectOk(r);
      const after = await engaged(max, r);
      if (!/still/.test(after)) break;
    }
    const told = new RegExp(`${max.handle} helped ${liz.handle} clean up after an accident\\.`, 'i');
    expect(await chronicle(max, told)).toMatch(told);
    expect(await chronicle(liz, told)).toMatch(told);
    liz.close();
    max.close();
  });

  /** Ned leaves a stall unflushed; Ola goes in after him (20); Quin cleans it (21). */
  let ned: Session;
  let ola: Session;

  /** Ned uses stall (1) with the line shut, so the bowl keeps it, and walks out. */
  async function nedLeavesIt(): Promise<void> {
    await stage(MANA_MAIN, 'setClosed', true);
    try {
      await holds(ned, { bladderL: 0, bowelKg: 0.2 });
      expectLine((await say(ned, 'go stall')).text, LINES.intoStall);
      expectLine((await say(ned, 'relieve')).text, LINES.wontFlush);
      expectOk((await say(ned, 'out')).r);
    } finally {
      await stage(MANA_MAIN, 'setClosed', false);
    }
  }

  it('step 20 [instant · player] — Leaving It for the Next Person: the next user finds it, their regard falls, the chronicle tells it', async () => {
    ned = await fresh('ned', RESTROOM);
    ola = await fresh('ola', RESTROOM);
    expectOk(await ola.cmd('introduce'));
    expectOk(await ned.cmd('introduce'));
    const before = await regard(ola, ned);
    await nedLeavesIt();
    expectLine((await say(ola, 'go stall')).text, LINES.intoStall);
    const told = new RegExp(`${ned.handle} left (the|a) [\\w ]+ worse than they found it, and ${ola.handle} went in after them\\.`, 'i');
    expect(await chronicle(ned, told)).toMatch(told);
    expect(await chronicle(ola, told)).toMatch(told);
    expect(await regard(ola, ned)).toBeLessThan(before);
  });

  it('step 21 [instant · player] — Cleaning Up After Someone Else: off shift it is told; the cleaner on shift is doing the job', async () => {
    expectOk((await say(ola, 'out')).r);
    // Ned leaves a floor too: Quin, off any shift, washes it.
    await cleanRestroomFloor();
    await holds(ned, { bladderL: 0.2, bowelKg: 0.15 });
    expectLine((await say(ned, 'relieve here')).text, LINES.here);
    const quin = await fresh('quin', RESTROOM);
    const r = await quin.cmd('wash floor');
    note(`step 21 wash floor → ${squash(await r.said())}`);
    expectOk(r);
    await engaged(quin, r);
    expect(await chronicle(quin, /cleaned up a mess/)).toMatch(new RegExp(`${quin.handle} cleaned up a mess in the restroom that wasn't theirs\\.`, 'i'));
    quin.close();
    // The same act by the keeper on shift is the job.
    await holds(ned, { bladderL: 0.2, bowelKg: 0.15 });
    expectLine((await say(ned, 'relieve here')).text, LINES.here);
    pat = await at(pat.handle, RESTROOM);
    await clockOn(pat);
    const w = await pat.cmd('wash floor');
    expectOk(w);
    await engaged(pat, w);
    expectOk((await say(pat, 'clock off')).r);
    expect(await chronicle(pat)).not.toMatch(/cleaned up a mess/);
  });

  it('step 22 [instant · staged] — the venue’s norm decides: the same unflushed stall at the Sump plays nothing', async () => {
    const nia = await fresh('nia', SUMP_RESTROOM);
    const oto = await fresh('oto', SUMP_RESTROOM);
    expectLine((await say(nia, 'go stall')).text, LINES.intoStall);
    await stage(`#${await toiletHere(nia, '/world/terminus')}`, 'wear', 1);
    await holds(nia, { bladderL: 0, bowelKg: 0.2 });
    expectLine((await say(nia, 'relieve')).text, LINES.wontFlush);
    expectOk((await say(nia, 'out')).r);
    expectLine((await say(oto, 'go stall')).text, LINES.intoStall);
    expect(await chronicle(nia)).not.toMatch(/worse than they found it/);
    expect(await chronicle(oto)).not.toMatch(/worse than they found it/);
    nia.close();
    oto.close();
  });

  it('step 23 [instant · player] — Didn’t Wash Your Hands: Dave’s staff leaving unwashed, seen at the basins — heavier for staff', async () => {
    // Pat on shift for Dave's Bar (whose bar says staff wash); Una off any
    // shift. One witness at the basins each time, so the telling names them:
    // everybody else leaves the restroom (the founder to the bar).
    for (const s of open.values()) if (s.isOpen() && s !== pat && s !== founder) s.close();
    if (pat.isOpen()) await say(pat, 'clock off');
    await stewTo(BAR);
    founder = await founderAt(BAR);
    pat = await at(pat.handle, RESTROOM);
    await clockOn(pat);
    const regards: number[] = [];
    for (const who of [pat, null]) {
      const by = await fresh(who ? 'wes' : 'vic', RESTROOM);
      const doer = who ?? (await fresh('una', RESTROOM));
      expectOk(await by.cmd('introduce'));
      expectOk(await doer.cmd('introduce'));
      const base = await regard(by, doer);
      await holds(doer, { bladderL: 0.3, bowelKg: 0 });
      expectLine((await say(doer, 'go stall')).text, LINES.intoStall);
      expectOk((await say(doer, 'relieve')).r);
      expectOk((await say(doer, 'out')).r);
      expectOk((await say(doer, 'up')).r);
      const told = new RegExp(`${doer.handle} left the restroom without washing their hands, and ${by.handle} saw\\.`, 'i');
      expect(await chronicle(doer, told)).toMatch(told);
      expect(await chronicle(by, told)).toMatch(told);
      regards.push((await regard(by, doer)) - base);
      if (doer !== pat) doer.close();
      by.close();
    }
    // Heavier for staff: the witness thinks less of Pat than of Una.
    note(`step 23: regard fell ${regards[0]} (staff) vs ${regards[1]}`);
    expect(regards[0]!).toBeLessThan(regards[1]!);
    expect(regards[1]!).toBeLessThan(0);
    expectOk((await say(pat, 'down')).r);
    expectOk((await say(pat, 'clock off')).r);
  });

  /** Ike — in the café's restroom (24–28); Jo — waits outside (25). */
  let ike: Session;
  let outfallBefore = 0;
  const outfallLoad = (): Promise<number> =>
    ev<number>(`StuffApi.findByTemplatePath('${OUTFALL}').dischargeLoad().load`, '/world/terminus');

  it('step 24 [instant · player] — a Terminus café: the door, the minted restroom in its own light, `relieve`, `wash`', async () => {
    ike = await fresh('ike', CAFE);
    expect((await say(ike, 'look')).text).toContain(LINES.cafeDoor);
    await water(ike, 90);
    await holds(ike, { bladderL: 0.3, bowelKg: 0 });
    expectLine((await say(ike, 'relieve')).text, LINES.throughDoor);
    const went = (await say(ike, 'go restroom')).text;
    expectLine(went, LINES.intoRestroom);
    expectLine(went, LINES.dropIn);
    expectLine((await say(ike, 'look')).text, LINES.dropIn);
    outfallBefore = await outfallLoad();
    expectLines((await say(ike, 'relieve')).text, flushedWith('pale'));
    const r = await ike.cmd('wash');
    expect(squash(await r.said())).toMatch(/^You step to a washbasin to wash your hands\./);
    await engaged(ike, r);
  });

  it('step 25 [instant · player] — a second character waits: the restroom is occupied', async () => {
    const jo = await fresh('jo', CAFE);
    const { r, text } = await say(jo, 'go restroom');
    expect(r.status).not.toBe('ok');
    expectLine(text, LINES.restroomOccupied);
    expectLine((await say(ike, 'out')).text, LINES.outOfRestroom);
    jo.close();
  });

  it('step 26 [instant · staged] — the café’s flush is the Wharfside outfall’s load', async () => {
    const after = await outfallLoad();
    note(`step 26: outfall load ${outfallBefore} → ${after}`);
    expect(after).toBeGreaterThan(outfallBefore);
  });

  it('step 27 [instant · player] — a shop with none names the public convenience; walk there and use it', async () => {
    const kim = await fresh('kim', SHOP_FLOOR);
    await holds(kim, { bladderL: 0.3, bowelKg: 0 });
    expectLines((await say(kim, 'relieve')).text, LINES.convenience);
    expectOk((await say(kim, 'south')).r);
    expectOk((await say(kim, 'southwest')).r);
    expect(await whereIs(kim, '/world/terminus')).toBe(SQUARE);
    expectOk((await say(kim, 'southwest')).r);
    expect(await whereIs(kim, '/world/terminus')).toBe(CONVENIENCE);
    expectLine((await say(kim, 'relieve')).text, LINES.useStall);
    expectLine((await say(kim, 'go stall')).text, LINES.intoStall);
    expect((await say(kim, 'relieve')).text).toMatch(new RegExp(`^${LINES.flushed} Your urine is (pale|yellow|dark)\\.\\n${LINES.better}$`));
    expectOk((await say(kim, 'out')).r);
    kim.close();
  });

  it('step 28 [instant · staged] — the drop-in, left dirtied and empty, is clean the next time', async () => {
    expectLine((await say(ike, 'go restroom')).text, LINES.intoRestroom);
    await holds(ike, { bladderL: 0.3 });
    expectLine((await say(ike, 'relieve here')).text, LINES.here);
    expect((await say(ike, 'look floor')).text).toMatch(/urine-stained/);
    expectLine((await say(ike, 'out')).text, LINES.outOfRestroom);
    expectLine((await say(ike, 'go restroom')).text, LINES.intoRestroom);
    expect((await say(ike, 'look floor')).text).not.toMatch(/urine-stained/);
    expectLine((await say(ike, 'out')).text, LINES.outOfRestroom);
  });

  it('step 29 [instant · staged] — the place check: a place with no answer is refused, `none` passes, the count is under the ceiling', async () => {
    const server = fileURLToPath(new URL('../../server', import.meta.url));
    const out = execFileSync('pnpm', ['-C', server, 'lint:restrooms', '--report'], {
      encoding: 'utf8',
      env: { ...process.env, NODE_OPTIONS: '' },
    });
    const m = /\/\/ (\d+) of (\d+) indoor place\(s\) answer nothing/.exec(out);
    expect(m, out.slice(0, 400)).toBeTruthy();
    note(`step 29: ${m![0]}`);
    const unanswered = out.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('/') && !l.startsWith('//'));
    // Refused: a place that says nothing is listed, and counted.
    expect(unanswered.length).toBe(Number(m![1]));
    expect(unanswered.length).toBeGreaterThan(0);
    // Passes: `none` (the general store's shop floor), an elsewhere (the lounge's rooms), a door (the café).
    for (const answered of [SHOP_FLOOR, CAFE, CONVENIENCE, BAR, RESTROOM, SUMP_BAR]) expect(unanswered).not.toContain(answered);
    // At or under the ceiling: the gate is green.
    const gate = execFileSync('pnpm', ['-C', server, 'lint:restrooms'], { encoding: 'utf8', env: { ...process.env, NODE_OPTIONS: '' } });
    expect(gate).not.toMatch(/above the ceiling/);
  });

  it('step 30 [short · player] — asleep with a rising need: you wake needing to go now', async () => {
    const sam = await fresh('sam', BAR);
    await holds(sam, { bladderL: 0.44, bowelKg: 0 });
    expectOk((await say(sam, 'lie')).r);
    expectOk((await say(sam, 'sleep')).r);
    expect((await bodyRow(sam)).words).toContain('asleep');
    await sam.drainProse();
    let woke = '';
    for (let i = 0; i < 4 && !hasLine(woke, LINES.wake); i++) {
      await advanceWorldClock('15 minutes');
      await bodyRow(sam);
      woke += `\n${await heard(sam, 1_500)}`;
    }
    expectLine(woke.trim(), LINES.wake);
    expect((await bodyRow(sam)).words ?? []).not.toContain('asleep');
    sam.close();
  });

  it('step 31 [short · player] — a long night’s logout: on the first beat you could use a restroom, no more than a night’s worth — and the new places in their own light at night', async () => {
    // Everyone signs out for the night: a long jump with a body awake at
    // *need to go now* is the limit's eighteen hours (step 18), not a night.
    let tom = await fresh('tom', RESTROOM);
    await holds(tom, { bladderL: 0, bowelKg: 0 });
    for (const s of open.values()) if (s.isOpen()) s.close();
    await advanceToHour(23);
    await nourishCast(STEW).catch(() => undefined);
    // Signed in again: what the first beat says arrives with the arrival (never drained).
    tom = await Session.open(tom.handle, { startLocation: RESTROOM });
    open.set(tom.handle, tom);
    const row = await bodyRow(tom);
    expect(row.relief).toBe('could');
    const first = `${squash(tom.arrival())}\n${await heard(tom, 1_500)}`;
    expectLine(first, LINES.could);
    const b = await (async () => {
      await founderAt(RESTROOM);
      return bodyOf(tom.handle);
    })();
    // A night's worth, never a day's: *could use a restroom*, under *need to go*.
    expect(b.elimination?.urge).toBe('could');
    // ⭐ Light: the restroom at 23:00 in its own lamp.
    expectLine((await say(tom, 'look')).text, LINES.restroomLook);
    // The café's minted restroom, the convenience, and the Sump's restroom at night.
    tom = await at(tom.handle, CAFE);
    expectLine((await say(tom, 'go restroom')).text, LINES.dropIn);
    expectLine((await say(tom, 'out')).text, LINES.outOfRestroom);
    tom = await at(tom.handle, CONVENIENCE);
    expect((await say(tom, 'look')).text).toMatch(/A tiled municipal room down three worn steps/);
    tom = await at(tom.handle, SUMP_RESTROOM);
    expect((await say(tom, 'look')).text).toMatch(/A narrow brick room with one stall of scarred green boards/);
    tom.close();
    ana = await at(ana.handle, LOUNGE);
    bo = await at(bo.handle, RESTROOM);
    pat = await at(pat.handle, RESTROOM);
    for (const s of [ana, bo, pat]) await nourish(s);
  });

  it('step 32 [instant · staged] — a dropped connection in a locked stall walks out; the stall is free', async () => {
    const uma = await fresh('uma', RESTROOM);
    expectLine((await say(uma, 'go stall')).text, LINES.intoStall);
    expectLine((await say(uma, 'lock stall')).text, LINES.lockStall);
    await bo.drainProse();
    uma.drop();
    const seen = await until(bo, /steps out of a stall\./, 15_000);
    expect(seen).toMatch(new RegExp(`${uma.handle} steps out of a stall\\.`, 'i'));
    // Free: with the other two taken, Bo walks into the one Uma was bolted in.
    const c1 = await fresh('c1', RESTROOM);
    const c2 = await fresh('c2', RESTROOM);
    for (const c of [c1, c2]) expectLine((await say(c, 'go stall')).text, LINES.intoStall);
    expectLine((await say(bo, 'go stall')).text, LINES.intoStall);
    for (const c of [c1, c2, bo]) expectOk((await say(c, 'out')).r);
    c1.close();
    c2.close();
  });

  /** Wyn — a Terminus room with a toilet in it (33, 34). */
  let wyn: Session;

  it('step 33 [instant · player] — a chamber pot: `relieve in pot`; `pour pot into toilet` flushes it', async () => {
    // The room's toilet (deviation recorded above): the founder clones one in.
    founder = await founderAt(REGISTRY_OFFICE);
    expectOk((await say(founder, `clone ${TOILET} --here`)).r);
    wyn = await fresh('wyn', REGISTRY_OFFICE);
    const pot = await hand(wyn, POT);
    await holds(wyn, { bladderL: 0.3, bowelKg: 0 });
    expectLine((await say(wyn, `relieve in #${pot}`)).text, LINES.usePot);
    expectLine((await say(wyn, `relieve in #${pot}`)).text, LINES.notDue);
    const before = await outfallLoad();
    const poured = await say(wyn, `pour #${pot} into toilet`);
    expectOk(poured.r);
    expect(poured.text).toMatch(/flush/i);
    expect(await ev<boolean>(`StuffApi.findById('${pot}').isBulkEmpty('interior')`, '/world/terminus')).toBe(true);
    expect(await outfallLoad()).toBeGreaterThan(before);
  });

  it('step 34 [instant · player] — a Terminus toilet: `relieve` flushes, and the outfall’s load rose downstream', async () => {
    await holds(wyn, { bladderL: 0.3, bowelKg: 0.1 });
    const before = await outfallLoad();
    expect((await say(wyn, 'relieve')).text).toMatch(new RegExp(`^${LINES.flushed}`));
    expect(await outfallLoad()).toBeGreaterThan(before);
  });

  it('step 35 [short · staged] — Dave on stage with a rising need: he steps away, and comes back washed', async () => {
    // Dave keeps the office in the afternoon.
    await quietlyTo(14);
    const xan = await fresh('xan', OFFICE);
    // A witness at the basins, to see him wash.
    const yul = await fresh('yul', RESTROOM);
    expect(await ev<string>(`StuffApi.findByTemplatePath('${DAVE}')?.getEnclosingPlace()?.getTemplatePath() ?? ''`)).toBe(OFFICE);
    // Fed and watered (setup), so nothing but the need presses past the cold of the office.
    await nourishCast(DAVE);
    // At *need to go now*: pressing, so it outranks the cold the office leaves him in.
    await stage(DAVE, 'setBladderL', 0.47);
    // …held only now, not since the drive began (a day awake at *now* is the limit, step 18).
    await stage(DAVE, 'setUrgentDwellS', 0);
    await xan.drainProse();
    let seen = '';
    for (let i = 0; i < 30 && !/comes back\./.test(seen); i++) {
      await ev(`StuffApi.findByTemplatePath('${DAVE}').fireBeat('/lib/behavior/fends')`);
      seen += `\n${squash(await xan.listen(2_500, { sinceDrain: true }))}`;
    }
    note(`step 35: the office heard → ${seen.trim().replace(/\n/g, ' ⏎ ')}`);
    // Dave by name to one who knows him; by his look to a stranger (Xan).
    expect(seen).toMatch(/^(Dave|An? [^\n]+) steps away\.$/m);
    expect(seen).toMatch(/^(Dave|An? [^\n]+) comes back\.$/m);
    const dave = await bodyOf(DAVE);
    expect(dave.elimination?.bladderL ?? 1).toBeLessThan(0.05);
    // Washed (the bar's norm says staff wash): the restroom saw him at the basin.
    const basin = await heard(yul, 500);
    expect(basin).toMatch(/washes their hands\./);
    xan.close();
    yul.close();
  });

  it('step 36 [short · staged] — an animal soils the floor where it stands, indoors and out; a housetrained one does not', async () => {
    /** Stage a full bladder on the animal, let two game minutes pass, and read where it stands. */
    const goes = async (animal: string, parcel: string): Promise<{ at: string; urine: number; bladderL: number }> => {
      await stage(animal, 'setBladderL', 0.5);
      await advanceWorldClock('2 minutes');
      const b = await bodyOf(animal);
      const read = await ev<{ at: string; urine: number }>(
        `(() => { const a = ${animal.startsWith('#') ? `StuffApi.findById('${animal.slice(1)}')` : `StuffApi.findByTemplatePath('${animal}')`}; ` +
          `const room = a.getContainer(); const f = room.getFloor ? room.getFloor() : null; ` +
          `return { at: room.getTemplatePath(), urine: (f ?? room).soilLoad('/platform/dirt/urine', '') }; })()`,
        parcel,
      );
      return { ...read, bladderL: b.elimination?.bladderL ?? 1 };
    };
    // Indoors: a cat cloned into the testbed hall.
    founder = await founderAt(TESTBED_HALL);
    const cloned = (await say(founder, 'clone /world/testbed/agent/cat --here')).text;
    const indoorCat = /→ [^(]*\(([^)]+)\)/.exec(cloned)?.[1] ?? '';
    expect(indoorCat, cloned).not.toBe('');
    const inside = await goes(`#${indoorCat}`, '/world/testbed');
    note(`step 36 indoors: ${JSON.stringify(inside)}`);
    expect(inside.at).toBe(TESTBED_HALL);
    expect(inside.bladderL).toBeLessThan(0.05);
    expect(inside.urine).toBeGreaterThan(0);
    // Outdoors: the same kind in the yard — the ground takes it.
    founder = await founderAt(TESTBED_YARD);
    const out = (await say(founder, 'clone /world/testbed/agent/cat --here')).text;
    const outdoorCat = /→ [^(]*\(([^)]+)\)/.exec(out)?.[1] ?? '';
    expect(outdoorCat, out).not.toBe('');
    const outside = await goes(`#${outdoorCat}`, '/world/testbed');
    note(`step 36 outdoors: ${JSON.stringify(outside)}`);
    expect(outside.bladderL).toBeLessThan(0.05);
    expect(outside.urine).toBeGreaterThan(0);
    // Pilot is housetrained: his need goes off stage, and nothing is on the floor.
    // Pilot is cast nowhere yet (his walks are the pets build's): one is cloned into the bar.
    founder = await founderAt(BAR);
    const p = (await say(founder, `clone ${PILOT} --here`)).text;
    const pilotId = /→ [^(]*\(([^)]+)\)/.exec(p)?.[1] ?? '';
    expect(pilotId, p).not.toBe('');
    const pilot = await goes(`#${pilotId}`, '/world/lounge');
    note(`step 36 Pilot: ${JSON.stringify(pilot)}`);
    expect(pilot.bladderL).toBeLessThan(0.05);
    expect(pilot.urine).toBe(0);
  });

  it('step 37 [instant · staged] — a shade and Stew never need to go: `relieve` → you don’t do that', async () => {
    const ghost = await fresh('ghost', RESTROOM);
    expect((await say(founder, `testharness species ${ghost.handle} ${SHADE}`, 300)).r.status).toBe('ok');
    await holds(ghost, { bladderL: 0.4 });
    await advanceWorldClock('30 minutes');
    const b = await bodyOf(ghost.handle);
    expect(b.elimination?.producesWaste ?? false).toBe(false);
    expect((await bodyRow(ghost)).relief).toBeUndefined();
    expectLine((await say(ghost, 'relieve')).text, LINES.doesNot);
    const stew = await bodyOf(STEW);
    expect(stew.elimination?.producesWaste ?? false).toBe(false);
    expect(stew.elimination?.bladderL ?? 0).toBe(0);
    ghost.close();
  });

  it('step 38 [instant · staged] — the setting off: no body fills; `relieve` → you don’t do that', async () => {
    const zed = await fresh('zed', RESTROOM);
    await holds(zed, { bladderL: 0, bowelKg: 0 });
    const set = await say(founder, 'testharness setting body.relief.mode off', 300);
    expectOk(set.r);
    try {
      await advanceWorldClock('1 hour');
      const b = await bodyOf(zed.handle);
      expect(b.elimination?.bladderL ?? 1).toBe(0);
      expectLine((await say(zed, 'relieve')).text, LINES.doesNot);
    } finally {
      expectOk((await say(founder, 'testharness setting body.relief.mode on', 300)).r);
    }
    zed.close();
  });

  it('step 39 [instant · staged] — #364: a muted, accused character, nourished, ten game hours on: alive, watered as anyone', async () => {
    founder = await founderAt(BAR);
    const cop = await fresh('cop', BAR, { accountAgeS: 86_400 });
    const acc = await fresh('acc', BAR, { accountAgeS: 86_400 });
    const ctl = await fresh('ctl', BAR, { accountAgeS: 86_400 });
    for (const s of [cop, acc]) {
      expectOk(await s.cmd('introduce'));
      await s.cmd('chat join help');
    }
    expectOk(await founder.cmd(`house appoint ${cop.handle} to member at /guild/moderators`));
    expectOk(await founder.cmd(`house appoint ${cop.handle} to constable at /compact/executive/organization/constabulary`));
    const muted = await say(cop, `mod mute ${acc.handle} --in help --for 1h --rule 2 --propose 1d`, 1_000);
    expectOk(muted.r);
    expect(muted.text).toMatch(/case/i);
    for (const s of [acc, ctl]) {
      await dress(s);
      await nourish(s);
    }
    await advanceWorldClock('10 hours');
    await nourishCast(STEW).catch(() => undefined);
    for (const s of open.values()) if (s.isOpen() && s !== acc && s !== ctl) await nourish(s).catch(() => undefined);
    const a = await bodyOf(acc.handle);
    const c = await bodyOf(ctl.handle);
    note(`step 39: accused ${JSON.stringify(a.reserves)} alive ${a.alive}; control ${JSON.stringify(c.reserves)}`);
    expect(a.alive).toBe(true);
    expect(Math.abs((a.reserves?.hydration ?? 0) - (c.reserves?.hydration ?? 100))).toBeLessThan(2);
    for (const s of [cop, acc, ctl]) s.close();
  });

  it('step 40 [short · staged] — #317: eight game hours, a shivering body spends more food than a warm one', async () => {
    const warm = await fresh('warm', TESTBED_HALL);
    const cold = await fresh('cold', TESTBED_HALL);
    await dress(warm);
    for (const s of [warm, cold]) await nourish(s);
    await advanceWorldClock('8 hours');
    await nourishCast(STEW).catch(() => undefined);
    for (const s of open.values()) if (s.isOpen() && s !== warm && s !== cold) await nourish(s).catch(() => undefined);
    const w = await bodyOf(warm.handle);
    const c = await bodyOf(cold.handle);
    note(`step 40: warm ${JSON.stringify(w.reserves)} · shivering ${JSON.stringify(c.reserves)}`);
    expect(c.reserves?.satiation ?? 100).toBeLessThan(w.reserves?.satiation ?? 0);
    for (const s of [warm, cold]) s.close();
  });

  it('step 41 [short · staged] — at need to go now a mind steadies more slowly than after going; a shade is untouched', async () => {
    const held = await fresh('held', RESTROOM);
    const went = await fresh('went', RESTROOM);
    const shade = await fresh('shade', RESTROOM);
    expect((await say(founder, `testharness species ${shade.handle} ${SHADE}`, 300)).r.status).toBe('ok');
    for (const s of [held, went, shade]) {
      await dress(s);
      await holds(s, { bladderL: 0.48, bowelKg: 0 });
      expect((await say(founder, `testharness mind ${s.handle} 50`, 300)).text).toMatch(/mind —/);
    }
    expectLine((await say(went, 'go stall')).text, LINES.intoStall);
    expect((await say(went, 'relieve')).text).toMatch(new RegExp(`^${LINES.flushed}`));
    await advanceWorldClock('30 minutes');
    const h = (await bodyOf(held.handle)).mind?.pct ?? 0;
    const g = (await bodyOf(went.handle)).mind?.pct ?? 0;
    const sh = (await bodyOf(shade.handle)).mind?.pct ?? 0;
    note(`step 41: held ${h} · went ${g} · shade ${sh}`);
    expect(h).toBeLessThan(g);
    expect(sh).toBeGreaterThan(h);
    for (const s of [held, went, shade]) s.close();
  });

  it('step 42 [instant · player] — bread and prunes against milk of the same mass: the first goes more', async () => {
    const pru = await fresh('pru', BAR);
    const mil = await fresh('mil', BAR);
    for (const s of [pru, mil]) await holds(s, { bladderL: 0, bowelKg: 0 });
    const loaf = await hand(pru, LOAF);
    const prunes = await hand(pru, PRUNES);
    const kg = await ev<number>(
      `StuffApi.findById('${loaf}').getMass().rawValue() + StuffApi.findById('${prunes}').getMass().rawValue()`,
    );
    expectOk((await say(pru, `eat #${loaf}`)).r);
    expectOk((await say(pru, `eat #${prunes}`)).r);
    // The same mass of milk (a litre of milk is about a kilogram), by the cup.
    for (let left = kg; left > 0.005; left -= 0.3) {
      const cup = await hand(mil, CUP, { interiorMaterial: MILK, interiorAmount: Math.min(0.3, left) });
      expectOk((await say(mil, `drink #${cup}`, 200)).r);
    }
    // The residue is counted at the swallow and moves to the bowel as it goes through: an hour shows it.
    await advanceWorldClock('1 hour');
    const read = async (s: Session): Promise<number> =>
      ev<number>(`(() => { const b = StuffApi.findById('${await idOf(s)}'); return b.getGutTransitKg() + b.getBowelKg(); })()`);
    const a = await read(pru);
    const b = await read(mil);
    note(`step 42: ${kg} kg each — bread and prunes leave ${a} kg to go, milk ${b} kg`);
    expect(a).toBeGreaterThan(b);
    for (const s of [pru, mil]) s.close();
  });

  it('step 43 [instant · player] — well watered: pale; short of water: dark', async () => {
    const ula = await fresh('ula', RESTROOM);
    expectLine((await say(ula, 'go stall')).text, LINES.intoStall);
    await water(ula, 100);
    await holds(ula, { bladderL: 0.3, bowelKg: 0 });
    expectLines((await say(ula, 'relieve')).text, flushedWith('pale'));
    await water(ula, 20);
    await holds(ula, { bladderL: 0.3, bowelKg: 0 });
    expectLines((await say(ula, 'relieve')).text, flushedWith('dark'));
    expectOk((await say(ula, 'out')).r);
    ula.close();
  });

  /** Sal — salmonella (44–47); Tess — drinks what Sal made (46). */
  let sal: Session;
  let salDrink = '';
  let cleanDrink = '';

  it('step 44 [short · staged] — salmonella: the cramp, recurring; each `relieve` drains water; the hands carry it', async () => {
    sal = await fresh('sal', RESTROOM);
    await dress(sal);
    await nourish(sal);
    const infected = await say(founder, `testharness afflict ${sal.handle} ${SALMONELLA}`, 300);
    expectOk(infected.r);
    await sal.drainProse();
    // The incubation is six game hours.
    await advanceWorldClock('6 hours');
    await nourishCast(STEW).catch(() => undefined);
    for (const s of open.values()) if (s.isOpen() && s !== sal) await nourish(s).catch(() => undefined);
    let cramp = '';
    for (let i = 0; i < 8 && !hasLine(cramp, LINES.cramp); i++) {
      await advanceWorldClock('20 minutes');
      await bodyRow(sal);
      cramp += `\n${await heard(sal, 1_200)}`;
    }
    expectLine(cramp.trim(), LINES.cramp);
    expect((await bodyOf(sal.handle)).conditions.map((c) => c.templatePath)).toContain(SALMONELLA);
    expectLine((await say(sal, 'go stall')).text, LINES.intoStall);
    const water1 = (await bodyOf(sal.handle)).reserves?.hydration ?? 0;
    expect((await say(sal, 'relieve')).text).toMatch(new RegExp(`^${LINES.flushed}`));
    let again = '';
    for (let i = 0; i < 8 && !hasLine(again, LINES.cramp); i++) {
      await advanceWorldClock('20 minutes');
      await bodyRow(sal);
      again += `\n${await heard(sal, 1_200)}`;
    }
    expectLine(again.trim(), LINES.cramp);
    expect((await say(sal, 'relieve')).text).toMatch(new RegExp(`^${LINES.flushed}`));
    const water2 = (await bodyOf(sal.handle)).reserves?.hydration ?? 100;
    note(`step 44: hydration ${water1} → ${water2}`);
    expect(water2).toBeLessThan(water1);
    const hands = await ev<string[]>(`StuffApi.findById('${await idOf(sal)}').handInoculum().organisms()`);
    expect(hands).toContain('salmonella');
    expectOk((await say(sal, 'out')).r);
  });

  it('step 45 [instant · staged] — unwashed, Sal makes a drink and it carries the pathogen; washed first, it does not', async () => {
    sal = await at(sal.handle, BAR);
    await say(founder, `testharness competence ${sal.handle} bartending competent`, 200);
    // The hand build first (the deed: `mix` makes only what the hands have
    // made): the grocer's coffee poured into a shaker and strained into a mug.
    const shaker = await hand(sal, '/trade/hospitality/thing/shaker');
    const bag = await hand(sal, COFFEE);
    const mug1 = await hand(sal, MUG);
    expectOk((await say(sal, `pour #${bag} into #${shaker} --amount 250ml`, 1_500)).r);
    const strained = await say(sal, `strain #${shaker} into #${mug1}`, 4_000);
    expectOk(strained.r);
    expect(strained.text).toMatch(/You've worked out how to mix Coffee/);
    for (const t of [shaker, mug1]) await sal.cmd(`drop #${t}`);
    /** `mix coffee` from the bag in hand: the new mug's id (the batch Sal made). */
    const make = async (): Promise<string> => {
      const MUGS =
        `(() => { const s = StuffApi.findById('${await idOf(sal)}'); return [...s.getContents(), ...s.getContainer().getContents()]` +
        `.filter((m) => m.getTemplatePath() === '${MUG}'); })()`;
      const before = await ev<string[]>(`${MUGS}.map((m) => m.stuffId)`);
      // Each drink from a fresh bag of the grocer's coffee (half a kilo pours two).
      await hand(sal, COFFEE);
      const r = await sal.cmd('mix coffee');
      note(`step 45 mix → ${squash(await r.said())}`);
      expectOk(r);
      await engaged(sal, r);
      const after = await ev<string[]>(`${MUGS}.filter((m) => !m.isBulkEmpty('interior')).map((m) => m.stuffId)`);
      const made = after.filter((id) => !before.includes(id));
      expect(made, `one mug made: ${JSON.stringify(after)}`).toHaveLength(1);
      return made[0]!;
    };
    salDrink = await make();
    const carried = await ev<Record<string, { from?: string }> | null>(
      `StuffApi.findById('${salDrink}').getBulkPayload('interior')?.handCarried ?? null`,
    );
    expect(carried?.salmonella?.from ?? '').toMatch(/\/platform\/agent\/Avatar\//);
    // Washed first, the same drink carries nothing of hers.
    sal = await at(sal.handle, RESTROOM);
    const w = await sal.cmd('wash');
    await engaged(sal, w);
    sal = await at(sal.handle, BAR);
    cleanDrink = await make();
    const clean = await ev<unknown>(`StuffApi.findById('${cleanDrink}').getBulkPayload('interior')?.handCarried ?? null`);
    expect(clean).toBeNull();
  });

  it('step 46 [short · staged] — Typhoid Mary: the drinker falls ill, it is traced, Sal’s chronicle tells it and her renown falls', async () => {
    const tess = await fresh('tess', BAR);
    for (const s of [sal, tess]) expectOk(await s.cmd('introduce'));
    await dress(tess);
    // Sal sets it before her on the bar; Tess takes it up.
    if (await ev<boolean>(`StuffApi.findById('${salDrink}').getContainer() === StuffApi.findById('${await idOf(sal)}')`)) {
      expectOk((await say(sal, `drop #${salDrink}`)).r);
    }
    expectOk((await say(tess, `get #${salDrink}`)).r);
    expectOk((await say(tess, `drink #${salDrink}`)).r);
    const renown = async (): Promise<number> =>
      ev<number>(`RenownApi.recompute().then(() => RenownApi.renownOf(StuffApi.findById('${await idOf(sal)}').getIdentityPath()))`);
    const before = await renown();
    await advanceWorldClock('7 hours');
    await nourishCast(STEW).catch(() => undefined);
    for (const s of open.values()) if (s.isOpen() && s !== tess) await nourish(s).catch(() => undefined);
    const t = await bodyOf(tess.handle);
    expect(t.conditions.map((c) => c.templatePath)).toContain(SALMONELLA);
    const told = new RegExp(`The salmonella that laid ${tess.handle} low came from ${sal.handle}'s hands\\.`, 'i');
    expect(await chronicle(sal, told)).toMatch(told);
    expect(await chronicle(tess, told)).toMatch(told);
    const after = await renown();
    note(`step 46: Sal's renown ${before} → ${after}`);
    expect(after).toBeLessThan(before);
    tess.close();
  });

  it('step 47 [instant · staged] — the infected waste carries it: into the sewer, and onto a floor', async () => {
    // The sewer: Sal at the Terminus room's toilet (step 33's).
    sal = await at(sal.handle, REGISTRY_OFFICE);
    await holds(sal, { bladderL: 0.2, bowelKg: 0.1 });
    expect((await say(sal, 'relieve')).text).toMatch(new RegExp(`^${LINES.flushed}`));
    const sewer = await ev<string[]>(`StuffApi.findByTemplatePath('${OUTFALL}').receivedCarrying().organisms()`, '/world/terminus');
    expect(sewer).toContain('salmonella');
    // A floor: `relieve here` at the Sump's bar.
    sal = await at(sal.handle, SUMP_BAR);
    await holds(sal, { bladderL: 0.2, bowelKg: 0.1 });
    expectLine((await say(sal, 'relieve here')).text, LINES.here);
    const floor = await ev<string[]>(
      `StuffApi.findByTemplatePath('${SUMP_BAR}').getFloor().carriedLoadsAt().organisms()`,
      '/world/terminus',
    );
    expect(floor).toContain('salmonella');
  });

  it('step 48 [instant · staged] — Fouling Someone’s Doorstep: `relieve here` in another player’s home is harm on the record', async () => {
    const own = await fresh('own', COTTAGE, { parcels: ['/world/newbie-wilds'] });
    const fen = await fresh('fen', COTTAGE);
    for (const s of [own, fen]) expectOk(await s.cmd('introduce'));
    await holds(fen, { bladderL: 0.3, bowelKg: 0.1 });
    expectLine((await say(fen, 'relieve here')).text, LINES.here);
    const told = new RegExp(`${fen.handle} fouled ${own.handle}'s home\\.`, 'i');
    expect(await chronicle(fen, told)).toMatch(told);
    expect(await chronicle(own, told)).toMatch(told);
    own.close();
    fen.close();
  });

  it('step 49 [instant · player] — restart: everything survives as it was', async () => {
    // What stands before: a body's fill, a soiled floor and an unflushed bowl,
    // a cup of urine, a stall's toilet worn, the paper, the box, the tropes.
    ana = await at(ana.handle, RESTROOM);
    await holds(ana, { bladderL: 0.25, bowelKg: 0.07 });
    await cleanRestroomFloor();
    let kit = await fresh('kit', RESTROOM);
    // The lost-and-found box: Kit's scarf, left in the lounge and carried down by Stew.
    kit = await at(kit.handle, LOUNGE);
    const scarf = await hand(kit, SCARF);
    expectOk((await say(kit, `drop #${scarf}`)).r);
    ana = await at(ana.handle, LOUNGE);
    kit = await at(kit.handle, BAR);
    await stewTo('/world/lounge/place/lounge');
    const carried = await stewUntil([{ s: ana, line: LINES.stewScarf }], 12);
    expectLine(carried.get(ana) ?? '', LINES.stewScarf);
    await stewTo(BAR);
    for (let i = 0; i < 3; i++) await stewBeat();
    const BOX = `StuffApi.findByTemplatePath('/world/lounge/thing/lost-and-found').getContents().map((t) => t.getTemplatePath())`;
    expect(await ev<string[]>(BOX)).toContain(SCARF);
    kit = await at(kit.handle, RESTROOM);
    await holds(kit, { bladderL: 0.3, bowelKg: 0.1 });
    expectLine((await say(kit, 'relieve here')).text, LINES.here);
    expectLine((await say(kit, 'go stall')).text, LINES.intoStall);
    const worn = await toiletHere(kit);
    const kitStall = await ev<string>(`StuffApi.findById('${await idOf(kit)}').getContainer().stuffId`);
    const nth = (await stalls()).indexOf(kitStall);
    expect(nth).toBeGreaterThanOrEqual(0);
    // Runtime ids do not survive a restart: the worn toilet is read back by its stall's place in the room.
    const WORN = `StuffApi.findByTemplatePath('${RESTROOM}').getContents().filter((t) => t.getTemplatePath() === '/stuff/thing/fixture/stall')[${nth}]` +
      `.getContents().find((t) => t.getTemplatePath() === '${TOILET}')`;
    await stage(`#${worn}`, 'wear', 0.75);
    await holds(kit, { bladderL: 0.3, bowelKg: 0.1 });
    expectLine((await say(kit, 'relieve')).text, LINES.wontFlush);
    expectOk((await say(kit, 'out')).r);
    const sheets = await ev<number[]>(
      `StuffApi.findByTemplatePath('${RESTROOM}').getContents().filter((t) => t.getTemplatePath() === '/stuff/thing/fixture/stall')` +
        `.map((st) => st.getContents().find((h) => h.getTemplatePath() === '/stuff/thing/fixture/paper-holder')?.getContents().reduce((n, r) => n + (r.getQuantity?.() ?? 0), 0) ?? -1)`,
    );
    const leftBy = await ev<unknown[]>(`StuffApi.findByTemplatePath('${RESTROOM}').getFloor().leftByAt()`);
    const cupHolds = await ev<number>(
      `StuffApi.findById('${await idOf(ana)}').getContents().find((t) => t.getTemplatePath() === '${CUP}')?.getBulkAmount('interior').rawValue() ?? -1`,
    );
    ned = await at(ned.handle, RESTROOM);
    const tellings = await chronicle(ned);
    note(`step 49 before: sheets ${JSON.stringify(sheets)} leftBy ${JSON.stringify(leftBy)} cup ${cupHolds} worn stall ${nth}`);
    expect(await ev<boolean>(`${WORN}.isBroken()`)).toBe(true);
    void worn;
    expect(cupHolds).toBeGreaterThan(0);
    for (const s of open.values()) if (s.isOpen()) s.close();
    const stop = await restartWorld();
    expect(stop?.killed ?? false).toBe(false);
    await founderAt(RESTROOM);
    // A restored world answers slowly at first: wait until it answers.
    for (let i = 0; i < 10; i++) {
      const ok = await founder.cmd('look').then((r) => r.status === 'ok').catch(() => false);
      if (ok) break;
    }
    ana = await at(ana.handle, RESTROOM);
    // Bladders and bowels.
    const a = await bodyOf(ana.handle);
    expect(a.elimination?.bladderL ?? 0).toBeGreaterThanOrEqual(0.25);
    expect(a.elimination?.bowelKg ?? 0).toBeGreaterThanOrEqual(0.07);
    // A soiled floor (and who left it), an unflushed bowl, a worn toilet.
    expect((await say(ana, 'look floor')).text).toMatch(/urine-stained|fouled/);
    expect(await ev<unknown[]>(`StuffApi.findByTemplatePath('${RESTROOM}').getFloor().leftByAt()`)).toEqual(leftBy);
    expect(await ev<boolean>(`${WORN}.isBroken()`)).toBe(true);
    expect(await ev<number>(`${WORN}.getBulkAmount('interior').rawValue()`)).toBeGreaterThan(0);
    // A cup of urine.
    expect(
      await ev<number>(
        `StuffApi.findById('${await idOf(ana)}').getContents().find((t) => t.getTemplatePath() === '${CUP}')?.getBulkAmount('interior').rawValue() ?? -1`,
      ),
    ).toBeCloseTo(cupHolds, 3);
    // The supplies' stock.
    expect(
      await ev<number[]>(
        `StuffApi.findByTemplatePath('${RESTROOM}').getContents().filter((t) => t.getTemplatePath() === '/stuff/thing/fixture/stall')` +
          `.map((st) => st.getContents().find((h) => h.getTemplatePath() === '/stuff/thing/fixture/paper-holder')?.getContents().reduce((n, r) => n + (r.getQuantity?.() ?? 0), 0) ?? -1)`,
      ),
    ).toEqual(sheets);
    // The lost-and-found box still holds Kit's scarf, for Kit alone.
    expect(await ev<string[]>(`StuffApi.singleton('/world/lounge/thing/lost-and-found').then((b) => b.getContents().map((t) => t.getTemplatePath()))`)).toContain(SCARF);
    kit = await at(kit.handle, BAR);
    const back = await say(kit, 'get scarf from box');
    expectLine(back.text, 'You pick up a wool scarf.');
    // Stew on his round: standing in a lounge room, and his beat acts.
    const stewAt = await ev<string>(`StuffApi.findByTemplatePath('${STEW}')?.getEnclosingPlace()?.getTemplatePath() ?? ''`);
    expect([BAR, RESTROOM, '/world/lounge/place/lounge']).toContain(stewAt);
    await stewBeat();
    // The tropes told.
    ned = await at(ned.handle, RESTROOM);
    // A world just restored answers its first reads slowly.
    const toldAfter = squash(await (await ned.cmd('chronicle', { timeoutMs: 180_000 })).said());
    const told = (t: string): string[] => t.match(/[^.]*worse than they found it[^.]*\./g) ?? [];
    expect(told(tellings).length).toBeGreaterThan(0);
    expect(told(toldAfter)).toEqual(told(tellings));
    // The café's door leads to the same minted restroom, empty and clean.
    const dee = await fresh('dee', CAFE);
    const went = (await say(dee, 'go restroom')).text;
    expectLine(went, LINES.intoRestroom);
    expectLine(went, LINES.dropIn);
    expect((await say(dee, 'look floor')).text).not.toMatch(/urine-stained|fouled/);
    expectLine((await say(dee, 'out')).text, LINES.outOfRestroom);
  }, 900_000); // a restart: the stop's save, a cold boot (~3 min) and the reads after it
});
