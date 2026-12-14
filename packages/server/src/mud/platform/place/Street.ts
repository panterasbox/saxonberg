/**
 * Street — ⭐⭐ **a public way, which is the only kind of place a town
 * lights.**
 *
 * Every place may state its fixed lights (`lighting:`, the
 * `LightingMixin` spec on `Location` — a light is a property of the place,
 * never an object). The one thing this class adds over {@link Locale} is
 * {@link PublicLightingMixin}: on a street the lights are the TOWN's
 * service, so whether the lamps are burning is derived from the hour and
 * from whether the covering extent paid for this street tonight — not from
 * a premises' meter. There is deliberately no lamp OBJECT anywhere in the
 * world — nobody binds a street lamp, and minting one identical fuelled
 * thing per street would be forty-one fuel reserves reconciling to produce
 * the same number.
 *
 * ⭐ The vocabulary follows the design's own words — *street lighting is
 * a property of the street and a bill on the extent* — and covers every
 * shipped case: a residential turning, a market square, a downtown
 * avenue block, a river bank at the confluence, a city crossing. What
 * they have in common is that they are **outdoors and public**, which is
 * exactly who a lamp-post belongs to.
 *
 * Singleton, because one row IS one street. A *kind* of way minted many
 * times (nine reaches of one lane) wants plain `Location` and
 * has no lighting service to declare.
 */

import Locale from './Locale';
import { PublicLightingMixin } from '../../lib/perception/PublicLighting';

export default class Street extends PublicLightingMixin(
  Locale,
) {}
