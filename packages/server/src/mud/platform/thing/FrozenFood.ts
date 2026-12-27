/**
 * FrozenFood — ⭐ **a poured food that set**: a batch of ice cream, a block of
 * frozen milk. It is eaten as any food is, and out of the cold it runs back into
 * what it stands in.
 *
 * `MeltableMixin` over `Provision`. What it is made of is the liquid's own
 * material, and everything that was true of the liquid is true of it
 * (`Thermal`'s `setFoodRecord`). A material whose frozen form is a thing of its
 * own names that row (`castTemplate`: ice cream); every other drink sets as the
 * one generic row, called by what it is made of.
 */

import Provision from './Provision';
import { MeltableMixin } from '../../lib/thermal/Meltable';

export default class FrozenFood extends MeltableMixin(Provision) {}
