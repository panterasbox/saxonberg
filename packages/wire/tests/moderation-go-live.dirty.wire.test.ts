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
import { Session, declareFile, uniqueHandle, plain, expectOk, PLAZA } from '../src/harness';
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

let founder: Session;
let iffy: Session;
let bea: Session;
let iffyName = '';
let beaName = '';
const record: string[] = [];
const note = (line: string): void => {
  record.push(line);
};

/** Entries this run must end: lifted in afterAll so a rerun starts clean. */
const live: number[] = [];

suite('moderation go-live — the gate, mute and emote-only (W1–W2)', () => {
  beforeAll(async () => {
    founder = await Session.open('founder', { startLocation: PLAZA });
    iffyName = uniqueHandle('mgl-iffy');
    iffy = await Session.open(iffyName, { startLocation: PLAZA });
    beaName = uniqueHandle('mgl-bea');
    bea = await Session.open(beaName, { startLocation: PLAZA });
    for (const s of [founder, iffy, bea]) await s.cmd('chat join help');
    await founder.cmd('testharness sanction-clock clear');
  }, 300_000);

  afterAll(async () => {
    for (const n of live) await founder?.cmd(`mute --entry ${n} --lift`).catch(() => undefined);
    await founder?.cmd('testharness sanction-clock clear').catch(() => undefined);
    for (const s of [founder, iffy, bea]) s?.close();
    console.log(`\n── moderation-go-live drive record ──\n${record.join('\n')}\n`);
  }, 120_000);

  let helpMute = 0;

  it('step 9 [instant · player] — a 10-minute mute in Help refuses Iffy there with the notice; a room stays free; the line names nobody', async () => {
    iffy.clearCaptures();
    const act = await say(founder, `mute ${iffyName} --in help --for 10m --rule 2`);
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
    note(`9 green (less the report): entry ${helpMute}; refused in Help with the notice; the plaza heard Iffy`);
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
});
