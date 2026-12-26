/**
 * ⭐ Agent rows, driven — the content half of the blocking drive: the
 * look-throughs whose SUBJECT is shipped content (requirements steps 1, 2,
 * 3 and 10). The bar is the reference venue; the dairywoman wears her own
 * jacket; the mule and the frog are animals that now extend a kind. It
 * reads and changes nothing, except across the restart step.
 *
 * Everything the testbed can stand in for is `agent-rows.dirty.wire.test.ts`.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { Session, advanceToHour, advanceWorldClock, declareFile, expectOk, isOwnedTestWorld, measure, plain, restartWorld, storedRows, uniqueHandle } from '../src/harness';

export const DIRTY_REASON =
  'restarts an owned world (step 10); wearables 12 and 17 hold the weather over Market Street, put drink in a player and set the hour, and 18 lends a player the towpath cottage; the look-throughs themselves read and change nothing';

declareFile({
  file: 'agent-rows-content.dirty.wire.test.ts',
  packs: ['platform', 'generic-objects', 'panterasbox-lounge', 'eternal-city', 'morality-commons', 'test-fixtures', 'transport', ],
  dirtyReason: DIRTY_REASON,
});

const BAR = '/world/lounge/place/bar';
const LOUNGE = '/world/lounge';
const DELIGHT = '/world/terminus/country/hearts-delight';
const DAIRYWOMAN = '/world/terminus/country/hearts-delight/agent/dairywoman';
const WILDS = '/world/newbie-wilds';
const MULE = '/system/transport/agent/mule';
const STEADING = '/world/newbie-wilds/steading/yard';
const MERE = '/world/terminus/hills/hollow-mere';
const POOL = '/world/terminus/hills/hollow-mere/place/pool';
const FROG = '/world/terminus/hills/hollow-mere/agent/frog';
const JACKET = '/stuff/thing/clothes/field-jacket';

/**
 * The bar staff's shipped words — or their names, once the viewer has been
 * introduced (a stranger sees the description; after `introduces` fires,
 * the name). Whoever is on the rota is present.
 */
const STAFF = [
  /── Here:[^\n]*\b(Tolla Ninthall|Ambrose Ennick|Wren Harrowtide|Bev Castellane|Jory Merrow|Dave)\b/,
  /\bsquare-built, watchful dwarf\b/,
  /\btall, slow-spoken troll bartender\b/,
  /\bquiet attuned-born bartender\b/,
  /\bbrisk, warm human bartender\b/,
  /\blean, quick-eyed catfolk bartender\b/,
  /\bDave the Barkeep\b/,
];

let founder: Session;

async function ev<T = unknown>(expr: string, parcel: string, s: Session = founder): Promise<T> {
  const r = await s.cmd(`eval --parcel ${parcel} JSON.stringify(${expr})`);
  let said = (await r.said()).trim();
  const VALUE = /^\S+: ("(?:[^"\\]|\\.)*")\s*$/m;
  for (let i = 0; i < 8 && !VALUE.test(said) && !/\berror:|sandbox boundary denied/i.test(said); i++) {
    said += `\n${await s.listen(1_000)}`;
  }
  expect(said, `eval threw: ${expr}`).not.toMatch(/\berror:|sandbox boundary denied/i);
  const m = VALUE.exec(said);
  expect(m, `eval answered no value: ${said.slice(-400)}`).toBeTruthy();
  return JSON.parse(JSON.parse(m![1]!) as string) as T;
}
const byPath = (p: string): string => `StuffApi.findByTemplatePath('${p}')`;

/** A session standing at `place`, seated on the committees its evals read under. */
const at = (place: string, handle: string, committees: string[]): Promise<Session> =>
  Session.open(handle, { startLocation: place, wizard: true, committees });

/** Advance the clock to the next `h`:00 — the animals are looked at by daylight. */
async function advanceTo(h: number): Promise<void> {
  const m = /(\d\d):\d\d/.exec(await founder.prose('testharness clock'));
  if (!m) throw new Error('clock unreadable');
  const by = (h - Number(m[1]) + 24) % 24 || 24;
  await advanceWorldClock(`${by}h`);
}

beforeAll(async () => {
  founder = await Session.open('founder', { startLocation: BAR, wizard: true, committees: [LOUNGE] });
  // The testbed works takes nothing: hold its smith's stand open across this
  // file's clock jump and restart (cast-in-winter's finding; the scaffold
  // half reads her).
  expect((await founder.cmd('testharness setting employment.unpaidStandGameDays 60')).status).toBe('ok');
  // ⭐ Noon: the mule's yard and the frog's pool are outdoors, and at night
  // `look` there reads "pitch dark" — a true answer, and not this drive's.
  await advanceTo(12);
}, 300_000);

afterAll(async () => {
  await founder?.cmd('testharness setting employment.unpaidStandGameDays 3').catch(() => undefined);
  founder?.close();
});

/** Step 1's reading, reused by step 10. */
async function barReadsAsBefore(): Promise<void> {
  const look = await founder.prose('look');
  const present = STAFF.filter((re) => re.test(look));
  expect(present.length, `nobody of the staff in: ${look}`).toBeGreaterThanOrEqual(1);
  // No staff line has grown or lost an article.
  expect(look).not.toMatch(/\b(a|an|the) Dave\b/);
  const bev = await ev<string[] | null>(
    `${byPath('/world/lounge/agent/bev')} ? ${byPath('/world/lounge/agent/bev')}.getContents().map(g => g.getTemplatePath()).sort() : null`,
    LOUNGE,
  );
  if (bev) {
    // One plain work outfit: a work shirt over the person kind's trousers,
    // shoes and jumper (culture-language W8).
    expect(bev).toEqual([
      '/stuff/thing/clothes/canvas-shoes',
      '/stuff/thing/clothes/jumper',
      '/stuff/thing/clothes/student-trousers',
      '/stuff/thing/clothes/work-shirt',
    ]);
  }
}

suite('1 — the bar reads as before', () => {
  it('⭐ the staff on the rota are listed in their shipped words', barReadsAsBefore);

  it('⭐ `look bev`: the weekend opener in her work clothes', async () => {
    const said = await founder.prose('look bev');
    if (/don't see|nothing (called|here)/i.test(said)) return; // off the rota now: step 1's eval read her clothes
    expect(said, said).toMatch(/Wearing:.*(shirt|trousers|shoes)/is);
  });
});

suite('⭐ wearables 2 — the people an author measured, and the clothes the bar\'s people start in', () => {
  /** What everything `path` has on says of its size, and of how it sits on them. */
  const worn = (path: string): Promise<Array<{ row: string; size: string | null; fit: string }>> =>
    ev(`${byPath(path)}.wornStack().map((g) => ({ row: g.getTemplatePath(), size: g.sizeLabel(), fit: g.fitPhrase(${byPath(path)}, 'worn') }))`, LOUNGE);

  it('Tolla and Dave are the height their rows say; her boots are cut to her foot, and are no size', async () => {
    expect(await measure(founder, '/world/lounge/agent/tolla')).toMatchObject({ statureM: 1.36, footM: 0.2 });
    expect((await measure(founder, '/world/lounge/agent/dave')).statureM).toBe(1.75);
    const boots = (await worn('/world/lounge/agent/tolla')).find((g) => g.row === '/world/lounge/thing/garment/hold-boots');
    expect(boots).toMatchObject({ size: null, fit: '' });
  });

  it('a dwarf, a troll, a catfolk, two humans and an attuned-born: nothing they were issued pinches, binds or hangs', async () => {
    for (const who of ['tolla', 'ambrose', 'jory', 'bev', 'dave', 'wren']) {
      const path = `/world/lounge/agent/${who}`;
      await measure(founder, path); // stands them up, if the rota has them away
      const on = await worn(path);
      expect(on.length, `${who} is dressed`).toBeGreaterThanOrEqual(3);
      expect(on.filter((g) => g.fit !== ''), who).toEqual([]);
    }
  }, 120_000);
});

suite('2 — working people work as before (content)', () => {
  it('⭐ the dairywoman wears ONE field jacket — her seat’s — and is alive', async () => {
    const s = await at(`${DELIGHT}/dairy/place/yard`, 'ar-delight', [DELIGHT]);
    try {
      const on = await ev<string[]>(`${byPath(DAIRYWOMAN)}.getContents().map(g => g.getTemplatePath())`, DELIGHT, s);
      expect(on.filter((p) => p === JACKET), on.join()).toHaveLength(1);
      expect(await ev<boolean>(`${byPath(DAIRYWOMAN)}.isAlive()`, DELIGHT, s)).toBe(true);
    } finally {
      s.close();
    }
  });
});

suite('3 — animals read as before (content)', () => {
  it('⭐ the pack mule is named as before, and alive — a draft animal under the animal kind', async () => {
    const s = await at(STEADING, 'ar-wilds', [WILDS]);
    try {
      expect(await s.prose('look')).toMatch(/\bpack mule\b/);
      expect(await ev<boolean>(`${byPath(MULE)}.isAlive()`, WILDS, s)).toBe(true);
      expect(await ev<string>(`${byPath(MULE)}.constructor.name`, WILDS, s)).toBe('DraftAnimal');
    } finally {
      s.close();
    }
  });

  it('⭐ the Hollow Mere bullfrog is named as before, and alive — a wild animal by its kind', async () => {
    const s = await at(POOL, 'ar-mere', [MERE]);
    try {
      expect(await s.prose('look')).toMatch(/\bbullfrog\b/);
      expect(await ev<boolean>(`${byPath(FROG)}.isAlive()`, MERE, s)).toBe(true);
      expect(await ev<string>(`${byPath(FROG)}.constructor.name`, MERE, s)).toBe('Beast');
    } finally {
      s.close();
    }
  });
});

suite('10 — restart (content)', () => {
  it.skipIf(!isOwnedTestWorld())('⭐ after a restart the bar staff and the mule read the same', async () => {
    await restartWorld();
    founder.close();
    founder = await Session.open('founder', { startLocation: BAR, wizard: true, committees: [LOUNGE] });
    await barReadsAsBefore();
    const s = await at(STEADING, 'ar-wilds2', [WILDS]);
    try {
      expect(await s.prose('look')).toMatch(/\bpack mule\b/);
      expect(await ev<boolean>(`${byPath(MULE)}.isAlive()`, WILDS, s)).toBe(true);
    } finally {
      s.close();
    }
  }, 2_000_000); // ⚠ a restart under load outlasted 300 s on the first drive
});

// ───────────────────────── the ground in the launch world ─────────────────────────

const STREET = '/world/eternal-city';
const CORNER = '/world/eternal-city/place/corner';
const BOTTLE = '/world/lounge/thing/shards/broken-glass';
const SPILL = '/world/lounge/thing/footing/spill';
const FELL = /sprawling|out from under/;
const CUT = /You step on broken glass\. It opens the sole of your foot\./;
const squash = (t: string): string => plain(t).replace(/&quot;/g, '"').replace(/\s+/g, ' ').replace(/ ([;,.])/g, '$1').trim();

/** One way, by one gait; everything the walker read of it. */
async function crossing(s: Session, text: string): Promise<string> {
  await s.drainProse();
  const r = await s.cmd(text);
  expectOk(r);
  return squash(`${await r.said()} ${await s.listen(1_500, { sinceDrain: true })}`);
}
/** Put something on or take it off, and wait for it. */
async function dressing(s: Session, text: string): Promise<void> {
  const r = await s.cmd(text);
  expectOk(r);
  const step = r.notes.find((n) => n.kind === 'engagement-started') as { engagementId?: string } | undefined;
  if (step?.engagementId) await s.awaitActivity(step.engagementId);
}
/** The hazards a room holds, there now or not. */
const hazardsIn = (room: string, parcel: string): Promise<string[]> =>
  ev(`${room}.getContents().filter((t) => MixinApi.isHazard(t)).map((t) => t.getTemplatePath()).sort()`, parcel);
const leftHarms = (): number => storedRows('accountability_events').filter((r) => String(r.sessionId).startsWith('left:')).length;

/**
 * Dave's floor as in a watch when the bottle, or the spill, or neither is there.
 * Which watches those are is the place's own, and may be a day off: this says
 * it is one now, and `asAuthored` gives the floor its own hours back.
 */
async function watchWhen(bottle: boolean, spill: boolean): Promise<void> {
  const as = (there: boolean): string => `{ every: 6, share: ${there ? 1 : 0} }`;
  await ev(`(${byPath(BOTTLE)}.setPresence(${as(bottle)}), ${byPath(SPILL)}.setPresence(${as(spill)}), 1)`, LOUNGE);
}
async function asAuthored(): Promise<void> {
  await ev(`(${byPath(BOTTLE)}.setPresence({ every: 6, share: 0.25 }), ${byPath(SPILL)}.setPresence({ every: 6, share: 0.33 }), 1)`, LOUNGE);
}

suite('⭐ wearables 17 — the ground in the launch world', () => {
  let newcomer: Session;

  it('Market Street: the setts, the loose cobble and the wet are there to read, and nobody who walks comes to grief', async () => {
    newcomer = await Session.open(uniqueHandle('ar-street'), { startLocation: CORNER });
    // A pin is what the sky has been doing all along, the winter just gone included; the ground follows when the
    // weather next turns, inside six hours.
    const groundAfter = async (sky: 'clear' | 'rain', lies: RegExp): Promise<string> => {
      expectOk(await newcomer.cmd(`testharness weather-pin ${sky}`));
      let floor = squash(await newcomer.prose('look floor'));
      for (let i = 0; i < 4 && !lies.test(floor); i++) {
        await advanceWorldClock('2h');
        floor = squash(await newcomer.prose('look floor'));
      }
      console.log(`17, the street, ${sky}: ${floor}`);
      expect(floor).toMatch(lies);
      expect(floor).toMatch(/One cobble sits loose and proud of the rest, with a gap all round it\./);
      return floor;
    };
    await groundAfter('clear', /granite, set as paving\./);
    await groundAfter('rain', /Water stands in a film over the stone and takes the light\./);
    // In the shoes they were issued, there and back in the rain, whatever the hour.
    for (const way of ['east', 'east', 'west', 'west']) expect(await crossing(newcomer, `walk ${way}`), way).not.toMatch(FELL);
    // …and with every lamp out.
    for (const place of ['corner', 'middle']) {
      const s = await Session.open(uniqueHandle('ar-lamp'), { startLocation: `${STREET}/place/${place}` });
      expectOk(await s.cmd('testharness light pitch-black'));
      s.close();
    }
    for (const way of ['east', 'west']) expect(await crossing(newcomer, `walk ${way}`), 'dark').not.toMatch(FELL);
    // A run in the dark finds the cobble, or the wet.
    expect(await crossing(newcomer, 'run east')).toMatch(FELL);
    for (const place of ['corner', 'middle']) {
      const s = await Session.open(uniqueHandle('ar-lamp'), { startLocation: `${STREET}/place/${place}` });
      expectOk(await s.cmd('testharness light clear'));
      s.close();
    }
    expectOk(await newcomer.cmd('testharness weather-unpin'));
  }, 900_000);

  it('the lounge: run into at night, drunk, in boots a size too big — nothing there to trip on', async () => {
    await advanceToHour(23);
    const s = await Session.open(uniqueHandle('ar-reveller'), { startLocation: BAR });
    await measure(s, 'me', 1.75, 0.266);
    await dressing(s, 'remove me:i:shoes:worn');
    expectOk(await s.cmd('drop shoes'));
    const said = plain(await s.prose('testharness garment /stuff/thing/armor/leather-boots 4')).replace(/&quot;/g, '"');
    await dressing(s, `wear #${/"id":"([^"]+)"/.exec(said)![1]}`);
    const me = String(((await s.query('me', { fields: 'ref' })) as Array<{ stuffId: string }>)[0]!.stuffId);
    const bac = await ev<number>(`(StuffApi.findById('${me}').introduceToxin('alcohol', 110), StuffApi.findById('${me}').getBAC().rawValue())`, LOUNGE);
    console.log(`17, blood alcohol ${bac}`);
    expect(bac).toBeGreaterThan(0.12);
    const run = await crossing(s, 'run south');
    console.log(`17, the lounge: ${run}`);
    expect(run).toMatch(/lounge/i);
    expect(run).not.toMatch(FELL);
    expect(squash(await s.prose('look floor'))).not.toMatch(/broken|spilled|cobble/i);
    expect(await hazardsIn(`StuffApi.findById('${me}').getContainer()`, LOUNGE), 'it lists none').toEqual([]);
    s.close();
  }, 900_000);
});

suite('⭐ wearables 18 — a house rule: shoes off', () => {
  const COTTAGE = '/world/terminus/city/wharfside/cottage';
  const TOWPATH = '/world/terminus/country/valley-road/towpath';
  const REALM = '/world/terminus';

  it('in shoes and out of them, both walk in; the holder thinks better of the one who took them off', async () => {
    const clerk = await at(TOWPATH, uniqueHandle('ar-clerk'), [REALM]);
    const town = await ev<unknown>(`ParcelApi.coveringParcelOfSync('${COTTAGE}').getOwner()`, REALM, clerk);
    // ⚠ No seat on the town's committee: one who holds it that way is given no title of their own.
    const holder = await Session.open(uniqueHandle('ar-holder'), { startLocation: `${COTTAGE}/place/room`, wizard: true, parcels: [COTTAGE] });
    const id = async (s: Session): Promise<string> => String(((await s.query('me', { fields: 'ref' })) as Array<{ stuffId: string }>)[0]!.stuffId);
    const host = await id(holder);
    const regard = async (of: string): Promise<number> => ev<number>(`StuffApi.findById('${host}').regardFor(StuffApi.findById('${of}'))`, COTTAGE, holder);
    try {
      expectOk(await holder.cmd('testharness light lit'));
      const came: Array<{ said: string; regard: number }> = [];
      for (const shod of [true, false]) {
        const s = await Session.open(uniqueHandle('ar-caller'), { startLocation: TOWPATH });
        if (!shod) await dressing(s, 'remove me:i:shoes:worn');
        const me = await id(s);
        const said = await crossing(s, 'go door');
        await new Promise((r) => setTimeout(r, 3_000));
        came.push({ said, regard: await regard(me) });
        expect(await ev<boolean>(`StuffApi.findById('${me}').getContainer() === StuffApi.findById('${host}').getContainer()`, COTTAGE, holder), 'let in').toBe(true);
        s.close();
      }
      console.log(`18: ${JSON.stringify(came)}`);
      expect(came.map((c) => c.regard)).toEqual([0, 2]);
      for (const c of came) expect(c.said).toMatch(/cottage/i);
    } finally {
      await holder.cmd('testharness light clear');
      await ev(`ParcelApi.transfer('${COTTAGE}', ${JSON.stringify(town)}).then(() => 1)`, COTTAGE, holder);
      holder.close();
      clerk.close();
    }
  }, 600_000);
});

suite("⭐ wearables 12 — Dave's floor, and who comes to grief on it", () => {
  afterAll(async () => {
    await asAuthored().catch(() => undefined);
  });

  it('the bottle is there to read, in its watch and not in another', async () => {
    expect(await hazardsIn(byPath(BAR), LOUNGE)).toEqual([SPILL, BOTTLE]);
    // By the row's own hours, each is there some of the time: a season of watches.
    const shares = await ev<number[]>(
      `[${byPath(BOTTLE)}, ${byPath(SPILL)}].map((h) => Array.from({ length: 360 }, (_, i) => h.presentAt(i * 21600 + 60)).filter(Boolean).length / 360)`,
      LOUNGE,
    );
    console.log(`12, there for ${shares.join(' and ')} of a season`);
    expect(shares[0]).toBeGreaterThan(0.15);
    expect(shares[0]).toBeLessThan(0.35);
    expect(shares[1]).toBeGreaterThan(0.23);
    expect(shares[1]).toBeLessThan(0.43);
    await watchWhen(true, false);
    const floor = squash(await founder.prose('look floor'));
    console.log(`12, the floor: ${floor}`);
    expect(floor).toMatch(/Old boards, sticky by the bar\./);
    expect(floor).toMatch(/A broken bottle lies in pieces by the stools\./);
    expect(floor).not.toMatch(/Something has been spilled/);
    console.log(`12, the room: ${squash(await founder.prose('look here'))}`);
  }, 900_000);

  it('⭐ nobody who works there would be cut or slip, whoever is on', async () => {
    const staff = await ev<Record<string, { spill: boolean; glass: boolean }>>(
      `Object.fromEntries(['tolla','ambrose','wren','bev','jory','dave','stew'].map((n) => StuffApi.findByTemplatePath('/world/lounge/agent/' + n)).filter(Boolean).map((b) => [b.getTemplatePath().split('/').pop(), { spill: b.stepClears(${byPath(SPILL)}, 'walk'), glass: [b.stepClears(${byPath(BOTTLE)}, 'walk'), b.footOpenToEdge() === null].some(Boolean) }]))`,
      LOUNGE,
    );
    console.log(`12, the staff: ${JSON.stringify(staff)}`);
    expect(Object.keys(staff).length).toBeGreaterThanOrEqual(6);
    for (const [who, kept] of Object.entries(staff)) expect(kept, who).toEqual({ spill: true, glass: true });
  }, 300_000);

  it('a guest in shoes walks over it; a bare foot is cut, and nobody is blamed', async () => {
    await watchWhen(true, false);
    const s = await Session.open(uniqueHandle('ar-guest'), { startLocation: BAR });
    expect(await crossing(s, 'walk south')).not.toMatch(FELL);
    const shod = await crossing(s, 'walk north');
    expect(shod).not.toMatch(CUT);
    expect(shod).not.toMatch(FELL);
    await crossing(s, 'walk south');
    await dressing(s, 'remove me:i:shoes:worn');
    const before = leftHarms();
    const bare = await crossing(s, 'walk north');
    console.log(`12, barefoot: ${bare}`);
    expect(bare).toMatch(CUT);
    await new Promise((r) => setTimeout(r, 2_000));
    expect(leftHarms(), 'on nobody').toBe(before);
    s.close();
  }, 600_000);

  it('…and in another watch its sentence is gone', async () => {
    await watchWhen(false, true);
    const floor = squash(await founder.prose('look floor'));
    console.log(`12, another watch: ${floor}`);
    expect(floor).toMatch(/Old boards, sticky by the bar\./);
    expect(floor).not.toMatch(/bottle/);
    expect(floor).toMatch(/Something has been spilled here/);
  }, 900_000);
});
