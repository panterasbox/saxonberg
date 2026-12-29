/**
 * What a player can do inside a circle, and that none of it comes out
 * (sweep-2 review, #378).
 *
 * The boundary fails closed, so a registry or a catalogue that did not say
 * what it was to a circle took every verb that reads it out of every circle:
 * `look`, `help`, `who`, `map`, `score` — and nothing noticed, because no
 * drive typed them there. This one walks in through a wardrobe, types what an
 * ordinary player types, and reads each answer: something they can use, or a
 * refusal in the game's own words. Then it walks out, past the time a bucket
 * held in memory would be saved, and looks for anything it left behind.
 *
 * ⚠ The people are P (who goes in), and O, who stays out and hears.
 */

import { afterAll, beforeAll, describe as suite, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  Session,
  advanceWallClock,
  arrive,
  declareFile,
  fundedAccount,
  hand,
  plain,
  storedRows,
  uniqueHandle,
} from '../src/harness';

export const DIRTY_REASON = 'opens a bank account with money in it, takes the title to the clothes and the cooking rows and moves the wall clock';

declareFile({
  file: 'circle.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'generic-objects', 'compact-law', 'trade-cooking'],
  dirtyReason: DIRTY_REASON,
});

/** A bedroom, stood up alone; its row places a wardrobe nobody owns. */
const BEDROOM = '/stuff/place/room/bedroom';
/** Whose rows P holds, so that P may stand one up: an ordinary player has nothing in a circle to handle. */
const CLOTHES = '/stuff/thing/clothes';
const COAT = `${CLOTHES}/greatcoat`;
/** And a kitchen's rows: something to season with, and to taste. */
const KITCHEN = '/trade/cooking';
const SALT = `${KITCHEN}/thing/package/kitchen-salt`;
const ROAST = `${KITCHEN}/thing/provision/roast-loin`;
/** Longer than a play bucket stays open (the law's 600 s), so one opened before it is saved by now. */
const PAST_A_BUCKET = '30 minutes';

const DEFECT = /something went wrong|has been noted for whoever/i;
/** The boundary's own text, which is a developer's. */
const BOUNDARY_TEXT = /sandbox boundary|context scope|SecurityError/;
/** The one line for an act that would reach the world outside. */
const OUTSIDE = /belongs to the world outside this circle/i;

const squash = (s: string): string => s.replace(/\s+/g, ' ').trim();

/** What one line answered: how it went, and every word said. */
async function type(s: Session, line: string): Promise<{ status: string; said: string }> {
  const { result, prompt } = await s.cmdOrPrompt(line);
  const said = squash(plain(await result.said()));
  return { status: result.status, said: prompt ? `(asked) ${said}` : said };
}

/** Every collection's policy, read from the authored docs: a new one is covered the day it is written. */
function collectionsBy(verb: string): string[] {
  const dir = join(__dirname, '../../server/src/schema');
  return readdirSync(dir)
    .filter((f) => f.endsWith('.yaml'))
    .filter((f) => new RegExp(`^sandbox:(?:\\s*|\\s*\\n\\s+verb:\\s*)["']?${verb}\\b`, 'm').test(readFileSync(join(dir, f), 'utf8')))
    .map((f) => f.slice(0, -'.yaml'.length));
}

let p: Session;
let o: Session;
let pHandle: string;
let pId: string;
let pAccount: string;
let scope: string;

/** The rows of `collection` that say anything about P, as one comparable list. */
function aboutP(collection: string): string[] {
  return storedRows(collection)
    .map((r) => JSON.stringify(r))
    .filter((r) => [pId, pHandle, pAccount].some((w) => r.includes(w)))
    .sort();
}

/**
 * The sign-in cookie's store is the web server's, not the game's: it is
 * touched by the connection itself, whatever is typed.
 */
const NOT_THE_GAMES = new Set(['sessions']);
// (and the account's kept balance, which a circle's money must not move: `shadow`)
const refusing = [...collectionsBy('refuse').filter((c) => !NOT_THE_GAMES.has(c)), 'bank_accounts'];
const reverting = collectionsBy('stamp');

/** What the world says of P, asked before going in and again once out. */
const ASKED = ['wallet', 'standing', 'inventory', 'competence', 'contacts', 'settings get cards.window', 'diet'] as const;
const before = { rows: new Map<string, string[]>(), said: new Map<string, string>() };

beforeAll(async () => {
  pHandle = uniqueHandle('circle-p');
  await fundedAccount(pHandle, 25, 'the circle drive');
  o = await Session.embody(uniqueHandle('circle-o'), { name: 'Orrin' });
  p = await Session.open(pHandle, { startLocation: BEDROOM, parcels: [CLOTHES, KITCHEN] });
  await arrive(p);
  await hand(p, COAT);
  const link = storedRows('account_links').find((l) => JSON.stringify(l).includes(pHandle));
  pAccount = String(link?.userId);
  const user = storedRows('users').find((u) => String(u._id) === pAccount);
  pId = String((user?.playerIds as string[])[0]);
  scope = `/home/${pId}`;
}, 300_000);

afterAll(() => {
  p?.close();
  o?.close();
});

/** Type each line and hold its answer to what it must say. Everything wrong is reported at once. */
async function holds(lines: ReadonlyArray<readonly [string, RegExp]>): Promise<void> {
  const wrong: string[] = [];
  for (const [line, want] of lines) {
    const { status, said } = await type(p, line);
    if (DEFECT.test(said) || BOUNDARY_TEXT.test(said) || !want.test(said)) wrong.push(`${line} → ${status}: ${said.slice(0, 220)}`);
  }
  expect(wrong).toEqual([]);
}

suite('a circle', () => {
  it('1 — P goes in through the wardrobe, and what the world says of them is written down', async () => {
    expect(refusing.length, 'the policies were read').toBeGreaterThan(15);
    expect(reverting.length).toBeGreaterThan(2);
    for (const q of ASKED) before.said.set(q, (await type(p, q)).said);
    expect(before.said.get('inventory')).toMatch(/greatcoat/);
    const crossed = await p.cmd('go wardrobe');
    expect(crossed.status, squash(plain(await crossed.said()))).toBe('ok');
    // The bucket P's play outside opened is kept now; nothing after this is theirs.
    await advanceWallClock(PAST_A_BUCKET);
    await o.cmd('look');
    for (const c of refusing) before.rows.set(c, aboutP(c));
    expect(before.rows.get('labor_events')?.length, 'their play outside was kept').toBeGreaterThan(0);
  }, 240_000);

  it('2 — ⭐ what an ordinary player asks is answered', async () => {
    await holds([
      ['look', /bare circle floor.*out/i],
      ['look me', /human/i],
      // Their own line is their own: the body outside is not a stranger's.
      ['who', new RegExp(`Online — [2-9].*${pHandle}`)],
      ['map', /map/i],
      ['help', /rulebook/i],
      ['help look', /LOOK/],
      ['which', /What you can type here/i],
      ['settings list', /cards\.window|hints\./],
      ['settings', /hints\./],
      ['score', /Your standing/i],
      ['standing', /Play .*Make .*Fund/],
      ['standing terms', /terms/i],
      ['standing awards', /Week of/i],
      ['standing pledges', /Pledged/i],
      ['analyze light', /light/i],
      ['analyze atmosphere', /air/i],
      ['analyze aroma', /./],
      ['readings', /What you can find out/i],
      ['assess me', /You look/i],
      ['competence', /practiced|Competence/i],
      ['chronicle', /Deeds/i],
      ['traits', /Traits/i],
      ['inventory', /nothing|hand/i],
      ['contacts', /contacts/i],
      ['inbox', /inbox/i],
      ['notify', /notify rules/i],
      ['privacy', /others can see/i],
      ['recall look', /in frames for/i],
      ['chat list', /Channels/i],
      ['subject list', /Subjects/i],
      ['party', /not in a party/i],
      ['press', /\w/],
      ['wiki list', /Pages/i],
      ['wiki read guide:carrying', /Carrying/],
      ['conduct', /Conduct Code/i],
      ['conduct log', /log/i],
      ['court', /court/i],
      ['office', /offices/i],
      ['chamber', /Capital House/i],
      ['bill', /floor/i],
      ['election', /Speakers/i],
      ['archive', /archive/i],
      ['committee', /Committee of record/i],
      ['mod', /hold no seat/i],
      ['token list', /tokens/i],
      ['tune', /stream chat/i],
      ['update', /build/i],
      ['spells', /Workings/i],
      ['alias', /Aliases/i],
      ['cockpit', /cockpit/i],
      ['client-card list', /cards/i],
      ['pwd', /\//],
      ['ls /home', /\/home\//],
      ['studio', /composer/i],
      ['say hello', /You say/],
      ['shout hello', /You shout/],
      ['emote waves', /waves/],
      ['introduce', /introduce yourself/i],
      ['sit', /sit down/i],
      ['stand', /stand up/i],
      ['search', /searching/i],
      // With nothing to time it by, a person counts in their head, in there too.
      ['timer 5s', /count/i],
      ['listen', /./],
      ['smell', /./],
      ['taste', /something in reach to taste/i],
      ['diet', /haven't said/i],
    ]);
  }, 300_000);

  it('3 — ⭐ a thing made in there can be handled and worn', async () => {
    await holds([
      [`clone ${COAT}`, /./],
      ['look greatcoat', /greatcoat/i],
      ['get greatcoat', /./],
      ['wear greatcoat', /^(?!.*belongs to the world).*$/],
    ]);
    // Putting on a greatcoat takes a moment.
    await expect.poll(async () => (await type(p, 'inventory')).said, { timeout: 60_000, interval: 2_000 }).toMatch(/Worn: [^.]*greatcoat/i);
    await holds([
      ['remove greatcoat', /^(?!.*belongs to the world).*$/],
      ['which greatcoat', /greatcoat/i],
    ]);
    await expect.poll(async () => (await type(p, 'inventory')).said, { timeout: 60_000, interval: 2_000 }).toMatch(/In hand: [^.]*greatcoat/i);
    await holds([['drop greatcoat', /drop/i]]);
  }, 120_000);

  it('4 — ⭐ what would reach the world outside is refused, in the game\'s own words', async () => {
    await holds([
      ['pay Orrin 5', /reaches your line/],
      ['wallet', /reaches your line/],
      // The calendar and the clock are apps on the line, and the line is not in here.
      ['calendar', /reaches your line/],
      ['alarm 07:00', /reaches your line/],
      ['stopwatch', /reaches your line/],
      ['measure pulse', /./],
      ['conduct report Orrin', OUTSIDE],
      // By its path: another drive on the same world may leave a second *floor*.
      ['chat join /compact/legislature/floor', OUTSIDE],
      ['goto Orrin', /no match/i],
      ['teleport lounge', OUTSIDE],
      ['illustrate', OUTSIDE],
      ['job apply x', /./],
    ]);
  }, 120_000);

  it('5 — ⭐ a kitchen\'s things made in there are seasoned, tasted and refused as they are outside', async () => {
    await holds([
      ['arrange greatcoat', /can't lay places on/i],
      ['arrange table', /don't see any 'table'/i],
      ['season greatcoat', /Season it with what/i],
      ['season greatcoat with salt', /can't season/i],
      [`clone ${ROAST}`, /./],
      ['season loin with salt', /no salt in reach/i],
      [`clone ${SALT}`, /./],
      ['season loin with salt', /You add a pinch of salt/i],
      ['taste loin', /small bite of .*salty/i],
    ]);
  }, 120_000);

  it('6 — what they learn to do in there is real in there', async () => {
    await holds([
      ['practice medicine', /novice/i],
      ['competence', /Medicine/],
      ['settings set cards.window 700', /700/],
      ['diet add meat', /You don't eat meat/i],
      ['diet', /You don't eat meat/i],
    ]);
    // Long enough for any bucket opened in there to be due.
    await advanceWallClock(PAST_A_BUCKET);
    await p.cmd('look');
    await o.cmd('look');
    const changed = refusing.filter((c) => JSON.stringify(aboutP(c)) !== JSON.stringify(before.rows.get(c)));
    expect(changed, 'nothing a circle may not write was written').toEqual([]);
    expect(reverting.flatMap((c) => aboutP(c).filter((r) => r.includes(scope) && r.includes('circleScope'))).length, 'and what may be, is marked').toBeGreaterThan(0);
  }, 180_000);

  it('7 — ⭐ and none of it comes out', async () => {
    const out = await p.cmd('go out');
    expect(out.status, squash(plain(await out.said()))).toBe('ok');
    const said = new Map<string, string>();
    for (const q of ASKED) said.set(q, (await type(p, q)).said);
    expect([...said]).toEqual([...before.said]);
    expect((await type(p, 'look')).said, 'and they stand where they left').toMatch(/bedroom|wardrobe/i);
    for (const c of reverting) {
      expect(storedRows(c, { circleScope: scope }), `${c}: the circle's own rows went with it`).toEqual([]);
    }
    // Past the time a bucket opened in the circle would be kept from the field.
    await advanceWallClock(PAST_A_BUCKET);
    await p.cmd('look');
    await o.cmd('look');
    const played = aboutP('labor_events').filter((r) => !before.rows.get('labor_events')!.includes(r));
    expect(played.filter((r) => /CircleFloor|SandboxAvatar/.test(r)), 'their play in there is nobody\'s').toEqual([]);
    const changed = refusing
      .filter((c) => c !== 'labor_events')
      .filter((c) => JSON.stringify(aboutP(c)) !== JSON.stringify(before.rows.get(c)));
    expect(changed, 'and nothing else about them has moved').toEqual([]);
  }, 240_000);
});
