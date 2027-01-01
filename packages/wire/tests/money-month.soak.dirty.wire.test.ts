/**
 * ⭐ **The money sweep — the soak drive** (money-sweep requirements § Soak
 * drive): *"a month of the launch world's economy (businesses, wages, fares,
 * deaths, restarts nightly) with the boot audit's residual near zero every
 * night and no surplus alarm."* The soak lane runs it after merge
 * (`pnpm wire:soak money-month`, `WIRE_SOAK=1`); `pnpm wire` / `wire:dirty`
 * exclude `*.soak.*`. Never `/build`, a review round or `/finalize`.
 *
 *  S1 · span — thirty game days. Each day: a newcomer arrives (the Arrival
 *       Note's coin) and buys a coffee at the Buttonwood (a business, a sale);
 *       a host works two hours at the testbed hall and clocks off (a wage —
 *       in coin, unbanked); a rider takes the testbed's paid TPA hop (a fare);
 *       every seventh day a body dies carrying coin and takes `passage`, and
 *       its coin is picked up off the corpse. The NPC economy runs on its
 *       own through the jumps. Then the night: `restartWorld()`, and
 *       `reserve supply` must read *In balance.*, its boot audit a write-off
 *       whose residual is at most `MONEY_SOAK_RESIDUAL_MAX` hundredths
 *       (default 100, ⊙1.00), and no `OUT OF BALANCE` line, ever.
 *
 * Its staged twin is the blocking drive's step 13 (`money-sweep.dirty`).
 */

import { describe as suite, it, expect, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  arrive,
  hand,
  restartWorld,
  advanceLiving,
  advanceToHour,
  isOwnedTestWorld,
  TESTBED,
  PLAZA,
  HALL,
  WORKS,
} from '../src/harness';

export const DIRTY_REASON =
  'issues thirty Arrival Notes, buys coffee, pays wages and fares, kills a body a week and restarts the world ' +
  'thirty times — money and records that stay in the world';

declareFile({
  file: 'money-month.soak.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'saxonberg', 'tpa', 'trade-hospitality', 'nature'],
  dirtyReason: DIRTY_REASON,
});

const BUTTONWOOD = '/world/saxonberg/buttonwood/place/buttonwood';
const COIN = '/platform/thing/issued/Coin';
const CARD = '/system/tpa/thing/travel-card';
const DAYS = Number(process.env.MONEY_SOAK_DAYS ?? '30');
const RESIDUAL_MAX = Number(process.env.MONEY_SOAK_RESIDUAL_MAX ?? '100');

const squash = (t: string): string => plain(t).replace(/\s+/g, ' ').trim();
const open = new Map<string, Session>();
const nights: string[] = [];

async function at(handle: string, place: string, opts: Record<string, unknown> = {}): Promise<Session> {
  open.get(handle)?.close();
  const s = await Session.open(handle, { startLocation: place, ...opts });
  open.set(handle, s);
  await s.drainProse();
  await s.cmd('wake');
  await s.drainProse();
  return s;
}

async function say(s: Session, line: string): Promise<string> {
  await s.drainProse();
  return squash(`${await (await s.cmd(line)).said()} ${await s.listen(400).catch(() => '')}`);
}

function closeAll(): void {
  for (const s of open.values()) if (s.isOpen()) s.close();
  open.clear();
}

/** One night's audit: balanced, the write-off's residual small, never a surplus. */
async function audit(day: number): Promise<void> {
  const founder = await at('founder', HALL);
  const block = plain(await (await founder.cmd('reserve supply')).said());
  const line = /Last boot audit \(\d\d:\d\d\): (?:⊙([\d,.]+) written off — (\d+) attributed \(destroyed coin\), ⊙([\d,.]+) residual\.|incomplete — nothing written off\.)/.exec(block);
  nights.push(`day ${day}: ${line?.[0] ?? '(no audit line)'}`);
  console.info(`[money-month soak] day ${day}: ${squash(block).slice(-240)}`);
  expect(block, block).not.toMatch(/OUT OF BALANCE/);
  expect(block, block).toMatch(/^In balance\.$/m);
  expect(line, `day ${day}: the boot audit ran — ${block}`).toBeTruthy();
  expect(line![0], `day ${day}: the audit read every record`).not.toMatch(/incomplete/);
  const residual = Math.round(Number(line![3]!.replace(/,/g, '')) * 100);
  expect(residual, `day ${day}: residual ${residual} hundredths`).toBeLessThanOrEqual(RESIDUAL_MAX);
}

afterAll(() => {
  closeAll();
  console.log(`\n── money-month soak record ──\n${nights.join('\n')}\n`);
});

suite.skipIf(!isOwnedTestWorld())('money month — the soak drive', () => {
  it(`S1 (span) — ${DAYS} game days of the economy, a restart each night: balanced, residual near zero, no surplus`, async () => {
    const wiz = uniqueHandle('mm-wiz');
    for (let day = 1; day <= DAYS; day++) {
      await advanceToHour(10);
      // A newcomer and a coffee: a business's sale from the Arrival Note's coin.
      const guest = await at(uniqueHandle(`mm-g${day}`), BUTTONWOOD);
      await arrive(guest);
      const coffee = await say(guest, 'order coffee');
      expect(coffee, `day ${day}: ${coffee}`).toMatch(/pours you a coffee|That's ⊙/);

      // A wage: two hours at the hall, unbanked — paid in coin.
      const host = await at(uniqueHandle(`mm-h${day}`), HALL);
      await say(host, 'job apply for host');
      await say(host, 'clock on');
      await advanceLiving('2 hours', [guest, host]);
      const off = await say(host, 'clock off');
      expect(off, `day ${day}: ${off}`).toMatch(/You clock off at the testbed hall\./);

      // A fare: the testbed's paid hop, plaza → hall, in coin.
      const rider = await at(uniqueHandle(`mm-r${day}`), HALL);
      await hand(rider, CARD);
      await say(rider, 'tpa register');
      const gate = await at(rider.handle, PLAZA);
      await hand(gate, COIN, { quantity: 4000 });
      const rode = await say(gate, 'teleport hall');
      expect(rode, `day ${day}: ${rode}`).not.toMatch(/can't cover/);

      // A death a week: coin on the body, passage, the coin taken back off the corpse.
      if (day % 7 === 0) {
        const w = await at(wiz, HALL, { wizard: true, committees: [TESTBED] });
        const v = await at(uniqueHandle(`mm-d${day}`), WORKS);
        await hand(v, COIN, { quantity: 10000 });
        await say(w, `testharness body-kill ${v.handle}`);
        const shade = await at(v.handle, WORKS);
        await say(shade, 'passage').catch(() => '');
        const again = await at(v.handle, WORKS);
        await say(again, 'search body');
        const got = await say(again, 'get zorkmids from body');
        expect(got, `day ${day}: ${got}`).toMatch(/You get .*⊙100\.00/);
      }

      // The rest of the day lived, then the night: a restart and its audit.
      await advanceLiving('20 hours', [...open.values()]);
      closeAll();
      await restartWorld();
      await audit(day);
    }
  }, DAYS * 30 * 60_000);
});
