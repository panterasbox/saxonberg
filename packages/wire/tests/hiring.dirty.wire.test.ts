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
 * - **W3** — the other half of step 9 (the withdrawn application leaves the
 *   founder's `house applications`), step 11 (two employers on one filing
 *   each see and decide only their own; neither reads the other's), step 12
 *   (the shopkeeper appoints one *Shop hands* job and declines the other
 *   with no note; Bea is told both, no note shown; two ads titled
 *   *Moderators' Guild* tie, numbered with who posted each), and — in the
 *   guild suite below — steps 3, 5 and 8 against the paths plan D10 names.
 *   ⚠ Written, NOT run in W3 (no world boots in this phase). Steps 3, 5, 8
 *   and step 12's tie need W4's guild rows (the `terminus` pack's guild,
 *   its ad, the constable's `requires.member`) and W4's steps 1–2, which
 *   fill `guildRun`; W4 adds `terminus` to `packs`.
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
const CHANDLERY = '/world/testbed/idea/chandlery';
/** Plan D10's paths (W4 ships the rows). */
const GUILD = '/stuff/idea/Organization/the-moderators-guild';
const CONSTABULARY = '/compact/constabulary';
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
let iffy: Session | undefined;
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
    for (const s of [founder, shopkeeper, bea, cal, bartender, iffy]) if (s?.isOpen()) s.close();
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
    expect(list.text, list.text).not.toMatch(new RegExp(`(^| )${appNo!} ${named(cal)}, through`, 'i'));
    const read = await say(founder, `house application ${appNo!}`);
    expect(read.text, read.text).toContain('For: hand at the testbed tannery (withdrawn)');
    // Somebody who appoints for nothing: the transcript's empty line.
    const empty = await say(cal, 'house applications');
    expect(empty.text, empty.text).toContain('No applications are waiting for you.');
    note(`step 9: Cal applied through Market Street hands (application ${appNo!}) and withdrew; gone from the founder's list`);
  }, 120_000);

  it("step 11 [instant · staged] — *Market Street hands*: Bea applies for both shops' jobs; each owner sees and decides only their own", async () => {
    const ads = await say(bea, 'job ads');
    const n = numberOf(ads.text, 'Market Street hands', 'the testbed chandlery');
    const applied = await applyWith(bea, `job apply ${n} --for runner --for hand`, ['Weekdays, mornings']);
    expect(applied.asked).toEqual(['Which days can you work?']);
    expectOk(applied.r);
    const mine = await say(bea, 'job application');
    const app = /(\d+) Market Street hands — runner at the testbed chandlery: waiting; hand at the testbed tannery: waiting/.exec(
      mine.text,
    )?.[1];
    expect(app, mine.text).toBeDefined();

    // ⭐ The shopkeeper: the chandlery's runner, and NOTHING of the tannery.
    const shopList = await say(shopkeeper, 'house applications');
    expect(shopList.text, shopList.text).toMatch(
      new RegExp(`${app!} ${named(bea)}, through Market Street hands — runner at the testbed chandlery, `, 'i'),
    );
    const shopRead = await say(shopkeeper, `house application ${app!}`);
    expect(shopRead.text, shopRead.text).toMatch(new RegExp(`Application ${app!} — ${named(bea)}, through Market Street hands, `, 'i'));
    expect(shopRead.text, shopRead.text).toContain('For: runner at the testbed chandlery');
    expect(shopRead.text, shopRead.text).toContain('Which days can you work? Weekdays, mornings');
    expect(shopRead.text, shopRead.text).not.toContain('tannery');

    // ⭐ The founder: the tannery's hand, and NOTHING of the chandlery.
    const founderRead = await say(founder, `house application ${app!}`);
    expect(founderRead.text, founderRead.text).toContain('For: hand at the testbed tannery');
    expect(founderRead.text, founderRead.text).not.toContain('chandlery');

    // Neither reads the other's: the founder cannot read *Shop hands*.
    const notYours = await say(founder, `house application ${shopHandsApp}`);
    expect(reasonOf(notYours.r)).toBe('hiring-not-yours');
    expect(notYours.text, notYours.text).toContain(`You don't appoint for any job on application ${shopHandsApp}.`);
    const cannotDecide = await say(founder, `house decline ${shopHandsApp}`);
    expect(cannotDecide.text, cannotDecide.text).toContain(`You don't appoint for any job on application ${shopHandsApp}.`);

    // Each decides its own: the founder declines the tannery's hand; the
    // chandlery's runner still waits on the shopkeeper.
    const declined = await say(founder, `house decline ${app!}`);
    expectOk(declined.r);
    expect(declined.text, declined.text).toMatch(new RegExp(`Declined ${named(bea)} for hand at the testbed tannery\\.`, 'i'));
    const after = await say(bea, 'job application');
    expect(after.text, after.text).toContain(
      `${app!} Market Street hands — runner at the testbed chandlery: waiting; hand at the testbed tannery: declined`,
    );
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

    const declined = await say(shopkeeper, `house decline ${shopHandsApp} --for porter`);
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
    const again = await say(shopkeeper, `house decline ${shopHandsApp}`);
    expect(reasonOf(again.r)).toBe('hiring-decided');

    // ⚠ Needs W4's guild ad (terminus): two ads titled *Moderators' Guild*
    // are told apart by number and by who posted each.
    const tie = await say(bea, "job apply moderators' guild");
    expect(reasonOf(tie.r)).toBe('hiring-ad-ambiguous');
    expect(tie.text, tie.text).toMatch(/\d+ Moderators' Guild — by the testbed chandlery/);
    expect(tie.text, tie.text).toMatch(/\d+ Moderators' Guild — by the Moderators' Guild/);
    note(`step 12: Bea appointed hand and declined porter on application ${shopHandsApp}, told both, no note; the title tie names both posters`);
  }, 180_000);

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

  /**
   * ⭐ **The guild's decisions** (W3's steps 3, 5, 8 — W4 adds 1, 2, 4, 6, 7
   * ahead of them and ships the rows: `GUILD`, its ad, the constable's
   * `requires.member`). ⚠ W4's step 2 fills `guildRun` — `iffyApp` (Iffy's
   * application number) and `founderHeard` (what the founder, signed in, heard
   * when it landed). Written, not run.
   */
  suite('hiring — the guild decides (W3 steps; W4 adds 1, 2, 4, 6, 7)', () => {
    beforeAll(async () => {
      iffy ??= await Session.open(uniqueHandle('hire-iffy'), { startLocation: MARKET });
    }, 120_000);

    it("step 3 [instant · player] — the founder, online, was told at once; `house applications` lists it; `house application <#>` shows Iffy's answers and interests", async () => {
      const { iffyApp, founderHeard } = guildRun;
      expect(iffyApp, 'W4 step 2 sets the application number').not.toBe('');
      expect(founderHeard, founderHeard).toMatch(
        new RegExp(`${named(iffy!)} applied through Moderators' Guild: member\\. \\(\`house application ${iffyApp}\`\\)`, 'i'),
      );
      const list = await say(founder, 'house applications');
      expect(list.text, list.text).toContain('Applications waiting for you:');
      expect(list.text, list.text).toMatch(
        new RegExp(`${iffyApp} ${named(iffy!)}, through Moderators' Guild — member at the Moderators' Guild, `, 'i'),
      );
      const read = await say(founder, `house application ${iffyApp}`);
      expect(read.text, read.text).toMatch(new RegExp(`Application ${iffyApp} — ${named(iffy!)}, through Moderators' Guild, `, 'i'));
      expect(read.text, read.text).toContain("For: member at the Moderators' Guild");
      // The stated interests, as the record keeps them (B2: the TEXT).
      expect(read.text, read.text).toContain('What would you like to do? constable, show moderator');
      expect(read.text, read.text).toContain('Have you moderated anywhere before?');
      // Step 11's clause: the shopkeeper cannot read the guild application.
      const notYours = await say(shopkeeper, `house application ${iffyApp}`);
      expect(reasonOf(notYours.r)).toBe('hiring-not-yours');
      note(`step 3: the founder heard application ${iffyApp} at once; listed; read with Iffy's interests; the shopkeeper refused`);
    }, 120_000);

    it("step 5 [instant · player] — the founder admits Iffy as `member`: Iffy told at once; the application reads *appointed*", async () => {
      const { iffyApp } = guildRun;
      const admitted = await say(founder, `house appoint ${iffy!.handle} to member at ${GUILD}`);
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
      expect(list.text, list.text).not.toMatch(new RegExp(`(^| )${iffyApp} ${named(iffy!)}, through`, 'i'));
      // ⚠ "Iffy holds no other seat" is W4's (its roster read).
      note(`step 5: Iffy admitted on application ${iffyApp}, told at once, the application appointed`);
    }, 120_000);

    it('step 8 [instant · player] — Bea applies to the guild; declined with a note while signed out; reads it at sign-in, once; not a member, so not a constable', async () => {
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
      expect(applied.text, applied.text).toContain("Applied to join the Moderators' Guild.");
      const list = await say(founder, 'house applications');
      const app = new RegExp(`(\\d+) ${named(bea)}, through Moderators' Guild — member`, 'i').exec(list.text)?.[1];
      expect(app, list.text).toBeDefined();

      // Bea signs out; the founder declines with the transcript's note.
      const handle = bea.handle;
      bea.close();
      const declined = await say(
        founder,
        `house decline ${app!} --note "Come back when you've moderated somewhere for a few months."`,
      );
      expectOk(declined.r);
      expect(declined.text, declined.text).toMatch(new RegExp(`Declined ${named({ handle } as Session)} for member at the Moderators' Guild\\.`, 'i'));

      // At sign-in: the decline and the note, once.
      bea = await Session.open(handle, { startLocation: MARKET });
      const atDoor = `${bea.arrival()} ${await bea.listen(1_000, { sinceDrain: true })}`;
      expect(squash(atDoor), atDoor).toContain(
        "Your application through Moderators' Guild was declined for member at the Moderators' Guild. The note: \"Come back when you've moderated somewhere for a few months.\"",
      );
      bea.close();
      bea = await Session.open(handle, { startLocation: MARKET });
      const again = `${bea.arrival()} ${await bea.listen(1_000, { sinceDrain: true })}`;
      expect(again, again).not.toContain('was declined for member');

      // Not a member: the constable seat refuses her, in the transcript's words.
      const constable = await say(founder, `house appoint ${handle} to constable at ${CONSTABULARY}`);
      expect(reasonOf(constable.r)).toBe('hiring-not-member');
      expect(constable.text, constable.text).toMatch(
        new RegExp(`${named({ handle } as Session)} can't be constable at the Constabulary: it hires members of the Moderators' Guild\\.`, 'i'),
      );
      note(`step 8: Bea's application ${app!} declined with a note while signed out; told once at sign-in; refused the constable seat`);
    }, 240_000);
  });
});
