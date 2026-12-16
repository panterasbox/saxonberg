import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openWorldAs, runCommand } from './helpers';

/**
 * ⭐⭐ **The energy build's live walk** — the half the wire drive cannot see.
 *
 * The wire tier (`packages/wire/tests/energy.dirty.wire.test.ts`) asserts the
 * ENVELOPE. This tier is a real Chromium against the real client, so it sees
 * what that tier structurally cannot: **what the prose actually says**, that
 * **the forms a person types parse**, and that **the card renders the light's
 * state**. It also exercises the pole-trim content (`look wires` as a room
 * Detail, the buried manhole) that only exists as rows.
 *
 * ⚠ ONE seated session that `goto`s the whole route — avatar provisioning is
 * ~10 s a mint on a loaded box, so minting per-assertion blows the budget; one
 * mint + sequential gotos is both faster and a more honest "walk". Reads the
 * TRANSCRIPT for readings/refusals and the CARD for `look`.
 */

const LOBBY = '/world/terminus/city/mayfield-row/seznick-house/lobby';
const AVENUE = '/world/terminus/city/counting-houses/avenue-block';
const SQUARE = '/world/terminus/city/market/square';
const MAYFIELD = '/world/terminus/city/mayfield-row/street';
const VALLEY_GATE = '/world/terminus/country/hearts-delight/place/valley-gate';
const HINKLEY_LANE = '/world/terminus/hills/hinkley-hills/place/lane';

async function transcript(page: Page): Promise<string> {
  return page.getByTestId('terminal').innerText();
}

/** Run `cmd`, wait for a reply matching `reply`; return the new transcript. */
async function sayAwaiting(
  page: Page,
  cmd: string,
  reply: RegExp,
  timeout = 40_000,
): Promise<string> {
  const before = await transcript(page);
  await runCommand(page, cmd);
  await expect
    .poll(async () => (await transcript(page)).slice(before.length), { timeout })
    .toMatch(reply);
  return (await transcript(page)).slice(before.length);
}

/** Run `cmd` and return what it added to the transcript once the echo lands. */
async function say(page: Page, cmd: string): Promise<string> {
  const before = await transcript(page);
  await runCommand(page, cmd);
  await expect
    .poll(async () => (await transcript(page)).length, { timeout: 20_000 })
    .toBeGreaterThan(before.length);
  return (await transcript(page)).slice(before.length);
}

/** The inspection cards' bodies, newest last. */
async function cards(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('h3')].map((h) => {
      const box =
        h.closest('article,section,div[class*=card],div[class*=Card]') ??
        h.parentElement;
      return box ? (box as HTMLElement).innerText : '';
    }),
  );
}

/**
 * Re-issue `look <what>` each poll tick until a card matches `matching`, and
 * return it. `look` is idempotent, so re-looking is safe — and necessary after
 * a state change (switch, sever, splice), where the first look can land before
 * the new state has rendered and a one-shot look would read a stale card.
 */
async function lookFor(
  page: Page,
  what: string,
  matching: RegExp,
  timeout = 30_000,
): Promise<string> {
  let body = '';
  await expect
    .poll(
      async () => {
        await runCommand(page, `look "${what}"`);
        body = (await cards(page)).reverse().find((c) => matching.test(c)) ?? '';
        return body;
      },
      { timeout, intervals: [500, 1000, 2000] },
    )
    .toMatch(matching);
  return body;
}

/** Teleport (a seated `goto`) and wait for the room card/echo to settle. */
async function goTo(page: Page, path: string, here: RegExp): Promise<void> {
  await sayAwaiting(page, `goto ${path}`, here);
}

const NOT_FOUND =
  /don't see|can't see|don't understand|nothing (here|like that)|known command shape|too many arguments/i;

test.describe('the energy build, in a browser', () => {
  // One session, one long walk — give it room for ~10 gotos × cold standups.
  test('⭐⭐ the grid drive — electric home, the trimmed line, sever/splice, the derived epochs', async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    // `goto` asks the destination's title: seated on each committee the
    // route crosses — a seat, not a credential (wizard-axis D13).
    const w = await openWorldAs(browser, 'energy-walk', {
      startLocation: LOBBY,
      committees: [
        '/world/terminus',
        '/world/terminus/city/mayfield-row/seznick-house',
        '/world/terminus/country/hearts-delight',
        '/world/terminus/hills/hinkley-hills',
      ],
    });
    const { page } = w;
    try {
      // ── 1. The home reads electric, and its lobby's lights are on ──
      const lobby = await sayAwaiting(page, 'analyze grid', /locality/i);
      expect(lobby).toMatch(/electric locality/i);
      expect(lobby).toMatch(/domestic/i);
      expect(lobby).toMatch(/live/i);
      // ⭐ The lobby's light is a property of the room (alpha-places W10): a
      // room DETAIL, so it renders to the TRANSCRIPT, not an inspection card.
      // The power-state demonstration below — on → sever darkens → splice
      // relights — is the energy contribution.
      expect(await sayAwaiting(page, 'look light', /The lights are on\./)).toMatch(
        /The lights are on\./,
      );

      // ── 2. A trimmed street: the line is a Detail, not an object ──
      // The square lost its pole; the overhead line is a ROOM DETAIL now, so it
      // renders to the TRANSCRIPT (not an inspection card), bound by the words a
      // person types. `line` is the same detail under its other keyword.
      await goTo(page, SQUARE, /square|market/i);
      expect(await sayAwaiting(page, 'look wires', /cable|feeder|overhead/i)).toMatch(
        /cable|feeder|overhead/i,
      );
      expect(await say(page, 'look line'), '"look line"').not.toMatch(NOT_FOUND);
      // Presence + liveness still derive from the parcel — no pole needed.
      expect(await sayAwaiting(page, 'analyze grid', /locality/i)).toMatch(
        /electric locality[\s\S]*live/i,
      );

      // ── 3. The Mayfield spur keeps a BURIED manhole; its trace runs clear ──
      await goTo(page, MAYFIELD, /mayfield/i);
      expect(await lookFor(page, 'manhole', /manhole|cover|iron/i)).toMatch(
        /manhole|cover/i,
      );
      expect(await sayAwaiting(page, 'analyze grid manhole', /line/i)).toMatch(
        /clear back to its source|the line:/i,
      );

      // ── 4. Sever at the avenue → the lobby's lights go dark → splice ──
      await goTo(page, AVENUE, /avenue|counting/i);
      expect(await sayAwaiting(page, 'analyze grid', /locality/i)).toMatch(
        /live/i,
      );
      expect(await sayAwaiting(page, 'sever', /sever|cut/i)).toMatch(
        /sever|cut/i,
      );

      await goTo(page, LOBBY, /lobby|Seznick/i);
      expect(await sayAwaiting(page, 'analyze grid', /locality/i)).toMatch(
        /dark/i,
      );
      await sayAwaiting(page, 'look light', /no power/i);

      await goTo(page, AVENUE, /avenue|counting/i);
      await sayAwaiting(page, 'splice', /splice|restore|join|back/i);
      await goTo(page, LOBBY, /lobby|Seznick/i);
      await sayAwaiting(page, 'look light', /The lights are on\./);

      // ── 5. The epoch is derived — gas-lit valley, off-grid hills ──
      await goTo(page, VALLEY_GATE, /valley|gate|delight/i);
      expect(await sayAwaiting(page, 'analyze grid', /locality/i)).toMatch(
        /gas-lit locality/i,
      );
      // The gas lamps are a room DETAIL (transcript, not a card) naming the oil.
      expect(await sayAwaiting(page, 'look lamps', /oil|gas/i)).toMatch(
        /oil|gas/i,
      );

      await goTo(page, HINKLEY_LANE, /hinkley|lane/i);
      const hinkley = await sayAwaiting(page, 'analyze grid', /locality/i);
      expect(hinkley).toMatch(/off-grid locality/i);
      expect(hinkley).toMatch(/no grid power/i);
    } finally {
      await w.close();
    }
  });
});
