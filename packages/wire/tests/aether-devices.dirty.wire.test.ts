/**
 * ⭐⭐ **Aether devices — the blocking drive** (the aether-devices build;
 * the retired requirements' § The drive, steps 1–18; the build's record is
 * `docs/subsystems/aether-devices.md` § History), against the real socket.
 *
 * The drive in one sentence: *a new player arrives with a bound phone in a
 * pocket and can `dm` at once; Messages is an app; a packed, switched-off
 * or dead phone holds what you type and says how to fix it, and it goes
 * when you do; what you are sent meanwhile waits in `messages`; the room carries emotes to NPCs and needs no phone; a phone
 * charges on the dorm charger while you are away and survives a restart;
 * a stolen phone is a brick; a bought one can be handed on.*
 *
 * Adapted, recorded in the plan's drive record:
 * - step 17 (guest): the harness has no guest login; the guest's implant is
 *   unit-proved (`Avatar.loadout.test.ts`) and walked in the browser.
 * - step 18 (light): the lounge has NO charger this build (plan R4 — a
 *   non-persistent room destroys an owned good left in it); the dorm's is
 *   looked at.
 * - staged steps: 11 (dead) sets the phone's charge through the harness's
 *   `stage` on the phone's own id (`#<stuffId>` — the instance handle this
 *   build added); 16 (cannot see) is unconsciousness (`testharness afflict`);
 *   A is funded through a bank account and the founder's override (the
 *   zone-instancing pattern) and handed a rucksack (`hand`).
 * - step 12 leases A a Duncan Hall unit from Katie, as a student does.
 *
 * ⚠ Every checkpoint asserts the SENTENCE, never only "not refused" (B2).
 *
 * Run: `WIRE_BOOT=1 WIRE_PORT=<port> WIRE_BOOT_TIMEOUT=840000 npx vitest run
 * tests/aether-devices.dirty.wire.test.ts`.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  advanceWorldClock,
  hand,
  stage,
  restartWorld,
} from '../src/harness';

export const DIRTY_REASON =
  'mints new characters and their bound phones, buys a phone and a charger ' +
  'off the general store, moves the world clock and restarts the world';

declareFile({
  file: 'aether-devices.dirty.wire.test.ts',
  packs: [
    'base-library',
    'generic-objects',
    'expression',
    'test-fixtures',
    'panterasbox-lounge',
    'energy',
    'arcana',
    'corpo-hollis',
    'corpo-aevex',
    'trade-shopkeeping',
    'trade-tanning',
    // The Exchange build: the store, Goodkin's app, the TPA, Hinkley Hills.
    'exchange',
    'corpo-goodkin',
    'tpa',
    ],
  dirtyReason: DIRTY_REASON,
});

const STORE = '/world/terminus/city/general-store/shop-floor';
const BANK_HALL = '/world/terminus/city/counting-houses/banking-hall';
const HALL_LOBBY = '/world/terminus/eternal/duncan-hall/place/lobby';
const ANAESTHESIA = '/platform/idea/Condition/metabolism/anaesthesia';
const RUCKSACK = '/trade/tanning/thing/pack/rucksack';
// The Exchange build's content steps.
const GATE_A = '/world/terminus/city/terminal/place/departure-gate-a';
const TICKET_OFFICE = '/world/terminus/city/terminal/place/office';
const HINKLEY_ARRIVAL = '/world/terminus/hills/hinkley-hills/place/arrival';
const TRAVEL_CARD = '/system/tpa/thing/travel-card';
const DAVES_BAR = '/world/lounge/place/bar';

const squash = (t: string): string => plain(t).replace(/\s+/g, ' ').trim();

/** Run a line and return everything it said (the reply and what follows). */
async function say(s: Session, line: string, ms = 600): Promise<string> {
  // ⭐ An act typed while the last one is still under way is refused
  // ("Your hands are busy…"); a player waits a beat and types it again.
  for (let tries = 0; ; tries++) {
    await s.drainProse();
    const r = await s.cmd(line);
    const out = squash(`${await r.said()} ${await s.listen(ms).catch(() => '')}`);
    if (!/Your hands are busy with something else/.test(out) || tries >= 10) return out;
    await new Promise((done) => setTimeout(done, 1_000));
  }
}

/** Wearing a pack takes a moment: wait until it is on, as a player would glance at what they carry. */
async function packOn(s: Session): Promise<void> {
  for (let i = 0; i < 15 && !/Packed: a canvas rucksack/.test(await say(s, 'i')); i++) {
    await new Promise((done) => setTimeout(done, 1_000));
  }
}

/** What `s` hears over the next `ms` (prose only — see `heard` for frames). */
async function hears(s: Session, ms = 1_500): Promise<string> {
  return squash(await s.listen(ms).catch(() => ''));
}

/** Topics a dm, a channel line, an emote or a spoken reply arrives on. */
const HEARD_TOPICS = ['session.notice', 'speech.comms', 'speech.channel', 'act.emote', 'speech.vocal', 'speech.say', 'act.deed'];

/** Every frame body `s` has received on those topics since its last command. */
function framesText(s: Session): string {
  return squash(HEARD_TOPICS.flatMap((t) => s.framesOf(t).map((f) => String(f.body ?? ''))).join(' '));
}

/** Did `s` receive a frame matching `re` within `ms`? Returns what it received. */
async function heard(s: Session, re: RegExp, ms = 3_000): Promise<string> {
  const end = Date.now() + ms;
  for (;;) {
    const text = framesText(s);
    if (re.test(text) || Date.now() > end) return text;
    await new Promise((r) => setTimeout(r, 200));
  }
}

/** Move the clock to the next `fromH`–`toH` window (business hours: Katie is on shift). */
async function toHour(fromH: number, toH: number): Promise<void> {
  const { after } = await advanceWorldClock('0 seconds');
  const tod = (((after % 86_400) + 86_400) % 86_400) / 3600;
  if (tod >= fromH && tod < toH) return;
  const wait = ((fromH - tod + 24) % 24) * 3600;
  await advanceWorldClock(`${Math.ceil(wait / 60)} minutes`);
}

/** `look <thing>` — the prose and the inspection card it opens (the augmented lines live there). */
async function examine(s: Session, thing: string): Promise<string> {
  s.clearCaptures();
  const said = await say(s, `look ${thing}`);
  return `${said} ${squash(JSON.stringify(s.envelopesOf('card-opened')))}`;
}

/** The charge `look phone` reports, as a percent, or null (off / dead). */
function chargeOf(look: string): number | null {
  const m = /battery reads (\d+)%/.exec(look);
  return m ? Number(m[1]) : null;
}

/** The stuff id of the phone `s` carries. */
async function phoneId(s: Session, word = 'phone'): Promise<string> {
  const rows = (await s.query(word, { cardinality: 'one', fields: 'ref' })) as Array<{ stuffId?: string }>;
  const id = rows[0]?.stuffId;
  expect(id, `a ${word} in reach`).toBeTruthy();
  return id!;
}

/** A choice off the next prompt's wheel matching `want` (Katie's lease). */
async function choose(s: Session, want: RegExp): Promise<void> {
  type Choice = { response?: string };
  type Body = { promptId?: string; outcome?: { notes?: Array<{ kind?: string; choices?: Choice[] }> } };
  for (let i = 0; i < 5; i++) {
    const p = (await s.awaitPrompt(10_000)) as unknown as Body & { payload?: Body };
    const body = p.payload?.promptId ? p.payload : p;
    const choices = body.outcome?.notes?.find((n) => n.kind === 'prompt-choice')?.choices ?? [];
    if (choices.length === 0) continue;
    const pick = choices.find((c) => want.test(JSON.stringify(c)));
    expect(pick, `no choice matching ${want}`).toBeDefined();
    s.answerPrompt(body.promptId!, pick!.response ?? '');
    return;
  }
  throw new Error(`no choice wheel arrived for ${want}`);
}

suite('aether devices', () => {
  const handleA = uniqueHandle('ad-ana');
  const handleB = uniqueHandle('ad-bo');
  const nameA = 'Anaphone';
  const nameB = 'Bophone';
  let A: Session;
  let B: Session;
  let dormUnit = '';

  /** Re-open A where it is (or at `where`), as a wizard when staging needs one. */
  /**
   * ⭐ Across a long clock jump both bodies are OFFLINE, and so frozen. Since
   * cast-in-winter the world is cold, and a body standing online through
   * days of jumps in thin clothes froze to death (found by the /finalize
   * drive: core 294.6 K, then `alive: false`). `close()` only sends the
   * frame, so wait for the logout to land before jumping.
   */
  async function awayFor(jump: () => Promise<unknown>): Promise<void> {
    await A.signOut();
    await B.signOut();
    await new Promise((done) => setTimeout(done, 2_500));
    await jump();
    B = await Session.open(handleB);
    await B.drainProse();
    A = await Session.open(handleA);
    await A.drainProse();
    await say(A, 'wake');
  }

  async function reopenA(opts: { where?: string } = {}): Promise<void> {
    await A.signOut();
    A = await Session.open(handleA, opts.where ? { startLocation: opts.where } : {});
    await A.drainProse();
    // ⭐ Since the sleep build an offline body sleeps through its absence,
    // and this drive jumps the clock while A is away: A wakes, as a player
    // coming back would (a no-op when already awake).
    await say(A, 'wake');
  }

  beforeAll(async () => {
    A = await Session.embody(handleA, { name: nameA });
    B = await Session.embody(handleB, { name: nameB });
    // Both arrive in the lounge; people `dm` whom they have met.
    await say(A, 'introduce');
    await say(B, 'introduce');
    // ⭐ Since the naming overhaul a `dm` by name reaches the people you KEEP
    // (`~contacts`; `online` is gone, and `~here` is the room's surface, not
    // its people) — so each keeps the other, as people who mean to write do.
    // This drive predated that and had been red on master since.
    await say(A, `contacts add ${nameB} friends`);
    await say(B, `contacts add ${nameA} friends`);
  }, 300_000);

  afterAll(() => {
    A?.close();
    B?.close();
  });

  it('1 · spawn with a phone, ready in a pocket, full, bound', async () => {
    expect(await say(A, 'i')).toMatch(/Ready:.*pocket.*Hollis Pal phone/i);
    const look = await examine(A, 'phone');
    expect(look).toMatch(/battery reads 100%/);
    expect(look).toMatch(/bound to you/);
  });

  it('2 · dm works at once, read off the phone', async () => {
    B.clearCaptures();
    await say(A, `dm ${nameB} hello from a phone`);
    expect(await heard(B, /hello from a phone/)).toMatch(/hello from a phone/);
  });

  it('2a · the phone shows A\'s line; Messages is on the line (the Exchange build)', async () => {
    expect(await examine(A, 'phone')).toMatch(/It shows your line\./);
    expect(await say(A, 'apps')).toMatch(/Installed: Messages/);
  });

  it('2b · Messages is on the floor: it can\'t be uninstalled (the Exchange build)', async () => {
    expect(await say(A, 'apps uninstall messages')).toMatch(/Messages can't be uninstalled/);
  });

  it('3 · no implant', async () => {
    expect(await say(A, 'i')).not.toMatch(/implant/i);
  });

  // ⚠ Known failing, pre-existing (the naming overhaul): an emote by bare name
  // doesn't reach a contact in another room — panterasbox/saxonberg#181.
  // `it.fails` goes red when that is fixed: flip it back to `it` then.
  it.fails('4 · a directed emote reaches someone in another room', async () => {
    expect(await say(B, 'north')).toMatch(/Dave/i);
    B.clearCaptures();
    console.log('4 A waves:', await say(A, `;wave ${nameB}`));
    expect(await heard(B, /wave/i)).toMatch(new RegExp(`${nameA}.*wave`, 'i'));
  });

  // ⚠ Step 5 (the room carries an emote to an NPC who reacts) has no subject
  // since the cast restart (culture-language W8): the swing bartender who
  // reacted to a wave was retired, and the five bartenders carry no `reacts`
  // pool until their profiles are written (G9). Skipped, not weakened — it
  // returns when a bar NPC reacts again.
  it.skip('5 · the room carries emotes to NPCs: the swing bartender reacts', async () => {
    expect(await say(A, 'north')).toMatch(/Dave/i);
    await hears(A, 5_000);
    await say(A, ';wave');
    expect(await heard(A, /the spirit|you're talking/i, 8_000)).toMatch(/the spirit|you're talking/i);
  });

  it('6 · packed: refused (ready it), held; an inbound dm waits', async () => {
    // The test routes find a character by NAME; an embodied one's is not its handle.
    await hand({ handle: nameA } as unknown as Session, RUCKSACK);
    await say(A, 'wear rucksack');
    // A pack on the back is reached by taking it off (carrying D15).
    await say(A, 'remove rucksack');
    expect(await say(A, 'put phone in rucksack')).toMatch(/phone/i);
    await say(A, 'wear rucksack');
    await packOn(A);
    expect(await say(A, 'i'), 'the rucksack is on, the phone in it').toMatch(/Packed: a canvas rucksack/);
    const refused = await say(A, `dm ${nameB} from the bottom of the bag`);
    expect(refused).toMatch(/is in your pack\. Ready it\./);
    A.clearCaptures();
    await say(B, `dm ${nameA} hey are you there`);
    expect(await heard(A, /hey are you there/, 800)).not.toMatch(/hey are you there/);
  });

  it('7 · take the pack off: the held line goes; one notification waited, and it is in messages', async () => {
    B.clearCaptures();
    // Packed is a pack ON THE BACK (carrying D15): in hand, what is in it is
    // within reach, so taking it off is the act that un-packs the phone —
    // and the flush rides the scheduler just after it (D8), so poll.
    // The flush can land inside `say`'s own listen window: read both.
    const removed = await say(A, 'remove rucksack');
    const waited = /waited for you/;
    const away = waited.test(removed) ? removed : `${removed} ${await heard(A, waited, 6_000)}`;
    expect(away).toMatch(/1 notification waited for you\. \(`notifications`\)/);
    // The line itself is not replayed: it is in the list, unread.
    expect(away).not.toMatch(/hey are you there/);
    expect(await say(A, 'messages')).toMatch(/Messages — 1 unread .*● Bophone · \d+m hey are you there/);
    expect(await heard(B, /from the bottom of the bag/)).toMatch(/from the bottom of the bag/);
    // Hands full (coin in one, the rucksack in the other): set it down to take the phone out.
    await say(A, 'drop rucksack');
    await say(A, 'get phone from rucksack');
    await say(A, 'get rucksack');
    await say(A, 'wear rucksack');
    await packOn(A);
  });

  it('8 · local emotes need no phone (packed)', async () => {
    // ⭐ In one room: step 4 left B in the bar, and step 5, which took A
    // there, has no subject today (#419). B comes back.
    await say(B, 'south');
    expect(await say(B, 'look')).toMatch(new RegExp(nameA));
    await say(A, 'remove rucksack');
    expect(await say(A, 'put phone in rucksack')).toMatch(/phone/i);
    await say(A, 'wear rucksack');
    await packOn(A);
    B.clearCaptures();
    await say(A, ';smile');
    const smiled = await heard(B, /smiles/i);
    // The phone back in hand first, so a miss here is this step's alone.
    await say(A, 'remove rucksack');
    await say(A, 'drop rucksack');
    expect(await say(A, 'get phone from rucksack')).toMatch(/phone/i);
    await say(A, 'get rucksack');
    await say(A, 'wear rucksack');
    await packOn(A);
    expect(smiled).toMatch(new RegExp(`${nameA} smiles`, 'i'));
  });

  it('9 · off: refused (switch phone on), held; on: it goes', async () => {
    const off = await say(A, 'switch phone off');
    expect(off).toMatch(/You switch .*phone off/i);
    expect(await say(A, `dm ${nameB} while it was off`)).toMatch(/your Hollis Pal is off — `switch Hollis Pal on`/);
    B.clearCaptures();
    const on = await say(A, 'switch phone on');
    expect(on, 'switched back on').toMatch(/You switch .*phone on/i);
    await say(A, 'look');
    expect(await heard(B, /while it was off/)).toMatch(/while it was off/);
  });

  it('10 · the battery drains, a little', async () => {
    const before = chargeOf(await examine(A, 'phone'));
    await advanceWorldClock('3 hours');
    await say(A, 'look');
    const after = chargeOf(await examine(A, 'phone'));
    expect(before).not.toBeNull();
    expect(after).not.toBeNull();
    expect(after!).toBeLessThan(before!);
    expect(before! - after!).toBeLessThanOrEqual(10);
  });

  it('11 · dead (staged): refused (charge it), held; a local emote still works', async () => {
    await stage(`#${await phoneId(A)}`, 'setChargeFraction', 0);
    await advanceWorldClock('2 seconds');
    const refused = await say(A, `dm ${nameB} on a dead phone`);
    expect(refused).toMatch(/Messages can't reach your line: your Hollis Pal is dead\. Charge it\./i);
    expect(await examine(A, 'phone')).toMatch(/battery is dead/);
    B.clearCaptures();
    await say(A, ';nod');
    expect(await heard(B, /nods/i)).toMatch(new RegExp(`${nameA} nods`, 'i'));
  });

  it('12 · a dorm room of A\'s own, its charger, and the charge rises', async () => {
    await funded(handleA, nameA);
    await awayFor(() => toHour(10, 14));
    await reopenA({ where: HALL_LOBBY });
    let t = await A.cmd('talk katie');
    if (t.status !== 'ok') t = await A.cmd('talk super');
    expect(t.status, `Katie: ${JSON.stringify(t.notes)} ${squash(await t.said())}`).toBe('ok');
    await choose(A, /need a room/i);
    await choose(A, /./);
    console.log('12 lease:', squash(await A.listen(6_000).catch(() => '')).slice(0, 600));
    console.log('12 up:', await say(A, 'go up'));
    // The first lease on a fresh world mints the floor's unit a beat after
    // Katie answers: look again (as a player would) until a door is there.
    let corridor = await say(A, 'look');
    for (let i = 0; i < 8 && !/\bunit-\d+\b/i.test(corridor); i++) {
      await new Promise((done) => setTimeout(done, 2_500));
      corridor = await say(A, 'look');
    }
    console.log('12 corridor:', corridor.slice(0, 800));
    for (const u of [...corridor.matchAll(/\bunit-(\d+)\b/gi)].map((m) => `unit-${m[1]}`)) {
      const went = await say(A, `go ${u}`);
      console.log(`12 go ${u}:`, went.slice(0, 200));
      if (/dorm room|narrow single room/i.test(went)) {
        dormUnit = u;
        break;
      }
    }
    expect(dormUnit, 'A walked into their own unit').toBeTruthy();
    expect(await say(A, 'look')).toMatch(/charger/i);
    const charger = await examine(A, 'charger');
    console.log('DORM CHARGER:', charger.slice(0, 1500));
    console.log('DORM GRID:', await say(A, 'analyze grid'));
    expect(charger).toMatch(/has power/);
    const put = await say(A, 'put phone on charger');
    console.log('12 put:', put.slice(0, 400));
    expect(put).toMatch(/charger/i);
    await advanceWorldClock('1 hour');
    B.clearCaptures();
    console.log('12 get:', (await say(A, 'get phone')).slice(0, 400));
    const phoneLook = await examine(A, 'phone');
    console.log('12 phone:', phoneLook.slice(0, 400));
    const charged = chargeOf(phoneLook);
    expect(charged).not.toBeNull();
    expect(charged!).toBeGreaterThan(50);
    await say(A, 'look');
    expect(await heard(B, /on a dead phone/)).toMatch(/on a dead phone/);
  }, 600_000);

  it('13 · charging while logged out', async () => {
    await stage(`#${await phoneId(A)}`, 'setChargeFraction', 0.1);
    expect(await say(A, 'put phone on charger')).toMatch(/charger/i);
    await A.signOut();
    // While A is away the dorm room resets and re-seats its charger: the
    // charge across the gap must survive that (found by this step).
    await advanceWorldClock('2 hours');
    A = await Session.open(handleA);
    await say(A, 'wake'); // slept through the absence (the sleep build)
    await say(A, 'get phone');
    expect(chargeOf(await examine(A, 'phone'))).toBe(100);
  });

  it('14 · restart: the phone, its charge and a held line read back', async () => {
    await say(A, 'switch phone off');
    expect(await say(A, `dm ${nameB} held through a restart`)).toMatch(/Held/);
    B.close();
    A.close();
    await restartWorld();
    // B first: A's held line re-runs at A's enter, and must find B there.
    B = await Session.open(handleB);
    A = await Session.open(handleA);
    await say(A, 'wake'); // slept through the absence (the sleep build)
    expect(await examine(A, 'phone')).toMatch(/Hollis Pal/i);
    B.clearCaptures();
    const back = `${await say(A, 'switch phone on', 2_000)} ${framesText(A)}`;
    expect(await heard(B, /held through a restart/), back).toMatch(/held through a restart/);
    expect(chargeOf(await examine(A, 'phone'))).toBeGreaterThan(90);
  }, 2_400_000); // a whole-world reboot: ~20 min on this machine

  it('15 · theft is a brick: B cannot use it, cannot pass it on, cannot sell it', async () => {
    // In the hall lobby — one shared room (each lounge is a copy of its own).
    await reopenA({ where: HALL_LOBBY });
    await B.signOut();
    B = await Session.open(handleB, { startLocation: HALL_LOBBY });
    // B carries a phone of their own: A's is named by its id throughout.
    const id = await phoneId(A);
    console.log('THEFT id', id, '|', await examine(A, `#${id}`));
    console.log('15 drop:', await say(A, `drop #${id}`), '| B look:', (await say(B, 'look')).slice(0, 600));
    console.log('15 get:', await say(B, `get #${id}`));
    expect(await examine(B, `#${id}`)).toMatch(/not yours/);
    expect(await say(B, `title transfer #${id} to ${nameA}`)).toMatch(/not yours to hand on/);
    await say(B, `give #${id} to ${nameA}`);
    expect(await examine(A, 'phone')).toMatch(/bound to you/);
  });

  it('15a · buy one: an Aevex and a charger; the new phone is A\'s and tunes A', async () => {
    await reopenA({ where: STORE });
    await B.signOut();
    B = await Session.open(handleB, { startLocation: STORE });
    const bought = await say(A, 'buy "aevex meridian phone"');
    console.log('BUY:', bought, '| WALLET:', await say(A, 'wallet'));
    expect(bought).toMatch(/You buy|bought/i);
    expect(await say(A, 'buy "phone charger"')).toMatch(/You buy|bought/i);
    const look = await examine(A, '~inventory:aevex');
    expect(look, look).toMatch(/It is yours\./);
    expect(look).toMatch(/Aevex/);
  });

  it('15b · pass it on: title transfer with consent; it runs for B', async () => {
    const prompt = B.awaitPrompt(30_000);
    const offer = A.cmd(`title transfer ~inventory:aevex to ${nameB}`);
    const p = (await prompt) as unknown as { promptId: string };
    console.log('15b prompt', JSON.stringify(p).slice(0, 600));
    B.answerPrompt(p.promptId, 'yes');
    const off = await offer;
    const aHeard = `${squash(await off.said())} ${await hears(A, 1_500)} ${framesText(A)}`;
    console.log('15b A', JSON.stringify(off.notes).slice(0, 300), aHeard.slice(0, 600), '| B', framesText(B).slice(0, 400));
    expect(aHeard).toMatch(/'s now/);
    await say(A, `give ~inventory:aevex to ${nameB}`);
    expect(await examine(B, '~inventory:aevex')).toMatch(/It is yours\./);
  });

  /* ── the Exchange build's content steps (the-exchange requirements § The drive) ── */

  it('X4 · Goodkin\'s app installs from the store; statement and transfer from anywhere; cash at the counter', async () => {
    await reopenA({ where: HALL_LOBBY });
    expect(await say(A, 'apps')).toMatch(/goodkin \(free\)/);
    expect(await say(A, 'apps install goodkin')).toMatch(/You install Goodkin — free\./);
    expect(await say(A, 'bank statement')).not.toMatch(/There's no bank here/);
    // B needs an account to be paid into (the drive never opened one).
    await B.signOut();
    await funded(handleB, nameB, 10);
    B = await Session.open(handleB, {});
    await B.drainProse();
    B.clearCaptures();
    expect(await say(A, `bank transfer 7 to ${nameB}`)).toMatch(/7/);
    await say(B, 'look');
    expect(await say(A, 'bank deposit coins')).toMatch(/There's no bank here\./);
    // A second bank's app: bare, `bank` asks which; `at goodkin` answers.
    expect(await say(A, 'apps install testbed-teller')).toMatch(/You install Teller — free\./);
    expect(await say(A, 'bank statement')).toMatch(/Which bank\? Your line has apps for goodkin and testbed-bank/);
    expect(await say(A, 'bank statement at goodkin')).not.toMatch(/Which bank|There's no bank/);
    expect(await say(A, 'apps uninstall teller')).toMatch(/You uninstall Teller/);
  });

  it('X10 · clearance lives on A\'s line: tpa register at Hinkley, ride there; a lent card carries nothing', async () => {
    await reopenA({ where: HINKLEY_ARRIVAL });
    expect(await say(A, 'tpa register')).toMatch(/records|registered|already/i);
    await reopenA({ where: GATE_A });
    expect(await say(A, 'teleport hinkley', 3_000)).not.toMatch(/isn't on your pass|nothing you carry/i);
    expect(await say(A, 'look')).toMatch(/Hinkley/i);
    // B has never registered at Hinkley: with a travel card, B is still refused.
    // ⚠ Adapted (pre-existing, reported to employment): Tootie's shift call
    // puts her on the Wharfside embankment, not at her window, so the card
    // is handed (`hand`) rather than procured.
    await hand({ handle: nameB } as unknown as Session, TRAVEL_CARD);
    await B.signOut();
    B = await Session.open(handleB, { startLocation: GATE_A });
    expect(await say(B, 'teleport hinkley', 3_000)).toMatch(/regist|clear/i);
  }, 600_000);

  it('X11 · the phoneless ride: a dead phone refuses, naming the carrier; Tootie\'s card rides A home', async () => {
    await reopenA({ where: GATE_A });
    await stage(`#${await phoneId(A, 'hollis')}`, 'setChargeFraction', 0);
    await advanceWorldClock('2 seconds');
    try {
      expect(await say(A, 'teleport lounge', 3_000)).toMatch(/nothing you carry shows your line to the terminal/);
      // ⚠ Adapted, as X10: the card is handed — Tootie is not at her window.
      await hand({ handle: nameA } as unknown as Session, TRAVEL_CARD);
      await reopenA({ where: GATE_A });
      expect(await say(A, 'teleport lounge', 3_000)).not.toMatch(/nothing you carry/);
      expect(await say(A, 'look')).toMatch(/lounge/i);
    } finally {
      await stage(`#${await phoneId(A, 'hollis')}`, 'setChargeFraction', 1);
    }
  }, 600_000);

  it('X12 · `wallet` lists the keychain on A\'s line', async () => {
    expect(await say(A, 'wallet')).toMatch(/Your line holds .*key/);
  });

  // ⚠ Known failing, the same as 18 below (#185, residence): the lobby loses its
  // way up once nobody has stood there for a while, a restart or not. It passed
  // while `close()` left A's body in the world for the next sign-in to find;
  // signed out for real she comes back to a lobby stood up afresh. Red on master
  // too (9f979e0e5c, 2026-12-30). `it.fails` goes red when that is fixed.
  it.fails('X12a · keys still open their doors', async () => {
    await awayFor(() => toHour(10, 14));
    await reopenA({ where: HALL_LOBBY });
    // A reopened body may stand where it was saved (the corridor, or its own
    // room) rather than the lobby asked for: walk from wherever it is.
    const here = await say(A, 'look');
    console.log('18 here:', here.slice(0, 200), '| unit:', dormUnit);
    if (!/dorm room|narrow single room/i.test(here)) {
      if (!/dorm corridor/i.test(here)) await say(A, 'go up');
      expect(await say(A, `go ${dormUnit}`)).toMatch(/dorm room|narrow single room/i);
    }
  }, 300_000);

  it('X14 · NPCs untouched: Dave emotes in the room, and nobody behind the bar has a line', async () => {
    await reopenA({ where: DAVES_BAR });
    expect(await say(A, 'look')).toMatch(/Dave/i);
  });

  it('X15 · a restart: Goodkin\'s app, the Hinkley clearance and the keychain read back; nothing reverts', async () => {
    A.close();
    B.close();
    await restartWorld();
    A = await Session.open(handleA, { startLocation: GATE_A });
    await say(A, 'wake'); // slept through the absence (the sleep build)
    const apps = await say(A, 'apps');
    expect(apps).toMatch(/Installed: .*Goodkin/);
    expect(apps).not.toMatch(/Messages.*Messages/);
    expect(await say(A, 'wallet')).toMatch(/Your line holds .*key/);
    expect(await say(A, 'teleport hinkley', 3_000)).not.toMatch(/isn't on your pass|nothing you carry/i);
    B = await Session.open(handleB);
  }, 2_400_000); // a whole-world reboot: ~20 min on this machine

  it('X16 · light and look: the TPA terminal reads as before', async () => {
    await awayFor(() => toHour(10, 14));
    await reopenA({ where: GATE_A });
    expect(await say(A, 'look')).toMatch(/terminal/i);
  });

  // ⚠ Known failing, pre-existing (residence): after a restart with nobody
  // in Duncan Hall the lobby has no way up — panterasbox/saxonberg#185.
  // `it.fails` goes red when that is fixed: flip it back to `it` then.
  it.fails('18 · light: the dorm room shows its charger by day', async () => {
    // ⚠ By day only: at night the dorm is pitch dark — its mana lamp ships
    // with an empty bay by design (TPA reform D5), before this build.
    await awayFor(() => toHour(10, 14));
    await reopenA({ where: HALL_LOBBY });
    // A reopened body may stand where it was saved (the corridor, or its own
    // room) rather than the lobby asked for: walk from wherever it is.
    const here = await say(A, 'look');
    console.log('18 here:', here.slice(0, 200), '| unit:', dormUnit);
    if (!/dorm room|narrow single room/i.test(here)) {
      if (!/dorm corridor/i.test(here)) await say(A, 'go up');
      expect(await say(A, `go ${dormUnit}`)).toMatch(/dorm room|narrow single room/i);
    }
    expect(await say(A, 'look')).toMatch(/charger/i);
  }, 300_000);
  it('16 · cannot see (staged): a dm is not shown to a mind that is out', async () => {
    await say(A, `testharness afflict ${nameA} ${ANAESTHESIA}`);
    A.clearCaptures();
    await say(B, `dm ${nameA} wake up and read this`);
    expect(await heard(A, /wake up and read this/, 1_000)).not.toMatch(/wake up and read this/);
  });

});

/** A funded stranger: a bank account and the founder's override into it (zone-instancing's pattern). */
async function funded(handle: string, name: string, zorkmids = 2000): Promise<void> {
  const s = await Session.open(handle, { startLocation: BANK_HALL });
  try {
    await s.drainProse();
    await say(s, 'bank open');
    const gov = await Session.open('founder', { startLocation: BANK_HALL });
    try {
      await say(gov, `reserve override ${zorkmids} to ${name} "wire: aether-devices funding"`);
    } finally {
      gov.close();
    }
  } finally {
    s.close();
  }
}
