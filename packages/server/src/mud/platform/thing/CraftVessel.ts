/**
 * CraftVessel — **the vessel a craft's bulk output lands in**: claimed
 * from a pool, filled, marked used, washed, claimed again. A bar glass is
 * the obvious case, but so are cooking's syrup bottle and the
 * house juice bottles — this is not a drink class, it is the shape every
 * claimable vessel is a row over.
 *
 * (It was `CraftedDrink` until the pool generalized past the bar. The
 * name said drink; the thing is a vessel.)
 *
 * `Crafted(Thermal(Bulkable(Container(Detailed(Thing)))))`:
 *
 *   - **Bulkable** — it holds what was made (`drink`/`sip` route it to
 *     metabolism). It is "empty" when its bulk is empty, which is what
 *     makes it claimable again.
 *   - **Container** — a garnish is a thing *in* the vessel (the olive
 *     leaves with the martini). This is the "ice cube floating in water"
 *     choice `Receptacle` documents as future content: made here.
 *   - **Thermal** — the contents' temperature is real (Newton cooling
 *     toward the room, like any `Receptacle`), and while it holds ice the
 *     temperature sits at the ice's melting point: heat that would have
 *     warmed the contents melts ice into them instead (dilution — a real
 *     bulk credit on the same slot). Reconcile-on-read; nothing scheduled.
 *   - **Crafted** — the per-instance maker/grade/recipe stamp.
 *
 * A vessel is **claimed, not cloned**: `CraftingLogic` fills the first
 * clean, empty one of the output's *kind* in reach and marks it `soiled`;
 * `wash` clears it. `category` (on `BulkableMixin`, the vessel kind) is
 * what the pool matches on and what the stock sheet counts by — the same
 * string that ties an empty vessel to the product that is it filled
 * ([bulk.md](../../../../../docs/subsystems/bulk.md)).
 *
 * `getLong()` appends the working (shaken / on the rocks / fizzing) and
 * the Dwarf-Fortress quality verdict — never a number.
 */

import Good from '../../lib/stuff/Good';
import { BulkableMixin, type BulkAffordance } from '../../lib/bulk/Bulkable';
import { ContainerMixin } from '../../lib/spatial/Container';
import { ThermalMixin } from '../../lib/thermal/Thermal';
import { CraftedMixin } from '../../lib/craft/Crafted';
import type { FieldMeta } from '../../lib/mixin';
import { Quantity } from '../../lib/quantity';
import { BulkableApi } from '../../api/bulk';
import { StuffApi } from '../../api/stuff';
import { CallSecurity } from '../../lib/security/decorators';
import { SecurityPolicies } from '../../lib/security/SecurityPolicies';
import { BlendLabel } from '../../lib/metabolism/BlendLabel';
import { VesselKindMixin } from '../../lib/bulk/VesselKind';
import { ServiceableMixin } from '../../lib/craft/Serviceable';
import { ContaminableMixin } from '../../lib/material/Contaminable';
import { SoilableMixin } from '../../lib/cleanliness/Soilable';
import type { WashOutcome, WashSpec } from '../../lib/cleanliness/Soilable';
import { Freshness } from '../../lib/material/Freshness';
import { MixinApi } from '../../api/mixin';
import { PerceptionApi } from '../../api/perception';
import type { MarkupAugmenter } from '../../api/mml';
import type { Stuff } from '../../lib/stuff/Stuff';

/** Water's numbers — the fallbacks when the ice material authored none. */
const DEFAULT_MELT_K = 273;
const DEFAULT_LATENT_J_PER_KG = 334000;

/**
 * Who may mark it used: the FILL, which is `CraftingLogic`'s. The wash is
 * `wash()` below — inside the class, so it writes the field directly and
 * needs no gate. (The gate once had to name the wash too, only because
 * the wash lived on an Api.)
 */
const SoiledWriters = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule(
    '/platform/idea/api/CraftingLogic#CraftingLogic',
  ),
  // ⚠⚠ **The clone pipeline, and it is not optional.** `soiled` is a
  // `persistent` field, so the `TemplateApplier` writes it through the two-phase
  // `set<Field>` dispatch — both for a fresh clone and, critically, for
  // a logged-out player's inventory coming back out of
  // `holder_snapshots`. Without these arms the gate denies the applier
  // and the restore THROWS.
  //
  // ⭐ That is not theoretical. A live drive washed a coupe, logged out,
  // and could not log back in: `handleUserConnect` died with
  // `Policy FromModule(CraftingLogic) denied setSoiled()` from inside
  // `TemplateApplier.hydrate`. Ordinary play wrote a `soiled` glass
  // into the snapshot and the player was locked out of their character.
  //
  // Two arms: the applier's code provenance and its template lineage.
  // This is the `Coin.CoinQuantityMutators` shape, and like it the
  // template arm is now an EXACT row rather than the old
  // `/platform/idea/persistence/*Hydrator` glob — `lint:gates` does not
  // resolve a glob, so that arm was unchecked while it existed.
  SecurityPolicies.FromModule('/platform/idea/TemplateApplier', {
    includeSubclasses: true,
  }),
  SecurityPolicies.FromTemplate('/platform/idea/TemplateApplier'),
);

// ⚠ **The palate is NOT here.** It sat on this class for one build, on the
// argument that this is "a vessel somebody made something in". That is true and still too wide: what a
// trade WORKS in and what a portion REACHES A PERSON in are different
// classes, and the rows say so. A wort bucket, a must bucket, a tallow
// crock and a **wash bucket** are all `CraftVessel`s, and so is the
// cutlery — so a table knife and a bucket of dirty wash water both read
// as things you taste.
//
// The palate went to the person in the end: what you read of a mouthful is
// yours, and `taste` works on anything that could reach your mouth.
// ⚠⚠ **A vessel carries TWO loads, and they are different facts.** Its
// CONTENTS carry their own pathogen loads on the bulk payload; this mixin
// gives the vessel a SURFACE load as well. A dirty pot and a bad stew are
// genuinely different things, and only one of them survives emptying the
// pot — which is exactly why filling a dirty vessel contaminates what goes
// in, emptying it does not clean it, and washing it clears the surface and
// never the contents.
//
// ⭐ And a vessel can be GREASY as well as used (cleanliness D3):
// `Serviceable.soiled` keeps its *used* meaning, Soilable carries the dirt
// by kind — two facts, two fields — and the clean tiers read both.
const CraftVesselBase = VesselKindMixin(
  SoilableMixin(
    ThermalMixin(
      ServiceableMixin(
        CraftedMixin(
          ContaminableMixin(
            ContainerMixin(
              BulkableMixin(Good),
            ),
          ),
        ),
      ),
    ),
  ),
);

/**
 * ⭐ What the vessel's CONTENTS say about their spoilage — to `look` and
 * `smell` (dairy, found by the drive: a jug of milk left a day in the
 * warm said nothing, because only discrete food spoke its band).
 */
function contentsFreshnessAugmenter(
  text: string,
  host: Stuff,
  _viewer: Stuff,
  opts?: { filter?: readonly string[] },
): string {
  if (!MixinApi.isBulkable(host) || !host.hasInteriorBulk()) return text;
  const line = new Freshness(host.getBulk('interior')).senseLine(opts?.filter);
  if (!line) return text;
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}

/**
 * The VESSEL's own verdict — band word, why, and its maker as `viewer`
 * knows them — is a STATE line, not part of the authored prose
 * (client-surface D10), so it reads per viewer and the card can say which
 * interface said it. ⭐ It is the vessel's making and nothing else: what is
 * IN it has its own verdict, off the batch's payload (the holder's
 * `batchVerdictAugmenter`, matter-model-overlaps D2) — a stew in the
 * potter's bowl is the cook's stew, and the bowl is still the potter's.
 * Quiet on an unused vessel: an empty, unsoiled one has nothing to be
 * judged on yet.
 */
function vesselVerdictAugmenter(text: string, host: Stuff, viewer: Stuff): string {
  if (!MixinApi.isCrafted(host)) return text;
  const used =
    (MixinApi.isBulkable(host) && host.hasInteriorBulk() && !host.getBulk('interior').isEmpty()) ||
    (MixinApi.isServiceable(host) && host.isSoiled());
  if (!used) return text;
  const verdict = host.renderVerdict(viewer);
  return text && text.length > 0 ? `${text}\n\n${verdict}` : verdict;
}

export default class CraftVessel extends CraftVesselBase {
  static markupAugmenters: MarkupAugmenter[] = [
    contentsFreshnessAugmenter,
    vesselVerdictAugmenter,
  ];

  static fieldMeta: FieldMeta = {
    iceKg: { persistent: true, runtimeState: true },
    iceForm: { persistent: true, runtimeState: true },
    iceMeltK: { persistent: true, runtimeState: true },
    iceLatentJPerKg: { persistent: true, runtimeState: true },
  };

  /** Ice in the glass (kg); 0 = none. */
  public iceKg: number = 0;

  /** `cubes` / `crushed` (`''` when no ice). */
  public iceForm: string = '';

  /** The ice's melting point (K) — stamped from the ice material at the fill. */
  public iceMeltK: number = DEFAULT_MELT_K;

  /** The ice's latent heat of fusion (J/kg) — stamped at the fill. */
  public iceLatentJPerKg: number = DEFAULT_LATENT_J_PER_KG;

  /** Reentry guard for the ice plateau (see `reconcileThermal`). */
  private _iceReconciling = false;
  /** Reentry guard: a block's own reconcile reads the vessel it stands in. */
  private _thawing = false;

  /** @hook What lies in it, though no pour stands there. */
  public override holdsMoreThanPour(viewer: Stuff): boolean {
    return PerceptionApi.perceived(viewer, this.getContents()).length > 0;
  }
  /** Reentry guard: a read of the amount reconciles, and a reconcile reads the amount. */
  private _amountReconciling = false;

  /**
   * Wash it: tip the dregs, destroy whatever was garnishing it, drop the
   * ice and the technique stamp, and mark it clean. Claimable again.
   *
   * ⭐ This was `CraftingApi.washGlass(glass)` — an Api function whose
   * every line touched nothing but the vessel: its own slot, its own
   * contents, its own ice/technique/soiled. It opened with a type guard
   * that existed only because it took a bare `Stuff`, and it reached the
   * class's own members through a cast (`typeof pool.clearIce ===
   * 'function'`). Duck-typing a class's own methods from outside is the
   * tell. See docs/antipatterns.md § Thin Api Wrappers over Object
   * Methods.
   *
   * Named for the vessel, not the glass: a syrup bottle and a juice
   * bottle are `CraftVessel`s too.
   */
  override wash(): void {
    const slot = this.getBulk('interior');
    if (!slot.isEmpty()) {
      BulkableApi.transfer(slot, null, {
        kind: 'measure',
        liters: slot.getAmount().rawValue(),
        mode: 'lenient',
      });
    }
    slot.setAmount(Quantity.of(0, 'L'));
    slot.setMaterial(null);
    slot.setPayload(null);
    for (const c of [...this.getContents()]) StuffApi.destruct(c);
    this.clearIce();
    // ⭐⭐ **And the SURFACE.** A vessel carries two loads — what is in it
    // and what is on it — and only the first goes down the sink with the
    // dregs. This clearing lived in `WashController` alone for one build,
    // which meant `wash()` claimed to make a pot clean while leaving
    // salmonella on it: any other caller (a dishwasher, an NPC's cleanup
    // brain, a `wash all`) got a lie. A method that says "washed" has to
    // mean it. Found by a test that called `wash()` directly rather than
    // through the verb.
    this.clearContamination();
    super.wash();
  }

  /**
   * ⭐ The wash at water (cleanliness D10): the service wash above (the
   * dregs out, the surface cleared, back to the pool) AND the dirt by kind
   * the chemistry lifts — a pot can be greasy as well as used. One act,
   * both facts.
   */
  override washSite(spec: WashSpec, site: string = ''): WashOutcome {
    this.wash();
    return super.washSite(spec, site);
  }

  /** Clean AND empty AND iceless — claimable for a fill. */
  override isClaimable(): boolean {
    return super.isClaimable() && this.isBulkEmpty('interior') && this.iceKg <= 0;
  }

  // ---- ice ----

  getIceKg(): number {
    return this.iceKg;
  }
  getIceForm(): string {
    return this.iceForm;
  }
  hasIce(): boolean {
    return this.iceKg > 0;
  }

  /**
   * Put ice in the glass. `meltK` / `latentJPerKg` come from the ice
   * material (water's numbers when unauthored). The drink drops onto the
   * plateau at once: heat above the melting point melts ice immediately
   * (a warm pour over ice is a smaller, colder, wetter drink).
   */
  setIce(kg: number, form: string, meltK?: number, latentJPerKg?: number): void {
    if (!Number.isFinite(kg) || kg < 0) {
      throw new RangeError(`CraftVessel.setIce: bad mass ${String(kg)}`);
    }
    this.iceKg = kg;
    this.iceForm = kg > 0 ? form : '';
    if (meltK && meltK > 0) this.iceMeltK = meltK;
    if (latentJPerKg && latentJPerKg > 0) this.iceLatentJPerKg = latentJPerKg;
    this.absorbIntoIce();
  }

  /** Remove the ice (the wash tips it out). */
  clearIce(): void {
    this.iceKg = 0;
    this.iceForm = '';
  }

  // ---- the latent plateau ----

  /**
   * Newton cooling as any vessel, then the ice plateau: whatever heat
   * would have carried the contents above the melting point melts
   * `ΔJ / latentHeatOfFusion` kg of ice into the slot as liquid instead,
   * and the temperature is clamped back to the melting point. When the
   * ice is gone, ordinary cooling resumes from wherever it stood.
   */
  override reconcileThermal(): void {
    super.reconcileThermal();
    this.absorbIntoIce();
    this.thawContents();
  }

  /**
   * ⭐ A block standing in a jug runs back into it, whichever of the two is
   * looked at or poured from: nothing else would read the block.
   */
  private thawContents(): void {
    if (this._thawing) return;
    this._thawing = true;
    try {
      for (const thing of [...this.getContents()]) {
        if (MixinApi.isMeltable(thing) && MixinApi.isThermal(thing)) thing.getTemperature();
      }
    } finally {
      this._thawing = false;
    }
  }

  /** Reading the amount reconciles first — the melt is a real credit. */
  override getBulkAmount(affordance: BulkAffordance): Quantity<'L'> {
    // ⚠ Once: the reconcile itself reads how much there is (what is in a glass
    // goes on changing as it warms), and the clock has always moved on by then,
    // so without the guard a held iced drink reconciled itself until the stack ran out.
    if (affordance === 'interior' && (this.iceKg > 0 || this.getContents().length > 0) && !this._iceReconciling && !this._amountReconciling) {
      this._amountReconciling = true;
      try {
        this.reconcileThermal();
      } finally {
        this._amountReconciling = false;
      }
    }
    return super.getBulkAmount(affordance);
  }

  /** The plateau arithmetic on the current stamped temperature. */
  private absorbIntoIce(): void {
    if (this.iceKg <= 0 || this._iceReconciling) return;
    const meltK = this.iceMeltK;
    const t = this.stampedTemperatureK;
    if (t <= meltK) return;
    this._iceReconciling = true;
    try {
      const capacity = this.thermalCapacity(); // J/K, from the contents
      if (capacity <= 0) {
        this.stampedTemperatureK = meltK;
        return;
      }
      const excessJ = capacity * (t - meltK);
      const meltKg = Math.min(this.iceKg, excessJ / this.iceLatentJPerKg);
      this.iceKg -= meltKg;
      if (this.iceKg < 1e-6) this.iceKg = 0;
      if (meltKg > 0 && this.hasInteriorBulk()) {
        // Melt-water is ~1 kg/L; it joins the drink on the same slot.
        const slot = this.getBulk('interior');
        const room = slot.remaining();
        const credit = Math.min(meltKg, Number.isFinite(room) ? room : meltKg);
        if (credit > 0) {
          const before = slot.getAmount().rawValue();
          slot.setAmount(Quantity.of(before + credit, 'L'));
          // ⭐ The melt joins the drink and is no part of its makeup, so
          // each recorded part keeps its mass: its fraction thins (ceramics
          // re-plan R1-D1). Without this a melting glass grows its dose.
          const held = slot.getPayload();
          if (held?.makeup && held.makeup.length > 0) {
            const keep = before / (before + credit);
            slot.setPayload({
              ...held,
              makeup: held.makeup.map((e) => ({ ...e, fraction: e.fraction * keep })),
            });
          }
        }
      }
      if (this.iceKg > 0) {
        this.stampedTemperatureK = meltK;
      } else {
        // The ice ran out part-way: the leftover heat warms the drink.
        const leftoverJ = excessJ - meltKg * this.iceLatentJPerKg;
        this.stampedTemperatureK = meltK + Math.max(0, leftoverJ) / capacity;
        this.iceForm = '';
      }
    } finally {
      this._iceReconciling = false;
    }
  }

  // ---- presentation ----

  /** The working, the ice, the fizz, the garnish (the verdict is an augmenter). */
  override getLong(): string {
    if (this.getContents().length > 0) this.reconcileThermal();
    const base = super.getLong();
    const parts: string[] = [];
    if (!this.isBulkEmpty('interior')) {
      if (this.technique === 'shaken') parts.push('shaken, cloudy with air');
      else if (this.technique === 'stirred') parts.push('stirred bright and clear');
      else if (this.technique === 'muddled') parts.push('muddled');
      if (this.iceKg > 0) {
        parts.push(this.iceForm === 'crushed' ? 'over crushed ice' : 'on the rocks');
      }
      const tags = new BlendLabel(
        this.getBulkPayload('interior'),
        this.getBulkMaterial('interior'),
      ).tags();
      if (tags.includes('carbonated')) parts.push('fizzing');
    }
    const contents = this.getContents();
    const things = contents.map((c) => c.getPresentation()).join(' and ');
    // A garnish rides the drink ("shaken, with a twist"); a thing standing
    // in a bare vessel is its own sentence — "It is with a water filter"
    // read as nobody speaks (the ceramics probe).
    if (contents.length > 0 && parts.length > 0) parts.push(`with ${things}`);
    const working =
      parts.length > 0
        ? ` It is ${parts.join(', ')}.`
        : contents.length > 0
          ? ` There is ${things} in it.`
          : '';
    return `${base}${working}`;
  }
}
