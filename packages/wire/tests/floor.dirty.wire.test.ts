/**
 * The floor — the blocking drive (floor plan § Test & gate strategy),
 * driven over the real socket. Built wave by wave; W4 lands the bill:
 *
 * - **step 1 (the bill half)** — anyone's `bill` is empty;
 * - **step 2** — W drafts a bill, writes its text, files it; it is seeking a
 *   second; W cannot second it; B seconds it; it is on the floor;
 * - **step 3** — A, B, C support, W opposes; `bill <n>` shows the Capital
 *   House's live count (quorum in weight), the positions by name, and the
 *   other houses with no quorum;
 * - **step 11** — `bill amend`: a new version keeps the number, is filed
 *   beside the one on the floor, which leaves only when the new one is
 *   seconded; positions do not carry.
 *
 * W5 lands the houses, certification and the Prime Minister:
 *
 * - **step 1 (the chamber half)** — `chamber` shows three houses, no
 *   Speakers, quorums in weight; one house in full; no such house;
 * - **step 4** — conviction builds (the clock staged): the Capital House's
 *   count crosses; `chamber capital` shows it waiting certification;
 * - **step 5** — the window ends: it certifies itself, on the record, and
 *   its author is told; one house is not passage;
 * - **step 6** — the Consumer House reaches quorum, crosses, certifies; the
 *   bill is passed and goes to the Prime Minister with its window;
 * - **step 7** — P, who supported it, cannot veto it; P vetoes a bill they
 *   never touched, with a reason; it stays on the floor;
 * - **step 8** — silence enacts the first; the law is in force; the vetoed
 *   one is overridden when its third house certifies;
 * - **step 9** — the ELECTED Speaker (W, after steps 12–17 — the step
 *   runs last) certifies one count early, holds another with a reason
 *   (shown on `bill` and `chamber`), and releasing it lets it certify
 *   itself;
 * - **step 10** — an unseconded bill lapses; its author, away, is told at
 *   their next entry.
 *
 * W6 lands the election, the room and the pen:
 *
 * - **step 1 (the election half)** — `election` shows every Speaker seat
 *   vacant, nominations open, nobody standing;
 * - **step 12** — the Capital House's room is public;
 * - **step 13** — W and A stand with statements; `election capital` shows
 *   them; a ballot is refused while nominations are open;
 * - **step 14** — A, B and C close, W keeps; the closing count carries,
 *   certifies itself, and the vote opens; standing is refused now;
 * - **step 15** — ranked ballots; one changed;
 * - **step 16** — the close: W seated (`office`), the rounds and rankings
 *   published with no names and no weights, unattested; no stored ballot
 *   holds a weight or a voter. Twins in the Consumer House: a tie between
 *   equal standings runs off; a runoff nobody votes in reopens nominations;
 * - **step 17** — the Prime Minister cannot attest; K, the Clerk of the
 *   Courts, attests; W holds the pen over the house's namespace and the
 *   Prime Minister does not.
 *
 * W8 lands the restart:
 *
 * - **step 18** — the world restarts; staged standing (memory only, D31) is
 *   staged again; every read the drive made — the docket, each bill, the
 *   three houses, the elections — reads the same as before it, and the
 *   enacted law, the election's record, the seat and its pen hold.
 *
 * ⚠ The Capital seat starts VACANT (W5 seated a Speaker by the test seam
 * from step 1): W is elected in step 16, so step 9 runs after step 17.
 *
 * ⚠ The crawl's lines are offered to hosts on air; this drive casts no
 * streamer, so it does not read them (floor D79: wired, not driven).
 *
 * Cast: P the Prime Minister, K the Clerk of the Courts (both by the test
 * seam), W, A, B, C — members with capital standing staged
 * (`stageStanding`, the faucet's staging tool) — and nine bystanders, every
 * account holding the consumer grant, so the Consumer House lacks a quorum.
 * The Labor House has no faucet: it has no weight and no quorum.
 *
 * ⚠ `.dirty.`: it files bills and opens their votes (kept until the
 * nightly reset), and writes drafts in the cast's homes. Reset the database
 * before each full run.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  stageStanding,
  advanceWallClock,
  advanceWorldClock,
  storedBallotsForTest,
  restartWorld,
  PLAZA,
  SERVER_URL,
} from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON =
  'files bills and opens their votes (kept by no reset but the nightly one), and writes drafts in homes';

declareFile({
  file: 'floor.dirty.wire.test.ts',
  // `compact-law` ships the `law` kind a draft is, and the Acts a bill amends.
  packs: ['platform', 'test-fixtures', 'compact-law'],
  dirtyReason: DIRTY_REASON,
});

const squash = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

async function say(s: Session, line: string, ms = 600): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const r = await s.cmd(line);
  const text = squash(`${await r.said()} ${await s.listen(ms).catch(() => '')}`);
  return { r, text };
}

/**
 * A command's own reply, for a before/after comparison: what `say` reads,
 * less the body's ambient cues (`self.body` — *"You're shivering."*), which
 * land on the same socket between any two reads and are not the reply.
 */
async function reply(s: Session, line: string): Promise<string> {
  await say(s, line);
  return squash(
    s
      .allFrames()
      .filter((f) => f.topic !== 'self.body')
      .map((f) => f.body)
      .join(' '),
  );
}

function reasonOf(r: CommandResult): string | null {
  for (const n of r.notes as Array<{ kind?: string; reason?: string }>) {
    if (n.kind === 'refused' || n.kind === 'command-rejected' || n.kind === 'controller-rejected' || n.kind === 'validator-failed') {
      return n.reason ?? n.kind ?? null;
    }
  }
  return null;
}

/** Write a document the way a person does (the CMS's document write): its JSON body. */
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
  expect(res.status, `write ${path}: ${await res.clone().text()}`).toBe(200);
}

/** A new law's text, as its author writes it. */
function lawText(title: string, provision: string): Record<string, unknown> {
  return {
    title,
    instrument: 'directive',
    status: 'draft',
    version: 'v0',
    enactment: { process: 'enacted', body: 'the legislature', when: '' },
    articles: [{ id: '1', title: 'Shifts', provisions: [{ id: '1.1', text: provision }] }],
  };
}

let w: Session;
let a: Session;
let b: Session;
let c: Session;
/** The Prime Minister; K the Clerk of the Courts; SP a member whose labor standing step 8 stages (the third house). */
let p: Session;
let k: Session;
let sp: Session;
const bystanders: Session[] = [];
const bystanderHandles: string[] = [];
const handles = { w: '', a: '', b: '', c: '', p: '', k: '', sp: '' };
const record: string[] = [];
/** The bill steps 2, 3 and 11 drive. */
let bill = '';
/** Steps 4–8: one bill P supports (it is enacted by silence), one P never touches (P vetoes it). */
let carried = '';
let vetoed = '';
/** Every bill the drive files, in order — step 18 reads each again after the restart. */
const filedBills: string[] = [];

/** The floor's windows, shortened by the Prime Minister for the drive (an hour stands for each). */
const SHORT: ReadonlyArray<[string, number]> = [
  ['conviction.buildPeriodSeconds', 3600],
  ['legislature.certifyWindowSeconds', 3600],
  ['legislature.vetoWindowSeconds', 7200],
  ['legislature.secondLapseSeconds', 7200],
];

/** The CMS's read of a document: its JSON body. */
async function readDocument(s: Session, path: string): Promise<Record<string, unknown>> {
  const res = await fetch(`${SERVER_URL()}/api/cms/read?backend=document&path=${encodeURIComponent(path)}`, {
    headers: { cookie: s.cookie },
  });
  const read = (await res.json()) as { content?: string; body?: string };
  return JSON.parse(read.content ?? read.body ?? '{}') as Record<string, unknown>;
}

/** W drafts a new law, writes it, files it; B seconds it. Its number and its law's path. */
async function fileAndSecond(title: string, provision: string): Promise<{ n: string; law: string }> {
  const drafted = await say(w, `bill draft "${title}"`);
  const m = /Drafted (\/home\/\S+\/bills\/([a-z0-9-]+))\./.exec(drafted.text);
  expect(m, drafted.text).not.toBeNull();
  await writeDocument(w, m![1]!, lawText(title, provision));
  const filed = await say(w, `bill file ${m![2]}`);
  const n = /Filed bill (\d+)/.exec(filed.text)?.[1];
  expect(n, filed.text).toBeTruthy();
  filedBills.push(n!);
  const seconded = await say(b, `bill second ${n}`);
  expect(seconded.text, seconded.text).toContain(`Seconded bill ${n}.`);
  return { n: n!, law: `/compact/law/${m![2]}` };
}

suite('the floor — the blocking drive', () => {
  beforeAll(async () => {
    handles.w = uniqueHandle('floor-w');
    handles.a = uniqueHandle('floor-a');
    handles.b = uniqueHandle('floor-b');
    handles.c = uniqueHandle('floor-c');
    w = await Session.open(handles.w, { startLocation: PLAZA });
    a = await Session.open(handles.a, { startLocation: PLAZA });
    b = await Session.open(handles.b, { startLocation: PLAZA });
    c = await Session.open(handles.c, { startLocation: PLAZA });
    handles.p = uniqueHandle('floor-p');
    handles.sp = uniqueHandle('floor-sp');
    handles.k = uniqueHandle('floor-k');
    p = await Session.open(handles.p, { startLocation: PLAZA, offices: ['prime-minister'] });
    k = await Session.open(handles.k, { startLocation: PLAZA, offices: ['clerk-of-the-courts'] });
    sp = await Session.open(handles.sp, { startLocation: PLAZA });
    for (let i = 0; i < 9; i++) {
      bystanderHandles.push(uniqueHandle(`floor-by${i}`));
      bystanders.push(await Session.open(bystanderHandles[i]!, { startLocation: PLAZA }));
    }
    // Capital standing, staged (the faucet's tool): the transcript's weights.
    await stageStanding(handles.a, 'capital', 900);
    await stageStanding(handles.c, 'capital', 640);
    await stageStanding(handles.b, 'capital', 300);
    await stageStanding(handles.w, 'capital', 660);
  }, 600_000);

  afterAll(async () => {
    for (const h of Object.values(handles)) await stageStanding(h, 'capital', null).catch(() => undefined);
    for (const h of [handles.sp]) await stageStanding(h, 'labor', null).catch(() => undefined);
    for (const h of bystanderHandles) await stageStanding(h, 'consumer', null).catch(() => undefined);
    for (const s of [w, a, b, c, p, k, sp, ...bystanders]) if (s?.isOpen()) s.close();
    console.log(`\n── floor drive record ──\n${record.join('\n')}\n`);
  }, 120_000);

  it('step 1 [instant · player] — anyone\'s `bill` is empty', async () => {
    const docket = await say(bystanders[0]!, 'bill');
    expectOk(docket.r);
    expect(docket.text, docket.text).toContain('Seeking a second: none.');
    expect(docket.text, docket.text).toContain('On the floor: none.');
    expect(docket.text, docket.text).toContain('Awaiting the Prime Minister: none.');
    // The chamber half (W5): three houses, no Speaker seated.
    const chambers = await say(bystanders[0]!, 'chamber');
    expectOk(chambers.r);
    expect(chambers.text, chambers.text).toMatch(/The Capital House — Speaker: vacant · members \d+ · quorum [\d,]+ of [\d,]+/);
    expect(chambers.text, chambers.text).toMatch(/The Labor House — Speaker: vacant · members 0 · quorum 0 of 0/);
    expect(chambers.text, chambers.text).toMatch(/The Consumer House — Speaker: vacant · members \d+ · quorum [\d,]+ of [\d,]+/);
    const consumer = await say(bystanders[0]!, 'chamber consumer');
    expect(consumer.text, consumer.text).toContain('The Consumer House — Speaker: vacant (counts certify themselves)');
    expect(consumer.text, consumer.text).toMatch(/Members: \d+ · quorum [\d,]+ of [\d,]+/);
    expect(consumer.text, consumer.text).toContain('Waiting certification: none.');
    const none = await say(bystanders[0]!, 'chamber senate');
    expect(none.text, none.text).toContain('There is no senate house. The houses are capital, labor and consumer.');
    // The election half (W6): every seat vacant, nominations open, nobody standing.
    const elections = await say(bystanders[0]!, 'election');
    expectOk(elections.r);
    expect(elections.text, elections.text).toContain(
      'Speakers: Capital House — vacant. Nominations open: nobody standing. Labor House — vacant. Nominations open: nobody standing. Consumer House — vacant. Nominations open: nobody standing.',
    );
    const noHouse = await say(bystanders[0]!, 'election senate');
    expect(noHouse.text, noHouse.text).toContain('There is no senate house. The houses are capital, labor and consumer.');
    record.push('1 green: the docket is empty; three houses, quorums in weight; no such house; every Speaker seat vacant, nobody standing');
  }, 60_000);

  it('step 2 [instant · player] — W drafts, writes, files; W cannot second it; B seconds it; it is on the floor', async () => {
    const title = 'Capture labor standing from shifts worked';
    const drafted = await say(w, `bill draft "${title}"`);
    expectOk(drafted.r);
    const m = /Drafted (\/home\/\S+\/bills\/([a-z0-9-]+))\. Write its text, then `?bill file ([a-z0-9-]+)/.exec(drafted.text);
    expect(m, drafted.text).not.toBeNull();
    const [, path, name] = m!;
    // The draft's name is taken now.
    const again = await say(w, `bill draft "${title}"`);
    expect(again.text, again.text).toContain(`You already have a draft called ${name}.`);
    // A law that is not there.
    const noLaw = await say(w, 'bill draft "Nothing" --amends no-such-law');
    expect(noLaw.text, noLaw.text).toContain('There is no law called no-such-law.');
    // W writes its text as any document.
    await writeDocument(w, path!, lawText(title, 'A shift worked is labor standing.'));
    // Somebody else may not file it.
    const notYours = await say(a, `bill file ${path}`);
    expect(notYours.text, notYours.text).toContain('That draft is not yours to file.');
    const filed = await say(w, `bill file ${name}`);
    const n = /Filed bill (\d+), "([^"]+)"\. Its text is frozen\. It needs a second\./.exec(filed.text);
    expect(n, filed.text).not.toBeNull();
    expect(n![2]).toBe(title);
    bill = n![1]!;
    filedBills.push(bill);
    const seeking = await say(bystanders[0]!, 'bill');
    expect(seeking.text, seeking.text).toMatch(new RegExp(`Seeking a second: ${bill} ${title} — \\S+, filed [A-Z][a-z]{2} [A-Z][a-z]{2} \\d{1,2}, \\d{1,2}:\\d\\d [AP]M ?`));
    expect(seeking.text, seeking.text).toContain('On the floor: none.');
    const own = await say(w, `bill second ${bill}`);
    expect(own.text, own.text).toContain('A bill needs a second from another member.');
    expect(reasonOf(own.r)).toBe('floor-own-second');
    // Every account holds the consumer grant, so a member with no standing
    // at all is staged: this bystander's grant read as nothing.
    await stageStanding(bystanderHandles[1]!, 'consumer', 0);
    const nobody = await say(bystanders[1]!, `bill second ${bill}`);
    await stageStanding(bystanderHandles[1]!, 'consumer', null);
    expect(nobody.text, nobody.text).toContain('A second needs some standing, of any kind.');
    const seconded = await say(b, `bill second ${bill}`);
    expect(seconded.text, seconded.text).toContain(`Seconded bill ${bill}. It is on the floor. (A second is not support.)`);
    const twice = await say(c, `bill second ${bill}`);
    expect(twice.text, twice.text).toContain(`Bill ${bill} is already on the floor.`);
    const docket = await say(bystanders[0]!, 'bill');
    expect(docket.text, docket.text).toContain('Seeking a second: none.');
    expect(docket.text, docket.text).toMatch(new RegExp(`On the floor: ${bill} ${title} — \\S+ · seconded by \\S+`));
    const none = await say(bystanders[0]!, 'bill 999');
    expect(none.text, none.text).toContain('There is no bill 999.');
    record.push(`2 green: bill ${bill} drafted, written, filed; own second refused; no-standing second refused; B seconded`);
  }, 180_000);

  it('step 3 [instant · player] — positions; the live count by name, quorum in weight; the other houses no quorum', async () => {
    expect(bill, 'step 2 filed the bill').not.toBe('');
    for (const s of [a, b, c]) {
      const r = await say(s, `bill support ${bill}`);
      expect(r.text, r.text).toContain(`You support bill ${bill}. Your support grows the longer you hold it.`);
    }
    const already = await say(a, `bill support ${bill}`);
    expect(already.text, already.text).toContain(`You already support bill ${bill}.`);
    const opposed = await say(w, `bill oppose ${bill}`);
    expect(opposed.text, opposed.text).toContain(`You oppose bill ${bill}. Your opposition grows the longer you hold it.`);
    const one = await say(bystanders[2]!, `bill ${bill}`);
    expect(one.text, one.text).toMatch(new RegExp(`${bill} Capture labor standing from shifts worked — version 1, filed by \\S+, seconded by \\S+`));
    expect(one.text, one.text).toContain('A shift worked is labor standing.');
    // Capital: everyone of the cast has taken a position — 2,500 of 2,500, a third needed.
    expect(one.text, one.text).toMatch(/Capital House: support \d+% · oppose \d+% · quorum met \(2,500 of 2,500 has taken a position; 833 needed\)/);
    expect(one.text, one.text).toContain('Labor House: no quorum · Consumer House: no quorum');
    const supporting = /Supporting: ([^\n]*?) Opposing:/.exec(one.text)?.[1] ?? '';
    for (const h of [handles.a, handles.b, handles.c]) expect(supporting.toLowerCase(), one.text).toContain(h.toLowerCase());
    expect(supporting, one.text).toMatch(/\(Capital \d+( · Consumer \d+)?\)/);
    const opposing = /Opposing: (.*?) Discussion:/.exec(one.text)?.[1] ?? '';
    expect(opposing.toLowerCase(), one.text).toContain(handles.w.toLowerCase());
    expect(one.text, one.text).toContain(`Discussion: forum bill-${bill}`);
    const docket = await say(bystanders[2]!, 'bill');
    expect(docket.text, docket.text).toMatch(/Capital: support \d+% \(\d+\) · oppose \d+% \(\d+\) of 2,500 · quorum met/);
    expect(docket.text, docket.text).toMatch(/Labor: no quorum \(0 of 0\) · Consumer: no quorum \(\d+ of \d+\)/);
    record.push(`3 green: A, B, C support, W opposes; bill ${bill} shows Capital quorum met (2,500 of 2,500), Labor and Consumer no quorum, positions by name`);
  }, 180_000);

  it('step 4 [staged] — conviction builds: the Capital House\'s count crosses; `chamber capital` shows it waiting certification', async () => {
    // ⭐ The floor's windows are REAL time (front-page D1) and the drive moves
    // the WALL clock (`advanceWallClock`, no cap); the windows are still
    // shortened — they are settings, the Prime Minister's until the Rules of
    // the Floor are law — so an hour of real time stands for each.
    // Law-set dials (Standing Act S.4, the legislature's windows): `config`
    // refuses them as set by law, so the drive stages them with the test seam.
    for (const [key, value] of SHORT) expectOk(await p.cmd(`testharness setting ${key} ${value}`));
    const one = await fileAndSecond('Consumer standing from tips', 'A tip is consumer standing.');
    carried = one.n;
    const two = await fileAndSecond('Labor standing from shifts', 'A shift is labor standing.');
    vetoed = two.n;
    for (const n of [carried, vetoed]) {
      for (const s of [a, b, c]) expect((await say(s, `bill support ${n}`)).text).toContain(`You support bill ${n}.`);
      expect((await say(w, `bill oppose ${n}`)).text).toContain(`You oppose bill ${n}.`);
    }
    // P supports the first only (step 7 refuses P's veto of it).
    expect((await say(p, `bill support ${carried}`)).text).toContain(`You support bill ${carried}.`);
    // Support 1,840 against 660 of 2,500: it carries once its ramp reaches
    // a third of the house — about 27 minutes of the hour's build.
    await advanceWallClock('40 minutes');
    const house = await say(bystanders[4]!, 'chamber capital');
    expect(house.text, house.text).toMatch(new RegExp(`Waiting certification: .*bill ${carried} \\(carried at [A-Z][a-z]{2} [A-Z][a-z]{2} \\d{1,2}, \\d{1,2}:\\d\\d [AP]M ?, deadline [A-Z][a-z]{2} [A-Z][a-z]{2} \\d{1,2}, \\d{1,2}:\\d\\d [AP]M ?\\)`));
    const one4 = await say(bystanders[4]!, `bill ${carried}`);
    expect(one4.text, one4.text).toMatch(/Capital House: carried — certifies itself [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d [AP]M ? unless its Speaker acts/);
    record.push(`4 green: bills ${carried} and ${vetoed} crossed in the Capital House; waiting certification with a deadline`);
  }, 300_000);

  it('step 5 [staged] — the window ends: the count certifies itself; one house is not passage', async () => {
    await advanceWallClock('1 hour');
    // The author reads it: the reconcile on their read tells them at once.
    const one = await say(w, `bill ${carried}`, 1500);
    expect(one.text, one.text).toMatch(/Capital House: carried — certified [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d [AP]M ?/);
    expect(one.text, one.text).not.toContain('by its Speaker');
    expect(one.text, one.text).not.toContain('The Prime Minister: until');
    const docket = await say(bystanders[4]!, 'bill');
    expect(docket.text, docket.text).toContain('Awaiting the Prime Minister: none.');
    const house = await say(bystanders[4]!, 'chamber capital');
    expect(house.text, house.text).not.toMatch(new RegExp(`Waiting certification: .*bill ${carried} `));
    record.push(`5 green: the Capital House's count on bill ${carried} certified itself; not passed`);
  }, 300_000);

  it('step 6 [staged] — the Consumer House reaches quorum, crosses, certifies; the bill goes to the Prime Minister', async () => {
    for (const s of bystanders) {
      for (const n of [carried, vetoed]) expect((await say(s, `bill support ${n}`)).text).toContain(`You support bill ${n}.`);
    }
    await advanceWallClock('2 hours');
    const docket = await say(bystanders[5]!, 'bill');
    expect(docket.text, docket.text).toMatch(
      new RegExp(`Awaiting the Prime Minister: ${carried} Consumer standing from tips — the Prime Minister has until [A-Z][a-z]{2} [A-Z][a-z]{2} \\d{1,2}, \\d{1,2}:\\d\\d [AP]M ?`),
    );
    const one = await say(bystanders[5]!, `bill ${carried}`);
    expect(one.text, one.text).toMatch(/Consumer House: carried — certified [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d [AP]M ?/);
    expect(one.text, one.text).toMatch(/The Prime Minister: until [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d [AP]M ?; silence enacts\./);
    record.push(`6 green: the Consumer House certified bill ${carried}; passed, awaiting the Prime Minister`);
  }, 600_000);

  it('step 7 [instant · player] — P, who supported it, cannot veto; P vetoes a bill they never touched', async () => {
    const notPm = await say(a, `bill sign ${carried}`);
    expect(notPm.text, notPm.text).toContain('Only the Prime Minister signs a bill.');
    const notPmVeto = await say(a, `bill veto ${vetoed} "no"`);
    expect(notPmVeto.text, notPmVeto.text).toContain('Only the Prime Minister vetoes a bill.');
    const own = await say(p, `bill veto ${carried} "not yet"`);
    expect(own.text, own.text).toContain(`You took a position on bill ${carried}, so you cannot veto it.`);
    const noReason = await say(p, `bill veto ${vetoed}`);
    expect(noReason.text, noReason.text).toContain('A veto needs a reason.');
    const notAwaiting = await say(p, 'bill sign 1');
    expect(notAwaiting.text, notAwaiting.text).toContain('No bill awaits the Prime Minister.');
    const vetoes = await say(p, `bill veto ${vetoed} "not yet"`);
    expect(vetoes.text, vetoes.text).toContain(`You veto bill ${vetoed}. It stays on the floor; all three houses can override.`);
    const docket = await say(bystanders[6]!, 'bill');
    expect(docket.text, docket.text).toMatch(new RegExp(`On the floor: .*${vetoed} Labor standing from shifts`));
    expect(docket.text, docket.text).toContain(`${vetoed} vetoed: "not yet".`);
    const one = await say(bystanders[6]!, `bill ${vetoed}`);
    expect(one.text, one.text).toMatch(/Vetoed by the Prime Minister, [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d [AP]M ?: "not yet"\./);
    record.push(`7 green: P's veto of bill ${carried} refused (a position); P vetoed bill ${vetoed}; it stays on the floor`);
  }, 300_000);

  it('step 8 [staged] — silence enacts; the law is in force; a third house overrides the veto', async () => {
    // The Labor House has no faucet: one member's labor standing is staged,
    // and they take a position now, so the third house crosses after the veto.
    await stageStanding(handles.sp, 'labor', 100);
    expect((await say(sp, `bill support ${vetoed}`)).text).toContain(`You support bill ${vetoed}.`);
    // ⭐ A wall jump fires no wake (front-page D3): the world's own wakes
    // reconcile at each deadline in turn — the third house crossing (~20 min),
    // bill ${carried}'s silence (~70 min), the third house's certification
    // (~80 min). The drive reads every ten minutes where a wake would have, so
    // the deadlines meet the floor in the order they fall. ⚠ And the silence
    // ENACTS a law, which projects the Standing Act's 7-day build period back
    // (`AppApi.projectLaw`): the drive restages its short one after every read,
    // or the third house's count would be measured on a week at its
    // certification and voided.
    for (let minutes = 0; minutes < 120; minutes += 10) {
      await advanceWallClock('10 minutes');
      await say(bystanders[7]!, `bill ${vetoed}`);
      for (const [key, value] of SHORT) expectOk(await p.cmd(`testharness setting ${key} ${value}`));
    }
    const docket = await say(w, 'bill', 1500);
    expect(docket.text, docket.text).toContain(`${carried} enacted by silence.`);
    expect(docket.text, docket.text).toContain(`${vetoed} overridden — enacted.`);
    const one = await say(bystanders[7]!, `bill ${carried}`);
    expect(one.text, one.text).toMatch(/Enacted by silence, [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d [AP]M ?\./);
    // The law document's new version is in force.
    const law = await readDocument(w, `/compact/law/consumer-standing-from-tips`);
    expect(law.status, JSON.stringify(law)).toBe('in-force');
    expect(law.version).toBe('v1');
    expect((law.enactment as { deliberation?: string[] }).deliberation).toEqual([`/compact/legislature/bills/${carried}`]);
    const late = await say(p, `bill sign ${carried}`);
    expect(late.text, late.text).toMatch(new RegExp(`The window to act on bill ${carried} closed [A-Z][a-z]{2} [A-Z][a-z]{2} \\d{1,2}, \\d{1,2}:\\d\\d [AP]M ?\\.`));
    // An enactment projects the law's numbers back (`AppApi.projectLaw`): the
    // Standing Act's 7-day build period is live again. Restage the short ones.
    for (const [key, value] of SHORT) expectOk(await p.cmd(`testharness setting ${key} ${value}`));
    record.push(`8 green: bill ${carried} enacted by silence (the law in force, v1); bill ${vetoed} overridden by the third house`);
  }, 600_000);

  it('step 10 [staged] — an unseconded bill lapses; its author, away, is told at their next entry', async () => {
    const drafted = await say(w, 'bill draft "Standing from nothing"');
    const m = /Drafted (\/home\/\S+\/bills\/([a-z0-9-]+))\./.exec(drafted.text);
    expect(m, drafted.text).not.toBeNull();
    await writeDocument(w, m![1]!, lawText('Standing from nothing', 'Nothing is standing.'));
    const n = /Filed bill (\d+)/.exec((await say(w, `bill file ${m![2]}`)).text)?.[1];
    expect(n).toBeTruthy();
    filedBills.push(n!);
    w.close();
    // Let the socket's close land, so W's body is signed out when the lapse is read.
    await new Promise((r) => setTimeout(r, 3000));
    await advanceWallClock('3 hours');
    const docket = await say(bystanders[8]!, 'bill');
    // The lapse shortened to two hours: the docket's days are whole, rounded.
    expect(docket.text, docket.text).toMatch(new RegExp(`${n} lapsed \\(no second in \\d+ days\\)\\.`));
    // W was away when it lapsed: news on their sign-in screen, once.
    w = await Session.open(handles.w, { startLocation: PLAZA });
    await w.listen(3000).catch(() => '');
    // ⚠ The sign-in notices land on either side of the harness's `look`
    // probe: before it they are the ARRIVAL, after it they are frames. Read
    // both (the hiring drive's `atTheDoor`) — the record shows the notice
    // told at entry; reading only the frames made this step a race.
    const entry = squash(`${w.arrival()} ${w.allFrames().map((f) => String(f.body ?? '')).join(' ')}`);
    expect(entry, entry).toContain(`Your bill ${n} lapsed.`);
    expect(entry.split(`Your bill ${n} lapsed.`).length - 1, 'told once').toBe(1);
    // Told in full, it is read: listed in the inbox with no mark.
    const inbox = (await say(w, 'inbox')).text;
    expect(inbox, inbox).toMatch(new RegExp(`\\d+ Your bill ${n} lapsed\\. · \\d+m`));
    expect(inbox, inbox).not.toMatch(new RegExp(`● Your bill ${n} lapsed`));
    record.push(`10 green: bill ${n} lapsed unseconded; its author was told at their next entry`);
  }, 600_000);

  it('step 11 [instant · player] — `bill amend`: the same number, version 2; the old leaves at the second; positions do not carry', async () => {
    expect(bill, 'step 2 filed the bill').not.toBe('');
    const amended = await say(a, `bill amend ${bill}`);
    const m = new RegExp(`Drafted (/home/\\S+/bills/([a-z0-9-]+)) from bill ${bill}\\. Write its changes, then \`?bill file ([a-z0-9-]+)`).exec(amended.text);
    expect(m, amended.text).not.toBeNull();
    const [, path, name] = m!;
    await writeDocument(a, path!, { ...lawText('Capture labor standing from shifts worked', 'A shift worked, and witnessed, is labor standing.'), bill: Number(bill) });
    const filed = await say(a, `bill file ${name}`);
    expect(filed.text, filed.text).toContain(
      `Filed version 2 of bill ${bill}. Its text is frozen. It needs a second; version 1 stays on the floor until then.`,
    );
    // Until the second, version 1 is on the floor and its positions stand.
    const before = await say(bystanders[3]!, `bill ${bill}`);
    expect(before.text, before.text).toContain('— version 1,');
    expect(before.text, before.text).toContain('Supporting:');
    const seconded = await say(c, `bill second ${bill}`);
    expect(seconded.text, seconded.text).toContain(`Seconded bill ${bill}. It is on the floor.`);
    const after = await say(bystanders[3]!, `bill ${bill}`);
    expect(after.text, after.text).toMatch(new RegExp(`${bill} Capture labor standing from shifts worked — version 2, filed by \\S+, seconded by \\S+`));
    expect(after.text, after.text).toMatch(/On the floor: version 2 \(filed [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d [AP]M ?\)\. Earlier: version 1 \(filed [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d [AP]M ?\)\./);
    expect(after.text, after.text).toContain('A shift worked, and witnessed, is labor standing.');
    expect(after.text, after.text).not.toContain('Supporting:');
    expect(after.text, after.text).not.toContain('Opposing:');
    const none = await say(a, `bill drop ${bill}`);
    expect(none.text, none.text).toContain(`You hold no position on bill ${bill}.`);
    record.push(`11 green: bill ${bill} version 2 filed beside version 1; seconded, version 1 left the floor; no position carried`);
  }, 180_000);
  it('step 12 [instant · player] — the Capital House\'s room: anyone reads it; it is public', async () => {
    const house = await say(bystanders[0]!, 'chamber capital');
    expect(house.text, house.text).toContain('Room: /compact/legislature/capital (public)');
    const read = await say(bystanders[0]!, 'forum read /compact/legislature/capital');
    expect(reasonOf(read.r), read.text).toBeNull();
    record.push('12 green: the Capital House\'s room is listed public and a bystander reads it');
  }, 60_000);

  it('step 13 [instant · player] — W and A stand with statements; a ballot is refused while nominations are open', async () => {
    // The vote's window, shortened by the Prime Minister like the floor's others.
    expectOk(await p.cmd('config legislature.speakerVoteSeconds 3600'));
    const stood = await say(w, `election stand capital "I'll publish every count the day it's certified."`);
    expect(stood.text, stood.text).toContain('You stand for Speaker of the Capital House. Your statement is on the record.');
    expect((await say(a, 'election stand capital "Steady hands."')).text).toContain('You stand for Speaker of the Capital House.');
    const twice = await say(w, 'election stand capital "again"');
    expect(twice.text, twice.text).toContain('You already stand.');
    const mute = await say(b, 'election stand capital');
    expect(mute.text, mute.text).toContain('Standing needs a statement.');
    // Bea stands and withdraws.
    expect((await say(b, 'election stand capital "for a while"')).text).toContain('You stand for Speaker');
    expect((await say(b, 'election withdraw capital')).text).toContain('You no longer stand for Speaker of the Capital House.');
    expect((await say(b, 'election withdraw capital')).text).toContain('You are not standing.');
    const ballot = await say(a, `election vote capital ${handles.w}`);
    expect(ballot.text, ballot.text).toContain('Nominations are still open. The vote opens when the house closes them.');
    const one = await say(bystanders[0]!, 'election capital');
    expect(one.text, one.text).toMatch(/Capital House — vacant\. Nominations open: \S+, \S+\./);
    expect(one.text, one.text).toContain(`: "I'll publish every count the day it's certified."`);
    expect(one.text, one.text).toContain(': "Steady hands."');
    // The Consumer House's twins (step 16): two bystanders stand there too.
    for (const i of [0, 1]) expect((await say(bystanders[i]!, `election stand consumer "bystander ${i}"`)).text).toContain('You stand for Speaker of the Consumer House.');
    record.push('13 green: W and A stand with statements; a statementless stand and a stand twice refused; a ballot refused while nominations are open');
  }, 180_000);

  it('step 14 [staged] — A, B, C close, W keeps; the closing count certifies itself; the vote opens; standing is refused', async () => {
    for (const s of [a, b, c]) {
      const r = await say(s, 'election close capital');
      expect(r.text, r.text).toContain('You support closing nominations for Speaker of the Capital House. Your support grows the longer you hold it.');
    }
    expect((await say(a, 'election close capital')).text).toContain('You already support closing nominations.');
    expect((await say(w, 'election keep capital')).text).toContain('You support keeping nominations open. Your support grows the longer you hold it.');
    // Drop, and take it again.
    expect((await say(w, 'election drop capital')).text).toContain('You no longer hold a position on closing nominations.');
    expect((await say(w, 'election drop capital')).text).toContain('You hold no position on closing nominations.');
    expect((await say(w, 'election keep capital')).text).toContain('You support keeping nominations open.');
    const list = await say(bystanders[1]!, 'election');
    expect(list.text, list.text).toMatch(/Capital House — vacant\. Nominations open: \S+, \S+\. Closing them: support \d+% · not carried\./);
    // The twins: every bystander closes the Consumer House's nominations; the two standing hold equal standing.
    await stageStanding(bystanderHandles[2]!, 'consumer', 5);
    await stageStanding(bystanderHandles[3]!, 'consumer', 5);
    for (const s of bystanders) expect((await say(s, 'election close consumer')).text).toContain('You support closing nominations for Speaker of the Consumer House.');
    await advanceWallClock('40 minutes');
    const waiting = await say(bystanders[1]!, 'election capital');
    expect(waiting.text, waiting.text).toMatch(/Closing nominations: support \d+% · keep \d+% · quorum met · certifies itself [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d [AP]M ?/);
    await advanceWallClock('1 hour');
    const open = await say(bystanders[1]!, 'election capital');
    expect(open.text, open.text).toMatch(/Speaker of the Capital House — nominations closed [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d [AP]M ?\. The vote is open until [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d [AP]M ?\./);
    const late = await say(c, 'election stand capital "late"');
    expect(late.text, late.text).toContain('Nominations are closed.');
    const list2 = await say(bystanders[1]!, 'election');
    expect(list2.text, list2.text).toMatch(/Capital House — vote open until [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d [AP]M ?: \S+, \S+\./);
    expect(list2.text, list2.text).toMatch(/Consumer House — vote open until/);
    record.push('14 green: the closing count carried, certified itself and closed nominations; the vote opened; a late stand refused');
  }, 600_000);

  it('step 15 [instant · player] — ranked ballots; one changed', async () => {
    const first = await say(a, `election vote capital ${handles.a} ${handles.w}`);
    expect(first.text, first.text).toMatch(
      /Your ballot: 1\. \S+, 2\. \S+\. You can change it until [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d [AP]M ?\. It is secret; the count will publish every ranking without names or weights\./,
    );
    expect((await say(c, `election vote capital ${handles.w} ${handles.a}`)).text).toContain('Your ballot: 1.');
    expect((await say(w, `election vote capital ${handles.w}`)).text).toContain('Your ballot: 1.');
    expect((await say(b, `election vote capital ${handles.a}`)).text).toContain('Your ballot: 1.');
    // B changes theirs.
    expect((await say(b, `election vote capital ${handles.w} ${handles.a}`)).text).toContain('Your ballot: 1.');
    const stranger = await say(b, `election vote capital ${handles.c}`);
    expect(stranger.text.toLowerCase(), stranger.text).toContain(`${handles.c.toLowerCase()} is not standing.`);
    const twice = await say(b, `election vote capital ${handles.w} ${handles.w}`);
    expect(twice.text.toLowerCase(), twice.text).toContain(`you ranked ${handles.w.toLowerCase()} twice.`);
    // The twins: one ballot each for the two standing in the Consumer House — a tie.
    expect((await say(bystanders[2]!, `election vote consumer ${bystanderHandles[0]}`)).text).toContain('Your ballot: 1.');
    expect((await say(bystanders[3]!, `election vote consumer ${bystanderHandles[1]}`)).text).toContain('Your ballot: 1.');
    record.push('15 green: A, B, C, W cast ranked ballots; B changed theirs; a stranger and a repeat refused');
  }, 180_000);

  it('step 16 [staged] — the close: W seated; the rounds and rankings published with no names or weights; unattested; the twins', async () => {
    const before = await readDocument(bystanders[0]!, '/compact/legislature/elections/capital/1');
    // A vote is named by its path since paths !905.
    const vote = ((before.events as Array<{ kind: string; vote?: string }>).find((e) => e.kind === 'vote-opened') ?? {}).vote;
    expect(vote, JSON.stringify(before)).toBeTypeOf('string');
    // ⭐ front-page D1 (B2): a GAME-clock jump ends nothing — a game day on, the
    // vote is still open; only the wall clock closes it.
    await advanceWorldClock('1 day');
    const still = await say(bystanders[4]!, 'election capital');
    expect(still.text, still.text).toMatch(/The vote is open until /);
    await advanceWallClock('70 minutes');
    const one = await say(bystanders[4]!, 'election capital');
    expect(one.text.toLowerCase(), one.text).toMatch(
      new RegExp(`speaker of the capital house — ${handles.w.toLowerCase()}, seated [a-z]{3} [a-z]{3} \\d{1,2}, \\d{1,2}:\\d\\d [ap]m ?\\. unattested\\.`),
    );
    expect(one.text, one.text).toMatch(/Round 1: \S+ \d+% · \S+ \d+% of the weight cast\./);
    expect(one.text, one.text).toMatch(/Rankings \(no names, no weights\): 1\. \S+/);
    // No weight is published: every figure is a share.
    expect(one.text, one.text).not.toMatch(/\b(900|640|660|300|1,?840|1,?600)\b/);
    const office = await say(bystanders[4]!, 'office');
    expect(office.text.toLowerCase(), office.text).toMatch(new RegExp(`speaker of the capital house[^.]*${handles.w.toLowerCase()}`));
    const list = await say(bystanders[4]!, 'election');
    expect(list.text.toLowerCase(), list.text).toMatch(new RegExp(`capital house — ${handles.w.toLowerCase()}, seated [a-z]{3} [a-z]{3} \\d{1,2}, \\d{1,2}:\\d\\d [ap]m ?\\. unattested\\.`));
    // ⭐ The legislature's feed holds each result so far, in the crawl's words and the office's name (the inbox build, D20).
    const feed = (await say(bystanders[4]!, 'chat history floor-results')).text;
    const posted = (words: string): RegExp => new RegExp(`\\[Floor results\\] The legislature: ${words}`, 'i');
    for (const words of [
      `The Capital House elected ${handles.w} as its Speaker\\.`,
      "The Capital House's count on bill \\d+ certified itself: carried",
      'The Prime Minister vetoed bill \\d+\\.',
      'Bill \\d+ is law — enacted by silence\\.',
      'Bill \\d+ is law — the houses overrode the veto\\.',
    ]) {
      expect(feed, feed).toMatch(posted(words));
    }
    // The twins: the Consumer House tied, and runs off between the tied …
    const runoff = await say(bystanders[4]!, 'election consumer');
    expect(runoff.text, runoff.text).toMatch(/Consumer House — runoff until [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d [AP]M ?: \S+, \S+ \(tied\)\./);
    // … and a runoff nobody votes in reopens nominations.
    await advanceWallClock('70 minutes');
    const reopened = await say(bystanders[4]!, 'election consumer');
    expect(reopened.text, reopened.text).toContain('Nobody voted in the runoff. Nominations are open again.');
    expect(reopened.text, reopened.text).toMatch(/Consumer House — vacant\. Nominations open: \S+, \S+\./);
    // ⭐ G5: no stored row holds a weight or a voter (read last, so a failure here
    // stops nothing the later steps stand on).
    const rows = await storedBallotsForTest(vote!);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.voter ?? null, JSON.stringify(row)).toBeNull();
      expect(row.slip ?? null, JSON.stringify(row)).toBeNull();
      expect(row.subject ?? null, JSON.stringify(row)).toBeNull();
      expect(Object.keys(row).some((key) => /weight|scalar/i.test(key)), JSON.stringify(row)).toBe(false);
    }
    record.push(`16 green: W seated by the ranked count (vote ${vote}); rounds and rankings published as shares; no stored ballot holds a voter or a weight; the Consumer twins tied, ran off, and reopened`);
  }, 600_000);

  it('step 17 [instant · player] — the Clerk attests; W holds the pen over the house\'s namespace', async () => {
    const pm = await say(p, 'election attest capital');
    expect(pm.text, pm.text).toContain('Only the Clerk of the Courts attests an election.');
    const nothing = await say(k, 'election attest consumer');
    expect(nothing.text, nothing.text).toContain('There is no certified election to attest.');
    const attested = await say(k, 'election attest capital');
    expect(attested.text.toLowerCase(), attested.text).toContain(`you attest the capital house's election of ${handles.w.toLowerCase()}. on the record.`);
    expect((await say(k, 'election attest capital')).text).toContain('Already attested.');
    const one = await say(bystanders[5]!, 'election capital');
    expect(one.text, one.text).toMatch(/seated [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d [AP]M ?\. Attested\./);
    expect(one.text.toLowerCase(), one.text).toMatch(new RegExp(`attested by ${handles.k.toLowerCase()}, [a-z]{3} [a-z]{3} \\d{1,2}, \\d{1,2}:\\d\\d [ap]m ?\\.`));
    // The pen: the Speaker makes a subject in the house's namespace; the Prime Minister cannot.
    const made = await say(w, 'subject make /compact/legislature/capital/agenda');
    expect(made.text, made.text).toContain('Made /compact/legislature/capital/agenda');
    const refused = await say(p, 'subject make /compact/legislature/capital/minutes');
    expect(refused.text, refused.text).toContain('You do not hold the pen at /compact/legislature/capital/minutes.');
    const house = await say(bystanders[5]!, 'chamber capital');
    expect(house.text.toLowerCase(), house.text).toMatch(new RegExp(`the capital house — speaker: ${handles.w.toLowerCase()} \\(since [a-z]{3} [a-z]{3} \\d{1,2}, \\d{1,2}:\\d\\d [ap]m ?\\)`));
    record.push('17 green: the PM\'s attest refused; K attested; W made a subject in the room\'s namespace and the PM was refused');
  }, 180_000);

  it('step 9 [instant · player] — the elected Speaker (W) certifies early, holds another with a reason, and releasing it lets it certify', async () => {
    // A longer window here, so a hold can outlast it.
    expectOk(await p.cmd('config legislature.certifyWindowSeconds 7200'));
    const early = await fileAndSecond('Standing from attendance', 'Attendance is consumer standing.');
    const heldBill = await fileAndSecond('Standing from repairs', 'A repair is labor standing.');
    for (const n of [early.n, heldBill.n]) {
      for (const s of [a, b, c]) expect((await say(s, `bill support ${n}`)).text).toContain(`You support bill ${n}.`);
    }
    await advanceWallClock('40 minutes');
    const notSpeaker = await say(a, `chamber certify ${early.n}`);
    expect(notSpeaker.text, notSpeaker.text).toContain("Only the house's Speaker certifies its count early.");
    const pm = await say(p, `chamber hold ${heldBill.n} "mine"`);
    expect(pm.text, pm.text).toContain("Only the house's Speaker holds its count.");
    const certified = await say(w, `chamber certify ${early.n}`);
    expect(certified.text, certified.text).toContain(`You certify the Capital House's count on bill ${early.n}: carried.`);
    const again = await say(w, `chamber certify ${early.n}`);
    expect(again.text, again.text).toContain('Already certified.');
    const one = await say(bystanders[8]!, `bill ${early.n}`);
    expect(one.text, one.text).toMatch(/Capital House: carried — certified by its Speaker, [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d [AP]M ?/);
    const noReason = await say(w, `chamber hold ${heldBill.n}`);
    expect(noReason.text, noReason.text).toContain('A hold needs a reason.');
    const held = await say(w, `chamber hold ${heldBill.n} "a recusal is owed"`);
    expect(held.text, held.text).toContain(
      `You hold the Capital House's count on bill ${heldBill.n}: "a recusal is owed". It will not certify until you release it.`,
    );
    const docket = await say(bystanders[8]!, 'bill');
    expect(docket.text, docket.text).toContain('Capital: held by its Speaker — "a recusal is owed"');
    const house = await say(bystanders[8]!, 'chamber capital');
    expect(house.text, house.text).toMatch(new RegExp(`Held: bill ${heldBill.n} — "a recusal is owed" \\(since [A-Z][a-z]{2} [A-Z][a-z]{2} \\d{1,2}, \\d{1,2}:\\d\\d [AP]M ?\\)`));
    // Held past its window, it does not certify itself.
    await advanceWallClock('3 hours');
    expect((await say(bystanders[8]!, `bill ${heldBill.n}`)).text).toContain('Capital: held by its Speaker');
    const released = await say(w, `chamber release ${heldBill.n}`);
    expect(released.text, released.text).toContain(`You release the Capital House's count on bill ${heldBill.n}.`);
    const notHeld = await say(w, `chamber release ${heldBill.n}`);
    expect(notHeld.text, notHeld.text).toContain('Not held.');
    // Released past its window's end: decided at the release — it still carries.
    const after = await say(bystanders[8]!, `bill ${heldBill.n}`);
    expect(after.text, after.text).toMatch(/Capital House: carried — certified [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d [AP]M ?/);
    record.push(`9 green: the Speaker certified bill ${early.n} early, held bill ${heldBill.n} with a reason, released it and it certified`);
  }, 600_000);

  it('step 18 [staged] — restart: standing restaged; every earlier read reads the same', async () => {
    // Every read the drive made, as it stands now — then again after the restart.
    const numbers = [...filedBills];
    expect(numbers.length, 'steps 2–10 filed six bills').toBe(6);
    const reads = [
      'bill',
      ...numbers.map((n) => `bill ${n}`),
      'chamber',
      'chamber capital',
      'chamber labor',
      'chamber consumer',
      'election',
      'election capital',
      'election consumer',
    ];
    // ⭐ Real time keeps running (front-page D1): a count still ramping when the
    // reads are taken would read a little higher a minute later, so the drive
    // first lets every ramp reach its full weight — two hours on the wall clock.
    await advanceWallClock('2 hours');
    const before = new Map<string, string>();
    for (const line of reads) before.set(line, await reply(bystanders[0]!, line));
    const lawBefore = await readDocument(w, '/compact/law/consumer-standing-from-tips');
    const electionBefore = await readDocument(bystanders[0]!, '/compact/legislature/elections/capital/1');

    for (const s of [w, a, b, c, p, k, sp, ...bystanders]) if (s.isOpen()) s.close();
    await restartWorld();
    // ⭐ D31: staged standing is memory only — lost at a restart, so restaged
    // before the first floor read (a read reconciles, and counts with it).
    // The hook stages a RESIDENT character, and after a restart nobody is:
    // each staged character enters first. Entering walks the floor (the
    // author's bills brought up to now), with nothing due — every certification here
    // is final and bill 1's version 2 holds no position — and the reads
    // below are what prove the walk changed nothing.
    w = await Session.open(handles.w, { startLocation: PLAZA });
    a = await Session.open(handles.a, { startLocation: PLAZA });
    b = await Session.open(handles.b, { startLocation: PLAZA });
    c = await Session.open(handles.c, { startLocation: PLAZA });
    sp = await Session.open(handles.sp, { startLocation: PLAZA });
    bystanders[2] = await Session.open(bystanderHandles[2]!, { startLocation: PLAZA });
    bystanders[3] = await Session.open(bystanderHandles[3]!, { startLocation: PLAZA });
    await stageStanding(handles.a, 'capital', 900);
    await stageStanding(handles.c, 'capital', 640);
    await stageStanding(handles.b, 'capital', 300);
    await stageStanding(handles.w, 'capital', 660);
    await stageStanding(handles.sp, 'labor', 100);
    await stageStanding(bystanderHandles[2]!, 'consumer', 5);
    await stageStanding(bystanderHandles[3]!, 'consumer', 5);
    // The boot's install projects the law's numbers back (the Standing Act's
    // 7-day build period): the drive's short windows are restaged, as standing is.
    for (const [key, value] of SHORT) expectOk(await w.cmd(`testharness setting ${key} ${value}`));
    // Nobody's offices are re-seated: the Prime Minister, the Clerk and the
    // elected Speaker hold their seats from the store.
    p = await Session.open(handles.p, { startLocation: PLAZA });
    k = await Session.open(handles.k, { startLocation: PLAZA });
    bystanders[0] = await Session.open(bystanderHandles[0]!, { startLocation: PLAZA });

    // The docket first: every bill, at the stage it was at.
    for (const line of reads) {
      const after = await reply(bystanders[0]!, line);
      expect(after, `\`${line}\` after the restart\n  before: ${before.get(line)}\n  after:  ${after}`).toBe(before.get(line));
    }
    // The enacted law, the election's record, the seat and its pen.
    expect(await readDocument(w, '/compact/law/consumer-standing-from-tips')).toEqual(lawBefore);
    expect(await readDocument(bystanders[0]!, '/compact/legislature/elections/capital/1')).toEqual(electionBefore);
    const office = await say(bystanders[0]!, 'office');
    expect(office.text.toLowerCase(), office.text).toMatch(new RegExp(`speaker of the capital house[^.]*${handles.w.toLowerCase()}`));
    const made = await say(w, 'subject make /compact/legislature/capital/after-the-restart');
    expect(made.text, made.text).toContain('Made /compact/legislature/capital/after-the-restart');
    const refused = await say(p, 'subject make /compact/legislature/capital/not-the-pm');
    expect(refused.text, refused.text).toContain('You do not hold the pen at /compact/legislature/capital/not-the-pm.');
    // The Prime Minister's position on the enacted bill outlived the restart: still no veto.
    const late = await say(p, `bill sign ${carried}`);
    expect(late.text, late.text).toMatch(new RegExp(`The window to act on bill ${carried} closed`));
    record.push(`18 green: after a restart (standing restaged) ${reads.length} reads — bills ${numbers.join(', ')}, the houses, the elections — read the same; the law, the election record, the seat and its pen held`);
  }, 2_000_000);
});
