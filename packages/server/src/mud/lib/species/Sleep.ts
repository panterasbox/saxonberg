/**
 * SleepMixin — *the kind sleeps* (species build, plan N2; organism-sleep
 * D3, D21).
 *
 * ⭐ Composing it IS "it sleeps": the authored `sleeps` flag is retired. A
 * species without it — a plant, a fungus, a constructed person, a shade —
 * has no sleep at all: no pressure, `sleep` refuses (*"You do not
 * sleep."*), and its time away is out of time rather than a night. With it,
 * how this kind sleeps — hours a day, hours a bout, whether on its feet, how
 * deeply, and the words of what it beds down in. Composed by `Fauna`. A
 * consumer narrows with `MixinApi.hasSleep(species)`; the body asks
 * `Vitals.doesSleep()`.
 */

import type { FieldMeta, NestingConstructor } from '../mixin';
import type Species from './Species';
import { SleepHabit, SLEEP_DEPTHS, type SleepDepth } from '../sleep/SleepHabit';


export interface Sleep {
  getSleepHabit(): SleepHabit | null;
  setSleepNeed(value: number): void;
  setSleepBout(value: number): void;
  setSleepsStanding(value: boolean): void;
  setSleepDepth(value: string): void;
  setCover(value: string[]): void;
}

export function SleepMixin<TBase extends NestingConstructor<Species>>(Base: TBase) {
  return class SleepMixin extends Base implements Sleep {
    static _mixinName = 'SleepMixin';

    static fieldMeta: FieldMeta = {
      sleepNeed: { persistent: true, authorable: true },
      sleepBout: { persistent: true, authorable: true },
      sleepsStanding: { persistent: true, authorable: true },
      sleepDepth: { persistent: true, authorable: true },
      cover: { persistent: true, authorable: true },
    };

    /**
     * ⭐ **How this kind sleeps** (organism-sleep D3, D21) — hours a day,
     * hours a bout, whether on its feet, how deeply, and the words of what
     * it beds down in. The code defaults are 8 · 8 · lying · `light`, and
     * `light` is an animal's depth: a person is `deep`, stated once on the
     * `hominid` kind row (D8). Each class's own values live on the abstract
     * kind rows (`/nature/idea/species/kind/*`) that species rows extend. Read
     * through {@link getSleepHabit}.
     */
    protected sleepNeed: number = 8;
    protected sleepBout: number = 8;
    protected sleepsStanding: boolean = false;

    protected sleepDepth: SleepDepth = 'light';
    protected cover: string[] = [];
    /** Runtime cache of the habit built from the fields above. */
    private _sleepHabit: SleepHabit | null | undefined = undefined;

    /**
     * ⭐ How this kind sleeps — built once from the row (cached).
     *
     * ⚠ A row whose bout is longer than its day's need (the cross-field rule
     * neither setter can see, since `extends:` may hand a row one half) is
     * REFUSED here: it reads as not sleeping and tells its author once, on
     * the diagnostics channel — never a throw on every later read of every
     * body of that kind (organism-sleep finalize). Shipped rows are pinned
     * by `SleepHabit.rows.test`.
     */
    public getSleepHabit(): SleepHabit | null {
      if (this._sleepHabit === undefined) {
        if (!(this.sleepBout <= this.sleepNeed)) {
          this.reportBadSleepRow();
          this._sleepHabit = null;
        } else {
          this._sleepHabit = new SleepHabit({
            needH: this.sleepNeed,
            boutH: this.sleepBout,
            standing: this.sleepsStanding,
            depth: this.sleepDepth,
            cover: this.cover,
            band: this.getCircadianBand(),
          });
        }
      }
      return this._sleepHabit;
    }

    /** The author's line for a sleep row no body can live (once per cache build). */
    private reportBadSleepRow(): void {
      const path = this.getTemplatePath() ?? String(this.stuffId);
      import('../../api/diagnostics').then(({ DiagnosticApi }) =>
        DiagnosticApi.record({
          path,
          severity: 'error',
          message:
            `${path}: sleepBout ${this.sleepBout} is longer than sleepNeed ${this.sleepNeed} — a bout is at most ` +
            `the hours a day the kind needs; the kind does not sleep until the row is fixed.`,
        }),
      ).catch(() => {
        // @quiet a diagnostic that cannot be written must not take down the species it describes
      });
    }
    /** The band feeds the habit, so a new one drops the cached habit. */
    public override setCircadianBand(value: string): void {
      super.setCircadianBand(value);
      this._sleepHabit = undefined;
    }

    /** @see sleepNeed — hours a day, above 0 and under 24. */
    public setSleepNeed(value: number): void {
      if (typeof value !== 'number' || !(value > 0 && value < 24)) throw new Error(`sleepNeed: ${String(value)} — hours a day, above 0 and under 24`);
      this.sleepNeed = value;
      this._sleepHabit = undefined;
    }
    /** @see sleepNeed — hours a bout, above 0. */
    public setSleepBout(value: number): void {
      if (typeof value !== 'number' || !(value > 0 && value < 24)) throw new Error(`sleepBout: ${String(value)} — hours, above 0 and under 24`);
      this.sleepBout = value;
      this._sleepHabit = undefined;
    }
    /** @see sleepNeed */
    public setSleepsStanding(value: boolean): void { this.sleepsStanding = value === true; this._sleepHabit = undefined; }
    /** @see sleepNeed — `light` or `deep`; a typo throws. */
    public setSleepDepth(value: string): void {
      if (!(SLEEP_DEPTHS as readonly string[]).includes(value)) throw new Error(`sleepDepth: '${value}' — a sleeper is \`light\` or \`deep\``);
      this.sleepDepth = value as SleepDepth;
      this._sleepHabit = undefined;
    }
    /** @see sleepNeed — the words of what this kind beds down in. */
    public setCover(value: string[]): void {
      if (!Array.isArray(value) || value.some((w) => typeof w !== 'string' || w === '')) throw new Error(`cover: expected a list of words, got ${JSON.stringify(value)}`);
      this.cover = [...value];
      this._sleepHabit = undefined;
    }
  };
}
