/**
 * The Exchange build W1: a person's line reaches them through every working
 * carrier they bear (never a pick), by nature when no carrier tunes them,
 * and a carrier that will not show it names why — the most fixable first.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { handsSpecies, Body } from '../../slot/__tests__/carrying-fixture';
import { CommandGiverMixin } from '../../command/CommandGiver';
import { AetherMixin } from '../../message/Aether';
import { ForkableMixin } from '../../persistence/Forkable';
import { HasLineMixin } from '../HasLine';
import { AetherHostMixin } from '../AetherHost';
import { CredentialWalletMixin } from '../../credential/CredentialWallet';
import { LineCarrierMixin, type CarrierRefusal } from '../LineCarrier';
import { AugmentMixin, type AugmentRefusal } from '../Augment';
import { WieldableMixin } from '../../slot/Wieldable';
import Good from '../../stuff/Good';
import { ContainmentApi } from '../../../api/containment';
import { MixinApi } from '../../../api/mixin';
import { StuffApi } from '../../../api/stuff';
import { makeStuff, stampTemplatePathForTest } from '../../security/__tests__/test-setup';
import Location from '../../place/Location';
import App from '../../../platform/idea/App';
import type { Stuff } from '../../stuff/Stuff';

/** A player's shape: carries, gives commands, can be tuned, holds apps and credentials — its line. */
class Person extends HasLineMixin(AetherHostMixin(CredentialWalletMixin(AetherMixin(CommandGiverMixin(ForkableMixin(Body)))))) {}

/** A device that tunes its bearer when nothing stops it (a phone's shape). */
class Tuner extends LineCarrierMixin(AugmentMixin(WieldableMixin(Good))) {
  stop: AugmentRefusal | null = null;
  override confers(): readonly string[] {
    return this.stop === null ? ['AetherMixin'] : [];
  }
  override conferralRefusal(): AugmentRefusal | null {
    return this.stop;
  }
  override lineRefusalFor(_bearer: Stuff, _reader: Stuff | null): CarrierRefusal | null {
    return this.stop;
  }
}

/** A carrier that shows the line only to a reader (a travel card's shape). */
class Card extends LineCarrierMixin(WieldableMixin(Good)) {}

let people = 0;
function person(): { me: Person; plan: string } {
  const { species, plan } = handsSpecies();
  const me = makeStuff(() => new Person());
  stampTemplatePathForTest(me, `/platform/agent/Avatar/line-${++people}`);
  me.setSpecies(species);
  return { me, plan };
}

function tuner(name: string): Tuner {
  const t = makeStuff(() => new Tuner());
  t.setManifestsAs('read');
  t.setShortDescription(name);
  t.setKeywords([name]);
  return t;
}

function card(): Card {
  const c = makeStuff(() => new Card());
  c.setManifestsAs('none');
  c.setShortDescription('travel card');
  c.setKeywords(['card']);
  return c;
}

describe('LineReach', () => {
  let room: Location;
  beforeEach(() => {
    room = makeStuff(() => new Location());
    vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
      const s = makeStuff(() => new App());
      stampTemplatePathForTest(s, path);
      return s;
    }) as never);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('zero carriers: does not reach, and names nothing to fix', async () => {
    const { me } = person();
    ContainmentApi.move(me, room);
    await me.openLine();
    const reach = me.lineReach();
    expect(reach.ok()).toBe(false);
    expect(reach.through).toEqual([]);
    expect(reach.refusal()?.reason).toBe('aether-none');
    expect(me.presentCredential('key', null)).toBeUndefined();
  });

  it('one working carrier: reaches through it', async () => {
    const { me } = person();
    ContainmentApi.move(me, room);
    await me.openLine();
    const pal = tuner('pal');
    ContainmentApi.move(pal, me);
    const reach = me.lineReach();
    expect(reach.ok()).toBe(true);
    expect(reach.through).toEqual([pal]);
    expect(reach.throughPhrase(me)).toBe('through your pal');
    expect(me.presentCredential('key', null)).toBe(me.getCredential('key'));
  });

  it('two working carriers: both show it — never a pick', async () => {
    const { me } = person();
    ContainmentApi.move(me, room);
    await me.openLine();
    const pal = tuner('pal');
    const meridian = tuner('meridian');
    ContainmentApi.move(pal, me);
    ContainmentApi.move(meridian, me);
    const reach = me.lineReach();
    expect(reach.through).toHaveLength(2);
    expect(reach.throughPhrase(me)).toMatch(/^through your (pal|meridian) and your (pal|meridian)$/);
  });

  it('a blocked carrier names the most fixable reason, with the app and the carrier', async () => {
    const { me } = person();
    ContainmentApi.move(me, room);
    await me.openLine();
    const pal = tuner('pal');
    const other = tuner('meridian');
    pal.stop = 'dead';
    other.stop = 'off';
    ContainmentApi.move(pal, me);
    ContainmentApi.move(other, me);
    const reach = me.lineReach();
    expect(reach.ok()).toBe(false);
    const why = reach.refusal();
    expect(why?.reason).toBe('aether-off');
    expect(why?.facts.carrier).toBe('meridian');
    expect(why?.facts.app).toBe('Messages');
    expect(reach.mark()).toBe('off — switch it on');
  });

  it('by nature: tuned with no device tuning it', async () => {
    const { me } = person();
    ContainmentApi.move(me, room);
    await me.openLine();
    vi.spyOn(MixinApi, 'isActive').mockImplementation((_s, name) => name === 'AetherMixin');
    expect(me.tunedByNature()).toBe(true);
    const reach = me.lineReach();
    expect(reach.ok()).toBe(true);
    expect(reach.byNature).toBe(true);
    expect(reach.throughPhrase(me)).toBe('by nature');
  });

  it('a reader-only carrier: shows the line to a reader, not to its bearer', async () => {
    const { me } = person();
    ContainmentApi.move(me, room);
    await me.openLine();
    const c = card();
    ContainmentApi.move(c, me);
    const own = me.lineReach(null);
    expect(own.ok()).toBe(false);
    expect(own.refusal()?.reason).toBe('line-card-only');
    const terminal = makeStuff(() => new Location());
    expect(me.lineReach(terminal).ok()).toBe(true);
    expect(me.presentCredential('travel', null)).toBeUndefined();
    expect(me.presentCredential('travel', terminal)).toBe(me.getCredential('travel'));
  });
});

describe('a lock reads the keychain (D4)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('⭐ no carrier, tuned by nature: the keychain is presented; neither: refused', async () => {
    const { me } = person();
    me.ensureCredential('key').addKey('dorm-12', 'pin-tumbler');
    // Neither a carrier nor tuned: a lock reads nothing — the issuer's entry stays.
    expect(me.presentCredential('key', null)).toBeUndefined();
    expect(me.getCredential('key')?.authorize('dorm-12', 'pin-tumbler')).toBe(true);
    // Tuned by nature (a shade): the lock reads the keychain and it opens.
    vi.spyOn(MixinApi, 'isActive').mockImplementation((_s, name) => name === 'AetherMixin');
    expect(me.presentCredential('key', null)?.authorize('dorm-12', 'pin-tumbler')).toBe(true);
  });
});

describe('the line is the person\'s own', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('installs from its list, and the floor is the app\'s own', async () => {
    vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
      const a = makeStuff(() => new App());
      stampTemplatePathForTest(a, path);
      if (path === App.MESSAGES_PATH) a.floor = true;
      return a;
    }) as never);
    const { me } = person();
    await me.setInstalledApps([App.MESSAGES_PATH, '/platform/idea/app/calendar']);
    expect(me.hasApp('messages')).toBe(true);
    expect(me.hasApp('calendar')).toBe(true);
    expect(me.getHostedApps()).toHaveLength(2);
    const app = (key: string) => me.getHostedApps().find((a) => a.getTemplatePath()?.endsWith(key)) as App;
    expect(app('messages').isFloorApp()).toBe(true);
    expect(app('calendar').isFloorApp()).toBe(false);
    expect(me.collectForkSlices().Line).toMatchObject({ installedApps: [App.MESSAGES_PATH, '/platform/idea/app/calendar'] });
  });

  it('holds every credential kind a person is issued', () => {
    const { me } = person();
    expect(me.hasCredential('payment')).toBe(true);
    expect(me.hasCredential('travel')).toBe(true);
    expect(me.hasCredential('key')).toBe(true);
    expect(me.hasCredential('license')).toBe(true);
  });
});
