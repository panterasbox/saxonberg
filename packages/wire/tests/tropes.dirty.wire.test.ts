/**
 * ⭐⭐ The tropes drive (build 1) — the exit criterion, over the wire against
 * a booted world with the commons roster installed.
 *
 * Tests build state; this USES it: a ledger row written by a player's verb
 * saves, hands ITSELF to the matcher (`afterSave` → `NarrativeApi.recorded`,
 * which re-reads the stored row), the roster's trope documents load from
 * the installed pack, the trope closes, and its telling lands in the
 * chooser's chronicle — then survives a restart. Requirements steps
 * covered: 3 (give a good / lend it), 4 (pay for nothing), 17 (restart);
 * step 16 (no roster) is `tropes-no-roster.dirty.wire.test.ts`.
 *
 * ⚠ `.dirty.`: it restarts its world.
 *   WIRE_BOOT=1 WIRE_PORT=2014 pnpm -C packages/wire exec vitest run tests/tropes.dirty.wire.test.ts
 */
import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { BANK, Session, declareFile, expectOk, fundedAccount, hand, restartWorld, uniqueHandle } from '../src/harness';

export const DIRTY_REASON = 'restarts its world to prove a trope survives one';

declareFile({
  file: import.meta.url,
  packs: ['platform', 'test-fixtures', 'morality-commons'],
  dirtyReason: DIRTY_REASON,
});

const GIFT = /asked nothing back/i;
const LAMP = '/world/testbed/thing/lamp';

let giver: Session;
let receiver: Session;
let lender: Session;
const handles = { giver: uniqueHandle('tgiver'), receiver: uniqueHandle('trecv'), lender: uniqueHandle('tlend') };
let receiverName = '';

async function nameOf(s: Session): Promise<string> {
  // By identity (`#<stuffId>`): to a stranger a person is only "a human".
  const me = await s.query('me', { fields: 'ref' });
  return `#${String((me[0] as { stuffId?: unknown } | undefined)?.stuffId ?? '')}`;
}

/** The chooser's chronicle, after the matcher (it runs off the act's path) has had its turn. */
async function chronicle(s: Session): Promise<string> {
  await s.listen(400);
  return (await (await s.cmd('chronicle')).said()).toLowerCase();
}

const gifts = (text: string): number => (text.match(/asked nothing back/g) ?? []).length;

beforeAll(async () => {
  await fundedAccount(handles.giver, 500, 'tropes drive');
  await fundedAccount(handles.receiver, 1, 'tropes drive');
  giver = await Session.open(handles.giver, { startLocation: BANK });
  receiver = await Session.open(handles.receiver, { startLocation: BANK });
  lender = await Session.open(handles.lender, { startLocation: BANK });
  receiverName = await nameOf(receiver);
}, 420_000);

afterAll(() => {
  giver?.close();
  receiver?.close();
  lender?.close();
});

suite('tropes — a beat a player makes is read by the roster', () => {
  it('step 4 — paying someone for nothing is *The Gift*, told in the payer\'s chronicle', async () => {
    expect(gifts(await chronicle(giver))).toBe(0);
    expectOk(await giver.cmd(`pay ${receiverName} 25`));
    expect(await chronicle(giver)).toMatch(GIFT);
  });

  it('step 3 — giving a good you own passes its title, and is *The Gift* too', async () => {
    const before = gifts(await chronicle(giver));
    const id = await hand(giver, LAMP);
    expectOk(await giver.cmd(`give #${id} to ${receiverName}`));
    expect(gifts(await chronicle(giver))).toBe(before + 1);
  });

  it('step 3 — `give … --lend` hands it over and keeps it yours: no gift', async () => {
    const id = await hand(lender, LAMP);
    expectOk(await lender.cmd(`give #${id} to ${receiverName} --lend`));
    expect(gifts(await chronicle(lender))).toBe(0);
  });
});

suite('tropes — a restart loses nothing', () => {
  it('step 17 — after a restart the telling is still there, and a fresh matcher still reads', async () => {
    const before = gifts(await chronicle(giver));
    giver.close();
    receiver.close();
    lender.close();
    await restartWorld();
    giver = await Session.open(handles.giver, { startLocation: BANK });
    receiver = await Session.open(handles.receiver, { startLocation: BANK });
    lender = await Session.open(handles.lender, { startLocation: BANK });
    receiverName = await nameOf(receiver);
    expect(gifts(await chronicle(giver))).toBe(before);
    expectOk(await giver.cmd(`pay ${receiverName} 5`));
    expect(gifts(await chronicle(giver))).toBe(before + 1);
  }, 1_200_000);
});
