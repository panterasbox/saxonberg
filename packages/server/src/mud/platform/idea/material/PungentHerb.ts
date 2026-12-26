/**
 * PungentHerb — an herb or a spice that is felt in the mouth: mint's cool, a
 * chili's heat.
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Mouthfeel` on a `CulinaryHerb`. Consumers never narrow on a material class —
 * they ask for a capability (`MixinApi.has<Capability>`).
 */
import CulinaryHerb from "./CulinaryHerb";
import { MouthfeelMixin } from "../../../lib/material/Mouthfeel";

export default class PungentHerb extends MouthfeelMixin(CulinaryHerb) {}
