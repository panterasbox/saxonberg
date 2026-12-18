/**
 * ⭐⭐ **The capital faucet — the blocking drive** (capital-faucet
 * requirements § The drive, steps 1–14, and the merit award of one standing
 * — rulings 14–16), against the real socket. The verbs are `standing`'s.
 *
 * Real-dollar support given while the stream is live becomes alpha capital
 * standing under posted terms. The drive stands up a streamer on air (a
 * Rodney program on a staged Twitch channel, with staged Kick and YouTube),
 * names that host's channels as the receiving ones (the split rows'
 * `channel`, staged by `forceDocument` — the Receiver-General's edit), and
 * sends support through the REAL readers.
 *
 * Paces: every step instant or staged; none waits on the clock. Step 13 is
 * the harness restart; step 14 the nightly reset forced
 * (`TestHooks.forceReset`). Step 12's count is the floor's read through its
 * staged twin (`TestHooks.capitalCount` — the floor's verbs are build-1's).
 *
 * ⚠ Every checkpoint asserts the SENTENCE, never only "not refused" (B2).
 *
 * Run: `WIRE_BOOT=1 WIRE_PORT=<port> WIRE_BOOT_TIMEOUT=2400000 npx vitest run
 * tests/capital-faucet.dirty.wire.test.ts` — `reset:db` first, every full run.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import WebSocket from 'ws';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  restartWorld,
  forceDocument,
  forceReset,
  PLAZA,
  SERVER_URL,
} from '../src/harness';

export const DIRTY_REASON =
  'writes capital ledger lines (a kept collection the nightly reset never touches), posts the alpha terms, ' +
  'rewrites the three capital split rows with a run channel and the terms draft at rate 2, tunes the outro, ' +
  'and FORCES the nightly reset (step 14)';

declareFile({
  file: 'capital-faucet.dirty.wire.test.ts',
  packs: ['platform', 'compact-law', 'test-fixtures'],
  dirtyReason: DIRTY_REASON,
});

/** A run-unique suffix for staged logins and ids. */
const RUN = String(Date.now() % 1_000_000);

/** Plain, one-spaced text, as a player reads it. */
const squash = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

async function post(route: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await fetch(`${SERVER_URL()}${route}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const out = (await res.json()) as Record<string, unknown>;
  if (!res.ok) throw new Error(`${route} failed (${res.status}): ${JSON.stringify(out)}`);
  return out;
}

const twitch = (op: string, spec: Record<string, unknown> = {}) => post('/auth/test-twitch', { op, ...spec });
const platform = (service: 'kick' | 'youtube', op: string, spec: Record<string, unknown> = {}) =>
  post('/auth/test-platform', { service, op, ...spec });
const capitalCount = (handles: string[]) => post('/auth/test-capital-count', { handles }) as Promise<{ total: number; each: Record<string, number> }>;

/** The staged twitch user id test-login gives a handle's linked Twitch account. */
const linkedId = (handle: string): string => `e2e:${handle.replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'default'}`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Poll until `ok` answers true, or fail after `ms`. */
async function until(what: string, ok: () => Promise<boolean>, ms = 20_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!(await ok())) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
    await sleep(500);
  }
}

/** What a command answered, as one plain string. */
async function said(s: Session, line: string): Promise<string> {
  return squash(await (await s.cmd(line)).said());
}

/** The raw overlay token a `rodney token` line printed (shown once). */
async function overlayToken(s: Session): Promise<string> {
  const r = await s.cmd('rodney token');
  expectOk(r);
  const token = plain(await r.said()).split(/\s+/).find((w) => /^[A-Za-z0-9_-]{40,}$/.test(w));
  if (!token) throw new Error('no overlay token');
  return token;
}

/** The overlay's socket: its read is what opens the host's own channel reads (broadcast D12). */
async function openOverlay(token: string): Promise<WebSocket> {
  const ws = new WebSocket(`${SERVER_URL().replace(/^http/, 'ws')}/?broadcast=${encodeURIComponent(token)}`);
  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', reject);
  });
  return ws;
}

/**
 * The three split rows as the platform pack ships them, with the run's
 * receiving channel — the Receiver-General's one edit (F4). Kept beside the
 * shipped rows by hand: a drift shows as a wrong line in step 6.
 */
const PER_TIER = { '1000': 4.99, '2000': 9.99, '3000': 24.99 };
function splitRow(service: 'twitch' | 'kick' | 'youtube', channel: string): Record<string, unknown> {
  const tw = (w: string) => `paid {{ paid }} on ${w} · ${w} kept {{ kept }} · {{ net }} reached the project`;
  const products: Record<string, Record<string, unknown>> =
    service === 'twitch'
      ? {
          sub: { prices: PER_TIER, kept: 0.5, label: 'sub (tier {{ tierWord }})', words: tw('Twitch') },
          gift: { prices: PER_TIER, kept: 0.5, label: '{{ count }} gift sub{% if count != 1 %}s{% endif %} (tier {{ tierWord }})', words: tw('Twitch') },
          bits: { netEach: 0.01, label: '{{ count }} bits', held: '{{ count }} bits on Twitch', words: '{{ net }} reached the project (Twitch pays a cent a bit)' },
          prime: { netEach: 2.5, label: 'Prime sub', words: 'Twitch paid {{ net }} for it (Prime Gaming) · held by Twitch, counts for nobody' },
        }
      : service === 'kick'
        ? {
            sub: { price: 4.99, kept: 0.05, label: 'sub', words: tw('Kick') },
            gift: { price: 4.99, kept: 0.05, label: '{{ count }} gifted sub{% if count != 1 %}s{% endif %}', words: tw('Kick') },
          }
        : {
            superchat: { kept: 0.3, label: '{{ amount }} Super Chat', words: tw('YouTube') },
            supersticker: { kept: 0.3, label: '{{ amount }} Super Sticker', words: tw('YouTube') },
          };
  return { service, channel, effective: [{ from: '2026-01-01', products }] };
}

let overlay: WebSocket | null = null;
let founder: Session;
let host: Session;
let fan: Session;
let hostLogin: string;
let hostYoutube: string;
let fanHandle: string;
let fanLogin: string;
let fanName: string;
let showName: string;
const extras: Session[] = [];

/** The Fund line's units on `standing`. */
async function fundUnits(s: Session): Promise<number> {
  const out = await said(s, 'standing');
  const m = /\bFund +\w+ +(\d+(?:\.\d+)?)/.exec(out);
  if (!m) throw new Error(`no Fund line in: ${out}`);
  return Number(m[1]);
}

beforeAll(async () => {
  founder = await Session.open('founder', { startLocation: PLAZA });
  // A short outro, so `rodney end` reaches offline in seconds (step 8).
  expectOk(await founder.cmd('config stream.outroMs 5000'));
  await twitch('install');
  await platform('kick', 'install');
  await platform('youtube', 'install');
  hostLogin = `cfhost${RUN}`;
  hostYoutube = `UCcfhost${RUN}`;
  host = await Session.open(uniqueHandle('cf-host'), {
    startLocation: PLAZA,
    linked: { twitch: hostLogin, kick: hostLogin, youtube: hostYoutube },
  });
  showName = `cfshow${RUN}`;
  expectOk(await host.cmd('apps install rodney'));
  expectOk(await host.cmd(`program create ${showName}`));
  expectOk(await host.cmd(`program channel ${showName} twitch`));
  expectOk(await host.cmd(`program channel ${showName} kick`));
  expectOk(await host.cmd(`program channel ${showName} youtube`));
  expectOk(await host.cmd(`program run ${showName}`));
  overlay = await openOverlay(await overlayToken(host));
  await until('the host channel reads', async () => {
    const tw = (await twitch('state')).subscriptions as string[];
    const st = await platform('kick', 'state');
    const kick = st.kick as Array<{ events: string[] }>;
    return tw.includes('channel.chat.message') && kick.some((k) => k.events.includes('channel.subscription.new')) && (st.youtubeReads as number) >= 1;
  }, 60_000);
  // ⭐ The receiving channels (F4): the Receiver-General names the host's.
  for (const [service, channel] of [['twitch', hostLogin], ['kick', hostLogin], ['youtube', hostYoutube.toLowerCase()]] as const) {
    await forceDocument(`/compact/executive/organization/capital/splits/${service}`, 'capital-split', splitRow(service, channel));
  }
  fanHandle = uniqueHandle('cf-fan');
  fanLogin = `cffan${RUN}`;
  fanName = `Wren${RUN.slice(-3).replace(/\d/g, (d) => 'abcdefghij'[Number(d)]!)}x`;
  fan = await Session.embody(fanHandle, { name: fanName }, { linked: { twitch: fanLogin } });
}, 300_000);

afterAll(async () => {
  await founder?.cmd('config stream.outroMs 60000').catch(() => undefined);
  for (const s of extras) if (s.isOpen()) s.close();
  overlay?.close();
  fan?.close();
  host?.close();
  founder?.close();
});

/** Send one Twitch support notice on the host's channel. */
async function twitchSupport(notice: string, who: { id: string; login: string }, extra: Record<string, unknown> = {}): Promise<void> {
  await twitch('support', { channel: hostLogin, notice, chatter: { id: who.id, login: who.login, name: who.login }, ...extra });
}

/** Go on air (Starting Soon is on air — any on-air phase counts). */
async function onAir(): Promise<void> {
  expectOk(await host.cmd('rodney start in 1m'));
}

suite('capital faucet — the blocking drive', () => {
  it('step 1 (staged) — the draft, not in effect; a gift on air mints nothing; anyone but the Receiver-General is refused', async () => {
    const terms = await said(fan, 'standing terms');
    expect(terms).toMatch(/^Alpha capital terms — DRAFT, not in effect\. Nothing earns standing until these terms are posted\./);
    expect(terms).toContain('each net US dollar earns 1 unit of capital standing');
    // The web page reads the same.
    const web = (await (await fetch(`${SERVER_URL()}/api/front/terms`)).json()) as { state: string; heading: string };
    expect(web.state).toBe('draft');
    expect(web.heading).toMatch(/not in effect/);

    await onAir();
    await twitchSupport('sub', { id: linkedId(fanHandle), login: fanLogin });
    await until('the held line', async () => (await said(fan, 'standing --held')).includes('no terms were posted'));
    expect(await said(fan, 'standing --held')).toMatch(/^#f-\d{4} \d{4}-\d\d-\d\d sub \(tier 1\) — no terms were posted: support, earns no standing$/);
    expect(await fundUnits(fan)).toBe(0);
    expect(await said(fan, 'standing post fund')).toBe("Posting the terms is the Receiver-General's act.");
  }, 180_000);

  it("step 2 (staged) — the vacant seat's default holder posts: the time it applies and the rate", async () => {
    const out = await said(founder, 'standing post fund');
    expect(out).toMatch(/^Posted: the alpha capital terms, version 1, in effect from \d\d:\d\d — 1 unit per net US dollar\. Support given while the stream is live now earns capital standing\.$/);
    expect(await said(fan, 'standing terms')).toMatch(/^Alpha capital terms — version 1, in effect since \d{4}-\d\d-\d\d \d\d:\d\d\./);
    // The ticker's standing line, on the receiving host.
    expect(await said(host, 'rodney ticker')).toContain("Support while we're live becomes alpha capital standing");
  }, 60_000);

  it('step 3 (player) — a linked tier-1 sub, live: the ledger line with paid, kept, net, rate and broadcast; the Fund band moves', async () => {
    await twitchSupport('sub', { id: linkedId(fanHandle), login: fanLogin });
    await until('the minted line', async () => (await said(fan, 'standing --ledger')).includes('$2.49 reached the project'));
    const ledger = await said(fan, 'standing --ledger');
    expect(ledger).toMatch(/#f-\d{4} \d{4}-\d\d-\d\d .+ · sub \(tier 1\) paid \$4\.99 on Twitch · Twitch kept \$2\.50 · \$2\.49 reached the project · ×1 → 2\.49 units/);
    expect(await fundUnits(fan)).toBe(2.49);
  }, 60_000);

  it("step 4 (staged) — the founder's matched-plus-one line for that gift", async () => {
    const ledger = await said(founder, 'standing --ledger');
    expect(ledger).toMatch(/matched: .+'s sub \(tier 1\) \(#f-\d{4}\), founding charter term 3 → 2\.49 units/);
    expect(ledger).toMatch(/plus one: the founder's majority, founding charter term 3 → 1\.00 unit/);
  }, 60_000);

  it('step 5 (player) — the founding-supporter deed, once; a second gift writes no second', async () => {
    const deed = "Became a founding supporter of Pantera's Box, during";
    await until('the deed', async () => (await said(fan, 'chronicle')).includes(deed));
    await twitchSupport('cheer', { id: linkedId(fanHandle), login: fanLogin }, { bits: 100 });
    await until('the bits line', async () => (await said(fan, 'standing --ledger')).includes('100 bits'));
    const chronicle = await said(fan, 'chronicle');
    expect(chronicle.split(deed).length - 1).toBe(1);
  }, 60_000);

  it('step 6 (staged) — bits, a gift sub to the gifter, a USD Super Chat, a Kick sub: each at its split; a yen Super Chat earns nothing', async () => {
    const giver = uniqueHandle('cf-giver');
    const giverLogin = `cfgiver${RUN}`;
    const g = await Session.embody(giver, { name: `Ash${RUN.slice(-2).replace(/\d/g, (d) => 'abcdefghij'[Number(d)]!)}y` }, {
      linked: { twitch: giverLogin, kick: giverLogin, youtube: `UCgiver${RUN}` },
    });
    extras.push(g);
    await twitchSupport('cheer', { id: linkedId(giver), login: giverLogin }, { bits: 500 });
    await twitchSupport('community_sub_gift', { id: linkedId(giver), login: giverLogin }, { total: 5, communityGiftId: `cg${RUN}` });
    await platform('youtube', 'event', {
      item: {
        id: `yt-usd-${RUN}`,
        snippet: { type: 'superChatEvent', displayMessage: '$10.00 hi', superChatDetails: { amountMicros: '10000000', currency: 'USD' } },
        authorDetails: { channelId: `UCgiver${RUN}`, displayName: giverLogin },
      },
    });
    await platform('youtube', 'event', {
      item: {
        id: `yt-jpy-${RUN}`,
        snippet: { type: 'superChatEvent', displayMessage: '¥1,000 hi', superChatDetails: { amountMicros: '1000000000', currency: 'JPY' } },
        authorDetails: { channelId: `UCgiver${RUN}`, displayName: giverLogin },
      },
    });
    await platform('kick', 'event', { channel: hostLogin, type: 'channel.subscription.new', payload: { subscriber: { user_id: linkedId(giver), username: giverLogin } } });
    await until('four counted lines', async () => ((await said(g, 'standing --ledger')).match(/ units/g) ?? []).length >= 4, 30_000);
    const ledger = await said(g, 'standing --ledger');
    expect(ledger).toMatch(/500 bits \$5\.00 reached the project \(Twitch pays a cent a bit\) · ×1 → 5\.00 units/);
    expect(ledger).toMatch(/5 gift subs \(tier 1\) paid \$24\.95 on Twitch · Twitch kept \$12\.48 · \$12\.47 reached the project · ×1 → 12\.47 units/);
    expect(ledger).toMatch(/\$10\.00 Super Chat paid \$10\.00 on YouTube · YouTube kept \$3\.00 · \$7\.00 reached the project · ×1 → 7\.00 units/);
    expect(ledger).toMatch(/sub paid \$4\.99 on Kick · Kick kept \$0\.25 · \$4\.74 reached the project · ×1 → 4\.74 units/);
    expect(await said(g, 'standing --held')).toMatch(/¥1,000 Super Chat — not US dollars: support, earns no standing/);
    expect(await fundUnits(g)).toBe(29.21);
  }, 120_000);

  it('step 7 (staged) — an unlinked viewer’s bits are held; they sign in and link Twitch; the line attaches with its broadcast', async () => {
    const late = uniqueHandle('cf-late');
    const lateLogin = `cflate${RUN}`;
    await twitchSupport('cheer', { id: linkedId(late), login: lateLogin }, { bits: 300 });
    await sleep(2_000);
    // Signs in, links Twitch (the staged link), comes in.
    const s = await Session.embody(late, { name: `Fen${RUN.slice(-2).replace(/\d/g, (d) => 'abcdefghij'[Number(d)]!)}z` }, { linked: { twitch: lateLogin } });
    extras.push(s);
    await until('the attached line', async () => (await said(s, 'standing --ledger')).includes('300 bits'));
    expect(await said(s, 'standing --ledger')).toMatch(/#f-\d{4} \d{4}-\d\d-\d\d .+ · 300 bits \$3\.00 reached the project .* → 3\.00 units/);
    expect(await said(s, 'standing --held')).toBe("Nothing held — your linked accounts' support is all counted.");
  }, 90_000);

  it('step 8 (staged) — an off-air gift: recorded as support, nothing minted', async () => {
    expectOk(await host.cmd('rodney end'));
    await sleep(8_000); // the 5 s outro, then offline
    const before = await fundUnits(fan);
    await twitchSupport('cheer', { id: linkedId(fanHandle), login: fanLogin }, { bits: 200 });
    await until('the off-air line', async () => (await said(fan, 'standing --held')).includes('given off air'));
    expect(await said(fan, 'standing --held')).toMatch(/200 bits on Twitch — given off air: support, earns no standing/);
    expect(await fundUnits(fan)).toBe(before);
    await onAir();
  }, 90_000);

  it('step 9 (staged) — standing reverse: a reversing line, both shown, the band falls', async () => {
    const lines = await said(founder, `standing lines twitch:${fanLogin}`);
    const sub = /#(f-\d{4}) \d{4}-\d\d-\d\d [^#]*sub \(tier 1\) paid/.exec(lines);
    expect(sub, lines).not.toBeNull();
    const before = await fundUnits(fan);
    const out = await said(founder, `standing reverse ${sub![1]} TW-REF-88231 refunded by Twitch`);
    expect(out).toMatch(new RegExp(`^Reversed: −2\\.49 units from .+'s line #${sub![1]} of \\d{4}-\\d\\d-\\d\\d \\(Twitch reference TW-REF-88231\\)\\. Both lines stay on the ledger\\.$`));
    const ledger = await said(fan, 'standing --ledger');
    expect(ledger).toContain(`reversal of #${sub![1]}: refunded by Twitch (TW-REF-88231), filed by the Receiver-General → −2.49 units`);
    expect(ledger).toMatch(new RegExp(`#${sub![1]} .*sub \\(tier 1\\)`));
    expect(await fundUnits(fan)).toBeCloseTo(before - 2.49, 2);
    expect(await said(founder, `standing reverse ${sub![1]} again twice`)).toMatch(new RegExp(`^Line #${sub![1]} was already reversed, by #f-\\d+\\.$`));
    expect(await said(fan, `standing reverse ${sub![1]} x y`)).toBe('Reversing a line is the act of the office that keeps its chamber.');
  }, 60_000);

  it('step 10 (staged) — a new version at rate 2 mid-broadcast: later gifts at 2, earlier lines unchanged', async () => {
    // A new draft at rate 2 (the Receiver-General's edit), posted.
    const draft = {
      title: 'Alpha capital terms',
      short: 'Alpha capital standing. It votes now.',
      tickerLine: "Support while we're live becomes alpha capital standing — `standing terms` in game, or panterasbox.com/terms.",
      rate: 2,
      era: 'alpha',
      sections: [{ heading: 'How standing is calculated', text: 'Each net US dollar earns 2 units of capital standing.' }],
    };
    await forceDocument('/compact/executive/organization/capital/terms/alpha', 'capital-terms', draft);
    expect(await said(founder, 'standing post fund')).toMatch(/^Posted: the alpha capital terms, version 2, in effect from \d\d:\d\d — 2 units per net US dollar\./);
    const before = await said(fan, 'standing --ledger');
    await twitchSupport('cheer', { id: linkedId(fanHandle), login: fanLogin }, { bits: 100 });
    await until('the rate-2 line', async () => (await said(fan, 'standing --ledger')).includes('×2 → 2.00 units'));
    const after = await said(fan, 'standing --ledger');
    expect(after).toContain('100 bits $1.00 reached the project (Twitch pays a cent a bit) · ×2 → 2.00 units');
    for (const line of before.split(/(?=#f-\d{4} )/).filter((l) => /^#f-\d{4}/.test(l))) expect(after).toContain(line.trim());
  }, 60_000);

  it('step 11 (staged) — standing withdraw fund: a gift on air mints nothing; the page says withdrawn', async () => {
    expect(await said(founder, 'standing withdraw fund')).toMatch(/^Withdrawn: the alpha capital terms, from \d\d:\d\d\. Nothing mints until terms are posted again\. Standing already earned is unchanged\.$/);
    const before = await fundUnits(fan);
    await twitchSupport('cheer', { id: linkedId(fanHandle), login: fanLogin }, { bits: 50 });
    await until('the no-terms line', async () => (await said(fan, 'standing --held')).includes('50 bits on Twitch — no terms were posted'));
    expect(await fundUnits(fan)).toBe(before);
    expect(await said(fan, 'standing terms')).toMatch(/^Alpha capital terms — version 2, withdrawn \d{4}-\d\d-\d\d \d\d:\d\d\./);
    expect(((await (await fetch(`${SERVER_URL()}/api/front/terms`)).json()) as { state: string }).state).toBe('withdrawn');
    expect(await said(founder, 'standing withdraw fund')).toBe("No terms are posted — there's nothing to withdraw.");
  }, 60_000);

  it("step 12 (staged) — the Capital House count sees the supporter's and the founder's standing", async () => {
    const fanUnits = await fundUnits(fan);
    const founderUnits = await fundUnits(founder);
    const count = await capitalCount([fanHandle, 'founder']);
    expect(count.each[fanHandle]).toBeCloseTo(fanUnits, 2);
    expect(count.each['founder']).toBeCloseTo(founderUnits, 2);
    expect(count.total).toBeCloseTo(fanUnits + founderUnits, 2);
    // The founder's majority: supporter units + 1 ≤ founder units.
    expect(fanUnits + 1).toBeLessThanOrEqual(founderUnits);
  }, 60_000);

  it("step 12½ (staged) — a merit award: the Prime Minister awards Make standing; it is a ledger line; it reverses; the Receiver-General's chamber is not the PM's to award", async () => {
    const out = await said(founder, `standing award make ${fanName} 5 built the harbor survey`);
    const m = new RegExp(`^Awarded: 5\\.00 units of Make standing to .+ \\(#(m-\\d{4})\\) — built the harbor survey\\.$`).exec(out);
    expect(m, out).not.toBeNull();
    // ⭐ A merit award is PLEDGED (standing W3): on the ledger once the week closes.
    expect(await said(fan, 'standing --ledger')).not.toMatch(/built the harbor survey/);
    expect(await said(founder, 'testharness close-week')).toMatch(/is closed/);
    const minted = /#(m-\d{4}) \d\d-\d\d merit award \+5 "built the harbor survey" · the Prime Minister/.exec(await said(fan, 'standing --ledger'));
    expect(minted, await said(fan, 'standing --ledger')).not.toBeNull();
    expect(await said(founder, `standing award fund ${fanName} 5 x`)).toBe('Fund standing is earned by support, under its terms — it is never awarded.');
    expect(await said(fan, `standing award make ${fanName} 5 x`)).toBe('Awarding make standing is the act of the office that keeps it.');
    const reversed = await said(founder, `standing reverse ${minted![1]} appeal-1 the survey was not hers`);
    expect(reversed).toMatch(new RegExp(`^Reversed: −5\\.00 units from .+'s line #${minted![1]} of`));
  }, 60_000);

  let ledgerBefore = '';
  let heldBefore = '';
  let unitsBefore = 0;

  it('step 13 (staged) — a restart: every line, the held lines, the deed and the terms state read back', async () => {
    ledgerBefore = await said(fan, 'standing --ledger');
    heldBefore = await said(fan, 'standing --held');
    unitsBefore = await fundUnits(fan);
    for (const s of [fan, host, founder, ...extras]) if (s.isOpen()) s.close();
    extras.length = 0;
    await restartWorld();
    founder = await Session.open('founder', { startLocation: PLAZA });
    fan = await Session.open(fanHandle, { startLocation: PLAZA, linked: { twitch: fanLogin } });
    expect(await said(fan, 'standing --ledger')).toBe(ledgerBefore);
    expect(await said(fan, 'standing --held')).toBe(heldBefore);
    expect(await fundUnits(fan)).toBe(unitsBefore);
    expect(await said(fan, 'chronicle')).toContain("Became a founding supporter of Pantera's Box");
    expect(await said(fan, 'standing terms')).toMatch(/version 2, withdrawn/);
  }, 600_000);

  it('step 14 (staged) — the nightly reset, forced: the ledger, the held lines and the deed survive it', async () => {
    fan.close();
    founder.close();
    await forceReset();
    // Every account is gone; the fan signs in again, links again, and finds it all.
    founder = await Session.open('founder', { startLocation: PLAZA });
    fan = await Session.embody(fanHandle, { name: `Wren${RUN.slice(-3).replace(/\d/g, (d) => 'klmnopqrst'[Number(d)]!)}v` }, { linked: { twitch: fanLogin } });
    // Fund's lines are held by the Twitch identity, so they attach to the new
    // character; a merit award was held by the wiped character, and goes with
    // it (as Make's own events do — the nightly reset wipes them).
    const fundPart = (ledger: string) => (ledger.match(/#f-\d{4} [^#]*/g) ?? []).map((l) => l.trim()).join('\n');
    await until('the ledger, attached again', async () => fundPart(await said(fan, 'standing --ledger')) === fundPart(ledgerBefore), 30_000);
    expect(ledgerBefore).toContain('merit award');
    expect(await said(fan, 'standing --ledger')).not.toContain('merit award');
    expect(await said(fan, 'standing --held')).toBe(heldBefore);
    expect(await fundUnits(fan)).toBe(unitsBefore);
    await until('the deed, again', async () => (await said(fan, 'chronicle')).includes("Became a founding supporter of Pantera's Box"));
    expect(await said(fan, 'standing terms')).toMatch(/version 2, withdrawn/);
  }, 600_000);
});
