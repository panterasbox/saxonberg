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

import { describe as suite, it } from 'vitest';
import { declareFile } from '../src/harness';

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

suite('the inbox — the blocking drive (29 steps)', () => {
  it('1 · A, new, signs in: no arrival block, no number on the bell', () =>
    owed('W4', 'a first sign-in', 'no "While you were away"; the inbox state 0'));

  it('2 · B mentions A in a channel while A plays: a line, a toast, the number rises', () =>
    owed('W1/W10', 'B: chat <channel> @A …', '"<B> mentioned you in #<channel>.", tagged a toast; the inbox state +1'));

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

  it("9 · A's phone is off: B's dm waits, notifications refuses with the fix; on again: \"1 notification waited for you.\"", () =>
    owed('W2', 'switch off …; B: dm A …; notifications; switch on …', 'the shipped refusal, then "1 notification waited for you."; a channel line and a far emote are not replayed; a broadcast is in messages'));

  it('10 · notify forward messages on: the next dm is in both lists, read once; then off', () =>
    owed('W3', 'notify forward messages on|off; B: dm A …; inbox; notifications', '"messages also goes to your inbox now."; "messages no longer goes to your inbox."'));

  it('11 · A holds applications for a house: told at two sign-ins, decides them, not told at the next', () =>
    owed('W5', 'two sign-ins; house appoint|decline …; a third', '"<n> applications are waiting for you. (`house applications`)" twice, then never'));

  it('12 · [staged] a contested case shows for a jury-pool member at each sign-in until it is decided', () =>
    owed('W5', 'court contest …; two sign-ins; court decide …; a third', '"Case <n> is contested and awaits the court: `court case <n>`." twice, then never'));

  it('13 · notify: five groups; toast, line and quiet on a kind, an app and a feed; every refusal', () =>
    owed('W3', 'notify; notify level …; notify forward …', "the transcript's Settings lines, word for word"));

  it('14 · a bill made quiet prints nothing live and is in inbox', () =>
    owed('W3/W5', 'notify level bills quiet; the bill moves; inbox', 'no live line; the bill\'s line in the list'));

  it("15 · an author's test app, content only, notifies A who has it and not B; A uninstalls it and its entries go", () =>
    owed('W2', 'apps install …; the app\'s verb; notifications; apps uninstall …', 'A lists "<App>: <its words>"; B\'s list has none; after the uninstall A\'s has none'));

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
