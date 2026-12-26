/**
 * Syrup — a food that is a solution boiled down — maple syrup, molasses,
 * caramel.
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Solution`, `Volatility`, `Fusion`, `Kinetic`, `Pinch`. Consumers never
 * narrow on a material class — they ask for a capability (`MixinApi.has<Capability>`).
 */
import Food from "./Food";
import { SolutionMixin } from "../../../lib/material/Solution";
import { VolatilityMixin } from "../../../lib/material/Volatility";
import { FusionMixin } from "../../../lib/material/Fusion";
import { KineticMixin } from "../../../lib/material/Kinetic";
import { PinchMixin } from "../../../lib/material/Pinch";

export default class Syrup extends VolatilityMixin(
  SolutionMixin(
    PinchMixin(
      KineticMixin(
        FusionMixin(Food),
      ),
    ),
  ),
) {}
