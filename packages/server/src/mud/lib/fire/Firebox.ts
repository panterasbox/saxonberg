/**
 * Firebox — a **built-in fire**: a chamber that holds one, burns fuel to
 * keep it and throws light while it does.
 *
 * Composition: `BurnerMixin(LightSourceMixin(ThermalMixin(Thing)))`.
 *
 * ⚠ **`ReservedMixin` left the chain in the fire build.** The `'fuel'`
 * Reserve was a percentage of nothing — it could not say what the fuel
 * WAS, so a fire could not be told what it was burning and could not be
 * given more, and no fire in the game could run twice. Fuel is a BED now:
 * kilograms, by material, on `BurnerMixin`, filled by `stoke`.
 *
 * ⭐⭐ **Three mixins in one order, written six times.** A forge, an oven,
 * a hearth, a campfire, a smelting furnace and a charcoal clamp each
 * declared this exact chain and then added their own two or three: the
 * oven encloses (`Container` + `Placing`), the hearth and the campfire
 * warm the room (`SpaceHeating`), the campfire seats you (`Postured` +
 * `Slotted`). What they share is not a mixin — it is the **order**, and
 * an order written six times is a class nobody had minted.
 *
 * ⚠ **The order is load-bearing and the tests know it.** `Burner`
 * outside both, because igniting and dousing must see the composed answers
 * of everything under them through `super` — `LightSource`'s flux, so a
 * doused lamp goes dark, and `Thermal`'s temperature, the fuel's heat the
 * thermal model integrates (declared mixin-order pairs, cms D18). The two
 * beneath share no member, so they sit in the canonical order. A lit
 * forge does not warm the room and a lit hearth does — that difference
 * is `SpaceHeating` composed OUTSIDE this chain, not a dial inside it.
 *
 * ## ⚠⚠ It sits on `Thing`, and a LAMP does not compose it
 *
 * The base-class narrowing's clusters plan listed `Lamp` as *"`Firebox`
 * + dials"*. It cannot be: a lamp, a lantern and a candle are goods you
 * buy and carry off, so they sit on `Good`
 * (`Chattel(Concealable(Thing))`), and a forge bolted to a smithy floor
 * does not. The same conflation `Fitting` / {@link Station} resolved one
 * wave earlier — **a shared capability chain is not a shared rung.**
 *
 * So `Lamp` and `trade-distilling`'s `Still` write the same four mixins
 * over `Good` and point here for the order. ⭐ Two consumers is not
 * three: a `PortableFirebox` twin is declined until something forces it
 * (*promote at the third consumer*), and two duplicated lines are
 * cheaper than a class minted on speculation.
 */

import Thing from '../stuff/Thing';
import { LightSourceMixin } from '../perception/LightSource';
import { ThermalMixin } from '../thermal/Thermal';
import { BurnerMixin } from './Burner';
import type { FieldMeta } from '../mixin';

const FireboxBase = BurnerMixin(ThermalMixin(LightSourceMixin(Thing)));

export default class Firebox extends FireboxBase {
  static fieldMeta: FieldMeta = {};
}
