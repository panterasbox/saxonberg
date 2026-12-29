/**
 * LawCatalogue — the ONE reader of law as provisions (standing plan D1, N2):
 * every `law` document under the Compact's laws root read into a
 * {@link Law}, and indexed — the parameters it sets (key → value, citation,
 * version), its award clauses (trigger → clauses), the trope schedule
 * (trope → entries), the counting methods (citation → method) and the
 * clause weights (citation → weight).
 *
 * ⭐ P29 — only the Compact's root counts. Any body may enact into its own
 * laws root (a guild's rules at `/guild/<name>/rules`), and those laws move
 * nothing here: no setting is projected from them, no award paid, no trope
 * scheduled. `COMPACT_LAWS` is the legislature body's `laws:`
 * (`content/bodies/legislature.yaml`); a test holds the two equal.
 *
 * ⭐ Loaded on use (P7), and forgotten whenever the law is written: the
 * three writers of the Compact's root — the pack installer (`install`,
 * `sync`) and the floor's enactment — each call `AppApi.projectLaw`, which
 * forgets this index before it reads. The `law` kind is deliberately NOT
 * `catalogued` (a catalogued kind is served whatever its branch's readers,
 * and a member's private draft is a `law` document too).
 *
 * A malformed law is refused by {@link parse}, naming the provision; the
 * index skips it with one diagnostic and reads the rest.
 *
 * Not persisted; stood up by `StuffApi.singletonSync` at its path.
 */

import { DocumentCatalogue } from '../../../lib/document/DocumentCatalogue';
import {
  AwardClause,
  COUNTING_KINDS,
  CountingMethod,
  LAW_LOCALS,
  Law,
  LawParameter,
  NormClause,
  ScheduleEntry,
  TROPE_PAYS,
  type ClauseWeight,
  type LawLocal,
  type LawLine,
  type LawRange,
  type CountingKind,
  type ProvisionRef,
  type TropePays,
} from '../../../lib/governance/Law';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import { NormSubject } from '../../../lib/governance/NormSubject';
import { HotReloadApi } from '../../../api/hot-reload';
import { ModuleApi } from '../../../api/module';
import { SourceTreeApi } from '../../../api/source-tree';

/** The Compact's laws root — the legislature body's `laws:`. */
const COMPACT_LAWS = '/compact/law';

/** An instrument status under which nothing is in force. */
const NOT_IN_FORCE: ReadonlySet<string> = new Set(['model', 'repealed', 'superseded', 'suspended']);

/** A slug — a trigger, a trope key, a role, a roster. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** A settings key — dotted words. */
const SETTING_KEY = /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/;

/**
 * A number written with its unit — `247 K`, `0.5 m/s`, `55°`, `1.25 %/h`:
 * the magnitude, then a space or a symbol. A word glued to a number (`1d`,
 * a duration) is a value of its own, never a quantity.
 */
const QUANTITY = /^(-?\d+(?:\.\d+)?(?:e[-+]?\d+)?)(?:\s+\S.*|[^\w\s.].*)$/u;

/** The chambers an award may pay in. */
const AWARD_CHAMBERS: ReadonlySet<string> = new Set(['play', 'make']);

/** What the index holds — the Compact's law, read once. */
interface LawIndex {
  parameters: Map<string, LawParameter>;
  awards: AwardClause[];
  schedule: ScheduleEntry[];
  methods: Map<string, CountingMethod>;
  weights: Map<string, number>;
  /** Each law's title by its citation key (`money-act` → `The Money Act`). */
  titles: Map<string, string>;
  /** Every law that parsed, in path order — what `help law.<leaf>` reads (cms D21). */
  laws: Law[];
}

export default class LawCatalogue extends DocumentCatalogue<Law> {
  /** The law is public reference data; the only writer is a certified bill's document. */
  static boundaryRole: BoundaryRole = 'commons';

  protected readonly kind = 'law';

  /** The Compact's index, built on first use; null once forgotten. */
  private built: Promise<LawIndex> | null = null;

  /**
   * Each parcel extent's house-rule norms, read on first ask (sanitation
   * D144) — `<extent>/law/`'s proprietary instruments; dropped by
   * {@link forget}.
   */
  private houseNorms = new Map<string, Promise<NormClause[]>>();

  /** The subjects a house rule can speak of, by their word — found on first need, and again once the source has changed. */
  private subjects = new Map<string, NormSubject<unknown>>();

  /** The subjects that exist, in words: said when a law names none of them, and written with {@link subjects}. */
  private subjectWords = '';

  /** The read {@link subjects} came of, and the source it was of (its reloads, its packs); `null` when it is to be read. */
  private subjectsRead: { readonly source: string; readonly done: Promise<void> } | null = null;

  /** The Compact's laws root (P29) — the only root this catalogue indexes. */
  public getCompactRoot(): string {
    return COMPACT_LAWS;
  }

  /** The parameter that sets `key`, or null when no law of the Compact sets it. */
  public async parameter(key: string): Promise<LawParameter | null> {
    return (await this.index()).parameters.get(key) ?? null;
  }

  /** Every parameter the Compact's law sets, in citation order. */
  public async parameters(): Promise<LawParameter[]> {
    return [...(await this.index()).parameters.values()];
  }

  /** The award clauses a fact pays under (every clause when `trigger` is omitted). */
  public async awards(trigger?: string): Promise<AwardClause[]> {
    const all = (await this.index()).awards;
    return trigger === undefined ? [...all] : all.filter((a) => a.getTrigger() === trigger);
  }

  /** The schedule entries naming `trope` (every entry when omitted). */
  public async schedule(trope?: string): Promise<ScheduleEntry[]> {
    const all = (await this.index()).schedule;
    return trope === undefined ? [...all] : all.filter((e) => e.getTrope() === trope);
  }

  /** The counting method a provision defines (`votes-act/4.1`), or null. */
  public async method(citation: string): Promise<CountingMethod | null> {
    return (await this.index()).methods.get(citation) ?? null;
  }

  /** The weight a provision gives a clause bound to it, or null. */
  public async weight(citation: string): Promise<number | null> {
    return (await this.index()).weights.get(citation) ?? null;
  }

  /**
   * The title of the law a citation is in (`money-act/2.1` → `The Money
   * Act`), or null when no law of the Compact has that key — how a receipt
   * names a clause it paid for (standing plan W9).
   */
  public async titleOf(citation: string): Promise<string | null> {
    const leaf = citation.split('/')[0] ?? '';
    return (await this.index()).titles.get(leaf) ?? null;
  }

  /**
   * ⭐ Every law of the Compact that parsed, in path order — the reference
   * entries `help law.<leaf>` shows (cms D21). A malformed law is not here:
   * it was refused by its citation and said in `errors`.
   */
  public async laws(): Promise<readonly Law[]> {
    return (await this.index()).laws;
  }

  /**
   * ⭐⭐ **What the house rules over a place say on one subject** (sanitation
   * D144) — the one norm read. `paths` name one place (its premises path
   * first, then its template path): from the parcel covering the first, and
   * each `parentParcel` above it, the norms its holder's house rules state at
   * `<extent>/law/`. A clause applies when its `at` covers any of `paths`;
   * the longest `at` wins and the nearer parcel stands before the farther.
   * Two clauses tied are said once in `errors`, and the first in path order
   * stands. Nothing anywhere: what the subject says silence means.
   *
   * P29 holds: a norm sets no setting, pays nothing and schedules nothing.
   */
  public async normAt<T>(subject: NormSubject<T>, paths: readonly string[]): Promise<T> {
    // The asker's own declaration needs no finding.
    this.subjects.set(subject.getKey(), subject);
    const clause = await this.standing(subject.getKey(), paths);
    const read = clause === null ? undefined : await subject.read(clause.getStated(subject.getKey()));
    return read === undefined ? subject.getUnstated() : read;
  }

  /** The clause that stands on `subject` at a place, or null where none speaks of it. */
  private async standing(subject: string, paths: readonly string[]): Promise<NormClause | null> {
    const first = paths[0];
    if (first === undefined) return null;
    const { ParcelApi } = await import('../../../api/parcel');
    const covers = (at: string): boolean => paths.some((p) => p === at || p.startsWith(`${at}/`));
    let record = ParcelApi.coveringParcelOfSync(first);
    const seen = new Set<string>();
    while (record !== null && !seen.has(record.getExtent())) {
      const extent = record.getExtent();
      seen.add(extent);
      let near: NormClause | null = null;
      for (const clause of await this.normsOf(extent)) {
        if (clause.getStated(subject) !== undefined && covers(clause.getAt())) near = this.nearer(near, clause);
      }
      if (near !== null) return near;
      const parent = record.getParentParcel();
      record = parent === null ? null : ParcelApi.coveringParcelOfSync(parent);
    }
    return null;
  }

  /** The clause with the longer `at` (an extent's ties were settled when it was read). */
  private nearer(held: NormClause | null, next: NormClause): NormClause {
    return held === null || next.getAt().length > held.getAt().length ? next : held;
  }

  /** The norms an extent's house rules state, in path order — read once, kept until forgotten. */
  private normsOf(extent: string): Promise<NormClause[]> {
    let read = this.houseNorms.get(extent);
    if (read === undefined) {
      read = this.readNorms(extent);
      this.houseNorms.set(extent, read);
      // A failed read is not kept: the next ask tries again.
      read.catch(() => {
        // @quiet the asker awaiting `read` sees the failure; this only forgets it.
        if (this.houseNorms.get(extent) === read) this.houseNorms.delete(extent);
      });
    }
    return read;
  }

  private async readNorms(extent: string): Promise<NormClause[]> {
    const { DocumentApi } = await import('../../../api/document');
    const root = `${extent}/law`;
    // A range over the holder's laws root, as the Compact's index reads its own.
    const docs = (await DocumentApi.list(root))
      .filter((d) => d.getKind() === this.kind && d.getPath().startsWith(`${root}/`))
      .sort((a, b) => a.getPath().localeCompare(b.getPath()));
    const out: NormClause[] = [];
    // Two clauses at one place on one subject: said once, the first stands.
    const stated = new Map<string, NormClause>();
    for (const doc of docs) {
      let norms: readonly NormClause[];
      try {
        norms = this.remember(doc.getPath(), this.parse(doc.getData(), doc.getPath())).getNorms();
      } catch (err) {
        // A malformed house rule is said where its author reads (`errors`), and skipped.
        const { DiagnosticApi } = await import('../../../api/diagnostics');
        await DiagnosticApi.record({
          path: doc.getPath(),
          severity: 'error',
          message: `LawCatalogue: ${(err as Error).message} — its house rules expect nothing until it is fixed`,
        });
        continue;
      }
      for (const clause of norms) {
        const stands: string[] = [];
        for (const subject of await this.understood(clause, doc.getPath())) {
          const first = stated.get(`${subject} ${clause.getAt()}`);
          if (first === undefined) {
            stated.set(`${subject} ${clause.getAt()}`, clause);
            stands.push(subject);
            continue;
          }
          await this.diagnose(
            doc.getPath(),
            `${subject} at ${clause.getAt()} is stated by ${first.getCitation()} and again by ${clause.getCitation()}; ${first.getCitation()} stands`,
          );
        }
        if (stands.length > 0) out.push(clause.only(stands));
      }
    }
    return out;
  }

  /**
   * The subjects of `clause` that somebody can judge, their values read by
   * their own declarations. One nobody declares (a pack this server does not
   * ship, a word misspelled) and a value its judge cannot read are each said
   * in `errors` and count for nothing; the rest of the house rules stand.
   */
  private async understood(clause: NormClause, path: string): Promise<string[]> {
    const out: string[] = [];
    if (clause.getSubjects().length === 0) {
      await this.findSubjects();
      await this.diagnose(path, `law ${clause.getCitation()}: norm states none of ${this.subjectWords}`);
    }
    for (const key of clause.getSubjects()) {
      const subject = await this.subjectOf(key);
      if (subject === null) {
        await this.diagnose(
          path,
          `law ${clause.getCitation()}: norm: '${key}' is not a dimension a house rule sets (${this.subjectWords}, at) — nothing is expected of it`,
        );
      } else if ((await subject.read(clause.getStated(key))) === undefined) {
        await this.diagnose(path, `law ${clause.getCitation()}: norm ${key} ${subject.getLegal()} — it says nothing of ${key} until it is fixed`);
      } else {
        out.push(key);
      }
    }
    return out;
  }

  /**
   * The subject `key` names, or null when nobody declares it. ⭐ Found where
   * it is declared — the kernel's source and every discovered pack's — never
   * by what happens to have loaded. A word nobody declares stays unknown until
   * the source changes: a pack that arrives later brings its subjects, and a
   * law written again reads nothing it has read.
   */
  private async subjectOf(key: string): Promise<NormSubject<unknown> | null> {
    if (!this.subjects.has(key)) await this.findSubjects();
    return this.subjects.get(key) ?? null;
  }

  /** A pack was installed: the next word not known is looked for in the source again. */
  public forgetSubjects(): void {
    this.subjectsRead = null;
  }

  /** {@link subjects}, as the source declares them now: read once, and again only when it has changed. */
  private findSubjects(): Promise<void> {
    const source = [HotReloadApi.generation(), ...ModuleApi.packSources().map((p) => p.dir)].join();
    if (this.subjectsRead?.source !== source) {
      const read = { source, done: this.readSubjects() };
      this.subjectsRead = read;
      read.done.catch(() => {
        // @quiet the asker awaiting it sees the failure; this only forgets it.
        if (this.subjectsRead === read) this.subjectsRead = null;
      });
    }
    return this.subjectsRead!.done;
  }

  /** Read the declared subjects off the source, the first in path order standing for a word declared twice. */
  private async readSubjects(): Promise<void> {
    const found = new Map<string, NormSubject<unknown>>();
    for (const { value, module } of await SourceTreeApi.declared<NormSubject<unknown>>(NormSubject)) {
      if (!found.has(value.getKey())) found.set(value.getKey(), value);
      else await this.diagnose(module, `the house-rule subject '${value.getKey()}' is declared twice; the first in path order stands`);
    }
    this.subjects = found;
    this.subjectWords = [...found.keys()].sort().join(', ');
  }

  /**
   * Forget what was read (the go-live of a law's write): the house rules'
   * norms always, and the Compact's index unless every path named lies
   * outside its root — a holder's house rules never move it (P29), and the
   * Compact's own writes go live through `AppApi.projectLaw`.
   */
  public override forget(paths?: readonly string[]): void {
    if (paths === undefined || paths.some((p) => p.startsWith(`${COMPACT_LAWS}/`))) this.built = null;
    this.houseNorms = new Map();
    super.forget(paths);
  }

  /**
   * Read a law document into a {@link Law}, refusing a malformed provision
   * by its citation. Every typed block is checked here: `parameter`,
   * `award`, `trope`, `counting`, `weight`, `norm`.
   */
  public parse(data: Record<string, unknown>, path: string): Law {
    const leaf = path.slice(path.lastIndexOf('/') + 1);
    const title = typeof data.title === 'string' ? data.title.trim() : '';
    if (title === '') throw new Error(`law ${path}: no title`);
    const status = typeof data.status === 'string' ? data.status : '';
    const version = typeof data.version === 'string' ? data.version : '';
    const inForce = !NOT_IN_FORCE.has(status);
    const parameters: LawParameter[] = [];
    const awards: AwardClause[] = [];
    const schedule: ScheduleEntry[] = [];
    const methods: CountingMethod[] = [];
    const weights: ClauseWeight[] = [];
    const norms: NormClause[] = [];
    const articles = Array.isArray(data.articles) ? (data.articles as unknown[]) : [];
    for (const article of articles) {
      const provisions = (article as { provisions?: unknown })?.provisions;
      if (!Array.isArray(provisions)) continue;
      for (const raw of provisions as unknown[]) {
        const p = (raw ?? {}) as Record<string, unknown>;
        const id = p.id === undefined || p.id === null ? '' : String(p.id);
        if (id === '') throw new Error(`law ${path}: a provision has no id`);
        const text = typeof p.text === 'string' ? p.text.trim() : '';
        const ref: ProvisionRef = { citation: `${leaf}/${id}`, provision: id, title, version, text };
        const bad = (why: string): never => {
          throw new Error(`law ${ref.citation}: ${why}`);
        };
        // A provision sets, pays or schedules only while in force: not a
        // model or repealed instrument, not a repealed provision, not one
        // whose code does not exist yet.
        const live = inForce && p.repealed === undefined && !String(p.state ?? '').startsWith('uncodified');
        if (p.parameter !== undefined) {
          const params = this.parametersOf(p.parameter, ref, bad);
          if (live) parameters.push(...params);
        }
        if (p.award !== undefined) {
          const list = Array.isArray(p.award) ? (p.award as unknown[]) : [p.award];
          const clauses = list.map((a) => this.awardOf(a, ref, bad));
          if (live) awards.push(...clauses);
        }
        if (p.trope !== undefined) {
          const entry = this.entryOf(p.trope, ref, bad);
          if (live) schedule.push(entry);
        }
        if (p.counting !== undefined) {
          const method = this.methodOf(p.counting, ref, bad);
          if (live) methods.push(method);
        }
        if (p.weight !== undefined) {
          if (typeof p.weight !== 'number' || !(p.weight > 0)) bad('weight must be a number above 0');
          if (live) weights.push({ citation: ref.citation, weight: p.weight as number });
        }
        if (p.norm !== undefined) {
          const clause = this.normOf(p.norm, p.enforcement, data.enactment, path, ref, bad);
          if (live) norms.push(clause);
        }
      }
    }
    return new Law(path, title, status, version, parameters, awards, schedule, methods, weights, this.linesOf(articles), norms);
  }

  /**
   * The law as it reads (cms D21): each article, then its provisions — and
   * a provision's own nested provisions under it — in the document's order.
   * A repealed provision keeps its number and carries no text.
   */
  private linesOf(raw: readonly unknown[]): LawLine[] {
    return raw.map((entry) => {
      const r = (entry ?? {}) as Record<string, unknown>;
      // An article with no number reads as its heading alone; a provision
      // with none was already refused above, by its law.
      const id = r.id === undefined || r.id === null ? '' : String(r.id);
      const repealed = r.repealed !== undefined;
      const title = typeof r.title === 'string' ? r.title.trim() : '';
      return {
        id,
        ...(title ? { title } : {}),
        text: repealed || typeof r.text !== 'string' ? '' : r.text.trim(),
        repealed,
        provisions: Array.isArray(r.provisions) ? this.linesOf(r.provisions as unknown[]) : [],
      };
    });
  }

  /* ─────────────────────────── the typed blocks ─────────────────────────── */

  /**
   * `parameter: { key, value, setBy?, range?, local? }` — scalar, or parallel
   * arrays of keys and values. `local` (paths D13) is one bound for every key,
   * or — with parallel keys — one per key (`null` where a key is the realm's
   * alone); `local: range` needs the key's `range`.
   */
  private parametersOf(raw: unknown, ref: ProvisionRef, bad: (why: string) => never): LawParameter[] {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) bad('parameter must be a map');
    const { key, value, setBy, range, local } = raw as Record<string, unknown>;
    if (setBy !== undefined && (typeof setBy !== 'string' || setBy.trim() === '')) bad('setBy must name a seat');
    const keys = Array.isArray(key) ? (key as unknown[]) : [key];
    const values = Array.isArray(key) ? value : [value];
    if (!Array.isArray(values) || values.length !== keys.length) bad('parameter keys and values must pair up');
    // One range, or — with parallel keys — one range per key: two numbers,
    // low then high, or the two ends of an ordered vocabulary
    // (`[close, far]`).
    const pair = (r: unknown): LawRange => {
      const ends: unknown[] = Array.isArray(r) && r.length === 2 ? r : [];
      const [low, high] = ends;
      if (typeof low === 'number' && typeof high === 'number' && low <= high) return [low, high];
      if (typeof low === 'string' && typeof high === 'string' && low !== '' && high !== '') return [low, high];
      return bad('range must be [low, high], or one [low, high] per key');
    };
    const perKey =
      Array.isArray(key) && Array.isArray(range) && range.some((r) => r === null || Array.isArray(r));
    if (perKey && (range as unknown[]).length !== keys.length) bad('range must give one [low, high] per key');
    // A key whose range is `null` is a dial with no range.
    const boundsOf = (i: number): LawRange | null => {
      if (range === undefined) return null;
      const r = perKey ? (range as unknown[])[i] : range;
      return r === null ? null : pair(r);
    };
    const localPerKey = Array.isArray(key) && Array.isArray(local);
    if (localPerKey && (local as unknown[]).length !== keys.length) bad('local must give one bound per key');
    if (!Array.isArray(key) && Array.isArray(local)) bad('local must be one of tighten-only, range, free');
    // A key whose bound is `null` (or absent) has the realm's value alone.
    const localOf = (i: number): LawLocal | null => {
      const l = localPerKey ? (local as unknown[])[i] : local;
      if (l === undefined || l === null) return null;
      if (typeof l !== 'string' || !(LAW_LOCALS as readonly string[]).includes(l)) {
        return bad(`local must be one of ${LAW_LOCALS.join(', ')}`);
      }
      return l as LawLocal;
    };
    const out: LawParameter[] = [];
    keys.forEach((k, i) => {
      if (typeof k !== 'string' || !SETTING_KEY.test(k)) bad(`parameter key '${String(k)}' is not a settings key`);
      const v = (values as unknown[])[i];
      // A value the law leaves open sets nothing.
      if (v === null || v === undefined) return;
      const bound = localOf(i);
      const bounds = boundsOf(i);
      if (bound === 'range' && bounds === null) bad(`local: range needs a range for '${String(k)}'`);
      out.push(new LawParameter(k as string, v, this.settingOf(v), ref, (setBy as string | undefined)?.trim() ?? null, bounds, bound));
    });
    return out;
  }

  /** The value as the settings row holds it. */
  private settingOf(v: unknown): string {
    if (typeof v === 'number' || typeof v === 'boolean') return String(v);
    if (typeof v === 'string') {
      const m = QUANTITY.exec(v.trim());
      return m ? String(Number(m[1])) : v;
    }
    return JSON.stringify(v);
  }

  /** `award: { trigger, chamber, amount?, cap?, once?, fades?, at?, place?, bodies?, pledgedBy?, ceiling? }`. */
  private awardOf(raw: unknown, ref: ProvisionRef, bad: (why: string) => never): AwardClause {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) bad('award must be a map');
    const a = raw as Record<string, unknown>;
    if (typeof a.trigger !== 'string' || !SLUG.test(a.trigger)) bad('award needs a trigger (a slug)');
    if (typeof a.chamber !== 'string' || !AWARD_CHAMBERS.has(a.chamber)) bad('award chamber is play or make');
    const amount = this.amountOf(a.amount, 'amount', bad);
    const cap = this.amountOf(a.cap, 'cap', bad);
    const ceiling = this.amountOf(a.ceiling, 'ceiling', bad);
    if (a.once !== undefined && typeof a.once !== 'boolean') bad('once is true or false');
    if (a.fades !== undefined && typeof a.fades !== 'boolean') bad('fades is true or false');
    if (a.at !== undefined && (typeof a.at !== 'string' || !a.at.startsWith('/'))) bad('at must be an absolute path');
    if (a.place !== undefined && (typeof a.place !== 'string' || a.place.trim() === '')) bad('place must be a name');
    const bodies = a.bodies ?? [];
    if (!Array.isArray(bodies) || !bodies.every((b) => typeof b === 'string' && b.startsWith('/'))) {
      bad('bodies must list absolute paths');
    }
    if (a.pledgedBy !== undefined && (typeof a.pledgedBy !== 'string' || !a.pledgedBy.startsWith('/'))) {
      bad('pledgedBy must be an absolute path');
    }
    return new AwardClause(
      ref,
      a.trigger as string,
      a.chamber as string,
      amount,
      cap,
      a.once === true,
      a.fades !== false,
      (a.at as string | undefined) ?? null,
      (a.place as string | undefined)?.trim() ?? null,
      bodies as string[],
      (a.pledgedBy as string | undefined) ?? null,
      ceiling,
    );
  }

  /** `trope: { key, roster, role, pays, amount, cap?, debt?, version? }`. */
  private entryOf(raw: unknown, ref: ProvisionRef, bad: (why: string) => never): ScheduleEntry {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) bad('trope must be a map');
    const t = raw as Record<string, unknown>;
    for (const f of ['key', 'roster', 'role'] as const) {
      if (typeof t[f] !== 'string' || !SLUG.test(t[f] as string)) bad(`trope ${f} must be a slug`);
    }
    if (!TROPE_PAYS.includes(t.pays as TropePays)) bad(`trope pays is one of ${TROPE_PAYS.join(' · ')}`);
    const amount = this.amountOf(t.amount, 'amount', bad);
    if (amount === null) bad('trope needs an amount');
    if (t.debt !== undefined && typeof t.debt !== 'boolean') bad('debt is true or false');
    if (t.version !== undefined && (typeof t.version !== 'string' || t.version.trim() === '')) bad('version must name a digest');
    return new ScheduleEntry(
      ref,
      t.key as string,
      t.roster as string,
      t.role as string,
      t.pays as TropePays,
      amount as number,
      this.amountOf(t.cap, 'cap', bad),
      t.debt === true,
      (t.version as string | undefined) ?? null,
    );
  }

  /** `counting: { kind, headFloor?, delegationCap? }` — the keys name settings the law sets. */
  private methodOf(raw: unknown, ref: ProvisionRef, bad: (why: string) => never): CountingMethod {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) bad('counting must be a map');
    const c = raw as Record<string, unknown>;
    if (!COUNTING_KINDS.includes(c.kind as CountingKind)) bad(`counting kind is one of ${COUNTING_KINDS.join(' · ')}`);
    for (const f of ['headFloor', 'delegationCap'] as const) {
      if (c[f] !== undefined && (typeof c[f] !== 'string' || !SETTING_KEY.test(c[f] as string))) bad(`${f} must name a settings key`);
    }
    if (c.kind === 'double-majority' && c.headFloor === undefined) bad('the double majority needs a headFloor');
    return new CountingMethod(
      ref,
      c.kind as CountingKind,
      (c.headFloor as string | undefined) ?? null,
      (c.delegationCap as string | undefined) ?? null,
    );
  }

  /**
   * `norm: { <subject>: <value>, …, at? }` (sanitation D143) — only on a
   * provision whose `enforcement` is `norm` (an expectation, never a wall),
   * of a proprietary instrument (house rules), and never reaching past the
   * holder's extent (house-rules-act/1.2): the path before `/law/`. `at`
   * omitted is the whole extent. What a subject is, and what may be written
   * under it, is its judge's and is asked as the house rules are read
   * ({@link understood}).
   */
  private normOf(
    raw: unknown,
    enforcement: unknown,
    enactment: unknown,
    path: string,
    ref: ProvisionRef,
    bad: (why: string) => never,
  ): NormClause {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) bad('norm must be a map');
    const { at: where, ...states } = raw as Record<string, unknown>;
    if (enforcement !== 'norm') bad('a norm is stated with enforcement: norm');
    if ((enactment as { process?: unknown } | null)?.process !== 'proprietary') bad('a norm is a house rule: enactment.process must be proprietary');
    const cut = path.indexOf('/law/');
    if (cut <= 0) bad('a norm stands in house rules at <extent>/law/');
    const extent = path.slice(0, cut);
    if (where !== undefined && (typeof where !== 'string' || !where.startsWith('/'))) bad('norm at must be an absolute path');
    const at = (where as string | undefined) ?? extent;
    if (at !== extent && !at.startsWith(`${extent}/`)) bad(`norm at ${at} reaches past the holder's extent ${extent}`);
    return new NormClause(ref, states, at);
  }

  /** A non-negative number, or null when absent. */
  private amountOf(v: unknown, field: string, bad: (why: string) => never): number | null {
    if (v === undefined) return null;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) bad(`${field} must be a number, 0 or more`);
    return v as number;
  }

  /* ─────────────────────────── the index ─────────────────────────── */

  /** The Compact's index — built on first use, kept until the law is written. */
  private index(): Promise<LawIndex> {
    if (this.built === null) {
      const build = this.build();
      this.built = build;
      // A failed build is not kept: the next read tries again.
      build.catch(() => {
        // @quiet the reader awaiting `build` sees the failure; this only forgets it.
        if (this.built === build) this.built = null;
      });
    }
    return this.built;
  }

  private async build(): Promise<LawIndex> {
    const { DocumentApi } = await import('../../../api/document');
    // A range over the laws root (the path index), never a `{ kind }` scan:
    // the law is public, and only the Compact's root is read (P29).
    const docs = (await DocumentApi.list(COMPACT_LAWS))
      .filter((d) => d.getKind() === this.kind && typeof d.getPath() === 'string' && d.getPath().startsWith(`${COMPACT_LAWS}/`))
      .sort((a, b) => a.getPath().localeCompare(b.getPath()));
    const out: LawIndex = { parameters: new Map(), awards: [], schedule: [], methods: new Map(), weights: new Map(), titles: new Map(), laws: [] };
    for (const doc of docs) {
      let law: Law;
      try {
        law = this.remember(doc.getPath(), this.parse(doc.getData(), doc.getPath()));
      } catch (err) {
        // A malformed law is said where its author reads (`errors`), and skipped.
        const { DiagnosticApi } = await import('../../../api/diagnostics');
        await DiagnosticApi.record({
          path: doc.getPath(),
          severity: 'error',
          message: `LawCatalogue: ${(err as Error).message} — this law sets, pays and schedules nothing until it is fixed`,
        });
        continue;
      }
      out.titles.set(law.getLeaf(), law.getTitle());
      out.laws.push(law);
      for (const p of law.getParameters()) {
        const first = out.parameters.get(p.getKey());
        if (first) {
          await this.diagnose(law.getPath(), `${p.getKey()} is set by ${first.getCitation()} and again by ${p.getCitation()}; ${first.getCitation()} stands`);
          continue;
        }
        out.parameters.set(p.getKey(), p);
      }
      out.awards.push(...law.getAwards());
      out.schedule.push(...law.getSchedule());
      for (const m of law.getMethods()) out.methods.set(m.getCitation(), m);
      for (const w of law.getWeights()) out.weights.set(w.citation, w.weight);
    }
    return out;
  }

  /** One diagnostic, where an author reads them (`errors`). */
  private async diagnose(path: string, message: string): Promise<void> {
    try {
      const { DiagnosticApi } = await import('../../../api/diagnostics');
      await DiagnosticApi.record({ path, severity: 'error', message: `LawCatalogue: ${message}` });
    } catch (err) {
      // @quiet no diagnostics store (a unit world): the console carries it.
      console.error(`LawCatalogue: ${message}`, err);
    }
  }
}
