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
 * IS: the reads the commons beats (`soil`, `tidy`, `entered-shod`,
 * `entered-unshod`), the keepers' rounds and the shift's judgment share. IS NOT: a refusal — the engine stops nobody on
 * a norm.
 */

import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';
import { SOIL_BANDS, UPKEEP, type SoilBand, type Soilable, type WashSpec } from './Soilable';
import type Location from '../place/Location';
import type { Stuff } from '../stuff/Stuff';
import type LawCatalogue from '../../platform/idea/catalogue/LawCatalogue';
import type { NormSubject } from '../governance/NormSubject';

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
    const ruled = await this.rule(UPKEEP);
    if (ruled !== null) return ruled;
    return (await this.holdsToilet()) ? 'marked' : null;
  }

  /**
   * ⭐ **What the house rules over this place say on `subject`** — the answer
   * in the subject's own type, and what silence means where none speaks of it.
   * By the place's premises and its template path (D144).
   */
  public async rule<T>(subject: NormSubject<T>): Promise<T> {
    const paths = [this.place.premisesPath(), this.place.getTemplatePath()].filter((p): p is string => !!p);
    const { default: Catalogue } = await import('../../platform/idea/catalogue/LawCatalogue');
    return StuffApi.singletonSync<LawCatalogue>(LAW_CATALOGUE, () => new Catalogue()).normAt(subject, paths);
  }

  /**
   * ⭐ **Whose place this is** — who holds its title, as the narrative names
   * people: a person, an organization's proprietor, else the institution
   * itself. Null for a place nobody holds.
   */
  public async holder(): Promise<string | null> {
    const path = this.place.premisesPath();
    const { ParcelApi } = await import('../../api/parcel');
    const owner = path === null ? null : await ParcelApi.ownerOf(path);
    if (owner === null) return null;
    if (owner.kind === 'group') return owner.path;
    if (owner.kind === 'office') return owner.office;
    if (owner.kind === 'player') return owner.templatePath;
    const house = StuffApi.findByTemplatePath(owner.templatePath);
    return (house !== undefined && MixinApi.isOrganization(house) ? house.getProprietor() : undefined) ?? owner.templatePath;
  }

  /**
   * ⭐ **Is the floor here a kept one** — does somebody left something on it
   * that a person could expect to be gone? Where the house rules expect
   * anything of the place or say its staff wash, or a seat of the business
   * here keeps it.
   */
  public async keepsFloor(): Promise<boolean> {
    // ⚠ Imported on use: a body's hands sit above the commons in the import graph.
    const { STAFF_WASH } = await import('./Hygiene');
    if ((await this.upkeep()) !== null || (await this.rule(STAFF_WASH))) return true;
    const path = this.place.getTemplatePath();
    const { EmploymentApi } = await import('../../api/employment');
    const house = path === null ? null : EmploymentApi.businessAt(path);
    return house !== null && house.getPositions().some((p) => p.keeps.includes(path!));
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
}
