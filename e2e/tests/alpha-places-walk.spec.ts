import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openWorldAs, mintSession, enterWorld, runCommand } from './helpers';

/**
 * ⭐⭐ The alpha's two places — the walk (alpha-places W8). What a NEW player
 * sees, once through, in a real Chromium on the real client: the blocking
 * drive proves the booth, the doors and the counters over the wire; this
 * proves a person can read them.
 *
 *   0  the bar: `job apply` to the Moderators' Guild's ad; the Prime Minister
 *      admits — *A TPA ticket to Saxonberg comes with your membership.*
 *   1  the lounge: `teleport saxonberg` on that ticket — the first-jump line,
 *      once; the booth's look
 *   2  out onto the Square
 *   3  the Post: `go back` — a keyed door refuses, in its plate's words
 *   4  the Buttonwood: `order coffee` — ⚠ the order step is SKIPPED (#312,
 *      waived for !870 by the owner 2026-12-13); the walk still goes in
 *   5  back into the booth: `teleport lounge` — nothing about the jump
 *
 * Market Street is the eternal-city pack's, and its walk is
 * `launch-world-fold-walk` (the !861 merge dropped this walk's leg there).
 *
 * The newcomer is minted with no start location, so they arrive where every
 * new player arrives — the lounge, where the Teleport Authority's terminal
 * stands — with the Arrival Note's coin in hand (a test character arrives as
 * a newcomer does). ⭐ The born-with floor is the lounge alone, so a
 * newcomer reaches Saxonberg on the Moderators' Guild's ticket — the Teleport
 * Authority hands every new member one on joining (W11b): step 0.
 */

const FIRST_JUMP =
  'You pull the lever. Something in the cabinet hisses, the glass tube flares white, a chime rings out, and for a heartbeat nothing moves.';

/** Everything the page's transcript says. */
async function transcript(page: Page): Promise<string> {
  return page.getByTestId('terminal').innerText();
}

/** Answer the open prompt in the prompt strip — an empty `answer` is a bare Enter (hiring-walk's). */
async function answer(page: Page, question: string, text: string): Promise<void> {
  await expect(page.getByTestId('prompt-question')).toContainText(question, { timeout: 20_000 });
  const input = page.locator('input[placeholder="Type your answer..."], input[placeholder="y / n (or click)"]').first();
  await expect(input).toBeVisible({ timeout: 20_000 });
  if (text !== '') await input.fill(text);
  await input.press('Enter');
}

/** Run `cmd`, wait for a reply matching `reply`; return what it added. */
async function sayAwaiting(page: Page, cmd: string, reply: RegExp | string, timeout = 60_000): Promise<string> {
  const before = await transcript(page);
  await runCommand(page, cmd);
  const added = async (): Promise<string> => (await transcript(page)).slice(before.length).replace(/\s+/g, ' ');
  if (typeof reply === 'string') await expect.poll(added, { timeout }).toContain(reply);
  else await expect.poll(added, { timeout }).toMatch(reply);
  return added();
}

test.setTimeout(600_000);

test("the alpha places: the guild's ticket, the lounge → Saxonberg, the first jump, a keyed door, a coffee, the way home", async ({ browser }) => {
  const walker = await openWorldAs(browser, 'alpha-places');
  const page = walker.page;
  try {
    // 0 — the guild: its ad, answered in the prompt strip, then the Prime
    // Minister admits the walker in the bar; the ticket comes with it.
    await sayAwaiting(page, 'go north', "Dave's Bar");
    const ads = await sayAwaiting(page, 'job ads', /\d+\s+Moderators' Guild — by the Moderators' Guild/);
    const n = /(\d+)\s+Moderators' Guild — by the Moderators' Guild/.exec(ads)![1]!;
    await runCommand(page, `job apply ${n}`);
    await answer(page, 'What would you like to do?', 'constable');
    await answer(page, 'Have you moderated', 'never');
    await answer(page, 'Why do you want to?', 'to help');
    await answer(page, 'Two people are arguing', 'ask each what happened');
    await answer(page, 'Anything else', 'no');
    await answer(page, '18 or over', 'yes');
    await answer(page, 'Off-platform handles', '');
    await expect.poll(() => transcript(page), { timeout: 15_000 }).toContain("Applied to join the Moderators' Guild");
    const { state } = await mintSession({ handle: 'founder', withCharacter: true, startLocation: '/world/lounge/place/bar' });
    const founder = await enterWorld(browser, state);
    try {
      await runCommand(page, 'introduce');
      await expect.poll(() => transcript(founder.page), { timeout: 15_000 }).toMatch(new RegExp(`introduces themselves as ${walker.handle}`, 'i'));
      await runCommand(founder.page, `house appoint ${walker.handle} to member at the-moderators-guild`);
      await expect.poll(() => transcript(page), { timeout: 30_000 }).toContain('A TPA ticket to Saxonberg comes with your membership.');
    } finally {
      await founder.context.close();
    }
    await sayAwaiting(page, 'go south', "Pantera's Box Lounge");
    await sayAwaiting(page, 'tpa', /Saxonberg\s+free\s+✓ ticket/);

    // 1 — the first jump, from the lounge's terminal, into the Square's booth.
    const BOOTH = 'A small booth of brass and green enamel';
    const first = await sayAwaiting(page, 'teleport saxonberg', FIRST_JUMP, 120_000);
    expect(first).not.toContain('The console chimes.');
    await sayAwaiting(page, 'look', BOOTH);

    // 2 — the Square.
    await sayAwaiting(page, 'go out', 'an empty plinth of polished black stone');

    // 3 — the Post's back room is a keyed door: refused, the plate's words.
    await sayAwaiting(page, 'go northeast', 'THE SAXONBERG POST');
    await sayAwaiting(page, 'go back', /door is locked\. MODERATORS ONLY\./);

    // 4 — a coffee at the Buttonwood: the barista's words, the posted price.
    // The walk still goes in (the room is read); only the order is skipped.
    await sayAwaiting(page, 'go southwest', 'an empty plinth of polished black stone');
    await sayAwaiting(page, 'go northwest', 'A long room paneled in walnut');
    // ⚠ SKIPPED, not weakened: #312 — waived for !870 by the owner
    // (2026-12-13: "2 is fine"); re-enable when the money audit rules how a
    // counter makes change. A newcomer pays in Arrival Note coin, and today
    // the barista serves a coin buyer free and silent (no price line).
    await test.step.skip("4 — order coffee (#312 — waived for !870 by the owner, 2026-12-13: \"2 is fine\"; re-enable when the money audit rules how a counter makes change)", async () => {
      await sayAwaiting(page, 'order coffee', /The barista pours you a coffee\. That's (?:⊙2|2 zorkmids)\./, 120_000);
    });

    // 5 — every jump after the first says nothing of itself (W9): the
    // room's look is how you know you went.
    await sayAwaiting(page, 'go southeast', 'an empty plinth of polished black stone');
    await sayAwaiting(page, 'go booth', BOOTH);
    const again = await sayAwaiting(page, 'teleport lounge', /Pantera's Box Lounge/, 120_000);
    expect(again).not.toContain('You pull the lever');
    expect(again).not.toContain('The console chimes.');
  } finally {
    await walker.close();
  }
});
