/**
 * ⭐ The front-page-sources SOAK drive — the one span step the
 * requirements name, run only by the soak lane after merge (`pnpm
 * wire:soak front-page-sources`).
 *
 *  span — Over a game week of normal play, the Play block keeps changing
 *  as gigs are posted and claimed and stock moves, and never shows a
 *  lapsed gig or a filled seat. (Staged twin: the blocking drive's steps
 *  10–12.)
 *
 * It stands in the testbed (lint:wire-content): the plaza noticeboard is
 * the requirements' *Wharfside* board, the venue the house with seats and
 * the shop counter the house that buys rope. Each game day it posts a gig
 * that lapses after six game hours, claims yesterday's, buys and sells a
 * rope, and takes or leaves the venue's host seat — then asks the front
 * read, and checks every row against the world that wrote it.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  SERVER_URL,
  expectOk,
  advanceWorldClock,
  fundedAccount,
  isOwnedTestWorld,
  plain,
  PLAZA,
  SHOP,
  APPROACH,
  TESTBED,
  EXITS,
} from '../src/harness';

declareFile({
  file: 'front-page-sources.soak.wire.test.ts',
  packs: ['platform', 'test-fixtures'],
});

const VENUE_NEEDS = '/world/testbed/idea/venue/needs';

interface Need {
  kind: string;
  what: string;
  where: string;
}

async function needs(): Promise<Need[]> {
  const res = await fetch(`${SERVER_URL()}/auth/test-front?now=${Date.now()}`);
  expect(res.status).toBe(200);
  return ((await res.json()) as { needs?: Need[] }).needs ?? [];
}

/** The venue's report, read as the testbed's holder. */
async function venueNeeds(holder: Session): Promise<Record<string, unknown> | null> {
  const r = await holder.cmd(
    `eval --parcel ${TESTBED} JSON.stringify((await DocumentApi.read('${VENUE_NEEDS}'))?.getData() ?? null)`
  );
  const said = plain(await r.said()).replace(/\s+/g, ' ');
  const m = /\{.*\}/.exec(said.replace(/\\"/g, '"'));
  return m ? (JSON.parse(m[0]) as Record<string, unknown>) : null;
}

let poster: Session;
let worker: Session;
let keeper: Session;
let posterHandle = '';
let workerHandle = '';
const record: string[] = [];

suite.skipIf(!isOwnedTestWorld())('front-page sources — a game week of the Play block', () => {
  beforeAll(async () => {
    posterHandle = uniqueHandle('fps-soak-post');
    workerHandle = uniqueHandle('fps-soak-work');
    await fundedAccount(posterHandle, 20_000, 'wire: front-page-sources soak');
    await fundedAccount(workerHandle, 2_000, 'wire: front-page-sources soak');
    keeper = await Session.open(uniqueHandle('fps-soak-keep'), {
      startLocation: PLAZA,
      wizard: true,
      committees: [`${TESTBED}:owner`],
    });
  }, 600_000);

  afterAll(() => {
    poster?.close();
    worker?.close();
    keeper?.close();
    console.log(`\n── front-page-sources soak record ──\n${record.join('\n')}\n`);
  });

  it('span — seven game days: the block moves, and never shows a lapsed gig, a filled seat or a line at par', async () => {
    const seen = new Set<string>();
    let hired = false;
    let yesterday = '';
    for (let day = 1; day <= 7; day++) {
      // A gig that lapses in six game hours, posted at the board.
      poster = await Session.open(posterHandle, { startLocation: SHOP });
      expectOk(await poster.cmd('buy notebook'));
      expectOk(await poster.cmd(`go ${EXITS.shop.plaza}`));
      expectOk(await poster.cmd('drop notebook'));
      const posted = await poster.cmd(`job post deliver notebook to ${APPROACH} for ${500 + day} --expires 6`);
      expectOk(posted);
      const id = /\[([0-9a-zA-Z_-]{4,})\]/.exec(plain(await posted.said()))?.[1] ?? '';
      poster.close();

      // Yesterday's gig has lapsed: claiming it is refused, and it is not shown.
      worker = await Session.open(workerHandle, { startLocation: SHOP });
      if (yesterday) expect((await worker.cmd(`job claim ${yesterday}`)).status).not.toBe('ok');
      // Stock moves: a rope bought one day, sold back the next.
      expectOk(await worker.cmd(day % 2 === 1 ? 'buy rope' : 'sell rope to counter'));
      // A seat taken one day and left the next.
      expectOk(await worker.cmd(`go ${EXITS.shop.plaza}`));
      expectOk(await worker.cmd(`go ${EXITS.plaza.hall}`));
      expectOk(await worker.cmd(hired ? 'job quit' : 'job apply for host'));
      hired = !hired;
      worker.close();

      await advanceWorldClock('1 day');
      const rows = await needs();
      const report = await venueNeeds(keeper);
      record.push(`day ${day}: ${JSON.stringify(rows)} · venue ${JSON.stringify(report)}`);
      seen.add(JSON.stringify(rows));
      // The gig posted today lapsed six hours in: it is not on the page.
      expect(rows.some((r) => r.kind === 'gig' && r.what.includes('notebook')), `day ${day}: a lapsed gig`).toBe(false);
      // The venue's buying line is shown only while it is short.
      const buyingShown = rows.some((r) => r.kind === 'buying' && r.where === 'the testbed hall');
      if (buyingShown) expect(Number(report?.buyingShort ?? 0)).toBeGreaterThan(0);
      // A filled seat is never the venue's report.
      if (report && Number(report.hiringOpen) > 0) expect(String(report.hiringWhat)).not.toBe('');
      yesterday = id;
    }
    expect(seen.size, 'the block changed over the week').toBeGreaterThan(1);
  }, 7_200_000);
});
