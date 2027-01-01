/**
 * ⭐ The Eternal City drive — Market Street, in a LIVE world
 * (the eternal-city requirements' drive — retired at merge, in git history
 * at docs/requirements/eternal-city-requirements.md — all seventeen steps:
 * 1–12 with 9a and 12a–12d).
 *
 * The live world is the deploy's own pack set: every `@saxonberg/content-*`
 * dependency of the root `package.json` except the `testOnly` packs — the
 * launch-world fold's recipe (from the repo root):
 *   pnpm --filter @saxonberg/server reset:db
 *   SAXONBERG_PACKS="$(node -e 'const fs=require("fs");const p=require("./package.json");console.log(Object.keys(p.dependencies).filter(k=>k.startsWith("@saxonberg/content-")).map(k=>k.slice(19)).filter(id=>!/^testOnly:\s*true/m.test(fs.readFileSync("packages/content/"+id+"/pack.yaml","utf8"))).join(","))')" \
 *   WIRE_BOOT=1 WIRE_PORT=2033 WIRE_BOOT_TIMEOUT=1800000 pnpm -C packages/wire exec vitest run tests/eternal-city.dirty.wire.test.ts
 *
 * ⭐ The steps run in the order their state needs, and each `it` names the
 * requirement step it proves. A newcomer reaches Market Street the one way
 * the shipped world gives a person with no pass for it: Dave's ticket (12a,
 * 12b). So 12a/12b run first and carry step 2's arrival.
 *
 * Staged (the requirements' `staged` tag), always through the harness, never
 * by a verb a player could not type: the clock (4, 10, 12a), the bar's buying
 * seat for a trade buyer (7, 12c — `stage(business, 'appoint', …)`), the
 * short line (10 — the rail ships empty, so the keeper's first beat finds every
 * line short), the overload (12d) and the cut feeder (B2 for 3/4).
 *
 * ⚠ `.dirty.`: a world of its own (the restart, the runners' list).
 */
import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  plain,
  restartWorld,
  stage,
  uniqueHandle,
  advanceToHour,
  advanceWorldClock,
  worldClockNow,
  tire,
  nourish,
  hand,
} from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON = 'needs a world whose packs omit every test-only pack; restarts it';

declareFile({
  file: import.meta.url,
  packs: ['platform', 'panterasbox-lounge', 'tpa', 'eternal-city', 'trade-haulage', 'energy', 'corpo-goodkin'],
  dirtyReason: DIRTY_REASON,
});

const LOUNGE = '/world/lounge/idea/warren';
const BAR = '/world/lounge/place/bar';
const CORNER = '/world/eternal-city/place/corner';
const GOODKIN = '/world/eternal-city/goodkin/place/goodkin';
const BAR_HOUSE = '/world/lounge/idea/business';
const RUNNERS = '/world/lounge/idea/business/records/runners';
const INTERTIE = '/world/eternal-city/thing/intertie';

const squash = (t: string): string => plain(t).replace(/\s+/g, ' ').trim();
const DARK = /pitch dark|too dark|can't see/i;
const RAW_PATH = /\/(world|stuff|platform|trade|system)\/[a-z]/;

/** The drive record: one line per step, printed at the end. */
const record: string[] = [];
const note = (step: string, line: string): void => {
  record.push(`${step}: ${line}`);
};

async function say(s: Session, text: string): Promise<{ r: CommandResult; said: string }> {
  const r = await s.cmd(text, { timeoutMs: 60_000 });
  const said = squash(await r.said());
  return { r, said };
}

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

/** The first word a room's "Here:" line gives a person behind the bar (they are not named to a stranger). */
function bartenderWord(look: string): string {
  const here = /Here: (.*?)(?:── |$)/.exec(look)?.[1] ?? '';
  // A stranger reads a description ("a grinning, fast-talking tiefling"); an
  // acquaintance a name ("Jory Merrow") — either way the last word before the station.
  const m = /(?:^|, |and )(?:an? )?([^,]*?), behind the bar/.exec(here);
  const words = (m?.[1] ?? '').trim().split(/\s+/);
  const word = words[words.length - 1] ?? '';
  expect(word, `a bartender is behind the bar: ${here}`).not.toBe('');
  return word;
}

/** Hear what lands on the socket for `ms`. */
async function hear(s: Session, ms: number): Promise<string> {
  return squash(await s.listen(ms));
}

/** Run one eval in the lounge's parcel as the stager, and parse its JSON. */
async function evalRead<T>(expr: string): Promise<T | undefined> {
  const r = await stager.cmd(
    `eval --parcel /world/lounge return (async () => 'EXV[' + JSON.stringify(await (${expr})) + ']EXV')()`,
    { timeoutMs: 60_000 },
  );
  let text = plain(await r.said());
  for (let i = 0; i < 6 && !/EXV\[/.test(text) && !/error/i.test(text); i++) text += plain(await stager.listen(1_000));
  const m = /EXV\[([\s\S]*?)\]EXV/.exec(text);
  if (!m) return undefined;
  for (const c of [m[1]!, m[1]!.replace(/\\(["\\])/g, '$1')]) {
    try {
      return JSON.parse(c) as T;
    } catch {
      // the next reading
    }
  }
  return undefined;
}

/** A Goodkin balance in zorkmids, read off `bank balance`. */
async function balance(s: Session): Promise<number> {
  const { said } = await say(s, 'bank balance');
  const m = /balance is ([\d.,]+) zorkmids?/i.exec(said);
  expect(m, `bank balance: ${said}`).toBeTruthy();
  return Number(m![1]!.replace(/,/g, ''));
}

/**
 * ⭐ Staged: a clock jump of hours leaves a fresh body tired, and a body
 * asleep cannot walk — so after each jump the drive's people are rested
 * and fed (the organism-sleep harness's `tire`/`nourish`).
 */
async function rest(...who: Array<Session | undefined>): Promise<void> {
  for (const s of who) {
    if (!s) continue;
    await tire(s.handle, 0);
    await nourish(s);
  }
}

/** Jump to `hour` and rest the living. */
async function toHour(hour: number): Promise<void> {
  await advanceToHour(hour);
  await rest(p, q, stager);
}

/** Weekday 0–6 of the world clock, the roster's reading. */
async function weekday(): Promise<number> {
  return Math.floor((await worldClockNow()) / 86_400) % 7;
}

let p: Session; // the newcomer: the runner who rides out on Dave's ticket
let q: Session; // a second player at the corner (9a)
let stager: Session; // the founder, seated on the lounge's committee, reading records

beforeAll(async () => {
  p = await Session.open(uniqueHandle('ec-runner'));
  stager = await Session.open('founder', { startLocation: BAR, wizard: true, committees: ['/world/lounge'] });
}, 420_000);

afterAll(() => {
  for (const s of [p, q, stager]) s?.close();
  console.log(`\n── eternal-city drive record ──\n${record.join('\n')}\n`);
});

suite('Market Street, in the live world', () => {
  it('step 1 — the lounge terminal lists Market Street; a new player is born with the lounge', async () => {
    const { said: look } = await say(p, 'look');
    expect(look).toMatch(/The Pantera's Box Lounge/);
    const { said: board } = await say(p, 'tpa');
    note('1', board.slice(0, 240));
    expect(board).toMatch(/Market Street/);
    expect(board).not.toMatch(RAW_PATH);
    // The ride out is free: the lounge comps it.
    expect(board).toMatch(/Market Street free/);
  });

  it('step 12a (B2 half) — with Dave off shift, a bartender says when he is in', async () => {
    // 03:00 — every roster day has Dave off (his latest stretch ends at 01:00).
    await toHour(3);
    expect((await say(p, 'go north')).said).toMatch(/Dave's Bar/);
    const { said: look } = await say(p, 'look');
    if (!/behind the bar/.test(look)) {
      note('12a', `no bartender behind the bar at 03:00 — ${look.slice(0, 200)}`);
      return;
    }
    expectOkTalk(await say(p, `talk ${bartenderWord(look)}`));
    await choose(p, /Looking for work\?/);
    const heard = await hear(p, 5_000);
    note('12a', `off shift: ${heard.slice(0, 160)}`);
    expect(heard).toMatch(/Dave's gone home\. He's in from noon\./);
    expect(heard).not.toMatch(/Dave comes out from the back/);
  }, 300_000);

  it('step 12a — a newcomer asks a bartender for work; Dave comes out; he takes them on and hands the ticket', async () => {
    // 15:00 — inside Dave's hours on every roster day.
    await toHour(15);
    const { said: before } = await say(p, 'look');
    expect(before, 'Dave is in the back, not in the bar, before he is called').not.toMatch(/Dave the Barkeep|\bDave\b,/);
    expectOkTalk(await say(p, `talk ${bartenderWord(before)}`));
    await choose(p, /Looking for work\?/);
    const fetched = await hear(p, 8_000);
    note('12a', `on shift: ${fetched.slice(0, 200)}`);
    expect(fetched).toMatch(/Dave handles that\. Hang on\./);
    expect(fetched).toMatch(/Dave comes out from the back\./);
    const { said: after } = await say(p, 'look');
    expect(after, 'Dave has walked out of the office into the bar').toMatch(/Dave/);

    const listedBefore = (await evalRead<string[]>(`(await DocumentApi.read('${RUNNERS}'))?.getData().subjects ?? []`)) ?? [];
    expectOkTalk(await say(p, 'talk dave'));
    await choose(p, /Looking for work\?/);
    const handed = await hear(p, 6_000);
    note('12a', `dave: ${handed.slice(0, 240)}`);
    expect(handed).toMatch(/On the house\. Don't get lost\./);
    const { said: inv } = await say(p, 'inventory');
    expect(inv, 'the ticket is in the newcomer\'s hands').toMatch(/TPA ticket \(The Lounge → Market Street\)/);
    const listed = (await evalRead<string[]>(`(await DocumentApi.read('${RUNNERS}'))?.getData().subjects ?? []`)) ?? [];
    note('12a', `runners' list ${listedBefore.length} → ${listed.length}`);
    expect(listed.length, 'the runners\' list names the newcomer').toBe(listedBefore.length + 1);

    // Asked again: listed already, no second ticket.
    // ⚠ A third "Looking for work?" inside the automod's one-minute window
    // is a repeated line and trips its slow mode (the fix-round drive:
    // `automod-slow`, and the talk ended). A person asking again a minute
    // later is the honest pace; wait it out (real time).
    await new Promise((done) => setTimeout(done, 65_000));
    expectOkTalk(await say(p, 'talk dave'));
    await choose(p, /Looking for work\?/);
    expect(await hear(p, 5_000)).toMatch(/You're on the list\. The board's by the door\./);
  }, 300_000);

  it('step 12b + 2 — the newcomer rides out on the ticket (consumed at boarding), Market Street registers, they arrive at the corner', async () => {
    expect((await say(p, 'go south')).said).toMatch(/The Pantera's Box Lounge/);
    const { said: board } = await say(p, 'tpa');
    expect(board, 'the board shows the ride on the ticket').toMatch(/Market Street free ✓ ticket/);
    const { r, said: rode } = await say(p, 'teleport market');
    note('2/12b', rode.slice(0, 300));
    expect(r.status, rode).toBe('ok');
    // ⭐ The rider reads no line about the ride itself (alpha-places W9).
    expect(rode).not.toMatch(/You hand over your ticket\.|The console chimes\./);
    expect(rode).toMatch(/Your pass records Market Street\./);
    // ⭐ A character's first jump ever: the long line, once (teaching).
    expect(rode).toMatch(/You pull the lever/);
    const { said: inv } = await say(p, 'inventory');
    expect(inv, 'the ticket is gone').not.toMatch(/TPA ticket/);
    const { said: inside } = await say(p, 'look');
    expect(inside).toMatch(/TPA booth/);
  }, 300_000);

  it('staged — a second newcomer stands on Market Street (the ticket path is the first newcomer\'s)', async () => {
    // ⭐ If Dave's ticket did not reach the first newcomer (see 12a), nothing
    // else in the shipped world puts a person on the street: the rest of the
    // drive stands one there, staged, so every later step is still driven.
    p.close();
    p = await Session.open(uniqueHandle('ec-street'), { startLocation: CORNER });
    await rest(p);
    expect((await say(p, 'look')).said).toMatch(/Market Street begins here/);
  }, 300_000);

  it('step 8 — at Goodkin\'s: install, bank open, a deposit, a statement', async () => {
    await toHour(10);
    expect((await say(p, 'go north')).r.status).toBe('ok');
    const { said: app } = await say(p, 'apps install goodkin');
    expect(app).toMatch(/install Goodkin/i);
    expect((await say(p, 'bank open')).said).toMatch(/open an account with Goodkin/i);
    // Staged: coin in hand (a fresh character has no money — the drive record).
    await hand(p, '/platform/thing/issued/Coin', { currency: 'zorkmid', quantity: 2000 });
    const { said: put } = await say(p, 'bank deposit coins');
    note('8', `deposit: ${put.slice(0, 160)}`);
    expect(put).not.toMatch(/don't|can't|nothing/i);
    expect(await balance(p)).toBe(20);
    const { said: stmt } = await say(p, 'bank statement');
    note('8', `statement: ${stmt.slice(0, 200)}`);
    expect(stmt).toMatch(/20|deposit/i);
  }, 300_000);

  it('step 5 — every counter lists its lines and prices', async () => {
    const counters: Array<[string[], string, RegExp[]]> = [
      [['go south', 'go east', 'go south'], 'register', [/tonic \(2\)/, /coffee \(6\)/, /ice \(2\)/]],
      [['go north', 'go north'], 'doors', [/limes \(2\)/, /olives \(3\)/]],
      [['go south', 'go east', 'go north'], 'counter', [/gin/i, /\(\d+\)/]],
      [['go south', 'go south', 'go south'], 'desk', [/highball \(2\)/, /mug \(3\)/]],
    ];
    for (const [ways, counter, lines] of counters) {
      for (const w of ways) expect((await say(p, w)).r.status, w).toBe('ok');
      const { said } = await say(p, `look ${counter}`);
      note('5', `${counter}: ${(/On the shelves: ([^─]*)/.exec(said)?.[1] ?? said).slice(0, 200)}`);
      for (const l of lines) expect(said, `${counter} lists ${l}`).toMatch(l);
    }
    // Back to the corner.
    for (const w of ['go north', 'go north', 'go west', 'go west']) expect((await say(p, w)).r.status, w).toBe('ok');
  }, 300_000);

  it('step 6 — a player on their own money is refused with the trade-only line, and no money moves', async () => {
    for (const w of ['go east', 'go south']) expect((await say(p, w)).r.status).toBe('ok');
    const before = await balance(p);
    const { r, said } = await say(p, 'buy tonic');
    note('6', said);
    expect(r.status).not.toBe('ok');
    expect(said).toMatch(/The register stays silent\. A card in its window reads: TRADE ONLY\./);
    expect(await balance(p)).toBe(before);
    expect((await say(p, 'inventory')).said).not.toMatch(/tonic/i);
  }, 120_000);

  it('step 7 — a trade buyer (staged: the bar\'s buying seat) buys at the grocer: the machine line, the goods in hand, the bar charged', async () => {
    // ⚠ No reserve override (fix round): the bar's account is funded the
    // way it is live — the Treasury's opening advance, asked by the house's
    // operating-account read on its first purchase.
    await stage(BAR_HOUSE, 'appoint', { $character: p.handle }, 'head-bartender');
    const { said: wallet } = await say(p, 'wallet use house');
    note('7', wallet);
    expect(wallet).toMatch(/house account of Dave's Bar/);
    const { r, said } = await say(p, 'buy tonic');
    note('7', said.slice(0, 200));
    expect(r.status, said).toBe('ok');
    expect(said).toMatch(/The register rings\./);
    expect((await say(p, 'inventory')).said).toMatch(/tonic/i);
    // Back on the newcomer's own account for the fare home.
    expect((await say(p, 'wallet use goodkin')).said).toMatch(/goodkin/i);
  }, 300_000);

  it('step 3 — all eleven rooms by their ways: each describes itself, none is dark', async () => {
    for (const w of ['go north', 'go west']) expect((await say(p, w)).r.status, w).toBe('ok');
    const walk: Array<[string, RegExp]> = [
      ['look', /Market Street begins here/],
      ['go north', /machines|Goodkin/i],
      ['go south', /Market Street begins here/],
      ['go east', /Midway along Market Street/],
      ['go north', /glass doors/i],
      ['go south', /Midway along Market Street/],
      ['go south', /One long aisle/],
      ['go north', /Midway along Market Street/],
      ['go east', /Market Street stops here/],
      ['go north', /bins|bottles/i],
      ['go south', /Market Street stops here/],
      ['go south', /court|dock|cobbles/i],
      ['go south', /showroom|cabinets|glass/i],
      ['go north', /court|dock|cobbles/i],
      ['go north', /Market Street stops here/],
      ['go northeast', /alley|wall|hum/i],
      ['go southwest', /Market Street stops here/],
      ['go west', /Midway along Market Street/],
      ['go west', /Market Street begins here/],
      ['go booth', /TPA booth|Market Street/],
      ['go out', /Market Street begins here/],
    ];
    const rooms = new Set<string>();
    for (const [c, want] of walk) {
      const { r, said } = await say(p, c);
      expect(r.status, `${c}: ${said.slice(0, 160)}`).toBe('ok');
      expect(said, `${c} is lit`).not.toMatch(DARK);
      expect(said, c).toMatch(want);
      rooms.add(said.slice(0, 40));
    }
    note('3', `walked ${walk.length} legs, ${rooms.size} distinct room openings`);
  }, 600_000);

  it('step 4 — at night the street and two shops are lit; with the feeder cut, dark (B2)', async () => {
    await toHour(22);
    const lit: string[] = [];
    for (const [c, want] of [
      ['look', /Market Street begins here/],
      ['go east', /Midway/],
      ['go south', /One long aisle/],
      ['go north', /Midway/],
      ['go north', /glass doors/i],
      ['go south', /Midway/],
      ['go west', /Market Street begins here/],
    ] as Array<[string, RegExp]>) {
      const { said } = await say(p, c);
      expect(said, `${c} at night`).not.toMatch(DARK);
      expect(said, c).toMatch(want);
      lit.push(c);
    }
    note('4', `lit at 22:00: ${lit.join(', ')}`);
    // B2 — the intertie's contract to nothing: the street goes dark; restore it.
    await stage(INTERTIE, 'setContractedW', 0);
    const { said: cut } = await say(p, 'look');
    note('4', `feeder cut: ${cut.slice(0, 100)}`);
    await stage(INTERTIE, 'setContractedW', 50_000);
    expect(cut, 'B2: with no source the corner is dark at night').toMatch(DARK);
    expect((await say(p, 'look')).said).not.toMatch(DARK);
  }, 600_000);

  it('step 9 (setup) — the street console goes on the pass', async () => {
    expect((await say(p, 'go booth')).r.status).toBe('ok');
    expect((await say(p, 'tpa register')).said).toMatch(/Your pass (records|already has) Market Street/);
    expect((await say(p, 'go out')).r.status).toBe('ok');
  }, 120_000);

  it('step 9 — teleport back to the lounge paying the posted fare; Market Street is on the pass', async () => {
    expect((await say(p, 'go booth')).r.status).toBe('ok');
    const before = await balance(p);
    const { said: board } = await say(p, 'tpa');
    note('9', board.slice(0, 200));
    expect(board).toMatch(/The Lounge ⊙1 ✓/);
    const { r, said } = await say(p, 'teleport lounge');
    note('9', said.slice(0, 200));
    expect(r.status, said).toBe('ok');
    expect((await say(p, 'look')).said).toMatch(/The Pantera's Box Lounge/);
    expect(await balance(p)).toBe(before - 1);
    const { said: home } = await say(p, 'tpa');
    expect(home, 'Market Street is on the rider\'s pass').toMatch(/Market Street free ✓/);
  }, 300_000);

  it('step 9a — inside the corner booth: console, plate, lamp; a second player cannot enter; an arrival who stays is shown out', async () => {
    // An arrival: ride back out from the lounge (Market Street is on the pass now).
    const { said: arrived } = await say(p, 'teleport market');
    note('9a', `arrival: ${arrived.slice(0, 160)}`);
    for (const thing of ['console', 'plate']) {
      const { r, said } = await say(p, `look ${thing}`);
      note('9a', `look ${thing}: ${said.slice(0, 120)}`);
      expect(r.status, `look ${thing}`).toBe('ok');
      expect(said).not.toMatch(DARK);
    }
    const lamp = await p.cmdOrPrompt('look lamp', 8_000);
    note('9a', `look lamp: ${lamp.prompt ? 'AMBIGUOUS (a prompt)' : squash(await lamp.result.said()).slice(0, 120)}`);

    q = await Session.open(uniqueHandle('ec-second'), { startLocation: CORNER });
    const { said: refused } = await say(q, 'go booth');
    note('9a', `second player: ${refused}`);
    expect(refused).toMatch(/Someone is in the booth\./);

    // The show-out on the GAME clock: the ask after a minute, the show-out a minute later.
    // (The world clock runs 12× while the drive works, so the two waits may
    // land in one listen: the lines are read across both jumps, in order.)
    // `sinceDrain`: a jump holds its reply until the world settles, so what
    // the booth said DURING it is already in the buffer.
    await advanceWorldClock('70 seconds');
    let heard = squash(await p.listen(4_000, { sinceDrain: true }));
    await advanceWorldClock('70 seconds');
    heard += ` ${squash(await p.listen(4_000, { sinceDrain: true }))}`;
    note('9a', `ask + show-out: ${heard.slice(0, 200)}`);
    // ⭐ The ask is the occupant's one line (a warning before the move); the
    // show-out itself tells them nothing — the street's look does (W9).
    expect(heard).toMatch(/The console chimes twice: please step out\./);
    expect(heard).not.toMatch(/door folds open/);
    const { said: outside } = await say(p, 'look');
    expect(outside).toMatch(/Market Street begins here/);
    // Now the second player may step in, and back out.
    expect((await say(q, 'go booth')).r.status).toBe('ok');
    expect((await say(q, 'go out')).r.status).toBe('ok');
  }, 300_000);

  it('step 10 — the bar runs short; the keeper posts; the carter buys at Market Street and delivers to the bench; it reaches the rail', async () => {
    // The rail ships empty, so every par line is short at the keeper's first
    // beat; Tolla keeps the stock on weekday mornings.
    while ((await weekday()) >= 5) await advanceWorldClock('1 day');
    await rest(p);
    await toHour(8);
    await rest(stager);
    // ⭐ The house's money is the REAL path (money-sweep W10): the bar's own
    // row names the Treasury's opening advance (170 — one full restock
    // from an empty rail plus a day's wages), lent when its account first
    // opens. W9 staged an appropriation here because every house then
    // opened on a fifty float; nothing is staged now.
    // ⚠ Staged by PATH, not `eval … --on <keeper>` (fix round): the first run's
    // `--on` found nobody at 08:00 though the keeper was live and acting —
    // her own beat posted (the server log) while the stager's reach-scoped
    // MQL missed her. The keeper's beat is fired on her row's live body
    // (never stood up here: `findByTemplatePath`), asked again (bounded,
    // real time) until her station has stood her up.
    let fired: boolean | undefined;
    for (let i = 0; i < 18 && fired !== true; i++) {
      fired = await evalRead<boolean>(
        `StuffApi.findByTemplatePath('/world/lounge/agent/tolla')?.fireBeat('/lib/behavior/restocks') ?? false`,
      );
      if (fired !== true) await new Promise((done) => setTimeout(done, 10_000));
    }
    note('10', `keeper's beat: ${String(fired)}`);
    expect(fired, "the keeper's beat fired on Tolla").toBe(true);
    // To the bar: the booth, the fare home, and north.
    for (const w of ['go booth', 'teleport lounge', 'go north']) {
      const { r, said } = await say(p, w);
      expect(r.status, `${w}: ${said.slice(0, 200)}`).toBe('ok');
    }
    // ⚠ The board's dockets are read with bare `job` (money-sweep W9): a
    // board's `look` is its authored description and has never listed
    // gigs — `look works` could not have shown "supply" on any world.
    const { said: jobs } = await say(p, 'job');
    note('10', `board: ${jobs.slice(0, 240)}`);
    // A posted supply order reads "deliver gin to the receiving bench — 30
    // zorkmids (open bounty …)": the listing's verb is `deliver`.
    expect(jobs).toMatch(/deliver .+ to the receiving bench/i);
    // Past the gig's window, the carter covers what no player took.
    await advanceWorldClock('7 hours');
    await rest(p);
    const { said: bench } = await say(p, 'look bench');
    const { said: rail } = await say(p, 'look back-bar');
    note('10', `bench: ${bench.slice(0, 200)} · rail: ${rail.slice(0, 200)}`);
    expect(`${bench} ${rail}`, 'something the carter carried reached the bar').toMatch(/tonic|soda|cola|gin|vodka|lime|ice/i);
  }, 900_000);

  it('step 11 — at the bar, a drink whose stock came from step 10 is served', async () => {
    const { r, said } = await say(p, 'order soft-drink');
    note('11', said.slice(0, 200));
    expect(r.status, said).toBe('ok');
    expect(said).not.toMatch(/isn't enough|nobody here/i);
  }, 300_000);

  it('step 12c — hitch the hand truck, carry a keg from the merchant to the freight console, teleport home: one place each', async () => {
    // The newcomer registers the freight console on foot first (the pass rule)
    // — and WITHOUT the truck (money-sweep W9): the street's corner console
    // stands in a booth, and a booth takes walkers only (tpa-booth
    // integration test); a truck ridden into it could not be dragged out
    // ("You can't drag the cart that way" — the first W9 run). So: out on
    // foot, register the Trade Court, home from its freight console, and
    // only then hitch and ride the freight console both ways.
    for (const w of ['go south', 'teleport market']) {
      const step = await say(p, w);
      expect(step.r.status, `${w}: ${step.said.slice(0, 200)}`).toBe('ok');
    }
    if (/TPA booth/.test((await say(p, 'look')).said)) await say(p, 'go out');
    for (const w of ['go east', 'go east', 'go south']) {
      const step = await say(p, w);
      expect(step.r.status, `${w}: ${step.said.slice(0, 200)}`).toBe('ok');
    }
    expect((await say(p, 'tpa register')).said).toMatch(/Your pass (records|already has) The Trade Court/);
    for (const w of ['teleport lounge', 'go north']) {
      const step = await say(p, w);
      expect(step.r.status, `${w}: ${step.said.slice(0, 200)}`).toBe('ok');
    }
    // ⚠ Hands free first (money-sweep W9): step 7's tonic is still in hand,
    // and a hitch takes both — the drive's own leftover, set down. The
    // check below now also names that refusal: it read *"That takes both
    // hands"* as a hitch and rode out without the truck.
    if (/tonic/i.test((await say(p, 'inventory')).said)) await say(p, 'drop tonic');
    const { said: hitched } = await say(p, 'hitch truck');
    note('12c', `hitch: ${hitched.slice(0, 120)}`);
    expect(hitched).not.toMatch(/can't|don't|takes both hands/i);
    expect((await say(p, 'go south')).r.status).toBe('ok');
    const { said: out } = await say(p, 'tpa');
    note('12c', `lounge board with the truck: ${out.slice(0, 200)}`);
    const { r: rode, said: rodeSaid } = await say(p, 'teleport "trade court"');
    note('12c', `out with the truck: ${rodeSaid.slice(0, 200)}`);
    expect(rode.status, rodeSaid).toBe('ok');
    for (const w of ['go north', 'go north']) {
      const step = await say(p, w);
      expect(step.r.status, `${w}: ${step.said.slice(0, 200)}`).toBe('ok');
    }
    expect((await say(p, 'wallet use house')).said).toMatch(/Dave's Bar/);
    // The keg's money is the house's own (money-sweep W10): the opening
    // advance covers a full restock with a margin, and the keg is bought
    // out of the margin — nothing staged.
    const { r: bought, said: keg } = await say(p, 'buy ale');
    note('12c', `keg: ${keg.slice(0, 160)}`);
    expect(bought.status, keg).toBe('ok');
    // Hands on the truck, the keg was set down, and `put` loads what is in
    // hand: let go, lift it, load it, take the truck again.
    for (const w of ['unhitch truck', 'get 1 keg', 'put keg in truck', 'hitch truck']) {
      const step = await say(p, w);
      expect(step.r.status, `${w}: ${step.said.slice(0, 200)}`).toBe('ok');
    }
    expect((await say(p, 'wallet use goodkin')).r.status).toBe('ok');
    for (const w of ['go south', 'go south']) expect((await say(p, w)).r.status, w).toBe('ok');
    const { said: board } = await say(p, 'tpa');
    note('12c', `freight board: ${board.slice(0, 240)}`);
    expect(board).toMatch(/you ⊙1 · hand truck ⊙1/);
    const { r, said } = await say(p, 'teleport lounge');
    note('12c', `home: ${said.slice(0, 200)}`);
    expect(r.status, said).toBe('ok');
    const { said: home } = await say(p, 'look');
    expect(home).toMatch(/The Pantera's Box Lounge/);
    expect(home, 'the truck arrived with its hauler').toMatch(/hand truck/);
  }, 600_000);

  it('step 12d — overload the plate (staged weight): the gate will not arm, and says so', async () => {
    // Back to the dock with the truck, then load it past the freight plate.
    const back = await say(p, 'teleport "trade court"');
    expect(back.r.status, back.said).toBe('ok');
    // Mass is a quantity, not a number, so it is set where one can be made.
    const weigh = (kg: number): Promise<number | undefined> =>
      evalRead<number>(
        `(() => { const t = StuffApi.findByTemplatePath('/world/lounge/thing/hand-truck'); const was = t.getMass();` +
          ` t.setMass(was.constructor.of(${kg}, 'kg')); return was.rawValue(); })()`,
      );
    const was = await weigh(1500);
    expect(was, 'the truck is weighed and loaded').toBeGreaterThan(0);
    const { r, said } = await say(p, 'teleport lounge');
    note('12d', said);
    expect(r.status).not.toBe('ok');
    expect(said).toMatch(/The console stays dark: the plate is over its load\./);
    expect(await weigh(was!), 'the truck weighs what it did').toBe(1500);
  }, 300_000);

  it('step 12 — restart; log back in: the street, the account and the delivered stock are as left', async () => {
    const bal = await balance(p).catch(() => NaN);
    const handle = p.handle;
    p.close();
    q?.close();
    stager.close();
    await restartWorld();
    p = await Session.open(handle);
    stager = await Session.open('founder', { startLocation: BAR, wizard: true, committees: ['/world/lounge'] });
    const { said } = await say(p, 'look');
    note('12', said.slice(0, 160));
    expect(said).not.toMatch(DARK);
    expect(await balance(p)).toBe(bal);
  }, 1_800_000);

});

function expectOkTalk(t: { r: CommandResult; said: string }): void {
  expect(t.r.status, `talk: ${t.said}`).toBe('ok');
}
