/**
 * Copper — ⭐ **a wash boiler set in brick over its own fire** (cleanliness
 * D28, B30): the laundry's and the bathhouse's hot water. A `WaterFixture`
 * (it fills from its main, or is its own source) with a real fire under it
 * (thing-rows D13, G4): what you draw from it, and what a tub is filled
 * from, comes hot while the fire burns, and with the fire out it cools to
 * whatever the room is.
 *
 * Composition: `SpaceHeating(Flued(Burner(LightSource(WaterFixture))))` —
 * the fire mixins over the plumbing, as `Still` composes `Burner` over the
 * vessel it heats. ⚠ It is not a `Hearth`: it cannot be both a plumbed
 * fixture and a hob. What the fire gives it is the burner's: a fuel bed
 * `stoke` fills, `light`/`douse`, a held temperature while lit and fuelled
 * (`BurnerMixin.getTemperature()` — the water's heat), the burnout edge, a
 * flue that soots, and the warmth a laundry is known for.
 *
 * ⚠ The fire is the house's to keep: a copper ships fueled and lit, burns
 * its bed down, and goes cold. Nobody stokes it in this build (R14) — the
 * laundress and the attendant work with cold water until someone does.
 */

import WaterFixture from './WaterFixture';
import { LightSourceMixin } from '../../lib/perception/LightSource';
import { BurnerMixin } from '../../lib/fire/Burner';
import { FluedMixin } from '../../lib/fire/Flued';
import { SpaceHeatingMixin } from '../../lib/thermal/SpaceHeating';

const CopperBase = SpaceHeatingMixin(FluedMixin(BurnerMixin(LightSourceMixin(WaterFixture))));

export default class Copper extends CopperBase {}
