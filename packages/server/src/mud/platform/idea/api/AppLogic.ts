// AppLogic — the hot-reloadable logic singleton behind AppApi.
// (Doc comment lives on the class declaration below so @internal lands
// on the reflection TypeDoc emits, not on the module.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import {
  AppSettings,
  AppSettingFallbacks,
  AppSettingKeys,
  AppSettingTiers,
  SettingTierVerbs,
  type SettingTier,
} from '../../../lib/config/AppSettings';
import { ExecutionContextApi } from '../../../api/execution-context';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { Sensor } from '../../../lib/message/Sensor';
import type {
  LawProjection,
  LocalLaw,
  LocalSettingWrite,
  SettingWrite,
  RebootAnswer,
  RebootState,
  RebootWhen,
  ScheduledReboot,
  StopRequest,
  UpdateStatus,
} from '../../../api/app';
import { PACIFIC_ZONE, type BuildVersion } from '../../../lib/update/BuildVersion';
import UpdateEvent from '../../../lib/update/UpdateEvent';
import { WallTime } from '../../../lib/time/WallTime';
import { ScheduleApi } from '../../../api/schedule';
import { ProxyApi } from '../../../api/proxy';
import { Mml } from '../../../api/mml';
import { SUBSCRIPTION_SOURCES } from '@saxonberg/types';
import { StuffApi } from '../../../api/stuff';
import { GrammarApi } from '../../../api/grammar';
import type LawCatalogue from '../catalogue/LawCatalogue';
import BooksProjection from '../catalogue/BooksProjection';
import type { FrontFundCosts } from '@saxonberg/types';
import type { LawParameter } from '../../../lib/governance/Law';

/** The Prime Minister's seat — Tier B's setter (wizard-axis D12). */
const PRIME_MINISTER = 'prime-minister';
/** The Governor's seat — the Schedule's `reserve.*` rows are its own. */
const GOVERNOR = 'central-bank-governor';
/** The Schedule rows the Governor sets though their tier is B. */
const RESERVE_PREFIX = 'reserve.';

const AppApiCallers = SecurityPolicies.FromModule('/api/app#AppApi');

/** Where the books' projection stands (front-page D22). */
const BOOKS = '/platform/idea/catalogue/BooksProjection';

/** Where the law-as-provisions reader stands (standing plan N2). */
const LAW_CATALOGUE = '/platform/idea/catalogue/LawCatalogue';

/**
 * The one reader of law (D1), stood up on first use. Imported on use: AppApi
 * loads at boot ahead of the document layer the catalogue stands on (the
 * `CompactApi` precedent below — a static import is a module cycle).
 */
async function laws(): Promise<LawCatalogue> {
  const { default: Catalogue } = await import('../catalogue/LawCatalogue');
  return StuffApi.singletonSync(LAW_CATALOGUE, () => new Catalogue());
}

/**
 * The law's title as a sentence says it: *the Standing Act* — a leading
 * article lowercased, any other title as written.
 */
function titleInSentence(title: string): string {
  return title.replace(/^The\s/, 'the ');
}

/**
 * ⭐ Is `value` inside the range the law gives a delegated dial (owner,
 * 2026-12-16 — the W0 product gap ruled)? Numeric ends: a number from low to
 * high, inclusive. Word ends (`[close, far]`, an ordered vocabulary the law
 * does not spell out): a word — the vocabulary's order is its reader's, so
 * only a value that is no word at all is outside. No range: anything.
 */
function insideLawRange(param: LawParameter, value: string): boolean {
  const range = param.getRange();
  if (range === null) return true;
  const v = value.trim();
  const [low, high] = range;
  if (typeof low === 'number' && typeof high === 'number') {
    if (v === '' || !Number.isFinite(Number(v))) return false;
    const n = Number(v);
    return n >= low && n <= high;
  }
  return v !== '' && !Number.isFinite(Number(v));
}

/** The `law-range` refusal: the dial is the seat's, but only inside the law's range. */
function outsideLawRange(param: LawParameter): SettingWrite {
  const [low, high] = param.getRange() ?? ['', ''];
  return {
    ok: false,
    reason: 'law-range',
    facts: {
      key: param.getKey(),
      low: String(low),
      high: String(high),
      citation: param.getCitation(),
      title: titleInSentence(param.getTitle()),
      provision: param.getProvision(),
    },
  };
}

/** The `set-by-law` refusal for a key `param` sets (D3). */
function setByLaw(param: LawParameter): SettingWrite {
  return {
    ok: false,
    reason: 'set-by-law',
    facts: {
      key: param.getKey(),
      citation: param.getCitation(),
      title: titleInSentence(param.getTitle()),
      provision: param.getProvision(),
    },
  };
}


/* ───────────────────── a legal parameter at a place (paths D13) ───────────────────── */

/** The document kind a place's own value of a legal parameter is kept as. */
const LOCAL_LAW = 'local-law';

/**
 * What a legal parameter is called, as its own provision names it: the
 * words before its `{key}` in the clause's text (*"The sales tax:
 * {banking.salesTaxRate}"* → `sales tax`), else the key itself.
 */
function nameOf(param: LawParameter): string {
  const text = param.getRef().text;
  const at = text.indexOf(`{${param.getKey()}}`);
  if (at < 0) return param.getKey();
  const before = text.slice(0, at);
  const clause = before.slice(Math.max(before.lastIndexOf(';'), before.lastIndexOf('.')) + 1);
  const name = GrammarApi.withoutArticle(clause.replace(/[\s:,—-]+$/, '').trim());
  return name === '' ? param.getKey() : name;
}

/** `a sales tax`, `an excise` — the name with its indefinite article. */
function withArticle(name: string): string {
  return `${GrammarApi.articleFor(name)} ${name}`;
}

/** `The sales tax` — the name opening a sentence. */
function opening(name: string): string {
  return `The ${name}`;
}

/** A law's title inside parentheses: `Treasury and Credit Act` — no leading article. */
function bareTitle(title: string): string {
  return GrammarApi.withoutArticle(title);
}

/**
 * ⭐ Is the parameter a share of something — a rate, a share, a fraction —
 * read as a percentage (`0.05` → `5%`)? The key says so by its last word;
 * the provision writes the share as a number.
 */
function isShare(key: string): boolean {
  return /(Rate|Share|Fraction)$/.test(key.slice(key.lastIndexOf('.') + 1));
}

/** A share's magnitude in percent, without float dust (`0.15` → `15`). */
function percentOf(n: number): string {
  return String(Number((n * 100).toFixed(4)));
}

/** A value as a sentence says it: a share as a percentage, anything else as written. */
function said(key: string, value: string | number): string {
  const v = String(value).trim();
  const n = Number(v);
  return isShare(key) && v !== '' && Number.isFinite(n) ? `${percentOf(n)}%` : v;
}

/** What the Compact allows a place, in words: `0–15%`, `any value`, `at most 8%`. */
function allowsOf(param: LawParameter, above: string): string {
  const local = param.getLocal();
  if (local === 'free') return 'any value';
  if (local === 'tighten-only') return `at most ${said(param.getKey(), above)}`;
  const [low, high] = param.getRange() ?? ['', ''];
  if (typeof low === 'number' && typeof high === 'number' && isShare(param.getKey())) {
    return `${percentOf(low)}–${percentOf(high)}%`;
  }
  return `${String(low)}–${String(high)}`;
}

/**
 * Is `value` inside the bound the clause declares for a place (D13)?
 * `range` — the clause's own range; `tighten-only` — a number no higher than
 * `above`, the value in force over the place; `free` — anything.
 */
function insideLocalBound(param: LawParameter, value: string, above: string): boolean {
  const local = param.getLocal();
  if (local === 'free') return true;
  if (local === 'range') return insideLawRange(param, value);
  const v = value.trim();
  const n = Number(v);
  const ceiling = Number(above);
  if (v === '' || !Number.isFinite(n)) return false;
  return !Number.isFinite(ceiling) || n <= ceiling;
}

/** Every path from `path` up to (not including) the root, nearest first. */
function upward(path: string): string[] {
  const out: string[] = [];
  let at = path.replace(/\/+$/, '');
  while (at.startsWith('/') && at.length > 1) {
    out.push(at);
    at = at.slice(0, at.lastIndexOf('/'));
  }
  return out;
}

/**
 * The nearest local value of `key` at or above `placePath`: the value and
 * where it is kept, or null when no place on the way up sets one.
 */
async function nearestLocal(key: string, placePath: string): Promise<{ value: string; at: string } | null> {
  const { DocumentApi } = await import('../../../api/document');
  for (const at of upward(placePath)) {
    const doc = await DocumentApi.readKept(LOCAL_LAW, `${at}/${key}`);
    const value = doc?.getData().value;
    if (typeof value === 'string' && value.trim() !== '') return { value: value.trim(), at };
  }
  return null;
}

/** The realm's value of `key` — the settings row (the root of every walk). */
function realmValue(key: string): string {
  return AppSettings.getCached().getValue(key) ?? AppSettingFallbacks[key] ?? '';
}

/** A place's name for a sentence: its locality's (`Market Street`), else its path's last part. */
async function placeName(path: string): Promise<string> {
  const { AddressApi } = await import('../../../api/address');
  return AddressApi.findByPath(path)?.getName() ?? path.slice(path.lastIndexOf('/') + 1);
}

/**
 * The keys whose value has a shape (archive D15): a whole number within
 * bounds. Every other key takes any string, as the open namespace always
 * has.
 */
const WHOLE_NUMBER_KEYS: ReadonlyMap<string, { min: number; max: number }> = new Map([
  [AppSettingKeys.courtJuryTenure, { min: 0, max: Number.MAX_SAFE_INTEGER }],
  [AppSettingKeys.archiveCopyHour, { min: 0, max: 23 }],
  [AppSettingKeys.rebootQuietHour, { min: 0, max: 23 }],
]);

/* ───────────────────────── the reboot ───────────────────────── */

const MINUTE_MS = 60_000;
/** The countdown's marks, in minutes before zero (the requirements' 10 · 5 · 1). */
const MARKS_MIN = [10, 5, 1] as const;
/** The countdown: the last ten minutes. */
const COUNTDOWN_MS = MARKS_MIN[0] * MINUTE_MS;
/** A box-started countdown runs ten minutes unless the request names a shorter one. */
const BOX_COUNTDOWN_MS = 10 * MINUTE_MS;
/** The shortest reboot anyone may schedule. */
const MIN_REBOOT_MS = MINUTE_MS;
/** The furthest ahead a reboot may be — a week (and the box's own request, clamped). */
const MAX_REBOOT_MS = 7 * 24 * 60 * MINUTE_MS;
/** Who a stop from the box is by, on the ledger. */
const BY_BOX = 'box';

/** `n` of `unit`, pluralized. */
function count(n: number, unit: string): string {
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}

/** A span in words — *40 seconds*, *9 minutes*, *14 hours* (to the nearest). */
function spanWords(ms: number): string {
  const s = Math.max(1, Math.round(ms / 1000));
  if (s < 60) return count(s, 'second');
  const m = Math.round(s / 60);
  if (m < 120) return count(m, 'minute');
  return count(Math.round(m / 60), 'hour');
}

/** What a wall clock in Pacific reads at `ms`, by part. */
function pacificParts(ms: number, opts: Intl.DateTimeFormatOptions): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat('en-US', { timeZone: PACIFIC_ZONE, ...opts }).formatToParts(new Date(ms))) {
    out[p.type] = p.value;
  }
  return out;
}

/** *5:00 a.m.* — a clock time in Pacific. */
function clockWords(ms: number): string {
  const p = pacificParts(ms, { hour: 'numeric', minute: '2-digit', hourCycle: 'h23' });
  const h = Number(p.hour);
  return `${h % 12 === 0 ? 12 : h % 12}:${p.minute} ${h < 12 ? 'a.m.' : 'p.m.'}`;
}

/** *Sat 19 Dec 18:02* — a moment in Pacific. */
function momentWords(ms: number): string {
  const p = pacificParts(ms, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return `${p.weekday} ${p.day} ${p.month} ${p.hour}:${p.minute}`;
}

/** The reboot's time `at` as the PM would name it: `quiet`, or `3:00` today in Pacific. */
function rebootTimeFor(
  time: string,
  nowMs: number,
  quietHour: number,
): { kind: 'at'; at: number } | { kind: 'bad-time' } | { kind: 'passed' } {
  const word = time.trim();
  const today = new WallTime('', '', PACIFIC_ZONE).dateAt(nowMs);
  if (word === 'quiet') {
    const hh = `${String(quietHour).padStart(2, '0')}:00`;
    const tonight = new WallTime(today, hh, PACIFIC_ZONE);
    // The next quiet hour: today's, or tomorrow's once today's is under a minute away.
    const at = tonight.startMs() - nowMs >= MIN_REBOOT_MS ? tonight.startMs() : tonight.plusDays(1).atTime(hh).startMs();
    return { kind: 'at', at };
  }
  const moment = new WallTime(today, time, PACIFIC_ZONE);
  if (moment.problem() !== null) return { kind: 'bad-time' };
  const at = moment.startMs();
  if (at <= nowMs) return { kind: 'passed' };
  return { kind: 'at', at };
}

/** Does `value` fit `key`'s shape? A key with no shape takes anything. */
function valueFits(key: string, value: string): boolean {
  const bounds = WHOLE_NUMBER_KEYS.get(key);
  if (!bounds) return true;
  if (!/^\d+$/.test(value.trim())) return false;
  const n = Number(value.trim());
  return n >= bounds.min && n <= bounds.max;
}

/**
 * AppLogic — the hot-reloadable logic singleton behind {@link AppApi}.
 *
 * Lives at `/platform/idea/api/app` (a stateless `Stuff` singleton, no backing
 * `Template`); `AppApi`'s public statics forward here via
 * `StuffApi.singletonSync`. Any module that grabs this singleton and
 * calls a method other than through the Api gets `SecurityError`.
 *
 * Stateless by construction (no `onCreate` override): the settings
 * state lives on the `AppSettings` cached singleton Document, not here;
 * each method reads/writes that cache. No intra-singleton self-calls.
 *
 * The `FromModule` gate is applied **per public method**, not at the
 * class level — see {@link MaterialLogic} for why.
 *
 * @internal
 */
/** Dotted key → tier, built once on first read (load on use). */
let tierByKey: Map<string, SettingTier> | null = null;
function tierIndex(): Map<string, SettingTier> {
  if (tierByKey) return tierByKey;
  const out = new Map<string, SettingTier>();
  for (const [prop, key] of Object.entries(AppSettingKeys)) {
    out.set(key, AppSettingTiers[prop as keyof typeof AppSettingKeys]);
  }
  tierByKey = out;
  return out;
}

@Unshadowable
export class AppLogic extends ApiLogic {
  /** See {@link AppApi.tierOf}. */
  @CallSecurity(AppApiCallers)
  public tierOf(key: string): SettingTier {
    return tierIndex().get(key) ?? 'B';
  }

  /** See {@link AppApi.whoSets}. */
  @CallSecurity(AppApiCallers)
  public async whoSets(key: string): Promise<string> {
    // ⭐ A key the law sets and delegates to no seat is the law's (D3).
    const law = await (await laws()).parameter(key);
    if (law !== null && !law.isDelegated()) return `the law's — ${titleInSentence(law.getTitle())}, ${law.getProvision()}`;
    const tier = tierIndex().get(key) ?? 'B';
    if (tier === 'B') return "the Prime Minister's — `config`";
    const { CompactApi } = await import('../../../api/compact');
    const office = await CompactApi.office(tier.slice(2));
    return `the ${office?.getDisplayName() ?? tier.slice(2)}'s — \`${SettingTierVerbs[tier]}\``;
  }

  /** See {@link AppApi.seatFor}. */
  @CallSecurity(AppApiCallers)
  public seatFor(key: string): string | null {
    const tier = tierIndex().get(key) ?? 'B';
    return tier.startsWith('C:') ? tier.slice(2) : null;
  }

  /** See {@link AppApi.setting}. */
  @CallSecurity(AppApiCallers)
  public setting(key: string): string {
    return realmValue(key);
  }

  /**
   * See {@link AppApi.settingAt}. ⭐ D13: a key whose law clause declares no
   * `local` reads exactly as {@link setting} — a stray document under it is
   * never read. Otherwise the nearest `local-law` document at or above the
   * place wins, and none means the realm's value.
   */
  @CallSecurity(AppApiCallers)
  public async settingAt(key: string, placePath: string): Promise<string> {
    const law = await (await laws()).parameter(key);
    if (law === null || law.getLocal() === null) return realmValue(key);
    return (await nearestLocal(key, placePath))?.value ?? realmValue(key);
  }

  /**
   * See {@link AppApi.localLawAt}: every legal parameter a place at or above
   * `placePath` sets to a value other than the realm's, worded for the line.
   */
  @CallSecurity(AppApiCallers)
  public async localLawAt(placePath: string): Promise<LocalLaw[]> {
    const out: LocalLaw[] = [];
    if (!placePath.startsWith('/')) return out;
    for (const param of await (await laws()).parameters()) {
      if (param.getLocal() === null) continue;
      const key = param.getKey();
      const local = await nearestLocal(key, placePath);
      const realm = realmValue(key);
      if (local === null || local.value === realm) continue;
      out.push({
        key,
        name: nameOf(param),
        value: said(key, local.value),
        realm: said(key, realm),
        place: await placeName(local.at),
      });
    }
    return out;
  }

  /**
   * See {@link AppApi.setAt}. ⭐ D13, every refusal before the write, in
   * order: the key is a local legal parameter (its clause declares `local`);
   * the verb is the seat's (`seat` is the one the clause's dial belongs to —
   * so `config --at` is refused naming who sets it); the place is a
   * locality; the ground is the Compact's (no government of its own covers
   * the place — a place that has one sets its value by its own law); the
   * actor, taken from the execution context, holds the seat (the Prime
   * Minister while it is vacant); the value is inside the clause's bound.
   * Then the value is kept at `<place>/<key>` and goes on the officer's
   * record, as a realm dial does.
   */
  @CallSecurity(AppApiCallers)
  public async setAt(
    key: string,
    placePath: string,
    value: string,
    seat: string = PRIME_MINISTER
  ): Promise<LocalSettingWrite> {
    const law = await (await laws()).parameter(key);
    if (law === null || law.getLocal() === null) {
      return { ok: false, reason: 'local-law-not-local', facts: { key } };
    }
    const tier = tierIndex().get(key) ?? 'B';
    const owner = tier.startsWith('C:')
      ? tier.slice(2)
      : key.startsWith(RESERVE_PREFIX)
        ? GOVERNOR
        : PRIME_MINISTER;
    const name = nameOf(law);
    if (seat !== owner) {
      return {
        ok: false,
        reason: 'local-set-by',
        facts: {
          name: opening(name),
          setBy: law.getSetBy() ?? 'the Prime Minister',
          title: bareTitle(law.getTitle()),
          provision: law.getProvision(),
          verb: tier === 'B' ? 'config' : SettingTierVerbs[tier],
        },
      };
    }
    // The place is a locality — named, addressed, or the one covering a
    // place by its path (`here`'s room) — and its value is kept at its path.
    const { AddressApi } = await import('../../../api/address');
    let locality = placePath.startsWith('/') ? AddressApi.findByPath(placePath) : null;
    const standing = locality === null && placePath.startsWith('/') ? StuffApi.findByTemplatePath(placePath) : null;
    if (standing) locality = await AddressApi.resolveLocalityFor(standing);
    const localityPath = locality?.getTemplatePath() ?? null;
    if (locality === null || localityPath === null) {
      return { ok: false, reason: 'local-law-no-place', facts: { place: placePath } };
    }
    const place = locality.getName();
    const { GovernmentApi } = await import('../../../api/government');
    if ((await GovernmentApi.governmentChainAt(locality.getAddress())).length > 0) {
      return { ok: false, reason: 'local-law-own-enactment', facts: { place, name } };
    }
    const { CompactApi } = await import('../../../api/compact');
    const actor = (ExecutionContextApi.getActingAuthor() as Stuff | null) ?? null;
    if (!actor || !(await CompactApi.holdsOffice(actor, owner))) {
      const office = (await CompactApi.office(owner))?.getDisplayName() ?? owner;
      return { ok: false, reason: 'local-law-not-seated', facts: { seat: office } };
    }
    const realm = realmValue(key);
    const parent = localityPath.slice(0, localityPath.lastIndexOf('/'));
    const above = (await nearestLocal(key, parent))?.value ?? realm;
    if (!insideLocalBound(law, value, above)) {
      if (law.getLocal() === 'tighten-only') {
        return { ok: false, reason: 'local-law-tighten', facts: { place, thing: withArticle(name), high: said(key, above) } };
      }
      const [low, high] = law.getRange() ?? ['', ''];
      return {
        ok: false,
        reason: 'local-law-range',
        facts: { thing: withArticle(name), low: said(key, low), high: said(key, high) },
      };
    }
    const before = (await nearestLocal(key, localityPath))?.value ?? realm;
    const { DocumentApi } = await import('../../../api/document');
    await DocumentApi.fileKept(LOCAL_LAW, localityPath, { value: value.trim() }, { leaf: key });
    const { MixinApi } = await import('../../../api/mixin');
    if (MixinApi.isPersona(actor)) {
      const office = (await CompactApi.office(owner))?.getDisplayName() ?? owner;
      await actor.recordDeed({
        text: `As ${office}, set \`${key}\` to ${value.trim()} at ${place}; it was ${before || 'unset'}.`,
        tags: ['governance', 'local-law', key],
      });
    }
    return {
      ok: true,
      before,
      said: { place, name, value: said(key, value), realm: said(key, realm), allows: allowsOf(law, above) },
    };
  }

  /**
   * See {@link AppApi.version}: the recorded build under the phase label as
   * the `version.phase` setting stands now (the PM may move it any time).
   */
  @CallSecurity(AppApiCallers)
  public version(recorded: BuildVersion): BuildVersion {
    if (!recorded.isKnown()) return recorded;
    return recorded.withPhase(AppSettings.getCached().getValue(AppSettingKeys.versionPhase) ?? '');
  }

  /** See {@link AppApi.books}: the projection's month rule (D24). */
  @CallSecurity(AppApiCallers)
  public books(nowMs: number): FrontFundCosts | null {
    return StuffApi.singletonSync(BOOKS, () => new BooksProjection()).costsAt(nowMs);
  }

  /** See {@link AppApi.settings}. */
  @CallSecurity(AppApiCallers)
  public settings(): Record<string, string> {
    return AppSettings.getCached().getValues();
  }

  /** See {@link AppApi.lawFor}. */
  @CallSecurity(AppApiCallers)
  public async lawFor(key: string): Promise<string | null> {
    return (await (await laws()).parameter(key))?.getCitation() ?? null;
  }

  /**
   * See {@link AppApi.projectLaw}. ⭐ The law is the record of truth and the
   * settings row its projection (D2): every parameter the Compact's law
   * sets is written into the row, then the cache is the row. A DELEGATED
   * dial (`setBy`) is written only where the row lacks it — the seat's
   * order stands (law → recorded order → projection, constitution VI.1).
   * The index is forgotten first: this is the go-live of every write of
   * the Compact's laws root (the installer, the floor's enactment).
   */
  @CallSecurity(AppApiCallers)
  public async projectLaw(): Promise<LawProjection> {
    const catalogue = await laws();
    catalogue.forget();
    const params = await catalogue.parameters();
    if (params.length === 0) return { projected: [], laws: 0 };
    const row = await AppSettings.warm();
    const projected: string[] = [];
    for (const p of params) {
      const now = row.getValue(p.getKey());
      if (p.isDelegated() && now !== undefined) continue;
      if (now === p.getSetting()) continue;
      row.setValue(p.getKey(), p.getSetting());
      projected.push(p.getKey());
    }
    if (projected.length > 0) await row.save();
    return { projected, laws: params.length };
  }

  /** See {@link AppApi.stageSetting} — the test world's write: no law, no seat. */
  @CallSecurity(AppApiCallers)
  public async stageSetting(key: string, value: string): Promise<{ before: string }> {
    const row = AppSettings.getCached();
    const before = row.getValue(key) ?? '';
    row.setValue(key, value);
    await row.save();
    return { before };
  }

  /**
   * See {@link AppApi.setSetting}. ⭐ The law refuses first (D3): a key a
   * law of the Compact sets changes only by a new version of that law, so
   * `config`, `treasury set` and `reserve set` all answer `set-by-law`,
   * naming the provision — unless the law delegates the dial (`setBy`),
   * when the seat's own rule below decides. ⭐ Then the tier rule, on the
   * write (controller-liquidity D9): the key must be `seat`'s to set and
   * the acting principal — derived from the dispatched context, never
   * passed, so it cannot be spoofed — must hold `seat`. Every refusal
   * comes before the write.
   *
   * ⭐ **A seat's dial is set on the record** (money-sweep D7): every
   * `reserve.*` write and every Tier C write lands in the officer's
   * chronicle as a DEED — *"As Governor of the Central Bank, set
   * `reserve.moneyPerActiveMember` to 40; it was 30."* — written HERE, by
   * the write, so the Prime Minister's `config set reserve.*` leaves the
   * same line as the Governor's `reserve set` (it left none while the deed
   * was the verb's).
   */
  @CallSecurity(AppApiCallers)
  public async setSetting(
    key: string,
    value: string,
    seat: string = PRIME_MINISTER
  ): Promise<SettingWrite> {
    const law = await (await laws()).parameter(key);
    if (law !== null && !law.isDelegated()) return setByLaw(law);
    const tier = tierIndex().get(key) ?? 'B';
    const setters = tier.startsWith('C:')
      ? [tier.slice(2)]
      : key.startsWith(RESERVE_PREFIX)
        ? [PRIME_MINISTER, GOVERNOR]
        : [PRIME_MINISTER];
    if (!setters.includes(seat)) {
      const { CompactApi } = await import('../../../api/compact');
      const office = await CompactApi.office(tier.startsWith('C:') ? tier.slice(2) : PRIME_MINISTER);
      const who =
        tier === 'B'
          ? "the Prime Minister's — `config`"
          : `the ${office?.getDisplayName() ?? tier.slice(2)}'s — \`${SettingTierVerbs[tier]}\``;
      return { ok: false, reason: 'wrong-seat', tier, whoSets: who };
    }
    // Lazy: AppApi loads at boot ahead of the Compact (the BankingLogic →
    // EmploymentApi precedent); a static import is a module cycle.
    const { CompactApi } = await import('../../../api/compact');
    const actor = (ExecutionContextApi.getActingAuthor() as Stuff | null) ?? null;
    if (!actor || !(await CompactApi.holdsOffice(actor, seat))) {
      return { ok: false, reason: 'not-seated', tier, whoSets: seat };
    }
    // A delegated dial moves only inside the law's range (law.yaml: "refused
    // outside the range"), checked once the seat is known to be the setter.
    if (law !== null && !insideLawRange(law, value)) return outsideLawRange(law);
    if (!valueFits(key, value)) return { ok: false, reason: 'config-bad-value', facts: { key } };
    const row = AppSettings.getCached();
    const before = row.getValue(key) ?? '';
    row.setValue(key, value);
    await row.save();
    if (tier.startsWith('C:') || key.startsWith(RESERVE_PREFIX)) {
      const { MixinApi } = await import('../../../api/mixin');
      if (MixinApi.isPersona(actor)) {
        const office = (await CompactApi.office(seat))?.getDisplayName() ?? seat;
        await actor.recordDeed({
          text: `As ${office}, set \`${key}\` to ${value}; it was ${before || 'unset'}.`,
          tags: ['governance', tier.startsWith('C:') ? 'tier-c' : 'reserve', key],
        });
      }
    }
    return { ok: true, before };
  }

  /* ─────────────────────────── the reboot ─────────────────────────── */

  /** See {@link AppApi.scheduledReboot}. */
  @CallSecurity(AppApiCallers)
  public scheduledReboot(state: RebootState): ScheduledReboot | null {
    return this.readReboot(state);
  }

  /**
   * See {@link AppApi.scheduleReboot}. ⭐ The seat is the write's (the
   * `setSetting` shape): the acting author must hold the Prime Minister's
   * office. A second reboot replaces the first, and every connection is
   * told it moved.
   */
  @CallSecurity(AppApiCallers)
  public async scheduleReboot(state: RebootState, when: RebootWhen, reason: string): Promise<RebootAnswer> {
    const actor = await this.seatedPrimeMinister();
    if (actor === null) return { ok: false, reason: 'reboot-not-pm' };
    const now = Date.now();
    let at: number;
    if (when.kind === 'in') {
      if (!(when.seconds * 1000 >= MIN_REBOOT_MS)) return { ok: false, reason: 'reboot-too-soon' };
      if (when.seconds * 1000 > MAX_REBOOT_MS) return { ok: false, reason: 'reboot-too-far' };
      at = now + when.seconds * 1000;
    } else {
      const quiet = Number.parseInt(AppSettings.getCached().getValue(AppSettingKeys.rebootQuietHour) ?? '', 10);
      const read = rebootTimeFor(when.time, now, Number.isFinite(quiet) ? quiet : 5);
      if (read.kind === 'bad-time') return { ok: false, reason: 'bad-time', facts: { value: when.time.trim() } };
      if (read.kind === 'passed') return { ok: false, reason: 'reboot-passed' };
      if (read.at - now < MIN_REBOOT_MS) return { ok: false, reason: 'reboot-too-soon' };
      if (read.at - now > MAX_REBOOT_MS) return { ok: false, reason: 'reboot-too-far' };
      at = read.at;
    }
    // Checked with no await before the arm below, so zero cannot slip between.
    const closed = this.refuseAtZero(state);
    if (closed !== null) return closed;
    // ⭐ The box is restarting (a signalled stop counts down, and the process
    // exits at its zero whatever is scheduled): a reboot may only come sooner.
    if (state.boxStop && state.scheduled !== null && at >= state.scheduled.at) {
      return { ok: false, reason: 'reboot-box-restarting' };
    }
    const by = actor.getIdentityPath() ?? actor.getTemplatePath() ?? '';
    const moved = await this.arm(state, { at, reason: reason.trim(), by, planned: true }, actor);
    const line = moved
      ? await this.words('reboot-moves', { at: clockWords(at), why: reason.trim() })
      : await this.words('reboot-scheduled', {
          left: spanWords(at - now),
          took: await this.lastRebootWords(),
        });
    return { ok: true, line: line ?? Mml.text(''), reboot: this.readReboot(state) };
  }

  /** See {@link AppApi.cancelReboot}. */
  @CallSecurity(AppApiCallers)
  public async cancelReboot(state: RebootState): Promise<RebootAnswer> {
    const actor = await this.seatedPrimeMinister();
    if (actor === null) return { ok: false, reason: 'reboot-not-pm' };
    const closed = this.refuseAtZero(state);
    if (closed !== null) return closed;
    if (state.scheduled === null) return { ok: false, reason: 'reboot-none' };
    // A box stop cannot be called off: the process exits at its zero.
    if (state.boxStop) return { ok: false, reason: 'reboot-box-restarting' };
    const told = state.announced;
    this.disarm(state);
    state.scheduled = null;
    state.announced = false;
    const line = await this.words('reboot-called-off', {});
    // Only those who were told it was coming are told it is not.
    if (told) await this.tellEveryone(line, actor);
    await this.pokeBuild();
    return { ok: true, line: line ?? Mml.text(''), reboot: null };
  }

  /** See {@link AppApi.updateStatus}. */
  @CallSecurity(AppApiCallers)
  public async updateStatus(state: RebootState, version: BuildVersion, liveSince: number | null): Promise<UpdateStatus> {
    // The merge lists are the Prime Minister's: decided here, never by the controller.
    let follow: UpdateStatus['follow'] = null;
    if ((await this.seatedPrimeMinister()) !== null) {
      const { MasterFollower } = await import('../../../../backend/MasterFollower');
      follow = await MasterFollower.get().status();
    }
    return {
      version,
      liveSince: liveSince === null ? '' : momentWords(liveSince),
      reboot: this.readReboot(state),
      follow,
    };
  }

  /** See {@link AppApi.planStop}. */
  @CallSecurity(AppApiCallers)
  public planStop(state: RebootState, request: StopRequest): void {
    // ⭐ Idempotent: a stop already at zero ignores every further signal
    // (systemd, pnpm and tsx may each deliver one).
    if (state.zero !== null) return;
    const planned = request.planned ?? true;
    // A request further off than a week is clamped to one (a timer that far
    // out would otherwise be the scheduler's to refuse).
    const inMs = Math.min(request.inMs ?? BOX_COUNTDOWN_MS, MAX_REBOOT_MS);
    const reason = (request.reason ?? '').trim();
    void this.planStopAsync(state, { inMs, reason, planned }).catch((err: unknown) => {
      // The stop must happen whatever went wrong in telling people about it.
      console.error('AppLogic: the planned stop failed to count down; stopping now:', err);
      void this.reachZero(state).catch((e: unknown) => console.error('AppLogic: the stop at zero failed:', e));
    });
  }

  /* ── the reboot's private machinery ── */

  private async planStopAsync(
    state: RebootState,
    req: { inMs: number; reason: string; planned: boolean },
  ): Promise<void> {
    const { ConnectionApi } = await import('../../../api/connection');
    if (state.zero !== null) return;
    // From here the stop is the box's: nothing may call it off or put it later.
    state.boxStop = true;
    // Nobody connected: there is nobody to warn, so the countdown is skipped.
    // A stop at once (unarmed, SIGINT) is the box's and as planned as it says.
    if (req.inMs <= 0 || ConnectionApi.getConnectionCount() === 0) {
      state.scheduled = { at: Date.now(), reason: req.reason, by: BY_BOX, planned: req.planned };
      await this.reachZero(state);
      return;
    }
    const at = Date.now() + Math.max(MIN_REBOOT_MS, req.inMs);
    // A countdown already running that ends sooner stands: a second signal is ignored.
    if (state.scheduled !== null && state.scheduled.at <= at) return;
    await this.arm(state, { at, reason: req.reason, by: BY_BOX, planned: req.planned }, null);
  }

  /** The acting author, when they hold the Prime Minister's seat; else null. */
  private async seatedPrimeMinister(): Promise<Stuff | null> {
    // Lazy: the Compact loads after AppApi (the `setSetting` precedent).
    const { CompactApi } = await import('../../../api/compact');
    const actor = (ExecutionContextApi.getActingAuthor() as Stuff | null) ?? null;
    if (!actor || !(await CompactApi.holdsOffice(actor, PRIME_MINISTER))) return null;
    return actor;
  }

  /**
   * At zero, a reboot verb is answered as every command is: with the closing line.
   * @nothing before zero there is nothing to refuse — the act proceeds.
   */
  private refuseAtZero(state: RebootState): RebootAnswer | null {
    if (state.zero === null) return null;
    return {
      ok: false,
      reason: 'reboot-now',
      facts: { estimate: state.zero.estimateMs === null ? '' : spanWords(state.zero.estimateMs) },
    };
  }

  /** The reboot as anyone may read it, or null — who asked as `box` or `office`, never a person. */
  private readReboot(state: RebootState): ScheduledReboot | null {
    const s = state.scheduled;
    if (s === null) return null;
    const left = s.at - Date.now();
    return {
      at: s.at,
      reason: s.reason,
      by: s.by === BY_BOX ? 'box' : 'office',
      counting: left <= COUNTDOWN_MS,
      left: spanWords(Math.max(0, left)),
      zero:
        state.zero === null
          ? null
          : {
              ...state.zero,
              estimate: state.zero.estimateMs === null ? '' : spanWords(state.zero.estimateMs),
            },
    };
  }

  /**
   * Arm a reboot at `s.at`: cancel the marks of any reboot it replaces, arm
   * the marks still ahead and the zero, and tell every connection — the move
   * when it replaced one, the first line at once when the countdown has
   * already begun. The one who asked (`asker`) is answered by their command
   * instead. Answers whether it replaced one.
   */
  private async arm(
    state: RebootState,
    s: { at: number; reason: string; by: string; planned: boolean },
    asker: Stuff | null,
  ): Promise<boolean> {
    // Nothing arms past zero: the world is already closing.
    if (state.zero !== null) return false;
    const moved = state.scheduled !== null;
    this.disarm(state);
    state.scheduled = s;
    state.announced = false;
    const now = Date.now();
    for (const mark of MARKS_MIN) {
      const due = s.at - mark * MINUTE_MS - now;
      if (due > 0) state.handles.push(ScheduleApi.schedule(due, () => void this.fireMark(state, mark), { system: 'reboot' }));
    }
    state.handles.push(ScheduleApi.schedule(Math.max(0, s.at - now), () => void this.reachZero(state), { system: 'reboot' }));
    const counting = s.at - now <= COUNTDOWN_MS;
    if (moved) {
      await this.tellEveryone(await this.words('reboot-moves', { at: clockWords(s.at), why: s.reason }), asker);
      state.announced = counting;
    } else if (counting) {
      await this.tellEveryone(await this.words('reboot-in', { left: spanWords(s.at - now), why: s.reason }), asker);
      state.announced = true;
    }
    await this.pokeBuild();
    return moved;
  }

  /** Cancel the armed marks and zero. */
  private disarm(state: RebootState): void {
    for (const h of state.handles) ScheduleApi.cancel(h);
    state.handles = [];
  }

  /** A countdown mark: *The world reboots in 5 minutes.* — the first line of a countdown carries the reason. */
  private async fireMark(state: RebootState, mark: number): Promise<void> {
    const s = state.scheduled;
    if (s === null || state.zero !== null) return;
    const why = state.announced ? '' : s.reason;
    state.announced = true;
    await this.tellEveryone(await this.words('reboot-in', { left: count(mark, 'minute'), why }), null);
  }

  /**
   * ⭐ **Zero**: the world closes, a command that arrives is answered
   * with the closing line and not run, every connected body's act stops
   * with its own line, the closing line reaches every connection, the
   * build's subscribers are told the world is rebooting — then the backend
   * stops: the clock, the flush, the save to completion with sockets still
   * open, the `stop` row, the page, the sockets, the exit. Runs once.
   */
  private async reachZero(state: RebootState): Promise<void> {
    if (state.zero !== null) return;
    const since = Date.now();
    state.zero = { since, estimateMs: null };
    this.disarm(state);
    const s = state.scheduled ?? { at: since, reason: '', by: BY_BOX, planned: false };
    try {
      state.zero.estimateMs = await this.estimateMs();
    } catch (err) {
      // @quiet the stop goes on without an estimate (the line then omits
      // "Back in about…"); the failure is in the box's log.
      console.error('AppLogic: the reboot estimate could not be read:', err);
    }
    try {
      const { AppApi } = await import('../../../api/app');
      AppApi.closeWorld();
      const { SchedulerApi } = await import('../../../api/scheduler');
      const ended = SchedulerApi.cancelForRestart();
      const estimate = state.zero.estimateMs === null ? '' : spanWords(state.zero.estimateMs);
      await this.tellEveryone(await this.words('reboot-now', { estimate }), null);
      await this.pokeBuild();
      console.info(`AppLogic: the world reboots now (${ended} act(s) stopped) — ${s.reason || 'no reason given'}`);
    } catch (err) {
      // @quiet the save must run whatever went wrong telling people; the
      // failure is in the box's log, and the stop below still happens.
      console.error('AppLogic: the reboot zero failed to tell everyone; stopping anyway:', err);
    }
    const { Backend } = await import('../../../../backend/Backend');
    Backend.get().requestStop({ planned: s.planned, reason: s.reason, by: s.by, since });
  }

  /**
   * ⭐ The estimate: the last planned reboot's measured span, zero to
   * world open — a planned `stop` row (its `at` is the zero) and the `boot`
   * after it (`at + tookMs`). Null when no reboot has been measured: the
   * line then omits *Back in about…* rather than state a constant.
   */
  private async estimateMs(): Promise<number | null> {
    const rows = await UpdateEvent.find<UpdateEvent>({ kind: { $in: ['boot', 'stop'] } }, { sort: { at: -1 }, limit: 40 });
    for (let i = 0; i + 1 < rows.length; i++) {
      const boot = rows[i]!;
      const stop = rows[i + 1]!;
      if (boot.kind !== 'boot' || stop.kind !== 'stop' || stop.planned !== true || boot.tookMs === undefined) continue;
      const span = boot.at + boot.tookMs - stop.at;
      if (span > 0) return span;
    }
    return null;
  }

  /** *4 minutes*, the last reboot's measured span, or empty. */
  private async lastRebootWords(): Promise<string> {
    const ms = await this.estimateMs();
    return ms === null ? '' : spanWords(ms);
  }

  /** A row's line (null when no row ships the code). */
  private async words(code: string, facts: Record<string, string>): Promise<Mml | null> {
    const { CommandApi } = await import('../../../api/command');
    const worded = await CommandApi.wordReason(code, facts);
    return worded === null ? null : worded.line;
  }

  /**
   * A line to everybody connected (P17: a reboot stops everyone, so everyone
   * is its audience): whoever each connection stands for, once, and they pass
   * it to every window of theirs, the sign-in screen's included. At `fatal`,
   * which no log level turns down. `except` is answered by their own command
   * instead.
   */
  private async tellEveryone(line: Mml | null, except: Stuff | null): Promise<void> {
    if (line === null) return;
    const { ConnectionApi } = await import('../../../api/connection');
    const { MixinApi } = await import('../../../api/mixin');
    const { MudlogApi } = await import('../../../api/mudlog');
    const holders = new Map<unknown, Stuff & Sensor>();
    for (const interactive of ConnectionApi.getAllInteractives()) {
      const holder = interactive.getHolder();
      if (holder !== null && MixinApi.isSensor(holder)) holders.set(ProxyApi.identityOf(holder), holder);
    }
    if (except !== null) holders.delete(ProxyApi.identityOf(except));
    MudlogApi.fatal(line, { to: [...holders.values()] });
  }

  /** Tell the build's subscribers (the status bar, the banner) the reboot changed. */
  private async pokeBuild(): Promise<void> {
    const { SubscriptionApi } = await import('../../../api/subscription');
    SubscriptionApi.poke(SUBSCRIPTION_SOURCES.build, null);
  }
}
