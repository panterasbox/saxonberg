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
  type BodyRuleData,
  type BodySeat,
  type BodyWeighs,
} from '../../../lib/governance/Body';
import { CHAMBER_OF_STOCK, type Stock } from '../../../lib/standing/InfluenceStanding';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';

/** A house's key: lowercase letters — the word a command types, its elections' folder. */
const HOUSE_KEY = /^[a-z]+$/;

/** An office's key: a slug. */
const OFFICE_KEY = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The keys a declaration may hold. */
const BODY_KEYS: ReadonlySet<string> = new Set(['name', 'houses', 'passes', 'rule', 'executive', 'attests', 'laws', 'crawl']);

/** The keys a house may hold. */
const HOUSE_KEYS: ReadonlySet<string> = new Set(['key', 'name', 'short', 'roll', 'weighs', 'seat']);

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
    return new Body(path, {
      name,
      houses,
      passes: passes as number,
      rule: this.rule(data.rule, bad),
      executive: this.executive(data.executive, bad),
      attests: this.attester(data.attests, bad),
      laws,
      crawl: data.crawl === true,
    });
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
    const roll = h.roll;
    if (roll === null || typeof roll !== 'object' || Array.isArray(roll)) return bad(`${where}: roll must be a map`);
    const stock = (roll as Record<string, unknown>).stock;
    if (Object.keys(roll).length !== 1 || typeof stock !== 'string' || !(stock in CHAMBER_OF_STOCK)) {
      bad(`${where}: roll must be { stock: ${Object.keys(CHAMBER_OF_STOCK).join(' | ')} }`);
    }
    const weighs = (h.weighs ?? 'standing') as BodyWeighs;
    if (weighs !== 'standing' && weighs !== 'heads') bad(`${where}: weighs is standing or heads`);
    return { key, name: name as string, short: short as string, roll: { stock: stock as Stock }, weighs, seat: this.seat(h.seat, where, bad) };
  }

  private seat(raw: unknown, where: string, bad: (why: string) => never): BodySeat {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return bad(`${where}: seat must be a map`);
    const s = raw as Record<string, unknown>;
    if (Object.keys(s).some((k) => k !== 'office' && k !== 'title')) bad(`${where}: seat is { office, title }`);
    if (typeof s.office !== 'string' || !OFFICE_KEY.test(s.office)) bad(`${where}: seat.office must be an office key`);
    if (typeof s.title !== 'string' || s.title.trim() === '') bad(`${where}: seat.title is what a line calls the seat (Speaker)`);
    return { office: s.office as string, title: (s.title as string).trim() };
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

  private executive(raw: unknown, bad: (why: string) => never): BodyExecutive {
    // W9: every body has an executive office that signs (a body without one passes by its houses alone — W10).
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return bad('executive must be { office, veto }');
    const e = raw as Record<string, unknown>;
    if (Object.keys(e).some((k) => k !== 'office' && k !== 'veto')) bad('executive is { office, veto }');
    if (typeof e.office !== 'string' || !OFFICE_KEY.test(e.office)) bad('executive.office must be an office key');
    if (e.veto !== true) bad('executive.veto must be true (an executive signs or vetoes)');
    return { office: e.office as string, veto: true };
  }

  private attester(raw: unknown, bad: (why: string) => never): BodyAttester {
    // W9: every body names the office that attests its elections (a body with none — W10).
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return bad('attests must be { office }');
    const a = raw as Record<string, unknown>;
    if (Object.keys(a).some((k) => k !== 'office')) bad('attests is { office }');
    if (typeof a.office !== 'string' || !OFFICE_KEY.test(a.office)) bad('attests.office must be an office key');
    return { office: a.office as string };
  }
}
