/**
 * BodyCatalogue — serves the `body` documents (bodies plan B3): a body that
 * legislates, one document at its own path (`/compact/legislature`).
 *
 * ⭐ A per-path {@link DocumentCatalogue}, the twin of `SubjectCatalogue`: a
 * body is read on use when named, and forgotten on a write (the store's
 * funnel tells it). Its `parse` is the installer's validator and a save's —
 * a malformed declaration is refused there, never read wrong later (P3).
 *
 * Not persisted itself; seed YAML is `{ class:
 * /platform/idea/catalogue/BodyCatalogue, data: {} }`. Read by the floor's
 * logic (`FloorLogic`), which reads the body it is acting in.
 */

import { DocumentCatalogue } from '../../../lib/document/DocumentCatalogue';
import {
  Body,
  BODY_RULE_KEYS,
  type BodyAttester,
  type BodyExecutive,
  type BodyHouse,
  type BodyRoll,
  type BodyRuleData,
  type BodySeat,
} from '../../../lib/governance/Body';
import { CHAMBER_OF_STOCK, type Stock } from '../../../lib/standing/InfluenceStanding';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';

/** A house's key: lowercase letters — the word a command types, its elections' folder. */
const HOUSE_KEY = /^[a-z]+$/;

/** An office's key, a seat's key: a slug. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The keys a declaration may hold. */
const BODY_KEYS: ReadonlySet<string> = new Set(['name', 'calendarName', 'houses', 'passes', 'rule', 'executive', 'attests', 'laws', 'crawl', 'resultsFeed']);

/** The keys a house may hold. */
const HOUSE_KEYS: ReadonlySet<string> = new Set(['key', 'name', 'short', 'roll', 'counts', 'seat']);

/**
 * A citation of the provision a house counts by (`votes-act/4.1`): a law's
 * leaf, a slash, a provision id. That it names a counting method — and one
 * the roll can count — is asked where the law is read, when the floor reads
 * the body (D35).
 */
const CITATION = /^[a-z0-9]+(?:-[a-z0-9]+)*\/[A-Za-z0-9]+(?:\.[A-Za-z0-9]+)*$/;

export default class BodyCatalogue extends DocumentCatalogue<Body> {
  /**
   * A reference catalogue any circle may read — the roll of bodies, as the
   * roll of offices (owner ruling 2026-12-12, D168).
   */
  static boundaryRole: BoundaryRole = 'commons';

  protected readonly kind = 'body';

  /** Read a body document's data into a {@link Body} — and refuse a malformed one, naming what is wrong. */
  public parse(data: Record<string, unknown>, path: string): Body {
    const bad = (why: string): never => {
      throw new Error(`body ${path}: ${why}`);
    };
    for (const key of Object.keys(data)) if (!BODY_KEYS.has(key)) bad(`unknown key '${key}'`);
    const name = typeof data.name === 'string' ? data.name.trim() : '';
    if (name === '') bad('a name is required');
    if (!Array.isArray(data.houses) || data.houses.length === 0) bad('houses must list at least one house');
    const raw = data.houses as unknown[];
    const houses = raw.map((h, i) => this.house(h, i, raw.length === 1 ? name : null, bad));
    const keys = new Set<string>();
    for (const h of houses) {
      if (keys.has(h.key)) bad(`two houses are keyed '${h.key}'`);
      keys.add(h.key);
    }
    const passes = data.passes;
    if (typeof passes !== 'number' || !Number.isInteger(passes) || passes < 1 || passes > houses.length) {
      bad(`passes must be a whole number from 1 to ${houses.length} (its houses)`);
    }
    const laws = typeof data.laws === 'string' ? data.laws.trim().replace(/\/+$/, '') : '';
    if (!laws.startsWith('/') || laws === '') bad('laws must name the absolute path its laws live under');
    if (data.crawl !== undefined && typeof data.crawl !== 'boolean') bad('crawl is true or false');
    // ⭐ A body speaks only on a feed of its own: one named elsewhere would
    // put its words on somebody else's channel. Asked again at each post.
    const resultsFeed = data.resultsFeed === undefined ? null : typeof data.resultsFeed === 'string' ? data.resultsFeed.trim() : '';
    if (resultsFeed !== null && !resultsFeed.startsWith(`${path}/`)) bad(`resultsFeed must name a channel under the body's own path (${path}/…)`);
    const calendarName = data.calendarName === undefined ? null : typeof data.calendarName === 'string' ? data.calendarName.trim() : '';
    if (calendarName === '') bad('calendarName, when given, is the words its calendar is called by (the Compact)');
    const body = new Body(path, {
      name,
      calendarName,
      houses,
      passes: passes as number,
      rule: this.rule(data.rule, bad),
      executive: this.executive(data.executive, bad),
      attests: this.attester(data.attests, bad),
      laws,
      crawl: data.crawl === true,
      resultsFeed,
    });
    // ⭐⭐ D214 (floor audit #1): the livestream crawl is the realm's, and only
    // the Compact's bodies speak on it — a body anyone writes at a path they
    // hold would otherwise put its own words on every on-air host's crawl.
    if (data.crawl === true && !body.isOfTheCompact()) bad('only a body of the Compact (under /compact) goes to the crawl');
    return body;
  }

  private house(raw: unknown, i: number, bodyName: string | null, bad: (why: string) => never): BodyHouse {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return bad(`house ${i + 1} is not a map`);
    const h = raw as Record<string, unknown>;
    for (const key of Object.keys(h)) if (!HOUSE_KEYS.has(key)) bad(`house ${i + 1}: unknown key '${key}'`);
    const key = typeof h.key === 'string' ? h.key : '';
    if (!HOUSE_KEY.test(key)) bad(`house ${i + 1}: key must be lowercase letters`);
    const where = `house '${key}'`;
    // ⭐ A house that is the whole body is called by the body's own name.
    const name = typeof h.name === 'string' && h.name.trim() !== '' ? h.name.trim() : bodyName;
    const short = typeof h.short === 'string' && h.short.trim() !== '' ? h.short.trim() : bodyName;
    if (name === null || short === null) bad(`${where}: a body of several houses names each (name, short)`);
    const roll = this.roll(h.roll, where, bad);
    // ⭐ D35: every house cites the provision it counts by — no default.
    const counts = typeof h.counts === 'string' ? h.counts.trim() : '';
    if (!CITATION.test(counts)) bad(`${where}: counts must cite the provision it counts by (votes-act/4.4)`);
    return { key, name: name as string, short: short as string, roll, counts, seat: this.seat(h.seat, where, bad) };
  }

  /**
   * A house's roll (D126): exactly one of `{ stock }`, `{ position: <key> }`
   * (a seat of the organization holding the body's path) or `{ group: <path> }`
   * (the group kept at that path, under the body's own). That the holder is of the kind the roll needs is
   * asked where title is known — when the floor reads the body.
   */
  private roll(raw: unknown, where: string, bad: (why: string) => never): BodyRoll {
    const form = `${where}: roll must be one of { stock: ${Object.keys(CHAMBER_OF_STOCK).join(' | ')} }, { position: <seat key> }, { group: <a group path under the body> }`;
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return bad(form);
    const r = raw as Record<string, unknown>;
    if (Object.keys(r).length !== 1) return bad(form);
    if (typeof r.stock === 'string' && r.stock in CHAMBER_OF_STOCK) return { kind: 'stock', stock: r.stock as Stock };
    if (typeof r.position === 'string' && SLUG.test(r.position)) return { kind: 'position', position: r.position };
    if (typeof r.group === 'string' && r.group.startsWith('/')) return { kind: 'group', group: r.group };
    return bad(form);
  }

  /**
   * A house's seat (D129), always kept by the body's election's record
   * (paths D9): `{ office, title }` — the seat IS that office (a Speaker's),
   * its title as a line names it — or `{ title, name }`, named in full.
   */
  private seat(raw: unknown, where: string, bad: (why: string) => never): BodySeat {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return bad(`${where}: seat must be a map`);
    const s = raw as Record<string, unknown>;
    if (typeof s.title !== 'string' || s.title.trim() === '') bad(`${where}: seat.title is what a line calls the seat (Speaker)`);
    const title = (s.title as string).trim();
    if (s.office !== undefined) {
      if (Object.keys(s).some((k) => k !== 'office' && k !== 'title')) bad(`${where}: an office seat is { office, title }`);
      if (typeof s.office !== 'string' || !SLUG.test(s.office)) bad(`${where}: seat.office must be an office key`);
      return { title, name: null, office: s.office as string };
    }
    if (Object.keys(s).some((k) => k !== 'name' && k !== 'title')) bad(`${where}: a seat is { office, title } or { title, name }`);
    if (typeof s.name !== 'string' || s.name.trim() === '') bad(`${where}: a seat the body keeps names itself in full (name)`);
    return { title, name: (s.name as string).trim(), office: null };
  }

  private rule(raw: unknown, bad: (why: string) => never): BodyRuleData {
    if (raw === undefined) return {};
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return bad('rule must be a map');
    const out: BodyRuleData = {};
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      if (!(BODY_RULE_KEYS as readonly string[]).includes(key)) bad(`rule: unknown key '${key}' (${BODY_RULE_KEYS.join(', ')})`);
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) bad(`rule: ${key} must be a number, not negative`);
      if (key.endsWith('Share') && (value as number) > 1) bad(`rule: ${key} is a share, at most 1`);
      out[key as keyof BodyRuleData] = value as number;
    }
    return out;
  }

  /**
   * The executive (D130): absent — the houses' passing enacts (D131) — or a
   * Compact office that signs or vetoes. An executive the body keeps itself
   * would need an election of its own, which is not built.
   */
  private executive(raw: unknown, bad: (why: string) => never): BodyExecutive | null {
    if (raw === undefined || raw === null) return null;
    if (typeof raw !== 'object' || Array.isArray(raw)) return bad('executive must be { office, veto }');
    const e = raw as Record<string, unknown>;
    if (e.office === undefined && (e.title !== undefined || e.name !== undefined)) {
      bad('executive must be a Compact office — an executive the body keeps itself has no election (not built)');
    }
    if (Object.keys(e).some((k) => k !== 'office' && k !== 'veto')) bad('executive is { office, veto }');
    if (typeof e.office !== 'string' || !SLUG.test(e.office)) bad('executive.office must be an office key');
    if (e.veto !== true) bad('executive.veto must be true (an executive signs or vetoes)');
    return { office: e.office as string, veto: true };
  }

  /** Who attests its elections (D130): absent, or a Compact office. */
  private attester(raw: unknown, bad: (why: string) => never): BodyAttester | null {
    if (raw === undefined || raw === null) return null;
    if (typeof raw !== 'object' || Array.isArray(raw)) return bad('attests must be { office }');
    const a = raw as Record<string, unknown>;
    if (Object.keys(a).some((k) => k !== 'office')) bad('attests is { office }');
    if (typeof a.office !== 'string' || !SLUG.test(a.office)) bad('attests.office must be an office key');
    return { office: a.office as string };
  }
}
