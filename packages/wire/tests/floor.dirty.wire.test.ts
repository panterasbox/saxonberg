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
 * Cast: W, A, B, C — members with capital standing staged
 * (`stageStanding`, the faucet's staging tool) — and nine bystanders, every
 * account holding the consumer grant, so the Consumer House lacks a quorum.
 * The Labor House has no faucet: it has no weight and no quorum.
 *
 * ⚠ `.dirty.`: it files bills and opens their votes (kept until the
 * nightly reset), and writes drafts in the cast's homes. Reset the database
 * before each full run.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { Session, declareFile, uniqueHandle, plain, expectOk, stageStanding, PLAZA, SERVER_URL } from '../src/harness';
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
  const res = await fetch(`${base}/api/cms/write`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json', 'X-CMS-CSRF': token },
    body: JSON.stringify({ backend: 'document', path, body: JSON.stringify(data) }),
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
const bystanders: Session[] = [];
const bystanderHandles: string[] = [];
const handles = { w: '', a: '', b: '', c: '' };
const record: string[] = [];
/** The bill steps 2, 3 and 11 drive. */
let bill = '';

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
    for (const s of [w, a, b, c, ...bystanders]) if (s?.isOpen()) s.close();
    console.log(`\n── floor drive record ──\n${record.join('\n')}\n`);
  }, 120_000);

  it('step 1 [instant · player] — anyone\'s `bill` is empty', async () => {
    const docket = await say(bystanders[0]!, 'bill');
    expectOk(docket.r);
    expect(docket.text, docket.text).toContain('Seeking a second: none.');
    expect(docket.text, docket.text).toContain('On the floor: none.');
    expect(docket.text, docket.text).toContain('Awaiting the Prime Minister: none.');
    record.push('1 green (bill half): the docket is empty');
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
    const seeking = await say(bystanders[0]!, 'bill');
    expect(seeking.text, seeking.text).toMatch(new RegExp(`Seeking a second: ${bill} ${title} — \\S+, filed \\d+ [A-Z][a-z]+`));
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
    expect(after.text, after.text).toMatch(/On the floor: version 2 \(filed \d+ [A-Z][a-z]+\)\. Earlier: version 1 \(filed \d+ [A-Z][a-z]+\)\./);
    expect(after.text, after.text).toContain('A shift worked, and witnessed, is labor standing.');
    expect(after.text, after.text).not.toContain('Supporting:');
    expect(after.text, after.text).not.toContain('Opposing:');
    const none = await say(a, `bill drop ${bill}`);
    expect(none.text, none.text).toContain(`You hold no position on bill ${bill}.`);
    record.push(`11 green: bill ${bill} version 2 filed beside version 1; seconded, version 1 left the floor; no position carried`);
  }, 180_000);
});
