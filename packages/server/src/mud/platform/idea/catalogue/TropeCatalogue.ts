/**
 * ⭐ The trope dictionary (tropes D13–D19) — every `trope` document a pack
 * ships, parsed and validated. Loads WHOLE on its first ask (P7: load on
 * use) and answers which tropes CLOSE on a beat. With no roster installed
 * it is empty and the matcher returns at once: that is the whole of
 * *"pack absent ⇒ nothing characterizes"*.
 */
import { DocumentCatalogue } from '../../../lib/document/DocumentCatalogue';
import { PersistApi } from '../../../api/persist';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import { DETECTED_BEATS, type BeatParam } from '../../../lib/narrative/Beat';
import {
  Trope,
  WITNESSES_ROLE,
  type TropeCastRole,
  type TropeRepeat,
  type TropeStep,
  type TropeTelling,
  type TropeWrite,
} from '../../../lib/narrative/Trope';

/** Beats a trope may LOOK BACK at — each has a ledger query (D16). */
const LOOK_BACK_BEATS: ReadonlySet<string> = new Set(['attempt', 'aid', 'promise', 'harm', 'yield']);

const CAST_KINDS = ['person', 'animal', 'institution'] as const;

export default class TropeCatalogue extends DocumentCatalogue<Trope> {
  static boundaryRole: BoundaryRole = 'commons';

  protected readonly kind = 'trope';

  private _byClosingBeat: Map<string, Trope[]> | null = null;

  /**
   * ⭐ The tropes whose closing step is `beat` — the matcher's first read.
   * Loads every trope document on the first ask and keeps them (`forget`
   * — an edit's go-live — drops the index too).
   */
  public async closingOn(beat: string): Promise<readonly Trope[]> {
    if (this._byClosingBeat === null) {
      const index = new Map<string, Trope[]>();
      // A world reads the store; a storeless test reads what it remembered.
      for (const trope of PersistApi.isConnected() ? await this.all() : this.resident()) {
        const b = trope.closingStep().beat;
        index.set(b, [...(index.get(b) ?? []), trope]);
      }
      this._byClosingBeat = index;
    }
    return this._byClosingBeat.get(beat) ?? [];
  }

  /** The ones that are no story's ending, by title. */
  public async manners(): Promise<Trope[]> {
    return (await this.all()).filter((t) => t.manners).sort((a, b) => a.title.localeCompare(b.title));
  }

  public override remember(path: string, value: Trope): Trope {
    this._byClosingBeat = null;
    return super.remember(path, value);
  }

  public override forget(paths?: readonly string[]): void {
    super.forget(paths);
    this._byClosingBeat = null;
  }

  /** Read and validate a trope document; throws naming what is wrong (the installer's validator too). */
  public parse(data: Record<string, unknown>, path: string): Trope {
    const fail = (why: string): never => {
      throw new TypeError(`trope '${path}': ${why}`);
    };
    const obj = (v: unknown, field: string): Record<string, unknown> => {
      if (!v || typeof v !== 'object' || Array.isArray(v)) fail(`${field} must be a map`);
      return v as Record<string, unknown>;
    };
    const key = typeof data.key === 'string' && data.key ? data.key : path.slice(path.lastIndexOf('/') + 1);
    const title = typeof data.title === 'string' && data.title ? data.title : key;

    // The cast.
    const cast: Record<string, TropeCastRole> = {};
    for (const [role, raw] of Object.entries(obj(data.cast, 'cast'))) {
      const r = (raw ?? {}) as { is?: unknown; strangerTo?: unknown; 'stranger-to'?: unknown };
      if (r.is !== undefined && !CAST_KINDS.includes(r.is as never)) {
        fail(`cast '${role}': is '${String(r.is)}' is not one of ${CAST_KINDS.join(', ')}`);
      }
      const strangerTo = r.strangerTo ?? r['stranger-to'];
      cast[role] = Object.freeze({
        ...(r.is !== undefined ? { is: r.is as TropeCastRole['is'] } : {}),
        ...(typeof strangerTo === 'string' ? { strangerTo } : {}),
      });
    }
    const castRole = (role: unknown, where: string): string => {
      if (typeof role !== 'string' || !Object.prototype.hasOwnProperty.call(cast, role)) fail(`${where} names '${String(role)}', which is not in the cast`);
      return role as string;
    };

    // The plot.
    if (!Array.isArray(data.plot) || data.plot.length === 0) fail('plot must list at least one step');
    const plot: TropeStep[] = (data.plot as unknown[]).map((raw, i) => {
      const s = obj(raw, `plot[${i}]`);
      const beat = s.beat;
      if (typeof beat !== 'string' || !beat) fail(`plot[${i}] names no beat`);
      const roles: Record<string, string> = {};
      for (const [beatRole, c] of Object.entries(obj(s.roles ?? {}, `plot[${i}].roles`))) {
        const shape = (DETECTED_BEATS as Record<string, { roles: readonly string[] }>)[beat as string];
        if (shape && !shape.roles.includes(beatRole)) {
          fail(`plot[${i}]: '${beat as string}' has no role '${beatRole}' (it has ${shape.roles.join(', ')})`);
        }
        roles[beatRole] = castRole(c, `plot[${i}].roles.${beatRole}`);
      }
      const where: Record<string, BeatParam> = {};
      for (const [k, v] of Object.entries(obj(s.where ?? {}, `plot[${i}].where`))) {
        if (typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean') {
          fail(`plot[${i}].where.${k} must be a word, a number or true/false`);
        }
        where[k] = v as BeatParam;
      }
      const same = Array.isArray(s.same) ? (s.same as unknown[]).map(String) : [];
      const within = typeof s.within === 'number' && s.within > 0 ? s.within : null;
      return Object.freeze({
        beat: beat as string,
        roles: Object.freeze(roles),
        where: Object.freeze(where),
        same: Object.freeze(same),
        within,
        never: s.never === true,
      });
    });
    const closingIndex = (() => {
      for (let i = plot.length - 1; i >= 0; i--) if (!plot[i]!.never) return i;
      return -1;
    })();
    if (closingIndex < 0) fail('every step is a `never` — nothing closes it');
    // ⭐ D14: an earlier step must be a beat a ledger keeps AND can be asked for.
    plot.forEach((step, i) => {
      if (i === closingIndex) return;
      const shape = (DETECTED_BEATS as Record<string, { durable: boolean }>)[step.beat];
      if (!shape) fail(`plot[${i}]: '${step.beat}' is an asserted beat — a trope may only close on one (no ledger keeps it)`);
      if (!shape!.durable) fail(`plot[${i}]: '${step.beat}' is not durable — a trope may only close on it (D14)`);
      if (!LOOK_BACK_BEATS.has(step.beat)) {
        fail(`plot[${i}]: a trope cannot look back at '${step.beat}' (it can look back at ${[...LOOK_BACK_BEATS].join(', ')})`);
      }
    });

    // The writes.
    const writes: TropeWrite[] = (Array.isArray(data.writes) ? data.writes : []).map((raw, i) => {
      const w = obj(raw, `writes[${i}]`);
      const to = w.to === WITNESSES_ROLE ? WITNESSES_ROLE : castRole(w.to, `writes[${i}].to`);
      if (typeof w.trait === 'string') {
        if (to === WITNESSES_ROLE) fail(`writes[${i}]: a trait is written to one cast member, not the witnesses`);
        if (typeof w.valence !== 'number' || !Number.isFinite(w.valence)) fail(`writes[${i}]: a trait write needs a numeric valence`);
        return Object.freeze({ kind: 'trait' as const, to, trait: w.trait, valence: w.valence as number });
      }
      if (typeof w.regard === 'number') {
        return Object.freeze({ kind: 'regard' as const, to, regard: w.regard, of: castRole(w.of, `writes[${i}].of`) });
      }
      if (typeof w.renown === 'string') {
        if (to === WITNESSES_ROLE) fail(`writes[${i}]: renown is written to one cast member`);
        return Object.freeze({ kind: 'renown' as const, to, renown: w.renown, from: castRole(w.from, `writes[${i}].from`) });
      }
      return fail(`writes[${i}] names no trait, regard or renown`);
    });

    // The telling.
    let telling: TropeTelling | null = null;
    if (data.telling !== undefined && data.telling !== null) {
      const t = obj(data.telling, 'telling');
      if (typeof t.text !== 'string' || !t.text) fail('telling needs text');
      if (/\d/.test(t.text as string)) fail('telling may not carry a number (D19 rule 1)');
      const keep = t.keep ?? 'every';
      if (keep !== 'every' && keep !== 'once' && keep !== 'once-per-other') {
        fail(`telling.keep '${String(keep)}' is not every, once or once-per-other`);
      }
      telling = Object.freeze({ text: t.text as string, keep: keep as TropeTelling['keep'] });
    }

    // Repetition.
    let repeat: TropeRepeat | null = null;
    if (data.repeat !== undefined && data.repeat !== null) {
      const r = obj(data.repeat, 'repeat');
      if (typeof r.window !== 'number' || r.window <= 0) fail('repeat.window must be positive game seconds');
      if (typeof r.falloff !== 'number' || r.falloff <= 0 || r.falloff > 1) fail('repeat.falloff must be in (0, 1]');
      const per = r.per === undefined ? undefined : castRole(r.per, 'repeat.per');
      repeat = Object.freeze({ window: r.window as number, falloff: r.falloff as number, ...(per ? { per } : {}) });
    }
    if (data.manners !== undefined && typeof data.manners !== 'boolean') fail('manners must be true or false');
    const trope = new Trope({
      path,
      key,
      title,
      cast,
      plot,
      writes,
      telling,
      repeat,
      reference: typeof data.reference === 'string' ? data.reference : '',
      manners: data.manners === true,
    });
    // D17: only a trope that writes a trait can diminish (regard cannot cite).
    if (repeat && !trope.writesTrait()) fail('repeat needs a trait write — regard cannot count its own past');
    return trope;
  }
}
