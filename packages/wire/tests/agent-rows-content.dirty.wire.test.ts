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
import { Session, advanceWorldClock, declareFile, isOwnedTestWorld, measure, restartWorld } from '../src/harness';

export const DIRTY_REASON =
  'restarts an owned world (step 10); the look-throughs themselves read and change nothing';

declareFile({
  file: 'agent-rows-content.dirty.wire.test.ts',
  packs: ['platform', 'generic-objects', 'panterasbox-lounge', 'test-fixtures', 'transport', ],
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
