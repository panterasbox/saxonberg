/**
 * Paths — the blocking drive, W11's steps (docs/requirements/paths-requirements.md
 * § The drive, "W11 — the locality tree"), driven over the real socket.
 * Written apart from `paths.dirty.wire.test.ts` while W8 edits that file;
 * the lead folds these steps into the main drive.
 *
 * - **38a** — `office list` shows the Surveyor General, vacant, its duties
 *   with the Prime Minister (who appoints it). Pat, the Prime Minister:
 *   `office assign @dana surveyor-general`.
 * - **38b** — Dana opens `/address` in the CMS (the tree as a tree) and adds
 *   a locality, `/address/saxonberg/b-street`, covering B Street — the guild
 *   hall's street, whose places name `saxonberg/b-street` as their address.
 *   `government` in the guild hall then names it: ⚠ `government` names a
 *   locality only on its *Local law here* line (the surface has no other line
 *   that does — paths D61, a product gap), so Pat sets B Street's own sales
 *   tax with `treasury set … --at saxonberg/b-street` and the guild hall's
 *   `government` reads *(B Street)*. Alice (no seat) tries the same CMS edit
 *   and is refused, naming the Surveyor General.
 * - **38c** — at night on Market Street, the lampposts read burning: the
 *   locality settles its lighting from its new root, `/address/market-street`.
 *
 *   pnpm --filter @saxonberg/server reset:db
 *   WIRE_BOOT=1 WIRE_PORT=2047 WIRE_BOOT_TIMEOUT=1800000 \
 *     pnpm -C packages/wire exec vitest run tests/paths-w11.dirty.wire.test.ts
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { Session, declareFile, uniqueHandle, plain, expectOk, advanceToHour, SERVER_URL } from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON =
  "seats a Surveyor General, adds a B Street locality to the locality tree (a content row) and sets its sales tax " +
  "on the record (a local-law document and the Minister's deed)";

declareFile({
  file: 'paths-w11.dirty.wire.test.ts',
  // `compact-law` the Offices Act (S.11) and the Treasury and Credit Act
  // (S.1's `local: range`); `saxonberg` the city, B Street and the guild
  // hall; `eternal-city` Market Street and its lampposts; `energy` the
  // grid-lit kind and the Market Street main.
  packs: ['platform', 'compact-law', 'tpa', 'panterasbox-lounge', 'eternal-city', 'saxonberg', 'energy', 'corpo-goodkin', 'trade-haulage'],
  dirtyReason: DIRTY_REASON,
});

const GUILD_HALL = '/world/saxonberg/guild-hall/place/guild-hall';
const CORNER = '/world/eternal-city/place/corner';
const B_STREET = '/address/saxonberg/b-street';
const B_STREET_ROW = 'extends: /system/energy/idea/kind/grid-lit\ndata:\n  name: B Street\n';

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

/** One CMS REST read as `s`. */
async function cmsGet(s: Session, route: string, query: Record<string, string>): Promise<{ status: number; text: string }> {
  const res = await fetch(`${SERVER_URL()}${route}?${new URLSearchParams(query).toString()}`, { headers: { cookie: s.cookie } });
  return { status: res.status, text: await res.text() };
}

/** A CMS write of a content row in its YAML form — a create at a path with no row, else an edit. */
async function writeRow(s: Session, path: string, body: string): Promise<{ status: number; text: string }> {
  const base = SERVER_URL();
  const headers = { cookie: s.cookie };
  const { token } = (await (await fetch(`${base}/api/cms/csrf`, { headers })).json()) as { token: string };
  const { version } = (await (
    await fetch(`${base}/api/cms/stat?backend=content&path=${encodeURIComponent(path)}`, { headers })
  ).json()) as { version?: string };
  const res = await fetch(`${base}/api/cms/write`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json', 'X-CMS-CSRF': token },
    body: JSON.stringify({ backend: 'content', path, body, form: 'yaml', version: version ?? 'new' }),
  });
  return { status: res.status, text: await res.text() };
}

let pat: Session;
let dana: Session;
let alice: Session;
let carol: Session;
const record: string[] = [];

suite('paths — W11, the locality tree under /address (steps 38a–38c)', () => {
  beforeAll(async () => {
    pat = await Session.open(uniqueHandle('w11-pat'), { startLocation: GUILD_HALL, offices: ['prime-minister'] });
    dana = await Session.open(uniqueHandle('w11-dana'), { startLocation: GUILD_HALL });
    alice = await Session.open(uniqueHandle('w11-alice'), { startLocation: GUILD_HALL });
    carol = await Session.open(uniqueHandle('w11-carol'), { startLocation: CORNER });
    for (const s of [pat, dana, alice, carol]) expectOk(await s.cmd('introduce'));
  }, 600_000);

  afterAll(async () => {
    for (const s of [pat, dana, alice, carol]) if (s?.isOpen()) s.close();
    console.log(`\n── paths W11 drive record ──\n${record.join('\n')}\n`);
  }, 120_000);

  it('step 38a [instant · player] — `office list` shows the Surveyor General, appointed by the Prime Minister; the PM seats Dana', async () => {
    const offices = await say(carol, 'office list');
    expectOk(offices.r);
    expect(offices.text, offices.text).toContain('Surveyor General [executive/established] — vacant · duties with the Prime Minister');
    const seated = await say(pat, `office assign @${dana.playerId} surveyor-general`);
    expectOk(seated.r);
    expect(seated.text, seated.text).toMatch(/is now the Surveyor General, appointed by the Prime Minister\./);
    const after = await say(carol, 'office list');
    expect(after.text, after.text).toMatch(new RegExp(`Surveyor General \\[executive/established\\] — ${dana.handle}`, 'i'));
    record.push(`38a green: "${offices.text.slice(0, 140)}…" · "${seated.text}" · "${after.text.slice(0, 140)}…"`);
  }, 120_000);

  it('step 38b [instant · player] — Dana adds /address/saxonberg/b-street in the CMS; `government` in the guild hall names it; Alice is refused naming the Surveyor General', async () => {
    // Before: the guild hall's address (`saxonberg/b-street`) is Saxonberg's — no local law, nothing named.
    const before = await say(alice, 'government');
    expect(before.text, before.text).not.toContain('B Street');

    // The CMS shows the tree as a tree: /address, then Saxonberg beneath it.
    const root = await cmsGet(dana, '/api/cms/tree', { backend: 'content', path: '/address' });
    expect(root.status, root.text.slice(0, 300)).toBe(200);
    expect(root.text, root.text.slice(0, 600)).toContain('/address/saxonberg');
    expect(root.text, root.text.slice(0, 600)).toContain('/address/market-street');

    const added = await writeRow(dana, B_STREET, B_STREET_ROW);
    expect(added.status, added.text).toBe(200);
    const under = await cmsGet(dana, '/api/cms/tree', { backend: 'content', path: '/address/saxonberg' });
    expect(under.status, under.text.slice(0, 300)).toBe(200);
    expect(under.text, under.text.slice(0, 600)).toContain(B_STREET);

    // ⚠ `government` names a locality on its Local law line alone (D61): B Street's own rate.
    const set = await say(pat, 'treasury set banking.salesTaxRate 0.06 --at saxonberg/b-street');
    expect(set.text, `${set.text} ${JSON.stringify(set.r.notes).slice(0, 600)}`).toContain("B Street's sales tax is now 6% (the realm's is 8%; the Compact allows 0–15%). On the record.");
    expectOk(set.r);
    const named = await say(alice, 'government');
    expect(named.text, named.text).toContain("Local law here: sales tax 6% (B Street) — the realm's is 8%.");

    // Alice holds no seat: the same edit is refused, naming the seat that holds the tree.
    const refused = await writeRow(alice, B_STREET, `${B_STREET_ROW}  _radiusM: 400\n`);
    expect(refused.status, refused.text).toBe(403);
    expect(refused.text, refused.text).toContain('the Surveyor General');
    record.push(
      `38b green: tree /address ${root.status} · Dana added ${added.status} · "${set.text}" · government "${named.text.slice(0, 200)}" · Alice ${refused.status} "${refused.text.slice(0, 200)}"`,
    );
  }, 180_000);

  it('step 38c [short · player] — at night on Market Street the lampposts read burning: the locality settles its lighting from /address/market-street', async () => {
    const t0 = Date.now();
    await advanceToHour(22);
    const took = Math.round((Date.now() - t0) / 1000);
    carol.close();
    carol = await Session.open(carol.handle, { startLocation: CORNER });
    const look = await say(carol, 'look');
    expect(look.text, look.text).not.toMatch(/pitch dark|too dark to see/i);
    const lamps = await say(carol, 'look lampposts');
    expectOk(lamps.r);
    expect(lamps.text, lamps.text).toContain('The lamps are burning');
    record.push(`38c green (advance to 22:00 took ${took} s): "…${lamps.text.slice(-90)}"`);
  }, 900_000);
});
