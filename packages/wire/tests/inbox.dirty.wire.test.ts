/**
 * ⭐⭐ **How the game reaches you — the blocking drive** (the inbox build;
 * docs/requirements/inbox-requirements.md § The drive), against the real
 * socket.
 *
 * Built a wave at a time: each step below is a requirement step, named by its
 * number, and stands as a FAILING stub until the wave that owns it writes it
 * (plan § Test & gate strategy). A stub names the commands to type and the
 * sentence to read, so a step is never written from memory of the subject.
 * The browser half of steps 2, 5, 6, 10, 13, 14, 17, 19, 22, 24 and 29 is
 * `e2e/tests/inbox-walk.spec.ts`'s.
 *
 * ⚠ Every checkpoint asserts the SENTENCE, never only "not refused" (B2).
 *
 * Run: `WIRE_BOOT=1 WIRE_PORT=2033 WIRE_BOOT_TIMEOUT=2400000 npx vitest run
 * tests/inbox.dirty.wire.test.ts`.
 */

import { afterAll, beforeAll, describe as suite, expect, it } from 'vitest';
import { Session, declareFile, expectOk, plain, uniqueHandle, PLAZA } from '../src/harness';
import type { CapturedFrame, CommandResult } from '../src/harness';

declareFile({
  file: 'inbox.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'compact-law', 'saxonberg'],
  dirtyReason:
    'files bills, cases and hires, credits and reverses a gift, publishes releases to every ' +
    "account's sign-in screen, and moves the wall and game clocks",
});

/** A step no wave has written yet: it fails, saying who owes it and what it must read. */
function owed(wave: string, types: string, reads: string): never {
  throw new Error(`not written yet — ${wave} owes this step. Type: ${types}. Read: ${reads}`);
}

/** Old enough that the automod's new-account window lets them speak. */
const DAY_S = 86_400;

let a: Session;
let b: Session;

beforeAll(async () => {
  a = await Session.open(uniqueHandle('inbox-a'), { startLocation: PLAZA, accountAgeS: DAY_S });
  // B holds the ground they stand on, so B may `broadcast` over it.
  b = await Session.open(uniqueHandle('inbox-b'), {
    startLocation: PLAZA,
    accountAgeS: DAY_S,
    committees: ['/world/testbed:owner'],
  });
  // People `dm` whom they have met, and keep.
  for (const s of [a, b]) expectOk(await s.cmd('introduce'));
  expectOk(await a.cmd(`contacts add ${b.handle} friends`));
  expectOk(await b.cmd(`contacts add ${a.handle} friends`));
  for (const s of [a, b]) expectOk(await s.cmd('chat join help'));
  // A plain line introduces each to the channel, so `@name` finds them there.
  expectOk(await a.cmd('chat help hello from a'));
  expectOk(await b.cmd('chat help hello from b'));
});

afterAll(() => {
  a?.close();
  b?.close();
});

/** A name opening a line: its first letter capitalized. */
const opening = (s: Session): string => `${s.handle.charAt(0).toUpperCase()}${s.handle.slice(1)}`;

/** Flattened, entities read back, spaces folded: a line as a player reads it. */
const decoded = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ');

/** `s` types `line`: the result, and everything it was told. */
async function run(s: Session, line: string): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const r = await s.cmd(line);
  return { r, text: decoded(`${await r.said()} ${await s.listen(600).catch(() => '')}`) };
}

/** The first frame `s` receives that says `words`; the step fails when none does. */
async function frameSaying(s: Session, words: string, ms = 4_000): Promise<CapturedFrame> {
  const end = Date.now() + ms;
  for (;;) {
    const hit = s.allFrames().find((f) => decoded(String(f.body ?? '')).includes(words));
    if (hit) return hit;
    if (Date.now() > end) {
      throw new Error(`no frame says ${words}; received:\n${s.allFrames().map((f) => `${f.topic}: ${decoded(String(f.body ?? ''))}`).join('\n')}`);
    }
    await new Promise((r) => setTimeout(r, 150));
  }
}

/** Nothing `s` receives over `ms` says `words`. */
async function neverSays(s: Session, words: string, ms = 1_500): Promise<void> {
  await new Promise((r) => setTimeout(r, ms));
  const hit = s.allFrames().find((f) => decoded(String(f.body ?? '')).includes(words));
  expect(hit, `a frame says ${words}: ${hit?.topic}`).toBeUndefined();
}

/** `s` empties both lists of anything unread, so a count below is this step's own. */
async function clearLists(s: Session): Promise<void> {
  expectOk(await s.cmd('inbox read all'));
  expectOk(await s.cmd('notifications read all'));
}

/** The bell's counts, as the inbox subscription answers them now. */
async function counts(s: Session): Promise<Record<string, number>> {
  const answer = await s.subscribe('/platform/idea/source/InboxSource', {});
  if (answer.type !== 'subscription-result') throw new Error(`the inbox subscription was refused: ${JSON.stringify(answer)}`);
  return answer.snapshot as Record<string, number>;
}

/** The sign-in screen's own words. */
const SCREEN = 'While you were away';

/**
 * Somebody signs in, every frame watched from before they enter: what they
 * are told comes as they enter, ahead of any command of theirs.
 */
async function signIn(handle: string): Promise<{ s: Session; screens: string[]; told: string }> {
  const door = await Session.openAtRoster(handle, { startLocation: PLAZA, accountAgeS: DAY_S });
  const frames: string[] = [];
  door.session.observe((f) => {
    const said = f as { topic?: string; body?: string };
    if (typeof said.body === 'string') frames.push(decoded(said.body));
  });
  door.session.playerId = door.playerId;
  await door.session.play(door.playerId);
  // The screen is the last thing an arrival says.
  await new Promise((r) => setTimeout(r, 2_500));
  return { s: door.session, screens: frames.filter((f) => f.includes(SCREEN)), told: frames.join('\n') };
}

/** Out of the world: a deliberate leave, never a dropped line. */
async function signOut(s: Session): Promise<void> {
  s.close();
  await new Promise((r) => setTimeout(r, 2_500));
}

suite('the inbox — the blocking drive (29 steps)', () => {
  it('1 · A, new, signs in: no arrival block, no number on the bell', async () => {
    const handle = uniqueHandle('inbox-new');
    // The first entry makes the character; its first sign-in after is as new.
    const made = await Session.open(handle, { startLocation: PLAZA, accountAgeS: DAY_S });
    expect(made.allFrames().map((f) => decoded(String(f.body ?? ''))).join('\n')).not.toContain(SCREEN);
    expect(await counts(made)).toEqual({ unread: 0, mentions: 0, phone: 0, total: 0, alerts: 0 });
    await signOut(made);
    const again = await signIn(handle);
    expect(again.told, again.told).not.toContain(SCREEN);
    expect(await counts(again.s)).toEqual({ unread: 0, mentions: 0, phone: 0, total: 0, alerts: 0 });
    again.s.close();
  });

  it('2 · B mentions A in a channel while A plays: a line, a toast, the number rises', async () => {
    const before = await counts(a);
    await a.drainProse();
    a.clearCaptures();
    expectOk(await b.cmd(`chat help agreed @${a.handle} w1two`));
    const told = await frameSaying(a, `${opening(b)} mentioned you in #help.`);
    expect(told.topic).toBe('session.inbox');
    expect(told.tags ?? []).toContain('attention:toast');
    expect(await counts(a)).toEqual({
      ...before,
      unread: before.unread! + 1,
      mentions: before.mentions! + 1,
      total: before.total! + 1,
    });

    const listed = (await run(a, 'inbox')).text;
    expect(listed, listed).toMatch(/Inbox — \d+ unread/);
    expect(listed, listed).toContain(`1 ● ${opening(b)} mentioned you in #help · 0m`);
    const missing = await run(a, 'inbox read 40');
    expect(missing.text, missing.text).toContain('There is no entry 40 in your inbox.');
    expect((await run(a, 'inbox read 1')).text).toContain('You mark 1 entry read.');
    expect(await counts(a)).toEqual(before);
  });

  it('5a · told on the window that arrived, once: a second window hears only what is new, and the first nothing', async () => {
    await clearLists(a);
    await signOut(a);
    expectOk(await b.cmd(`chat help while you were out @${a.handle} w4away`));
    const back = await signIn(a.handle);
    a = back.s;
    expect(back.screens, back.told).toHaveLength(1);
    const [screen] = back.screens;
    expect(screen, screen).toContain('1 mention. (`inbox`)');
    // A count is not a reading.
    expect(await counts(a)).toMatchObject({ unread: 1, total: 1 });

    a.clearCaptures();
    const second = await signIn(a.handle);
    expect(second.screens, second.told).toEqual([]);
    second.s.close();
    // Kept quiet, a mention prints nowhere: it is what the next window has not been told.
    expectOk(await a.cmd('notify level mentions quiet'));
    expectOk(await b.cmd(`chat help and once more @${a.handle} w4second`));
    a.clearCaptures();
    const third = await signIn(a.handle);
    expect(third.screens, third.told).toHaveLength(1);
    expect(third.screens[0]).toContain('1 mention. (`inbox`)');
    await neverSays(a, SCREEN, 500);
    third.s.close();
    expectOk(await a.cmd('notify level mentions toast'));
    await clearLists(a);
  });

  it('3 · [staged] A is out: a reply, a decline and an acceptance, a carried bill, a lapsed run, a reminder', () =>
    owed('W5', "B: forum reply …; house decline|appoint …; the bill's carriage; the clocks", 'each act answers its own shipped sentence'));

  it("4 · [staged] a gift on A's unlinked Twitch identity is credited while A is out", () =>
    owed('W7', 'the gift intake', 'the gift is on the ledger, unheld'));

  it('5 · A signs in: one block, in order, with "Messages 3, Calendar 1"', () =>
    owed('W4–W7', 'a sign-in', '"While you were away", Waiting on you, News, Headlines, once each; "Messages 3, Calendar 1"'));

  it('6 · notifications, then messages: the acceptance, the rejection, the lapsed run (#410), unread; read once', () =>
    owed('W2/W5', 'notifications; messages; messages read 1; notifications', '"Notifications — 4 unread"; "Messages — 3 unread"; then one fewer in both'));

  it('7 · A links Twitch: the standing line at once, and `standing` agrees', () =>
    owed('W7', 'the link; standing', '"You have <n> capital standing from the $<m> you gave on Twitch. (`standing`)"'));

  it('8 · [staged] the gift is reversed: the reversal line', () =>
    owed('W7', 'standing reverse …', '"A $<m> gift was reversed: you have <n> less capital standing. (`standing`)"'));

  it('6a · a message is one thing in notifications and messages, read once; the words of an empty list and a wrong number', async () => {
    await clearLists(a);
    expect((await run(a, 'notifications read')).text).toContain('You have no unread notifications.');
    expect((await run(a, 'messages read')).text).toContain('You have no unread messages.');
    // Shown in full as it came, it is filed read.
    await a.drainProse();
    a.clearCaptures();
    expectOk(await b.cmd(`dm ${a.handle} you coming tonight w2seen`));
    const dm = await frameSaying(a, 'you coming tonight w2seen');
    expect(dm.tags ?? []).toContain('attention:toast');
    const listed = (await run(a, 'notifications')).text;
    expect(listed, listed).toContain('Notifications — 0 unread');
    expect(listed, listed).toMatch(new RegExp(`1 Messages · 0m ${opening(b)}: you coming tonight w2seen`));
    // Kept quiet, it waits unread in both lists, and reading it in one reads it in the other.
    expect((await run(a, 'notify level messages quiet')).text).toContain('messages waits in your notifications now.');
    a.clearCaptures();
    expectOk(await b.cmd(`dm ${a.handle} thanks for the limes w2quiet`));
    await neverSays(a, 'w2quiet');
    expect((await run(a, 'notifications')).text).toContain('Notifications — 1 unread');
    const mine = (await run(a, 'messages')).text;
    expect(mine, mine).toContain('Messages — 1 unread');
    expect(mine, mine).toMatch(new RegExp(`1 ● ${opening(b)} · 0m thanks for the limes w2quiet`));
    expect((await run(a, 'messages read 1')).text).toContain(`${opening(b)}, 0m ago: thanks for the limes w2quiet`);
    expect((await run(a, 'notifications')).text).toContain('Notifications — 0 unread');
    expect((await run(a, 'notifications read 40')).text).toContain('There is no notification 40.');
    expect((await run(a, 'messages read 40')).text).toContain('There is no message 40.');
    expect((await run(a, 'notify level messages toast')).text).toContain('messages prints a line and pops up now.');
    // Nobody sent B anything: B's lists are B's own.
    expect((await run(b, 'notifications')).text).toContain('You have no notifications.');
    expect((await run(b, 'messages')).text).toContain('You have no messages.');
  });

  it("9 · A's phone is off: B's dm waits, notifications refuses with the fix; on again: \"1 notification waited for you.\"", async () => {
    await clearLists(a);
    expect((await run(a, 'switch phone off')).text).toMatch(/You switch .*phone off/i);
    a.clearCaptures();
    expectOk(await b.cmd(`dm ${a.handle} are you there w2dead`));
    const refused = /can't reach your line: your .+ is off/;
    expect((await run(a, 'notifications')).text).toMatch(new RegExp(`Notifications ${refused.source}`));
    expect((await run(a, 'messages')).text).toMatch(new RegExp(`Messages ${refused.source}`));
    await neverSays(a, 'w2dead');
    const on = await run(a, 'switch phone on');
    const waited = decoded(on.text).includes('1 notification waited for you.')
      ? on.text
      : decoded(String((await frameSaying(a, 'waited for you.')).body));
    expect(waited, waited).toContain('1 notification waited for you. (`notifications`)');
    // Not replayed: it is in the list.
    await neverSays(a, 'w2dead', 800);
    expect((await run(a, 'notifications')).text).toContain(`${opening(b)}: are you there w2dead`);

    // ⭐ A broadcast missed while the phone is off is among the messages; a
    // channel's line is in the channel's history, and neither is replayed.
    // (A far emote is dropped too: `Comms.held.test`. The wire cannot say one
    // by a contact's name today, panterasbox/saxonberg#181.)
    await clearLists(a);
    expectOk(await a.cmd('switch phone off'));
    a.clearCaptures();
    expectOk(await b.cmd('broadcast --at /world/testbed the gates close at ten w2cast'));
    expectOk(await b.cmd('chat help while it was off w2chan'));
    await neverSays(a, 'w2c');
    expectOk(await a.cmd('switch phone on'));
    await new Promise((r) => setTimeout(r, 1_500));
    const kept = (await run(a, 'messages')).text;
    expect(kept, kept).toContain('Messages — 1 unread');
    expect(kept, kept).toMatch(new RegExp(`1 ● ${opening(b)} · 0m the gates close at ten w2cast`));
    expect(kept, kept).not.toContain('w2chan');
    expect((await run(a, 'chat history help')).text).toContain('w2chan');
    // One they can be shown is not kept.
    expectOk(await a.cmd('messages read all'));
    a.clearCaptures();
    expectOk(await b.cmd('broadcast --at /world/testbed and open at six w2shown'));
    await frameSaying(a, 'w2shown');
    expect((await run(a, 'messages')).text).not.toContain('w2shown');
  });

  it('10 · notify forward messages on: the next dm is in both lists, read once; then off', async () => {
    await clearLists(a);
    // Quiet, so that it is unread in both until it is read in one.
    expectOk(await a.cmd('notify level messages quiet'));
    expectOk(await b.cmd(`dm ${a.handle} before forwarding w3before`));
    expect((await run(a, 'notify forward messages on')).text).toContain('messages also goes to your inbox now.');
    expectOk(await b.cmd(`dm ${a.handle} in both lists w3both`));
    const inbox = (await run(a, 'inbox')).text;
    expect(inbox, inbox).toContain(`1 ● Messages, from your phone: ${opening(b)}: in both lists w3both · 0m`);
    expect(inbox, inbox).not.toContain('w3before');
    expect(await counts(a)).toMatchObject({ unread: 1, phone: 2, total: 2 });
    expect((await run(a, 'inbox read 1')).text).toContain('You mark 1 entry read.');
    const phone = (await run(a, 'notifications')).text;
    expect(phone, phone).toContain('Notifications — 1 unread');
    expect(phone, phone).toMatch(new RegExp(`2 ● Messages · \\dm ${opening(b)}: before forwarding w3before`));
    expect((await run(a, 'notify forward messages off')).text).toContain('messages no longer goes to your inbox.');
    expectOk(await b.cmd(`dm ${a.handle} phone only w3only`));
    const after = (await run(a, 'inbox')).text;
    expect(after, after).not.toContain('w3only');
    expect(after, after).not.toContain('w3both');
    expect((await run(a, 'notifications')).text).toContain('w3only');
    expectOk(await a.cmd('notify level messages toast'));
  });

  it('11 · A holds applications for a house: told at two sign-ins, decides them, not told at the next', () =>
    owed('W5', 'two sign-ins; house appoint|decline …; a third', '"<n> applications are waiting for you. (`house applications`)" twice, then never'));

  it('12 · [staged] a contested case shows for a jury-pool member at each sign-in until it is decided', () =>
    owed('W5', 'court contest …; two sign-ins; court decide …; a third', '"Case <n> is contested and awaits the court: `court case <n>`." twice, then never'));

  it('13 · notify: five groups; toast, line and quiet on a kind, an app and a feed; every refusal', async () => {
    const said = async (line: string): Promise<string> => (await run(a, line)).text;
    // Two feeds ship with the test world, and one shares its word with an app.
    expect(await said('notify level calendar quiet')).toContain(
      'calendar could be the app or the channel /world/testbed/feeds/calendar. Name the channel by its path.',
    );
    expect(await said('notify level /world/testbed/feeds/calendar line')).toContain('calendar prints a line now.');
    expectOk(await a.cmd('chat leave feeds/calendar'));

    const all = await said('notify');
    expect(all, all).toMatch(/People Your notify rules \(top = highest precedence\):/);
    expect(all, all).toContain('Game mentions toast · replies toast · followed quiet · court toast · bills toast');
    expect(all, all).toContain('standing toast · headlines line · security toast (always)');
    expect(all, all).toContain('Apps messages toast · calendar line');
    expect(all, all).toContain('Feeds testbed-gazette line');
    expect(all, all).toContain('Log warn and above');

    expect(await said('notify level bills quiet')).toContain('bills waits in your inbox now.');
    expect(await said('notify level bills line')).toContain('bills prints a line now.');
    expect(await said('notify level bills toast')).toContain('bills prints a line and pops up now.');
    expect(await said('notify level calendar quiet')).toContain('calendar waits in your notifications now.');
    expect(await said('notify level testbed-gazette quiet')).toContain('testbed-gazette stays in its channel now.');
    expect(await said('notify level log error')).toContain('Your log prints error and above now. `log` still shows the rest.');
    expect(await said('notify level security quiet')).toContain('Security alerts always reach you.');
    expect(await said('notify level weather quiet')).toContain('Nothing called weather reaches you. `notify` lists what does.');
    expect(await said('notify level bills loud')).toContain('Pick toast, line or quiet.');
    expect(await said('notify level bills')).toContain('Pick toast, line or quiet.');
    expect(await said('notify level log loud')).toContain('Pick a log level: trace, debug, info, warn, error or fatal.');
    expect(await said('notify forward testbed-gazette on')).toContain('testbed-gazette also goes to your inbox now.');
    expect(await said('notify forward bills on')).toContain('bills is in your inbox already.');
    expect(await said('notify forward log on')).toContain('The log stays in the log. `log save <name>` keeps a copy.');
    const after = await said('notify');
    expect(after, after).toContain('Apps messages toast · calendar quiet');
    expect(after, after).toContain('Feeds testbed-gazette quiet, also to your inbox');
    expect(after, after).toContain('Log error and above');

    // ⭐ A feed's line at quiet is its channel's alone, and at toast pops up.
    a.clearCaptures();
    expectOk(await b.cmd('chat testbed-gazette the works are open w3feed'));
    expect((await frameSaying(a, 'w3feed')).tags ?? []).toContain('attention:channel-only');
    expectOk(await a.cmd('notify level testbed-gazette toast'));
    a.clearCaptures();
    expectOk(await b.cmd('chat testbed-gazette and closed w3pop'));
    expect((await frameSaying(a, 'w3pop')).tags ?? []).toContain('attention:toast');

    // ⭐ A kind at quiet prints nothing live and waits in the inbox (step 14's rule, on a kind that files today).
    expectOk(await a.cmd('inbox read all'));
    expect(await said('notify level mentions quiet')).toContain('mentions waits in your inbox now.');
    a.clearCaptures();
    expectOk(await b.cmd(`chat help hush now @${a.handle} w3hush`));
    await neverSays(a, 'mentioned you in #help');
    expect(await said('inbox')).toContain(`1 ● ${opening(b)} mentioned you in #help`);
    expectOk(await a.cmd('notify level mentions toast'));
    expectOk(await a.cmd('notify level log warn'));

    // Left out, a name or a word is asked for, never dropped in silence.
    expect(await said('notify level')).toMatch(/That doesn't match any known command shape: notify <level\|forward/);
    expect(await said('notify forward messages perhaps')).toContain("'perhaps' is not one of on, off");
  });

  it('14 · a bill made quiet prints nothing live and is in inbox', () =>
    owed('W3/W5', 'notify level bills quiet; the bill moves; inbox', 'no live line; the bill\'s line in the list'));

  it("15 · an author's test app, content only, notifies A who has it and not B; A uninstalls it and its entries go", async () => {
    expect((await run(a, 'apps install testbed-nudge')).text).toMatch(/You install Nudge/);
    a.clearCaptures();
    b.clearCaptures();
    expectOk(await a.cmd('score'));
    expectOk(await b.cmd('score'));
    const told = await frameSaying(a, 'Nudge: You looked yourself over.');
    // Its row asks to pop up; a pack's app is held to a line until A says more.
    expect(told.tags ?? []).not.toContain('attention:toast');
    await neverSays(b, 'You looked yourself over.');
    expect((await run(a, 'notifications')).text).toContain('Nudge · 0m You looked yourself over.');
    expect((await run(a, 'notify')).text).toContain('nudge line');
    expect((await run(b, 'notifications')).text).not.toContain('Nudge');
    expect((await run(a, 'notify level nudge quiet')).text).toContain('nudge waits in your notifications now.');
    expect((await run(a, 'apps uninstall nudge')).text).toMatch(/You uninstall Nudge/);
    const left = (await run(a, 'notifications')).text;
    expect(left, left).not.toContain('You looked yourself over.');
    // The messages stayed: they are another app's.
    expect(left, left).toContain('Messages ·');
    a.clearCaptures();
    expectOk(await a.cmd('score'));
    await neverSays(a, 'You looked yourself over.');
    expect((await run(a, 'notify level nudge line')).text).toContain('Nothing called nudge reaches you.');
  });

  it('16 · the Prime Minister posts --at-sign-in: A sees it once, on one character and not on a second', () =>
    owed('W6', 'press post … --at-sign-in; two sign-ins', '"Everyone sees the headline once when they next sign in."; the headline once'));

  it('17 · a security alert: two sign-ins, survives inbox read all, goes after inbox read <#> on every character', () =>
    owed('W6', 'press post … --kind security; inbox read all; inbox read 1', '"1 security alert is still unread. Read it by its number."; then none on either character'));

  it('18 · a publisher outside the executive is refused both', () =>
    owed('W6', 'press post … --as <outside> --at-sign-in | --kind security', '"Only the Compact\'s executive can put a headline on the sign-in screen."; "…can send a security alert."'));

  it('19 · A joins verdicts and is refused when posting; a verdict arrives; B, who did not join, sees nothing', () =>
    owed('W8', 'chat join verdicts; chat verdicts nice one; court decide …', '"verdicts is read-only: only its holder posts there."; the verdict line to A alone'));

  it("20 · a floor result reaches floor-results; forwarded, it is in A's inbox too", () =>
    owed('W8', 'chat join floor-results; notify forward floor-results on; a certified carriage', 'the line in the channel; "#floor-results: <the line>" in inbox'));

  it('21 · a holder sets a channel to holder and back to open: a reader is refused, then posts', () =>
    owed('W8', 'chat posting <channel> holder|open; the reader posts and edits', '"Only whoever holds <channel> can post there now."; "Anyone who reads <channel> can post there now."; the follower still gets its lines'));

  it('22 · [staged] a command is made to break: the shipped sentence, a reference, the same reference in log', () =>
    owed('W9', 'the breaking command; log', '"Reference <ref>. (`log`)" and the same <ref> on the log line'));

  it('23 · notify level log error silences a warning on screen; log still shows it', () =>
    owed('W9', 'notify level log error; an unknown $variable; log', '"Your log prints error and above now. `log` still shows the rest."; no warn frame; the warn line in log'));

  it("24 · log save, the copy read back from A's home; B cannot read it; a guest is refused", () =>
    owed('W9', 'log save <name>; the copy; B reads it; a guest: log save x', '"Saved your log to ~/logs/<name>."; a refusal to B; "A guest has no home to keep a log in."'));

  it('25 · [staged] a barred account at the door: its ban and its court notice, nothing else; a guest sees no news', () =>
    owed('W4/W5', "the barred account's sign-in; a guest's", 'the ban line and the court line only; no block for the guest'));

  it("26 · [staged] on air: nothing private of A's block, toast, bell, card or log on the overlay", () =>
    owed('W10', "A streams, signs in and is told; the overlay's socket", "no frame of the overlay's carries the private words"));

  it('27 · restart the world: lists, reads, levels, forwarding, feeds and the saved log as they were; the log empty', () =>
    owed('every wave (W9 last)', 'the lists before; restartWorld; the lists after; log', 'the same lists; "Your log is empty. …"'));

  it('28 · a default follower of an ordinary channel gets its lines and @here after signing in (#399)', () =>
    owed('W8', 'a fresh sign-in, no join; B: chat <channel> … ; B: chat <channel> @here …', 'both lines reach the follower; the person tip still says the shared channel'));

  it("29 · the phone's home screen: every app has a tile; the test app's appears and goes; phone off shows the fix", () =>
    owed('W10b', "the card's payload; apps install|uninstall …; switch off …", 'a tile per installed app in the order `apps` prints; the shipped refusal in place of the rest'));
});
