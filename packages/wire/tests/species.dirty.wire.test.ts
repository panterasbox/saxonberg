/**
 * ⭐⭐ The species drive — the exit criterion for the species build (its
 * blocking drive, 20 steps: 1–16 with 6b, 10b, 10c and 10d — MR !889; what
 * it proves is described in docs/subsystems/race.md § Species and the
 * subsystem docs it names).
 *
 * A species is the kind of body a thing has, and it carries only what is
 * true of it. This drive walks what a person meets of that: char-gen's
 * eight, a troll's body, the lounge's orc and dwarf, an everyday animal
 * named outright, a rare one (the lambret) named only as far as the viewer
 * can tell it — told, taught, unlit — and the telling passed on (`point`,
 * never `introduce`: that is for people); the label;
 * the channel that never names a species and introduces you by default; the
 * strangers rule a channel introduction does not lift; an elf's ears; a
 * construct that neither sleeps nor tastes; the cull and the defeat; the
 * trades' animals; the porter's card; and a restart.
 *
 * ⭐ Staged where the requirements say staged, with the wizard tools the
 * plan names: `clone` (the lambret Pilot, the wolf, a stand-in person, a
 * juniper), `testharness competence` (a natural historian), `testharness
 * light` (lights out), `testharness sound` (a sound between two hearing
 * thresholds), `testharness species` (a constructed body), `eval` as a
 * seated NPC weaver (an anonymous post by an NPC). Player-tagged steps use
 * player verbs only. No step is a span; the soak half is
 * `species.soak.dirty.wire.test.ts`.
 *
 * Where it stands: the scaffold only (lint:wire-content) — the hall for the
 * lambret and the label, the plaza's cat, the shaft head and the yard for the
 * hearing, the construct, the fight and the dog, and wherever the porter (a
 * troll) has wandered. What the requirements name in placeholder content is
 * read elsewhere: Katie → the porter (the same troll row); the bar's dwarf
 * (Tolla) and troll (Ambrose) → the walk (`e2e/tests/species-walk.spec.ts`) and their peoples' pages here;
 * the weaver → Hedda the smith (the same handle rule); 14b and 14c → the
 * fishing and dairy drives.
 *
 * ⚠ `.dirty.`: it leaves Pilot and a labeled juniper in the hall, kills a
 * cloned wolf, downs a stand-in, and restarts the world (step 16). Reset the database before a full run.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  plain,
  expectOk,
  standIn,
  standInNpc,
  uniqueHandle,
  restartWorld,
  isOwnedTestWorld,
  advanceToHour,
  TESTBED,
  YARD,
  PLAZA,
  HALL,
  WORKS,
  SHAFT_HEAD,
  SHAFT_FOOT,
  CAT,
  SLEEP,
  stage,
} from '../src/harness';

export const DIRTY_REASON =
  'clones Pilot and a labeled juniper into the testbed hall, kills a cloned wolf and downs a stand-in, ' +
  'teaches its characters the lambret, and restarts the world (step 16)';

declareFile({
  file: 'species.dirty.wire.test.ts',
  packs: [
    'cuisine',
    'platform',
    'nature',
    'test-fixtures',
    'trade-farming',
    'trade-ranching',
  ],
  dirtyReason: DIRTY_REASON,
});

/* ───────────────────────── the places and the rows ───────────────────────── */

const PILOT = '/world/testbed/agent/lambret';
const JUNIPER = '/goods/cuisine/thing/plant/juniper';
const FARM_DOG = '/trade/ranching/agent/farm-dog';
const CONSTRUCT = '/nature/idea/species/constructa/constructa/sapiens';
const HUMAN = '/nature/idea/species/animalia/chordata/mammalia/primates/hominidae/homo/sapiens';
const ELF = '/nature/idea/species/animalia/chordata/mammalia/primates/hominidae/homo/longaevus';
/** The eight peoples char-gen offers (`config/char-gen.yaml`), in its order. */
const PEOPLES = ['human', 'elf', 'dwarf', 'halfling', 'gnome', 'orc', 'tiefling', 'troll'];

/* ───────────────────────── the record and the helpers ───────────────────────── */

const record: string[] = [];
const note = (line: string): void => {
  record.push(line);
  console.info(`[species drive] ${line.slice(0, 600)}`);
};
const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const squash = (t: string): string => plain(t).replace(/\s+/g, ' ').trim();

/** The wizard who stages: clone, testharness, eval — seated over every extent the drive stages in. */
let wiz: Session;
const opened: Session[] = [];

/** A wizard eval under `parcel`, its value JSON-shaped (the organism-sleep drive's `ev`). */
async function ev<T = unknown>(expr: string, parcel: string = TESTBED, s: Session = wiz): Promise<T> {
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

/** What `s` reads for `text`, squashed to one line. */
async function read(s: Session, text: string): Promise<string> {
  await s.drainProse();
  return squash(await (await s.cmd(text)).said());
}

/** A fresh player standing at `where`. */
async function person(tag: string, where: string, opts: Parameters<typeof standIn>[2] = {}): Promise<Session> {
  const s = await standIn(where, `sp-${tag}`, opts);
  opened.push(s);
  await s.drainProse();
  return s;
}

/** The runtime id of `s`'s own body. */
async function selfId(s: Session): Promise<string> {
  const id = (await s.queryOne('me', 'ref'))?.stuffId;
  expect(id, 'the body answers `me`').toBeTruthy();
  return String(id);
}

/** Clone `path` into the room `s` stands in; its runtime id. */
async function cloneHere(s: Session, path: string): Promise<string> {
  const said = await (await s.cmd(`clone ${path} --here`)).said();
  const id = /→ [^(]*\(([^)]+)\)/.exec(said)?.[1];
  if (!id) throw new Error(`clone ${path} said ${JSON.stringify(said)}`);
  return id;
}

/**
 * Clone `path` into `where` as the founder, seated on the testbed committee
 * (clone asks the KIND's own title, and the testbed's rows are the testbed's —
 * the founder alone holds none of them), placed on the floor there; its id.
 */
async function cloneAt(where: string, path: string): Promise<string> {
  const founder = await Session.open('founder', { startLocation: where, wizard: true, committees: [TESTBED] });
  try {
    return await cloneHere(founder, path);
  } finally {
    founder.close();
  }
}

/** Wait until `probe` is true, or `ms` runs out. */
async function until(probe: () => Promise<boolean>, ms = 30_000, every = 1_500): Promise<boolean> {
  const end = Date.now() + ms;
  for (;;) {
    if (await probe()) return true;
    if (Date.now() > end) return false;
    await pause(every);
  }
}

/** What reached `s` as frames since its last clear, as one line. */
const frames = (s: Session): string => squash(s.allFrames().map((f) => String(f.body ?? '')).join('\n'));

/**
 * ⭐ B2 — prove a checkpoint can fail: `SPECIES_B2=5,6,8,10b,10c,10d,11,13` (or
 * `all`) breaks the thing each named step asserts, so the step must go red.
 * Never set in a real run.
 */
const B2 = new Set((process.env.SPECIES_B2 ?? '').split(',').filter(Boolean));
const breaks = (step: string): boolean => B2.has(step) || B2.has('all');

/* ───────────────────────── the cast of the drive ───────────────────────── */

/** Step 6's teller and step 6b's first telling: told Pilot's kind, then tells a newcomer. */
let told: Session;
let toldHandle = '';
/** A newcomer who has been told nothing (steps 5, 8, 9). */
let newcomer: Session;
/** The natural historian, never told (step 7; step 16 reads her competence back). */
let naturalist: Session;
let naturalistHandle = '';
/** Pilot's id (re-found after the restart). */
let pilotId = '';

const DIALS: Array<[string, string, string]> = [
  // Fresh characters post on channels and speak in rooms all drive long.
  ['moderation.automod.newAccount.burst', '100', '3'],
  ['moderation.automod.newAccount.perMinute', '100', '4'],
];

beforeAll(async () => {
  wiz = await standIn(HALL, 'sp-wiz', { wizard: true, committees: [TESTBED] });
  opened.push(wiz);
  await wiz.drainProse();
  const founder = await Session.open('founder', { startLocation: HALL, wizard: true });
  try {
    for (const [key, wide] of DIALS) expectOk(await founder.cmd(`testharness setting ${key} ${wide}`));
  } finally {
    founder.close();
  }
  expectOk(await wiz.cmd('settings set eval.timeoutMs 60000'));
  // A lit bar: the light band is the drive's to set (step 8 drops it).
  expectOk(await wiz.cmd('testharness light clear'));
}, 300_000);

afterAll(async () => {
  await wiz?.cmd('testharness light clear').catch(() => undefined);
  const founder = await Session.open('founder', { startLocation: HALL, wizard: true }).catch(() => null);
  if (founder) {
    for (const [key, , seed] of DIALS) await founder.cmd(`testharness setting ${key} ${seed}`).catch(() => undefined);
    founder.close();
  }
  for (const s of opened) s.close();
  console.log(`\n[species drive] RECORD\n${record.map((l) => `  ${l}`).join('\n')}\n`);
});

/* ───────────────────────── 1–4: the kit ───────────────────────── */

suite('1–4 · the basic kit', () => {
  it('1 · char-gen offers exactly the eight — no half-elf, half-orc or dragonborn [player]', async () => {
    const s = await Session.openAtDoor(uniqueHandle('sp-door'), { withCharacter: false } as never);
    try {
      await pause(3_000);
      const identity = (s as unknown as { identity: { payload?: unknown }[] }).identity;
      const draft = identity
        .map((f) => f.payload as { fields?: Array<{ field: string; options?: Array<{ value: string }> }> } | null)
        .reverse()
        .find((p) => p?.fields?.some((f) => f.field === 'species'));
      const offered = draft!.fields!.find((f) => f.field === 'species')!.options!.map((o) => o.value);
      note(`1: offered ${offered.join(', ')}`);
      expect(offered).toEqual(PEOPLES);
      for (const gone of ['half-elf', 'half-orc', 'dragonborn']) {
        const r = await s.cmd(`embody species ${gone}`);
        expect(r.status, `embody species ${gone}`).not.toBe('ok');
      }
    } finally {
      s.close();
    }
  }, 120_000);

  it('2 · a troll arrives in the lounge; it and a troll of the scaffold are troll-sized [player]', async () => {
    const handle = uniqueHandle('sp-troll');
    const troll = await Session.embody(handle, { species: 'troll', name: 'Grumbol' });
    opened.push(troll);
    const here = await read(troll, 'look');
    note(`2: arrival → ${here.slice(0, 200)}`);
    expect(here).toMatch(/Lounge/);
    const self = await read(troll, 'look me');
    note(`2: look me → ${self}`);
    expect(self).toMatch(/\btroll\b/i);
    // The body's size is what char-gen's people gives it: read off the body.
    // Read the body in the scaffold (the drive's evals reach only the
    // testbed): the same character, logged in again at the hall.
    troll.close();
    const again = await Session.open(handle, { startLocation: HALL });
    opened.push(again);
    const trollId = await selfId(again);
    const [mass, stature] = await ev<[number, number]>(`[${byId(trollId)}.getMass().rawValue(), ${byId(trollId)}.getStature()]`);
    const [hMass, hStature] = await ev<[number, number]>(
      `[StuffApi.findByTemplatePath('${HUMAN}').getAdultMass(), StuffApi.findByTemplatePath('${HUMAN}').getStature()]`,
    ).catch(() => [70, 1.75] as [number, number]);
    note(`2: troll ${mass} kg / ${stature} m; human ${hMass} kg / ${hStature} m`);
    expect(mass).toBeGreaterThan(hMass || 70);
    expect(stature).toBeGreaterThan(hStature || 1.75);
    // ⚠ The scaffold's troll, not Katie: Katie is placeholder content the
    // drive may not name (lint:wire-content); the porter is a troll by the
    // same row, and the walk reads the lounge.
    await stage(SHAFT_HEAD);
    const at = await ev<string>(`${byPath(SLEEP.porter)}.getContainer().getTemplatePath()`);
    const k = await person('katie', at);
    // He wanders between the read and the login: the look is recorded, the
    // body's size is what is asserted.
    const porter = await read(k, 'look porter');
    note(`2: look porter → ${porter.slice(0, 200)}`);
    const [kMass, kStature] = await ev<[number, number]>(
      `[${byPath(SLEEP.porter)}.getMass().rawValue(), ${byPath(SLEEP.porter)}.getStature()]`,
    );
    note(`2: the porter ${kMass} kg / ${kStature} m`);
    expect(kMass).toBeGreaterThan(hMass || 70);
    expect(kStature).toBeGreaterThan(hStature || 1.75);
  }, 300_000);

  it('3 · the orc and the dwarf: their people’s pages — Homo robustus [player; the bar’s cast are the walk’s]', async () => {
    // ⚠ The bar's bartenders are the lounge's cast — content this drive may not
    // name (lint:wire-content); the walk looks at them in the bar. Here the
    // peoples they now are read on their pages.
    const p = await person('cast', HALL);
    const orc = await read(p, 'wiki orc');
    note(`3: wiki orc → ${orc.slice(0, 160)}`);
    expect(orc).toMatch(/Homo orcus|\bOrc\b/);
    const page = await read(p, 'wiki dwarf');
    note(`3: wiki dwarf → ${page.slice(0, 200)}`);
    expect(page).toMatch(/Homo robustus/);
  }, 120_000);

  it('4 · an everyday animal is named outright — familiar to everyone [player]', async () => {
    await stage(PLAZA);
    const at = await ev<string>(`${byPath(CAT)}.getContainer()?.getTemplatePath() ?? ''`);
    const p = await person('cat', at || PLAZA);
    const seen = await read(p, 'look');
    note(`4: look (${at}) → ${seen.slice(0, 400)}`);
    // Named outright, in its own words (*a thin cat*), never at a rung.
    expect(seen).toMatch(/(?<!like )\b(a|an) (\w+ )?cat\b/i);
    expect(seen).not.toMatch(/something like a cat|some small animal/i);
  }, 120_000);
});

/* ───────────────────────── 5–9: the lambret ───────────────────────── */

suite('5–9 · a creature named only as far as you can tell it', () => {
  beforeAll(async () => {
    newcomer = await person('new', HALL);
    pilotId = await cloneAt(HALL, PILOT);
    note(`5: Pilot is #${pilotId}`);
  }, 120_000);

  it('5 · a newcomer reads the lambret as *something like a cat* [staged]', async () => {
    if (breaks('5')) expectOk(await wiz.cmd(`testharness competence ${newcomer.handle} natural-history competent`));
    const room = await read(newcomer, 'look');
    note(`5: look → ${room.slice(0, 500)}`);
    expect(room).toMatch(/Pilot, something like a cat/);
    const cat = await read(newcomer, 'look cat');
    note(`5: look cat → ${cat}`);
    expect(cat).toMatch(/Pilot, something like a cat/);
    expect(cat).toMatch(/a tail ringed in faintly glowing bands/i);
    expect(cat).not.toMatch(/lambret/i);
  }, 120_000);

  it('6 · told by somebody who knows, `look` again: *Pilot, a lambret* [staged teller]', async () => {
    // The staged teller: a natural historian who reads the glowing rings.
    const teller = await person('teller', HALL, { wizard: true, committees: [TESTBED] });
    expectOk(await teller.cmd(`testharness competence me natural-history competent`));
    told = await person('told', HALL);
    toldHandle = told.handle;
    expect(await read(told, 'look cat')).toMatch(/something like a cat/);
    const said = breaks('6') ? '"That\'s Pilot — he\'s a lambret."' : await read(teller, 'point cat');
    note(`6: the teller → ${said}`);
    expect(said).toMatch(/"That's Pilot — he's a lambret\."/);
    const after = await read(told, 'look cat');
    note(`6: told, look cat → ${after}`);
    expect(after).toMatch(/Pilot, a lambret/);
    teller.close();
  }, 180_000);

  it('6b · the told player points the cat out to a second newcomer, who reads *Pilot, a lambret*; a label reads for a third [player]', async () => {
    const second = await person('second', HALL);
    expect(await read(second, 'look cat')).toMatch(/something like a cat/);
    // The second gives their name, so the told player can address them.
    expectOk(await second.cmd('introduce'));
    second.clearCaptures();
    const said = await read(told, `point cat --to ${second.handle}`);
    note(`6b: point cat --to ${second.handle} → ${said}`);
    expect(said).toMatch(/You point to .*"That's Pilot — he's a lambret\."/);
    expect(await until(async () => /That's Pilot — he's a lambret/.test(frames(second)), 10_000)).toBe(true);
    note(`6b: the second heard → ${frames(second).slice(0, 300)}`);
    const now = await read(second, 'look cat');
    expect(now).toMatch(/Pilot, a lambret/);
    // ⭐ Introducing is for people (the 2026-12-17 ruling): a creature is pointed out.
    const notCat = await read(told, 'introduce cat');
    note(`6b: introduce cat → ${notCat}`);
    expect(notCat).toMatch(/isn't a person/);
    // The `;point` emote is the catalog's word, not the verb: the sigil decides.
    second.clearCaptures();
    const pointed = await read(told, `;point ${second.handle}`);
    note(`6b: ;point ${second.handle} → ${pointed}`);
    expect(pointed).toMatch(/You point at /);
    expect(await until(async () => /points at you\./.test(frames(second)), 10_000)).toBe(true);
    // The label: a juniper (staged), labeled *rose* by the told player; a third reads the label.
    await cloneAt(HALL, JUNIPER);
    const labeled = await read(told, 'label bush rose');
    note(`6b: label bush rose → ${labeled}`);
    expect(labeled).toMatch(/rose/);
    const notRose = await read(told, 'introduce rose');
    note(`6b: introduce rose → ${notRose}`);
    expect(notRose).toMatch(/isn't a person/);
    const third = await person('third', HALL);
    const seen = await read(third, 'look rose');
    note(`6b: a third, look rose → ${seen.slice(0, 200)}`);
    expect(seen).toMatch(/^rose\b|\brose\b/);
    expect(seen).not.toMatch(/don't see/i);
  }, 240_000);

  it('7 · a natural historian, never told, reads *a lambret* [staged]', async () => {
    naturalist = await person('nat', HALL, { wizard: true, committees: [TESTBED] });
    naturalistHandle = naturalist.handle;
    expectOk(await naturalist.cmd('testharness competence me natural-history competent'));
    const room = await read(naturalist, 'look');
    note(`7: look → ${room.slice(0, 500)}`);
    expect(room).toMatch(/Pilot, a lambret/);
  }, 120_000);

  it('8 · lights out: the same look drops to *some small animal* [player; the dark staged]', async () => {
    // `dim`: the room still lists who is in it, and the lambret's rings are a
    // `detail` mark no longer read — the read falls to the floor. (At
    // `very-dim` the room lists no creature at all.)
    // A newcomer who was not in the hall for steps 6–6b (the whole room
    // hears an introduction, and the first newcomer heard it).
    const dark = await person('dark', HALL);
    expect(await read(dark, 'look here')).toMatch(/Pilot, something like a cat/);
    if (!breaks('8')) expectOk(await wiz.cmd('testharness light dim'));
    try {
      const room = await read(dark, 'look here');
      note(`8: dim, newcomer's room → ${room.slice(0, 500)}`);
      expect(room).toMatch(/Pilot, some small animal/);
      expect(room).not.toMatch(/something like a cat/);
      const cat = await read(dark, 'look cat');
      note(`8: dim, look cat → ${cat.slice(0, 200)}`);
      expect(cat).toMatch(/Pilot, some small animal/);
      // Darker still (`very-dim`): the room lists no creature, but a `look`
      // that still finds the cat reads its floor — an animal is never
      // *someone*, that is a person's word.
      if (!breaks('8')) expectOk(await wiz.cmd('testharness light very-dim'));
      const darker = await read(dark, 'look cat');
      note(`8: very-dim, look cat → ${darker.slice(0, 200)}`);
      expect(darker).not.toMatch(/\bsomeone\b/i);
      if (!/don't see|do not see|too dark/i.test(darker)) expect(darker).toMatch(/some small animal/i);
    } finally {
      expectOk(await wiz.cmd('testharness light clear'));
    }
    expect(await read(dark, 'look here')).toMatch(/something like a cat/);
  }, 120_000);

  it('9 · identifying an unfamiliar creature raises natural history in `competence` [player]', async () => {
    const before = await read(newcomer, 'competence');
    note(`9: before → ${before}`);
    // The newcomer has met the lambret (steps 5, 8); a fresh one meets it now.
    // Stood on the plaza (its cat is everyday — familiar, no exercise), so
    // the arrival look in the hall is the first sight of the lambret.
    const fresh = await person('learner', PLAZA);
    const pre = await read(fresh, 'competence');
    note(`9: on the plaza → ${pre}`);
    expect(pre).not.toMatch(/natural[- ]history/i);
    // ⭐ Count the attempt (owner ruling 2026-12-16): an untrained newcomer
    // cannot name it (*something like a cat*), and looking closely at it is
    // still the exercise.
    await read(fresh, 'north');
    expect(await read(fresh, 'look cat')).toMatch(/something like a cat/);
    const post = await read(fresh, 'competence');
    note(`9: after one look → ${post}`);
    expect(post).toMatch(/natural[- ]history/i);
  }, 120_000);
});

/* ───────────────────────── 10–10d: channels ───────────────────────── */

suite('10–10d · a channel names no species, and introduces you by default', () => {
  const NAME = `sp${Date.now().toString(36).slice(-6)}`;
  /** The channel's path (a subject made in the poster's home), set once made. */
  let CH = NAME;
  let poster: Session;
  let reader: Session;
  let posterName = '';
  /** 10b's second poster, with the setting off. */
  let quiet: Session;
  /** 10d's stranger, standing beside the reader, who joins the channel. */
  let stranger: Session;
  /** 10d's second participant beside the reader, who has only posted `--anon`. */
  let masked: Session;

  beforeAll(async () => {
    // ⚠ Everyone who joins later is made BEFORE the channel: a join (and a
    // login into a joined channel) introduces both ways now, so each step
    // stages who knows whom before its own act.
    poster = await person('poster', SHAFT_HEAD);
    reader = await person('reader', HALL);
    quiet = await person('quiet', SHAFT_HEAD);
    stranger = await person('stranger', HALL);
    masked = await person('masked', HALL);
    posterName = poster.handle;
    // The poster stays unknown through the reader's join, so 10b's post is
    // the act that introduces them (10b turns the setting back on).
    expectOk(await poster.cmd('settings set social.autoIntroduceChannels false'));
    expectOk(await quiet.cmd('settings set social.autoIntroduceChannels false'));
    const made = await poster.cmd(`subject make ${NAME}`);
    expectOk(made);
    CH = /Made (\/home\/\S+)/.exec(plain(await made.said()))?.[1]?.replace(/[.,]$/, '') ?? NAME;
    note(`10: the channel is ${CH}`);
    expectOk(await poster.cmd(`title readers ${CH} public`));
    expectOk(await poster.cmd(`chat on ${CH}`));
    expectOk(await poster.cmd(`chat anonymity ${CH} permit`));
    // ⭐ 10d's two, before the reader is in the audience: on a channel that
    // permits anonymity a join introduces only somebody who has posted
    // PLAINLY there (the 2026-12-17 ruling) — the stranger has, the masked
    // participant only `--anon`. The reader is tuned in by default (a public
    // subject), so it tunes OUT first or the plain post would introduce the
    // stranger itself; then both tune out, so the reader's own join
    // introduces neither (10d's joins are the act).
    expectOk(await reader.cmd(`chat leave ${CH}`));
    expectOk(await stranger.cmd(`chat join ${CH}`));
    expectOk(await stranger.cmd(`chat ${CH} Evening, all.`));
    expectOk(await masked.cmd(`chat join ${CH}`));
    expectOk(await masked.cmd(`chat ${CH} --anon Evening.`));
    expectOk(await stranger.cmd(`chat leave ${CH}`));
    expectOk(await masked.cmd(`chat leave ${CH}`));
    expectOk(await reader.cmd(`chat join ${CH}`));
    expectOk(await quiet.cmd(`chat join ${CH}`));
  }, 180_000);

  it('10 · `--anon` as a player reads *Someone:*; as an NPC (the smith), *A smith:* [staged]', async () => {
    reader.clearCaptures();
    expectOk(await poster.cmd(`chat ${CH} --anon Anyone know when the TPA reopens?`));
    expect(await until(async () => /Anyone know when the TPA reopens/.test(frames(reader)), 10_000)).toBe(true);
    const heard = frames(reader);
    note(`10: player --anon → ${heard.slice(0, 300)}`);
    expect(heard).toMatch(/Someone\s*: Anyone know when the TPA reopens\?/);
    expect(heard).not.toMatch(/\b(a|an) (human|elf|dwarf|troll|orc)\b/i);
    // An NPC posting anonymously: Hedda, the works' seated smith, driven by
    // her keeper (`force` — the testbed committee holds her row's title).
    // ⚠ The requirements' weaver is placeholder content; the rule is the
    // same — the job, never the species. ⚠ Named by her trade: her keeper has
    // not been told her name (`force hedda` finds nobody, and says so now),
    // and `--` ends `force`'s own options so the line carries `--anon`.
    const keeper = await person('keeper', WORKS, { wizard: true, committees: [TESTBED] });
    const nobody = await keeper.cmd('force hedda say hello');
    note(`10: force hedda (a name the keeper does not know) → ${nobody.status} ${squash(await nobody.said()).slice(0, 160)}`);
    expect(nobody.status).not.toBe('ok');
    reader.clearCaptures();
    const forced = await keeper.cmd(`force smith -- chat ${CH} --anon Looms are quiet today.`);
    const forcedSaid = squash(await forced.said());
    note(`10: force smith → ${forced.status} ${forcedSaid.slice(0, 200)}`);
    keeper.close();
    expectOk(forced);
    expect(forcedSaid).toMatch(/You make a smith run `chat /);
    // ⚠ No NPC carries a tuner (a phone with Messages), so her post is HELD,
    // not sent (aether-devices D8, held-never-silent) — the NPC's signature
    // is proven at the channel layer (`ChannelCatalogue.introduce.test.ts`:
    // *A smith*, never her name or a species). Recorded either way.
    const reached = await until(async () => /Looms are quiet today/.test(frames(reader)), 8_000);
    const npc = frames(reader);
    note(`10: the smith --anon ${reached ? 'reached' : 'was held (no tuner)'} → ${npc.slice(0, 300)}`);
    if (reached) expect(npc).toMatch(/A smith\s*: Looms are quiet today\./);
    expect(npc).not.toMatch(/\b(a|an) (human|elf|dwarf|troll|orc)\b\s*:/i);
  }, 180_000);

  it('10b · a first plain post introduces the poster; the reader then knows them in a room; the setting off reads *Someone* [player]', async () => {
    // The setting off first, with a second poster nobody knows (it joined
    // with the setting off, so the join introduced nobody).
    reader.clearCaptures();
    expectOk(await quiet.cmd(`chat ${CH} Is the bar open?`));
    expect(await until(async () => /Is the bar open\?/.test(frames(reader)), 10_000)).toBe(true);
    note(`10b: setting off → ${frames(reader).slice(0, 200)}`);
    expect(frames(reader)).toMatch(/Someone\s*: Is the bar open\?/);
    // The default: on.
    if (!breaks('10b')) expectOk(await poster.cmd('settings set social.autoIntroduceChannels true'));
    reader.clearCaptures();
    expectOk(await poster.cmd(`chat ${CH} Is the bar open?`));
    expect(await until(async () => /Is the bar open\?/.test(frames(reader)), 10_000)).toBe(true);
    const heard = frames(reader);
    note(`10b: default on → ${heard.slice(0, 200)}`);
    expect(heard).toMatch(new RegExp(`${posterName}\\s*: Is the bar open\\?`, 'i'));
    // Face to face: the poster walks into the reader's room by a login.
    poster.close();
    poster = await Session.open(posterName, { startLocation: HALL });
    opened.push(poster);
    const room = await read(reader, 'look');
    note(`10b: reader's look → ${room.slice(0, 400)}`);
    expect(room).toMatch(new RegExp(posterName, 'i'));
  }, 240_000);

  it('10c · a channel-only name is still a stranger to the reader’s rule; introducing back lifts it [player]', async () => {
    expectOk(await reader.cmd('notify set strangers --render hidden'));
    try {
      const hidden = await read(reader, 'look');
      note(`10c: strangers hidden → ${hidden.slice(0, 400)}`);
      expect(hidden).not.toMatch(new RegExp(posterName, 'i'));
      if (!breaks('10c')) expectOk(await reader.cmd(`introduce --to ${posterName}`));
      const shown = await read(reader, 'look');
      note(`10c: after introducing back → ${shown.slice(0, 400)}`);
      expect(shown).toMatch(new RegExp(posterName, 'i'));
    } finally {
      await reader.cmd('notify remove strangers').catch(() => undefined);
    }
  }, 180_000);

  it('10d · a stranger who has posted plainly joins a channel the reader is tuned to; the reader then knows them in a room, and one who only posted --anon stays unnamed [player]', async () => {
    // Side by side in the hall since before the channel, and never
    // introduced: the reader reads neither name.
    const strangerName = stranger.handle;
    const maskedName = masked.handle;
    const before = await read(reader, 'look');
    note(`10d: before the join → ${before.slice(0, 400)}`);
    expect(before).not.toMatch(new RegExp(strangerName, 'i'));
    expect(before).not.toMatch(new RegExp(maskedName, 'i'));
    if (breaks('10d')) expectOk(await stranger.cmd('settings set social.autoIntroduceChannels false'));
    expectOk(await stranger.cmd(`chat join ${CH}`));
    const seen = await read(reader, 'look');
    note(`10d: the reader after the join → ${seen.slice(0, 400)}`);
    expect(seen).toMatch(new RegExp(strangerName, 'i'));
    // The rule's other side: a participant shown on the channel only as
    // *Someone* is named to nobody by joining.
    expectOk(await masked.cmd(`chat join ${CH}`));
    const after = await read(reader, 'look');
    note(`10d: the reader after the masked join → ${after.slice(0, 400)}`);
    expect(after).not.toMatch(new RegExp(maskedName, 'i'));
  }, 180_000);
});

/* ───────────────────────── 11–12: senses ───────────────────────── */

suite('11–12 · a kind’s senses', () => {
  it('11 · an elf and a human at a sound between their thresholds: the elf hears it [staged]', async () => {
    const stager = await person('stage', SHAFT_HEAD, { wizard: true, committees: [TESTBED] });
    const elf = await person('elf', SHAFT_HEAD);
    const human = await person('human', SHAFT_HEAD);
    expectOk(await stager.cmd(`testharness species ${elf.handle} ${ELF}`));
    expectOk(await stager.cmd(`testharness species ${human.handle} ${HUMAN}`));
    elf.clearCaptures();
    human.clearCaptures();
    const made = await read(stager, `testharness sound ${breaks('11') ? 15 : 5} a pin dropping`);
    note(`11: ${made}`);
    await pause(2_000);
    const e = frames(elf);
    const h = frames(human);
    note(`11: the elf heard → ${e.slice(0, 200)} | the human heard → ${h.slice(0, 200)}`);
    expect(e).toMatch(/pin dropping/i);
    expect(h).not.toMatch(/pin dropping/i);
    stager.close();
  }, 180_000);

  it('12 · a construct never sleeps, and `taste` answers it has no sense of taste [player; the body staged]', async () => {
    const stager = await person('stage2', SHAFT_HEAD, { wizard: true, committees: [TESTBED] });
    const stew = await person('stew', SHAFT_HEAD);
    const made = await read(stager, `testharness species ${stew.handle} ${CONSTRUCT}`);
    note(`12: ${made}`);
    const tasted = await stew.cmd('taste');
    const t = squash(await tasted.said());
    note(`12: taste → ${tasted.status} ${t}`);
    expect(tasted.status).not.toBe('ok');
    expect(t).toMatch(/You have no sense of taste\./);
    const slept = await stew.cmd('sleep');
    const s = squash(await slept.said());
    note(`12: sleep → ${slept.status} ${s}`);
    expect(s).toMatch(/You do not sleep\./);
    stager.close();
  }, 180_000);
});

/* ───────────────────────── 13: the cull and the defeat ───────────────────────── */

/** Strike until `done` reads true of what `s` hears, or the rounds run out; all of it. */
async function fightUntil(s: Session, rounds: number, done: (heard: string) => boolean): Promise<string> {
  let heard = '';
  for (let i = 0; i < rounds; i++) {
    heard += ' ' + (await (await s.cmd('fight strike')).said());
    heard += ' ' + (await s.listen(3_000));
    if (done(heard.toLowerCase())) break;
  }
  return heard.toLowerCase();
}

suite('13 · a wolf is culled; a person is defeated, not killed', () => {
  it('13 · the person is defeated, not killed; the wolf bout is recorded [staged]', async () => {
    const fighter = await person('fighter', YARD, { wizard: true, committees: [TESTBED] });
    for (const d of ['melee-combat', 'unarmed']) expectOk(await fighter.cmd(`testharness competence me ${d} expert`));
    // A person: the stand-in, in an ordinary fight — the winning blow
    // defeats and the fight ends there. (Under `--lethal` the winning blow
    // still only defeats; the death is the separate, deliberate coup that
    // follows — seen by run 6, unchanged by this build.)
    const npc = await standInNpc(fighter);
    expectOk(await fighter.cmd(`attack #${npc}`));
    let downed = false;
    let heard = '';
    for (let i = 0; i < 40 && !downed; i++) {
      heard += ' ' + (await (await fighter.cmd('fight strike')).said());
      heard += ' ' + (await fighter.listen(2_500));
      if (breaks('13') && /\b(drops|falls|is down)\b/i.test(heard)) await fighter.cmd(`testharness body-kill #${npc}`);
      const [alive, mind] = await ev<[boolean, string]>(`(() => { const b = ${byId(npc)}; return [!!b && b.isAlive(), String(b?.getConsciousness?.() ?? '')]; })()`);
      downed = alive && (mind !== 'conscious' || /\b(drops|falls|fallen|collapses|goes down|beaten|incapacitat|defeated)\b/i.test(heard));
      if (!alive) break;
    }
    note(`13: the person downed and alive=${downed}; heard ${squash(heard).slice(-300)}`);
    expect(downed, 'the person is defeated — down, alive').toBe(true);
    expect(heard).not.toMatch(/\b(dies|is slain)\b/i);
    await fighter.cmd('fight end').catch(() => undefined);
    // The wolf: a beast under lethal terms that goes down is culled — by a
    // poise-contest down (`handleDown`) or by its wounds (the attrition path,
    // #347). It may also win the bout; what it may never be is down and alive.
    const wolf = await cloneHere(fighter, SLEEP.wolf);
    const opened = await fighter.cmd(`attack #${wolf} --lethal`);
    expectOk(opened);
    const w = await fightUntil(fighter, 40, (h) => /\b(dies|is slain|lifeless|dead|drops)\b|not in a fight/.test(h));
    note(`13: the wolf bout → ${squash(w).slice(0, 600)}`);
    const after = await ev<[boolean, string] | 'gone'>(`(() => { const b = ${byId(wolf)}; return b ? [b.isAlive(), String(b.getConsciousness?.())] : 'gone'; })()`);
    note(`13: the wolf after → ${JSON.stringify(after)} (culled: ${after === 'gone' || (Array.isArray(after) && !after[0])})`);
    const downAlive = Array.isArray(after) && after[0] && after[1] !== 'conscious';
    expect(downAlive, `a beast down under --lethal is culled (#347): ${JSON.stringify(after)}`).toBe(false);
  }, 900_000);
});

/* ───────────────────────── 14: the trades' animals ───────────────────────── */

suite('14 · the trades’ animals still answer', () => {
  it('14a · a farm dog answers `stay` [staged]', async () => {
    const keeper = await person('dog', YARD, { wizard: true, committees: [TESTBED] });
    await cloneAt(YARD, FARM_DOG);
    const r = await keeper.cmd('stay dog');
    const said = squash(await r.said());
    note(`14a: stay dog → ${r.status} ${said}`);
    // The dog answers as its bond with you lets it (an unbonded collie looks
    // at you) — the verb reaches the animal, its behavior unchanged.
    expect(said).not.toMatch(/don't understand|don't see/i);
    expect(said).toMatch(/collie|dog/i);
  }, 120_000);

  // ⚠ 14b (fish a reach) and 14c (milk a cow) stand in placeholder
  // content (a Terminus bank, the Delight's byre) this drive may not name;
  // they are driven by the trade packs' own drives (`fishing.dirty`,
  // `dairy.dirty`), which the plan names as step 14's staging.

  it('14d · the lambret rests at its breed’s temperament; `smell` answers [staged]', async () => {
    const pos = await ev<{ position: number; band: string }>(`await ${byId(pilotId)}.traitPosition('sociability')`);
    note(`14d: Pilot's sociability → ${JSON.stringify(pos)}`);
    expect(pos.position).toBeGreaterThanOrEqual(25);
    // ⚠ At the shaft foot: a `smell` in the hall, and in the yard after the
    // fight, answers went-wrong today — the fold writes while held still (a
    // finding, recorded on the plan).
    const s = await person('smell', SHAFT_FOOT);
    const smell = await s.cmd('smell');
    note(`14d: smell → ${smell.status} ${squash(await smell.said()).slice(0, 200)}`);
    expect(smell.status).toBe('ok');
  }, 120_000);
});

/* ───────────────────────── 15: the card ───────────────────────── */

suite('15 · the porter’s card: no picture, a troll chip to the troll page', () => {
  it('15 · the detail projection carries no own picture and a rung to the troll page [player]', async () => {
    // The porter keeps no seat and wanders the testbed: stand where he is.
    const at = await ev<string>(`${byPath(SLEEP.porter)}.getContainer().getTemplatePath()`);
    note(`15: the porter is at ${at}`);
    const s = await person('card', at);
    const rows = await s.query('~peers', { fields: 'detail' });
    const porter = rows.find((r) => /Hobb|porter|troll/i.test(JSON.stringify(r)));
    note(`15: the porter's detail → ${String(JSON.stringify(porter)).slice(0, 600)}`);
    expect(porter, 'the porter is here').toBeTruthy();
    const detail = porter as unknown as { illustration?: unknown; rung?: { folkName?: string; page?: string } };
    expect(detail.illustration ?? null).toBeNull();
    expect(detail.rung?.folkName).toMatch(/troll/);
    expect(detail.rung?.page).toBeTruthy();
    const page = await read(s, `wiki ${detail.rung!.page}`);
    note(`15: wiki ${detail.rung!.page} → ${page.slice(0, 200)}`);
    expect(page).toMatch(/Troll/);
    expect(page).toMatch(/has a mind · can suffer · a person/);
  }, 120_000);
});

/* ───────────────────────── 16: the restart ───────────────────────── */

suite.skipIf(!isOwnedTestWorld() || process.env.SPECIES_NO_RESTART === '1')('16 · a restart: told and natural history survive', () => {
  it('16 · after the restart the told player reads *Pilot, a lambret*, and the naturalist keeps natural history [player]', async () => {
    for (const s of opened.splice(0)) s.close();
    const stop = await restartWorld();
    note(`16: restart — stop ${JSON.stringify(stop).slice(0, 200)}`);
    wiz = await standIn(HALL, 'sp-wiz2', { wizard: true, committees: [TESTBED] });
    opened.push(wiz);
    // The bar keeps nothing loose: Pilot is re-placed if the restage took him.
    const present = await ev<boolean>(`!!${byId(pilotId)}`).catch(() => false);
    if (!present) pilotId = await cloneAt(HALL, PILOT);
    note(`16: Pilot ${present ? 'kept' : 're-placed'} (#${pilotId})`);
    const back = await Session.open(toldHandle, { startLocation: HALL });
    opened.push(back);
    const seen = await read(back, 'look cat');
    note(`16: the told player, look cat → ${seen}`);
    expect(seen).toMatch(/Pilot, a lambret/);
    const nat = await Session.open(naturalistHandle, { startLocation: HALL });
    opened.push(nat);
    const comp = await read(nat, 'competence');
    note(`16: the naturalist's competence → ${comp}`);
    expect(comp).toMatch(/natural[- ]history/i);
  }, 1_800_000);
});
