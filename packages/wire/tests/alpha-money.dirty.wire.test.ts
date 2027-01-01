/**
 * ⭐⭐ The alpha's money: this build's drive, grown wave by wave.
 *
 * W5: a place's coffers by hand. Everything is typed by a player over the wire,
 * and read back in the approved words. ⭐ Every step ends with the Governor's
 * `reserve supply`, which must say that the four sums agree.
 *
 * ⚠ Staged until W9 gives the launch places their rows: the bar is still a
 * company with a bank of its own, so the lounge's coffers start empty and its
 * holder fills them, and they go by the ground's name.
 */

import { afterAll, afterEach, beforeAll, describe as suite, expect, it } from 'vitest';
import WebSocket from 'ws';
import { SERVER_URL, Session, declareFile, expectOk, fundedAccount, uniqueHandle } from '../src/harness';

declareFile({
  file: 'alpha-money.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'panterasbox-lounge', 'saxonberg'],
  dirtyReason: 'makes money, and leaves some of it in the lounge’s coffers; seats two of its players among those who hold the lounge',
});

const LOUNGE = '/world/lounge/place/lounge';
/** A part of Saxonberg, with no coffers of its own. */
const COURT = '/world/saxonberg/courthouse/place/courthouse';
const GROUP = '/world/lounge/groups/lounge';

let governor: Session;
/** Holds the lounge. */
let mara: Session;
/** Holds nothing. Banks. */
let ben: Session;
/** Holds nothing, and has no bank. */
let cleo: Session;
const name: Record<'mara' | 'ben' | 'cleo', string> = { mara: uniqueHandle('mara'), ben: uniqueHandle('ben'), cleo: uniqueHandle('cleo') };

/** Typed, and everything it said. */
const says = (s: Session, line: string): Promise<string> => s.prose(line);

/** A figure off the line that says what these coffers hold. */
function holds(said: string): number {
  const found = /holds ([\d,.]*\d)/.exec(said)?.[1];
  if (found === undefined) throw new Error(`no figure in ${JSON.stringify(said)}`);
  return Number(found.replace(/,/g, ''));
}

/** The four sums, off `reserve supply`. */
async function sums(): Promise<{ coffers: number; players: number; total: number }> {
  const said = await says(governor, 'reserve supply');
  const m = /Coffers ([\d,.]+) · with players ([\d,.]+) · held for jobs ([\d,.]+) · elsewhere ([\d,.]+)\. Put in: ([\d,.]*\d)\. They agree\./.exec(said);
  expect(m, said).not.toBeNull();
  const [coffers, players, jobs, elsewhere, put] = m!.slice(1).map((f) => Number(f.replace(/,/g, '')));
  expect(Math.round((coffers! + players! + jobs! + elsewhere!) * 100)).toBe(Math.round(put! * 100));
  return { coffers: coffers!, players: players!, total: put! };
}

/** Sign `who` in again, somewhere else. */
async function at(who: 'mara' | 'ben' | 'cleo', place: string, opts: object = {}): Promise<Session> {
  return Session.open(name[who], { startLocation: place, ...opts });
}

/** Everybody who holds the lounge but the drive's own. */
async function rollOf(s: Session): Promise<string> {
  return says(s, `group show ${GROUP}`);
}

beforeAll(async () => {
  await fundedAccount(name.mara, 1_500, 'the drive');
  await fundedAccount(name.ben, 50, 'the drive');
  governor = await Session.open(uniqueHandle('gov'), { startLocation: COURT, offices: ['central-bank-governor'] });
  mara = await at('mara', LOUNGE, { committees: ['/world/lounge'] });
  ben = await at('ben', LOUNGE);
  cleo = await at('cleo', LOUNGE);
  // Strangers have no name to be paid by.
  for (const s of [mara, ben, cleo]) expectOk(await s.cmd('introduce'));
  console.log(`alpha-money: the lounge is held by: ${await rollOf(mara)}`);
}, 600_000);

afterAll(() => {
  for (const s of [governor, mara, ben, cleo]) s?.close();
});

/** ⭐ Step 14 of the requirements' drive: after every step, the sums agree. */
afterEach(async () => {
  await sums();
}, 120_000);

/** What the lounge's coffers should hold now: kept beside each act, and read back. */
let kept = 0;
const n = (units: number): string => units.toLocaleString('en-US');
/** The approved line's tail. */
const now = (): string => `The lounge holds ${n(kept)}.`;

/** The most any one of `s`'s accounts, or their hand, holds: what `put` tells somebody who asks too much. */
async function mostOf(s: Session): Promise<number> {
  const said = await says(s, 'coffers put 900000 "too much"');
  const have = /^You have ([\d,.]*\d)\.$/m.exec(said.trim())?.[1];
  expect(have, said).toBeDefined();
  return Number(have!.replace(/,/g, ''));
}

suite('coffers, by hand (requirements § The surface)', () => {
  it('its help is there to read', async () => {
    const help = await says(ben, 'help coffers');
    expect(help).toContain('coffers put');
    expect(help).toMatch(/Anybody may put money in/);
  });

  it('⭐ bare `coffers` says what there is, to one who holds the ground', async () => {
    const said = await says(mara, 'coffers');
    kept = holds(said);
    expect(said).toContain(`The lounge holds ${n(kept)} zorkmids.`);
  });

  it('⭐ anybody puts in, out of their bank', async () => {
    const before = await sums();
    kept += 1_000;
    expect(await says(mara, 'coffers put 1,000 "to open the bar"')).toContain(`Put in: 1,000, for opening the bar. ${now()}`);
    kept += 20;
    expect(await says(ben, 'coffers put 20 "for the roof"')).toContain(`Put in: 20, for the roof. ${now()}`);
    const after = await sums();
    expect([after.coffers - before.coffers, after.players - before.players, after.total]).toEqual([1_020, -1_020, before.total]);
  });

  it('⛔ and is told what they have, where neither bank nor hand covers it', async () => {
    for (const s of [ben, cleo]) {
      const have = await mostOf(s);
      expect(await says(s, `coffers put ${have + 1} "more"`)).toContain(`You have ${n(have)}.`);
    }
    expect(holds(await says(mara, 'coffers'))).toBe(kept);
  });

  it('⛔ nobody but those who hold the ground reads it, or takes from it', async () => {
    for (const line of ['coffers', 'coffers book', 'coffers take 5 "why not"', `coffers pay ${name.cleo} 5 "why not"`]) {
      const said = await says(ben, line);
      expect(said, line).toContain('You are not a member here.');
      expect(said, line).not.toMatch(/holds/);
    }
  });

  it('⭐ whoever holds it takes some out, and no more than there is', async () => {
    kept -= 200;
    expect(await says(mara, 'coffers take 200 "a new sign"')).toContain(`Taken: 200, for a new sign. ${now()}`);
    const said = await says(mara, `coffers take ${kept + 1} "why not"`);
    expect(said).toContain(now());
    expect(said).not.toContain('Taken');
  });

  it('⛔ and says what it is for, and how much', async () => {
    for (const line of ['coffers take 5', 'coffers take 5 ""', 'coffers put 5', `coffers pay ${name.ben} 5`]) {
      expect(await says(mara, line), line).toContain('Say what it is for.');
    }
    expect(await says(mara, 'coffers take lots "a party"')).toMatch(/How much\?/);
    expect(holds(await says(mara, 'coffers'))).toBe(kept);
  });

  it('⭐ a player with a bank is paid into it', async () => {
    const before = await sums();
    kept -= 20;
    expect(await says(mara, `coffers pay ${name.ben} 20 "found the missing keg"`)).toContain(`has 20, for finding the missing keg. ${now()}`);
    const after = await sums();
    expect([after.coffers - before.coffers, after.players - before.players]).toEqual([-20, 20]);
  });

  it('⭐ one with no bank gets it in coin, if they are here; and coin in the hand goes in as money in a bank does', async () => {
    const had = await mostOf(cleo);
    kept -= 15;
    expect(await says(mara, `coffers pay ${name.cleo} 15 "a song"`)).toContain(`has 15, for a song. ${now()}`);
    expect(await mostOf(cleo)).toBe(had + 15);
    kept += 5;
    expect(await says(cleo, 'coffers put 5 "half a song back"')).toContain(now());
    expect(await mostOf(cleo)).toBe(had + 10);
  });

  it('⛔ and nothing, if they are somewhere else', async () => {
    expectOk(await mara.cmd(`contacts add ${name.cleo} friends`));
    cleo.close();
    cleo = await at('cleo', COURT);
    expect(await says(mara, `coffers pay ${name.cleo} 15 "another"`)).toContain('has no bank account, and is not here to be handed it.');
    expect(holds(await says(mara, 'coffers'))).toBe(kept);
  });

  it('⛔ nobody there is by that name', async () => {
    expect(await says(mara, 'coffers pay zzyzx 5 "why"')).toContain("There's no one called 'zzyzx' to pay.");
  });

  it('⭐ today’s lines are on it, and `coffers book` has every one with its act', async () => {
    const said = await says(mara, 'coffers');
    // The spaces as they were sent: a drive's prose folds them.
    const sent = mara.allFrames().map((f) => f.body).join('\n');
    expect(said).toContain(`${name.mara}, a new sign -200`);
    expect(said).toContain(`${name.ben}, found the missing keg -20`);
    expect(said).toContain(`${name.ben}, for the roof +20`);
    const book = await says(mara, 'coffers book');
    expect(book.split('\n').filter((l) => l.includes(`${name.mara}, a new sign -200 `) && /-200 \S+$/.test(l))).toHaveLength(1);
    console.log(`alpha-money: coffers\n${sent}\ncoffers book\n${book}`);
  });

  it('⭐ ground with none of its own says whose it pays from', async () => {
    expect(await says(cleo, 'coffers')).toContain("This ground pays from Saxonberg's coffers. You are not a member there.");
  });

  it('⛔ an agent takes nothing and pays nobody, and may put in', async () => {
    const secret = /\b(sbg_[A-Za-z0-9_-]{43})\b/.exec(await says(mara, 'token issue runner --scope read,run'))?.[1];
    expect(secret, 'a token').toBeTruthy();
    for (const line of ['coffers take 5 "why not"', `coffers pay ${name.ben} 5 "why not"`]) {
      expect(await throughToken(secret!, line), line).toMatchObject([{ kind: 'refused', reason: 'agent-refused' }]);
    }
    kept += 5;
    expect(await throughToken(secret!, 'coffers put 5 "by an agent"')).toEqual([]);
    expect(holds(await says(mara, 'coffers'))).toBe(kept);
  });

  it('⛔ with two who hold the ground, one alone takes nothing', async () => {
    ben.close();
    ben = await at('ben', LOUNGE, { committees: ['/world/lounge'] });
    expect(await says(ben, 'coffers')).toContain(`The lounge holds ${n(kept)} zorkmids.`);
    for (const s of [mara, ben]) {
      expect(await says(s, 'coffers take 100 "a party"')).toContain('Somebody else has to say yes to that one.');
    }
    expect(await says(mara, `coffers pay ${name.ben} 5 "a party"`)).toContain('Somebody else has to say yes to that one.');
    expect(holds(await says(mara, 'coffers'))).toBe(kept);
  });
});

/** Type `line` through an access token, as a program does; the notes that came back. */
async function throughToken(secret: string, line: string): Promise<{ kind: string; reason?: string }[]> {
  const ws = new WebSocket(SERVER_URL().replace(/^http/, 'ws'), { headers: { authorization: `Bearer ${secret}` } });
  try {
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`no answer through the token to '${line}'`)), 60_000);
      ws.once('error', reject);
      ws.on('message', (data) => {
        const frame = JSON.parse(String(data)) as { type?: string; topic?: string; forced?: boolean; outcome?: { notes: { kind: string; reason?: string }[] } };
        if (frame.topic === 'session.link') ws.send(JSON.stringify({ type: 'command', payload: { text: line } }));
        if (frame.type !== 'dispatch-response' || frame.forced) return;
        clearTimeout(timer);
        resolve(frame.outcome!.notes.filter((n) => n.kind === 'refused'));
      });
    });
  } finally {
    ws.close();
  }
}
