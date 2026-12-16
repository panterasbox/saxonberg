/**
 * The floor's speed measurement (floor W8, D102 — not a drive): a floor read's wall time on a world
 * with ~10 bills and ~14 accounts, before the speed fix and — after a
 * restart onto the fixed code — after it. The run waits for a marker file
 * between the two halves (`FLOOR_SPEED_GO`).
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { existsSync } from 'fs';
import { Session, declareFile, uniqueHandle, plain, stageStanding, restartWorld, PLAZA, SERVER_URL } from '../src/harness';

declareFile({
  file: 'floor-speed.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'compact-law'],
  dirtyReason: 'files bills (scratch measurement)',
});

const GO = process.env.FLOOR_SPEED_GO ?? '/tmp/floor-speed-go';
const handles: string[] = [];
let sessions: Session[] = [];
const bills: string[] = [];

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
  expect(res.status).toBe(200);
}

async function timed(s: Session, line: string): Promise<number> {
  await s.drainProse();
  s.clearCaptures();
  const t0 = Date.now();
  const r = await s.cmd(line);
  await r.said();
  return Date.now() - t0;
}

async function measure(label: string): Promise<void> {
  const s = sessions[13]!;
  const out: string[] = [];
  for (const line of ['bill', 'bill', 'bill', 'chamber', 'chamber', 'chamber capital', 'election', `bill ${bills[0]}`, `bill ${bills[5]}`, 'bill']) {
    out.push(`${line}: ${await timed(s, line)} ms`);
  }
  console.log(`\n── floor speed ${label} ──\n${out.join('\n')}\n`);
}

async function stage(): Promise<void> {
  for (let i = 0; i < 6; i++) await stageStanding(handles[i]!, 'capital', 100 * (i + 1));
}

suite('floor speed (scratch)', () => {
  beforeAll(async () => {
    for (let i = 0; i < 14; i++) {
      handles.push(uniqueHandle(`fs${i}`));
      sessions.push(await Session.open(handles[i]!, { startLocation: PLAZA }));
    }
    await stage();
  }, 900_000);

  afterAll(() => {
    for (const s of sessions) if (s.isOpen()) s.close();
  });

  it('ten bills on the floor; reads timed; restart onto the fix; reads timed', async () => {
    for (let i = 0; i < 10; i++) {
      const author = sessions[i % 6]!;
      const title = `Speed bill ${i}`;
      const drafted = plain(await (await author.cmd(`bill draft "${title}"`)).said());
      const m = /Drafted (\/home\/\S+\/bills\/([a-z0-9-]+))\./.exec(drafted);
      expect(m, drafted).not.toBeNull();
      await writeDocument(author, m![1]!, {
        title,
        instrument: 'directive',
        status: 'draft',
        version: 'v0',
        enactment: { process: 'enacted', body: 'the legislature', when: '' },
        articles: [{ id: '1', title: 'T', provisions: [{ id: '1.1', text: `Provision ${i}.` }] }],
      });
      const filed = plain(await (await author.cmd(`bill file ${m![2]}`)).said());
      const n = /Filed bill (\d+)/.exec(filed)?.[1];
      expect(n, filed).toBeTruthy();
      bills.push(n!);
      await (await sessions[(i + 1) % 6]!.cmd(`bill second ${n}`)).said();
      for (let j = 0; j < 6; j++) await (await sessions[j]!.cmd(`bill ${j % 3 === 0 ? 'oppose' : 'support'} ${n}`)).said();
    }
    await measure(process.env.FLOOR_SPEED_LABEL ?? 'BEFORE');
    if (process.env.FLOOR_SPEED_ONCE === '1') return;
    console.log(`\nfloor speed: waiting for ${GO}\n`);
    const until = Date.now() + 3 * 3600_000;
    while (!existsSync(GO) && Date.now() < until) await new Promise((r) => setTimeout(r, 5000));
    for (const s of sessions) if (s.isOpen()) s.close();
    await restartWorld();
    sessions = [];
    for (const h of handles) sessions.push(await Session.open(h, { startLocation: PLAZA }));
    await stage();
    await measure('AFTER');
  }, 4 * 3600_000);
});
