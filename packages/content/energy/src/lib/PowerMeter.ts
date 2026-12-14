/**
 * PowerMeter — ⭐⭐ **one premises' book** (power-utility S7, D8, D9).
 *
 * What a premises' appliances posted (their draws, by the place they stand
 * in and the line they are — a line is the appliance's template path, so
 * three of one lamp row are one line), and what that came to: today's kWh,
 * cost, shed kWh and credit per line. Plus what the holder has posted —
 * the order and the enrollment, kept with the holder key they were posted
 * for and cleared when the title changes hands (D18) — what dispatch last
 * shed of it and the ring of shed intervals (D10), and `lastS`, the game
 * second the book is true as of.
 *
 * ⭐ **An appliance posts; the meter integrates; no sweep.** Before any
 * change the book {@link accrue}s `[lastS, now]` at the draws, the rate and
 * the state that HELD, then takes the change. So a rate that moves at noon
 * prices the morning at the morning's rate, and nothing ever samples.
 *
 * Load is the posted draws capped by the premises' posture: `min(Σ draw,
 * ceiling)` (D6). A book over its ceiling scales every line down alike.
 *
 * A value class. Its persisted form is plain data ({@link toData}; a
 * `new PowerMeter(data)` takes it back), filed by `PowerLedger` as one
 * `power-ledger` document per premises.
 */

import { PostureCap } from './PostureCap';

/** One posted draw: the appliances of one line standing in one place. */
export interface MeterEntry {
  /** The place they stand in (its template path). */
  place: string;
  /** The line — the appliances' template path. */
  line: string;
  /** What they are called, as posted. */
  label: string;
  /** How many of that line stand in that place. */
  count: number;
  /** Watts they draw together, as posted. */
  drawW: number;
}

/** A line's day so far. */
export interface MeterLineDay {
  kWh: number;
  /** Zorkmids, unrounded — money is made once, at the bill line. */
  cost: number;
  /** kWh it was asking for while shed. */
  shedKWh: number;
  /** Zorkmids credited for being shed (the demand-response credit). */
  credit: number;
  /** kWh of {@link shedKWh} shed by demand response — what {@link credit} is for. */
  creditKWh: number;
  /**
   * kWh of {@link kWh} drawn while nothing priced them — on the premises'
   * own source, a backup included (S11): counted, never billed.
   */
  unpricedKWh: number;
}

/** A stretch the premises (or one line of it) was shed. */
export interface ShedInterval {
  fromS: number;
  toS: number;
  /** The line shed, or `null` for the whole premises. */
  line: string | null;
}

/** What a line is called, and the words that name it in an order. */
export interface LineName {
  /** One of them — `the shop light`. */
  one: string;
  /** Several — `the shop lights`. */
  many: string;
  /** The words a holder may name it by (its keywords and its name's words). */
  words: string[];
  /**
   * ⭐ Plural whatever the count — a place's own lights are *the lights* in
   * one room as in three (W10). Absent: plural when more than one stands.
   */
  plural?: true;
}

/** What changed when dispatch's shed state was applied — who is told what. */
export interface ShedChange {
  /** Lines newly shed (the premises is not shed whole). */
  shed: string[];
  /** Lines restored (the premises is not shed whole). */
  restored: string[];
  /** The premises went dark whole. */
  wentDark: boolean;
  /** The premises came back whole. */
  cameBack: boolean;
}

/** The book as plain data — the `power-ledger` document's body. */
export interface PowerMeterData {
  extent: string;
  /** The feeder node metering it (`''` for none). */
  feeder: string;
  /** Its own power source's template path — alone or a backup (S11); `''` for none. */
  source: string;
  /** The premises' posture — the class it sheds in. */
  band: string;
  /** The premises' posture ceiling, W. */
  ceilingW: number;
  /** The holder the order and enrollment were posted for. */
  holderKey: string;
  /** The holder's posted order — line keys, first to go first. */
  order: string[];
  /** Enrolled in the utility's demand response. */
  enrolled: boolean;
  /** The utility serving it (its row's path), as dispatch last said; `''` for none. */
  utility: string;
  /** What each line is called, as last posted. */
  names: Record<string, LineName>;
  /** When each shed now in force began — by line, `*` for the whole premises. */
  shedSince: Record<string, number>;
  entries: MeterEntry[];
  /** Today, by line. */
  today: Record<string, MeterLineDay>;
  /** Bounded ring of shed intervals. */
  shed: ShedInterval[];
  /** Lines shed right now. */
  shedLines: string[];
  /** Shed whole right now. */
  shedWhole: boolean;
  /** Is a live line reaching it right now (no cut, some supply)? */
  live: boolean;
  /** The rate that holds now, zorkmids a kWh (`null`: nobody prices it). */
  rate: number | null;
  /** Game second the book is true as of. */
  lastS: number;
  /**
   * ⭐ A street's book (S14): the path of the locality whose lighting
   * service the street is — its treasury pays across a pen. `''` for a
   * premises.
   */
  locality: string;
  /** A street's place in its town's lighting order, lowest first (`null` for a premises). */
  seniority: number | null;
  /**
   * ⭐ Days past midnight not yet settled, oldest first (the /finalize
   * audit, finding 8): a clock jump across midnight closes each day at its
   * own midnight, so a day's kWh are that day's. `posting` is the real-ms
   * write-ahead mark a settle files BEFORE it moves money for the day
   * (finding 5) — a day found still marked was interrupted mid-post.
   */
  closed: ClosedDay[];
}

/** A day closed at its midnight, awaiting its settle. */
export interface ClosedDay {
  /** The game day (`floor(s / 86 400)`) it covers. */
  day: number;
  figures: MeterDay;
  /** Real ms a settle began moving money for it; absent until then. */
  posting?: number;
}

/** What a settled day came to — the figures the bill is made from. */
export interface MeterDay {
  /** kWh drawn and billed — what a priced line drew (not what its own source carried). */
  kWh: number;
  /** Zorkmids, unrounded — the bill rounds once. */
  cost: number;
  /** kWh its posted loads were asked for while shed by demand response. */
  shedKWh: number;
  /** Zorkmids credited for them, unrounded. */
  credit: number;
}

/** How many shed intervals a book keeps. */
const SHED_RING_CAP = 64;

/** Joules in a kWh. */
const J_PER_KWH = 3_600_000;

/** Game seconds in a day. */
const DAY_S = 86_400;

/** The `shedSince` key for the whole premises. */
const WHOLE = '*';

export class PowerMeter {
  private data: PowerMeterData;

  constructor(data: Partial<PowerMeterData> & { extent: string }) {
    this.data = {
      extent: data.extent,
      feeder: typeof data.feeder === 'string' ? data.feeder : '',
      source: typeof data.source === 'string' ? data.source : '',
      band: typeof data.band === 'string' ? data.band : '',
      ceilingW: PowerMeter.finiteOr(data.ceilingW, 0),
      holderKey: typeof data.holderKey === 'string' ? data.holderKey : '',
      order: Array.isArray(data.order) ? data.order.filter((x) => typeof x === 'string') : [],
      enrolled: data.enrolled === true,
      utility: typeof data.utility === 'string' ? data.utility : '',
      names: PowerMeter.namesOf(data.names),
      shedSince: PowerMeter.sinceOf(data.shedSince),
      entries: Array.isArray(data.entries) ? data.entries.map(PowerMeter.entryOf).filter(PowerMeter.isEntry) : [],
      today: PowerMeter.dayOf(data.today),
      shed: Array.isArray(data.shed) ? data.shed.filter(PowerMeter.isInterval).map((x) => ({ ...x })) : [],
      shedLines: Array.isArray(data.shedLines) ? data.shedLines.filter((x) => typeof x === 'string') : [],
      shedWhole: data.shedWhole === true,
      live: data.live === true,
      rate: typeof data.rate === 'number' && Number.isFinite(data.rate) ? data.rate : null,
      lastS: PowerMeter.finiteOr(data.lastS, 0),
      locality: typeof data.locality === 'string' ? data.locality : '',
      seniority:
        typeof data.seniority === 'number' && Number.isFinite(data.seniority) ? data.seniority : null,
      closed: Array.isArray(data.closed) ? data.closed.map(PowerMeter.closedOf).filter(PowerMeter.isClosed) : [],
    };
  }

  /** The premises extent. */
  extent(): string {
    return this.data.extent;
  }

  /** The feeder node metering it. */
  feeder(): string {
    return this.data.feeder;
  }

  /** Its own power source's path (alone or a backup), or `''`. */
  source(): string {
    return this.data.source;
  }

  /** Cite its own power source (S11) — the claim's `powerSource`, `''` for none. */
  setSource(path: string): void {
    this.data.source = typeof path === 'string' ? path : '';
  }

  /** The posture ceiling, W. */
  ceilingW(): number {
    return this.data.ceilingW;
  }

  /** The rate that holds now. */
  rate(): number | null {
    return this.data.rate;
  }

  /** Game second the book is true as of. */
  lastS(): number {
    return this.data.lastS;
  }

  /** Is a live line reaching it? */
  isLive(): boolean {
    return this.data.live;
  }

  /** Every posted draw. */
  entries(): readonly MeterEntry[] {
    return this.data.entries;
  }

  /** Watts asked — the posted draws, capped by the posture (D6). */
  loadW(): number {
    let sum = 0;
    for (const e of this.data.entries) sum += e.drawW;
    return Math.min(sum, this.data.ceilingW);
  }

  /** Today's figures for `line` (zeros if it has drawn nothing). */
  lineToday(line: string): MeterLineDay {
    return { ...(this.data.today[line] ?? PowerMeter.zeroDay()) };
  }

  /** Every line with figures today. */
  linesToday(): string[] {
    return Object.keys(this.data.today);
  }

  /**
   * ⭐ Integrate `[lastS, nowS]` at the draws, rate and state that held,
   * and move `lastS` to `nowS`. A live premises adds kWh and cost per line
   * (a shed line adds shed kWh instead); a dead one draws nothing. A clock
   * that runs backward integrates nothing and does not move the book back.
   */
  accrue(nowS: number): void {
    if (!Number.isFinite(nowS)) return;
    // ⭐ Split at every midnight crossed: each day's kWh close as that day's.
    if (this.data.lastS > 0) {
      for (let midnight = (Math.floor(this.data.lastS / DAY_S) + 1) * DAY_S; midnight <= nowS; midnight += DAY_S) {
        this.accrueSpan(midnight);
        this.closeDayAt(midnight / DAY_S - 1);
      }
    }
    this.accrueSpan(nowS);
  }

  /** Integrate `[lastS, nowS]` within one day. */
  private accrueSpan(nowS: number): void {
    const dt = nowS - this.data.lastS;
    if (!(dt > 0)) {
      if (this.data.lastS === 0) this.data.lastS = nowS;
      return;
    }
    if (this.data.lastS === 0) {
      // A book that has never been true as of anything starts here.
      this.data.lastS = nowS;
      return;
    }
    this.data.lastS = nowS;
    if (!this.data.live) return;
    // ⭐ One capping rule with dispatch (PostureCap): unshed lines draw,
    // scaled alike under the posture; a shed line is counted — and credited
    // — for the relief its shedding actually gave.
    const cap = this.cap();
    const rate = this.data.rate ?? 0;
    for (const line of this.lineKeys()) {
      const kWh = ((this.isShed(line) ? cap.reliefW(line) : cap.lineW(line)) * dt) / J_PER_KWH;
      if (!(kWh > 0)) continue;
      const day = this.data.today[line] ?? (this.data.today[line] = PowerMeter.zeroDay());
      if (this.data.shedWhole) {
        day.shedKWh += kWh;
      } else if (this.data.shedLines.includes(line)) {
        day.shedKWh += kWh;
        // ⭐ Shed by demand response (only an enrolled premises' posted
        // loads are shed singly): credited at the rate in force now. A
        // premises' own source sheds its own order, and nobody credits it.
        if (this.data.rate !== null) {
          day.creditKWh += kWh;
          day.credit += kWh * rate;
        }
      } else {
        day.kWh += kWh;
        day.cost += kWh * rate;
        // ⭐ Drawn on its own source (S11): counted, never priced.
        if (this.data.rate === null) day.unpricedKWh += kWh;
      }
    }
  }

  /**
   * Replace every entry for `place` with `entries` (the place's grid
   * appliances, re-read), accruing first so the old draws price the time
   * they held (D9).
   */
  post(place: string, entries: readonly Omit<MeterEntry, 'place'>[], nowS: number): void {
    this.accrue(nowS);
    this.data.entries = [
      ...this.data.entries.filter((e) => e.place !== place),
      ...entries
        .filter((e) => Number.isFinite(e.drawW) && e.count > 0)
        .map((e) => ({ ...e, place, drawW: Math.max(0, e.drawW) })),
    ];
  }

  /** The places with posted draws. */
  places(): string[] {
    return [...new Set(this.data.entries.map((e) => e.place))];
  }

  /** Re-point the meter's citation (accrues first: the ceiling may move). */
  cite(feeder: string, ceilingW: number, nowS: number, band?: string): void {
    this.accrue(nowS);
    this.data.feeder = feeder;
    this.data.ceilingW = PowerMeter.finiteOr(ceilingW, 0);
    if (band !== undefined) this.data.band = band;
  }

  /** The premises' posture — the class it sheds in. */
  band(): string {
    return this.data.band;
  }

  /** Name the lines just posted (what each is called, and its words). */
  nameLines(names: Readonly<Record<string, LineName>>): void {
    for (const [line, name] of Object.entries(names)) {
      this.data.names[line] = {
        one: name.one,
        many: name.many,
        words: [...name.words],
        ...(name.plural === true ? { plural: true as const } : {}),
      };
    }
  }

  /** How many of `line` stand in the premises, across its places. */
  countOf(line: string): number {
    let n = 0;
    for (const e of this.data.entries) if (e.line === line) n += e.count;
    return n;
  }

  /** What `line` is called — plural when more than one of it stands. */
  labelOf(line: string): string {
    const name = this.data.names[line];
    if (name === undefined) {
      return this.data.entries.find((e) => e.line === line)?.label ?? line;
    }
    return this.countOf(line) > 1 ? name.many : name.one;
  }

  /** Does `line`'s name take a plural verb — *the lights go out*, *the charger goes out*? */
  isPluralLine(line: string): boolean {
    return this.data.names[line]?.plural === true || this.countOf(line) > 1;
  }

  /** Every line the book knows: posted now, or drawn today. */
  lines(): string[] {
    const out = new Set<string>();
    for (const e of this.data.entries) out.add(e.line);
    for (const line of Object.keys(this.data.today)) out.add(line);
    return [...out];
  }

  /** Watts `line` asks, across its places (uncapped). */
  lineDrawW(line: string): number {
    let w = 0;
    for (const e of this.data.entries) if (e.line === line) w += e.drawW;
    return w;
  }

  /** Each line's posted draw — what dispatch plans a premises' lines over. */
  lineDraws(): Array<{ line: string; drawW: number }> {
    return [...new Set(this.data.entries.map((e) => e.line))].map((line) => ({
      line,
      drawW: this.lineDrawW(line),
    }));
  }

  /**
   * ⭐ Each line as a name a holder's word is matched against (the one
   * naming rule, `GrammarApi.nameAmong`): the keywords its appliances
   * posted, and its name's stem — spaced and hyphenated (`cold room`,
   * `cold-room`). Lines in places that are not loaded are here too.
   */
  nameEntries(): Array<{ value: string; keywords: string[]; title: string }> {
    return this.lines().map((line) => {
      const words = this.data.names[line]?.words ?? [];
      return {
        value: line,
        keywords: [...words, ...words.map((w) => w.split(' ').join('-'))],
        title: this.labelOf(line),
      };
    });
  }

  /** ⭐ Watts it is drawing now: its unshed lines while live, capped by its posture. */
  drawNowW(): number {
    let sum = 0;
    for (const line of new Set(this.data.entries.map((e) => e.line))) sum += this.lineNowW(line);
    return sum;
  }

  /**
   * Watts `line` is drawing now: nothing while the premises is dark or the
   * line shed; otherwise its posted draw, scaled down alike with every
   * UNSHED line when they ask past the posture (D6; PostureCap).
   */
  lineNowW(line: string): number {
    if (!this.data.live || this.isShed(line)) return 0;
    return this.cap().lineW(line);
  }

  /** The lines with posted draws. */
  private lineKeys(): string[] {
    return [...new Set(this.data.entries.map((e) => e.line))];
  }

  /** The posture rule over the posted draws and what is shed now (PostureCap). */
  private cap(): PostureCap {
    const draws = new Map<string, number>();
    for (const line of this.lineKeys()) draws.set(line, this.lineDrawW(line));
    const shed = new Set(this.lineKeys().filter((line) => this.isShed(line)));
    return new PostureCap(draws, shed, this.data.ceilingW);
  }

  // ---------- the holder's: order and enrollment (D18) ----------

  /** The holder the order and enrollment were posted for. */
  holderKey(): string {
    return this.data.holderKey;
  }

  /**
   * ⭐ The premises' title is held by `holderKey` now (D18). Consent is the
   * holder's, so when it has changed hands the order and enrollment clear:
   * a new holder starts with no order, not enrolled. Answers whether they
   * cleared.
   */
  holdFor(holderKey: string): boolean {
    if (this.data.holderKey === holderKey) return false;
    const was = this.data.holderKey;
    this.data.holderKey = holderKey;
    if (was === '') return false;
    const had = this.data.order.length > 0 || this.data.enrolled;
    this.data.order = [];
    this.data.enrolled = false;
    return had;
  }

  /** Read the claim's seeds into a new book (S11): its order and enrollment. */
  seed(order: readonly string[], enrolled: boolean): void {
    this.data.order = [...order];
    this.data.enrolled = enrolled;
  }

  /** The posted order — line keys, first to go first. */
  order(): readonly string[] {
    return this.data.order;
  }

  /**
   * Put `line` at `position` (1 first) in the order, or take it out
   * (`null`). The caller has checked the position; answers the new order.
   */
  placeInOrder(line: string, position: number | null): readonly string[] {
    const rest = this.data.order.filter((l) => l !== line);
    if (position !== null) rest.splice(Math.min(position - 1, rest.length), 0, line);
    this.data.order = rest;
    return this.data.order;
  }

  /** Enrolled in the utility's demand response. */
  isEnrolled(): boolean {
    return this.data.enrolled;
  }

  setEnrolled(enrolled: boolean): void {
    this.data.enrolled = enrolled;
  }

  /** The utility serving it (its row's path), or `''`. */
  utility(): string {
    return this.data.utility;
  }

  setUtility(path: string): void {
    this.data.utility = path;
  }

  // ---------- shedding (D10) ----------

  /** Is `line` off for want of supply — shed itself, or the premises whole? */
  isShed(line: string): boolean {
    return this.data.shedWhole || this.data.shedLines.includes(line);
  }

  /** Is the premises shed whole? */
  isShedWhole(): boolean {
    return this.data.shedWhole;
  }

  /** The lines shed now (not counting a whole-premises shed). */
  shedLinesNow(): readonly string[] {
    return this.data.shedLines;
  }

  /**
   * ⭐ What dispatch decided is shed from `nowS`: these lines, or the whole
   * premises. Accrues first, at what held. A shed that ends joins the ring
   * as an interval (what lets a fridge's envelope warm across it); one
   * that begins is remembered from now. Answers what changed, for the
   * people inside to be told.
   */
  applyShed(lines: readonly string[], whole: boolean, nowS: number): ShedChange {
    this.accrue(nowS);
    const was = new Set(this.data.shedLines);
    const now = new Set(lines);
    const change: ShedChange = {
      shed: [],
      restored: [],
      wentDark: whole && !this.data.shedWhole,
      cameBack: !whole && this.data.shedWhole,
    };
    for (const line of now) {
      if (was.has(line)) continue;
      this.data.shedSince[line] = nowS;
      if (!whole && !this.data.shedWhole) change.shed.push(line);
    }
    for (const line of was) {
      if (now.has(line)) continue;
      this.endShed(line, line, nowS);
      if (!whole && !this.data.shedWhole) change.restored.push(line);
    }
    if (change.wentDark) this.data.shedSince[WHOLE] = nowS;
    if (change.cameBack) this.endShed(WHOLE, null, nowS);
    this.data.shedLines = [...now];
    this.data.shedWhole = whole;
    return change;
  }

  private endShed(key: string, line: string | null, nowS: number): void {
    const from = this.data.shedSince[key];
    delete this.data.shedSince[key];
    if (from !== undefined) this.noteShed({ fromS: from, toS: nowS, line });
  }

  /**
   * Every stretch over `[fromS, toS]` that `line` was off for want of
   * supply — the ring's, and any shed still in force (to `nowS`) — the
   * line's own sheds and the whole premises'.
   */
  shedStretches(line: string, fromS: number, toS: number, nowS: number): Array<[number, number]> {
    const out: Array<[number, number]> = [];
    const add = (a: number, b: number): void => {
      const lo = Math.max(a, fromS);
      const hi = Math.min(b, toS);
      if (hi > lo) out.push([lo, hi]);
    };
    for (const iv of this.data.shed) {
      if (iv.line === null || iv.line === line) add(iv.fromS, iv.toS);
    }
    const lineSince = this.data.shedSince[line];
    if (lineSince !== undefined) add(lineSince, nowS);
    const wholeSince = this.data.shedSince[WHOLE];
    if (wholeSince !== undefined) add(wholeSince, nowS);
    return out;
  }

  /**
   * ⭐ What dispatch decided holds from now: whether a live line reaches the
   * premises and the rate. Accrues first, at what held until now.
   */
  price(live: boolean, rate: number | null, nowS: number): void {
    this.accrue(nowS);
    this.data.live = live;
    this.data.rate = rate !== null && Number.isFinite(rate) ? rate : null;
  }

  /**
   * Record a shed stretch in the bounded ring — what lets a fridge's
   * envelope warm across it after the fact ({@link applyShed} writes it).
   */
  noteShed(interval: ShedInterval): void {
    if (!(interval.toS > interval.fromS)) return;
    this.data.shed.push({ ...interval });
    if (this.data.shed.length > SHED_RING_CAP) this.data.shed.shift();
  }

  /** The shed ring, oldest first. */
  shedIntervals(): readonly ShedInterval[] {
    return this.data.shed;
  }

  // ---------- the settle (D11) ----------

  /**
   * ⭐ Close day `day` at its midnight: what it came to — kWh and cost over
   * every line, and the kWh shed by demand response and their credit — kept
   * on the book until a settle posts it; the next day starts at zero.
   */
  private closeDayAt(day: number): void {
    const out: MeterDay = { kWh: 0, cost: 0, shedKWh: 0, credit: 0 };
    for (const d of Object.values(this.data.today)) {
      out.kWh += d.kWh - d.unpricedKWh;
      out.cost += d.cost;
      out.credit += d.credit;
      out.shedKWh += d.creditKWh;
    }
    this.data.today = {};
    if (out.kWh > 0 || out.cost > 0 || out.credit > 0 || out.shedKWh > 0) {
      this.data.closed.push({ day, figures: out });
    }
  }

  /** The closed days awaiting a settle, oldest first. */
  closedDays(): readonly ClosedDay[] {
    return this.data.closed;
  }

  /** Mark closed day `day` as being posted, from `realMs` (the write-ahead mark). */
  markPosting(day: number, realMs: number): void {
    const c = this.data.closed.find((x) => x.day === day);
    if (c !== undefined) c.posting = realMs;
  }

  /** Drop closed day `day` — posted, or nothing to post. */
  dropClosed(day: number): void {
    this.data.closed = this.data.closed.filter((x) => x.day !== day);
  }

  /**
   * Nothing to keep: no posted draws, nothing drawn today, no order, not
   * enrolled — a book that leaves the roll at the settle (unless the ledger
   * finds money still owed either way on its premises: that is `contracts`',
   * never the book's).
   */
  isIdle(): boolean {
    return (
      this.data.entries.length === 0 &&
      Object.keys(this.data.today).length === 0 &&
      this.data.order.length === 0 &&
      !this.data.enrolled &&
      this.data.closed.length === 0
    );
  }

  /** A street's locality (`''` for a premises). */
  locality(): string {
    return this.data.locality;
  }

  /** A street's place in its town's lighting order (`null` for a premises). */
  seniority(): number | null {
    return this.data.seniority;
  }

  /** Mark the book a street's — its locality and lighting seniority (S14). */
  setStreet(locality: string, seniority: number): void {
    this.data.locality = locality;
    this.data.seniority = Number.isFinite(seniority) ? seniority : null;
  }

  /** The book as plain data — what the ledger files. */
  toData(): PowerMeterData {
    return {
      ...this.data,
      order: [...this.data.order],
      entries: this.data.entries.map((e) => ({ ...e })),
      today: Object.fromEntries(
        Object.entries(this.data.today).map(([k, v]) => [k, { ...v }]),
      ),
      shed: this.data.shed.map((x) => ({ ...x })),
      closed: this.data.closed.map((c) => ({ ...c, figures: { ...c.figures } })),
      shedLines: [...this.data.shedLines],
      names: Object.fromEntries(
        Object.entries(this.data.names).map(([k, v]) => [k, { ...v, words: [...v.words] }]),
      ),
      shedSince: { ...this.data.shedSince },
    };
  }

  // ---------- private helpers (folded in from module scope) ----------

  private static closedOf(raw: unknown): ClosedDay | null {
    if (raw === null || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    const f = (r.figures ?? {}) as Record<string, unknown>;
    if (typeof r.day !== 'number' || !Number.isFinite(r.day)) return null;
    return {
      day: r.day,
      figures: {
        kWh: PowerMeter.finiteOr(f.kWh, 0),
        cost: PowerMeter.finiteOr(f.cost, 0),
        shedKWh: PowerMeter.finiteOr(f.shedKWh, 0),
        credit: PowerMeter.finiteOr(f.credit, 0),
      },
      ...(typeof r.posting === 'number' && Number.isFinite(r.posting) ? { posting: r.posting } : {}),
    };
  }

  private static dayOf(raw: unknown): Record<string, MeterLineDay> {
    const out: Record<string, MeterLineDay> = {};
    if (raw === null || typeof raw !== 'object') return out;
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (v === null || typeof v !== 'object') continue;
      const d = v as Record<string, unknown>;
      out[k] = {
        kWh: PowerMeter.finiteOr(d.kWh, 0),
        cost: PowerMeter.finiteOr(d.cost, 0),
        shedKWh: PowerMeter.finiteOr(d.shedKWh, 0),
        creditKWh: PowerMeter.finiteOr(d.creditKWh, 0),
        credit: PowerMeter.finiteOr(d.credit, 0),
        unpricedKWh: PowerMeter.finiteOr(d.unpricedKWh, 0),
      };
    }
    return out;
  }

  private static entryOf(raw: unknown): MeterEntry | null {
    if (raw === null || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    if (typeof r.place !== 'string' || typeof r.line !== 'string') return null;
    return {
      place: r.place,
      line: r.line,
      label: typeof r.label === 'string' ? r.label : r.line,
      count: PowerMeter.finiteOr(r.count, 1),
      drawW: Math.max(0, PowerMeter.finiteOr(r.drawW, 0)),
    };
  }

  private static finiteOr(v: unknown, d: number): number {
    return typeof v === 'number' && Number.isFinite(v) ? v : d;
  }

  private static isClosed(c: ClosedDay | null): c is ClosedDay {
    return c !== null;
  }

  private static isEntry(e: MeterEntry | null): e is MeterEntry {
    return e !== null;
  }

  private static isInterval(raw: unknown): raw is ShedInterval {
    if (raw === null || typeof raw !== 'object') return false;
    const r = raw as Record<string, unknown>;
    return (
      typeof r.fromS === 'number' &&
      typeof r.toS === 'number' &&
      (r.line === null || typeof r.line === 'string')
    );
  }

  private static namesOf(raw: unknown): Record<string, LineName> {
    const out: Record<string, LineName> = {};
    if (raw === null || typeof raw !== 'object') return out;
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (v === null || typeof v !== 'object') continue;
      const n = v as Record<string, unknown>;
      if (typeof n.one !== 'string') continue;
      out[k] = {
        one: n.one,
        many: typeof n.many === 'string' ? n.many : n.one,
        words: Array.isArray(n.words) ? n.words.filter((w): w is string => typeof w === 'string') : [],
        ...(n.plural === true ? { plural: true as const } : {}),
      };
    }
    return out;
  }

  private static sinceOf(raw: unknown): Record<string, number> {
    const out: Record<string, number> = {};
    if (raw === null || typeof raw !== 'object') return out;
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    }
    return out;
  }

  private static zeroDay(): MeterLineDay {
    return { kWh: 0, cost: 0, shedKWh: 0, credit: 0, creditKWh: 0, unpricedKWh: 0 };
  }
}
