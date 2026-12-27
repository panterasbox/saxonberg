/**
 * Commons — ⭐ **a place read as a commons** (sanitation D145; requirements
 * pattern 1): the surfaces a person finds there, what its holder's house
 * rules expect of them, and the state it is kept in.
 *
 * ⭐⭐ A VALUE, not a place's methods. The owner in review (!918): *"Norm on
 * every Zone feels off … the amenities thing is also specific to like
 * certain places only."* So no place class carries the commons: a reader
 * builds one where it reads (`new Commons(place)`), and a place nobody asks
 * about does nothing. It holds the place and nothing else — no state, no
 * statics.
 *
 * What a place expects is a HOUSE RULE (`LawCatalogue.normAt`, by the
 * place's premises path and its template path — sanitation D143, D144),
 * never a field of the place. The one default is derived here: a place
 * that holds a toilet, standing open or in a stall, expects *marked*.
 *
 * IS: the reads the commons beats (`soil`, `tidy`), the keepers' rounds and
 * the shift's judgment share. IS NOT: a refusal — the engine stops nobody on
 * a norm.
 */

import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';
import { SOIL_BANDS, type SoilBand, type Soilable, type WashSpec } from './Soilable';
import type Location from '../place/Location';
import type { Stuff } from '../stuff/Stuff';
import type LawCatalogue from '../../platform/idea/catalogue/LawCatalogue';
import type { NormAnswer } from '../../platform/idea/catalogue/LawCatalogue';

/** Where the one reader of law stands (`AppLogic`'s path). */
const LAW_CATALOGUE = '/platform/idea/catalogue/LawCatalogue';

/** A water source that names no hardness: the wash's own reading of "unknown" (°dH). */
const UNKNOWN_HARDNESS_DGH = 8;

export class Commons {
  constructor(private readonly place: Location) {}

  /**
   * The soilable surfaces a person finds here: the floor, what stands here,
   * and what stands in a stall here — never a body.
   */
  public async surfaces(): Promise<Array<Stuff & Soilable>> {
    // ⚠ Imported on use: the commons sits under the fixtures in the import graph.
    const { default: Booth } = await import('../../platform/thing/Booth');
    const out: Array<Stuff & Soilable> = [];
    const floor = this.place.getFloor() as unknown as Stuff | null;
    if (floor && MixinApi.isSoilable(floor)) out.push(floor);
    for (const c of this.place.getContents()) {
      if (!c.isAgent() && MixinApi.isSoilable(c)) out.push(c);
      if (!(c instanceof Booth)) continue;
      for (const t of c.getContents()) if (!t.isAgent() && MixinApi.isSoilable(t)) out.push(t);
    }
    return out;
  }

  /**
   * ⭐⭐ **What this place expects** of the people who use it (sanitation
   * D16, decision 28): the worst band its holder's house rules allow, else
   * *marked* where a toilet stands (a restroom), else nothing — dirt left
   * on a dining room's floor plays nothing until its holder writes a rule.
   */
  public async upkeep(): Promise<SoilBand | null> {
    const ruled = (await this.rules()).upkeep;
    if (ruled !== null) return ruled;
    return (await this.holdsToilet()) ? 'marked' : null;
  }

  /** Whether the staff of a Business operating here wash — the house rules' word, else no. */
  public async staffWash(): Promise<boolean> {
    return (await this.rules()).staffWash;
  }

  /** The word of the setting a table is laid to here when nobody says one, or null where no house rule does. */
  public async setting(): Promise<string | null> {
    return (await this.rules()).setting;
  }

  /**
   * ⭐ **The state this place is kept in** (sanitation D21): the worst soil
   * band among its surfaces — what a seat that `keeps` it is judged by at
   * the end of a shift, against {@link upkeep}.
   */
  public async band(): Promise<SoilBand> {
    let worst = 0;
    for (const t of await this.surfaces()) worst = Math.max(worst, SOIL_BANDS.indexOf(t.soilBand()));
    return SOIL_BANDS[worst] ?? 'clean';
  }

  /**
   * ⭐ **What wants cleaning here** (sanitation D27): each surface whose dirt
   * is past what this place expects. Nothing where it expects nothing. The
   * place decides, its keeper acts (`tidies`).
   */
  public async past(): Promise<Array<Stuff & Soilable>> {
    const norm = await this.upkeep();
    if (norm === null) return [];
    const limit = SOIL_BANDS.indexOf(norm);
    return (await this.surfaces()).filter((t) => SOIL_BANDS.indexOf(t.soilBand()) > limit);
  }

  /**
   * The place's own water, as a wash takes it: drawn from the first thing here
   * that gives any, with no soap in it. `null` where there is none.
   */
  public async washWater(by: Stuff): Promise<Omit<WashSpec, 'coWashed'> | null> {
    for (const c of this.place.getContents()) {
      if (!MixinApi.isWaterDrawable(c)) continue;
      const drawn = await c.drawWaterFor(by);
      if (!drawn.ok) continue;
      return {
        waterK: drawn.facts.draw.temperatureK,
        hardnessDgh: drawn.facts.draw.hardnessDgh ?? UNKNOWN_HARDNESS_DGH,
        cleansers: [],
        effort: 1,
        by,
      };
    }
    return null;
  }

  /** Does a basin stand here — where hands are washed? */
  public async holdsBasin(): Promise<boolean> {
    // A drop-in room goes when its last body leaves: nothing to read then.
    if (this.place.isDestroyed()) return false;
    if (!this.place.getContents().some((c) => MixinApi.isWaterDrawable(c) && MixinApi.isSoilable(c))) return false;
    const { default: Basin } = await import('../../platform/thing/Basin');
    return this.place.getContents().some((c) => c instanceof Basin);
  }

  /** Is this a restroom — a toilet here, standing open or in a stall? */
  private async holdsToilet(): Promise<boolean> {
    const [{ default: Toilet }, { default: Booth }] = await Promise.all([
      import('../../platform/thing/Toilet'),
      import('../../platform/thing/Booth'),
    ]);
    return this.place
      .getContents()
      .some((c) => c instanceof Toilet || (c instanceof Booth && c.getContents().some((t) => t instanceof Toilet)));
  }

  /** The house rules over this place, by its premises and its template path (D144). */
  private async rules(): Promise<NormAnswer> {
    const paths = [this.place.premisesPath(), this.place.getTemplatePath()].filter((p): p is string => !!p);
    const { default: Catalogue } = await import('../../platform/idea/catalogue/LawCatalogue');
    return StuffApi.singletonSync<LawCatalogue>(LAW_CATALOGUE, () => new Catalogue()).normAt(paths);
  }
}
