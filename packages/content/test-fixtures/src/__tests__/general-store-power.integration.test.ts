/**
 * The general store's meter (power-utility W6) — ⭐ **the store's three
 * loads reach its book under the transcript's names.**
 *
 * The claims, over the REAL rows cloned through the pipeline:
 *  - the three shop lights are one line, *the shop lights*, 60 W each — the
 *    electric light's draw, inherited, not restated;
 *  - the charger plugged in at the counter is *the charger*, rated 10 W, and
 *    draws nothing with nothing on it;
 *  - the walk-in is *the cold room*, rated up to 1.5 kW;
 *  - all three are lines on ONE book, the general store's premises;
 *  - ⭐ Terminus Power keeps a house where its operator can open it: standing
 *    at the up-country intertie, a holder of `/world/terminus`'s committee
 *    resolves it (`house book` reads its power lines and receivables), and
 *    nobody else does.
 *
 * The premises citation is stubbed (`ParcelApi.powerOf`) and no grid stands:
 * this is about what the rows post, not about dispatch.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { ModuleApi } from '@saxonberg/server/mud/api/module';
import { AppApi } from '@saxonberg/server/mud/api/app';
import { ParcelApi } from '@saxonberg/server/mud/api/parcel';
import { DocumentApi } from '@saxonberg/server/mud/api/document';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { EmploymentApi } from '@saxonberg/server/mud/api/employment';
import { CompactApi } from '@saxonberg/server/mud/api/compact';
import { PlayerApi } from '@saxonberg/server/mud/api/player';
import { Idea } from '@saxonberg/server/mud/lib/stuff/Idea';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import { AppSettingKeys } from '@saxonberg/server/mud/lib/config/AppSettings';
import Place from '@saxonberg/server/mud/lib/stuff/Place';
import TemplateApplier from '@saxonberg/server/mud/platform/idea/TemplateApplier';
import { makeStuffAtPath } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { installStore, type Doc } from '@saxonberg/server/mud/lib/persistence/__tests__/backend-store';
import { standMaterials } from '@saxonberg/server/mud/lib/material/__tests__/materials';
import { standAddressIndex } from '@saxonberg/server/mud/lib/address/__tests__/address-index';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import PowerLedger, { POWER_LEDGER_PATH } from '@saxonberg/content-energy/src/idea/PowerLedger';
import type ElectricLight from '@saxonberg/content-energy/src/thing/ElectricLight';
import type Charger from '@saxonberg/content-energy/src/thing/Charger';
import type ColdRoom from '@saxonberg/content-energy/src/place/ColdRoom';
import { ProxyApi } from '@saxonberg/server/mud/api/proxy';
/**
 * ⭐ The ledger's book-keeping methods admit only the grid and the ledger
 * itself (the /finalize audit, finding 9); this test drives them as the
 * ledger would, on its raw target (the `RAW_TARGET` seam).
 */
function trustedLedger(proxy: unknown): PowerLedger {
  return (proxy as Record<symbol, PowerLedger>)[ProxyApi.RAW_TARGET]!;
}


const PH = TemplateApplier.templatePath;
const CONTENT = (pack: string): string =>
  fileURLToPath(new URL(`../../../${pack}/content`, import.meta.url));
const ENERGY_SRC = fileURLToPath(new URL('../../../energy/src', import.meta.url));

const STORE = '/world/terminus/city/general-store';
const SHOP_FLOOR = `${STORE}/shop-floor`;
const COLD_ROOM = `${STORE}/cold-room`;
const SHOP_LIGHT = `${STORE}/thing/shop-light`;
const CHARGER = `${STORE}/thing/charger`;

const POWER = '/world/terminus/idea/grid/terminus-power';
const YARD = '/world/terminus/city/goods-yards/yard';
const INTERTIE = '/world/terminus/city/goods-yards/thing/intertie';

/** The pack that ships a template path, by its root. */
function fileOf(path: string): string {
  const pack = path.startsWith('/system/energy/') ? 'energy' : 'test-fixtures';
  return `${CONTENT(pack)}${path}.yaml`;
}

/**
 * The row at `path` as it clones — its own data over its parent's, the
 * `extends:` chain folded (a child states only what is its own).
 */
function effective(path: string): { class: string; data: Record<string, unknown> } {
  const raw = YAML.parse(readFileSync(fileOf(path), 'utf8')) as {
    class?: string;
    extends?: string;
    data?: Record<string, unknown>;
  };
  const own = raw.data ?? {};
  if (typeof raw.extends === 'string') {
    const parent = effective(raw.extends);
    return { class: raw.class ?? parent.class, data: { ...parent.data, ...own } };
  }
  return { class: raw.class as string, data: own };
}

function doc(path: string, strip: string[] = []): Doc {
  const row = effective(path);
  const data = { ...row.data };
  for (const key of strip) delete data[key];
  return { path, class: row.class, data };
}

/** The document store the ledger files through, in memory. */
const filed = new Map<string, Record<string, unknown>>();

function ledger(): PowerLedger {
  const l = trustedLedger(makeStuffAtPath(() => new PowerLedger(), POWER_LEDGER_PATH));
  l.setRegisterPrefix('/system/energy/ledger');
  l.setRegisterOwner('/system/energy');
  l.setRegisterKind('power-ledger');
  return l;
}

describe('⭐ the general store’s meter', () => {
  beforeEach(() => {
    standAddressIndex();
    StuffApi.clearAll();
    filed.clear();
    installStore([
      { path: PH, class: PH, data: {} },
      // The store's zone, which the walk-in's coords resolve against.
      doc(STORE),
      doc(SHOP_LIGHT),
      doc(CHARGER),
      // The walk-in, without the room around it: its door and its stock are
      // other rows' business.
      doc(COLD_ROOM, ['exits', 'props']),
    ]);
    standMaterials([
      '/stuff/idea/material/wood/pine',
      '/stuff/idea/material/glass/glass',
    ]);
    ModuleApi.registerPackSource(ENERGY_SRC, '/system/energy');
    installV1QuantityMarshallers();
    vi.spyOn(WorldClockApi, 'cron').mockReturnValue({} as never);
    vi.spyOn(AppApi, 'setting').mockImplementation((k: string) =>
      k === AppSettingKeys.energyBandCommercialW ? '12000' : '',
    );
    vi.spyOn(DocumentApi, 'read').mockImplementation((async (path: string) => {
      const data = filed.get(path);
      return data === undefined ? null : { getData: () => structuredClone(data) };
    }) as never);
    vi.spyOn(DocumentApi, 'saveToRegister').mockImplementation((async (
      _reg: unknown,
      path: string,
      data: Record<string, unknown>,
    ) => {
      filed.set(path, structuredClone(data));
    }) as never);
    vi.spyOn(ParcelApi, 'powerOf').mockImplementation((path: string) =>
      path.startsWith(STORE)
        ? {
            band: 'commercial',
            feeder: 'terminus-main:avenue',
            source: null,
            parcel: null,
            premises: STORE,
          }
        : { band: 'off-grid', feeder: '', source: null, parcel: null, premises: null },
    );
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('three shop lights, the charger and the cold room are three lines on one book', async () => {
    const floor = makeStuffAtPath(() => new Place(), SHOP_FLOOR) as Place;
    const lights: ElectricLight[] = [];
    for (let i = 0; i < 3; i++) {
      const light = (await StuffApi.clone(SHOP_LIGHT)) as unknown as ElectricLight;
      ContainmentApi.move(light as never, floor as never);
      lights.push(light);
    }
    const charger = (await StuffApi.clone(CHARGER)) as unknown as Charger;
    ContainmentApi.move(charger as never, floor as never);
    const coldRoom = (await StuffApi.singleton(COLD_ROOM)) as unknown as ColdRoom;

    // The rated draws the rows state — the lights' inherited from the
    // electric light, not restated on the shop's row.
    expect(lights.map((l) => l.getDrawW())).toEqual([60, 60, 60]);
    expect(lights.every((l) => l.isOn())).toBe(true);
    expect(charger.getDrawW()).toBe(10);
    expect(coldRoom.getDrawW()).toBe(1500);

    const l = ledger();
    expect(await l.postPlace(SHOP_FLOOR, 1_000)).toBe('terminus-main:avenue');
    expect(await l.postPlace(COLD_ROOM, 1_000)).toBe('terminus-main:avenue');

    const book = l.bookOf(STORE)!;
    const labels = book.lines().map((line) => book.labelOf(line));
    expect(labels.sort()).toEqual(['the charger', 'the cold room', 'the shop lights']);
    expect(book.countOf(SHOP_LIGHT)).toBe(3);
    // Three 60 W lamps switched on; the charger has nothing on it to fill.
    const posted = new Map(book.entries().map((e) => [e.line, e.drawW]));
    expect(posted.get(SHOP_LIGHT)).toBe(180);
    expect(posted.get(CHARGER)).toBe(0);
    expect(posted.get(COLD_ROOM)).toBeLessThanOrEqual(1500);
    // ⭐ The premises is named by its zone's `name` — a zone presents as the
    // anonymous *Something* (the power-utility drive's first finding).
    expect(await l.premisesName(STORE, SHOP_FLOOR)).toBe('the general store');
  });
});

describe('⭐ Terminus Power keeps a house the city’s committee can open', () => {
  /** A person — whether they sit on a committee is the stub below. */
  class Person extends Idea {}

  beforeEach(() => {
    standAddressIndex();
    StuffApi.clearAll();
    installStore([
      { path: PH, class: PH, data: {} },
      doc(POWER),
      doc(INTERTIE),
    ]);
    standMaterials([]);
    ModuleApi.registerPackSource(ENERGY_SRC, '/system/energy');
    installV1QuantityMarshallers();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('standing at the intertie, a holder of /world/terminus’s committee resolves it; nobody else does', async () => {
    const yard = makeStuffAtPath(() => new Place(), YARD) as Place;
    const tie = await StuffApi.singleton(INTERTIE);
    ContainmentApi.move(tie as never, yard as never);
    const utility = await StuffApi.singleton(POWER);

    const holder = makeStuffAtPath(() => new Person(), '/platform/agent/Avatar/holder') as unknown as Stuff;
    const passerby = makeStuffAtPath(() => new Person(), '/platform/agent/Avatar/passerby') as unknown as Stuff;
    vi.spyOn(PlayerApi, 'isAvatarStuff').mockReturnValue(true as never);
    vi.spyOn(CompactApi, 'isCommitteeMember').mockImplementation((async (who: Stuff, parcel: string) =>
      who === holder && parcel === '/world/terminus') as never);

    // ⭐ The two predicates `house book` resolves a house by
    // (`resolveHouse`): the house operating here, and that the giver may
    // act as its proprietor — the committee its row names.
    const here = EmploymentApi.operatorsAt(yard as unknown as Stuff);
    expect(here.map((b) => b.getOrganizationPath())).toEqual([utility!.getTemplatePath()]);
    const house = here[0]!;
    expect(await house.hasProprietor(holder)).toBe(true);
    expect(await house.hasProprietor(passerby)).toBe(false);
  });
});
