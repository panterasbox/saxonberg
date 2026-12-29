/**
 * ⭐ The tropes drive, step 16 — with the roster pack ABSENT, nothing
 * characterizes anyone and every act still works (the Nazi test: the kernel
 * holds no reading). The same payment and gift as `tropes.dirty.wire.test.ts`,
 * in a world whose packs omit `morality-commons`.
 *
 * ⚠ `.dirty.`: it needs a world of its own, booted with EVERY deployed pack
 * but the roster — the honest form of the step (a whole world, its trades
 * running, nobody characterized) and the one that does not rot when a pack
 * grows a dependency (a hand-picked set did, twice in a day):
 *   SAXONBERG_PACKS="$(node -e 'const p=require("./package.json");console.log(Object.keys(p.dependencies).filter(k=>k.startsWith("@saxonberg/content-")&&k!=="@saxonberg/content-morality-commons").map(k=>k.slice(19)).join(","))')" \
 *   WIRE_BOOT=1 WIRE_PORT=2014 pnpm -C packages/wire exec vitest run tests/tropes-no-roster.dirty.wire.test.ts
 * (from the repo root; a pack's directory is its name.)
 */
import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { BANK, Session, declareFile, expectOk, fundedAccount, hand, plain, uniqueHandle } from '../src/harness';

export const DIRTY_REASON = 'needs a world whose packs omit the roster';

declareFile({
  file: import.meta.url,
  packs: ['platform', 'test-fixtures'],
  dirtyReason: DIRTY_REASON,
});

let giver: Session;
let receiver: Session;
let receiverName = '';

beforeAll(async () => {
  const g = uniqueHandle('ngiver');
  const r = uniqueHandle('nrecv');
  await fundedAccount(g, 500, 'tropes no-roster drive');
  await fundedAccount(r, 1, 'tropes no-roster drive');
  giver = await Session.open(g, { startLocation: BANK });
  receiver = await Session.open(r, { startLocation: BANK });
  // By identity (`#<stuffId>`): to a stranger a person is only "a human".
  const me = await receiver.query('me', { fields: 'ref' });
  receiverName = `#${String((me[0] as { stuffId?: unknown } | undefined)?.stuffId ?? '')}`;
}, 420_000);

afterAll(() => {
  giver?.close();
  receiver?.close();
});

suite('tropes — no roster installed', () => {
  it('step 16 — a payment and a gift still work, and nobody is characterized', async () => {
    expectOk(await giver.cmd(`pay ${receiverName} 25`));
    const id = await hand(giver, '/world/testbed/thing/lamp');
    expectOk(await giver.cmd(`give #${id} to ${receiverName}`));
    await giver.listen(400);
    const told = (await (await giver.cmd('chronicle')).said()).toLowerCase();
    expect(told).not.toMatch(/asked nothing back/);
  });

  it('⭐ a faith\'s book names situations nobody ships, and reads as it does anywhere (religion W8)', async () => {
    const say = async (line: string): Promise<string> => plain(await (await giver.cmd(line)).said()).replace(/\s+/g, ' ').trim();
    expect(await say('books find bees')).toMatch(/^The Book of Jeruel \(scripture, [\d,]+ pages\)\.$/);
    expect(await say('books keep jeruel')).toBe('The Book of Jeruel is on your phone.');
    expect(await say('read jeruel judges 7 --phone')).toMatch(/^The Book of Jeruel · The Judges, chapter 7 · page [\d,]+ of [\d,]+ 1 A man named Reuben/);
    expect(await say('read jeruel --contents --phone')).toMatch(/The Names · page [\d,]+$/);
    expect(await say('read jeruel --find coat --phone')).toMatch(/^"coat" is in \d+ places in the Book of Jeruel:/);
    expect(await say('chronicle')).not.toMatch(/Judges|Jeruel/);
  });
});
