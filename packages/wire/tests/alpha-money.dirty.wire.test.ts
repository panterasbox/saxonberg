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
import { SERVER_URL, Session, declareFile, expectOk, uniqueHandle } from '../src/harness';

declareFile({
  file: 'alpha-money.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'panterasbox-lounge'],
  dirtyReason: 'makes money, and leaves some of it in the lounge’s coffers; seats two of its players among those who hold the lounge',
});

const LOUNGE = '/world/lounge/place/lounge';
/** Ground of Terminus's, with a bank in it and no coffers of its own. */
const HALL = '/world/terminus/city/counting-houses/banking-hall';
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
  governor = await Session.open(uniqueHandle('gov'), { startLocation: HALL, offices: ['central-bank-governor'] });
  ben = await at('ben', HALL);
  mara = await at('mara', HALL);
  for (const s of [mara, ben]) expect(await says(s, 'bank open')).toMatch(/account/i);
  for (const [who, units] of [['mara', 1_500], ['ben', 50]] as const) {
    expect(await says(governor, `reserve override ${units} to ${name[who]} "the drive"`)).toMatch(/mints/);
  }
  mara.close();
  ben.close();
  mara = await at('mara', LOUNGE, { committees: ['/world/lounge'] });
  ben = await at('ben', LOUNGE);
  cleo = await at('cleo', LOUNGE);
  console.log(`alpha-money: the lounge is held by: ${await rollOf(mara)}`);
}, 600_000);

afterAll(() => {
  for (const s of [governor, mara, ben, cleo]) s?.close();
});

/** ⭐ Step 14 of the requirements' drive: after every step, the sums agree. */
afterEach(async () => {
  await sums();
}, 120_000);

suite('coffers, by hand (requirements § The surface)', () => {
  it('its help is there to read', async () => {
    const help = await says(ben, 'help coffers');
    expect(help).toContain('coffers put');
    expect(help).toMatch(/Anybody may put money in/);
  });

  it('⭐ bare `coffers` says what there is, to one who holds the ground', async () => {
    expect(await says(mara, 'coffers')).toContain('The lounge holds 0 zorkmids.');
  });

  it('⭐ anybody puts in, out of their bank', async () => {
    const before = await sums();
    expect(await says(mara, 'coffers put 1,000 "to open the bar"')).toContain('Put in: 1,000, for opening the bar. The lounge holds 1,000.');
    expect(await says(ben, 'coffers put 20 "for the roof"')).toContain('Put in: 20, for the roof. The lounge holds 1,020.');
    const after = await sums();
    expect([after.coffers - before.coffers, after.players - before.players, after.total]).toEqual([1_020, -1_020, before.total]);
  });

  it('⛔ and is told what they have, where neither bank nor hand covers it', async () => {
    expect(await says(ben, 'coffers put 31 "more"')).toContain('You have 30.');
    expect(await says(cleo, 'coffers put 5 "a little"')).toContain('You have 0.');
  });

  it('⛔ nobody but those who hold the ground reads it, or takes from it', async () => {
    for (const line of ['coffers', 'coffers book', 'coffers take 5 "why not"', `coffers pay ${name.cleo} 5 "why not"`]) {
      const said = await says(ben, line);
      expect(said, line).toContain('You are not a member here.');
      expect(said, line).not.toMatch(/holds/);
    }
  });

  it('⭐ whoever holds it takes some out, and no more than there is', async () => {
    expect(await says(mara, 'coffers take 200 "a new sign"')).toContain('Taken: 200, for a new sign. The lounge holds 820.');
    const said = await says(mara, 'coffers take 5000 "why not"');
    expect(said).toContain('The lounge holds 820.');
    expect(said).not.toContain('Taken');
  });

  it('⛔ and says what it is for, and how much', async () => {
    for (const line of ['coffers take 5', 'coffers take 5 ""', 'coffers put 5', `coffers pay ${name.ben} 5`]) {
      expect(await says(mara, line), line).toContain('Say what it is for.');
    }
    expect(await says(mara, 'coffers take lots "a party"')).toMatch(/How much\?/);
    expect(holds(await says(mara, 'coffers'))).toBe(820);
  });

  it('⭐ a player with a bank is paid into it', async () => {
    expect(await says(mara, `coffers pay ${name.ben} 20 "found the missing keg"`)).toMatch(
      /has 20, for finding the missing keg\. The lounge holds 800\./,
    );
    expect(await says(ben, 'coffers put 51 "all of it"')).toContain('You have 50.');
  });

  it('⭐ one with no bank gets it in coin, if they are here', async () => {
    expect(await says(mara, `coffers pay ${name.cleo} 15 "a song"`)).toMatch(/has 15, for a song\. The lounge holds 785\./);
    // And coin in the hand goes in as money in a bank does.
    expect(await says(cleo, 'coffers put 5 "half a song back"')).toContain('The lounge holds 790.');
    expect(await says(cleo, 'coffers put 11 "more"')).toContain('You have 10.');
  });

  it('⛔ and nothing, if they are somewhere else', async () => {
    expectOk(await mara.cmd(`contacts add ${name.cleo}`));
    cleo.close();
    cleo = await at('cleo', HALL);
    expect(await says(mara, `coffers pay ${name.cleo} 15 "another"`)).toMatch(/has no bank account, and is not here to be handed it\./);
    expect(holds(await says(mara, 'coffers'))).toBe(790);
  });

  it('⛔ nobody there is by that name, and nobody who is not a player is paid', async () => {
    expect(await says(mara, 'coffers pay zzyzx 5 "why"')).toContain("There's no one called 'zzyzx' to pay.");
  });

  it('⭐ today’s lines are on it, and `coffers book` has every one with its act', async () => {
    const said = await says(mara, 'coffers');
    expect(said).toMatch(/\n {2}today {4}\S.*, to open the bar {2,}\+1,000\n/);
    expect(said).toMatch(/\n {11}\S.*, a new sign {2,}-200\n/);
    expect(said).toMatch(/, found the missing keg {2,}-20\n/);
    const book = await says(mara, 'coffers book');
    expect(book.split('\n').filter((l) => /, a new sign {2,}-200 {2}\S+$/.test(l))).toHaveLength(1);
    console.log(`alpha-money: coffers\n${said}\ncoffers book\n${book}`);
  });

  it('⭐ ground with none of its own says whose it pays from', async () => {
    expect(await says(cleo, 'coffers')).toMatch(/This ground pays from .+'s coffers\. You are not a member there\./);
  });

  it('⛔ an agent takes nothing and pays nobody, and may put in', async () => {
    const secret = /\b(sbg_[A-Za-z0-9_-]{43})\b/.exec(await says(mara, 'token issue runner --scope read,run'))?.[1];
    expect(secret, 'a token').toBeTruthy();
    for (const line of ['coffers take 5 "why not"', `coffers pay ${name.ben} 5 "why not"`]) {
      expect(await throughToken(secret!, line), line).toMatchObject([{ kind: 'refused', reason: 'agent-refused' }]);
    }
    expect(await throughToken(secret!, 'coffers put 5 "by an agent"')).toEqual([]);
    expect(holds(await says(mara, 'coffers'))).toBe(795);
  });

  it('⛔ with two who hold the ground, one alone takes nothing', async () => {
    ben.close();
    ben = await at('ben', LOUNGE, { committees: ['/world/lounge'] });
    expect(await says(ben, 'coffers')).toContain('The lounge holds 795 zorkmids.');
    for (const s of [mara, ben]) {
      expect(await says(s, 'coffers take 100 "a party"')).toContain('Somebody else has to say yes to that one.');
      expect(await says(s, `coffers pay ${name.cleo} 5 "a party"`)).toContain('Somebody else has to say yes to that one.');
    }
    expect(holds(await says(mara, 'coffers'))).toBe(795);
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
