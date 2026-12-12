import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openWorldAs, runCommand } from './helpers';

/**
 * ⭐⭐ The alpha's two places — the walk (alpha-places W8). What a NEW player
 * sees, once through, in a real Chromium on the real client: the blocking
 * drive proves the booth, the doors and the counters over the wire; this
 * proves a person can read them.
 *
 *   1  the lounge: `teleport market` — the first-jump line, once
 *   2  `go out` onto Market Street's corner, and up the street to its far end
 *   3  back into the booth: `teleport saxonberg` — nothing about the jump; the booth's look
 *   4  out onto the Square
 *   5  the Post: `go back` — a keyed door refuses, in its plate's words
 *   6  the Buttonwood: `order coffee`
 *
 * The newcomer is minted with no start location, so they arrive where every
 * new player arrives — the lounge, where the Teleport Authority's terminal
 * stands — with the Arrival Note's coin in hand (a test character arrives as
 * a newcomer does).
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

test('the alpha places: the lounge → Market Street → Saxonberg, the first jump, a keyed door, a coffee', async ({ browser }) => {
  const walker = await openWorldAs(browser, 'alpha-places');
  const page = walker.page;
  try {
    // 1 — the first jump, from the lounge's terminal.
    const first = await sayAwaiting(page, 'teleport market', FIRST_JUMP, 120_000);
    expect(first).not.toContain('The console chimes.');
    await sayAwaiting(page, 'look', 'A narrow booth of brass riveted to green enamel');

    // 2 — out onto the corner, and up the street (American English: *Gray*).
    await sayAwaiting(page, 'go out', 'Gray slabs run between green iron lampposts');
    await sayAwaiting(page, 'go north', 'Halfway up the street the shopfronts turn their faces');
    await sayAwaiting(page, 'go north', 'The street stops dead at a high blank wall');
    await sayAwaiting(page, 'go south', 'Halfway up the street');
    await sayAwaiting(page, 'go south', 'Gray slabs run between green iron lampposts');

    // 3 — every jump after the first says nothing of itself (W9): the
    // booth's look is how you know you went.
    await sayAwaiting(page, 'go booth', 'A narrow booth of brass riveted to green enamel');
    const again = await sayAwaiting(page, 'teleport saxonberg', 'A narrow booth of brass riveted to green enamel', 120_000);
    expect(again).not.toContain('You pull the lever');
    expect(again).not.toContain('The console chimes.');

    // 4 — the Square.
    await sayAwaiting(page, 'go out', 'an empty plinth of polished black stone');

    // 5 — the Post's back room is a keyed door: refused, the plate's words.
    await sayAwaiting(page, 'go northeast', 'THE SAXONBERG POST');
    await sayAwaiting(page, 'go back', /door is locked\. MODERATORS ONLY\./);

    // 6 — a coffee at the Buttonwood: the barista's words, the posted price.
    await sayAwaiting(page, 'go southwest', 'an empty plinth of polished black stone');
    await sayAwaiting(page, 'go northwest', 'A long room paneled in walnut');
    await sayAwaiting(page, 'order coffee', /The barista pours you a coffee\. That's (?:⊙2|2 zorkmids)\./, 120_000);
  } finally {
    await walker.close();
  }
});
