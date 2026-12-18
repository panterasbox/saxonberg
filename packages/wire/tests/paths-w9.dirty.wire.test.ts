/**
 * Paths — the blocking drive, W9's steps (docs/requirements/paths-requirements.md
 * § The drive, "W9 — local law"), driven over the real socket. Written apart
 * from `paths.dirty.wire.test.ts` while W8 edits that file; the lead folds
 * these steps into the main drive.
 *
 * - **35** — Pat, the Prime Minister carrying the vacant Minister of
 *   Finance's seat: `treasury set banking.salesTaxRate 0.05 --at
 *   market-street` succeeds with the transcript's line; `0.20` is refused
 *   citing the range; `config … --at market-street` is refused naming who
 *   sets it.
 * - **36** — Alice (staged as Dave's Bar's buyer — every Market Street
 *   counter is trade only) buys six coffees at the grocer: the sale's tax leg
 *   is Market Street's 5% of the sale (the realm's 8% would differ), from the
 *   grocer's account. `government` on Market Street prints the local-law line;
 *   in Saxonberg Square it does not.
 *
 *   pnpm --filter @saxonberg/server reset:db
 *   WIRE_BOOT=1 WIRE_PORT=2039 WIRE_BOOT_TIMEOUT=1800000 \
 *     pnpm -C packages/wire exec vitest run tests/paths-w9.dirty.wire.test.ts
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { Session, declareFile, uniqueHandle, plain, expectOk, storedRows, stage } from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON =
  "sets Market Street's sales tax on the record (a local-law document and the Minister's deed) and buys at its grocer " +
  "on Dave's Bar's house account";

declareFile({
  file: 'paths-w9.dirty.wire.test.ts',
  // `compact-law` the Treasury and Credit Act (S.1's `local: range`);
  // `eternal-city` Market Street, its grocer and its 5%; the lounge Dave's
  // Bar's house (the staged buyer); `saxonberg` the square.
  packs: ['platform', 'compact-law', 'tpa', 'panterasbox-lounge', 'eternal-city', 'saxonberg', 'energy', 'corpo-goodkin', 'trade-haulage'],
  dirtyReason: DIRTY_REASON,
});

const CORNER = '/world/eternal-city/place/corner';
const GROCER = '/world/eternal-city/grocer/place/grocer';
const SQUARE = '/world/saxonberg/place/square';
const BAR_HOUSE = '/world/lounge/idea/business';
const AVATAR = '/platform/agent/Avatar/';

const squash = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .replace(/ ([.,;:!?])/g, '$1')
    .trim();

async function say(s: Session, line: string, ms = 600): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const r = await s.cmd(line);
  const text = squash(`${await r.said()} ${await s.listen(ms).catch(() => '')}`);
  return { r, text };
}

let pat: Session;
let alice: Session;
let carol: Session;
const record: string[] = [];

suite('paths — W9, local law (steps 35–36)', () => {
  beforeAll(async () => {
    pat = await Session.open(uniqueHandle('w9-pat'), { startLocation: CORNER, offices: ['prime-minister'] });
    alice = await Session.open(uniqueHandle('w9-alice'), { startLocation: GROCER });
    carol = await Session.open(uniqueHandle('w9-carol'), { startLocation: CORNER });
    for (const s of [pat, alice, carol]) expectOk(await s.cmd('introduce'));
  }, 600_000);

  afterAll(async () => {
    for (const s of [pat, alice, carol]) if (s?.isOpen()) s.close();
    console.log(`\n── paths W9 drive record ──\n${record.join('\n')}\n`);
  }, 120_000);

  it('step 35 [instant · player] — Pat sets Market Street\'s sales tax; 0.20 is refused citing the range; `config … --at` names who sets it', async () => {
    const set = await say(pat, 'treasury set banking.salesTaxRate 0.05 --at market-street');
    expectOk(set.r);
    expect(set.text, set.text).toContain(
      "Market Street's sales tax is now 5% (the realm's is 8%; the Compact allows 0–15%). On the record.",
    );
    const over = await say(pat, 'treasury set banking.salesTaxRate 0.20 --at market-street');
    expect(over.r.status, over.text).not.toBe('ok');
    expect(over.text, over.text).toContain('The Compact allows a sales tax between 0% and 15%.');
    const config = await say(pat, 'config banking.salesTaxRate 0.05 --at market-street');
    expect(config.r.status, config.text).not.toBe('ok');
    expect(config.text, config.text).toContain(
      'The sales tax is set by the Minister of Finance (Treasury and Credit Act, S.1): `treasury set`.',
    );
    // The value is a document at Market Street's path, and the realm's row is untouched.
    const kept = storedRows('documents', { kind: 'local-law' });
    expect(kept.map((d) => [d.path, (d.data as { value?: string }).value]), JSON.stringify(kept)).toContainEqual([
      '/stuff/idea/Locality/terminus/market-street/banking.salesTaxRate',
      '0.05',
    ]);
    const realm = await say(pat, 'config banking.salesTaxRate');
    expect(realm.text, realm.text).toContain('0.08');
    record.push(`35 green: "${set.text}" · "${over.text}" · "${config.text}"`);
  }, 180_000);

  it('step 36 [instant · player] — a Market Street sale is taxed at 5%; `government` there prints the local-law line, in Saxonberg Square none', async () => {
    // Every Market Street counter is trade only: Alice buys as Dave's Bar's
    // buyer (the eternal-city drive's staging), on the house's account.
    await stage(BAR_HOUSE, 'appoint', { $character: alice.handle }, 'head-bartender');
    expect((await say(alice, 'wallet use house')).text).toMatch(/house account of Dave's Bar/);
    const buy = await say(alice, 'buy coffee 6');
    expect(buy.r.status, buy.text).toBe('ok');
    expect(buy.text, buy.text).toMatch(/The register rings\./);
    // The sale's own posting: 36 zorkmids of sales and its tax legs, one
    // transaction (money-sweep W4).
    const mine = storedRows('bank_ledger', { actor: `${AVATAR}${alice.playerId}`, category: 'sales' });
    const sale = mine.sort((a, b) => Number(b.realAt ?? 0) - Number(a.realAt ?? 0))[0];
    expect(sale, JSON.stringify(mine)).toBeDefined();
    const legs = storedRows('bank_ledger', { txId: sale!.txId });
    const taxable = legs.filter((l) => l.category === 'sales').reduce((n, l) => n + Number(l.amount), 0);
    const tax = legs.filter((l) => l.category === 'tax').reduce((n, l) => n + Number(l.amount), 0);
    // Ledger amounts are in the ledger's minor unit (36 zorkmids = 3600).
    expect(taxable, JSON.stringify(legs)).toBeGreaterThan(0);
    expect(tax, JSON.stringify(legs)).toBe(Math.floor(taxable * 0.05));
    expect(Math.floor(taxable * 0.08), 'the realm rate would differ').not.toBe(tax);

    const here = await say(carol, 'government');
    expect(here.text, here.text).toContain("Local law here: sales tax 5% (Market Street) — the realm's is 8%.");
    const square = await Session.open(uniqueHandle('w9-dora'), { startLocation: SQUARE });
    try {
      expectOk(await square.cmd('introduce'));
      const there = await say(square, 'government');
      expect(there.text, there.text).not.toContain('Local law here');
      record.push(`36 green: tax ${tax} on ${taxable} (legs ${legs.length}) · Market Street "${here.text}" · the square "${there.text}"`);
    } finally {
      square.close();
    }
  }, 300_000);
});
