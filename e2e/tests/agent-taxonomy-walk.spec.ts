import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openWorldAs, runCommand } from './helpers';

/**
 * ⭐ The agents pass, WALKED (review question B3) — the player-facing
 * steps of `packages/wire/tests/agent-taxonomy.dirty.wire.test.ts` in a
 * browser, once, at code-complete:
 *
 *   1. a person still looks dressed — the testbed smith wears the person
 *      kind's plain clothes AND her seat's jacket, read off her `look`;
 *   9. a kind cannot be cloned — `clone /stuff/agent/person` is refused
 *      with the reason row's line, on the terminal a person reads.
 *
 * (Step 5, the opening that names its duties, was cut with W6.)
 */

const WORKS = '/world/testbed/place/works';

async function transcript(page: Page): Promise<string> {
  return page.getByTestId('terminal').innerText();
}

/** Run `cmd`, wait for a reply matching `reply`; return what it added. */
async function sayAwaiting(page: Page, cmd: string, reply: RegExp, timeout = 40_000): Promise<string> {
  const before = await transcript(page);
  await runCommand(page, cmd);
  await expect
    .poll(async () => (await transcript(page)).slice(before.length), { timeout })
    .toMatch(reply);
  return (await transcript(page)).slice(before.length);
}

test.describe('agent taxonomy — walked', () => {
  test('⭐ step 1: the smith is dressed by her kind and her seat', async ({ browser }) => {
    const { page } = await openWorldAs(browser, 'at-walk', { startLocation: WORKS });
    const said = await sayAwaiting(page, 'look smith', /jacket/i);
    expect(said).toMatch(/shirt/i);
    expect(said).toMatch(/trousers/i);
  });

  test('⭐ step 9: a kind is refused, in words', async ({ browser }) => {
    const { page } = await openWorldAs(browser, 'at-walk-wiz', {
      startLocation: WORKS,
      wizard: true,
      committees: ['/world/testbed'],
    });
    const said = await sayAwaiting(page, 'clone /stuff/agent/person --here', /kind, not a thing/i);
    expect(said).toMatch(/Clone a row that extends it/);
  });
});
