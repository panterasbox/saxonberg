/**
 * ⭐ `which` and your line at the Exchange (the Exchange build, W6): your
 * apps are one section headed by how your line reaches you; `which --verb
 * dm` names the app and the carrier; a carrier that will not show the line
 * greys the section with its mark; `which <carrier>` answers what it is AND
 * what it carries. Over the real views, as `command-which.test.ts` is.
 */
import '../../../test-bootstrap';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { CommandApi } from '../command';
import { ContainmentApi } from '../containment';
import { StuffApi } from '../stuff';
import { CommandGiverMixin } from '../../lib/command/CommandGiver';
import { CarryingMixin } from '../../lib/slot/Carrying';
import { Creature } from '../../lib/creature/Creature';
import { SwitchableMixin } from '../../lib/boundary/Switchable';
import { WieldableMixin } from '../../lib/slot/Wieldable';
import { AetherMixin } from '../../lib/message/Aether';
import { HasLineMixin } from '../../lib/augmentation/HasLine';
import { AetherHostMixin } from '../../lib/augmentation/AetherHost';
import { CredentialWalletMixin } from '../../lib/credential/CredentialWallet';
import { LineCarrierMixin, type CarrierRefusal } from '../../lib/augmentation/LineCarrier';
import Species from '../../platform/idea/species/Species';
import BodyPlan from '../../platform/idea/species/BodyPlan';
import Location from '../../lib/place/Location';
import Good from '../../platform/thing/Good';
import MessagesApp from '../../platform/idea/MessagesApp';
import WalletApp from '../../platform/idea/WalletApp';
import App from '../../platform/idea/App';
import { makeStuff, stampTemplatePathForTest } from '../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { setFlatParts } from '../../lib/species/__tests__/flat-body';
import type { WhichAnswer } from '@saxonberg/types';
import type { Stuff } from '../../lib/stuff/Stuff';

const PLAN = '/stuff/idea/species/BodyPlan/which-biped';
class Person extends HasLineMixin(AetherHostMixin(CredentialWalletMixin(AetherMixin(CommandGiverMixin(CarryingMixin(Creature)))))) {}
/** A phone's shape: it switches, a hand takes it, and it shows your line unless stopped. */
class Pal extends LineCarrierMixin(SwitchableMixin(WieldableMixin(Good))) {
  stop: CarrierRefusal | null = null;
  override lineRefusalFor(_bearer: Stuff, _reader: Stuff | null): CarrierRefusal | null {
    return this.stop;
  }
}

describe('which — your line (the Exchange build, W6)', () => {
  let room: Location;
  let me: Person;

  beforeAll(async () => {
    CommandApi.clearCache();
    const result = await CommandApi.preloadAll();
    expect(result.failed).toEqual([]);
  });

  beforeEach(() => {
    installV1QuantityMarshallers();
    const plan = makeStuff(() => new BodyPlan());
    plan.setName('which-biped');
    plan.setBaseMass(70);
    plan.setBaseStature(1.75);
    plan.setSlots([
      { name: 'torso', accepts: 'WearableMixin', capacity: 4, covers: ['body'] },
      { name: 'hand:left', accepts: 'WieldableMixin', bodyPart: 'body.hand.left' },
      { name: 'hand:right', accepts: 'WieldableMixin', bodyPart: 'body.hand.right' },
    ]);
    stampTemplatePathForTest(plan, PLAN);
    // A plan is composed of modules now (organism biology); the fixture door
    // gives it this flat part list.
    setFlatParts(plan, [
      { key: 'body', parent: null, tissues: [] },
      { key: 'body.hand.left', parent: 'body', tissues: [], serves: ['manipulation'] },
      { key: 'body.hand.right', parent: 'body', tissues: [], serves: ['manipulation'] },
    ]);
    const species = makeStuff(() => new Species());
    species.setBodyPlan(plan);
    stampTemplatePathForTest(species, '/stuff/idea/species/test/which-human');
    room = makeStuff(() => new Location());
    me = makeStuff(() => new Person());
    me.setSpecies(species);
    ContainmentApi.move(me, room);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  const pal = (): Pal => {
    const p = makeStuff(() => new Pal());
    p.setManifestsAs('read');
    p.setShortDescription('a pal');
    p.setKeywords(['pal']);
    ContainmentApi.move(p, me);
    return p;
  };

  const openLine = async (): Promise<void> => {
    vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
      const made = makeStuff(() =>
        path === App.MESSAGES_PATH
            ? new MessagesApp()
            : path.endsWith('/wallet')
              ? new WalletApp()
              : new App(),
      );
      stampTemplatePathForTest(made, path);
      if (made instanceof MessagesApp) made.appName = 'Messages';
      if (made instanceof WalletApp) made.appName = 'Wallet';
      return made;
    }) as never);
    // The row's default apps (a unit fixture skips the template pipeline).
    await me.setInstalledApps([App.MESSAGES_PATH, '/platform/idea/app/wallet']);
    await me.openLine();
  };

  const ask = async (opts: Parameters<typeof CommandApi.which>[1] = {}): Promise<WhichAnswer> => {
    const r = await CommandApi.which(me, opts);
    if (!r.ok) throw new Error(`which refused: ${r.reason}`);
    return r.facts;
  };

  it('`which --verb dm`: Messages, on your line, through your pal', async () => {
    pal();
    await openLine();
    const a = await ask({ verb: 'dm' });
    const g = a.groups.find((x) => x.verbs.some((v) => v.verb === 'dm'))!;
    expect(g.source.name).toBe('Messages');
    expect(g.source.place).toBe('on your line, through your pal');
  });

  it('bare `which`: your apps in their own section, headed by the carrier', async () => {
    pal();
    await openLine();
    const a = await ask();
    expect(a.line?.heading).toBe('Your line, through your pal');
    expect(a.line?.dim).toBe(false);
    expect(a.line?.apps.flatMap((g) => g.verbs.map((v) => v.verb))).toEqual(expect.arrayContaining(['dm', 'pay']));
    // No app is a group of its own any more.
    expect(a.groups.some((g) => g.source.name === 'Messages')).toBe(false);
  });

  it('a dead carrier: the section is still listed, greyed under its mark', async () => {
    const p = pal();
    p.stop = 'dead';
    await openLine();
    const a = await ask();
    expect(a.line?.dim).toBe(true);
    expect(a.line?.mark).toBe('dead — charge it');
    expect(a.line?.heading).toBe('Your line, through your pal');
  });

  it('`which <carrier>`: what it is, and what it carries — your line\'s apps', async () => {
    const p = pal();
    await openLine();
    const a = await ask({ thing: p });
    expect(a.groups.flatMap((g) => g.verbs.map((v) => v.verb))).toContain('switch');
    expect(a.carries?.apps).toEqual(expect.arrayContaining(['Messages', 'Wallet']));
  });
});
