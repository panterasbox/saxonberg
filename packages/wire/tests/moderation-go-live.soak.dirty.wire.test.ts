/**
 * The moderation go-live SOAK drive — the span steps, for the soak lane after
 * merge (`pnpm wire:soak moderation-go-live`). Never blocks a merge.
 *
 * The requirements' soak step is *a 7-day network ban and a 3-day account ban
 * end on their own after the real days pass; a three-week hold ends at the
 * two-week backstop*. Their staged twins are the blocking drive's steps 11, 16
 * and 17, which MOVE the sanction clock. Here nothing moves it: the settings
 * are dialed to minutes and the drive WAITS on the wall clock, so the only
 * thing that can end an act is time — the lane's proof that no act needs
 * anyone to lift it.
 *
 * S1 · an account ban and a network ban (the network default dialed to
 *      minutes) end by themselves: the door lets the account in, and a new
 *      account from the banned address signs up.
 * S2 · a constable's three-week mute, with the backstop dialed to minutes, is
 *      cut to the backstop and ends there: the muted person speaks again.
 *
 * ⚠ `.dirty.`: it writes moderation record rows (append-only) and changes
 * three settings, which it puts back.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { Session, declareFile, uniqueHandle, plain, expectOk, PLAZA } from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON =
  'writes moderation record rows (append-only) and dials three moderation settings, which it puts back';

declareFile({
  file: 'moderation-go-live.soak.dirty.wire.test.ts',
  // `saxonberg` ships the Moderators' Guild a constable is hired from (hiring W4; alpha-places D23).
  packs: ['platform', 'test-fixtures', 'generic-objects', 'saxonberg'],
  dirtyReason: DIRTY_REASON,
});

const SOAK = process.env.WIRE_SOAK === '1';

/** The shipped values the drive puts back (`moderation.yaml`). */
const SHIPPED: ReadonlyArray<readonly [string, string]> = [
  ['moderation.default.network', '7d'],
  ['moderation.holdBackstop', '14d'],
];

/** A TEST-NET-3 address of this run's own — never the machine's. */
const ADDR = `203.0.113.${(Date.now() % 250) + 1}`;

const squash = (t: string): string => plain(t).replace(/\s+/g, ' ').trim();

function reasonOf(r: CommandResult): string | null {
  for (const n of r.notes as Array<{ kind?: string; reason?: string }>) {
    if (n.kind === 'refused' || n.kind === 'command-rejected' || n.kind === 'controller-rejected') {
      return n.reason ?? n.kind ?? null;
    }
  }
  return null;
}

async function said(s: Session, line: string): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const r = await s.cmd(line);
  return { r, text: squash(await r.said()) };
}

/** Wait on the WALL clock — the point of the soak. */
const wait = (ms: number): Promise<void> => new Promise((res) => setTimeout(res, ms));

let founder: Session;
const opened: Session[] = [];

suite.skipIf(!SOAK)('moderation go-live — the soak drive (acts end on the wall clock)', () => {
  beforeAll(async () => {
    founder = await Session.open('founder', { startLocation: PLAZA });
    opened.push(founder);
    // Nothing may move the clock in this file.
    await founder.cmd('testharness sanction-clock clear');
  }, 300_000);

  afterAll(async () => {
    for (const [key, value] of SHIPPED) await founder?.cmd(`testharness setting ${key} ${value}`).catch(() => undefined);
    for (const s of opened) if (s.isOpen()) s.close();
  }, 120_000);

  it('S1 · an account ban and a network ban end by themselves on the wall clock', async () => {
    const name = uniqueHandle('mgls-iffy');
    const iffy = await Session.open(name, { startLocation: PLAZA, forwardedFor: ADDR });
    opened.push(iffy);
    expectOk(await founder.cmd('testharness setting moderation.default.network 3m'));

    const account = await said(founder, `mod ban ${name} --account --for 2m --rule 2 --yes`);
    expectOk(account.r);
    expect(account.text, account.text).toMatch(/banned someone in the realm under rule 2 for 2 minutes/);
    // The session ends; the network ban takes the default, dialed to minutes.
    await wait(2_000);
    const network = await said(founder, `mod ban ${name} --network --yes`);
    expectOk(network.r);
    expect(network.text, network.text).toMatch(/for 3 minutes/);

    await expect(
      Session.open(uniqueHandle('mgls-alt'), { startLocation: PLAZA, forwardedFor: ADDR }),
    ).rejects.toThrow(/moderation-signup-refused/);

    // Nobody lifts anything. Wait past both ends.
    await wait(3 * 60_000 + 20_000);

    const back = await Session.open(name, { startLocation: PLAZA, forwardedFor: ADDR });
    opened.push(back);
    expect(back.isOpen(), 'the account ban ended by itself').toBe(true);
    const alt = await Session.open(uniqueHandle('mgls-alt'), { startLocation: PLAZA, forwardedFor: ADDR });
    opened.push(alt);
    expect(alt.isOpen(), 'the network ban ended by itself').toBe(true);

    const log = await said(founder, 'conduct log');
    expect(log.text, '⛔ nothing wrote a lift').not.toMatch(/\(lifted\)/);
  }, 900_000);

  it('S2 · a three-week hold is cut to the backstop and ends there', async () => {
    expectOk(await founder.cmd('testharness setting moderation.holdBackstop 2m'));
    const seat = await Session.open(uniqueHandle('mgls-dee'), { startLocation: PLAZA });
    const bea = await Session.open(uniqueHandle('mgls-bea'), { startLocation: PLAZA, accountAgeS: 86_400 });
    opened.push(seat, bea);
    // Names resolve only for people the speaker knows: introduce both before
    // the founder appoints the seat and the seat mutes Bea (court.dirty does
    // the same). Without it `house appoint <handle>` is `no-target` (#239).
    for (const s of [seat, bea]) expectOk(await s.cmd('introduce'));
    // ⭐ A constable is hired from the Moderators' Guild (hiring W4): admit
    // the seat as a member first — the founder, as Prime Minister, carries the vacant Clerk of the Courts' duties as the guild's caretaker (archive D52).
    expectOk(await founder.cmd(`house appoint ${seat.handle} to member at /guild/moderators`));
    expectOk(await founder.cmd(`house appoint ${seat.handle} to constable at /compact/executive/organization/constabulary`));

    const hold = await said(seat, `mod mute ${bea.handle} --realm --for 3w`);
    expectOk(hold.r);
    expect(hold.text, hold.text).toMatch(/a constable muted someone in the realm uncited for 2 minutes/);
    expect(hold.text, hold.text).toMatch(/Cut to the .+ backstop/);
    expect(reasonOf((await said(bea, 'say still held')).r)).toBe('moderation-muted');

    await wait(2 * 60_000 + 20_000);

    const free = await said(bea, 'say the backstop ended it');
    expect(reasonOf(free.r), JSON.stringify(free.r.notes)).toBeNull();
    expectOk(free.r);
  }, 600_000);
});
