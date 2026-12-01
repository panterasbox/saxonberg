/**
 * ⭐⭐ **Hiring — the blocking drive** (the hiring build;
 * docs/requirements/hiring-requirements.md § The drive), against the real
 * socket.
 *
 * Built a wave at a time: each wave adds the steps it makes true.
 * Landed so far:
 *
 * - **W2** — step 10 (the shopkeeper's *Shop hands* ad lists two reviewed
 *   jobs at the one shop; the shop's help-wanted card names it; Bea applies
 *   through it for both, answering each question once), the withdraw half of
 *   step 9 (a second applicant applies through *Market Street hands* and
 *   `job withdraw`s: it reads *withdrawn* — that it leaves the founder's
 *   list is W3's `house applications`), step 13 (at the bar, NPC-run, `job
 *   apply` hires on the spot as today), step 16 (`help job` and the `job
 *   apply` help describe ads, reviewed hiring and guild-hired seats; no
 *   promise of instant hire at a person-run house remains).
 *   ⚠ Written, NOT run in W2 (no world boots in this phase).
 *
 * People: the founder (owner of the staged tannery), the shopkeeper (a
 * player on the testbed committee — the staged chandlery's appointing
 * authority), Bea and Cal (players).
 *
 * The staged shops (test-fixtures): the testbed chandlery trades from the
 * market street west of the hut, the testbed tannery from a stall on it.
 * Their ads: *Shop hands* (the chandlery's hand and porter), *Market Street
 * hands* (the chandlery's runner, the tannery's hand) and a second ad titled
 * *Moderators' Guild* (the chandlery's porter).
 *
 * ⚠ Every checkpoint asserts the SENTENCE, and every prompt answer is
 * asserted as the text the record keeps, never only that a prompt arrived
 * (B2).
 *
 * Run: `WIRE_BOOT=1 WIRE_PORT=2019 WIRE_BOOT_TIMEOUT=840000 npx vitest run
 * tests/hiring.dirty.wire.test.ts`.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { Session, declareFile, uniqueHandle, plain, expectOk } from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON =
  'writes `hires` rows — an application is kept by a nightly reset — and ' +
  'hires a player into the bar';

declareFile({
  file: 'hiring.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'generic-objects'],
  dirtyReason: DIRTY_REASON,
});

const MARKET = '/world/testbed/place/market';
const BAR = '/world/lounge/place/bar';
const TESTBED = '/world/testbed';

const squash = (t: string): string => plain(t).replace(/\s+/g, ' ').trim();

/** The refusal reason a dispatch carried, if any. */
function reasonOf(r: CommandResult): string | null {
  for (const n of r.notes as Array<{ kind?: string; reason?: string }>) {
    if (n.kind === 'refused' || n.kind === 'command-rejected' || n.kind === 'controller-rejected') {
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

/** The words a prompt asks (its note's `label`). */
function labelOf(prompt: unknown): string {
  const m = /"label":"((?:[^"\\]|\\.)*)"/.exec(JSON.stringify(prompt));
  return m ? (JSON.parse(`"${m[1]!}"`) as string) : '';
}

/**
 * ⭐ Run an application, answering each question it asks with the next of
 * `answers` in turn; returns what was asked and everything said.
 */
async function applyWith(
  s: Session,
  line: string,
  answers: readonly string[],
): Promise<{ r: CommandResult; asked: string[]; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const pending = s.cmd(line);
  const asked: string[] = [];
  for (const answer of answers) {
    const prompt = await s.awaitPrompt(20_000);
    asked.push(labelOf(prompt));
    s.answerPrompt(prompt.promptId, answer);
  }
  const r = await pending;
  const text = squash(`${await r.said()} ${await s.listen(600).catch(() => '')}`);
  return { r, asked, text };
}

/** The number `job ads` gives an ad by its title and poster. */
function numberOf(ads: string, title: string, poster: string): string {
  const m = new RegExp(`(\\d+) ${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} — by ${poster}`).exec(ads);
  if (!m) throw new Error(`no ad "${title}" by ${poster} in: ${ads}`);
  return m[1]!;
}

let founder: Session;
let shopkeeper: Session;
let bea: Session;
let cal: Session;
let bartender: Session | undefined;
const record: string[] = [];
const note = (line: string): void => {
  record.push(line);
};

suite('hiring — an ad, an application (W2)', () => {
  beforeAll(async () => {
    founder = await Session.open('founder', { startLocation: MARKET });
    shopkeeper = await Session.open(uniqueHandle('hire-shop'), { startLocation: MARKET, committees: [TESTBED] });
    bea = await Session.open(uniqueHandle('hire-bea'), { startLocation: MARKET });
    cal = await Session.open(uniqueHandle('hire-cal'), { startLocation: MARKET });
  }, 300_000);

  afterAll(async () => {
    // Whatever is still waiting from this run is withdrawn, so a rerun's
    // one-application-per-ad check starts clean.
    for (const s of [bea, cal]) await s?.cmd('job withdraw').catch(() => undefined);
    await bartender?.cmd('job quit').catch(() => undefined);
    for (const s of [founder, shopkeeper, bea, cal, bartender]) if (s?.isOpen()) s.close();
    console.log(`\n── hiring drive record ──\n${record.join('\n')}\n`);
  }, 120_000);

  it("step 10 [instant · staged] — *Shop hands* lists two reviewed jobs at the one shop; the card names it; Bea applies for both", async () => {
    // The shop's help-wanted card names the ad it is applied for through.
    const look = await say(bea, 'look');
    expect(look.text, look.text).toMatch(/HELP WANTED — hand, [^;]+; no prerequisite; apply through "Shop hands"\./);
    expect(look.text, look.text).toMatch(/HELP WANTED — porter, [^;]+; no prerequisite; apply through "Shop hands" or "Moderators' Guild"\./);

    const ads = await say(bea, 'job ads');
    expect(ads.text, ads.text).toMatch(/Ads you can apply to from here:/);
    expect(ads.text, ads.text).toMatch(/\d+ Shop hands — by the testbed chandlery: hand, porter/);
    expect(ads.text, ads.text).toMatch(
      /\d+ Market Street hands — by the testbed chandlery: runner, hand at the testbed tannery/,
    );
    const n = numberOf(ads.text, 'Shop hands', 'the testbed chandlery');

    const ad = await say(bea, `job ad ${n}`);
    expect(ad.text, ad.text).toContain('Shop hands — posted by the testbed chandlery');
    expect(ad.text, ad.text).toMatch(/Jobs: hand — reviewed by the owner\. porter — reviewed by the owner\./);
    expect(ad.text, ad.text).toContain('Questions: 2, plus 1 optional.');

    // ⭐ A reviewed seat takes nobody on the spot: it points to its ad.
    const legacy = await say(bea, 'job apply for hand at the testbed chandlery');
    expect(reasonOf(legacy.r)).toBe('hiring-through-ad');
    expect(legacy.text, legacy.text).toContain('Hand at the testbed chandlery is reviewed — apply through "Shop hands"');

    const applied = await applyWith(bea, `job apply ${n}`, [
      'hand, porter',
      'I know my way round rope.',
      '',
      'yes',
    ]);
    expect(applied.asked).toEqual([
      'Which jobs? (any of: hand, porter)',
      'Why do you want the work?',
      'Anything else we should know? — optional. Press enter to skip.',
      'Can you lift a full crate on your own? (yes/no)',
    ]);
    expectOk(applied.r);
    expect(applied.text, applied.text).toContain('Applying for: hand and porter (the testbed chandlery).');
    expect(applied.text, applied.text).toContain(
      "Applied for hand and porter at the testbed chandlery. You'll hear back here — `job application` shows where it stands.",
    );

    const mine = await say(bea, 'job application');
    expect(mine.text, mine.text).toMatch(
      /\d+ Shop hands — hand at the testbed chandlery: waiting; porter at the testbed chandlery: waiting/,
    );

    // One application per ad at a time.
    const again = await say(bea, `job apply ${n}`);
    expect(reasonOf(again.r)).toBe('hiring-already-applied');
    expect(again.text, again.text).toContain("You've already applied through Shop hands — `job application` shows it.");
    note(`step 10: Bea applied through Shop hands (#${n}) for hand and porter`);
  }, 180_000);

  it('step 9 (withdraw half) [instant · staged] — a second applicant applies and withdraws: it reads *withdrawn*', async () => {
    const ads = await say(cal, 'job ads');
    const n = numberOf(ads.text, 'Market Street hands', 'the testbed chandlery');
    const applied = await applyWith(cal, `job apply ${n} --for hand`, ['Mondays and Thursdays']);
    expect(applied.asked).toEqual(['Which days can you work?']);
    expectOk(applied.r);
    expect(applied.text, applied.text).toContain('Applying for: hand (the testbed tannery).');

    const mine = await say(cal, 'job application');
    const appNo = /(\d+) Market Street hands — hand at the testbed tannery: waiting/.exec(mine.text)?.[1];
    expect(appNo, mine.text).toBeDefined();

    const withdrawn = await say(cal, `job withdraw ${appNo!}`);
    expectOk(withdrawn.r);
    expect(withdrawn.text, withdrawn.text).toContain('Withdrew your application through Market Street hands: hand.');
    const after = await say(cal, 'job application');
    expect(after.text, after.text).toContain(`${appNo!} Market Street hands — hand at the testbed tannery: withdrawn`);
    const none = await say(cal, 'job withdraw');
    expect(reasonOf(none.r)).toBe('hiring-nothing-waiting');
    // W3: and it is gone from the founder's `house applications`.
    note(`step 9: Cal applied through Market Street hands (application ${appNo!}) and withdrew`);
  }, 120_000);

  it('step 13 [instant · player] — at the bar (NPC-run), `job apply` hires on the spot, as today', async () => {
    bartender = await Session.open(uniqueHandle('hire-bar'), { startLocation: BAR });
    const r = await say(bartender, 'job apply for bartender');
    expectOk(r.r);
    expect(r.text, r.text).toMatch(/You are taken on as bartender at .+\. `clock on` when you're ready to start/);
    note('step 13: hired on the spot at the bar');
  }, 120_000);

  it('step 16 [instant · player] — `help job` and the `job apply` help describe ads, reviewed hiring and guild-hired seats', async () => {
    const job = await say(bea, 'help job', 1_000);
    expect(job.text, job.text).toMatch(/job ads/);
    expect(job.text, job.text).toMatch(/review/);
    expect(job.text, job.text).toMatch(/members of a guild/);
    const apply = await say(bea, 'help job apply', 1_000);
    expect(apply.text, apply.text).toMatch(/Apply through an ad/);
    expect(apply.text, apply.text).toMatch(/reviews/);
    expect(apply.text, apply.text).toMatch(/hires members of a guild/);
    // ⚠ The old promise is gone: a person-run house does not hire on the spot.
    for (const t of [job.text, apply.text]) {
      expect(t, t).not.toMatch(/Nobody sizes you up/);
      expect(t, t).not.toMatch(/could also pass you over/);
    }
    note('step 16: the help describes ads, reviewed hiring and guild-hired seats');
  }, 60_000);
});
