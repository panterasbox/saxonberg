/**
 * RadioactiveMetal — an elemental metal whose nuclei decay (uranium).
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Radioactivity`. Consumers never narrow on a material class — they ask for
 * a capability (`MixinApi.has<Capability>`).
 */
import ElementalMetal from "./ElementalMetal";
import { RadioactivityMixin } from "../../../lib/material/Radioactivity";

export default class RadioactiveMetal extends RadioactivityMixin(
  ElementalMetal,
) {}
