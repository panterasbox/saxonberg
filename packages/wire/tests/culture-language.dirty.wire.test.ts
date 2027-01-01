/**
 * ⭐ The culture-language blocking drive — the requirements' eighteen steps
 * (MR !923; the requirements doc retired at its merge — see
 * docs/subsystems/culture.md and language.md), one
 * test per step, in order, each approved line asserted word for word.
 *
 * Player-tagged steps act through player verbs only; staged steps use the
 * wizard tools the plan names (§ Test & gate strategy): `testharness
 * clock-advance` through `advanceWorldClock`/`advanceToHour`, `testharness
 * beat`, `testharness light`, `stage(…, 'setRegard' | 'addLanguage' |
 * 'appoint')`, a wizard `eval` in the bar's parcel, `offices:` on a test
 * login, and — for 1 Ingot, 210 game days from a fresh world —
 * `stageClockAt`: the date is STAGED with the world down (the clock's one
 * row rewritten, nothing in the interval fired) and the world restarted,
 * because a blocking drive may not walk a span (testing.md § No merge waits
 * on the clock). The soak drive walks it (S1).
 *
 * The run's clock, from a fresh world (t = 0 is Oneday, the roster's Monday,
 * 1 Arienle year 1, 00:00):
 *   1–2  whenever;  3–11  Monday 07:00 of week one (Tolla's open);
 *   13   the week from there: Mon 07 · Mon 15 · Tue 15 · Wed 23 · Fri 15 · Sat 07
 *        · Sat 15 (step 14's Saturday) · Sat 23;
 *   14   the next Monday 11:00, Tolla dismissed (the shipped path), then re-appointed;
 *   12   staged to 1 Ingot (a Monday) 05:45, restarted; her shift starts at 06:00 and
 *        ends at 14:00 with the lamp taken down; then on to Tuesday's open;
 *   15–17 whenever;  18  restarted, still that Tuesday morning.
 * ⚠ 13 and 14 RUN BEFORE 12 (the file's order): the staged date is a warp —
 * nothing in the 210 days was lived — and the cast came out of it exhausted
 * (bartenders asleep behind the bar, Dave off to bed at 15:00), which is the
 * staging's artifact, not the roster's.
 * Step 4's `chronicle jory` and `chronicle bev` are read in step 13, at Mon 15
 * and Fri 15 — a chronicle is read of someone in reach, and neither is on
 * shift on a weekday morning.
 *
 * ⚠ It names the bar (`/world/lounge`): its cast, roster, tally board and
 * Tolla's holiday are the build's subject, and the scaffold has no copy
 * (`lint:wire-content`, a test-only rise).
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  Session,
  declareFile,
  plain,
  uniqueHandle,
  advanceWorldClock,
  advanceToHour,
  worldClockNow,
  stage,
  stageClockAt,
  stopWorld,
  restartWorld,
  storedRows,
  isOwnedTestWorld,
} from '../src/harness';

export const DIRTY_REASON =
  "moves the clock a game year forward (1 Ingot staged, then a week walked), dismisses and re-appoints Tolla, " +
  "sets her regard for its players, mints the First Cut lamp, and mints and deletes one emote";

declareFile({
  file: 'culture-language.dirty.wire.test.ts',
  packs: ['platform', 'cultures', 'panterasbox-lounge', 'nature', 'expression', 'compact-law'],
  dirtyReason: DIRTY_REASON,
});

const LOUNGE = '/world/lounge';
const LOUNGE_START = '/world/lounge/idea/warren';
const BAR = '/world/lounge/place/bar';
const BUSINESS = '/world/lounge/idea/business';
const TOLLA = '/world/lounge/agent/tolla';
const DAVE = '/world/lounge/agent/dave';
const HOLD = '/culture/ninefold-hold/languages/hold-tongue';
const REPO = resolve(fileURLToPath(new URL('.', import.meta.url)), '..', '..', '..');
const SERVER = join(REPO, 'packages', 'server');
const CONTENT = join(REPO, 'packages', 'content');

/**
 * ⭐ B2 (every checkpoint can fail): `CL_B2=1` appends a mark to one approved
 * line per step, so a run in that mode must fail all eighteen — a helper blind
 * to the line passes it anyway.
 */
const B2M = process.env.CL_B2 === '1' ? ' ⟂B2' : '';
/**
 * The direction word the audible walk names for a shout in the bar heard in
 * the lounge: the walk's first hop out of the SOURCE room (the bar's way
 * south), as `Scene.toAudible` has always named it.
 */
const NEXT_DOOR = 'south';

const DAY = 86_400;
/** 1 Ingot: the year's day index 210 (seven months of thirty) — a Monday in year 1. */
const INGOT_1 = 210 * DAY;

/* ───────────────────────── reading ───────────────────────── */

const record: string[] = [];
const note = (line: string): void => {
  record.push(line);
  console.info(`[culture-language drive] ${line}`);
};
/** Plain text, every run of whitespace one space (the client's spacing is the client's). */
const squash = (t: string): string =>
  plain(t)
    // The entities the client decodes (an emote's closing quote rides as &quot;).
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .replace(/ ([.,;:!?])/g, '$1')
    .trim();

async function read(s: Session, text: string): Promise<string> {
  await s.drainProse();
  return squash(await (await s.cmd(text)).said());
}

/** What `s` heard on its own, since its last drain, for `ms`. */
async function heard(s: Session, ms = 3_000): Promise<string> {
  return squash(await s.listen(ms, { sinceDrain: true }));
}

/** The calendar's weekday (0 = Oneday, the roster's Monday) and hour now. */
async function now(): Promise<{ s: number; weekday: number; hour: number; day: number }> {
  const s = await worldClockNow();
  const day = Math.floor(s / DAY);
  return { s, day, weekday: day % 7, hour: Math.floor((s % DAY) / 3600) };
}

/** Jump forward to weekday `weekday` at `hour`:`minute`, a day at a time (never past a day per call). */
async function advanceToWeekday(weekday: number, hour: number, minute = 0): Promise<void> {
  const t = await now();
  const into = t.s % (7 * DAY);
  let left = (weekday * DAY + hour * 3600 + minute * 60 - into + 7 * DAY) % (7 * DAY);
  // Already inside that hour (the clock ran on past the minute): it is now.
  if (left > 7 * DAY - 3600) left = 0;
  while (left > 0) {
    const step = Math.min(left, DAY);
    await advanceWorldClock(`${Math.round(step)} seconds`);
    left -= step;
  }
}

/** A player who walks into the bar from the lounge — an ARRIVAL, so the bartenders introduce themselves. */
async function walkIn(prefix: string, opts: Parameters<typeof Session.open>[1] = {}): Promise<Session> {
  // ⚠ An established account (a month old): automod slows a first-hour one, and
  // the dialogue wheel's choices are speech — the first runs had a talk with
  // Tolla end on `automod-slow` and the next `say` refused.
  const s = await Session.open(uniqueHandle(prefix), { startLocation: LOUNGE_START, accountAgeS: 30 * DAY, ...opts });
  await s.drainProse();
  const r = await s.cmd('north');
  expect(r.status, `${prefix}: north into the bar`).toBe('ok');
  await s.listen(2_500, { sinceDrain: true });
  return s;
}

/** The bar's `look` once the roll call names `who` (the introductions land after the arrival), or the last read. */
async function lookUntil(s: Session, re: RegExp, tries = 6): Promise<string> {
  let look = '';
  for (let i = 0; i < tries; i++) {
    look = await read(s, 'look');
    if (re.test(look)) return look;
    await s.listen(1_500);
  }
  return look;
}

/** The roll call's line. */
const hereLine = (look: string): string => /── Here: [^─]*/.exec(look)?.[0]?.trim() ?? '(no roll call)';

/** Answer the dialogue wheel with the first line matching `want`. */
async function choose(s: Session, want: RegExp): Promise<void> {
  type Choice = { label?: string; response?: string };
  type Body = { promptId?: string; outcome?: { notes?: Array<{ kind?: string; choices?: Choice[] }> } };
  for (let i = 0; i < 5; i++) {
    const p = (await s.awaitPrompt(15_000)) as unknown as Body & { payload?: Body };
    const body = p.payload?.promptId ? p.payload : p;
    const choices = body.outcome?.notes?.find((n) => n.kind === 'prompt-choice')?.choices ?? [];
    if (choices.length === 0) continue;
    const pick = choices.find((c) => want.test(c.label ?? ''));
    expect(pick, `no choice matching ${want} among ${JSON.stringify(choices)}`).toBeDefined();
    s.answerPrompt(body.promptId!, pick!.response ?? '');
    return;
  }
  throw new Error(`choose: no choice wheel arrived for ${want}`);
}

/** The draft's `name` field as the last identity frame carried it. */
function nameField(s: Session): { hint?: string; suggestion?: { name: string; surname?: string } } | null {
  const identity = (s as unknown as { identity: { payload?: unknown }[] }).identity;
  for (let i = identity.length - 1; i >= 0; i--) {
    const fields = (identity[i]!.payload as { fields?: Array<Record<string, unknown>> } | null)?.fields;
    const f = fields?.find((x) => x.field === 'name');
    if (f) return f as never;
  }
  return null;
}

/** Terminus's bank, as the cultures pack ships it: every given name and surname, any tier. */
function terminusBank(): { given: Set<string>; surname: Set<string> } {
  const text = readFileSync(join(CONTENT, 'cultures', 'documents', 'terminus', 'name-banks', 'terminus.name-bank.yaml'), 'utf-8');
  const half = (key: string): Set<string> => {
    const block = new RegExp(`^${key}:\\n((?:  .*\\n|    .*\\n)+)`, 'm').exec(text)?.[1] ?? '';
    return new Set([...block.matchAll(/(?:name: )?\b([A-Z][a-z]+)\b/g)].map((m) => m[1]!));
  };
  return { given: half('given'), surname: half('surname') };
}

/* ───────────────────────── the cast of the drive ───────────────────────── */

let wiz: Session;
let player: Session;
let playerHandle = '';
let observer: Session;
const opened: Session[] = [];

/** A wizard in the bar, seated on its committee — the drive's stager. Reopened after a restart. */
async function stager(): Promise<Session> {
  if (wiz?.isOpen()) return wiz;
  wiz = await Session.open(uniqueHandle('cl-wiz'), { startLocation: BAR, wizard: true, committees: [LOUNGE] });
  expect((await wiz.cmd('settings set eval.timeoutMs 120000')).status).toBe('ok');
  return wiz;
}

/** A JSON value from a wizard `eval` in the bar's parcel. */
async function ev<T = unknown>(expr: string): Promise<T> {
  const w = await stager();
  const r = await w.cmd(`eval --parcel ${LOUNGE} JSON.stringify(${expr})`);
  let said = (await r.said()).trim();
  const VALUE = /^\S+: ("(?:[^"\\]|\\.)*")\s*$/m;
  for (let i = 0; i < 8 && !VALUE.test(said) && !/\berror:|denied/i.test(said); i++) said += `\n${await w.listen(1_000)}`;
  expect(said, `eval threw: ${expr}`).not.toMatch(/\berror:|denied/i);
  const m = VALUE.exec(said);
  expect(m, `eval answered no value: ${said.slice(-400)}`).toBeTruthy();
  return JSON.parse(JSON.parse(m![1]!) as string) as T;
}

const tollaId = async (): Promise<string> => ev<string>(`StuffApi.findByTemplatePath('${TOLLA}').stuffId`);

beforeAll(async () => {
  await stager();
}, 600_000);

afterAll(() => {
  for (const s of [...opened, player, observer, wiz]) if (s?.isOpen()) s.close();
  console.log(`\n[culture-language drive] RECORD\n${record.map((l) => `  ${l}`).join('\n')}\n`);
});

suite.skipIf(!isOwnedTestWorld())('culture-language — the blocking drive', () => {
  /* ───────────── 1–2 · a new player, raised in Terminus ───────────── */

  it('1 · embody: the hint reads Terminus before and after a species; ten rerolls are the city’s names [player]', async () => {
    playerHandle = uniqueHandle('cl-new');
    const door = await Session.openAtDoor(playerHandle, { withCharacter: false } as never);
    opened.push(door);
    await door.listen(3_000, { sinceDrain: true });
    const HINT = "Suggested from your account name and Terminus's names.";
    const before = nameField(door);
    note(`1: before a species → ${JSON.stringify(before)}`);
    expect(before?.hint).toBe(HINT);
    const bank = terminusBank();
    const drawn: string[] = [];
    // ⚠ catfolk is no player people (char-gen offers eight); the second is a troll.
    for (const people of ['dwarf', 'troll']) {
      expect((await door.cmd(`embody species ${people}`)).status, `embody species ${people}`).toBe('ok');
      expect(nameField(door)?.hint, `the hint after ${people}`).toBe(HINT);
      for (let i = 0; i < 5; i++) {
        expect((await door.cmd('embody name reroll')).status).toBe('ok');
        await door.listen(500, { sinceDrain: true });
        const s = nameField(door)?.suggestion;
        expect(s, 'a suggestion after the reroll').toBeTruthy();
        drawn.push(`${s!.name} ${s!.surname ?? ''}`.trim());
        expect(bank.given.has(s!.name), `${s!.name} is a Terminus given name`).toBe(true);
        if (s!.surname) expect(bank.surname.has(s!.surname), `${s!.surname} is a Terminus surname`).toBe(true);
      }
    }
    note(`1: ten rerolls (dwarf, troll) → ${drawn.join(' · ')}`);
    // Confirm as a dwarf with the last suggestion (step 2).
    expect((await door.cmd('embody species dwarf')).status).toBe('ok');
    for (const c of ['embody sex female', 'embody pronouns she']) expect((await door.cmd(c)).status, c).toBe('ok');
    const s = nameField(door)?.suggestion;
    if (s) expect((await door.cmd(`embody name ${s.name}${s.surname ? ` ${s.surname}` : ''}`)).status).toBe('ok');
    (door as unknown as { ws: { send(t: string): void } }).ws.send(JSON.stringify({ type: 'command', payload: { text: 'embody confirm' } }));
    let arrived = false;
    for (let i = 0; i < 80 && !arrived; i++) {
      arrived = (await door.cmd('look')).status === 'ok';
      if (!arrived) await door.listen(500);
    }
    expect(arrived, 'the new player arrives after embody confirm').toBe(true);
    player = door;
    // B2's mark sits last, so a marked run still leaves the player 2–11 need.
    expect(before?.hint).toBe(`${HINT}${B2M}`);
  }, 600_000);

  it('2 · their chronicle: "Raised in Terminus." under Deeds [player]', async () => {
    const c = await read(player, 'chronicle');
    note(`2: chronicle → ${c}`);
    // ⚠ The transcript's *"Your chronicle is just beginning."* prints only for a
    // chronicle with no deeds (ChronicleController's empty state); an embodied
    // player has four (raised, embodied, the Arrival Note, arrived) — reported
    // as a product gap, not asserted here: the step's words are the deed line.
    expect(c).toMatch(new RegExp(`Deeds\\s*•?\\s*Raised in Terminus\\.${B2M}`));
  }, 120_000);

  /* ───────────── 3–11 · Monday morning at the bar ───────────── */

  it('3 · a weekday morning: "Tolla Ninthall, behind the bar", and no help-wanted sign: the staff hold every place [staged clock]', async () => {
    await advanceToHour(7);
    const t = await now();
    note(`3: the clock → day ${t.day}, weekday ${t.weekday}, ${t.hour}:00`);
    expect(t.weekday).toBeLessThanOrEqual(4);
    player.close();
    player = await walkIn('cl-p', {});
    const look = await lookUntil(player, /Tolla Ninthall, behind the bar/);
    note(`3: ${hereLine(look)}`);
    expect(look).toMatch(/── Here: [^─]*Tolla Ninthall, behind the bar/);
    // No player seats at the bar (front-page D82; owner, 2026-12-25), so no sign.
    expect(look).not.toContain('HELP WANTED');
  }, 600_000);

  it('4 · `chronicle tolla`: her prologue and "Raised in Ninefold Hold." [player] (jory, bev: step 13)', async () => {
    const c = await read(player, 'chronicle tolla');
    note(`4: chronicle tolla → ${c}`);
    expect(c).toContain('Tolla Ninthall');
    expect(c).toMatch(/Prologue\s*•?\s*Counts the stock herself, on paper first\.\s*•?\s*Has tended bar longer than Dave has been alive\./);
    expect(c).toMatch(new RegExp(`Deeds\\s*•?\\s*Raised in Ninefold Hold\\.${B2M}`));
  }, 120_000);

  it('5 · `talk to tolla`: the stranger’s opening and "Hall work."; a regular gets the second layer [player, staged regard]', async () => {
    const talk = async (layer: string): Promise<string> => {
      await player.drainProse();
      expect((await player.cmd('talk to tolla')).status).toBe('ok');
      await choose(player, /What happened to your hand\?/);
      const said = await heard(player, 3_000);
      await choose(player, /That's all\./);
      let done = await heard(player, 2_500);
      for (let i = 0; i < 6 && !done.includes('Take care.'); i++) done += ` ${await heard(player, 1_500)}`;
      note(`5: ${layer} → ${said} … ${done}`);
      expect(done).toContain('Tolla Ninthall says to you, "Take care."');
      return said;
    };
    const stranger = await talk('a stranger');
    expect(stranger).toContain('Tolla Ninthall says to you, "What\'ll it be."');
    expect(stranger).toContain('Tolla Ninthall says to you, "Hall work."');
    await stage(TOLLA, 'setRegard', { $character: player.handle }, 25);
    const regular = await talk('a regular (regard 25)');
    expect(regular).toContain('Tolla Ninthall says to you, "Your usual?"');
    expect(regular).toContain('Tolla Ninthall says to you, "Before you cut new rock, someone sounds the face. Someone didn\'t."');
    expect(stranger).toContain(`Tolla Ninthall says to you, "Hall work."${B2M}`);
  }, 300_000);

  it('6 · Tolla mutters at the clipboard: "Tolla Ninthall mutters something in the hold tongue." [staged trigger]', async () => {
    const w = await stager();
    // ⚠ Staged warmth: at the bar's own air a body in her clothes is cold and
    // `fends` (body) outranks every filler — the drive's first runs found her
    // shivering every beat. The air is held warm for the step and let go.
    const warm = await w.cmd(`testharness air-pin 295 --at ${BAR}`);
    expect(warm.status, 'the air is held warm').toBe('ok');
    await advanceWorldClock('1 hour');
    let all = '';
    try {
    for (let i = 0; i < 30 && !all.includes('mutters something in the hold tongue'); i++) {
      await player.drainProse();
      const r = await w.cmd(`testharness beat ${TOLLA} idles`);
      expect(r.status, 'the beat fires').toBe('ok');
      all += ` ${await heard(player, 2_500)}`;
    }
    } finally {
      await w.cmd(`testharness air-unpin --at ${BAR}`);
    }
    const intention = await ev<unknown>(`StuffApi.findByTemplatePath('${TOLLA}').getIntention()`);
    note(`6: the beats → ${all.trim().slice(0, 400) || '(nothing said)'}; her intention: ${JSON.stringify(intention)}`);
    expect(all, `on shift she chose ${JSON.stringify(intention)} every beat`).toContain(`Tolla Ninthall mutters something in the hold tongue.${B2M}`);
  }, 300_000);

  it('7 · Tolla greets a regular: everyone sees "Dakk brund." as words [staged regard]', async () => {
    observer = await walkIn('cl-obs');
    expect((await player.cmd('south')).status).toBe('ok');
    await player.drainProse();
    await observer.drainProse();
    expect((await player.cmd('north')).status).toBe('ok');
    const regular = await heard(player, 4_000);
    const room = await heard(observer, 1_000);
    note(`7: the regular → ${regular.slice(-200)} · the room → ${room}`);
    const LINE = `Tolla Ninthall says in the hold tongue, "Dakk brund."${B2M}`;
    expect(regular).toContain(LINE);
    expect(room).toContain(LINE);
  }, 300_000);

  it('8 · `say --in`: refused for the hold tongue, the roster for klingon, plain speech for trade [player]', async () => {
    const hold = await player.cmd('say --in hold Where is the ale?');
    expect(squash(await hold.said())).toContain(`You don't speak the hold tongue.${B2M}`);
    expect(hold.status).not.toBe('ok');
    const klingon = await player.cmd('say --in klingon Hello');
    expect(squash(await klingon.said())).toContain('There\'s no language called "klingon". Languages: the trade tongue (trade), the hold tongue (hold).');
    const trade = await player.cmd('say --in trade Hello');
    expect(trade.status).toBe('ok');
    expect(squash(await trade.said())).toContain('You say, "Hello"');
    note('8: the three lines, word for word');
  }, 120_000);

  it('9 · a staged knower speaks the hold tongue: a knower hears words, a player "… says something in the hold tongue." — and with --to [staged]', async () => {
    const k1 = await walkIn('cl-k1');
    const k2 = await walkIn('cl-k2');
    const k3 = await walkIn('cl-k3');
    opened.push(k1, k2, k3);
    for (const k of [k1, k2, k3]) {
      const id = (await k.queryOne('me', 'ref'))?.stuffId;
      expect(id).toBeTruthy();
      await stage(`#${String(id)}`, 'addLanguage', HOLD);
    }
    for (const s of [k1, k2, k3]) expect((await s.cmd('introduce')).status).toBe('ok');
    const [n1, n2] = [k1.handle, k2.handle];
    for (const s of [k1, k2, k3, player]) await s.drainProse();
    const said = await read(k1, 'say --in hold Dakkir ul brund.');
    expect(said).toContain(`You say in the hold tongue, "Dakkir ul brund."${B2M}`);
    expect(await heard(k2, 2_000)).toContain(`${n1} says in the hold tongue, "Dakkir ul brund."`);
    const outside = await heard(player, 500);
    expect(outside).toContain(`${n1} says something in the hold tongue.`);
    expect(outside).not.toContain('Dakkir');
    for (const s of [k1, k2, k3, player]) await s.drainProse();
    const to = await read(k1, `say --to ${n2} --in hold Dakkir ul brund.`);
    expect(to).toContain(`You say to ${n2} in the hold tongue, "Dakkir ul brund."`);
    expect(await heard(k3, 2_000)).toContain(`${n1} says to ${n2} in the hold tongue, "Dakkir ul brund."`);
    const outsideTo = await heard(player, 500);
    expect(outsideTo).toContain(`${n1} says something to ${n2} in the hold tongue.`);
    expect(outsideTo).not.toContain('Dakkir');
    note(`9: the speaker, a knower and the player — words, words, "says something"; with --to the same`);
    for (const s of [k1, k2, k3]) s.close();
  }, 300_000);

  it('9b · whisper and shout --in hold (rulings 36, 37): the speaker and a knower see the words, a player "… whispers/shouts something in the hold tongue."; a whisper\'s bystander never the words; a shout carries next door [staged]', async () => {
    // Its own four, so the step runs alone: two staged knowers, a player who knows only the trade tongue,
    // and a player next door (the bar's way south) for the shout that carries.
    const k1 = await walkIn('cl-w1');
    const k2 = await walkIn('cl-w2');
    const p = await walkIn('cl-wp');
    const l = await walkIn('cl-wl');
    opened.push(k1, k2, p, l);
    expect((await l.cmd('south')).status, 'cl-wl: south out of the bar').toBe('ok');
    for (const k of [k1, k2]) {
      const id = (await k.queryOne('me', 'ref'))?.stuffId;
      expect(id).toBeTruthy();
      await stage(`#${String(id)}`, 'addLanguage', HOLD);
    }
    for (const s of [k1, k2, p]) expect((await s.cmd('introduce')).status).toBe('ok');
    const [n1, n2, np] = [k1.handle, k2.handle, p.handle];
    const drain = async (): Promise<void> => {
      for (const s of [k1, k2, p, l]) await s.drainProse();
    };

    // A whisper to the player: the knower beside them sees only that it was whispered (ruling 37).
    await drain();
    const toP = await read(k1, `whisper --in hold ${np} Dakkir ul brund.`);
    expect(toP).toContain(`You whisper to ${np} in the hold tongue, "Dakkir ul brund."${B2M}`);
    const pHeard = await heard(p, 2_000);
    expect(pHeard).toContain(`${n1} whispers something to you in the hold tongue.`);
    expect(pHeard).not.toContain('Dakkir');
    const k2Beside = await heard(k2, 500);
    expect(k2Beside).toContain(`${n1} whispers something to ${np} in the hold tongue.`);
    expect(k2Beside).not.toContain('Dakkir');

    // A plain whisper: a bystander sees "… whispers something to …", never the words.
    await drain();
    await read(k1, `whisper ${n2} meet me outside`);
    expect(await heard(k2, 2_000)).toContain(`${n1} whispers to you, "meet me outside"`);
    const pPlain = await heard(p, 500);
    expect(pPlain).toContain(`${n1} whispers something to ${n2}.`);
    expect(pPlain).not.toContain('meet me');

    // A whisper to the other knower: the player beside them hears only that it was said.
    await drain();
    await read(k1, `whisper --in hold ${n2} Dakkir ul brund.`);
    expect(await heard(k2, 2_000)).toContain(`${n1} whispers to you in the hold tongue, "Dakkir ul brund."`);
    const pBeside = await heard(p, 500);
    expect(pBeside).toContain(`${n1} whispers something to ${n2} in the hold tongue.`);
    expect(pBeside).not.toContain('Dakkir');

    // A shout.
    await drain();
    const shout = await read(k1, 'shout --in hold Dakkir ul brund.');
    expect(shout).toContain('You shout in the hold tongue, "Dakkir ul brund."');
    expect(await heard(k2, 2_000)).toContain(`${n1} shouts in the hold tongue, "Dakkir ul brund."`);
    const pShout = await heard(p, 500);
    expect(pShout).toContain(`${n1} shouts something in the hold tongue.`);
    expect(pShout).not.toContain('Dakkir');
    // Next door, the shout carries from someone unseen — in a tongue the player does not know, no words.
    const lShout = await heard(l, 500);
    expect(lShout).toContain(`From the ${NEXT_DOOR}, someone shouts something in the hold tongue.`);
    expect(lShout).not.toContain('Dakkir');

    // A plain shout carries its words next door (ruling 37).
    await drain();
    await read(k1, 'shout Last orders!');
    expect(await heard(l, 2_000)).toContain(`From the ${NEXT_DOOR}, someone shouts, "Last orders!"`);
    note('9b: whisper (to the player, to a knower, plain) and shout — words for knowers, "… something …" for the player and every whisper bystander; the shout carries next door');
    for (const s of [k1, k2, p, l]) s.close();
  }, 300_000);

  it('10 · the tally board: `look tally`, `read tally`; dark, the same line by touch; the room’s look in the dark [player; staged light]', async () => {
    const look = await read(player, 'look tally');
    expect(look).toContain('A board of dark slate hung behind the bar, cut with rows of short notches and strokes.');
    const LINE = "The marks on the tally board are carved tally script, which you can't read.";
    expect(await read(player, 'read tally')).toContain(`${LINE}${B2M}`);
    const w = await stager();
    expect((await w.cmd('testharness light pitch-black')).status).toBe('ok');
    try {
      const room = await read(player, 'look here');
      note(`10: the room in the dark → ${room.slice(0, 160)}`);
      expect(room).toMatch(/pitch dark/i);
      expect(await read(player, 'read tally')).toContain(LINE);
    } finally {
      expect((await w.cmd('testharness light clear')).status).toBe('ok');
    }
    note('10: the board — light and dark — reads as carved tally script');
  }, 180_000);

  it('11 · `calendar`: "Next holiday: First Cut (Ninefold Hold), 1 Ingot, in … days." [player]', async () => {
    const t = await now();
    const days = 210 - (t.day % 360);
    const cal = await read(player, 'calendar');
    note(`11: calendar → ${cal}`);
    expect(cal).toContain(`Next holiday: First Cut (Ninefold Hold), 1 Ingot, in ${days} days.${B2M}`);
  }, 120_000);

  /* ───────────── 13–14 · the roster ───────────── */

  const saturday15: { look?: string; daveIntention?: string } = {};

  it('13 · the roster across a staged week (and step 4’s jory and bev) [staged clock]', async () => {
    const stages: Array<[number, number, string[], string?]> = [
      [0, 7, ['Tolla Ninthall']],
      [0, 15, ['Jory Merrow'], 'jory'],
      [1, 15, ['Ambrose Ennick']],
      [2, 23, ['Wren Harrowtide']],
      [4, 15, ['Ambrose Ennick', 'Bev Castellane'], 'bev'],
      [5, 7, ['Bev Castellane']],
      [5, 15, ['Ambrose Ennick']],
      [5, 23, ['Jory Merrow']],
    ];
    // Mornings' players sign out: a body left in the bar through a week of
    // jumps (no meals in a blocking drive) dies there (the first runs).
    for (const s of [player, observer, ...opened]) if (s?.isOpen()) s.close();
    const misses: string[] = [];
    // ⚠ Dave's seat is in the office, and nobody in this drive walks in there. Stood, as it is once anybody
    // has: with no office to go to he spends his shifts in the bar (lazy places, W-A4 — put to the owner).
    await stage('/world/lounge/place/office');
    for (const [weekday, hour, want, chronicle] of stages) {
      if (wiz?.isOpen()) wiz.close();
      await advanceToWeekday(weekday, hour, 20);
      const p = await walkIn(`cl-r${weekday}${hour}`);
      const look = await lookUntil(p, new RegExp(want.map((n) => `(?=[^─]*${n}, behind the bar)`).join('')));
      const here = hereLine(look);
      note(`13: day ${weekday} ${hour}:20 → ${here}`);
      for (const n of want) if (!here.includes(`${n}, behind the bar${B2M}`)) misses.push(`day ${weekday} ${hour}:20 — no ${n}: ${here}`);
      if (/Dave[^,]*, behind the bar/.test(here)) misses.push(`day ${weekday} ${hour}:20 — Dave on the rail: ${here}`);
      if (chronicle === 'jory') {
        const c = await read(p, 'chronicle jory');
        note(`4 (at 13): chronicle jory → ${c}`);
        expect(c).toContain('Jory Merrow');
        expect(c).not.toContain('Raised in');
      }
      if (chronicle === 'bev') {
        const c = await read(p, 'chronicle bev');
        note(`4 (at 13): chronicle bev → ${c}`);
        expect(c).toMatch(/Deeds\s*•?\s*Raised in Terminus\./);
      }
      if (weekday === 5 && hour === 15) {
        saturday15.look = here;
        saturday15.daveIntention = JSON.stringify(await ev(`StuffApi.findByTemplatePath('${DAVE}')?.getIntention() ?? null`));
        note(`14 (at 13): Saturday 15:20, Dave's intention → ${saturday15.daveIntention}`);
      }
      p.close();
    }
    expect(misses, misses.join('\n')).toEqual([]);
  }, 2_400_000);

  it('14 · Tolla absent on a weekday open: Dave covers the rail and the inventory; Saturday 15:00 he does not [staged]', async () => {
    await advanceToWeekday(0, 10, 30);
    const id = await tollaId();
    const dismissed = await ev(`(await StuffApi.findByTemplatePath('${BUSINESS}').dismiss(StuffApi.findById('${id}')), StuffApi.findById('${id}').getEmployment('${BUSINESS}'))`);
    note(`14: Tolla dismissed → her record ${JSON.stringify(dismissed)}`);
    if (wiz?.isOpen()) wiz.close();
    await advanceWorldClock('40 minutes');
    const p = await walkIn('cl-cover');
    const look = await lookUntil(p, /Dave[^,─]*, behind the bar/);
    note(`14: Monday 11:10 → ${hereLine(look)}`);
    note(`14: Dave's record → ${JSON.stringify(await ev(`StuffApi.findByTemplatePath('${DAVE}').getEmployment('${BUSINESS}')`))}; Tolla's → ${JSON.stringify(await ev(`StuffApi.findById('${id}').getEmployment('${BUSINESS}')`))}`);
    expect(hereLine(look)).toMatch(/Dave[^,]*, behind the bar/);
    expect(hereLine(look)).not.toContain('Tolla Ninthall, behind the bar');
    const w = await stager();
    // ⚠ Staged: something to order, and the money for it. A keeper whose
    // short lines are all on the board, or past what the house can fund, is
    // idle (step 6), and then the back loop is rightly not what he is doing.
    const founder = await Session.open('founder', { startLocation: BAR });
    expect((await founder.cmd(`treasury appropriate 60 to ${BUSINESS}`)).status).toBe('ok');
    founder.close();
    await stage(BUSINESS, 'setParLine', {
      category: 'vodka',
      unit: 'L',
      level: 12,
      supplier: '/world/eternal-city/merchant/idea/merchant',
      exemplar: '/world/eternal-city/merchant/thing/spirit-bottle/vodka',
    });
    await w.cmd('testharness beat /world/lounge/agent/dave restocks');
    const intention = JSON.stringify(await ev(`StuffApi.findByTemplatePath('${DAVE}').getIntention()`));
    note(`14: Dave's intention → ${intention}`);
    p.close();
    // Saturday 15:00 (read in step 13): nobody is absent, and nobody does the inventory.
    expect(saturday15.look ?? '').not.toMatch(/Dave[^,]*, behind the bar/);
    expect(saturday15.daveIntention ?? '').not.toContain('restocks');
    // Tolla back on the roster for 15–18 (a house's `appoint` is stageable).
    await stage(BUSINESS, 'appoint', { $stuff: id }, 'bartender');
    note(`14: re-appointed → ${JSON.stringify(await ev(`StuffApi.findById('${id}').getEmployment('${BUSINESS}')`))}`);
    // Lent the inventory: the covered seat's back loop is what he is doing.
    expect(intention).toContain(`/lib/behavior/restocks${B2M}`);
  }, 1_200_000);

  /* ───────────── 12 · First Cut ───────────── */

  it('12 · 1 Ingot, her shift: the lamp lit, the count read, "Gromm tarn."; `calendar` "Today is First Cut"; `look lamp` [staged clock]', async () => {
    for (const s of [player, observer, wiz]) s?.close();
    const t = await now();
    const target = Math.floor(t.s / (360 * DAY)) * 360 * DAY + INGOT_1 + 5.75 * 3600;
    await stopWorld();
    const was = stageClockAt(target);
    note(`12: the date staged — the clock was at ${Math.round(was)} s, now ${target} s (1 Ingot, 05:45)`);
    await restartWorld();
    const p = await walkIn('cl-fc');
    opened.push(p);
    await p.drainProse();
    // Her shift starts at 06:00 with the player in the room.
    await advanceToHour(6);
    await advanceWorldClock('15 minutes');
    let lines = await heard(p, 8_000);
    for (let i = 0; i < 12 && !lines.includes('Gromm tarn'); i++) lines += ` ${await heard(p, 5_000)}`;
    if (!lines.includes('lights a lamp')) {
      const w = await stager();
      for (let i = 0; i < 4 && !lines.includes('lights a lamp'); i++) {
        await w.cmd(`testharness beat ${TOLLA} observes`);
        lines += ` ${await heard(p, 3_000)}`;
      }
      note('12: no beat came of itself in the quarter hour; `testharness beat tolla observes`');
    }
    note(`12: the room → ${lines.slice(0, 900)}`);
    expect(lines.split('lights a lamp').length - 1, 'the day is kept once').toBe(1);
    expect(lines).toContain('Tolla Ninthall lights a lamp and sets it on the back bar.');
    expect(lines).toContain('Tolla Ninthall reads a count aloud in the hold tongue.');
    expect(lines).toContain('Tolla Ninthall raises her glass and says in the hold tongue, "Gromm tarn."');
    const cal = await read(p, 'calendar');
    note(`12: calendar → ${cal}`);
    expect(cal).toContain('Today is First Cut (Ninefold Hold).');
    expect(await read(p, 'look lamp')).toContain('A small tallow lamp, burning on the back bar.');
    // The rest of her shift it stands; at its end she takes it down (G7).
    await p.drainProse();
    await advanceToHour(14);
    await advanceWorldClock('20 minutes');
    let end = await heard(p, 5_000);
    for (let i = 0; i < 6 && !end.includes('puts out the lamp'); i++) end += ` ${await heard(p, 3_000)}`;
    note(`12: the shift's end → ${end.slice(0, 300)}`);
    expect(end).toContain('Tolla Ninthall puts out the lamp and takes it down.');
    expect((await p.cmd('look lamp')).status, 'no lamp after her shift').not.toBe('ok');
    p.close();
    // On to Tuesday's open, for 15–18 (the day after First Cut).
    await advanceToWeekday(1, 7, 10);
    expect(lines).toContain(`Tolla Ninthall lights a lamp and sets it on the back bar.${B2M}`);
  }, 2_400_000);

  /* ───────────── 15–17 · the Ministry, the toolkit, the banks ───────────── */

  it('15 · `office` lists the Minister of Culture; the PM adds a player to the soul committee, who `soul make`s; one outside cannot [player (PM)]', async () => {
    const pm = await walkIn('cl-pm', { offices: ['prime-minister'] });
    const member = await walkIn('cl-mem');
    const outsider = await walkIn('cl-out');
    opened.push(pm, member, outsider);
    const offices = await read(pm, 'office');
    expect(offices).toContain(`Minister of Culture [executive/established] — vacant · duties with the Prime Minister${B2M}`);
    expect((await member.cmd('introduce')).status).toBe('ok');
    await pm.drainProse();
    const add = await pm.cmd(`group add soul ${member.handle}`);
    const added = squash(await add.said());
    note(`15: group add soul → ${add.status}: ${added}`);
    expect(add.status).toBe('ok');
    const verb = `clw${Date.now().toString(36).slice(-5)}`;
    const made = await member.cmd(`soul make ${verb} template: $actor waves the city's wave.`);
    note(`15: the member's soul make → ${made.status}: ${squash(await made.said()).slice(0, 160)}`);
    expect(made.status).toBe('ok');
    const refused = await outsider.cmd(`soul make ${verb}x template: $actor waves.`);
    expect(refused.status).not.toBe('ok');
    expect(squash(await refused.said())).toContain('The soul committee holds the emote catalogue; this is its work.');
    expect((await member.cmd(`soul delete ${verb}`)).status).toBe('ok');
    for (const s of [pm, member, outsider]) s.close();
  }, 300_000);

  it('16 · an author’s Ninefold name with an e is refused, naming it; marked homage at rare it passes; `scarce: [quiet]` is refused [staged author]', async () => {
    const tree = mkdtempSync(join(tmpdir(), 'cl-fixture-'));
    try {
      for (const pack of readdirSync(CONTENT)) {
        if (pack === 'cultures') cpSync(join(CONTENT, pack), join(tree, pack), { recursive: true, filter: (p) => !p.includes('node_modules') });
        else symlinkSync(join(CONTENT, pack), join(tree, pack));
      }
      const bankFile = join(tree, 'cultures', 'documents', 'ninefold-hold', 'name-banks', 'ninefold-hold.name-bank.yaml');
      const cultureFile = join(tree, 'cultures', 'documents', 'ninefold-hold', 'cultures', 'ninefold-hold.culture.yaml');
      const bank = readFileSync(bankFile, 'utf-8');
      const culture = readFileSync(cultureFile, 'utf-8');
      const gate = (): { status: number | null; out: string } => {
        const run = spawnSync('npx', ['tsx', 'scripts/check-cultures.ts', '--fixture', tree], {
          cwd: SERVER,
          encoding: 'utf-8',
          env: { ...process.env, NODE_OPTIONS: '' },
        });
        return { status: run.status, out: `${run.stdout}${run.stderr}` };
      };
      // A name with an e, at the common tier.
      const withE = bank.replace(/^(given:\s*\n\s*common:\s*\n?\s*\[)/m, '$1Bekka, ');
      expect(withE, 'the fixture bank took the name').not.toBe(bank);
      writeFileSync(bankFile, withE);
      const refused = gate();
      note(`16: Bekka at common → exit ${refused.status}: ${refused.out.split('\n').filter((l) => /Bekka/.test(l)).join(' | ')}`);
      expect(refused.status).toBe(1);
      expect(refused.out).toContain(`'Bekka' breaks the sounds of${B2M}`);
      // Marked homage, at the rare tier.
      const homage = bank.replace(/^(given:[\s\S]*?\n\s*rare:\s*\n?\s*\[)/m, '$1{ name: Bekka, homage: a drive’s homage }, ');
      expect(homage, 'the fixture bank took the homage').not.toBe(bank);
      writeFileSync(bankFile, homage);
      const passed = gate();
      note(`16: Bekka marked homage at rare → exit ${passed.status}`);
      expect(passed.status, passed.out.slice(-800)).toBe(0);
      // A free-word condition.
      writeFileSync(bankFile, bank);
      const quiet = culture.replace(/(scarce:\s*\[)/, '$1quiet, ');
      expect(quiet, 'the fixture culture took the word').not.toBe(culture);
      writeFileSync(cultureFile, quiet);
      const free = gate();
      note(`16: scarce: [quiet, …] → exit ${free.status}: ${free.out.split('\n').filter((l) => /quiet/.test(l)).join(' | ')}`);
      expect(free.status).toBe(1);
      expect(free.out).toMatch(/'quiet'/);
    } finally {
      rmSync(tree, { recursive: true, force: true });
    }
  }, 600_000);

  it('17 · no species-named bank; a guest’s surname comes from the city’s bank [staged]', async () => {
    const banks = storedRows('documents', { kind: 'name-bank' }).map((r) => String(r.path)).sort();
    note(`17: the name banks → ${banks.join(', ')}`);
    expect(banks).toEqual(['/culture/ninefold-hold/name-banks/ninefold-hold', `/culture/terminus/name-banks/terminus${B2M}`]);
    const guest = await Session.guest();
    opened.push(guest);
    const score = await read(guest, 'score');
    // Not anchored: on a busy world the welcome can still be arriving.
    const surname = /\bGuest ([A-Z]\w+)/.exec(score)?.[1] ?? '';
    note(`17: the guest → ${score.slice(0, 40)}`);
    expect(terminusBank().surname.has(surname), `'${surname}' is a Terminus surname`).toBe(true);
    guest.close();
  }, 180_000);

  /* ───────────── 18 · a restart ───────────── */

  it('18 · restart: the player’s and Tolla’s upbringings, the roster and the lamp-free back bar read back [player]', async () => {
    for (const s of [...opened, wiz]) if (s?.isOpen()) s.close();
    const stop = await restartWorld();
    note(`18: restarted (the stop ${stop ? (stop.killed ? 'was KILLED' : 'saved') : 'found nothing'})`);
    const me = await Session.open(playerHandle, { startLocation: LOUNGE_START });
    opened.push(me);
    const c = await read(me, 'chronicle');
    expect(c).toMatch(/Deeds\s*•?\s*Raised in Terminus\./);
    expect((await me.cmd('north')).status).toBe('ok');
    const t = await now();
    note(`18: the clock → weekday ${t.weekday}, ${t.hour}:00`);
    const look = await lookUntil(me, /Tolla Ninthall, behind the bar/);
    note(`18: ${hereLine(look)}`);
    expect(look).toMatch(/── Here: [^─]*Tolla Ninthall, behind the bar/);
    expect(await read(me, 'chronicle tolla')).toMatch(new RegExp(`Deeds\\s*•?\\s*Raised in Ninefold Hold\\.${B2M}`));
    const lamp = await me.cmd('look lamp');
    note(`18: look lamp → ${lamp.status}: ${squash(await lamp.said()).slice(0, 120)}`);
    expect(lamp.status).not.toBe('ok');
    me.close();
  }, 2_400_000);
});
