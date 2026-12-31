/**
 * ⭐⭐ **Hiring — the blocking drive** (MR !766; the requirements' 19-step
 * drive, retired with them to git history), against the real socket. Every
 * step of the script is a test here, 19/19 green at the build's sweep:
 *
 * - steps 1–9 — the Moderators' Guild: its ad from anywhere, Iffy applies
 *   (every § 25c question once), the guild master told and reading it, a
 *   second application refused, admission (hires nowhere), the roster's
 *   *wants* (Bea refused it), Iffy appointed constable and able to `mod mute`,
 *   Bea declined with a note read in her messages, a withdrawal;
 * - steps 10–12 — the staged shops' ads (*Shop hands*, *Market Street hands*):
 *   two employers on one filing each read and decide only their own; two ads
 *   titled *Moderators' Guild* tie, numbered with who posted each;
 * - step 13 — the bar (NPC-run) still hires on the spot;
 * - steps 14–15 — an appropriation and a waged, members-only seat's pay
 *   (the staged Criers' Guild and its newsroom — standing W4, D42: the
 *   show-moderator seat they stood in for was deleted)
 *   (*short*: two game-hours);
 * - step 16 — `help job` / `help clock` promise no instant hire;
 * - step 17 — *staged*: a restart; every hiring fact reads back (a cold boot
 *   here takes up to ~15 min — the step's 25-minute budget);
 * - steps 18–19 — the front page's hiring block, signed out, and the link's
 *   session half (`job ad <path>`);
 * - sweep-2 W9 — a dismissed hand is dealt no house card (#392), and a bank
 *   whose branch stands up after boot prices a transfer by its own terms.
 *
 * People: the founder (by default the Minister of Trade — the staged
 * tannery's appointing authority — and the Guild Master), the shopkeeper (a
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

import { readFileSync } from 'fs';
import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session, declareFile, uniqueHandle, plain, expectOk, advanceWorldClock, advanceToHour, restartWorld,
  BANK, HALL, SERVER_URL,
} from '../src/harness';
import { WIRE_LOG } from '../src/runner/boot';
import type { CommandResult } from '../src/harness';
import type { FrontHiring as FrontHiringBody } from '@saxonberg/types';

export const DIRTY_REASON =
  'writes `hires` rows — an application is kept by a nightly reset — and ' +
  'hires a player into the bar';

declareFile({
  file: 'hiring.dirty.wire.test.ts',
  // `saxonberg` ships the Moderators' Guild and its ad (alpha-places D23);
  // `test-fixtures` the realm's rows (the banking hall) and the staged
  // Criers' Guild with its waged newsroom (standing W4).
  packs: ['platform', 'test-fixtures', 'generic-objects', 'saxonberg'],
  dirtyReason: DIRTY_REASON,
});

const MARKET = '/world/testbed/place/market';
const CHANDLERY = '/world/testbed/idea/chandlery';
/** The guild's path (W4 shipped the rows; its own root since floor bodies D148, in the `saxonberg` pack). */
const GUILD = '/guild/moderators';
/** What Iffy answers the guild's seven questions with, in order (§ 25c). */
const IFFY_ANSWERS = [
  'constable, the Post',
  'a Discord server, two years',
  'to keep the conversation usable',
  'step in, separate them, and ask each what happened',
  'no',
  'yes',
  '',
] as const;
/** The guild's questions as they are asked (the transcript's words). */
const GUILD_ASKS = [
  'What would you like to do? (any of: constable, the Post, the floor)',
  'Have you moderated anywhere before? Where, and for how long — "never" is fine.',
  'Why do you want to?',
  'Two people are arguing in a public channel and it is turning personal. What do you do first?',
  'Anything else we should know?',
  'Are you 18 or over? (yes/no)',
  'Off-platform handles (Twitch, Discord, YouTube) — optional. Press enter to skip.',
] as const;
const CONSTABULARY = '/compact/executive/organization/constabulary';
/**
 * ⭐ The staged waged seat (standing W4, D42): the testbed newsroom's
 * `crier`, 1z a game-hour, members of the Criers' Guild only — the shape the
 * deleted show-moderator seat had. Both are executive seats' (the Prime Minister's
 * and the Registrar of Corporations'), so the
 * founder (by default every executive seat) admits and appoints. No
 * premises: a crier clocks on from anywhere (hiring D11).
 */
const NEWSROOM = '/world/testbed/idea/newsroom';
const CRIERS = '/world/testbed/idea/criers-guild';
/** The founder's Twitch login: the founder signs in linked by it (the PM's seat by rule). */
const SHOW_OWNER_TWITCH = 'Bobalu_Smallberries';
/** The Office of the Prime Minister — it publishes the founding release. */
const EXECUTIVE = '/compact/executive/organization/prime-minister';
/** A Goodkin branch, where a worker's balance is read (`bank` banks here). */
const BANK_HALL = '/world/terminus/city/counting-houses/banking-hall';
/** The founding release (requirements § Surface decisions; moderation-slate § 25d). */
const FOUNDING_HEADLINE = 'Founding appropriation to the testbed newsroom';
const FOUNDING_BODY =
  "500 zorkmids from the treasury to the testbed newsroom, founding capital for its criers' wages; " +
  'enacted by the founder; open to the first legislature\'s review.';
const TESTBED = '/world/testbed';

/**
 * Plain, one-spaced text. ⚠ An interpolated `"` reaches the wire as MML's
 * `&quot;` (the client decodes it; `plain` does not), so the few entities
 * MML escapes are decoded here — a player reads `apply through "Shop hands"`.
 */
const squash = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * ⭐ Everything said to a session as it signed in: the arrival, every frame
 * since (the sign-in notices ride `session.notice` and can land after the
 * arrival settles, during the harness's own `look` probe), and a moment more.
 */
async function atTheDoor(s: Session): Promise<string> {
  const later = await s.listen(1_000, { sinceDrain: true });
  return squash(`${s.arrival()} ${s.allFrames().map((f) => String(f.body ?? '')).join(' ')} ${later}`);
}

/** The house cards the server has dealt to `who` since `from` (its own log names each). */
function cardsDealt(from: number, who: string): number {
  return readFileSync(WIRE_LOG, 'utf8')
    .slice(from)
    .split('\n')
    .filter((l) => l.includes(`house card dealt to ${who} `)).length;
}

/** Whether `who` has been dealt one at all, within ten seconds. */
async function dealt(who: string): Promise<boolean> {
  for (let i = 0; i < 20; i++) {
    if (cardsDealt(0, who) > 0) return true;
    await new Promise((res) => setTimeout(res, 500));
  }
  return false;
}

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

/** The `prompt-*` note a prompt frame carries (`prompt-text`, `prompt-dismissed`, …). */
function promptNote(prompt: unknown): { kind: string; message?: string } {
  const notes = (prompt as { outcome?: { notes?: Array<{ kind?: string; message?: string }> } }).outcome?.notes ?? [];
  const n = notes.find((x) => x.kind?.startsWith('prompt-'));
  return { kind: n?.kind ?? '', ...(n?.message !== undefined ? { message: n.message } : {}) };
}

/**
 * ⭐ Run an application, answering each question it asks with the next of
 * `answers` in turn; returns what was asked and everything said.
 *
 * ⚠ The prompt queue also carries each answered question's `prompt-dismissed`
 * frame and a refused answer's `prompt-validation-failed` re-ask: a dismissal
 * is skipped, and a refused answer FAILS here, naming the question and the
 * refusal — the prompt is cancelled first, so one wrong answer never leaves
 * a question open for the steps after it.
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
    let prompt = await s.awaitPrompt(20_000);
    while (promptNote(prompt).kind === 'prompt-dismissed') prompt = await s.awaitPrompt(20_000);
    const note = promptNote(prompt);
    if (note.kind === 'prompt-validation-failed') {
      s.cancelPrompt(prompt.promptId);
      await pending.catch(() => undefined);
      throw new Error(
        `'${line}': the answer to "${asked[asked.length - 1] ?? '?'}" was refused — ${note.message ?? '(no message)'}`,
      );
    }
    asked.push(labelOf(prompt));
    s.answerPrompt(prompt.promptId, answer);
  }
  // The last answer may be refused too: wait for its dismissal, or fail on the re-ask.
  for (;;) {
    const next = await Promise.race([
      s.awaitPrompt(2_000).catch(() => null),
      pending.then(() => null),
    ]);
    if (next === null) break;
    const note = promptNote(next);
    if (note.kind === 'prompt-dismissed') continue;
    s.cancelPrompt(next.promptId);
    await pending.catch(() => undefined);
    throw new Error(
      note.kind === 'prompt-validation-failed'
        ? `'${line}': the answer to "${asked[asked.length - 1] ?? '?'}" was refused — ${note.message ?? '(no message)'}`
        : `'${line}': asked one more question than answered — "${labelOf(next)}" (asked so far: ${asked.join(' | ')})`,
    );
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
let host: Session | undefined;
let iffy: Session | undefined;
/** W5's step 17: an applicant whose application is still waiting at the restart. */
let dee: Session | undefined;
/** Bea's *Market Street hands* application (step 11) — step 17 reads it back. */
let marketStreetApp = '';
/** The tannery's own number for the same filing (paths D7: each house numbers its own). */
let marketStreetTanneryApp = '';
/** Bea's *Shop hands* application (step 10). */
let shopHandsApp = '';
/** ⚠ Filled by W4's step 2: Iffy's guild application, and what the founder heard when it landed. */
const guildRun = { iffyApp: '', founderHeard: '' };
const esc = (t: string): string => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A session's name as a line names it (case-blind: a handle is lower-case). */
const named = (s: Session): string => `(?:${esc(s.handle)})`;
const record: string[] = [];
const note = (line: string): void => {
  record.push(line);
};

suite('hiring — an ad, an application (W2)', () => {
  beforeAll(async () => {
    founder = await Session.open('founder', { startLocation: MARKET, linked: { twitch: SHOW_OWNER_TWITCH } });
    shopkeeper = await Session.open(uniqueHandle('hire-shop'), { startLocation: MARKET, committees: [TESTBED] });
    bea = await Session.open(uniqueHandle('hire-bea'), { startLocation: MARKET });
    cal = await Session.open(uniqueHandle('hire-cal'), { startLocation: MARKET });
    // ⭐ They meet on the street: `house appoint <person>` names somebody
    // reachable or in your contacts, and by name only a person you know
    // (identity.md) — a stranger is "No such person." (drive finding 2).
    for (const s of [bea, cal]) expectOk(await s.cmd('introduce'));
  }, 300_000);

  afterAll(async () => {
    // Whatever is still waiting from this run is withdrawn, so a rerun's
    // one-application-per-ad check starts clean.
    // ⚠ Only over a line that is open: a closed one answers nothing for thirty
    // seconds each, the hook ran out, and the founder's window stayed open.
    for (const s of [bea, cal, dee]) if (s?.isOpen()) await s.cmd('job withdraw').catch(() => undefined);
    if (host?.isOpen()) await host.cmd('job quit').catch(() => undefined);
    for (const s of [founder, shopkeeper, bea, cal, host, iffy, dee]) if (s?.isOpen()) s.close();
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
    // A house named in several words is quoted, as every name with a space is.
    const legacy = await say(bea, 'job apply for hand at "the testbed chandlery"');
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
    // paths D7: the number is the house's own.
    expect(applied.text, applied.text).toMatch(/Your application \d+ to the testbed chandlery is filed\. The owner will read it\./);

    const mine = await say(bea, 'job application');
    expect(mine.text, mine.text).toMatch(
      /\d+ Shop hands — hand at the testbed chandlery: waiting; porter at the testbed chandlery: waiting/,
    );
    shopHandsApp = /(\d+) Shop hands — hand at the testbed chandlery: waiting/.exec(mine.text)?.[1] ?? '';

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
    // W3: and it is gone from the founder's `house applications` (the
    // tannery's hand is the founder's job) — absent, not merely unlisted.
    const list = await say(founder, 'house applications');
    expect(list.text, list.text).not.toMatch(new RegExp(` ${appNo!}\\. ${named(cal)} — `, 'i'));
    // paths D7: the number is the tannery's own — named with `at`.
    const read = await say(founder, `house application ${appNo!} at tannery`);
    expect(read.text, read.text).toContain('For: hand at the testbed tannery (withdrawn)');
    // Somebody who appoints for nothing: the transcript's empty line.
    const empty = await say(cal, 'house applications');
    expect(empty.text, empty.text).toContain('No applications are waiting for you.');
    note(`step 9: Cal applied through Market Street hands (application ${appNo!}) and withdrew; gone from the founder's list`);
  }, 120_000);

  it("step 11 [instant · staged] — *Market Street hands*: Bea applies for both shops' jobs; each owner sees and decides only their own", async () => {
    expect(shopHandsApp, 'step 10 sets the Shop hands application number').not.toBe('');
    const ads = await say(bea, 'job ads');
    const n = numberOf(ads.text, 'Market Street hands', 'the testbed chandlery');
    const applied = await applyWith(bea, `job apply ${n} --for runner --for hand`, ['Weekdays, mornings']);
    expect(applied.asked).toEqual(['Which days can you work?']);
    expectOk(applied.r);
    // ⭐ paths D7: one application to each house, each numbered by its own.
    const mine = await say(bea, 'job application');
    const app = /(\d+) Market Street hands — runner at the testbed chandlery: waiting/.exec(mine.text)?.[1];
    const tanneryApp = /(\d+) Market Street hands — hand at the testbed tannery: waiting/.exec(mine.text)?.[1];
    expect(app, mine.text).toBeDefined();
    expect(tanneryApp, mine.text).toBeDefined();
    marketStreetApp = app!;
    marketStreetTanneryApp = tanneryApp!;

    // ⭐ The shopkeeper: the chandlery's runner, and NOTHING of the tannery.
    const shopList = await say(shopkeeper, 'house applications');
    expect(shopList.text, shopList.text).toMatch(
      new RegExp(` ${app!}\\. ${named(bea)} — runner — waiting`, 'i'),
    );
    const shopRead = await say(shopkeeper, `house application ${app!} at chandlery`);
    expect(shopRead.text, shopRead.text).toMatch(new RegExp(`Application ${app!} — ${named(bea)}, through Market Street hands, `, 'i'));
    expect(shopRead.text, shopRead.text).toContain('For: runner at the testbed chandlery');
    expect(shopRead.text, shopRead.text).toContain('Which days can you work? Weekdays, mornings');
    expect(shopRead.text, shopRead.text).not.toContain('tannery');

    // ⭐ The founder: the tannery's hand, and NOTHING of the chandlery.
    const founderRead = await say(founder, `house application ${tanneryApp!} at tannery`);
    expect(founderRead.text, founderRead.text).toContain('For: hand at the testbed tannery');
    expect(founderRead.text, founderRead.text).not.toContain('chandlery');

    // Neither reads the other's: the founder cannot read *Shop hands*.
    // (A dirty world may give the founder's own houses an application of
    // that number too: then `at chandlery` names none of theirs.)
    const notYours = await say(founder, `house application ${shopHandsApp} at chandlery`);
    expect(['hiring-not-yours', 'hiring-no-such-house']).toContain(reasonOf(notYours.r));
    expect(notYours.text, notYours.text).not.toContain('For:');
    const cannotDecide = await say(founder, `house decline ${shopHandsApp} at chandlery`);
    expect(['hiring-not-yours', 'hiring-no-such-house']).toContain(reasonOf(cannotDecide.r));

    // Each decides its own: the founder declines the tannery's hand; the
    // chandlery's runner still waits on the shopkeeper.
    const declined = await say(founder, `house decline ${tanneryApp!} at tannery`);
    expectOk(declined.r);
    expect(declined.text, declined.text).toMatch(new RegExp(`Declined ${named(bea)} for hand at the testbed tannery\\.`, 'i'));
    const after = await say(bea, 'job application');
    expect(after.text, after.text).toContain(`${app!} Market Street hands — runner at the testbed chandlery: waiting`);
    expect(after.text, after.text).toContain(`${tanneryApp!} Market Street hands — hand at the testbed tannery: declined`);
    note(`step 11: application ${app!} — the shopkeeper read the runner only, the founder the hand only; the founder declined the hand`);
  }, 180_000);

  it('step 12 [instant · player] — the shopkeeper appoints one *Shop hands* job and declines the other with no note; Bea is told both', async () => {
    const appointed = await say(shopkeeper, `house appoint ${bea.handle} to hand at ${CHANDLERY}`);
    expectOk(appointed.r);
    expect(appointed.text, appointed.text).toMatch(
      new RegExp(`${named(bea)} is now hand at the testbed chandlery\\. Their application is closed\\.`, 'i'),
    );
    const toldHired = await bea.listen(800, { sinceDrain: true });
    expect(toldHired, toldHired).toContain("You've been appointed hand at the testbed chandlery.");

    const declined = await say(shopkeeper, `house decline ${shopHandsApp} at chandlery --for porter`);
    expectOk(declined.r);
    expect(declined.text, declined.text).toMatch(new RegExp(`Declined ${named(bea)} for porter at the testbed chandlery\\.`, 'i'));
    const toldDeclined = await bea.listen(800, { sinceDrain: true });
    expect(toldDeclined, toldDeclined).toContain('Your application through Shop hands was declined for porter at the testbed chandlery.');
    // ⚠ No note was written, so none is shown.
    expect(toldDeclined, toldDeclined).not.toContain('The note');

    const mine = await say(bea, 'job application');
    expect(mine.text, mine.text).toContain(
      `${shopHandsApp} Shop hands — hand at the testbed chandlery: appointed; porter at the testbed chandlery: declined`,
    );
    // Decided already: the shopkeeper's second decline is refused.
    const again = await say(shopkeeper, `house decline ${shopHandsApp} at chandlery`);
    expect(reasonOf(again.r)).toBe('hiring-decided');

    // ⭐ The guild's ad (saxonberg, W4) and the chandlery's share a title:
    // two ads titled *Moderators' Guild* are told apart by number and by
    // who posted each.
    const tie = await say(bea, "job apply moderators' guild");
    expect(reasonOf(tie.r)).toBe('hiring-ad-ambiguous');
    expect(tie.text, tie.text).toMatch(/\d+ Moderators' Guild — by the testbed chandlery/);
    expect(tie.text, tie.text).toMatch(/\d+ Moderators' Guild — by the Moderators' Guild/);
    note(`step 12: Bea appointed hand and declined porter on application ${shopHandsApp}, told both, no note; the title tie names both posters`);
  }, 180_000);

  it('step 13 [instant · player] — at the testbed hall (NPC-run), `job apply` hires on the spot, as today', async () => {
    host = await Session.open(uniqueHandle('hire-host'), { startLocation: HALL });
    const r = await say(host, 'job apply for host');
    expectOk(r.r);
    expect(r.text, r.text).toMatch(/You are taken on as host at .+\. `clock on` when you're ready to start/);
    note('step 13: hired on the spot at the testbed hall');
  }, 120_000);

  it('step 16 [instant · player] — `help job` and the `job apply` help describe ads, reviewed hiring and guild-hired seats', async () => {
    const job = await say(bea, 'help job', 1_000);
    expect(job.text, job.text).toMatch(/job ads/);
    expect(job.text, job.text).toMatch(/review/);
    expect(job.text, job.text).toMatch(/members of a guild/);
    // ⚠ There is no `help job apply`: `help <verb>` is one word, and the
    // `job apply` help is its section of `help job` (under Subcommands).
    const at = job.text.indexOf('Apply through an ad —');
    expect(at, job.text).toBeGreaterThanOrEqual(0);
    const apply = { text: job.text.slice(at) };
    expect(apply.text, job.text).toMatch(/^Apply through an ad — `?job apply/);
    expect(apply.text, apply.text).toMatch(/Every employer run by a person \**reviews/);
    expect(apply.text, apply.text).toMatch(/A seat that \**hires members of a guild/);
    // ⚠ The old promise is gone: a person-run house does not hire on the spot.
    for (const t of [job.text, apply.text]) {
      expect(t, t).not.toMatch(/Nobody sizes you up/);
      expect(t, t).not.toMatch(/could also pass you over/);
    }
    // G9: one clause — a house with no premises clocks on from anywhere.
    const clock = await say(bea, 'help clock', 1_000);
    expect(clock.text, clock.text).toMatch(/unless it has no premises at all, when you clock on from anywhere/);
    note('step 16: the help describes ads, reviewed hiring and guild-hired seats; `help clock` says a house with no premises clocks on anywhere');
  }, 60_000);

  /**
   * ⭐ **Iffy joins the guild** (steps 1–9, in order — W3's 3, 5, 8 and
   * W4's 1, 2, 4, 6, 7; step 9 is the staged shop's, above). The rows:
   * `GUILD`, its ad, the constable's `requires.member` (saxonberg +
   * platform, W4). Step 2 fills `guildRun` — `iffyApp` (Iffy's application
   * number) and `founderHeard` (what the founder, signed in, heard when it
   * landed). Written, not run.
   */
  suite('hiring — Iffy joins the guild (steps 1–8), and a waged seat pays her (14, 15)', () => {
    beforeAll(async () => {
      iffy ??= await Session.open(uniqueHandle('hire-iffy'), { startLocation: MARKET });
      // The founder appoints her by name, and she mutes Cal by his (step 7),
      // so they meet here (see the outer beforeAll).
      for (const s of [iffy, cal]) expectOk(await s.cmd('introduce'));
    }, 120_000);

    it("step 1 [instant · player] — `job ads` lists the guild's ad (numbered, by the guild) and the constable seat as *hires members of the Moderators' Guild*; `job ad` shows the job, who reviews it and the questions", async () => {
      const ads = await say(iffy!, 'job ads');
      expect(ads.text, ads.text).toContain('Ads you can apply to from here:');
      expect(ads.text, ads.text).toMatch(/\d+ Moderators' Guild — by the Moderators' Guild: member/);
      expect(ads.text, ads.text).toContain('Openings:');
      expect(ads.text, ads.text).toContain("constable — the Constabulary: hires members of the Moderators' Guild");
      // ⭐ The legislature's floor deputies (standing W4, D42) hire from the
      // guild too; unpaid, so no pay phrase.
      expect(ads.text, ads.text).toContain("floor-deputy — the Sergeant at Arms: hires members of the Moderators' Guild");
      expect(ads.text, ads.text).not.toContain('show-moderator');
      const n = numberOf(ads.text, "Moderators' Guild", "the Moderators' Guild");

      const ad = await say(iffy!, `job ad ${n}`);
      expect(ad.text, ad.text).toContain("Moderators' Guild — posted by the Moderators' Guild");
      expect(ad.text, ad.text).toContain(
        "Moderators keep conversations usable; they report, they don't punish — a constable acts on reports.",
      );
      expect(ad.text, ad.text).toContain(
        "Members are hired from the guild's roster by the bodies that need moderators. The roles you're assigned to pay; the rate is agreed when you're hired.",
      );
      expect(ad.text, ad.text).toContain('Job: member — reviewed by the Guild Master.');
      expect(ad.text, ad.text).toContain('Questions: 6, plus 1 optional.');
      note(`step 1: the guild's ad is #${n} for Iffy; the constable and floor-deputy seats hire members of the guild`);
    }, 120_000);

    it("step 2 [instant · player] — Iffy `job apply`s, picks constable and the Post, answers each question once; told *Your application <n> to the Moderators' Guild is filed*", async () => {
      const ads = await say(iffy!, 'job ads');
      const n = numberOf(ads.text, "Moderators' Guild", "the Moderators' Guild");
      await founder.drainProse();
      const applied = await applyWith(iffy!, `job apply ${n}`, IFFY_ANSWERS);
      // ⭐ Each question once, in § 25c's order (B2: the words asked).
      expect(applied.asked).toEqual([...GUILD_ASKS]);
      expectOk(applied.r);
      expect(applied.text, applied.text).toContain("Applying for: member (the Moderators' Guild).");
      // The transcript's line (paths D7): the number is the guild's own.
      expect(applied.text, applied.text).toMatch(/Your application \d+ to the Moderators' Guild is filed\. The Guild Master will read it\./);
      const mine = await say(iffy!, 'job application');
      guildRun.iffyApp =
        /(\d+) Moderators' Guild — member at the Moderators' Guild: waiting/.exec(mine.text)?.[1] ?? '';
      expect(guildRun.iffyApp, mine.text).not.toBe('');
      // The founder, signed in, was told as it landed (step 3 asserts it).
      guildRun.founderHeard = squash(await founder.listen(1_000, { sinceDrain: true }));
      note(`step 2: Iffy applied through the guild's ad — application ${guildRun.iffyApp}`);
    }, 180_000);

    it("step 3 [instant · player] — the founder, online, was told at once; `house applications` lists it; `house application <#>` shows Iffy's answers and interests", async () => {
      const { iffyApp, founderHeard } = guildRun;
      expect(iffyApp, 'W4 step 2 sets the application number').not.toBe('');
      expect(founderHeard, founderHeard).toMatch(
        new RegExp(`${named(iffy!)} applied through Moderators' Guild: member\\. \\(\`house application ${iffyApp} at moderators\`\\)`, 'i'),
      );
      const list = await say(founder, 'house applications');
      expect(list.text, list.text).toContain('Applications waiting for you:');
      expect(list.text, list.text).toMatch(
        new RegExp(` ${iffyApp}\\. ${named(iffy!)} — member — waiting`, 'i'),
      );
      const read = await say(founder, `house application ${iffyApp} at moderators`);
      expect(read.text, read.text).toMatch(new RegExp(`Application ${iffyApp} — ${named(iffy!)}, through Moderators' Guild, `, 'i'));
      expect(read.text, read.text).toContain("For: member at the Moderators' Guild");
      // The stated interests, as the record keeps them (B2: the TEXT).
      expect(read.text, read.text).toContain('What would you like to do? constable, the Post');
      expect(read.text, read.text).toContain('Have you moderated anywhere before?');
      // Step 11's clause: the shopkeeper cannot read the guild application.
      const notYours = await say(shopkeeper, `house application ${iffyApp} at moderators`);
      expect(['hiring-not-yours', 'hiring-no-such-house']).toContain(reasonOf(notYours.r));
      note(`step 3: the founder heard application ${iffyApp} at once; listed; read with Iffy's interests; the shopkeeper refused`);
    }, 120_000);

    it('step 4 [instant · player] — Iffy applies again while waiting: refused, pointing at `job application`; the constable seat points to the guild', async () => {
      const ads = await say(iffy!, 'job ads');
      const n = numberOf(ads.text, "Moderators' Guild", "the Moderators' Guild");
      const again = await say(iffy!, `job apply ${n}`);
      expect(reasonOf(again.r)).toBe('hiring-already-applied');
      expect(again.text, again.text).toContain("You've already applied through Moderators' Guild — `job application` shows it.");

      const seat = await say(iffy!, `job apply for constable at ${CONSTABULARY}`);
      expect(reasonOf(seat.r)).toBe('hiring-through-guild');
      expect(seat.text, seat.text).toContain(
        "Constable at the Constabulary hires members of the Moderators' Guild; the rate is agreed when you're hired — apply to join: Moderators' Guild (`job ads` shows its number).",
      );
      note("step 4: a second application refused; the constable seat points to the guild");
    }, 120_000);

    it("step 5 [instant · player] — the founder admits Iffy as `member`: Iffy told at once; the application reads *appointed*", async () => {
      const { iffyApp } = guildRun;
      // The transcript's words: the guild named by its key, not its path.
      expect(iffyApp, 'step 2 sets the application number').not.toBe('');
      const admitted = await say(founder, `house appoint ${iffy!.handle} to member at moderators`);
      expectOk(admitted.r);
      expect(admitted.text, admitted.text).toMatch(
        new RegExp(`${named(iffy!)} is now a member of the Moderators' Guild\\. Their application is closed\\.`, 'i'),
      );
      const told = await iffy!.listen(800, { sinceDrain: true });
      expect(told, told).toContain("You've been admitted to the Moderators' Guild.");
      const mine = await say(iffy!, 'job application');
      expect(mine.text, mine.text).toContain(`${iffyApp} Moderators' Guild — member at the Moderators' Guild: appointed`);
      // It has left the founder's list.
      const list = await say(founder, 'house applications');
      expect(list.text, list.text).not.toMatch(new RegExp(` ${iffyApp}\\. ${named(iffy!)} — `, 'i'));
      // ⭐ Admission hires nowhere: Iffy holds no other seat — the
      // Constabulary's chart (the founder is its High Constable) has no Iffy.
      const chart = await say(founder, `house roster at ${CONSTABULARY}`);
      expect(chart.text, chart.text).toContain('The chart at the Constabulary:');
      expect(chart.text, chart.text).not.toMatch(new RegExp(named(iffy!), 'i'));
      note(`step 5: Iffy admitted on application ${iffyApp}, told at once, the application appointed; no other seat`);
    }, 120_000);

    it("step 6 [instant · player] — `house roster at` the guild shows Iffy with *wants: constable, the Post*; Bea is refused it", async () => {
      const roster = await say(founder, 'house roster at moderators');
      expectOk(roster.r);
      // ⚠ A dirty world keeps earlier runs' members: the count is read, not fixed.
      expect(roster.text, roster.text).toMatch(/The Moderators' Guild — \d+ members?/);
      expect(roster.text, roster.text).toMatch(
        new RegExp(`${named(iffy!)} since today wants: constable, the Post`, 'i'),
      );
      // Bea is neither a member nor an employer's authority.
      const refusedRoster = await say(bea, 'house roster at moderators');
      expect(reasonOf(refusedRoster.r)).toBe('hiring-roster-closed');
      expect(refusedRoster.text, refusedRoster.text).toContain("You can't read the roster of the Moderators' Guild.");
      expect(refusedRoster.text, refusedRoster.text).not.toMatch(new RegExp(named(iffy!), 'i'));
      note("step 6: the roster shows Iffy's wants; Bea refused");
    }, 120_000);

    it("step 7 [instant · player] — the founder appoints Iffy constable; Iffy is told; Iffy can `mod mute` (the seat's grant works)", async () => {
      const appointed = await say(founder, `house appoint ${iffy!.handle} to constable at ${CONSTABULARY}`);
      expectOk(appointed.r);
      expect(appointed.text, appointed.text).toMatch(new RegExp(`${named(iffy!)} is now constable at the Constabulary\\.`, 'i'));
      const told = await iffy!.listen(800, { sinceDrain: true });
      expect(told, told).toContain("You've been appointed constable at the Constabulary; the rate is agreed when you're hired.");

      // The seat's grant: a constable mutes in the realm (then lifts it).
      const mute = await say(iffy!, `mod mute ${cal.handle} --realm --for 10m`);
      expectOk(mute.r);
      expect(mute.text, mute.text).toMatch(/a constable muted someone in the realm uncited for 10 minutes/);
      const entry = /Entry (\d+):/.exec(mute.text)?.[1];
      expect(entry, mute.text).toBeDefined();
      expect(reasonOf((await say(cal, 'say am I muted?')).r)).toBe('moderation-muted');
      expectOk(await founder.cmd(`mod mute --entry ${entry!} --lift`));
      note(`step 7: Iffy appointed constable, told, and muted Cal (entry ${entry!}, lifted)`);
    }, 120_000);

    it('step 8 [instant · player] — Bea applies to the guild; declined with a note while signed out; counted at sign-in and read in `messages`; not a member, so not a constable', async () => {
      const ads = await say(bea, 'job ads');
      const n = numberOf(ads.text, "Moderators' Guild", "the Moderators' Guild");
      // ⚠ The questions are W4's ad (moderation-slate § 25c); one answer each.
      const applied = await applyWith(bea, `job apply ${n}`, [
        'constable',
        'nowhere yet',
        'to help',
        'ask them to take it somewhere quieter',
        'no',
        'yes',
        '',
      ]);
      expectOk(applied.r);
      expect(applied.text, applied.text).toContain("to the Moderators' Guild is filed.");
      const list = await say(founder, 'house applications');
      const app = new RegExp(` (\\d+)\\. ${named(bea)} — member`, 'i').exec(list.text)?.[1];
      expect(app, list.text).toBeDefined();

      // Bea signs out; the founder declines with the transcript's note.
      const handle = bea.handle;
      await bea.signOut();
      const declined = await say(
        founder,
        `house decline ${app!} at moderators --note "Come back when you've moderated somewhere for a few months."`,
      );
      expectOk(declined.r);
      expect(declined.text, declined.text).toMatch(new RegExp(`Declined ${named({ handle } as Session)} for member at the Moderators' Guild\\.`, 'i'));

      // At sign-in: one new notification. It is a message from the guild, the
      // note in it; read, no later sign-in counts it.
      bea = await Session.open(handle, { startLocation: MARKET });
      const atDoor = await atTheDoor(bea);
      expect(atDoor, atDoor).toMatch(/1 new notification on your (phone|line): Messages 1\. \(`notifications`\)/);
      const inbox = (await say(bea, 'messages')).text;
      expect(inbox, inbox).toContain('Messages — 1 unread');
      expect(inbox, inbox).toMatch(/1 ● The Moderators' Guild · \dm Your application through Moderators' Guild was declined for member/);
      const read = (await say(bea, 'messages read 1')).text;
      expect(read, read).toContain(
        "Your application through Moderators' Guild was declined for member at the Moderators' Guild. The note: \"Come back when you've moderated somewhere for a few months.\"",
      );
      await bea.signOut();
      bea = await Session.open(handle, { startLocation: MARKET });
      const again = await atTheDoor(bea);
      expect(again, again).not.toContain('new notification');

      // Not a member: the constable seat refuses her, in the transcript's words.
      const constable = await say(founder, `house appoint ${handle} to constable at ${CONSTABULARY}`);
      expect(reasonOf(constable.r)).toBe('hiring-not-member');
      expect(constable.text, constable.text).toMatch(
        new RegExp(`${named({ handle } as Session)} can't be constable at the Constabulary: it hires members of the Moderators' Guild\\.`, 'i'),
      );
      note(`step 8: Bea's application ${app!} declined with a note while signed out; counted at sign-in, read among her messages; refused the constable seat`);
    }, 240_000);

    it("step 14 [instant · player] — the founder appropriates 500z to the testbed newsroom; the Office of the Prime Minister's release records it", async () => {
      const held = (t: string): number => Number(/holds: (\d+)/.exec(t)?.[1] ?? NaN);
      const advanced = (t: string): number => Number(/opening advances outstanding: (\d+)/.exec(t)?.[1] ?? NaN);
      const book0 = (await say(founder, 'treasury')).text;
      const appropriated = await say(founder, `treasury appropriate 500 to ${NEWSROOM}`);
      expectOk(appropriated.r);
      expect(appropriated.text, appropriated.text).toContain(
        'The Treasury appropriates 500 zorkmids to the testbed newsroom. The supply is unchanged.',
      );
      // ⭐ D12: the company had no account; the appropriation opened it by
      // the shipped door. G5: the opening advance may land beside the leg,
      // so the treasury falls by the 500 plus whatever it advanced.
      const book1 = (await say(founder, 'treasury')).text;
      expect(held(book0) - held(book1), `${book0}\n${book1}`).toBe(500 + (advanced(book1) - advanced(book0)));

      // The public record: the Office publishes the law, the conflict declared.
      await founder.cmd(`house appoint me to communications-director at ${EXECUTIVE}`);
      expectOk(await founder.cmd(`press post "${FOUNDING_HEADLINE}" --as ${EXECUTIVE} --body "${FOUNDING_BODY}"`));
      const room = (await (await fetch(`${SERVER_URL()}/api/press/releases`)).json()) as Array<{
        headline: string;
        body: string;
        publisher: string;
      }>;
      const release = room.find((r) => r.headline === FOUNDING_HEADLINE);
      expect(release, JSON.stringify(room.map((r) => r.headline))).toBeDefined();
      expect(release!.publisher).toBe(EXECUTIVE);
      expect(release!.body).toContain('enacted by the founder');
      expect(release!.body).toContain("open to the first legislature's review");
      note('step 14: 500z appropriated to the testbed newsroom (its account opened at the act); the founding release is in the press room');
    }, 120_000);

    it("step 15 [short · player] — the founder admits Iffy to the Criers' Guild and appoints her crier at the newsroom; she clocks on from the market; two hours pass; `clock off` pays about 2z", async () => {
      // ⭐ Members only: refused before she is one, in the transcript's words.
      const early = await say(founder, `house appoint ${iffy!.handle} to crier at ${NEWSROOM}`);
      expect(reasonOf(early.r)).toBe('hiring-not-member');
      expectOk((await say(founder, `house appoint ${iffy!.handle} to member at ${CRIERS}`)).r);
      const appointed = await say(founder, `house appoint ${iffy!.handle} to crier at ${NEWSROOM}`);
      expectOk(appointed.r);
      expect(appointed.text, appointed.text).toMatch(
        new RegExp(`${named(iffy!)} is now crier at the testbed newsroom\\.`, 'i'),
      );
      const told = await iffy!.listen(800, { sinceDrain: true });
      expect(told, told).toContain("You've been appointed crier at the testbed newsroom.");

      // Iffy's balance, read at a Goodkin branch (`bank` banks where you stand).
      const handle = iffy!.handle;
      let opened = false;
      const balance = async (): Promise<number> => {
        if (iffy?.isOpen()) await iffy.signOut();
        iffy = await Session.open(handle, { startLocation: BANK_HALL });
        // ⚠ A player's wage is paid into their OWN account at the employer's
        // bank, which they open themselves (banking.md — never signed up for
        // them); the company banks at Goodkin, and this is a Goodkin branch.
        if (!opened) {
          await say(iffy, 'bank open');
          opened = true;
        }
        const said = (await say(iffy, 'bank')).text;
        // ⚠ #215: a balance reads in hundredths (`2.01 zorkmids`) since the
        // ledger counts them — read it whole or decimal, return hundredths.
        const held = /Your balance is (\d+(?:\.\d+)?) zorkmids?/.exec(said)?.[1];
        expect(held, said).toBeDefined();
        return Math.round(Number(held) * 100);
      };
      const before = await balance();

      // ⭐ No premises: Iffy clocks on from the market, naming the house
      // (she holds other seats — the guilds' and the Constabulary's).
      await iffy!.signOut();
      iffy = await Session.open(handle, { startLocation: MARKET });
      const on = await say(iffy, `clock on at newsroom`);
      expectOk(on.r);
      expect(on.text, on.text).toContain('You clock on at the testbed newsroom. 1 zorkmid a game-hour.');
      // Two game-hours, Iffy connected throughout (signing out ends the shift).
      await advanceWorldClock('2 hours');
      expect(iffy.isOpen()).toBe(true);
      const off = await say(iffy, `clock off at newsroom`);
      expectOk(off.r);
      expect(off.text, off.text).toContain('You clock off at the testbed newsroom. The wage settles to your account');
      const after = await balance();
      // About 2z (200 hundredths): the rate times the game-hours stood (the
      // clock may run a little past two).
      expect(after - before, `before ${before}, after ${after} (hundredths)`).toBeGreaterThanOrEqual(200);
      expect(after - before, `before ${before}, after ${after} (hundredths)`).toBeLessThanOrEqual(300);
      await iffy.signOut();
      iffy = await Session.open(handle, { startLocation: MARKET });
      note(`step 15: Iffy admitted to the Criers' Guild, appointed crier, clocked on from the market, paid ${((after - before) / 100).toFixed(2)}z for two game-hours`);
    }, 240_000);

    /**
     * ⭐ The hours stood are paid when the job ends (sweep-2 D206; owner,
     * 2026-12-28: *"yes pay them for the hours"*). At the newsroom, which step
     * 14 funded; Iffy is appointed again after each, for the steps that follow.
     */
    it('sweep-2 step 14 [short · player] — quit mid-shift, then dismissed mid-shift: each pays the two hours stood, once, and says so', async () => {
      const handle = iffy!.handle;
      const at = async (startLocation: string): Promise<Session> => {
        // Out of the world before the next sign-in: `close()` only sends the word, and a sign-in that
        // reaches the server first is moved to the market and then saved out of the world at the bank.
        if (iffy?.isOpen()) await iffy.signOut();
        iffy = await Session.open(handle, { startLocation });
        return iffy;
      };
      const balance = async (): Promise<number> => {
        const said = (await say(await at(BANK_HALL), 'bank')).text;
        const held = /Your balance is (\d+(?:\.\d+)?) zorkmids?/.exec(said)?.[1];
        expect(held, said).toBeDefined();
        return Math.round(Number(held) * 100);
      };
      const PAID = 'You clock off at the testbed newsroom. The wage settles to your account';
      let before = await balance();
      const paid: string[] = [];
      for (const way of ['quit', 'dismissed'] as const) {
        await at(MARKET);
        expectOk((await say(iffy!, 'clock on at newsroom')).r);
        await advanceWorldClock('2 hours');
        if (way === 'quit') {
          const quit = await say(iffy!, 'job quit newsroom');
          expectOk(quit.r);
          expect(quit.text, quit.text).toContain(PAID);
          expect(quit.text, quit.text).toContain('You quit the testbed newsroom.');
        } else {
          const gone = await say(founder, `house dismiss ${handle} at ${NEWSROOM}`);
          expect(gone.text, gone.text).toMatch(/is off the books, and paid up to now\./);
          const told = await iffy!.listen(800, { sinceDrain: true });
          expect(told, told).toContain(PAID);
        }
        // Off the books, and nothing left on the clock to be paid again.
        expect(reasonOf((await say(iffy!, 'clock off at newsroom')).r)).not.toBeNull();
        const after = await balance();
        expect(after - before, `${way}: before ${before}, after ${after} (hundredths)`).toBeGreaterThanOrEqual(200);
        expect(after - before, `${way}: before ${before}, after ${after} (hundredths)`).toBeLessThanOrEqual(300);
        paid.push(`${way} ${((after - before) / 100).toFixed(2)}z`);
        before = after;
        await at(MARKET); // where the founder stands
        const appointed = await say(founder, `house appoint ${handle} to crier at ${NEWSROOM}`);
        if (appointed.r.status !== 'ok') {
          // Who could see whom: "No such person" of somebody just signed in beside them.
          const seen = `founder: ${(await say(founder, 'look')).text}\n${handle}: ${(await say(iffy!, 'look')).text}`;
          expect(appointed.r.status, `after the ${way}: ${appointed.text}\n${seen}`).toBe('ok');
        }
      }
      note(`sweep-2 step 14: two hours stood, then ${paid.join(', ')}`);
    }, 300_000);
  });
  /**
   * ⭐ **Step 17 — a restart** (*staged*). Set up first, so every kind of
   * fact is standing when the world stops: a waiting application with its
   * answers (Dee, to the guild), a waiting sign-in notice (Dee files while
   * the founder is signed out), a decided job with a note not yet told
   * (the shopkeeper declines Bea's runner while she is signed out). Then
   * everything reads back: those, Bea's decided jobs, Iffy's membership and
   * her two appointments.
   */
  suite('hiring — a restart (step 17)', () => {
    it('step 17 [staged] — restart the world; applications, answers, interests, ticked and decided jobs, notes, membership, appointments and waiting notices all read back', async () => {
      expect(marketStreetApp, 'step 11 sets it').not.toBe('');
      expect(guildRun.iffyApp, 'step 2 sets it').not.toBe('');
      const deeHandle = uniqueHandle('hire-dee');
      dee = await Session.open(deeHandle, { startLocation: MARKET });

      // The founder signs out; Dee applies to the guild — owed a sign-in count.
      await founder.signOut();
      const ads = await say(dee, 'job ads');
      const n = numberOf(ads.text, "Moderators' Guild", "the Moderators' Guild");
      const applied = await applyWith(dee, `job apply ${n}`, [
        'the floor',
        'a forum, a year',
        'the regulars deserve a quiet room',
        'mute the louder one and ask both what happened',
        'no',
        'yes',
        'dee on Twitch',
      ]);
      expectOk(applied.r);
      const deeApp = /(\d+) Moderators' Guild — member at the Moderators' Guild: waiting/.exec(
        (await say(dee, 'job application')).text,
      )?.[1];
      expect(deeApp).toBeDefined();

      // Bea signs out; the shopkeeper declines her runner with a note.
      const beaHandle = bea.handle;
      await bea.signOut();
      const declined = await say(shopkeeper, `house decline ${marketStreetApp} at chandlery --note "We filled the mornings."`);
      expectOk(declined.r);

      const iffyHandle = iffy!.handle;
      for (const s of [shopkeeper, cal, dee, iffy, host]) if (s?.isOpen()) s.close();
      const stop = await restartWorld();
      expect(stop?.killed ?? false, 'the shutdown save was not cut short').toBe(false);

      // The founder: the count line at sign-in; Dee's application whole.
      founder = await Session.open('founder', { startLocation: MARKET, linked: { twitch: SHOW_OWNER_TWITCH } });
      const atDoor = await atTheDoor(founder);
      expect(atDoor, atDoor).toMatch(/\d+ applications? (is|are) waiting for you\. \(`house applications`\)/);
      const read = await say(founder, `house application ${deeApp!} at moderators`);
      expect(read.text, read.text).toContain("For: member at the Moderators' Guild");
      expect(read.text, read.text).toContain('What would you like to do? the floor');
      expect(read.text, read.text).toContain('Why do you want to? the regulars deserve a quiet room');
      expect(read.text, read.text).toContain('dee on Twitch');

      // Bea: the decline and its note among her messages, unread across the
      // restart; every decided job as it was.
      bea = await Session.open(beaHandle, { startLocation: MARKET });
      const beaDoor = await atTheDoor(bea);
      expect(beaDoor, beaDoor).toMatch(/1 new notification on your (phone|line): Messages 1\./);
      expect((await say(bea, 'messages')).text).toContain(
        'Your application through Market Street hands was declined for runner at the testbed chandlery. The note: "We filled the mornings."',
      );
      const beaMine = await say(bea, 'job application');
      expect(beaMine.text, beaMine.text).toContain(
        `${shopHandsApp} Shop hands — hand at the testbed chandlery: appointed; porter at the testbed chandlery: declined`,
      );
      expect(beaMine.text, beaMine.text).toContain(
        `${marketStreetApp} Market Street hands — runner at the testbed chandlery: declined — "We filled the mornings."`,
      );
      expect(beaMine.text, beaMine.text).toContain(
        `${marketStreetTanneryApp} Market Street hands — hand at the testbed tannery: declined`,
      );
      expect(beaMine.text, beaMine.text).toContain("Moderators' Guild — member at the Moderators' Guild: declined");

      // Iffy: still a member, with her stated interests; both appointments hold.
      iffy = await Session.open(iffyHandle, { startLocation: MARKET });
      const iffyMine = await say(iffy, 'job application');
      expect(iffyMine.text, iffyMine.text).toContain(
        `${guildRun.iffyApp} Moderators' Guild — member at the Moderators' Guild: appointed`,
      );
      const roster = await say(founder, 'house roster at moderators');
      expect(roster.text, roster.text).toMatch(new RegExp(`${named(iffy)} since .+? wants: constable, the Post`, 'i'));
      const constables = await say(founder, `house roster at ${CONSTABULARY}`);
      expect(constables.text, constables.text).toMatch(new RegExp(named(iffy), 'i'));
      const newsroom = await say(founder, `house roster at ${NEWSROOM}`);
      expect(newsroom.text, newsroom.text).toMatch(new RegExp(named(iffy), 'i'));
      // The crier's seat still clocks on, from anywhere.
      const on = await say(iffy, `clock on at newsroom`);
      expect(on.text, on.text).toContain('You clock on at the testbed newsroom.');
      expectOk(await iffy.cmd(`clock off at newsroom`));
      note(`step 17: after a restart — Dee's application ${deeApp!} with its answers, the founder's waiting count, Bea's decided jobs and her note, Iffy's membership and both seats all read back`);
    }, 2_400_000); // stop (a shutdown save takes 170–205 s; WIRE_STOP_GRACE) + a cold boot (867–1,620 s under load)
  });

  /**
   * ⭐ **The front page's hiring block** (W6 — D15, D16). Step 18 reads the
   * staged anonymous route (`/auth/test-front` — the real route's own
   * fan-out, no memo) signed out: the guild's box with its member count and
   * *membership is unpaid*, every employer with *filled of total* and pay,
   * and no participant's name, answer or
   * note anywhere in it. Step 19 is the session half of the link — `job ad
   * <path>` signed in, from anywhere — and the staged Lamplighters' Guild
   * (full, its ad closed) has no box. The round trip through sign-in is the
   * walk's (`e2e/tests/hiring-walk.spec.ts`). ⚠ Written, NOT run in W6.
   */
  suite('hiring — the front page (steps 18, 19)', () => {
    /** The staged route's hiring slice, anonymous. */
    async function frontHiring(): Promise<{ text: string; hiring: FrontHiringBody | undefined }> {
      const res = await fetch(`${SERVER_URL()}/auth/test-front?now=${Date.now()}`);
      expect(res.status, 'GET /auth/test-front').toBe(200);
      expect(res.headers.get('set-cookie'), 'the front page sets no cookie').toBeNull();
      const hiring = (JSON.parse(await res.text()) as { hiring?: FrontHiringBody }).hiring;
      // Only the hiring slice: the masthead names the founder by design.
      return { text: JSON.stringify(hiring ?? null), hiring };
    }

    it("step 18 [instant · player] — signed out, Make's block: the guild, its members, every employer with filled of total and pay; no participant's name", async () => {
      const { text, hiring } = await frontHiring();
      expect(hiring, text).toBeDefined();
      const guild = hiring!.guilds.find((g) => g.name === "the Moderators' Guild");
      expect(guild, text).toBeDefined();
      expect(guild!.description).toBe('a private guild');
      // Iffy at least — every member counts, signed in or not (D7).
      expect(guild!.members).toBeGreaterThanOrEqual(1);
      expect(guild!.paid).toBe(false);
      expect(guild!.ad).toBe('/world/saxonberg/ads/moderators-guild');
      const constabulary = guild!.employers.find((e) => e.name === 'the Constabulary');
      expect(constabulary, text).toMatchObject({ seat: 'constable', of: 5, paid: true, line: 'keeps the peace' });
      expect(constabulary!.filled).toBeGreaterThanOrEqual(1);
      // ⭐ The Post's moderators and the Sergeant's floor deputies hire from
      // it too (standing W4, D42); the show's company no longer does.
      expect(guild!.employers.find((e) => e.name === 'the Saxonberg Post'), text).toMatchObject({ seat: 'moderator', of: 2, paid: true, line: 'keeps the channels' });
      expect(guild!.employers.find((e) => e.name === 'the Sergeant at Arms'), text).toMatchObject({
        seat: 'floor-deputy',
        of: 3,
        // A negotiated seat pays (front-page D19/D57): the rate is agreed on hire.
        paid: true,
        line: 'keeps order on the floor',
      });
      expect(guild!.employers.some((e) => e.name === "Pantera's Box Studios"), text).toBe(false);
      // ⭐ The anonymous read carries no participant: no handle, no answer, no note.
      for (const word of [
        founder.handle,
        shopkeeper.handle,
        bea.handle,
        cal.handle,
        iffy?.handle,
        dee?.handle,
        ...IFFY_ANSWERS.filter((a) => a.length > 3),
        'We filled the mornings.',
        'dee on Twitch',
      ]) {
        if (word) expect(text.toLowerCase(), `the front page names ${word}`).not.toContain(word.toLowerCase());
      }
      note(`step 18: the front page shows the guild (${guild!.members} members, membership unpaid), the Constabulary ${constabulary!.filled} of 5, the Post and the Sergeant at Arms (paid, rate agreed on hire), Shop hands under ALSO HIRING; no participant named`);
    }, 120_000);

    it("step 19 [instant · player] — the link's session half: `job ad <path>` signed in, from anywhere; a path naming nothing refused; the full guild's box absent", async () => {
      // The front page's link sends `job ad <path>` (G15).
      const reader = bea.isOpen() ? bea : founder;
      const ad = await say(reader, 'job ad /world/saxonberg/ads/moderators-guild');
      expectOk(ad.r);
      expect(ad.text, ad.text).toContain("Moderators' Guild — posted by the Moderators' Guild");
      // ⭐ From anywhere: the Lamplighters' ad is on nobody's board (its one
      // seat is full), yet its path still reads.
      const closed = await say(reader, 'job ad /world/terminus/ads/testbed/lamplighters-guild');
      expectOk(closed.r);
      expect(closed.text, closed.text).toContain("Lamplighters' Guild — posted by the Lamplighters' Guild");
      const none = await say(reader, 'job ad /world/terminus/ads/no-such-ad');
      expect(reasonOf(none.r), none.text).toBe('hiring-no-such-ad');
      expect(none.text, none.text).toContain("There is no ad '/world/terminus/ads/no-such-ad' you can apply to from here");
      // Reading is not applying: the path does not apply from off the board.
      const apply = await say(reader, 'job apply /world/terminus/ads/testbed/lamplighters-guild');
      expect(reasonOf(apply.r), apply.text).toBe('hiring-no-such-ad');

      const { text, hiring } = await frontHiring();
      expect(hiring!.guilds.map((g) => g.name), text).not.toContain("the Lamplighters' Guild");
      expect(text, 'a closed ad is listed nowhere').not.toContain('/world/terminus/ads/testbed/lamplighters-guild');
      note("step 19: `job ad <path>` read the guild's ad and the closed Lamplighters' ad by path; a path naming nothing refused, and no apply off the board; the full Lamplighters' Guild has no box");
    }, 120_000);
  });
});

/**
 * ⭐ **Work and money, kept** (sweep-2 W9) — the two of that build's own steps
 * that want a house and a bank of the reference world: its step 14 (#392) and
 * its step 23. The rest are `sweep-2.dirty`'s.
 */
suite('sweep 2, W9 — a hand who has gone, and a bank that stands up late', () => {
  let giver: Session;
  let payee: Session;
  const giverName = uniqueHandle('s2-giver');
  const payeeName = uniqueHandle('s2-payee');
  const DYEHOUSE = '/world/terminus/city/wharfside/dyehouse';

  afterAll(() => {
    for (const s of [giver, payee]) s?.close();
  });

  /** What an account holds, as its owner reads it at the counter. */
  async function balance(s: Session): Promise<number> {
    const text = (await say(s, 'bank balance')).text;
    const m = /balance is (-?\d+(?:\.\d+)?)/i.exec(text);
    if (!m) throw new Error(`bank balance said ${JSON.stringify(text)}`);
    return Number(m[1]);
  }

  it('step 14 [short] — a dismissed hand leaves the room, and is dealt no house card at the next hour pass (#392)', async () => {
    const dyer = `${DYEHOUSE}/agent/dyer`;
    await advanceToHour(9);
    const pm = await Session.open('founder', { startLocation: `${DYEHOUSE}/place/floor`, wizard: true });
    try {
      await say(pm, `goto ${DYEHOUSE}/place/floor`, 1_500);
      await advanceWorldClock('1 hour');
      // The positive half: she buys for the dyehouse, so she carries its card.
      expect(await dealt(dyer), 'the dyer was dealt her card').toBe(true);
      const HER = /hands are blue to the wrist/;
      const before = await say(pm, 'look dyer');
      expect(before.text, 'she is at the vats').toMatch(HER);
      // The house can pay her, so the line about her pay is true (D206).
      expectOk((await say(pm, `treasury appropriate 500 to ${DYEHOUSE}/idea/outfit`)).r);
      // She sees to her own body between beats and may be out of the room when she is named: wait for her.
      let gone = await say(pm, `house dismiss dyer at ${DYEHOUSE}/idea/outfit`);
      for (let i = 0; i < 24 && /No such person\./.test(gone.text); i++) {
        const seen = (await say(pm, 'look dyer')).text;
        note(`sweep-2 W9 step 14: the dyer was not found — look dyer: ${seen.slice(0, 200)}`);
        // Standing here and not found would be the game's fault, not her errand.
        expect(seen, 'she is in the room, and her name found nobody').not.toMatch(HER);
        await new Promise((res) => setTimeout(res, 10_000));
        gone = await say(pm, `house dismiss dyer at ${DYEHOUSE}/idea/outfit`);
      }
      expect(gone.text, gone.text).toMatch(/is off the books, and paid up to now/);
      expect((await say(pm, 'look dyer')).text, 'dismissed, she is gone from the room').not.toMatch(HER);
      const after = readFileSync(WIRE_LOG, 'utf8').length;
      for (let i = 0; i < 3; i++) await advanceWorldClock('1 hour');
      await new Promise((res) => setTimeout(res, 3_000));
      expect(cardsDealt(after, dyer), 'no card for a hand who has gone').toBe(0);
      expect((await say(pm, 'look dyer')).text, 'and the hours of her old shift do not bring her back').not.toMatch(HER);
    } finally {
      pm.close();
    }
  }, 900_000);

  it('step 23 [instant] — a bank whose branch stands up after boot prices a transfer by its own terms', async () => {
    // One banks at the testbed; the other opens where nobody has stood since boot.
    giver = await Session.open(giverName, { startLocation: BANK });
    expect((await say(giver, 'bank open')).text).toMatch(/account/i);
    giver.close();
    payee = await Session.open(payeeName, { startLocation: BANK_HALL });
    giver = await Session.open(giverName, { startLocation: BANK_HALL });
    for (const x of [giver, payee]) await say(x, 'introduce');
    expect((await say(payee, 'bank open')).text).toMatch(/account/i);
    expect(await balance(payee)).toBe(0);
    const pm = await Session.open('founder', { startLocation: BANK_HALL });
    try {
      expectOk((await say(pm, `reserve override 15 to ${payeeName} "wire: sweep-2 money"`)).r);
    } finally {
      pm.close();
    }
    expect(await balance(payee)).toBe(15);
    // To an account at another firm: Goodkin's posted cross-corpo fee is 2.
    const moved = await say(payee, `bank transfer 3 to ${giverName}`);
    expect(moved.text, moved.text).toMatch(/You transfer 3 zorkmids to /);
    expect(await balance(payee), 'three, and Goodkin\'s two').toBe(10);
  }, 300_000);
});
