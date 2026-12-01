/**
 * The phone (aether-devices D1, D4): it tunes whoever bears it in hand or
 * ready — a hand, a pocket, a satchel worn on the torso — and nobody when
 * it is packed, switched off, or borne by nobody, and it says why. A bag
 * moved with the phone inside re-tunes. Its installed apps are a
 * persistent field.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { handsSpecies, wornBag, Body } from '../../../lib/slot/__tests__/carrying-fixture';
import { CommandGiverMixin } from '../../../lib/command/CommandGiver';
import { AetherMixin } from '../../../lib/message/Aether';
import { ContainmentApi } from '../../../api/containment';
import { MixinApi } from '../../../api/mixin';
import { StuffApi } from '../../../api/stuff';
import { makeStuff, stampTemplatePathForTest } from '../../../lib/security/__tests__/test-setup';
import Location from '../../../lib/place/Location';
import Phone from '../Phone';
import { WorldClockApi } from '../../../api/worldclock';
import App from '../../idea/App';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { AnyConstructor } from '../../../api/mixin';

/** A carrying body that gives commands and can be tuned — a player's shape. */
class Bearer extends AetherMixin(CommandGiverMixin(Body)) {}

let bearers = 0;
function bearer(): { me: Bearer; plan: string } {
  const { species, plan } = handsSpecies();
  const me = makeStuff(() => new Bearer());
  stampTemplatePathForTest(me, `/platform/agent/Avatar/bearer-${++bearers}`);
  me.setSpecies(species);
  return { me, plan };
}

function phone(): Phone {
  const p = makeStuff(() => new Phone());
  p.standbyW = 0.1;
  p.acceptW = 10;
  p.setCapacityWh(12);
  p.setOn(true);
  p.setShortDescription('phone');
  p.setKeywords(['phone']);
  return p;
}

const tuned = (b: Stuff): boolean => MixinApi.isActive(b, 'AetherMixin');

describe('Phone', () => {
  let room: Location;
  beforeEach(() => {
    room = makeStuff(() => new Location());
    vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
      const a = makeStuff(() => new App());
      stampTemplatePathForTest(a, path);
      return a;
    }) as never);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('borne by nobody: not-borne, confers nothing', () => {
    const p = phone();
    ContainmentApi.move(p, room);
    expect(p.conferralRefusal()).toBe('not-borne');
    expect(p.confers()).toEqual([]);
  });

  it('in a hand: tunes the bearer', () => {
    const { me, plan } = bearer();
    ContainmentApi.move(me, room);
    const p = phone();
    p.setSlotClaims({ [plan]: ['hand:right'] });
    me.seatInSlot(p, 'hand:right');
    expect(p.conferralRefusal()).toBeNull();
    expect(tuned(me)).toBe(true);
  });

  it('in a satchel worn on the torso (ready): tunes; in a rucksack on the back (packed): does not, and says packed', () => {
    const { me, plan } = bearer();
    ContainmentApi.move(me, room);
    const satchel = wornBag(me as unknown as Body, plan, 'satchel', 'torso');
    const rucksack = wornBag(me as unknown as Body, plan, 'rucksack', 'back');
    const p = phone();
    ContainmentApi.move(p, satchel);
    expect(p.conferralRefusal()).toBeNull();
    expect(tuned(me)).toBe(true);
    ContainmentApi.move(p, rucksack);
    expect(p.conferralRefusal()).toBe('packed');
    expect(tuned(me)).toBe(false);
  });

  it('a bag moved with the phone inside re-tunes (the recency stack follows)', () => {
    const { me, plan } = bearer();
    ContainmentApi.move(me, room);
    const p = phone();
    const bag = wornBag(me as unknown as Body, plan, 'satchel', 'torso');
    ContainmentApi.move(p, bag);
    expect(tuned(me)).toBe(true);
    ContainmentApi.move(bag, room); // set the satchel down, phone inside
    // ⭐ The phone's answer is memoized for one game second (D1's hot path),
    // but keyed on WHERE it is carried: the bag moved, not the phone, and the
    // same second reads it fresh (the Exchange build's drive: a pack taken
    // off left `packed` memoized and the held line never flushed).
    expect(tuned(me)).toBe(false);
    expect(p.conferralRefusal()).toBe('not-borne');
  });

  it('switch off and on', () => {
    const { me, plan } = bearer();
    ContainmentApi.move(me, room);
    const p = phone();
    p.setSlotClaims({ [plan]: ['hand:right'] });
    me.seatInSlot(p, 'hand:right');
    p.setOn(false);
    expect(p.conferralRefusal()).toBe('off');
    expect(tuned(me)).toBe(false);
    p.setOn(true);
    expect(tuned(me)).toBe(true);
  });

  it('a carried phone sits on its bearer\'s recency stack (its `switch` reaches them — the conferral leg reads that)', () => {
    const { me, plan } = bearer();
    ContainmentApi.move(me, room);
    const p = phone();
    const bag = wornBag(me as unknown as Body, plan, 'satchel', 'torso');
    ContainmentApi.move(p, bag);
    expect(me.getCommandSources('environment')).toContain(p);
  });

  it('a phone hosts no apps — it is a carrier that shows its bearer\'s line (the Exchange build)', () => {
    const p = phone();
    expect(MixinApi.isAetherHost(p)).toBe(false);
    expect(MixinApi.isLineCarrier(p)).toBe(true);
    expect(MixinApi.getAllPersistentFields(Phone as unknown as AnyConstructor)).not.toContain(
      'installedApps',
    );
  });

  it('it shows the line to its bearer and a reader exactly when it tunes', () => {
    const { me, plan } = bearer();
    ContainmentApi.move(me, room);
    const p = phone();
    p.setSlotClaims({ [plan]: ['hand:right'] });
    me.seatInSlot(p, 'hand:right');
    expect(p.lineRefusalFor(me, null)).toBeNull();
    expect(p.lineRefusalFor(me, room)).toBeNull();
    p.setOn(false);
    expect(p.lineRefusalFor(me, null)).toBe('off');
    expect(p.lineRefusalFor(me, room)).toBe('off');
  });

  it('ownership is the lock: a locked phone runs only for its title-holder; unstamped runs for anyone', () => {
    const { me, plan } = bearer();
    ContainmentApi.move(me, room);
    const p = phone();
    p.ownerLocked = true;
    p.setSlotClaims({ [plan]: ['hand:right'] });
    me.seatInSlot(p, 'hand:right');
    // Unstamped: runs for whoever bears it.
    expect(p.conferralRefusal()).toBeNull();
    // Somebody else's title: a brick.
    const owner = vi.spyOn(p, 'stampedOwner').mockReturnValue({
      kind: 'player',
      templatePath: '/platform/agent/Avatar/somebody-else',
    });
    p.setOn(true); // drop the memo
    expect(p.conferralRefusal()).toBe('not-yours');
    expect(tuned(me)).toBe(false);
    // The bearer's own title: it runs.
    owner.mockReturnValue({ kind: 'player', templatePath: me.getIdentityPath()! });
    p.setOn(true);
    expect(p.conferralRefusal()).toBeNull();
  });

  // ⚠ The template phase applies ONLY declared persistent fields; the drive
  // found every authored phone field silently unset (a phone born dead,
  // Messages unnamed, the lock off). Pin the row's fields as applied.
  it('every field a phone row authors is one the template phase applies', () => {
    const fields = MixinApi.getAllPersistentFields(Phone as unknown as AnyConstructor);
    for (const f of [
      'on', 'brand', 'manifestsAs', 'ownerLocked',
      'capacityWh', 'standbyW', 'useWh', 'acceptW', 'slotClaims',
    ]) {
      expect(fields, f).toContain(f);
    }
    const appFields = MixinApi.getAllPersistentFields(App as unknown as AnyConstructor);
    expect(appFields).toContain('appName');
    // `offersApps` retired — the store is the published rows (D21).
    expect(fields).not.toContain('offersApps');
    expect(fields).not.toContain('installedApps');
  });
});
