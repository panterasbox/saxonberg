/**
 * ⭐ The front-page-sources drive (blocking) — who runs the place, what
 * has been said and what is coming, read the way a stranger reads them: the anonymous front read. Requirements § The drive;
 * the plan's drive mapping. Every step is `instant` or `staged` except 9
 * (`short`). Steps 10–12 (the Play block) left with demand (D21r).
 *
 *  1  instant · player — the anonymous reads answer alone, set no cookie
 *  2  instant · staged — the founder, two characters, no hand-off: the
 *     MASTHEAD is the FIRST character, *Acting Prime Minister* (front-page D69), wearing the
 *     avatar it chose (a URL refused); the show names its host only; no
 *     credential in any anonymous body or in `office list`
 *  3  instant · player — at character select, `play <id> --compact`
 *     moves the host line to the second character; `player show` says so
 *  4  instant · player — `standing` on each of the two characters
 *  5  instant · player — a hand-off to a non-Compact character refused;
 *     to the Compact character accepted (the Archivist's seat: the Prime
 *     Minister's is elected and no verb seats it — archive D5)
 *  6  instant · player — the holder cannot change faces while seated
 *     (`player compact`, and `play --compact` stays at the roster); the
 *     seat vacated, they can
 *  7  instant · player — a notice, a repost and a members-only release;
 *     the public archive; a dated event on the Office's CALENDAR (W8)
 *  8  instant · player — the show weekly on the program's calendar;
 *     *Coming up* merges the two calendars, soonest first
 *  9  short · staged — past the event it drops; the show rolls a week
 * 13  instant · staged — two footer links set, one not
 * 14  instant · staged — a restart reads everything back
 * 15  — the phone width is the browser walk's
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  SERVER_URL,
  expectOk,
  restartWorld,
  hand,
  plain,
  PLAZA,
} from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON =
  'publishes three releases under the Office of the Prime Minister — the ' +
  "front page's one publisher, and nothing un-publishes a release from the " +
  'archive';

declareFile({
  file: 'front-page-sources.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'generic-objects'],
  dirtyReason: DIRTY_REASON,
});

const PM = 'prime-minister';
const EXECUTIVE = '/compact/executive/organization/prime-minister';
const FOUNDER_EMAIL = 'founder@e2e.local';
const ZONE = 'America/Los_Angeles';
/** The founder's brand, published to the media bucket. */
const AVATAR = 'avatar/bobalu-smallberries.png';
const tag = Date.now().toString(36);

/* ─────────────────────────── reads ─────────────────────────── */

interface Host {
  name: string;
  seat?: string;
  avatar?: string;
}
interface Front {
  /** The masthead: the Prime Minister's seat holder (owner review 11-29). */
  masthead?: Host;
  show?: { name: string; schedule?: string; nextShowAt?: number; host?: Host };
  events?: Array<{ headline: string; date: string; atMs?: number }>;
  links?: { discord?: string; publicRecord?: string };
}

/**
 * The front body at `nowMs` — `/auth/test-front`, the real route's own
 * fan-out with no memo (the real route memoizes its non-show slices 15 s,
 * which a drive that changes them would otherwise wait out).
 */
async function front(nowMs = Date.now()): Promise<Front> {
  const res = await fetch(`${SERVER_URL()}/auth/test-front?now=${nowMs}`);
  expect(res.status, 'GET /auth/test-front').toBe(200);
  return (await res.json()) as Front;
}

/** An anonymous GET: status 200, no cookie, the body as text. */
async function anonymous(path: string): Promise<string> {
  const res = await fetch(`${SERVER_URL()}${path}`);
  expect(res.status, `GET ${path}`).toBe(200);
  expect(res.headers.get('set-cookie'), `${path} sets no cookie`).toBeNull();
  return res.text();
}

/** The refusal reason a dispatch carried, if any. */
function reasonOf(r: CommandResult): string | null {
  for (const n of r.notes as Array<{ kind?: string; reason?: string }>) {
    if (
      n.kind === 'refused' ||
      n.kind === 'command-rejected' ||
      n.kind === 'controller-rejected' ||
      n.kind === 'validator-failed'
    ) {
      return n.reason ?? n.kind ?? null;
    }
  }
  return null;
}

/**
 * A character's `@<id>`, off its OWN `who` line — a stranger is listed by
 * what the viewer recognizes (*a human*), never by name.
 */
async function idOf(viewer: Session, name: string): Promise<string> {
  const listed = plain(await viewer.prose('who')).replace(/\s+/g, ' ');
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const id = new RegExp(`${esc} @(\\S+)`).exec(listed)?.[1];
  if (!id) throw new Error(`no @id for '${name}' in who: ${listed.slice(0, 600)}`);
  return id;
}

/** The parts of an instant in a zone, as numbers. */
function partsIn(ms: number, zone: string): { y: number; m: number; d: number; hh: number; mm: number; dow: string } {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hour12: false,
  });
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return {
    y: Number(p.year),
    m: Number(p.month),
    d: Number(p.day),
    hh: Number(p.hour) % 24,
    mm: Number(p.minute),
    dow: String(p.weekday),
  };
}

/** The instant of a civil date and time in a zone (two passes settle a DST offset). */
function instantOf(date: string, time: string, zone: string): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const [hh, mm] = time.split(':').map(Number) as [number, number];
  const want = Date.UTC(y, m - 1, d, hh, mm);
  let t = want;
  for (let i = 0; i < 2; i++) {
    const p = partsIn(t, zone);
    t += want - Date.UTC(p.y, p.m - 1, p.d, p.hh, p.mm);
  }
  return t;
}

/** Next Tuesday's civil date (at least one day out), `YYYY-MM-DD`. */
function nextTuesday(): string {
  const now = new Date();
  const ahead = ((2 - now.getUTCDay() + 7) % 7) || 7;
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + ahead));
  return d.toISOString().slice(0, 10);
}

/* ─────────────────────────── the cast ─────────────────────────── */

let founder0: Session; // the founder's first character, the program's runner
let founder1: Session | undefined; // the founder's second character
let founderSecondId = '';
let founderFirstId = '';
const FOUNDER_SECOND = 'founder Second';

let holderHandle = '';
let writer: Session | undefined;

const PROGRAM = 'founder';
const NOTICE = `Office hours resume ${tag}`;
const EVENT = `Town meeting ${tag}`;
const REPOST = `Rope prices steady ${tag}`;
const MEMBERS = `Members only ${tag}`;
const EVENT_ON = nextTuesday();
const EVENT_AT = '19:00';
/** The show's weekly entry: from a past Saturday, so the next is this week's. */
const SHOW_FROM = '2026-11-07';
const SHOW_LABEL = `The founder show ${tag}`;
let eventMs = 0;
/** The event's calendar entry id — removed in afterAll, so a rerun's calendar is not full of old meetings. */
let eventId = '';
/** The show's entry id on the program's calendar — removed in afterAll. */
let showId = '';

const record: string[] = [];
const note = (line: string): void => {
  record.push(line);
};

suite('front-page sources — the host, the voice, the calendar, the footer', () => {
  beforeAll(async () => {
    founder0 = await Session.open('founder', { startLocation: PLAZA, characters: 2, streamer: true });
    // Rerunnable: a run that died before its afterAll may have left the
    // founder's second character as the Compact one. Put the first back
    // (refused `compact-unchanged` when it already is — either is fine).
    await founder0.cmd('player compact');
    expectOk(await founder0.cmd(`config stream.featuredProgram ${PROGRAM}`));
  }, 300_000);

  afterAll(async () => {
    // Restore the shared founder: no footer links, the program unfeatured,
    // the seats default — set by whichever founder character holds them
    // now — and then the first character the Compact one again.
    for (const s of [founder0, founder1]) {
      for (const k of ['stream.featuredProgram', 'front.discordUrl', 'front.publicRecordUrl']) {
        await s?.cmd(`config ${k} ""`).catch(() => undefined);
      }
    }
    // Coming up holds four: take this run's entries off, each by its writer.
    if (eventId && writer) {
      const pen = await Session.open(writer.handle, { startLocation: PLAZA }).catch(() => null);
      await pen?.cmd(`calendar delete ${eventId} --as ${EXECUTIVE}`).catch(() => undefined);
      pen?.close();
    }
    if (showId) {
      for (const s of [founder0, founder1]) {
        await s?.cmd(`calendar delete ${showId} --as /platform/programs/${PROGRAM}`).catch(() => undefined);
      }
    }
    // Back to its holder by rule (`vacate:`, archive D36 — no verb vacates
    // an elected seat), and the Archivist's seat emptied.
    (await Session.open(uniqueHandle('fps-back'), { startLocation: PLAZA, vacate: [PM, 'archivist'] }).catch(() => null))?.close();
    // ⚠ The FIRST character, by index — `founder0` may hold the second one by
    // now (step 14 reopens it), and every later file's `founder` is the first:
    // restoring the wrong one left wizard-axis's Prime Minister seatless.
    const first = await Session.open('founder', { startLocation: PLAZA, characters: 2, character: 0 }).catch(() => null);
    await first?.cmd('player compact').catch(() => undefined);
    await first?.cmd('player avatar --clear').catch(() => undefined);
    first?.close();
    founder0?.close();
    founder1?.close();
    writer?.close();
    console.log(`\n── front-page-sources drive record ──\n${record.join('\n')}\n`);
  }, 600_000);

  it('step 1 [instant · player] — the anonymous reads answer alone and set no cookie', async () => {
    for (const path of ['/api/front', '/api/press/releases', '/api/press/public', '/auth/status']) {
      await anonymous(path);
    }
    // An unknown key is refused, never ignored.
    expect((await fetch(`${SERVER_URL()}/api/press/public?channel=x`)).status).toBe(400);
    note('1 green: four anonymous reads, no cookie; the archive 400s an unknown key');
  });

  it('step 2 [instant · staged] — the masthead names the founder\'s FIRST character, Prime Minister, its avatar, and no credential', async () => {
    const roster = await Session.openAtRoster('founder', { characters: 2 });
    const chars = roster.session.rosterCharacters();
    roster.session.close();
    expect(chars.length, 'the founder has two characters').toBe(2);
    founderFirstId = String(chars[0]?.playerId);
    founderSecondId = String(chars[1]?.playerId);
    expect(chars[1]?.name).toBe(FOUNDER_SECOND);

    const page = await front();
    expect(page.show?.name).toBe(PROGRAM);
    // ⭐ The seat is the masthead's (top of the page); the show names its host only.
    expect(page.masthead, JSON.stringify(page)).toEqual({ name: 'founder', seat: 'Prime Minister', acting: true });
    expect(page.show?.host, JSON.stringify(page.show)).toEqual({ name: 'founder' });
    // The avatar is the character's own (`player avatar`, a media key only).
    const url = await founder0.cmd('player avatar https://tracker.example/me.png');
    expect(reasonOf(url), JSON.stringify(url.notes)).toBe('avatar-not-a-key');
    expectOk(await founder0.cmd(`player avatar ${AVATAR}`));
    expect((await front()).masthead?.avatar).toBe(AVATAR);
    for (const path of ['/api/front', '/api/press/releases', '/api/press/public']) {
      const body = await anonymous(path);
      expect(body, `${path} carries no credential`).not.toContain(FOUNDER_EMAIL);
      expect(body).not.toContain('e2e.local');
    }
    const listed = plain(await founder0.prose('office list'));
    expect(listed).not.toContain(FOUNDER_EMAIL);
    expect(listed).toMatch(/Prime Minister \[executive\/constituted\] — founder/);
    expect(listed).not.toMatch(/by default|the founder/);
    note(`2 green: masthead ${JSON.stringify((await front()).masthead)}; a URL refused as an avatar; no credential in three bodies or office list`);
  }, 120_000);

  it('step 3 [instant · player] — at character select, the second character becomes the Compact character', async () => {
    // The card's "Play as my Compact character" sends this line (D3b).
    const at = await Session.openAtRoster('founder', { characters: 2 });
    await at.session.play(founderSecondId, ' --compact');
    at.session.close();
    const page3 = await front();
    const host = page3.masthead;
    // The avatar was the FIRST character's: it does not follow the seat to the second.
    expect(host).toEqual({ name: FOUNDER_SECOND, seat: 'Prime Minister', acting: true });
    expect(page3.show?.host).toEqual({ name: FOUNDER_SECOND });
    // `player show` in the game says the same, on the other character.
    const shown = plain(await founder0.prose('player show'));
    expect(shown, shown).toMatch(new RegExp(`no — ${FOUNDER_SECOND} is your Compact character`));
    note(`3 green: masthead ${JSON.stringify(host)}`);
  }, 120_000);

  it('step 4 [instant · player] — standing: Make and Fund on the Compact character, a pointer on the other', async () => {
    founder1 = await Session.open('founder', { startLocation: PLAZA, characters: 2, character: 1 });
    const onCompact = plain(await founder1.prose('standing'));
    const onOther = plain(await founder0.prose('standing'));
    expect(onCompact, onCompact).toMatch(/^Make /m);
    expect(onCompact).toMatch(/^Fund /m);
    // Every chamber is the account's (standing W1): the Compact character says so under its figures,
    expect(onCompact).toMatch(new RegExp(`These are shown on ${FOUNDER_SECOND}, your Compact character`));
    // and the other body says only that.
    expect(onOther, onOther).toMatch(new RegExp(`shown on ${FOUNDER_SECOND}`));
    expect(onOther).not.toMatch(/^(Play|Make|Fund) /m);
    note('4 green: Make/Fund on founder Second; founder says where they are');
  }, 180_000);

  let holder0: Session;
  let holder1: Session;
  let holderName0 = '';

  it('step 5 [instant · player] — a hand-off to a non-Compact character is refused; to the Compact one accepted', async () => {
    holderHandle = uniqueHandle('fps-hold');
    holder0 = await Session.open(holderHandle, { startLocation: PLAZA, characters: 2 });
    holder1 = await Session.open(holderHandle, { startLocation: PLAZA, characters: 2, character: 1 });
    holderName0 = holderHandle;
    const altId = await idOf(holder1, holderHandle); // its own line: the given name (it sees the other as a stranger)
    const mainId = await idOf(holder0, holderHandle);

    // The Prime Minister's seat is elected (archive D5): the hand-off is to
    // an executive seat the PM appoints. ⚠ The PM since step 3 is the
    // founder's SECOND character (the seat follows the Compact character):
    // the first holds no office, so it would be refused office-not-appointer
    // before the target is read.
    const pm = founder1!;
    const refused = await pm.cmd(`office assign @${altId} archivist`);
    expect(reasonOf(refused), JSON.stringify(refused.notes)).toBe('office-needs-compact-character');
    // ⛔ The refusal never names the other account's Compact character.
    const refusal = plain(await refused.said()).split(`${holderHandle} Second`).join('');
    expect(refusal, refusal).not.toContain(holderHandle);

    expectOk(await pm.cmd(`office assign @${mainId} archivist`));
    const page5 = await front();
    const host = page5.masthead;
    expect(page5.show?.host?.name).toBe(FOUNDER_SECOND);
    // The masthead is the Prime Minister's, and stays so.
    expect(host).toEqual({ name: FOUNDER_SECOND, seat: 'Prime Minister', acting: true });
    const listed = plain(await founder0.prose('office list'));
    expect(listed).toMatch(new RegExp(`Archivist \\[executive/statute\\] — ${holderName0}`));
    note(`5 green: refused office-needs-compact-character; the Archivist seated; masthead still ${JSON.stringify(host)}`);
  }, 240_000);

  it('step 6 [instant · player] — the holder cannot change faces while seated; once vacated, can', async () => {
    // In the game: the other character asks to be the one.
    const locked = await holder1.cmd('player compact');
    expect(reasonOf(locked), JSON.stringify(locked.notes)).toBe('compact-seated');
    // At character select: refused, told why, and still at the roster.
    const altPlayer = await Session.openAtRoster(holderHandle, { characters: 2 });
    const altId = String(altPlayer.session.rosterCharacters()[1]?.playerId);
    const atRoster = await altPlayer.session.cmd(`play ${altId} --compact`);
    expect(reasonOf(atRoster), JSON.stringify(atRoster.notes)).toBe('compact-seated');
    const stillThere = await altPlayer.session.cmd('look');
    expect(JSON.stringify(stillThere.notes), 'still at the roster').toContain('unknown-verb');
    altPlayer.session.close();
    expectOk(await founder1!.cmd('office vacate archivist')); // the Prime Minister (step 5)
    expectOk(await holder1.cmd('player compact'));
    expect((await front()).masthead).toEqual({ name: FOUNDER_SECOND, seat: 'Prime Minister', acting: true });
    holder0.close();
    holder1.close();
    note('6 green: compact-seated while seated (player compact; play --compact stayed at the roster); accepted after vacate');
  }, 180_000);

  it('step 7 [instant · player] — the Office publishes a notice and a repost, a members-only release is hidden, the archive; an event on its calendar', async () => {
    writer = await Session.open(uniqueHandle('fps-pen'), { startLocation: PLAZA, offices: [PM] });
    expectOk(await writer.cmd(`house appoint me to communications-director at ${EXECUTIVE}`));
    // ⭐ Quoted on purpose (review 11-28): the quotes are syntax, never the headline.
    const postedAtMs = Date.now();
    expectOk(await writer.cmd(`press post "${NOTICE}" --as ${EXECUTIVE} --kind notice`));
    // ⭐ W8 — when an event HAPPENS is an entry on the Office's calendar,
    // written by the same position that publishes for it.
    const dated = await writer.cmd(`calendar add ${EVENT_ON} ${EVENT_AT} ${EVENT} --zone ${ZONE} --as ${EXECUTIVE}`);
    expectOk(dated);
    eventId = /\[([^\]]+)\]\s*$/.exec(plain(await dated.said()).trim())?.[1] ?? '';
    expect(eventId, 'the entry says its id').not.toBe('');
    expectOk(await writer.cmd(`press post ${REPOST} --as ${EXECUTIVE} --kind repost --source "the Terminus Gazette"`));
    expectOk(await writer.cmd(`press post ${MEMBERS} --as ${EXECUTIVE} --visibility members`));
    // A time with no zone is refused by its own row; a stranger cannot write it.
    const noZone = await writer.cmd(`calendar add ${EVENT_ON} 10:00 Zoneless ${tag} --as ${EXECUTIVE}`);
    expect(reasonOf(noZone)).toBe('time-needs-zone');
    const listed = plain(await writer.prose(`calendar --as ${EXECUTIVE}`));
    expect(listed).toContain(EVENT);
    // Back to its holder by rule (`vacate:`, archive D36).
    (await Session.open(uniqueHandle('fps-back'), { startLocation: PLAZA, vacate: [PM] })).close();

    const room = JSON.parse(await anonymous('/api/press/releases')) as Array<{
      headline: string;
      source?: string;
      publisher: string;
      publishedAtMs?: number;
      publishedOn?: string;
    }>;
    const heads = room.map((r) => r.headline);
    // ⭐ D14b: a release published now carries its WALL-clock instant, and the
    // anonymous row carries no game-calendar date at all.
    const notice = room.find((r) => r.headline === NOTICE);
    expect(notice?.publishedAtMs ?? 0, JSON.stringify(notice)).toBeGreaterThanOrEqual(postedAtMs - 5_000);
    expect(notice?.publishedAtMs ?? 0).toBeLessThanOrEqual(Date.now() + 5_000);
    expect(room.some((r) => 'publishedOn' in r)).toBe(false);
    // The front page asks for its three.
    const three = JSON.parse(await anonymous('/api/press/releases?limit=3')) as unknown[];
    expect(three.length).toBeLessThanOrEqual(3);
    for (const h of [NOTICE, REPOST]) expect(heads, `press room: ${heads.join(' | ')}`).toContain(h);
    expect(heads).not.toContain(MEMBERS);
    expect(room.every((r) => r.publisher === EXECUTIVE), 'one voice: every row is the Office').toBe(true);
    expect(room.find((r) => r.headline === REPOST)?.source).toBe('the Terminus Gazette');

    const archive = JSON.parse(await anonymous('/api/press/public?limit=20')) as Array<{ headline: string }>;
    const ah = archive.map((r) => r.headline);
    for (const h of [NOTICE, REPOST]) expect(ah).toContain(h);
    expect(ah).not.toContain(MEMBERS);

    eventMs = instantOf(EVENT_ON, EVENT_AT, ZONE);
    const ev = (await front()).events ?? [];
    const mine = ev.find((e) => e.headline === EVENT);
    expect(mine, JSON.stringify(ev)).toBeDefined();
    expect(mine?.atMs).toBe(eventMs);
    expect(mine?.date).toBe(EVENT_ON);
    expect(ev.map((e) => e.headline)).not.toContain(NOTICE);
    note(`7 green: room + archive hold the two, not the members-only; the calendar's event at ${new Date(eventMs).toISOString()}`);
  }, 240_000);

  let nextShowAt = 0;

  it('step 8 [instant · player] — the show weekly on its program\'s calendar; Coming up merges the two calendars, soonest first', async () => {
    const weekly = await founder0.cmd(
      `calendar add ${SHOW_FROM} 10:00 ${SHOW_LABEL} --zone ${ZONE} --every week --as /platform/programs/${PROGRAM}`,
    );
    expectOk(weekly);
    showId = /\[([^\]]+)\]\s*$/.exec(plain(await weekly.said()).trim())?.[1] ?? '';
    const page = await front();
    expect(page.show?.schedule).toBe(`Saturdays at 10:00 ${ZONE}, from ${SHOW_FROM}`);
    nextShowAt = page.show?.nextShowAt ?? 0;
    expect(nextShowAt).toBeGreaterThan(Date.now());
    expect(nextShowAt - Date.now()).toBeLessThanOrEqual(7 * 86_400_000);
    const p = partsIn(nextShowAt, ZONE);
    expect([p.dow, p.hh, p.mm]).toEqual(['Sat', 10, 0]);
    // ⭐ The server merges the two calendars, soonest first: the Office's
    // event and the program's show are both rows, the show at `nextShowAt`.
    const rows = (page.events ?? []).filter((e) => e.headline === EVENT || e.headline === SHOW_LABEL);
    expect(rows.map((e) => e.headline).sort(), JSON.stringify(page.events)).toEqual([EVENT, SHOW_LABEL].sort());
    expect(rows.find((e) => e.headline === SHOW_LABEL)?.atMs).toBe(nextShowAt);
    const ats = (page.events ?? []).map((e) => e.atMs ?? Date.parse(`${e.date}T00:00:00Z`));
    expect(ats, 'soonest first').toEqual([...ats].sort((a, b) => a - b));
    note(`8 green: next show ${new Date(nextShowAt).toISOString()}; order ${rows.map((m) => m.headline).join(' → ')}`);
  }, 120_000);

  it('step 9 [short · staged] — past the event it drops; past the slot the show rolls a week', async () => {
    const after = await front(eventMs + 1_000);
    expect((after.events ?? []).map((e) => e.headline)).not.toContain(EVENT);
    const before = await front(eventMs - 60_000);
    expect((before.events ?? []).map((e) => e.headline)).toContain(EVENT);
    const rolled = await front(nextShowAt + 1_000);
    const next = rolled.show?.nextShowAt ?? 0;
    expect(next).toBeGreaterThan(nextShowAt);
    expect(Math.abs(next - nextShowAt - 7 * 86_400_000)).toBeLessThanOrEqual(3_600_000);
    const at = await front(nextShowAt);
    expect(at.show?.nextShowAt, 'at the slot instant it is still that show').toBe(nextShowAt);
    note(`9 green: event gone at +1 s; show rolled to ${new Date(next).toISOString()}`);
  }, 120_000);

  it('step 13 [instant · staged] — Discord set appears in the footer; the public record unset does not (front.privacyUrl retired, front-page W4)', async () => {
    // The founder's Compact character (the second, since step 3) holds the
    // default seats now — the first holds none, and a setting is the
    // Prime Minister's (offices seat characters, never accounts).
    founder0 = await Session.open('founder', { startLocation: PLAZA, characters: 2, character: 1 });
    expectOk(await founder0.cmd('config front.discordUrl https://discord.gg/panterasbox'));
    const links = (await front()).links;
    expect(links).toEqual({ discord: 'https://discord.gg/panterasbox' });
    note(`13 green: ${JSON.stringify(links)}`);
  }, 120_000);

  it('step 14 [instant · staged] — a restart reads every fact back', async () => {
    const before = await front();
    const listedBefore = plain(await founder0.prose('office list'));
    founder0.close();
    await restartWorld();
    // A slice over its 4000 ms budget is ABSENT by design (D28, D28b), and the
    // first reads of a cold world can be: ask until the show answers.
    let after = await front();
    for (let i = 0; i < 10 && !after.show?.host; i++) {
      await new Promise((r) => setTimeout(r, 3_000));
      after = await front();
    }
    expect(after.show?.host).toEqual(before.show?.host);
    expect(after.masthead).toEqual(before.masthead);
    expect(after.show?.host?.name).toBe(FOUNDER_SECOND);
    expect(after.show?.schedule).toBe(before.show?.schedule);
    expect(after.show?.nextShowAt).toBe(before.show?.nextShowAt);
    expect(after.events).toEqual(before.events);
    expect(after.links).toEqual(before.links);
    founder0 = await Session.open('founder', { startLocation: PLAZA, characters: 2, character: 1 });
    const listedAfter = plain(await founder0.prose('office list'));
    expect(listedAfter.replace(/\s+/g, ' ')).toBe(listedBefore.replace(/\s+/g, ' '));
    const archive = JSON.parse(await anonymous('/api/press/public?limit=20')) as Array<{ headline: string }>;
    for (const h of [NOTICE, REPOST]) expect(archive.map((r) => r.headline)).toContain(h);
    note(`14 green: ${JSON.stringify({ masthead: after.masthead, host: after.show?.host, events: after.events?.length, links: after.links })}`);
    void founderFirstId;
  }, 1_200_000);
});
