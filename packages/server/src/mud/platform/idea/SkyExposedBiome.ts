/**
 * SkyExposedBiome — concrete Biome subclass carrying the
 * SkyExposedMixin capability. Outdoor biome leaves (and the
 * observatory-dome special case) use `class:
 * /nature/idea/biome/SkyExposedBiome`; indoor and underground biomes use
 * plain `class: /nature/idea/biome/Biome`.
 *
 * Parallels `RadioactiveMetal extends RadioactivityMixin(ElementalMetal)`
 * in the Material substrate.
 */

import Biome from '../../lib/biome/Biome';
import { SkyExposedMixin } from '../../lib/biome/SkyExposed';

export class SkyExposedBiome extends SkyExposedMixin(Biome) {}
