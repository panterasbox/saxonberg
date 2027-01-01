/**
 * The herdbook (W8 / D19–D21, D79, P4) — **the herd is a record, and it
 * is kept by somebody else.**
 *
 * Three claims, and the third is the one that would be quietly wrong
 * without a test:
 *
 *  1. ⭐ **Head *n* drafted twice is the same animal.** Seeded, never
 *     drawn — the answer was true before anyone asked.
 *  2. ⚠ **Returning folds what became of it into the record**, and the
 *     asymmetry is honest: its identity was the record, not the flesh.
 *  3. ⚠⚠ **The read verifies the PATH, not the kind tag.** The document
 *     store is shared and `kind` is forgeable by anybody who can write a
 *     document; what nobody can forge is a path under a branch titled to
 *     somebody else. A read that trusted the tag would let a keeper
 *     write `kind: 'herd'` on their own home branch and have it count —
 *     which is the lemons fraud with the engine supplying the pen.
 */

import '@saxonberg/server/test-bootstrap';
import { withSaveMany } from '@saxonberg/server/mud/lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import HerdRegistry, {
  HERD_PREFIX,
  HERD_KIND,
  type HerdRecord,
} from '../idea/HerdRegistry';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { DocumentApi } from '@saxonberg/server/mud/api/document';
import { StoredDocument } from '@saxonberg/server/mud/lib/document/StoredDocument';
import { Document } from '@saxonberg/server/mud/lib/persistence/Document';
import { PersistenceManager } from '@saxonberg/server/mud/lib/persistence/__tests__/backend-store';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { makeStuff, makeStuffAtPath } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import Herdbook from '../thing/Herdbook';
import Livestock from '../agent/Livestock';
import Species from '@saxonberg/server/mud/lib/species/Species';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import { AccessApi } from '@saxonberg/server/mud/api/access';
import { Idea } from '@saxonberg/server/mud/lib/stuff/Idea';
import { TestHarnessApi } from '@saxonberg/server/mud/api/test-harness';

/**
 * ⭐ The keeper (controller-liquidity D9): whoever holds the herd's home
 * ground. The register's acts ask it; these tests stand one up.
 */
function keeper(): Stuff {
  vi.spyOn(AccessApi, 'heldExtents').mockResolvedValue(['/world/test']);
  return makeStuff(() => new Idea());
}

const REGISTRY_PATH = '/trade/ranching/idea/HerdRegistry';

let store: Map<string, Array<Record<string, unknown>>>;
let ids = 0;

function col(name: string): Array<Record<string, unknown>> {
  let a = store.get(name);
  if (!a) {
    a = [];
    store.set(name, a);
  }
  return a;
}

function installStore(): void {
  store = new Map();
  ids = 0;
  const save = vi.fn(async (c: string, doc: Record<string, unknown>) => {
    const arr = col(c);
    if (doc._id) {
      const i = arr.findIndex((d) => d._id === doc._id);
      if (i >= 0) arr[i] = { ...doc };
      else arr.push({ ...doc });
      return doc._id as string;
    }
    const id = String(++ids);
    arr.push({ ...doc, _id: id });
    return id;
  });
  const find = vi.fn(async (c: string, q: Record<string, unknown>) => {
    const keys = Object.keys(q);
    return col(c).filter((d) =>
      keys.every((k) => {
        const want = q[k];
        if (want && typeof want === 'object' && '$regex' in (want as object)) {
          const re = new RegExp((want as { $regex: string }).$regex);
          return typeof d[k] === 'string' && re.test(d[k] as string);
        }
        return d[k] === want;
      }),
    );
  });
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(withSaveMany({
    save,
    find,
    findById: vi.fn(async (c: string, id: string) => col(c).find((d) => d._id === id) ?? null),
    delete: vi.fn(async () => undefined),
    isConnected: () => true,
  }) as unknown as PersistenceManager);
  installV1QuantityMarshallers();
  Document.setMarshallerResolver(
    () => undefined,
    async () => undefined,
  );
}

/** Put a document in the store with no gate at all — the attacker's view. */
async function forge(path: string, data: Record<string, unknown>): Promise<void> {
  const doc = new StoredDocument();
  doc.path = path;
  doc.owner = '/home/iris';
  doc.kind = HERD_KIND;
  doc.data = data;
  await doc.save();
}

function registry(): HerdRegistry {
  return makeStuffAtPath(() => new HerdRegistry(), REGISTRY_PATH);
}

const HERD: HerdRecord = {
  herdId: 'kestrel-flock',
  name: 'the Kestrel flock',
  speciesPath: '/nature/idea/species/_test/sheep',
  tally: 40,
  foundingMeanAgeDays: 400,
  holderRef: 'player:/platform/agent/Avatar/iris',
  homeExtent: '/world/test/lot-1',
  founded: 1_000,
  drafted: [],
  overlay: {},
};


/** One person both acting and named (call-security pass D15): `keeper()` makes a new one per call. */
const asOne = <T,>(make: () => Stuff, act: (who: Stuff) => T): T => {
  const who = make();
  return TestHarnessApi.actAs(who, () => act(who));
};

describe('the herdbook', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
    installStore();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('files and reads a herd', async () => {
    const r = registry();
    const path = await r.file(HERD);
    expect(path).toBe(`${HERD_PREFIX}/kestrel-flock`);
    const back = await r.read('kestrel-flock');
    expect(back?.tally).toBe(40);
    expect(back?.name).toBe('the Kestrel flock');
  });

  it('refuses a herd with nothing in it to trust', async () => {
    const r = registry();
    await expect(
      r.file({ ...HERD, herdId: '', speciesPath: '' }),
    ).rejects.toThrow(/refusing/);
  });

  it('⚠⚠ a forged `kind: herd` on somebody else’s branch does NOT count', async () => {
    // The whole of P4: a keeper writes a herd document on their own home
    // branch, where they legitimately hold title, and claims forty prize
    // ewes. The path is what nobody can forge.
    const r = registry();
    // ⚠ Written STRAIGHT into the store, which is the honest model of
    // the attack: a keeper legitimately holds title over their own home
    // branch, so the ordinary write gate lets them put whatever they
    // like there — including a document tagged `kind: 'herd'` claiming
    // nine hundred prize ewes.
    await forge('/home/iris/my-prize-flock', {
      ...HERD,
      herdId: 'my-prize-flock',
      tally: 999,
    });
    expect(await r.read('my-prize-flock')).toBeNull();
    expect(await r.named('my-prize-flock')).toBeNull();
    expect(await r.isEmpty()).toBe(true);
  });

  it('⚠ and neither does a sibling path that merely SHARES the prefix', async () => {
    // `/trade/ranching/herdsX/…` is not under `/trade/ranching/herds`,
    // which is why the separator is part of the test.
    const r = registry();
    await forge('/trade/ranching/herdsX/sneaky', { ...HERD, herdId: 'sneaky' });
    expect(await r.named('sneaky')).toBeNull();
    expect(await r.isEmpty()).toBe(true);
  });

  it('⭐ drafting and returning move one head across the boundary', async () => {
    const r = registry();
    await r.file(HERD);
    expect(await asOne(keeper, (who) => r.draft('kestrel-flock', 17, who))).toBe(true);
    // Twice is a refusal, not a second animal.
    expect(await asOne(keeper, (who) => r.draft('kestrel-flock', 17, who))).toBe(false);
    expect((await r.read('kestrel-flock'))?.drafted).toEqual([{ index: 17 }]);

    expect(
      await r.returnHead('kestrel-flock', 17, { flesh: 31.5, handling: 0.7 }),
    ).toBe(true);
    const back = await r.read('kestrel-flock');
    expect(back?.drafted).toEqual([]);
    // ⚠ What became of it is remembered while it is not an object.
    expect(back?.overlay['17']).toMatchObject({ flesh: 31.5, handling: 0.7 });
  });

  it('⭐ D9: the register refuses a draft by somebody who does not keep the herd', async () => {
    const r = registry();
    await r.file(HERD);
    vi.spyOn(AccessApi, 'heldExtents').mockResolvedValue([]);
    const stranger = makeStuff(() => new Idea());
    expect(await TestHarnessApi.actAs(stranger, () => r.draft('kestrel-flock', 17, stranger))).toBe('not-keeper');
    expect((await r.read('kestrel-flock'))?.drafted).toEqual([]);
  });

  it('refuses a head that is not in the tally, or not out', async () => {
    const r = registry();
    await r.file(HERD);
    expect(await asOne(keeper, (who) => r.draft('kestrel-flock', 40, who))).toBe(false);
    expect(await asOne(keeper, (who) => r.draft('kestrel-flock', -1, who))).toBe(false);
    expect(await r.returnHead('kestrel-flock', 3, {})).toBe(false);
  });
});

describe('the seeded head', () => {
  const shape = { herdId: 'kestrel-flock', meanAgeDays: 400, femaleFraction: 0.85 };

  it('⭐⭐ head n twice is the SAME animal — seeded, never drawn', () => {
    expect(registry().headSample(shape, 17)).toEqual(registry().headSample(shape, 17));
  });

  it('⚠ and it is not a glob: the members DIVERGE', () => {
    // A glob's members are identical and share one state. A herd's are
    // unindividuated and their states diverge — the opposite thing, and
    // the reason the management game is about the tail.
    const heads = Array.from({ length: 40 }, (_, i) => registry().headSample(shape, i));
    expect(new Set(heads.map((h) => h.flesh)).size).toBeGreaterThan(20);
    expect(new Set(heads.map((h) => h.frame)).size).toBeGreaterThan(20);
    // …and both sexes are in there, at roughly the authored fraction.
    const ewes = heads.filter((h) => h.sex === 'female').length;
    expect(ewes).toBeGreaterThan(25);
    expect(ewes).toBeLessThan(40);
  });

  it('a different herd is a different flock, not a shifted one', () => {
    const other = { ...shape, herdId: 'other-flock' };
    expect(registry().headSample(other, 17)).not.toEqual(registry().headSample(shape, 17));
  });

  it('⭐ the register’s overlay WINS over the seed, field by field', () => {
    const seeded = registry().headSample(shape, 17);
    const folded = registry().headSample(shape, 17, { flesh: 12 });
    expect(folded.flesh).toBe(12);
    // Everything it does not name is untouched.
    expect(folded.handling).toBe(seeded.handling);
    expect(folded.sex).toBe(seeded.sex);
  });
});


/**
 * ⭐⭐ **The book on the wall — the door into all of this.**
 *
 * `draft` was afforded by NOTHING and no herd could be filed in play at
 * all, which are the same hole seen from two sides: the mechanisms were
 * built and tested and a player standing in the byre got *"I don't
 * understand 'draft'"*. A live drive found it.
 *
 * The seam is the real-world one — **you fill in the form; the society
 * keeps the book.** The venue authors the herd on its own row; the row
 * files it onto the trade's branch, where the venue cannot edit it
 * afterwards.
 */
describe('the herdbook fixture', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
    installStore();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  const book = (over: Partial<Record<string, unknown>> = {}): Herdbook => {
    const b = makeStuffAtPath(
      () => new Herdbook(),
      '/world/test/thing/herdbook',
    ) as Herdbook;
    b.setHerdId((over.herdId as string) ?? 'college-herd');
    b.setHerdName((over.herdName as string) ?? 'the college herd');
    b.setSpeciesPath((over.speciesPath as string) ?? '/nature/idea/species/_test/cow');
    b.setTally((over.tally as number) ?? 6);
    b.setHolderRef((over.holderRef as string) ?? 'organization:/stuff/idea/Government/x');
    b.setHomeExtent((over.homeExtent as string) ?? '/world/test/field');
    return b;
  };

  it('⭐⭐ affords `draft` to whoever is in the room', () => {
    // The `ClaimsRegister` shape: a trade's acts are conferred by the
    // trade's own fixtures. Environment AND peers, so it works standing
    // next to it and for anybody else in the byre.
    const c = Herdbook.commandContributions;
    expect(c.environment).toContain('trade/ranching/cmd/ranching/draft.yaml');
    expect(c.peers).toContain('trade/ranching/cmd/ranching/draft.yaml');
    // ⚠ Not `self`: you do not carry the byre's book around with you.
    expect(c.self).toEqual([]);
  });

  it('⭐ registering it FILES the herd onto the trade\'s branch', async () => {
    const reg = registry(); // the register has to exist to file into
    const b = book();
    await b.onCreate();

    const filed = await reg.read('college-herd');
    expect(filed).not.toBeNull();
    expect(filed!.tally).toBe(6);
    expect(filed!.name).toBe('the college herd');
    expect(filed!.homeExtent).toBe('/world/test/field');
    // ⚠⚠ And it landed under the REGISTRY prefix, not under the venue's
    // own branch — which is the whole of P4. A record the college could
    // edit would be worth nothing to a buyer.
    const rows = col('documents').filter((d) => d.kind === HERD_KIND);
    expect(rows).toHaveLength(1);
    expect(String(rows[0]!.path)).toContain(HERD_PREFIX);
  });

  it('⚠⚠ filing is GET-OR-CREATE — a cold room never rolls the herd back', async () => {
    const reg = registry();
    const b = book();
    await b.onCreate();

    // The herd lives a bit: one head out, and the register remembers
    // something about another.
    await asOne(keeper, (who) => reg.draft('college-herd', 2, who));
    const live = (await reg.read('college-herd'))!;
    live.overlay['4'] = { flesh: 31, note: 'the thin one' };
    await reg.update(live);

    // The room goes cold and comes back. If this re-filed, six head with
    // no history would silently replace everything that had happened.
    await b.onCreate();

    const after = (await reg.read('college-herd'))!;
    expect(after.drafted.map((d) => d.index)).toEqual([2]);
    expect(after.overlay['4']?.note).toBe('the thin one');
  });

  it('a book naming no herd files nothing, and says nothing', async () => {
    const reg = registry();
    const b = makeStuffAtPath(
      () => new Herdbook(),
      '/world/test/thing/blank-book',
    ) as Herdbook;
    await expect(b.onCreate()).resolves.toBeUndefined();
    expect(await reg.isEmpty()).toBe(true);
  });
});


/**
 * ⚠⚠ **A head has to be addressable as what it is**, and for a while it
 * was not.
 *
 * A `Creature` composes `Visible` and `Named` but not `Perceptible`,
 * because a person is addressed by their NAME. An animal is not. The
 * livestock row has always authored
 * `keywords: [head, stock, animal, beast]` and every one of them was
 * silently discarded — the applier writes only what `fieldMeta`
 * declares, and nothing declared `keywords`. In play a drafted head
 * answered to `stock` and nothing else, and only because *"a head of
 * stock"* is its short description: `handle beast` said *"that is not an
 * animal you can work with"* about the animal in front of you.
 */
describe('a drafted head is addressable', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
    installStore();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('⚠⚠ composes Perceptible, so the row\'s authored keywords are REAL', async () => {
    const beast = await StuffApi.create(() => new Livestock());
    expect(MixinApi.isPerceptible(beast as unknown as Stuff)).toBe(true);
    beast.setKeywords(['head', 'stock', 'animal', 'beast']);
    expect(beast.getKeywords()).toContain('beast');
  });

  it('⭐ binding the species is what lets it answer to `cow`', async () => {
    const species = makeStuffAtPath(
      () => new Species(),
      '/nature/idea/species/_test/cow',
    ) as Species;
    species.setCommonNames(['cow', 'heifer', 'calf']);

    const beast = await StuffApi.create(() => new Livestock());
    beast.setKeywords(['head', 'stock']);
    beast.setSpecies(species);

    // ⭐ The binding is a PATH, resolved on read — which is why standing
    // the species up matters: an unstamped instance would set nothing.
    expect(beast.getSpecies()).not.toBeNull();

    // What `draft` folds in: the generic words stay, the species' own
    // words join them, and the head presents as what it is.
    const names = beast.getSpecies()!.getCommonNames().map((n) => n.toLowerCase());
    beast.setKeywords([...new Set([...beast.getKeywords(), ...names])]);
    expect(beast.getKeywords()).toEqual(
      expect.arrayContaining(['head', 'stock', 'cow', 'heifer', 'calf']),
    );
  });

  it('⚠ setSpecies on an UNSTAMPED species silently binds nothing', async () => {
    // The seam worth knowing about: the binding is `getTemplatePath()`,
    // so a species that was cloned rather than resolved records `null`
    // and the head comes up with no body plan behind it. It is why
    // `draft` stands the species up instead of taking whatever is handy.
    const loose = await StuffApi.create(() => new Species());
    const beast = await StuffApi.create(() => new Livestock());
    beast.setSpecies(loose);
    expect(beast.getSpecies()).toBeNull();
  });
});


/**
 * ⚠⚠ **`breed` writes SERVED, and the tally does not move.**
 *
 * The first cut incremented the tally the instant the verb was typed
 * while announcing a gestation of 145 days — so the lambs existed
 * immediately, were born adult (every head read as a flat 400 days), and
 * the herd was an unbounded faucet for the length of a season. It also
 * claimed heredity it did not have: the new head was `hash(herdId#index)`
 * and the parentage was a note nothing read.
 *
 * These tests hold the two facts that keep it honest.
 */
describe('breeding is a record, not a birth', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
    installStore();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('⚠⚠ the overlay carries `served`, and the record has no birth to make', async () => {
    const reg = registry();
    await reg.file(HERD);
    const herd = (await reg.read(HERD.herdId))!;
    const before = herd.tally;

    // What `breed` does, in one write: the fourth ruled column.
    herd.overlay['3'] = { ...(herd.overlay['3'] ?? {}), served: 12_345 };
    await reg.update(herd);

    const after = (await reg.read(HERD.herdId))!;
    expect(after.overlay['3']?.served).toBe(12_345);
    // ⭐ The tally is untouched. Nothing was born, because nothing has
    // gestated — that is the follow-on's whole job.
    expect(after.tally).toBe(before);
  });

  it('⭐ `bornAt` round-trips — the seam gestation lands on', async () => {
    const reg = registry();
    await reg.file(HERD);
    const herd = (await reg.read(HERD.herdId))!;
    herd.overlay['7'] = { bornAt: 999_000 };
    await reg.update(herd);
    expect((await reg.read(HERD.herdId))!.overlay['7']?.bornAt).toBe(999_000);
    // ⚠ Nothing WRITES it yet, and that is deliberate. It is read first
    // by the age derive, so a lamb is a lamb the day breeding writes one.
  });

  it('⭐⭐ a herd carries what its founding head were, so age can DERIVE', async () => {
    const reg = registry();
    await reg.file({ ...HERD, foundingMeanAgeDays: 1100 });
    expect((await reg.read(HERD.herdId))!.foundingMeanAgeDays).toBe(1100);
    // A record that predates the field still reads sanely rather than 0.
    await reg.file({ ...HERD, herdId: 'old-book', foundingMeanAgeDays: 0 });
    expect((await reg.read('old-book'))!.foundingMeanAgeDays).toBeGreaterThan(0);
  });
});


/**
 * ⚠⚠ **A register keeps its OWN book**, and that is now the whole of the
 * gate.
 *
 * `DocumentApi` used to carry a `saveHerd` with `/trade/ranching/herds`,
 * `/trade/ranching` and a `FromTemplate` naming this class **as kernel
 * constants** — a pack's namespace hardcoded in the engine. The kernel
 * learns the shape now, and what stops a class declaring itself registrar
 * of somebody's home directory is structural: the owner must be a branch
 * the register itself sits under.
 */
describe('the register transport is nameless and structural', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
    installStore();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('⭐ the herdbook declares its own branch, owner and kind', () => {
    const r = registry();
    expect(r.getRegisterPrefix()).toBe(HERD_PREFIX);
    expect(r.getRegisterOwner()).toBe('/trade/ranching');
    expect(r.getRegisterKind()).toBe(HERD_KIND);
    // ⭐ And it sits under the branch it owns — which is what makes the
    // declaration mean anything.
    expect(r.getTemplatePath()!.startsWith(`${r.getRegisterOwner()}/`)).toBe(true);
  });

  it('⚠⚠ a register that does NOT sit under its claimed owner is refused', async () => {
    // The attack the old allowlist was standing in for: declare yourself
    // registrar of a branch you have no business in.
    const rogue = makeStuffAtPath(
      () => new HerdRegistry(),
      '/home/iris/idea/NotAReallyARegister',
    ) as HerdRegistry;
    rogue.setRegisterOwner('/trade/ranching');
    rogue.setRegisterPrefix(HERD_PREFIX);
    rogue.setRegisterKind(HERD_KIND);

    await expect(
      rogue.file({ ...HERD, herdId: 'stolen' }),
    ).rejects.toThrow(/does not sit under/i);
  });

  it('⚠ and a path outside the register\'s own branch is refused', async () => {
    const r = registry();
    // Same register, different declared branch: the write it then makes
    // does not land in it, and the kernel says so.
    r.setRegisterPrefix('/trade/ranching/somewhere-else');
    await expect(r.file({ ...HERD, herdId: 'astray' })).rejects.toThrow(
      /is not in/i,
    );
  });

  it('⚠⚠ and NOBODY but the register can reach the transport', () => {
    // The relational half of the contract: the caller must be a
    // `Registrar` AND must be the register it is writing for. A test —
    // or a controller, or another pack — calling it directly is denied
    // before any of the structural checks run.
    const r = registry();
    // ⚠ Denied SYNCHRONOUSLY — the gate refuses before the method body
    // runs at all, so there is no promise to reject.
    expect(() =>
      DocumentApi.saveToRegister(
        r as unknown as Parameters<typeof DocumentApi.saveToRegister>[0],
        `${HERD_PREFIX}/anything`,
        {},
      ),
    ).toThrow(/denied/i);
  });
});

/**
 * ⭐ (dairy D12) A herd has a SEX MIX and remembers a DRY PERIOD — both
 * herd facts, kept in the record rather than on an animal that is
 * destructed when it is returned.
 */
describe('the herd’s sex mix and dry periods', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
    installStore();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('a filed femaleFraction round-trips, and an old record reads the default', async () => {
    const r = registry();
    await r.file({ ...HERD, herdId: 'ox-team', femaleFraction: 0 });
    await r.file({ ...HERD, herdId: 'old-flock' });
    expect((await r.read('ox-team'))?.femaleFraction).toBe(0);
    expect((await r.read('old-flock'))?.femaleFraction).toBeUndefined();
  });

  it('the book files its authored femaleFraction', async () => {
    const reg = registry();
    const b = makeStuffAtPath(() => new Herdbook(), '/world/test/thing/oxbook') as Herdbook;
    b.setHerdId('oxen');
    b.setSpeciesPath('/nature/idea/species/_test/cow');
    b.setTally(2);
    b.setHolderRef('organization:/stuff/idea/Government/x');
    b.setHomeExtent('/world/test/field');
    b.setFemaleFraction(0);
    await b.onCreate();
    expect((await reg.read('oxen'))?.femaleFraction).toBe(0);
  });

  it('a register of bullocks seeds no cows, a dairy book nearly all', () => {
    const oxen = { herdId: 'oxen', meanAgeDays: 900, femaleFraction: 0 };
    const dairy = { herdId: 'dairy', meanAgeDays: 900, femaleFraction: 0.95 };
    const ox = Array.from({ length: 20 }, (_, i) => registry().headSample(oxen, i));
    const cows = Array.from({ length: 40 }, (_, i) => registry().headSample(dairy, i));
    expect(ox.every((h) => h.sex === 'male')).toBe(true);
    expect(cows.filter((h) => h.sex === 'female').length).toBeGreaterThan(34);
  });

  it('a dry-off stamp folds into the head’s overlay on return', async () => {
    const r = registry();
    await r.file(HERD);
    await asOne(keeper, (who) => r.draft('kestrel-flock', 5, who));
    await r.returnHead('kestrel-flock', 5, { driedOffAt: { milk: 123_456 } });
    expect((await r.overlayFor('kestrel-flock', 5))?.driedOffAt).toEqual({ milk: 123_456 });
  });
});

/**
 * ⭐⭐ The register keeps what a head lost and what it was (organism-biology
 * D8, W7): a steer is a steer at the next draft, founding stock of a book
 * that cuts its males is drawn neutered, and `refile` moves a drafted head
 * between books carrying its sex — or the ox register would redraw it as a
 * cow — and refuses who may not write in either book.
 */
describe('the register keeps the cut (D8)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
    installStore();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('⭐ a book that cuts its males seeds its founding males neutered; a flock none', () => {
    const oxen = { herdId: 'oxen', meanAgeDays: 900, femaleFraction: 0, neuteredFraction: 1 };
    expect(Array.from({ length: 10 }, (_, i) => registry().headSample(oxen, i)).every((h) => h.neutered)).toBe(true);
    const flock = { herdId: 'kestrel-flock', meanAgeDays: 400, femaleFraction: 0.85 };
    expect(Array.from({ length: 40 }, (_, i) => registry().headSample(flock, i)).some((h) => h.neutered)).toBe(false);
  });

  it('⭐ the overlay\'s sex wins over the index\'s seed — a refiled head is not redrawn', () => {
    const dairy = { herdId: 'dairy', meanAgeDays: 900, femaleFraction: 1 };
    expect(registry().headSample(dairy, 3).sex).toBe('female');
    expect(registry().headSample(dairy, 3, { sex: 'male' }).sex).toBe('male');
  });

  it('⭐ lostParts and sex fold into the overlay on return, and a neuteredFraction round-trips', async () => {
    const r = registry();
    await r.file({ ...HERD, neuteredFraction: 1 });
    expect((await r.read('kestrel-flock'))?.neuteredFraction).toBe(1);
    await asOne(keeper, (who) => r.draft('kestrel-flock', 5, who));
    await r.returnHead('kestrel-flock', 5, { sex: 'male', lostParts: [{ part: 'body.torso.gonads', atAgeDays: 60 }] });
    expect(await r.overlayFor('kestrel-flock', 5)).toMatchObject({ sex: 'male', lostParts: [{ part: 'body.torso.gonads', atAgeDays: 60 }] });
  });

  it('⭐⭐ refile moves a drafted head: out of one tally, into the next index of the other, its traits explicit', async () => {
    const r = registry();
    await r.file({ ...HERD, herdId: 'calves', name: 'the calves', tally: 3, homeExtent: '/world/test/a' });
    await r.file({ ...HERD, herdId: 'oxen', name: 'the oxen', tally: 2, homeExtent: '/world/test/b' });
    await asOne(keeper, (who) => r.draft('calves', 1, who));
    const traits = { sex: 'male' as const, lostParts: [{ part: 'body.torso.gonads', atAgeDays: 40 }], handling: 0.5 };
    const out = await asOne(keeper, (who) => r.refile('calves', 1, 'oxen', who, traits));
    expect(out).toMatchObject({ ok: true, index: 2 });
    expect((await r.read('calves'))?.tally).toBe(2);
    const oxen = await r.read('oxen');
    expect(oxen?.tally).toBe(3);
    expect(oxen?.drafted).toEqual([{ index: 2 }]);
    expect(oxen?.overlay['2']).toMatchObject(traits);
  });

  it('⚠ refile refuses no actor, a stranger to either book, another species, the same book, an undrafted head', async () => {
    const r = registry();
    await r.file({ ...HERD, herdId: 'calves', tally: 3 });
    await r.file({ ...HERD, herdId: 'oxen', tally: 2 });
    await r.file({ ...HERD, herdId: 'goats', tally: 2, speciesPath: '/nature/idea/species/_test/goat' });
    await asOne(keeper, (who) => r.draft('calves', 1, who));
    expect(await r.refile('calves', 1, 'oxen', null, {})).toMatchObject({ ok: false, reason: '/trade/ranching/reasons/no-actor' });
    vi.spyOn(AccessApi, 'heldExtents').mockResolvedValue([]);
    const stranger = makeStuff(() => new Idea());
    expect(await TestHarnessApi.actAs(stranger, () => r.refile('calves', 1, 'oxen', stranger, {}))).toMatchObject({ reason: '/trade/ranching/reasons/not-keeper-of' });
    expect(await asOne(keeper, (who) => r.refile('calves', 1, 'goats', who, {}))).toMatchObject({ reason: '/trade/ranching/reasons/wrong-species' });
    expect(await asOne(keeper, (who) => r.refile('calves', 1, 'calves', who, {}))).toMatchObject({ reason: '/trade/ranching/reasons/same-herd' });
    expect(await asOne(keeper, (who) => r.refile('calves', 2, 'oxen', who, {}))).toMatchObject({ reason: '/trade/ranching/reasons/not-drafted' });
    expect((await r.read('calves'))?.tally).toBe(3); // nothing moved
  });
});
