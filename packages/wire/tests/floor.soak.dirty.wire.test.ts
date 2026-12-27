/**
 * The floor — **the soak drive** (floor requirements § Soak drive; plan
 * § Test & gate strategy), run by the soak lane after merge (`pnpm
 * wire:soak floor.soak`), never before one. The span steps, on the
 * floor's real windows — nothing shortened with `config`.
 *
 * ⭐ **Real days** (front-page D1, S1): every floor window is wall time, so
 * the days pass on the WALL clock (`advanceWallClock`) — the game clock is
 * not the floor's and is never moved here. A wall jump fires nothing; the
 * first read after it acts, which is what each step reads.
 *
 * - **[span] a week of held positions** — conviction grows to full over
 *   `conviction.buildPeriodSeconds` (7 days): the Capital House's count
 *   crosses on the way, certifies itself at its window's end, and each
 *   position weighs its full standing at the week's end. Staged twin:
 *   blocking step 4; the ramp's arithmetic is `HouseCount`'s unit test.
 *   ⚠ *"A held position's weight decays as its holder stays away"* is **not
 *   exercisable**: after the floor build no stock decays at go-live (the
 *   consumer grant does not; capital has no decay; labor has no faucet), so
 *   this drive asserts the ramp and nothing about decay — not a failure for
 *   the lane to file (plan § The soak drive).
 * - **[span] lapse times and the Prime Minister's window on the real
 *   clock** — an unseconded bill lapses at 14 days; a bill passed by two
 *   houses is enacted by silence when the Prime Minister's 7 days run out.
 *   Staged twins: blocking steps 8 and 10.
 * - **[span] S1 — a Speaker election on real days across a restart**: the
 *   Consumer House's nominations close by their count, the vote opens for 7
 *   real days, the world restarts mid-vote (as the box does at night), and
 *   the vote closes at its real instant: the Speaker is seated, once.
 *   Staged twin: front-page drive steps 26–27.
 *
 * Cast: P the Prime Minister (by the test seam), W, A, B, C with capital
 * standing staged, and consumer standing staged large enough that the
 * cast alone makes the Consumer House's quorum whatever the world's other
 * accounts hold. Staged standing is memory only (D31): a restart mid-soak
 * loses it.
 *
 * ⚠ `.dirty.`: it files bills and opens their votes, enacts a law and
 * writes drafts in homes.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { Session, declareFile, uniqueHandle, plain, stageStanding, advanceWallClock, restartWorld, PLAZA, SERVER_URL } from '../src/harness';

export const DIRTY_REASON = 'files bills and opens their votes, enacts a law, and writes drafts in homes';

declareFile({
  file: 'floor.soak.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'compact-law'],
  dirtyReason: DIRTY_REASON,
});

const squash = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

async function say(s: Session, line: string): Promise<string> {
  await s.drainProse();
  s.clearCaptures();
  const r = await s.cmd(line);
  return squash(`${await r.said()} ${await s.listen(600).catch(() => '')}`);
}

async function writeDocument(s: Session, path: string, data: Record<string, unknown>): Promise<void> {
  const base = SERVER_URL();
  const headers = { cookie: s.cookie };
  const { token } = (await (await fetch(`${base}/api/cms/csrf`, { headers })).json()) as { token: string };
  // A write names the version it read (mcp D8): stat for it ('new' when absent).
  const { version } = (await (
    await fetch(`${base}/api/cms/stat?backend=document&path=${encodeURIComponent(path)}`, { headers })
  ).json()) as { version?: string };
  const res = await fetch(`${base}/api/cms/write`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json', 'X-CMS-CSRF': token },
    body: JSON.stringify({ backend: 'document', path, body: JSON.stringify(data), version: version ?? 'new' }),
  });
  expect(res.status, `write ${path}`).toBe(200);
}

async function readDocument(s: Session, path: string): Promise<Record<string, unknown>> {
  const res = await fetch(`${SERVER_URL()}/api/cms/read?backend=document&path=${encodeURIComponent(path)}`, {
    headers: { cookie: s.cookie },
  });
  const read = (await res.json()) as { content?: string; body?: string };
  return JSON.parse(read.content ?? read.body ?? '{}') as Record<string, unknown>;
}

let p: Session;
let w: Session;
let a: Session;
let b: Session;
let c: Session;
const handles = { p: '', w: '', a: '', b: '', c: '' };

/** W drafts a new law, writes it, files it; B seconds it unless told not to. Its number. */
async function file(title: string, second = true): Promise<string> {
  const drafted = await say(w, `bill draft "${title}"`);
  const m = /Drafted (\/home\/\S+\/bills\/([a-z0-9-]+))\./.exec(drafted);
  expect(m, drafted).not.toBeNull();
  await writeDocument(w, m![1]!, {
    title,
    instrument: 'directive',
    status: 'draft',
    version: 'v0',
    enactment: { process: 'enacted', body: 'the legislature', when: '' },
    articles: [{ id: '1', title: 'Soak', provisions: [{ id: '1.1', text: `${title}.` }] }],
  });
  const n = /Filed bill (\d+)/.exec(await say(w, `bill file ${m![2]}`))?.[1];
  expect(n).toBeTruthy();
  if (second) expect(await say(b, `bill second ${n}`)).toContain(`Seconded bill ${n}.`);
  return n!;
}

suite('the floor — the soak drive', () => {
  beforeAll(async () => {
    for (const k of Object.keys(handles) as Array<keyof typeof handles>) handles[k] = uniqueHandle(`floor-soak-${k}`);
    p = await Session.open(handles.p, { startLocation: PLAZA, offices: ['prime-minister'] });
    w = await Session.open(handles.w, { startLocation: PLAZA });
    a = await Session.open(handles.a, { startLocation: PLAZA });
    b = await Session.open(handles.b, { startLocation: PLAZA });
    c = await Session.open(handles.c, { startLocation: PLAZA });
    await stageStanding(handles.a, 'capital', 900);
    await stageStanding(handles.c, 'capital', 640);
    await stageStanding(handles.b, 'capital', 300);
    await stageStanding(handles.w, 'capital', 660);
    for (const h of [handles.a, handles.b, handles.c]) await stageStanding(h, 'consumer', 100_000);
  }, 600_000);

  afterAll(async () => {
    for (const h of [handles.a, handles.b, handles.c, handles.w]) {
      await stageStanding(h, 'capital', null).catch(() => undefined);
      await stageStanding(h, 'consumer', null).catch(() => undefined);
    }
    for (const s of [p, w, a, b, c]) if (s?.isOpen()) s.close();
  }, 120_000);

  it('[span] a week of held positions: conviction grows to full; the count crosses and certifies itself on the way (decay: not exercisable at go-live)', async () => {
    const n = await file('A week of held positions');
    for (const s of [a, b, c]) expect(await say(s, `bill support ${n}`)).toContain(`You support bill ${n}.`);
    expect(await say(w, `bill oppose ${n}`)).toContain(`You oppose bill ${n}.`);
    // Day by day: the supporting weight only grows.
    let last = -1;
    let crossedOn: number | null = null;
    for (let day = 1; day <= 7; day++) {
      await advanceWallClock('1 day');
      const one = await say(c, `bill ${n}`);
      const support = Number(/Capital House: (?:support|carried)[^%]*?(\d+)%/.exec(one)?.[1] ?? NaN);
      if (!Number.isNaN(support)) {
        expect(support, `day ${day}: ${one}`).toBeGreaterThanOrEqual(last);
        last = support;
      }
      if (crossedOn === null && /Capital House: carried/.test(one)) crossedOn = day;
    }
    // 1,840 for against 660 of 2,500: it carries once the ramp reaches a third
    // of the house — day 4 — and certifies itself three days later.
    expect(crossedOn, 'the Capital House crossed during the week').not.toBeNull();
    const end = await say(c, `bill ${n}`);
    expect(end, end).toMatch(/Capital House: carried — certified [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d [AP]M ?/);
    // A week on, every position weighs its full standing.
    const supporting = /Supporting: (.*?) Opposing:/.exec(end)?.[1] ?? '';
    expect(supporting, end).toContain('Capital 900');
    expect(supporting, end).toContain('Capital 640');
    expect(supporting, end).toContain('Capital 300');
    expect(/Opposing: (.*?) Discussion:/.exec(end)?.[1] ?? '', end).toContain('Capital 660');
  }, 3_600_000);

  it('[span] lapse times and the Prime Minister\'s window on the real clock: 14 days unseconded lapses; 7 days of silence enacts', async () => {
    const unseconded = await file('Nobody seconds this', false);
    const passing = await file('Two houses carry this');
    for (const s of [a, b, c]) expect(await say(s, `bill support ${passing}`)).toContain(`You support bill ${passing}.`);
    // Conviction builds and both houses certify (~day 6): passed, with the Prime Minister.
    await advanceWallClock('10 days');
    const awaiting = await say(c, 'bill');
    expect(awaiting, awaiting).toMatch(new RegExp(`Awaiting the Prime Minister: ${passing} Two houses carry this — the Prime Minister has until`));
    // Not yet lapsed at 10 days.
    expect(awaiting, awaiting).toMatch(new RegExp(`Seeking a second: .*${unseconded} Nobody seconds this`));
    // Five more days: past 14 for the unseconded bill, and past the Prime
    // Minister's 7 for the passed one (passed about day 6 — capital carries at
    // a third of its ramp, day ~3.2, and certifies three days later).
    await advanceWallClock('5 days');
    const after = await say(c, 'bill');
    expect(after, after).toMatch(new RegExp(`${unseconded} lapsed \\(no second in 14 days\\)\\.`));
    expect(after, after).toContain(`${passing} enacted by silence.`);
    expect(await say(p, `bill sign ${passing}`)).toMatch(new RegExp(`The window to act on bill ${passing} closed`));
  }, 3_600_000);

  it('[span] S1 — a Speaker election on real days across a restart: the vote closes at its real instant; the seating happens once', async () => {
    expect(await say(w, 'election stand consumer "Every count, the day it is certified."')).toContain('You stand for Speaker of the Consumer House.');
    for (const s of [a, b, c]) expect(await say(s, 'election close consumer')).toContain('You support closing nominations for Speaker of the Consumer House.');
    // The closing count carries at a third of its 7-day ramp (~day 2.3) and
    // certifies itself 3 days later: by day 6 the vote is open, 7 real days long.
    await advanceWallClock('6 days');
    const open = await say(c, 'election consumer');
    expect(open, open).toMatch(
      /Speaker of the Consumer House — nominations closed [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d [AP]M ?\. The vote is open until [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d [AP]M ?\./,
    );
    for (const s of [a, b, c]) expect(await say(s, `election vote consumer ${handles.w}`)).toContain('Your ballot: 1.');
    // The nightly restart, mid-vote. Staged standing is memory only: restaged.
    for (const s of [p, w, a, b, c]) if (s?.isOpen()) s.close();
    await restartWorld();
    w = await Session.open(handles.w, { startLocation: PLAZA });
    a = await Session.open(handles.a, { startLocation: PLAZA });
    b = await Session.open(handles.b, { startLocation: PLAZA });
    c = await Session.open(handles.c, { startLocation: PLAZA });
    p = await Session.open(handles.p, { startLocation: PLAZA });
    for (const h of [handles.a, handles.b, handles.c]) await stageStanding(h, 'consumer', 100_000);
    const after = await say(c, 'election consumer');
    expect(after, after).toMatch(/The vote is open until /);
    // A week of real time from the opening: the first read counts it and seats the winner.
    await advanceWallClock('7 days');
    const seated = await say(c, 'election consumer');
    expect(seated.toLowerCase(), seated).toMatch(new RegExp(`speaker of the consumer house — ${handles.w.toLowerCase()}, seated `));
    expect(await say(a, 'election consumer')).toBe(seated);
    // Once: the record holds one seating.
    const record = await readDocument(c, '/compact/legislature/elections/consumer/1');
    const events = (record.events as Array<{ kind: string }> | undefined) ?? [];
    expect(events.filter((e) => e.kind === 'seated').length, JSON.stringify(events)).toBe(1);
  }, 3_600_000);
});
