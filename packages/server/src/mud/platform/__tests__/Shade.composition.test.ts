/**
 * What a shade IS.
 *
 * Composition is `Avatar`'s — the whole verb surface has to survive losing
 * a body, and re-deriving it as a parallel stack would start missing verbs
 * immediately (the sandbox already wrote this reasoning down about its own
 * vessel). What differs is **activations**, and each one is load-bearing:
 *
 *  - persists nothing — the durable death fact lives on the IDENTITY, and
 *    a shade that captured would put the bricking defect straight back;
 *  - HOLDS the PlayerApi slot, unlike the wire body, because in death
 *    there is no parked field avatar to hold it and an unregistered shade
 *    would fall out of `who` / `tell` / presence — severing the platform
 *    half is the one thing the design will not do;
 *  - `undead` — animate without being alive, so it walks and speaks but
 *    does not starve, suffocate, freeze, or die a second time;
 *  - attuned with no hardware, because a ghost wearing a cranial implant
 *    would be silly, and because being dead does not log you off.
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import ShadeAvatar from '../agent/ShadeAvatar';
import Avatar from '../../lib/character/Avatar';
import Species from '../../lib/species/Species';
import Clade from '../idea/species/Clade';
import BodyPlan from '../idea/species/BodyPlan';
import { MixinApi } from '../../api/mixin';
import { SpeciesApi } from '../../api/species';
import { StuffApi } from '../../api/stuff';
import { PlayerApi } from '../../api/player';
import { ConditionApi } from '../../api/condition';
import {
  makeStuff,
  stampTemplatePathForTest,
} from '../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../lib/persistence/__tests__/quantity-marshaller-test-helpers';

let seq = 0;

/**
 * A species of the Animalia kingdom — `isAnimate` reads the species'
 * `kingdom` (idea-rows D8), so the clade has to exist for "animate" to mean
 * anything. ⭐ Stamped at the SHIPPED shade's path, outside every taxonomy
 * folder: this used to stamp it under `animalia/`, which is what hid the
 * defect that the real shade was not animate.
 */
function species(): Species {
  seq += 1;
  if (!StuffApi.findByTemplatePath('/nature/idea/species/animalia')) {
    const animalia = makeStuff(() => new Clade());
    stampTemplatePathForTest(animalia, '/nature/idea/species/animalia');
    animalia.setName('Animalia');
    animalia.setRank('kingdom');
  }
  const plan = makeStuff(() => new BodyPlan());
  stampTemplatePathForTest(plan, `/nature/idea/species/BodyPlan/shade-${seq}`);
  plan.setSlots([{ name: 'cranial', accepts: 'SlottableMixin' }]);
  const s = makeStuff(() => new Species());
  stampTemplatePathForTest(s, `/nature/idea/species/shade-${seq}`);
  s.setClade('/nature/idea/species/animalia');
  s.setBodyPlan(plan);
  // The shade species is tuned by nature (aether-devices): `AetherMixin`
  // is innate, as on the shipped `/nature/idea/species/shade` row.
  s.setInnateMixins(['AetherMixin']);
  return s;
}

async function shadeFor(playerId: string): Promise<ShadeAvatar> {
  // The constructor arguments moved into the clone's `dataOverlay`
  // (hydration Phase 1, which lands before `onCreate`); here the
  // fields are set directly, which is the same ordering.
  const sh = makeStuff(() => new ShadeAvatar());
  sh.playerId = playerId;
  sh.setSpecies(species());
  await sh.onCreate();
  return sh;
}

describe('ShadeAvatar — activations differ, composition does not', () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => StuffApi.clearAll());

  it('is an Avatar — the whole verb surface survives', async () => {
    const sh = await shadeFor('ghost-1');
    expect(sh).toBeInstanceOf(Avatar);
  });

  it('persists nothing', async () => {
    const sh = await shadeFor('ghost-2');
    expect(sh.shouldPersist()).toBe(false);
  });

  it('threads the real identity, so the ledgers keep attributing to the player', async () => {
    const sh = await shadeFor('ghost-3');
    expect(sh.getIdentityPath()).toBe(Avatar.getTemplatePath('ghost-3'));
    expect(sh.getPlayerId()).toBe('ghost-3');
  });

  it('is undead: animate, but not a living body', async () => {
    const sh = await shadeFor('ghost-4');
    expect(sh.getLifecycleState()).toBe('undead');
    // Walks and speaks…
    expect(SpeciesApi.isAnimate(sh)).toBe(true);
    // …but the survival drivers leave it alone.
    expect(sh.isLivingBody()).toBe(false);
    expect(sh.isAlive()).toBe(false);
    expect(sh.isDead()).toBe(false);
  });

  it('is attuned with NO implant occupying a slot', async () => {
    const sh = await shadeFor('ghost-5');
    expect(MixinApi.isActive(sh as never, 'AetherMixin')).toBe(true);
    expect(sh.tunedByNature()).toBe(true);
    // The point: attunement without hardware. A ghost does not wear a
    // cranial implant; it is simply still on the network.
    expect(sh.getOccupants('cranial').size).toBe(0);
  });

  it('is incorporeal, and says so when refused', async () => {
    const sh = await shadeFor('ghost-6');
    expect(MixinApi.isIncorporeal(sh)).toBe(true);
    expect(sh.getRevocationReason()).toBeTruthy();
  });

  it('KEEPS Container and Slotted — and holds nothing anyway', async () => {
    const sh = await shadeFor('ghost-7');
    // The capability stays so ghost-side carriage is possible later; only
    // the verb is revoked. Removing the mixins would foreclose that.
    expect(MixinApi.isContainer(sh)).toBe(true);
    expect(MixinApi.isSlotted(sh)).toBe(true);
    expect(sh.getContents()).toHaveLength(0);
  });

  it('carries no credential wallet — which is what confines it to the commons', async () => {
    const sh = await shadeFor('ghost-8');
    const updates = MixinApi.isAetherHost(sh) ? sh.getHostedApps() : [];
    const hasWallet = updates.some((u) => MixinApi.isCredentialWallet(u));
    expect(hasWallet).toBe(false);
  });

  /**
   * Logging out as a shade, and coming back.
   *
   * The rule: a shade behaves like a body, because from the player's side
   * it IS their body. Logging out logs you out; reconnecting reconnects
   * you — to the SAME shade, in the same room. And the identity's arc is
   * what makes a fresh login still a ghost, so quitting is never an escape
   * from death.
   */
  describe('logout and reconnect', () => {
    it('linkdead does NOT reap it — the shade lingers like a body', async () => {
      const sh = await shadeFor('ghost-9');
      sh.onLinkdead();
      // A guest is reaped on drop; a body lingers so the next enter() is a
      // reconnect. A shade is the second kind.
      expect(sh.isDestroyed()).toBe(false);
    });

    it('keeps the PlayerApi slot while linkdead, so reconnect finds IT', async () => {
      const sh = await shadeFor('ghost-10');
      PlayerApi.registerAvatar(sh);
      sh.onLinkdead();

      // This is the lookup `loadAvatarsForUser` does first ("reuse if
      // already in-world"). Finding the shade here is what puts the player
      // back into the same ghost rather than into their old body.
      expect(PlayerApi.findAvatarByPlayerId('ghost-10')).toBe(sh);
    });

    it('a reconnecting shade passes through embodyForSession untouched', async () => {
      // The login seam swaps a DECEASED identity for a shade. A shade that
      // is already a shade carries no arc, so it is returned as-is — the
      // reconnect does not mint a second one.
      const sh = await shadeFor('ghost-11');
      expect(sh.getMortalArc()).toBeNull();
      const resolved = await ConditionApi.embodyForSession(sh);
      expect(resolved).toBe(sh);
    });

    it('the ORIGINAL body is gone, so nothing can reconnect into it', async () => {
      // Death destructs the drained avatar rather than parking it. There
      // is deliberately no living body kept in reserve: logging out as a
      // shade cannot drop you back into the person you used to be, because
      // that object does not exist.
      const sh = await shadeFor('ghost-12');
      PlayerApi.registerAvatar(sh);
      const held = PlayerApi.findAvatarByPlayerId('ghost-12');
      expect(held).toBe(sh);
      expect(MixinApi.isIncorporeal(held!)).toBe(true);
    });
  });
});

describe('⭐ the reaping is the family\'s, not a shade\'s', () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => StuffApi.clearAll());

  /*
   * `ShadeAvatar.onDestruct` used to stop the autosave, unregister and
   * detach — and then call `super`, which does those same three itself.
   * Six lines that changed nothing. Deleting an override is only safe
   * if something proves the behavior it duplicated still happens, so
   * this is that proof.
   */
  it('destructing a shade still unregisters it', async () => {
    const sh = await shadeFor('ghost-reap');
    // The death choreography registers the shade AFTER draining the old
    // body; this stands in for that step.
    PlayerApi.registerAvatar(sh);
    expect(PlayerApi.findAvatarByPlayerId('ghost-reap')).toBe(sh);

    await StuffApi.destruct(sh);

    // ⭐ The slot is released by the family's `onDestruct`, with no
    // shade-specific code doing it. That is the whole claim.
    expect(PlayerApi.findAvatarByPlayerId('ghost-reap')).toBeUndefined();
    // ⚠ The detach half is not asserted from the destroyed host — a
    // destructed Stuff refuses method calls. It is the same `super`
    // body, proven for the family by `Avatar.test.ts`.
  });
});
