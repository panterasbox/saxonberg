import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openWorldAs, runCommand } from './helpers';

/**
 * ⭐⭐ The alpha's two places — the walk (alpha-places W8). What a NEW player
 * sees, once through, in a real Chromium on the real client: the blocking
 * drive proves the booth, the doors and the counters over the wire; this
 * proves a person can read them.
 *
 *   1  the lounge: `teleport saxonberg` — the first-jump line, once; the booth's look
 *   2  out onto the Square
 *   3  the Post: `go back` — a keyed door refuses, in its plate's words
 *   4  the Buttonwood: `order coffee`
 *   5  back into the booth: `teleport lounge` — nothing about the jump
 *
 * Market Street is the eternal-city pack's, and its walk is
 * `launch-world-fold-walk` (the !861 merge dropped this walk's leg there).
 *
 * The newcomer is minted with no start location, so they arrive where every
 * new player arrives — the lounge, where the Teleport Authority's terminal
 * stands — with the Arrival Note's coin in hand (a test character arrives as
 * a newcomer does). ⚠ The born-with floor is the lounge alone, so a
 * newcomer reaches Saxonberg on the Moderators' Guild's ticket (W11b, which
 * puts the guild's join ahead of step 1).
 */

const FIRST_JUMP =
  'You pull the lever. Something in the cabinet hisses, the glass tube flares white, a chime rings out, and for a heartbeat nothing moves.';

/** Everything the page's transcript says. */
async function transcript(page: Page): Promise<string> {
  return page.getByTestId('terminal').innerText();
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

test('the alpha places: the lounge → Saxonberg, the first jump, a keyed door, a coffee, the way home', async ({ browser }) => {
  const walker = await openWorldAs(browser, 'alpha-places');
  const page = walker.page;
  try {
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
    await sayAwaiting(page, 'go southwest', 'an empty plinth of polished black stone');
    await sayAwaiting(page, 'go northwest', 'A long room paneled in walnut');
    await sayAwaiting(page, 'order coffee', /The barista pours you a coffee\. That's (?:⊙2|2 zorkmids)\./, 120_000);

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
