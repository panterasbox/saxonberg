/**
 * ⭐⭐ **Moderation go-live — the blocking drive** (the moderation-go-live
 * build; docs/requirements/moderation-go-live-requirements.md § The drive),
 * against the real socket.
 *
 * Built a wave at a time: each wave adds the steps it makes true, and W10
 * completes the file (the restart, B2). Landed so far:
 *
 * - **W1** — step 9 less the report (the report is W5's way in, so the mute
 *   here is by name, `--in help`), step 10 (by gutter number, uncited, then
 *   cited; a second act left uncited), step 11 (the sanction clock moved
 *   past the end frees the line with nothing written; `--extend` and
 *   `--lift` each append).
 * - **W2** — step 12 (a realm-wide `--emote-only` hold: catalog emotes and a
 *   manner from the vocabulary pass; an outside manner, `say`, `dm`, a
 *   free-form `emote` and a forum post are refused; Bea's manners stay
 *   free).
 * - **W3** — step 13 (the founder `delete`s one of Iffy's lines by gutter
 *   number: Bea and Cal, who saw it, get the retraction live; Cal signs out
 *   and back in and the record's backfill carries the replacement; the log
 *   records it).
 * - **W4** — steps 14–17: an eject out of the testbed building to the plaza
 *   (not the lounge) and back in; a place ban that puts Iffy out and refuses
 *   the walk in; an account ban confirmed on the evidence, which ends Iffy's
 *   session and holds the account at the door; a second seat refused a
 *   sentence and its three-week mute cut to the backstop; a network ban on
 *   the signed-out Iffy (found by stored name) that refuses a new account
 *   from Iffy's address and lets Cal, already in good standing there, in —
 *   the address on no seat's screen, and on the operator's script.
 *
 * - **W5** — step 1 (the conduct code and the public log on the web,
 *   anonymous, and `help conduct` in the game), step 8 (Bea reports Iffy's
 *   line in Help by gutter number: filed, and nothing more; the founder's
 *   `reports <#>` carries the line; Iffy hears nothing), step 9 now FROM
 *   the report (`mute --report <#>`), step 18 (Iffy appeals the account ban
 *   from the sign-in screen: filed, awaiting a second reviewer, in the
 *   founder's queue).
 *
 * People: the founder (operator, Prime Minister and — ex officio — High
 * Constable, by default), Iffy (the offender), Bea (an ordinary player).
 *
 * ⚠ Every checkpoint asserts the SENTENCE, never only "not refused" (B2).
 *
 * Run: `WIRE_BOOT=1 WIRE_PORT=2019 WIRE_BOOT_TIMEOUT=840000 npx vitest run
 * tests/moderation-go-live.dirty.wire.test.ts`.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'child_process';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { Session, declareFile, uniqueHandle, plain, expectOk, PLAZA, EXITS, SERVER_URL } from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON =
  'writes moderation record rows — the record is append-only and a nightly ' +
  'reset keeps it — and moves the sanction clock';

declareFile({
  file: 'moderation-go-live.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'generic-objects'],
  dirtyReason: DIRTY_REASON,
});

const squash = (t: string): string => plain(t).replace(/\s+/g, ' ').trim();

/** The refusal reason a dispatch carried, if any. */
function reasonOf(r: CommandResult): string | null {
  for (const n of r.notes as Array<{ kind?: string; reason?: string }>) {
    if (
      n.kind === 'refused' ||
      n.kind === 'command-rejected' ||
      n.kind === 'controller-rejected' ||
      n.kind === 'validator-failed'
    ) {
      return n.reason ?? n.kind ?? null;
    }
  }
  return null;
}

/** Run a line and return everything it said. */
async function say(s: Session, line: string, ms = 600): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const r = await s.cmd(line);
  const text = squash(`${await r.said()} ${await s.listen(ms).catch(() => '')}`);
  return { r, text };
}

/** Every frame body `s` has received on `topic` since its last clear. */
function bodies(s: Session, topic: string): string {
  return squash(s.framesOf(topic).map((f) => String(f.body ?? '')).join(' '));
}

/** The entry number an act's answer gives (`Entry 12: …`). */
function entryOf(text: string): number {
  const n = /Entry (\d+):/.exec(text)?.[1];
  if (!n) throw new Error(`no entry number in: ${text}`);
  return Number(n);
}

/** The server package, where the operator's address script runs (with the world's own `.env`). */
const SERVER = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'server');
/** The testbed's building — the bank, the hall and the shop (scaffold.ts). */
const BUILDING_EXTENT = '/world/testbed/building';
/**
 * ⭐ Iffy's network address: a TEST-NET-3 address of this run's own, never the
 * machine's — every test account signs up from localhost, and a network ban
 * on that would refuse every account the rest of the world makes.
 */
const IFFY_ADDR = `203.0.113.${(Date.now() % 250) + 1}`;

let founder: Session;
let iffy: Session;
let bea: Session;
let cal: Session;
let dee: Session | undefined;
let iffyName = '';
let beaName = '';
let calName = '';
const record: string[] = [];
const note = (line: string): void => {
  record.push(line);
};

/** Entries this run must end: lifted in afterAll so a rerun starts clean. */
const live: number[] = [];

suite('moderation go-live — the gate, mute, emote-only, delete, eject, ban, report and appeal (W1–W5)', () => {
  beforeAll(async () => {
    founder = await Session.open('founder', { startLocation: PLAZA });
    iffyName = uniqueHandle('mgl-iffy');
    iffy = await Session.open(iffyName, { startLocation: PLAZA, forwardedFor: IFFY_ADDR });
    beaName = uniqueHandle('mgl-bea');
    bea = await Session.open(beaName, { startLocation: PLAZA });
    calName = uniqueHandle('mgl-cal');
    cal = await Session.open(calName, { startLocation: PLAZA });
    for (const s of [founder, iffy, bea]) await s.cmd('chat join help');
    await founder.cmd('testharness sanction-clock clear');
  }, 300_000);

  afterAll(async () => {
    for (const n of live) await founder?.cmd(`mute --entry ${n} --lift`).catch(() => undefined);
    await founder?.cmd('testharness sanction-clock clear').catch(() => undefined);
    for (const s of [founder, iffy, bea, cal, dee]) if (s?.isOpen()) s.close();
    console.log(`\n── moderation-go-live drive record ──\n${record.join('\n')}\n`);
  }, 120_000);

  it('step 1 [instant · player] — signed out, the conduct code and the public log read on the web; `help conduct` reads the same code', async () => {
    const code = await fetch(`${SERVER_URL()}/api/conduct`, { credentials: 'omit' });
    expect(code.status).toBe(200);
    expect(code.headers.get('set-cookie')).toBeNull();
    const body = (await code.json()) as { title: string; rules: Array<{ number: number; title: string }> };
    expect(body.title).toBe('Saxonberg Conduct Code');
    expect(body.rules.map((r) => r.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);

    const log = await fetch(`${SERVER_URL()}/api/moderation/log`, { credentials: 'omit' });
    expect(log.status).toBe(200);
    const rows = (await log.json()) as Array<Record<string, unknown>>;
    expect(Array.isArray(rows)).toBe(true);
    // A fresh world's log is empty; a reused one carries earlier runs' acts
    // — either way, no row carries a person.
    for (const r of rows) expect(Object.keys(r).sort()).toEqual(['act', 'at', 'class', 'entry', 'lifted', 'line', 'rule', 'seat', 'until', 'where']);

    const help = await say(founder, 'help conduct', 1_000);
    expect(help.text, help.text).toMatch(/Go after ideas, not people/);
    expect(help.text, help.text).toMatch(/Play your own character/);
    note(`1 green: 8 rules on the web and in \`help conduct\`; the log read anonymously (${rows.length} row(s))`);
  }, 60_000);

  let report = 0;

  it('step 8 [instant · player] — Bea reports Iffy\'s line in Help: filed, and nothing more; the founder\'s queue carries the delivered line; Iffy is told nothing', async () => {
    for (const s of [iffy, bea]) s.clearCaptures();
    expectOk(await iffy.cmd('chat help you are a clown and everyone knows it'));
    await bea.listen(1_000).catch(() => '');
    const seen = bea
      .framesOf('speech.channel')
      .find((f) => String(f.body ?? '').includes('you are a clown'));
    const gutter = seen?.meta?.frameId;
    expect(gutter, "the line has a gutter number on Bea's screen").toBeTypeOf('number');

    const filed = await say(bea, `report --msg ${gutter} --rule 2 --note "not the first time"`);
    expectOk(filed.r);
    expect(filed.text, filed.text).toMatch(/Your report is filed \(entry (\d+)\)\. Thank you\./);
    report = Number(/entry (\d+)/.exec(filed.text)![1]);

    const queue = await say(founder, 'reports');
    expect(queue.text, queue.text).toMatch(new RegExp(`#${report} · .+ · report · about .+ · in Help · rule 2`));
    const one = await say(founder, `reports ${report}`);
    expect(one.text, one.text).toMatch(/Delivered to the reporter:/);
    expect(one.text, one.text).toMatch(/you are a clown and everyone knows it/);
    expect(one.text, one.text).toMatch(/Note: not the first time/);
    expect(one.text, '⛔ the queue never names who reported').not.toContain(beaName);

    await iffy.listen(800).catch(() => '');
    const iffyHeard = squash(iffy.allFrames().map((f) => String(f.body ?? '')).join(' '));
    expect(iffyHeard, iffyHeard).not.toMatch(/report/i);
    expect(iffyHeard).not.toContain(beaName);
    note(`8 green: report ${report} filed by gutter number; the founder's queue carries the line; Iffy told nothing`);
  }, 120_000);

  let helpMute = 0;

  it('step 9 [instant · player] — from the report: a 10-minute mute in Help refuses Iffy there with the notice; a room stays free; the line names nobody', async () => {
    iffy.clearCaptures();
    const act = await say(founder, `mute --report ${report} --for 10m --rule 2`);
    expectOk(act.r);
    expect(act.text, act.text).toMatch(/the High Constable muted someone in Help under rule 2 for 10 minutes/);
    // ⛔ The public line never names the offender (only the seat's own head does).
    expect(act.text.split('Entry ')[1] ?? '', act.text).not.toContain(iffyName);
    helpMute = entryOf(act.text);

    // At once: the notice, before Iffy types anything.
    await iffy.listen(1_000).catch(() => '');
    const told = squash(iffy.allFrames().map((f) => String(f.body ?? '')).join(' '));
    expect(told, told).toMatch(/You are muted in Help by the High Constable \(rule 2\)/);

    const refused = await say(iffy, 'chat help hello there');
    expect(reasonOf(refused.r), JSON.stringify(refused.r.notes)).toBe('moderation-muted');
    expect(refused.text, refused.text).toMatch(new RegExp(`To appeal, type .?appeal ${helpMute}`));
    expect(refused.text).toMatch(/for 10 minutes more|for 9 minutes more/);
    // Nobody received it.
    await bea.listen(800).catch(() => '');
    expect(bodies(bea, 'speech.channel')).not.toContain('hello there');

    bea.clearCaptures();
    expectOk(await iffy.cmd('say the room still hears me'));
    await bea.listen(1_000).catch(() => '');
    expect(bodies(bea, 'speech.vocal'), bodies(bea, 'speech.vocal')).toContain('the room still hears me');
    // The report is answered: it has left the queue.
    const queue = await say(founder, 'reports');
    expect(queue.text, queue.text).not.toMatch(new RegExp(`#${report} · `));
    note(`9 green (from report ${report}): entry ${helpMute}; refused in Help with the notice; the plaza heard Iffy`);
  }, 120_000);

  let byLine = 0;
  let uncited = 0;

  it('step 10 [instant · player] — by gutter number, uncited, then cited; a second act left uncited reads uncited', async () => {
    founder.clearCaptures();
    expectOk(await iffy.cmd('say a line to point at'));
    await founder.listen(1_000).catch(() => '');
    const frame = founder
      .framesOf('speech.vocal')
      .find((f) => String(f.body ?? '').includes('a line to point at'));
    const gutter = frame?.meta?.frameId;
    expect(gutter, 'the line has a gutter number on the founder\'s screen').toBeTypeOf('number');

    const act = await say(founder, `mute --msg ${gutter} --for 1h`);
    expectOk(act.r);
    expect(act.text, act.text).toMatch(/the High Constable muted someone in .+ uncited for 1 hour/);
    byLine = entryOf(act.text);
    live.push(byLine);

    const cite = await say(founder, `mute --entry ${byLine} --rule 6`);
    expectOk(cite.r);
    expect(cite.text, cite.text).toMatch(/under rule 6 for 1 hour/);

    const refused = await say(iffy, 'say now?');
    expect(reasonOf(refused.r)).toBe('moderation-muted');
    expect(refused.text, refused.text).toMatch(/\(rule 6\)/);

    const second = await say(founder, `mute ${iffyName} --at /world/testbed --for 2h`);
    expectOk(second.r);
    expect(second.text, second.text).toMatch(/ uncited for 2 hours/);
    uncited = entryOf(second.text);
    live.push(uncited);
    note(`10 green: by line → entry ${byLine}, cited rule 6; a second (${uncited}) left uncited`);
  }, 120_000);

  it('step 11 [instant · staged] — the clock past the end frees Help with nothing written; --extend and --lift each append', async () => {
    const moved = await say(founder, 'testharness sanction-clock 11m');
    expect(moved.text, moved.text).toMatch(/runs 11m ahead/);

    bea.clearCaptures();
    const back = await iffy.cmd('chat help I am back');
    expectOk(back);
    await bea.listen(1_000).catch(() => '');
    expect(bodies(bea, 'speech.channel'), bodies(bea, 'speech.channel')).toContain('I am back');

    // The 1h and 2h acts still hold in the plaza and the testbed.
    const extend = await say(founder, `mute --entry ${byLine} --extend 30m`);
    expectOk(extend.r);
    const lift = await say(founder, `mute --entry ${uncited} --lift`);
    expectOk(lift.r);
    expect(lift.text, lift.text).toMatch(/\(lifted\)/);
    // ⭐ Nothing was written when the Help mute lapsed: the two amendments
    // follow the last act directly, and the originals keep their numbers.
    expect(entryOf(extend.text)).toBe(uncited + 1);
    expect(entryOf(lift.text)).toBe(uncited + 2);
    expect(extend.text, extend.text).toMatch(/for 1 hour 30 minutes|for 90 minutes|under rule 6 for/);
    note(`11 green: Help free after the clock moved; extend ${entryOf(extend.text)}, lift ${entryOf(lift.text)}`);
  }, 120_000);

  it('step 12 [instant · player] — realm-wide emote-only for an hour: emotes and listed manners pass; every typed byte is refused; Bea is free', async () => {
    // Step 10's plaza mute still holds; end it, so what refuses below is the
    // emote-only hold alone.
    expectOk(await founder.cmd(`mute --entry ${byLine} --lift`));
    live.splice(live.indexOf(byLine), 1);
    const board = `mglb${Date.now().toString(36)}`;
    expectOk(await iffy.cmd(`forum make ${board}`));

    const act = await say(founder, `mute ${iffyName} --realm --emote-only --for 1h`);
    expectOk(act.r);
    expect(act.text, act.text).toMatch(/the High Constable held someone to emotes in the realm uncited for 1 hour/);
    live.push(entryOf(act.text));

    const wave = await say(iffy, 'wave');
    expectOk(wave.r);
    expect(wave.text, wave.text).toMatch(/You wave/);
    const happily = await say(iffy, 'dance happily');
    expectOk(happily.r);
    expect(happily.text, happily.text).toMatch(/You dance happily/);

    const refusedLines = [
      'dance like nobody is watching',
      'say can you hear me',
      `dm ${beaName} psst`,
      'emote waves wildly',
      `forum post ${board} a post nobody should read`,
    ];
    for (const line of refusedLines) {
      const r = await say(iffy, line);
      expect(reasonOf(r.r), `${line}: ${JSON.stringify(r.r.notes)}`).toBe('moderation-emote-only');
      expect(r.text, r.text).toMatch(/You are held to emotes in the realm by the High Constable/);
    }
    await bea.listen(800).catch(() => '');
    const heard = squash(bea.allFrames().map((f) => String(f.body ?? '')).join(' '));
    for (const leak of ['nobody is watching', 'can you hear me', 'psst', 'waves wildly']) {
      expect(heard, heard).not.toContain(leak);
    }

    const beaDance = await say(bea, 'dance like nobody is watching');
    expectOk(beaDance.r);
    expect(beaDance.text, beaDance.text).toMatch(/You dance like nobody is watching/);
    note('12 green: wave + dance happily passed; outside manner, say, dm, emote, forum post refused; Bea free');
  }, 180_000);

  it('step 13 [instant · player] — a line deleted by gutter number reads *removed by a moderator* for Bea and Cal, live and after a reconnect; the log records it', async () => {
    // Step 12's realm hold still stands; end it so Iffy can speak.
    const hold = live.pop();
    if (hold !== undefined) expectOk(await founder.cmd(`mute --entry ${hold} --lift`));

    for (const s of [founder, bea, cal]) s.clearCaptures();
    expectOk(await iffy.cmd('say a line that has to go'));
    await founder.listen(1_000).catch(() => '');
    const seen = founder
      .framesOf('speech.vocal')
      .find((f) => String(f.body ?? '').includes('a line that has to go'));
    const gutter = seen?.meta?.frameId;
    const commandId = seen?.meta?.commandId;
    expect(gutter, "the line has a gutter number on the founder's screen").toBeTypeOf('number');
    expect(commandId, 'the line carries its command').toBeTypeOf('string');
    for (const w of [bea, cal]) {
      await w.listen(800).catch(() => '');
      expect(bodies(w, 'speech.vocal'), bodies(w, 'speech.vocal')).toContain('a line that has to go');
    }

    const act = await say(founder, `delete ${gutter} --rule 2`);
    expectOk(act.r);
    expect(act.text, act.text).toMatch(/You remove the line for everyone who saw it/);
    expect(act.text, act.text).toMatch(/the High Constable removed a line in .+, under rule 2/);
    expect(act.text.split('Entry ')[1] ?? '', act.text).not.toContain(iffyName);
    const entry = entryOf(act.text);

    // Live: each witness is told which line, and what it reads now.
    for (const w of [bea, cal]) {
      const env = await w.awaitEnvelope<{ commandId?: string; body: string }>(
        'line-retracted',
        (e) => e.commandId === commandId,
      );
      expect(plain(env.body)).toBe('removed by a moderator');
    }

    // After a reconnect: the record's backfill already carries the replacement.
    cal.close();
    cal = await Session.open(calName, { startLocation: PLAZA });
    const back = cal.connectionBackfill().filter((f) => f.commandId === commandId);
    expect(back.length, JSON.stringify(cal.connectionBackfill().slice(-5))).toBeGreaterThan(0);
    for (const f of back) expect(plain(f.body)).toBe('removed by a moderator');
    expect(
      cal.connectionBackfill().some((f) => f.body.includes('a line that has to go')),
      'no copy of the words survives in the record',
    ).toBe(false);

    // The log: the entry's public line above (seat, rule, no person); the
    // `reports log` read is W5's, and step 1 reads it there.
    note(`13 green: entry ${entry}; Bea and Cal told live; Cal's backfill replaced`);
  }, 180_000);

  it('step 14 [instant · player] — ejected from the building, Iffy is on the plaza (not the lounge) and walks back; banned for an hour, Iffy is put out and the walk in is refused, saying so', async () => {
    expectOk(await iffy.cmd(EXITS.plaza.hall));
    iffy.clearCaptures();
    const act = await say(founder, `eject ${iffyName} --at ${BUILDING_EXTENT} --rule 2`);
    expectOk(act.r);
    expect(act.text, act.text).toMatch(/the High Constable ejected someone in .+, under rule 2/);
    await iffy.listen(1_200).catch(() => '');
    const told = squash(iffy.allFrames().map((f) => String(f.body ?? '')).join(' '));
    expect(told, told).toMatch(/the High Constable has put you out of .+ \(rule 2\)/);
    const where = await say(iffy, 'look');
    expect(where.text, where.text).toMatch(/plaza/i);
    expect(where.text).not.toMatch(/lounge/i);
    // An eject is not a ban: they walk straight back in.
    expectOk(await iffy.cmd(EXITS.plaza.hall));

    iffy.clearCaptures();
    const ban = await say(founder, `ban ${iffyName} --at ${BUILDING_EXTENT} --for 1h --rule 2`);
    expectOk(ban.r);
    expect(ban.text, ban.text).toMatch(/the High Constable banned someone in .+ under rule 2 for 1 hour/);
    expect(ban.text, ban.text).toMatch(/Evidence — /);
    live.push(entryOf(ban.text));
    await iffy.listen(1_200).catch(() => '');
    const back = await say(iffy, 'look');
    expect(back.text, back.text).toMatch(/plaza/i);
    const refused = await say(iffy, EXITS.plaza.hall);
    expect(refused.text, refused.text).toMatch(/You are banned from .+ by the High Constable \(rule 2\)/);
    expect(refused.text).toMatch(new RegExp(`appeal ${entryOf(ban.text)}`));
    note(`14 green: ejected to the plaza and walked back; ban ${entryOf(ban.text)} put Iffy out and refused the hall`);
  }, 180_000);

  let accountBan = 0;

  it('step 15 [instant · player] — an account ban for 3 days is confirmed on the evidence, recorded a sentence, ends Iffy\'s session, and holds the account at the door', async () => {
    // The place ban from step 14 is not the subject here.
    const placeBan = live.pop();
    if (placeBan !== undefined) expectOk(await founder.cmd(`ban --entry ${placeBan} --lift`));

    await founder.drainProse();
    founder.clearCaptures();
    const pending = founder.cmd(`ban ${iffyName} --account --for 3d --rule 2`);
    const prompt = await founder.awaitPrompt(20_000);
    const asked = squash(JSON.stringify(prompt));
    expect(asked, asked).toMatch(/Evidence — /);
    expect(asked, asked).toMatch(/account made .+ ago/);
    expect(asked, asked).toMatch(/character (made .+ ago|age not on record)/);
    expect(asked, asked).not.toContain(IFFY_ADDR);
    founder.answerPrompt(prompt.promptId, true);
    const r = await pending;
    expectOk(r);
    const text = squash(await r.said());
    expect(text, text).toMatch(/the High Constable banned someone in the realm under rule 2 for 3 days/);
    expect(text, text).toMatch(/Recorded as a sentence — reviewed by the operator/);
    live.push(entryOf(text));
    accountBan = entryOf(text);

    // The session ends (a moment after the notice).
    await new Promise((res) => setTimeout(res, 2_000));
    expect(iffy.isOpen(), 'Iffy\'s socket is closed').toBe(false);

    // Signing in again: the notice, and no roster — whichever character.
    const door = await Session.openAtDoor(iffyName, { forwardedFor: IFFY_ADDR });
    const said = squash(`${await door.listen(2_000).catch(() => '')} ${door.allFrames().map((f) => String(f.body ?? '')).join(' ')}`);
    expect(said, said).toMatch(/You are banned from Saxonberg by the High Constable \(rule 2\)/);
    expect(door.rosterCharacters()).toEqual([]);
    door.close();
    note(`15 green: entry ${entryOf(text)} a sentence; session ended; the door shows the notice and no roster`);
  }, 180_000);

  it('step 16 [instant · staged] — a second seat (not the operator) is refused an account ban; its three-week mute is cut to the two-week backstop', async () => {
    const deeName = uniqueHandle('mgl-dee');
    dee = await Session.open(deeName, { startLocation: PLAZA });
    expectOk(await founder.cmd(`house appoint ${deeName} to constable at /compact/constabulary`));

    const sentence = await say(dee, `ban ${beaName} --account --for 3d --yes`);
    expect(reasonOf(sentence.r), JSON.stringify(sentence.r.notes)).toBe('moderation-needs-judge');
    expect(sentence.text, sentence.text).toMatch(/Only the operator, as judge, may enter an account ban/);

    const hold = await say(dee, `mute ${beaName} --realm --for 3w`);
    expectOk(hold.r);
    expect(hold.text, hold.text).toMatch(/a constable muted someone in the realm uncited for 2 weeks/);
    expect(hold.text, hold.text).toMatch(/Cut to the two-week backstop/);
    expectOk(await founder.cmd(`mute --entry ${entryOf(hold.text)} --lift`));
    note(`16 green: a constable refused a sentence; mute ${entryOf(hold.text)} clamped to 2 weeks (lifted after)`);
  }, 180_000);

  it('step 17 [instant · staged] — a network ban (7 days by default) refuses a new account from Iffy\'s address; Cal, already in good standing there, logs in; only the operator\'s script shows the address', async () => {
    // Iffy is signed out: the name resolves off the stored record.
    const act = await say(founder, `ban ${iffyName} --network --yes`);
    expectOk(act.r);
    expect(act.text, act.text).toMatch(/the High Constable banned someone in the realm uncited for 7 days/);
    expect(act.text, act.text).toMatch(/Recorded as a sentence/);
    expect(act.text, '⛔ no seat sees an address').not.toContain(IFFY_ADDR);
    live.push(entryOf(act.text));

    await expect(
      Session.open(uniqueHandle('mgl-alt'), { startLocation: PLAZA, forwardedFor: IFFY_ADDR }),
    ).rejects.toThrow(/test-login refused: moderation-signup-refused/);

    // Cal — an account that already exists — signs in from the same address.
    cal.close();
    cal = await Session.open(calName, { startLocation: PLAZA, forwardedFor: IFFY_ADDR });
    expect(cal.isOpen()).toBe(true);

    // The operator's own read: the script, on the box, with the credentials.
    const read = spawnSync('npx', ['tsx', 'scripts/moderation-addresses.ts', iffyName], { cwd: SERVER, encoding: 'utf8' });
    expect(read.status, read.stderr).toBe(0);
    expect(read.stdout, read.stdout).toContain(IFFY_ADDR);
    expect(read.stdout, read.stdout).toMatch(new RegExp(`ban: ${IFFY_ADDR.replace(/\./g, '\\.')} .+held by entry ${entryOf(act.text)}`));
    note(`17 green: entry ${entryOf(act.text)}; a new account refused at signup; Cal in; the script alone shows the address`);
  }, 240_000);

  it('step 18 [instant · player] — Iffy appeals the account ban from the sign-in screen: filed, awaiting a second reviewer; it shows in the founder\'s queue', async () => {
    expect(accountBan, 'step 15 recorded the account ban').toBeGreaterThan(0);
    const door = await Session.openAtDoor(iffyName, { forwardedFor: IFFY_ADDR });
    await door.listen(2_000).catch(() => '');
    const filed = await say(door, `appeal ${accountBan} --note "it was a quote"`, 1_000);
    expectOk(filed.r);
    expect(filed.text, filed.text).toMatch(
      new RegExp(`Your appeal of entry ${accountBan} is filed as entry (\\d+), awaiting a second reviewer`),
    );
    const appeal = Number(new RegExp(`filed as entry (\\d+)`).exec(filed.text)![1]);
    door.close();

    const queue = await say(founder, 'reports');
    expect(queue.text, queue.text).toMatch(
      new RegExp(`#${appeal} · .+ · appeal · .+ · of entry ${accountBan} · awaiting a second reviewer`),
    );
    const dismissed = await say(founder, `reports dismiss ${appeal}`);
    expect(reasonOf(dismissed.r), JSON.stringify(dismissed.r.notes)).toBe('moderation-appeal-awaits-review');
    note(`18 green: appeal ${appeal} of entry ${accountBan} filed at the door; queued, awaiting a second reviewer; no seat may dismiss it`);
  }, 120_000);
});
