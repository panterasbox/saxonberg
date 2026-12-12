/**
 * CapitalSplit — one platform's split, read from its `capital-split` row
 * (capital-faucet D5): what each product costs, what the platform keeps, and
 * so what of a gift reached the project — dated, so a gift is valued by the
 * entry in effect when it was given and a past line never changes.
 *
 * The row decides how a product is valued; nothing here switches on the
 * platform. A product names exactly one of: `netEach` (what reaches the
 * project per item — bits, a Prime sub), `price` / `prices` (by tier) /
 * `levels` (by membership level) with `kept` (the platform's share), or
 * nothing but `kept`, when the platform sends the amount (a Super Chat).
 *
 * All money is integer cents. `kept` rounds half up and `net = paid − kept`,
 * so a $4.99 tier-1 sub at half is $2.50 kept and $2.49 net — the figures
 * the terms print.
 *
 * Pure: parses data and computes; it renders no words (the `label`, `words`
 * and `held` templates go back to the caller, which renders them).
 */

/** One product's valuation, as the row states it. */
export interface CapitalProduct {
  price?: number;
  prices?: Record<string, number>;
  levels?: Record<string, number>;
  kept?: number;
  netEach?: number;
  label: string;
  words: string;
  held?: string;
}

/** One dated entry of a split. */
export interface CapitalSplitEntry {
  from: string;
  fromMs: number;
  products: Record<string, CapitalProduct>;
}

/** The raw money facts a platform sent with a gift. */
export interface CapitalMoneyFacts {
  /** Items (bits, gift subs, gifted memberships). */
  count?: number;
  /** A sub's tier as the platform names it (`1000`). */
  tier?: string;
  /** A membership's level name. */
  level?: string;
  /** An amount the platform sent, in micros of `currency` (YouTube). */
  amountMicros?: number;
  /** ISO 4217; absent means the product's own price, in US dollars. */
  currency?: string;
}

/** A valued gift. */
export interface CapitalValue {
  ok: true;
  product: string;
  /** The entry's `from`. */
  from: string;
  currency: 'USD';
  paid?: number;
  kept?: number;
  net: number;
  /** The product's templates, for the caller to render. */
  label: string;
  words: string;
  held?: string;
}

/** Why a gift could not be valued in US dollars. */
export type CapitalUnvalued =
  | { ok: false; outcome: 'not-usd'; product: string; currency: string; amount: number; label: string; held?: string }
  | { ok: false; outcome: 'unpriced'; product: string; label?: string; held?: string };

/** Integer cents from a dollar figure. */
function cents(dollars: number): number {
  return Math.round(dollars * 100);
}

/** `x` cents × share, rounded half up. */
function shareOf(paidCents: number, share: number): number {
  return Math.floor(paidCents * share + 0.5 + 1e-9);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function numberRecord(v: unknown, what: string): Record<string, number> | undefined {
  if (v === undefined) return undefined;
  if (!isRecord(v)) throw new Error(`capital-split: ${what} must be a map`);
  const out: Record<string, number> = {};
  for (const [k, n] of Object.entries(v)) {
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) throw new Error(`capital-split: ${what}.${k} must be a price`);
    out[k] = n;
  }
  return out;
}

function optNumber(v: unknown, what: string): number | undefined {
  if (v === undefined) return undefined;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) throw new Error(`capital-split: ${what} must be a non-negative number`);
  return v;
}

export class CapitalSplit {
  public readonly service: string;
  public readonly channel: string;
  private readonly entries: readonly CapitalSplitEntry[];

  /**
   * Read a `capital-split` row's data. A malformed row is a typed throw
   * here (P3) — the caller records the gift `unpriced` and warns.
   * (Construction on the value class — a constructor, not a `parse`
   * static: lint:lib-statics, the floor build's master merge.)
   */
  constructor(data: Record<string, unknown>) {
    const service = data['service'];
    const channel = data['channel'] ?? '';
    const effective = data['effective'];
    if (typeof service !== 'string' || service === '') throw new Error('capital-split: service is required');
    if (typeof channel !== 'string') throw new Error('capital-split: channel must be a string');
    if (!Array.isArray(effective) || effective.length === 0) throw new Error('capital-split: effective needs an entry');
    const entries: CapitalSplitEntry[] = effective.map((raw, i) => {
      if (!isRecord(raw)) throw new Error(`capital-split: effective[${i}] must be a map`);
      const from = raw['from'];
      const fromMs = typeof from === 'string' ? Date.parse(`${from}T00:00:00Z`) : NaN;
      if (typeof from !== 'string' || !Number.isFinite(fromMs)) throw new Error(`capital-split: effective[${i}].from must be a date`);
      if (!isRecord(raw['products'])) throw new Error(`capital-split: effective[${i}].products must be a map`);
      const products: Record<string, CapitalProduct> = {};
      for (const [key, p] of Object.entries(raw['products'])) {
        const at = `effective[${i}].products.${key}`;
        if (!isRecord(p)) throw new Error(`capital-split: ${at} must be a map`);
        if (typeof p['label'] !== 'string' || typeof p['words'] !== 'string') {
          throw new Error(`capital-split: ${at} needs label and words`);
        }
        const product: CapitalProduct = { label: p['label'], words: p['words'] };
        const price = optNumber(p['price'], `${at}.price`);
        const prices = numberRecord(p['prices'], `${at}.prices`);
        const levels = numberRecord(p['levels'], `${at}.levels`);
        const kept = optNumber(p['kept'], `${at}.kept`);
        const netEach = optNumber(p['netEach'], `${at}.netEach`);
        if (kept !== undefined && kept > 1) throw new Error(`capital-split: ${at}.kept is a share (0–1)`);
        if (netEach !== undefined && (price ?? prices ?? levels ?? kept) !== undefined) {
          throw new Error(`capital-split: ${at} names netEach and a price`);
        }
        if (netEach === undefined && kept === undefined) throw new Error(`capital-split: ${at} needs netEach or kept`);
        if (price !== undefined) product.price = price;
        if (prices) product.prices = prices;
        if (levels) product.levels = levels;
        if (kept !== undefined) product.kept = kept;
        if (netEach !== undefined) product.netEach = netEach;
        if (typeof p['held'] === 'string') product.held = p['held'];
        products[key] = product;
      }
      return { from, fromMs, products };
    });
    entries.sort((a, b) => a.fromMs - b.fromMs);
    this.service = service;
    // A handle is case-blind (the relay folds it so): kept folded, compared as is.
    this.channel = channel.trim().toLowerCase();
    this.entries = entries;
  }

  /** The entry in effect at `ms`, or null before the first. */
  at(ms: number): CapitalSplitEntry | null {
    let found: CapitalSplitEntry | null = null;
    for (const e of this.entries) if (e.fromMs <= ms) found = e;
    return found;
  }

  /**
   * Value one gift of `product` given at `ms`: the US-dollar cents that
   * reached the project, or why it was not valued.
   */
  valueOf(product: string, facts: CapitalMoneyFacts, ms: number): CapitalValue | CapitalUnvalued {
    const entry = this.at(ms);
    const p = entry?.products[product];
    if (!entry || !p) return { ok: false, outcome: 'unpriced', product };
    const templates = { label: p.label, ...(p.held !== undefined ? { held: p.held } : {}) };
    const count = Math.max(1, Math.floor(facts.count ?? 1));
    if (facts.currency !== undefined && facts.currency.toUpperCase() !== 'USD') {
      return {
        ok: false,
        outcome: 'not-usd',
        product,
        currency: facts.currency.toUpperCase(),
        amount: Math.round((facts.amountMicros ?? 0) / 10_000),
        ...templates,
      };
    }
    const base = { ok: true as const, product, from: entry.from, currency: 'USD' as const, label: p.label, words: p.words, ...(p.held !== undefined ? { held: p.held } : {}) };
    if (p.netEach !== undefined) return { ...base, net: cents(p.netEach) * count };
    let each: number | undefined;
    if (p.prices && facts.tier !== undefined) each = p.prices[facts.tier];
    else if (p.levels && facts.level !== undefined) each = p.levels[facts.level];
    else if (p.price !== undefined) each = p.price;
    let paid: number;
    if (each !== undefined) paid = cents(each) * count;
    else if (facts.amountMicros !== undefined && !p.prices && !p.levels && p.price === undefined) {
      paid = Math.round(facts.amountMicros / 10_000);
    } else {
      return { ok: false, outcome: 'unpriced', ...templates, product };
    }
    const kept = shareOf(paid, p.kept ?? 0);
    return { ...base, paid, kept, net: paid - kept };
  }
}
