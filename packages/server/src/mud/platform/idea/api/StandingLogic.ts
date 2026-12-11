// StandingLogic — the logic singleton behind StandingApi (capital-faucet).
// (Doc comment on the class below so @internal lands on the reflection.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import StandingLine, { CHARTER_MATCH_HOLDER, PRIME_HOLDER } from '../../../lib/standing/StandingLine';
import { Band, DEFAULT_BAND_THRESHOLDS } from '../../../lib/standing/Band';
import { CapitalSplit } from '../../../lib/standing/CapitalSplit';
import type { BandName, BandThreshold } from '../../../lib/standing/Band';
import { InfluenceStanding } from '../../../lib/standing/InfluenceStanding';
import { CHAMBER_OF_STOCK, STOCK_OF_CHAMBER } from '../../../lib/standing/InfluenceStanding';
import type { Chamber, Stock } from '../../../lib/standing/InfluenceStanding';
import { AppApi } from '../../../api/app';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import { PersistApi } from '../../../api/persist';
import { StuffApi } from '../../../api/stuff';
import { AccessApi } from '../../../api/access';
import { CompactApi } from '../../../api/compact';
import { DocumentApi } from '../../../api/document';
import { SubscriptionApi } from '../../../api/subscription';
import { SUBSCRIPTION_SOURCES } from '@saxonberg/types';
import { User } from '../../../lib/identity/User';
import { TwitchProfile } from '../../../lib/identity/TwitchProfile';
import { KickProfile } from '../../../lib/identity/KickProfile';
import { GoogleProfile } from '../../../lib/identity/GoogleProfile';
import { AVATAR_IDENTITY_PREFIX } from '../../../lib/character/Estate';
import type LedgerStandings from '../standings/LedgerStandings';
import type { LedgerFold } from '../standings/LedgerStandings';
import type { StandingLineFields } from '../../../lib/standing/StandingLine';
import type { StandingAnswer, FundGift, TermsPage } from '../../../api/standing';
import { ProseApi } from '../../../api/prose';
import { Mml } from '../../../api/mml';
import type { CapitalOutcome } from '../../../lib/standing/StandingLine';
import type { CapitalMoneyFacts } from '../../../lib/standing/CapitalSplit';
import { Stuff } from '../../../lib/stuff/Stuff';
import { ExecutionContextApi } from '../../../api/execution-context';
import { MixinApi } from '../../../api/mixin';
import { PlayerApi } from '../../../api/player';
import type { RefusalFacts } from '../../../lib/errors';

const StandingApiCallers = SecurityPolicies.FromModule('/api/standing#StandingApi');

/** The fold's warm is also the standings singleton's (the ProducerStandings shape). */
const CapitalBootCallers = SecurityPolicies.AnyOf(
  StandingApiCallers,
  SecurityPolicies.FromTemplate('/platform/idea/standings/LedgerStandings'),
);

/** Where the fold lives (a boot singleton; absent → every read is zero). */
const STANDINGS_PATH = '/platform/idea/standings/LedgerStandings';
/** Where each era's weight is read (capital-faucet D9). */
const ERA_ROOT = '/compact/eras';
/** The terms draft the Receiver-General posts (D8). */
const TERMS_PATH = '/compact/capital/terms/beta';
/** Where each platform's split row is read (D5). */
const SPLITS_ROOT = '/compact/capital/splits';

/**
 * The fold the logic last read from the standings singleton, and which
 * singleton it came from. ⚠ The login listener runs outside the logic's frame
 * (an event's dispatch), where the gated `getFold` refuses it — so the fold,
 * a plain value the singleton owns, is kept here once a gated read has handed
 * it over, and reused while the singleton is the same one.
 */
let kept: { standings: LedgerStandings; fold: LedgerFold } | null = null;

/** The fold, or null before the singleton stands (tests, pre-boot). */
function foldOrNull(): LedgerFold | null {
  const standings = StuffApi.findByTemplatePath<LedgerStandings>(STANDINGS_PATH);
  if (!standings) return null;
  if (kept?.standings === standings) return kept.fold;
  kept = { standings, fold: standings.getFold() };
  return kept.fold;
}

/** Persistence is a no-op unless Mongo is connected (tests, pre-boot). */
function active(): boolean {
  return PersistApi.isConnected();
}

/** The band cutoffs from AppSettings (stock-agnostic), or the fallback. */
function bandThresholds(): readonly BandThreshold[] {
  try {
    const raw = AppApi.setting(AppSettingKeys.influenceBandThresholds);
    if (!raw) return DEFAULT_BAND_THRESHOLDS;
    const parsed = JSON.parse(raw) as BandThreshold[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_BAND_THRESHOLDS;
  } catch {
    // @quiet a malformed band setting falls back to the shared default bands, as every stock's reader does
    return DEFAULT_BAND_THRESHOLDS;
  }
}

/** Centi-units → units. */
function unitsOf(centi: number): number {
  return centi / 100;
}

function standingOfImpl(subject: string): InfluenceStanding {
  const fold = foldOrNull();
  const scalar = fold ? unitsOf(fold.weightedForSubject(subject, 'capital')) : 0;
  return new InfluenceStanding(subject, 'capital', scalar, Band.fromScalar(scalar, bandThresholds()));
}

/** An account's roll-up: the members' figures summed (only its Compact subject holds any). */
function standingForAccountImpl(subject: string, members: readonly string[]): InfluenceStanding {
  const fold = foldOrNull();
  let centi = 0;
  if (fold) for (const m of members) centi += fold.weightedForSubject(m, 'capital');
  const scalar = unitsOf(centi);
  return new InfluenceStanding(subject, 'capital', scalar, Band.fromScalar(scalar, bandThresholds()));
}

/** A stock's earned figure plus the ledger's awards in that chamber, banded again. */
function withAwardsImpl(base: InfluenceStanding, members: readonly string[], stock: Stock): InfluenceStanding {
  const fold = foldOrNull();
  let centi = 0;
  if (fold) for (const m of members) centi += fold.weightedForSubject(m, stock);
  if (centi === 0) return base;
  const scalar = base.scalar + unitsOf(centi);
  return new InfluenceStanding(base.subject, stock, scalar, Band.fromScalar(scalar, bandThresholds()));
}

// ─────────────────────────── identities ───────────────────────────

/** The Compact subject a user answers with, or null. */
function subjectOfUser(user: User | null): string | null {
  const playerId = user?.compactCharacterId() ?? null;
  return playerId ? `${AVATAR_IDENTITY_PREFIX}${playerId}` : null;
}

/** The account a platform identity is linked to, or null. */
async function accountOfIdentity(holder: string): Promise<User | null> {
  const at = holder.indexOf(':');
  if (at < 0) return null;
  const service = holder.slice(0, at);
  const id = holder.slice(at + 1);
  if (!id) return null;
  if (service === 'twitch') {
    const profile = await TwitchProfile.findByTwitchUserId(id);
    if (!profile?._id) return null;
    return (await User.find<User>({ twitchProfileId: profile._id }))[0] ?? null;
  }
  if (service === 'kick') {
    const profile = await KickProfile.findByKickUserId(id);
    if (!profile?._id) return null;
    return (await User.find<User>({ kickProfileId: profile._id }))[0] ?? null;
  }
  if (service === 'youtube') {
    const profile = (await GoogleProfile.find<GoogleProfile>({ youtubeChannelId: id }))[0];
    if (!profile?._id) return null;
    return (await User.find<User>({ googleProfileId: profile._id }))[0] ?? null;
  }
  return null;
}

/** The platform identities an account has linked (`<service>:<id>`). */
async function identitiesOf(user: User): Promise<string[]> {
  const out: string[] = [];
  const links = { twitch: user.twitchProfileId, kick: user.kickProfileId, google: user.googleProfileId };
  if (links.twitch) {
    const p = await TwitchProfile.findById<TwitchProfile>(links.twitch);
    if (p?.twitchUserId) out.push(`twitch:${p.twitchUserId}`);
  }
  if (links.kick) {
    const p = await KickProfile.findById<KickProfile>(links.kick);
    if (p?.kickUserId) out.push(`kick:${p.kickUserId}`);
  }
  if (links.google) {
    const p = await GoogleProfile.findById<GoogleProfile>(links.google);
    if (p?.youtubeChannelId) out.push(`youtube:${p.youtubeChannelId}`);
  }
  return out;
}

/** Who a holder answers to now: a Compact subject, or null (nobody). */
async function answerOf(holder: string): Promise<string | null> {
  if (holder === PRIME_HOLDER) return null;
  // An award's holder is the character's own identity (ruling 16).
  if (holder.startsWith(AVATAR_IDENTITY_PREFIX)) return holder;
  if (holder === CHARTER_MATCH_HOLDER) {
    const beneficiary = await CompactApi.charterBeneficiary();
    return beneficiary ? subjectOfUser(await User.findById<User>(beneficiary.userId)) : null;
  }
  return subjectOfUser(await accountOfIdentity(holder));
}

/** Read each era's weight from its row (absent or malformed → 1). */
async function readEraWeights(fold: LedgerFold, eras: Iterable<string>): Promise<void> {
  for (const era of eras) {
    if (fold.eraWeight.has(era)) continue;
    let weight = 1;
    try {
      const doc = await DocumentApi.read(`${ERA_ROOT}/${era}`);
      const w = (doc?.data as { weight?: unknown } | undefined)?.weight;
      if (typeof w === 'number' && Number.isFinite(w) && w >= 0) weight = w;
    } catch (err) {
      // @quiet an unreadable era row counts its standing at weight 1 (the beta's own), warned
      console.warn(`capital: era '${era}' weight unread, counting it 1:`, err);
    }
    fold.eraWeight.set(era, weight);
  }
}

// ─────────────────────────── words and time ───────────────────────────

/** `ms` as a date and a time in `zone` (`2026-01-02`, `14:02`). */
function stampOf(ms: number, zone: string): { day: string; time: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(ms));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return { day: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` };
}

/** The zone a line is dated in: the broadcast's, else the last one seen, else UTC (D15). */
function zoneOf(fold: LedgerFold | null, zone?: string): string {
  return zone ?? fold?.zone ?? 'UTC';
}

/** A rate as the terms print it (`1`, `2.5`). */
function rateWords(rate: number): string {
  return String(Number(rate.toFixed(4)));
}

/** A refusal answer, worded by its reason row. */
function refused(reason: string, facts: RefusalFacts = {}): StandingAnswer {
  return { ok: false, reason, facts };
}

/** Who filed an office act, as it was. */
async function handsOf(actor: Stuff, seat: string): Promise<{ seat: string; playerId: string | null; name: string }> {
  const playerId = MixinApi.isPersona(actor) ? actor.getPlayerId() : null;
  return { seat, playerId: playerId || null, name: actor.getPresentation() };
}

/** The office whose row says it keeps `chamber`'s ledger (ruling 15), or null. */
async function seatKeeping(chamber: Chamber): Promise<string | null> {
  for (const office of await CompactApi.offices()) if (office.getKeeps().includes(chamber)) return office.getKey();
  return null;
}

/** The seat `actor` exercises over `chamber`'s ledger, or null — its holder, or its vacancy's default holder. */
async function keeps(actor: Stuff | null, chamber: Chamber): Promise<string | null> {
  if (!actor) return null;
  const seat = await seatKeeping(chamber);
  return seat !== null && (await CompactApi.holdsOffice(actor, seat)) ? seat : null;
}

// ─────────────────────────── the one writer (D13) ───────────────────────────

/** Every ledger write, one at a time: allocate, save, fold, poke. */
let queue: Promise<unknown> = Promise.resolve();

function serially<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

/** Write one line (inside the queue): its number, its save, its fold, the poke. */
async function writeLine(fold: LedgerFold, fields: Omit<StandingLineFields, 'n' | 'day'> & { zone?: string }): Promise<StandingLine> {
  // (every caller names its chamber: Fund's gifts, matches and terms acts are `capital`)
  const { zone, ...rest } = fields;
  const n = Math.max(fold.lastN, await StandingLine.lastNumber()) + 1;
  const line = StandingLine.of({ ...rest, n, day: stampOf(rest.at, zoneOf(fold, zone)).day });
  await line.save();
  foldLine(fold, line);
  if (zone) fold.zone = zone;
  if (line.holder !== undefined && !fold.answers.has(line.holder)) {
    fold.answers.set(line.holder, await answerOf(line.holder));
  } else if (line.holder !== undefined && fold.answers.get(line.holder) === null && line.units) {
    fold.answers.set(line.holder, await answerOf(line.holder));
  }
  const subject = line.holder !== undefined ? fold.answers.get(line.holder) : null;
  if (subject) SubscriptionApi.poke(SUBSCRIPTION_SOURCES.mql, null, { durableSubject: subject });
  return line;
}

// ─────────────────────────── the terms (D8) ───────────────────────────

/** The draft's own figures, or null when it is missing or malformed. */
async function readDraft(): Promise<{ title: string; short: string; tickerLine: string; rate: number; era: string } | null> {
  const doc = await DocumentApi.read(TERMS_PATH);
  const d = doc?.getData() as Record<string, unknown> | undefined;
  if (!d) return null;
  const { title, short, tickerLine, rate, era } = d;
  if (typeof title !== 'string' || typeof short !== 'string' || typeof tickerLine !== 'string') return null;
  if (typeof rate !== 'number' || !(rate > 0) || typeof era !== 'string' || era === '') return null;
  return { title, short, tickerLine, rate, era };
}

/** An edition's pages, or []. */
async function editionPages(path: string): Promise<string[]> {
  if (!path) return [];
  const doc = await DocumentApi.read(path);
  const pages = (doc?.getData() as { pages?: unknown } | undefined)?.pages;
  return Array.isArray(pages) ? pages.filter((p): p is string => typeof p === 'string') : [];
}

/** Only Fund has terms (ruling 14): any other chamber's word is refused. */
function termsRefusal(chamber: string): StandingAnswer | null {
  if (chamber === 'fund') return null;
  return (['play', 'make'] as string[]).includes(chamber)
    ? refused('standing-no-terms', { chamber })
    : refused('standing-no-chamber', { chamber });
}

async function termsImpl(chamber: string): Promise<TermsPage | Extract<StandingAnswer, { ok: false }>> {
  const no = termsRefusal(chamber);
  if (no && !no.ok) return no;
  const fold = foldOrNull();
  const draft = await readDraft();
  const state = fold?.terms ?? { state: 'draft' as const };
  const title = draft?.title ?? 'Beta capital terms';
  const zone = zoneOf(fold);
  if (state.state === 'posted') {
    const at = stampOf(state.at, zone);
    return {
      ok: true,
      state: 'posted',
      version: state.version,
      at: state.at,
      rate: state.rate,
      heading: `${title} — version ${state.version}, in effect since ${at.day} ${at.time}.`,
      tickerLine: draft?.tickerLine ?? '',
      pages: await editionPages(state.edition),
    };
  }
  if (state.state === 'withdrawn') {
    const at = stampOf(state.at, zone);
    const posted = fold ? lastPostedEdition(fold) : '';
    return {
      ok: true,
      state: 'withdrawn',
      version: state.version,
      at: state.at,
      heading: `${title} — version ${state.version}, withdrawn ${at.day} ${at.time}. Nothing earns standing until terms are posted again.`,
      tickerLine: '',
      pages: await editionPages(posted),
    };
  }
  const pages = (await DocumentApi.pagesOf(TERMS_PATH))?.pages ?? [];
  return {
    ok: true,
    state: 'draft',
    heading: `${title} — DRAFT, not in effect. Nothing earns standing until these terms are posted.`,
    tickerLine: '',
    pages,
  };
}

/** The edition the newest post froze (the fold keeps it while posted; a withdrawal keeps the line). */
function lastPostedEdition(fold: LedgerFold): string {
  return fold.lastEdition;
}

/** Who is acting, when it is a Stuff (a person at a command); else null. */
function actingStuff(): Stuff | null {
  const actor = ExecutionContextApi.getActor();
  return actor instanceof Stuff ? actor : null;
}

async function postImpl(chamber: string): Promise<StandingAnswer> {
  const no = termsRefusal(chamber);
  if (no) return no;
  const actor = actingStuff();
  const seat = await keeps(actor, 'fund');
  if (!actor || !seat) return refused('standing-post-not-seat');
  const fold = foldOrNull();
  if (!fold || !active()) return refused('standing-no-draft');
  const draft = await readDraft();
  const pages = (await DocumentApi.pagesOf(TERMS_PATH))?.pages ?? [];
  if (!draft || pages.length === 0) return refused('standing-no-draft');
  const edition = await DocumentApi.freezeEdition({ source: TERMS_PATH, pages, title: draft.title });
  return serially(async () => {
    if (fold.terms.state === 'posted' && fold.terms.edition === edition) {
      return refused('standing-draft-unchanged', { version: fold.terms.version });
    }
    const at = Date.now();
    const version = fold.posts + 1;
    const line = await writeLine(fold, {
      stock: 'capital',
      at,
      kind: 'post',
      version,
      rate: draft.rate,
      era: draft.era,
      edition,
      by: await handsOf(actor, seat),
    });
    const when = stampOf(line.at, zoneOf(fold)).time;
    return {
      ok: true,
      lines: [
        `Posted: the beta capital terms, version ${version}, in effect from ${when} — ${rateWords(draft.rate)} unit${draft.rate === 1 ? '' : 's'} per net US dollar.`,
        'Support given while the stream is live now earns capital standing.',
      ],
    };
  });
}

async function withdrawImpl(chamber: string): Promise<StandingAnswer> {
  const no = termsRefusal(chamber);
  if (no) return no;
  const actor = actingStuff();
  const seat = await keeps(actor, 'fund');
  if (!actor || !seat) return refused('standing-withdraw-not-seat');
  const fold = foldOrNull();
  if (!fold || !active()) return refused('standing-nothing-to-withdraw');
  return serially(async () => {
    if (fold.terms.state !== 'posted') return refused('standing-nothing-to-withdraw');
    const line = await writeLine(fold, {
      stock: 'capital',
      at: Date.now(),
      kind: 'withdraw',
      version: fold.terms.version,
      by: await handsOf(actor, seat),
    });
    const when = stampOf(line.at, zoneOf(fold)).time;
    return {
      ok: true,
      lines: [
        `Withdrawn: the beta capital terms, from ${when}. Nothing mints until terms are posted again.`,
        'Standing already earned is unchanged.',
      ],
    };
  });
}

/** The ticker's standing line for a host whose own channels are `channels`, or null (D17). */
async function crawlLineImpl(channels: Partial<Record<string, string>>): Promise<string | null> {
  const fold = foldOrNull();
  if (!fold || fold.terms.state !== 'posted') return null;
  let receiving = false;
  for (const [service, handle] of Object.entries(channels)) {
    if (!handle) continue;
    const split = await readSplit(service);
    if (split?.channel && split.channel === handle) receiving = true;
  }
  if (!receiving) return null;
  return (await readDraft())?.tickerLine ?? null;
}

/** A service's split row, parsed, or null (a malformed row warns). */
async function readSplit(service: string): Promise<CapitalSplit | null> {
  const doc = await DocumentApi.read(`${SPLITS_ROOT}/${service}`);
  if (!doc) return null;
  try {
    return CapitalSplit.parse(doc.getData() as Record<string, unknown>);
  } catch (err) {
    // @quiet a malformed split row is warned and its gifts are recorded unpriced (P3), never dropped
    console.warn(`capital: the ${service} split row is malformed:`, err);
    return null;
  }
}

// ─────────────────────────── a gift (D5, D6, D11) ───────────────────────────

/** Round half to even (banker's) — units = net × rate. */
function halfEven(x: number): number {
  const r = Math.round(x);
  return Math.abs(x % 1) === 0.5 ? (r % 2 === 0 ? r : r - 1) : r;
}

/** Hundredths of `currency` as the giver would read them (`$4.99`, `¥1,000`). */
function moneyWords(hundredths: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(hundredths / 100);
  } catch {
    // @quiet an unknown currency code prints as a plain amount with its code; the figure is unchanged
    return `${(hundredths / 100).toFixed(2)} ${currency}`;
  }
}

/** A template from a split row, rendered to plain words. */
function render(template: string, vars: Record<string, unknown>): string {
  try {
    return Mml.stripTags(ProseApi.format(template, vars).toString()).trim();
  } catch (err) {
    // @quiet a split row's template that does not render prints as written; warned, the line is still recorded
    console.warn('capital: a split row template did not render:', err);
    return template;
  }
}

/** Why a gift earns nothing, in the held line's words. */
const HELD_WHY: Record<Exclude<CapitalOutcome, 'minted'>, string> = {
  'off-air': 'given off air',
  'no-terms': 'no terms were posted',
  'not-usd': 'not US dollars',
  unpriced: 'no price is posted for it',
  anonymous: 'given anonymously',
};

async function recordImpl(entry: FundGift): Promise<void> {
  const fold = foldOrNull();
  if (!fold || !active()) return;
  const split = await readSplit(entry.service);
  // Not a receiving channel: not a capital fact (D7).
  if (!split?.channel || split.channel !== entry.channel) return;
  const money = entry.money;
  const product = money.prime ? 'prime' : money.sticker ? 'supersticker' : entry.kind;
  const facts: CapitalMoneyFacts = {
    ...(entry.count !== undefined ? { count: entry.count } : {}),
    ...(money.tier !== undefined ? { tier: money.tier } : {}),
    ...(money.level !== undefined ? { level: money.level } : {}),
    ...(money.amountMicros !== undefined ? { amountMicros: money.amountMicros } : {}),
    ...(money.currency !== undefined ? { currency: money.currency } : {}),
  };
  const value = split.valueOf(product, facts, entry.at);
  await serially(async () => {
    if (entry.eventId && (await StandingLine.ofEvent(entry.service, entry.eventId))) return;
    const holder = product === 'prime' ? PRIME_HOLDER : entry.supporterId ? `${entry.service}:${entry.supporterId}` : undefined;
    const terms = fold.terms;
    let outcome: CapitalOutcome;
    if (!value.ok) outcome = value.outcome;
    else if (holder === undefined) outcome = 'anonymous';
    else if (entry.onAir === null) outcome = 'off-air';
    else if (terms.state !== 'posted') outcome = 'no-terms';
    else outcome = 'minted';
    const vars: Record<string, unknown> = {
      count: entry.count ?? 1,
      tier: money.tier ?? '',
      tierWord: money.tier ? String(Math.round(Number(money.tier) / 1000) || money.tier) : '',
      level: money.level ?? '',
      amount: money.amountMicros !== undefined && money.currency ? moneyWords(Math.round(money.amountMicros / 10_000), money.currency) : '',
    };
    if (value.ok) {
      if (value.paid !== undefined) vars['paid'] = moneyWords(value.paid, 'USD');
      if (value.kept !== undefined) vars['kept'] = moneyWords(value.kept, 'USD');
      vars['net'] = moneyWords(value.net, 'USD');
    }
    const labelTemplate = outcome === 'minted' && value.ok ? value.label : (value.held ?? value.label);
    const label = labelTemplate ? render(labelTemplate, vars) : product;
    const words = value.ok ? render(value.words, vars) : undefined;
    const rate = terms.state === 'posted' ? terms.rate : undefined;
    const era = terms.state === 'posted' ? terms.era : 'beta';
    const units = outcome === 'minted' && value.ok && rate !== undefined ? halfEven(value.net * rate) : undefined;
    const gift = await writeLine(fold, {
      stock: 'capital',
      at: entry.at,
      kind: 'gift',
      ...(holder !== undefined ? { holder } : {}),
      ...(entry.supporterDisplay ? { display: entry.supporterDisplay } : {}),
      source: {
        service: entry.service,
        channel: entry.channel,
        product,
        ...(entry.eventId ? { eventId: entry.eventId } : {}),
        ...(entry.count !== undefined ? { count: entry.count } : {}),
        ...(money.tier !== undefined ? { tier: money.tier } : {}),
        ...(money.level !== undefined ? { level: money.level } : {}),
      },
      money: !value.ok
        ? {
            currency: value.outcome === 'not-usd' ? value.currency : (money.currency ?? 'USD'),
            ...(value.outcome === 'not-usd' ? { amount: value.amount } : {}),
          }
        : {
            currency: 'USD',
            ...(value.paid !== undefined ? { paid: value.paid } : {}),
            ...(value.kept !== undefined ? { kept: value.kept } : {}),
            net: value.net,
          },
      ...(value.ok ? { split: { path: `${SPLITS_ROOT}/${entry.service}`, from: value.from } } : {}),
      ...(entry.onAir ? { broadcast: { title: entry.onAir.title, startedAt: entry.onAir.startedAt } } : {}),
      ...(terms.state === 'posted' ? { terms: { version: terms.version, rate: terms.rate } } : {}),
      era,
      ...(units !== undefined ? { units } : {}),
      outcome,
      label,
      ...(words !== undefined ? { words } : {}),
      ...(entry.onAir ? { zone: entry.onAir.zone } : {}),
    });
    if (outcome !== 'minted' || units === undefined || holder === PRIME_HOLDER) return;
    // The founding-supporter deed, at once when the giver is in the world (D12).
    const answered = fold.answers.get(holder ?? '') ?? null;
    if (answered) await grantDeed(fold, answered);
    // ⭐ The founder's match (ruling 11): every minted supporter unit, held
    // gifts included — but not the founder's own gift.
    const founder = await answerOf(CHARTER_MATCH_HOLDER);
    const giver = fold.answers.get(gift.holder ?? '') ?? null;
    if (founder !== null && giver === founder) return;
    await writeLine(fold, {
      stock: 'capital',
      at: entry.at,
      kind: 'match',
      holder: CHARTER_MATCH_HOLDER,
      cites: gift.n,
      era,
      units,
      ...(gift.terms ? { terms: gift.terms } : {}),
      ...(entry.onAir ? { zone: entry.onAir.zone } : {}),
    });
    if (!fold.plusOne) {
      await writeLine(fold, {
        stock: 'capital',
        at: entry.at,
        kind: 'plus-one',
        holder: CHARTER_MATCH_HOLDER,
        era,
        units: 100,
        ...(entry.onAir ? { zone: entry.onAir.zone } : {}),
      });
    }
  });
}

// ─────────────────────────── a supporter's ledger (W3) ───────────────────────────

/** The account behind whoever is acting, or null (a guest, nobody). */
async function actingAccount(): Promise<User | null> {
  const actor = actingStuff();
  if (!actor) return null;
  if (PlayerApi.isAvatarStuff(actor)) {
    const own = actor.getUser();
    if (own) return own.anonymous ? null : own;
  }
  if (MixinApi.isHasInteractive(actor)) {
    for (const interactive of actor.getInteractives()) {
      const user = interactive.getUser();
      return user.anonymous ? null : user;
    }
  }
  return null;
}

/** A line's id as the ledger prints it (`#1031`, `#0001`). */
function refOf(n: number): string {
  return `#${String(n).padStart(4, '0')}`;
}

/** Centi-units as units (`2.49 units`, `1.00 unit`, `−2.49 units`). */
function unitWords(centi: number): string {
  const abs = (Math.abs(centi) / 100).toFixed(2);
  return `${centi < 0 ? '−' : ''}${abs} unit${Math.abs(centi) === 100 ? '' : 's'}`;
}

/** Who a holder is, as a ledger line names them: the Compact character's name, else the platform name. */
async function nameOfHolder(fold: LedgerFold, holder: string | undefined, display: string | undefined): Promise<string> {
  const subject = holder !== undefined ? fold.answers.get(holder) ?? null : null;
  if (subject) {
    const face = await CompactApi.publicFaceOf(subject.slice(AVATAR_IDENTITY_PREFIX.length));
    if (face?.name) return face.name;
  }
  return display || 'someone';
}

/** One ledger line in the terms' words. */
async function wordLine(fold: LedgerFold, line: StandingLine, byN: Map<number, StandingLine>): Promise<string> {
  const head = `${refOf(line.n)}  ${line.day}`;
  const units = line.units ?? 0;
  switch (line.kind) {
    case 'gift': {
      if (line.outcome !== 'minted') {
        return `${head}  ${line.label ?? 'support'} — ${HELD_WHY[line.outcome ?? 'unpriced']}: support, earns no standing`;
      }
      const show = line.broadcast?.title ? `${line.broadcast.title} · ` : '';
      const rate = line.terms ? rateWords(line.terms.rate) : '1';
      return `${head}  ${show}${line.label ?? ''}  ${line.words ?? ''} · ×${rate} → ${unitWords(units)}`;
    }
    case 'match': {
      const gift = line.cites !== undefined ? byN.get(line.cites) : undefined;
      const who = gift ? await nameOfHolder(fold, gift.holder, gift.display) : 'a supporter';
      const what = gift?.label ?? 'gift';
      return `${head}  matched: ${who}'s ${what} (${line.cites !== undefined ? refOf(line.cites) : '?'}), founding charter term 3 → ${unitWords(units)}`;
    }
    case 'award': {
      const office = line.by?.seat ? await CompactApi.seatWords(line.by.seat) : 'an office';
      return `${head}  awarded by ${office}: ${line.reason ?? 'merit'} (${chamberWords(CHAMBER_OF_STOCK[line.stock ?? 'producer'])}) → ${unitWords(units)}`;
    }
    case 'plus-one':
      return `${head}  plus one: the founder's majority, founding charter term 3 → ${unitWords(units)}`;
    case 'reversal': {
      const filed = line.by ? ', filed by the Receiver-General' : '';
      const ref = line.reference ? ` (${line.reference})` : '';
      return `${head}  reversal of ${line.cites !== undefined ? refOf(line.cites) : '?'}: ${line.reason ?? 'reversed'}${ref}${filed} → ${unitWords(units)}`;
    }
    default:
      return `${head}  ${line.kind}`;
  }
}

/** The holders the acting account answers for: its linked identities, and the charter's match when it receives it. */
async function holdersOfAccount(user: User): Promise<string[]> {
  const holders = await identitiesOf(user);
  // Awards are held by the account's Compact character (ruling 16).
  const compact = subjectOfUser(user);
  if (compact) holders.push(compact);
  const beneficiary = await CompactApi.charterBeneficiary();
  if (beneficiary && beneficiary.userId === String(user._id ?? '')) holders.push(CHARTER_MATCH_HOLDER);
  return holders;
}

/** The five-step bar a band reads as. */
const BAND_ORDER = ['dormant', 'nascent', 'familiar', 'established', 'pillar'] as const;

/** The Fund line: its band as a bar, and its beta units (the requirements' transcript). */
function fundLineImpl(units: number, band: BandName): string {
  const filled = units > 0 ? BAND_ORDER.indexOf(band) + 1 : 0;
  const bar = '▮'.repeat(filled) + '▯'.repeat(BAND_ORDER.length - filled);
  return `Fund (capital): ${bar} beta — ${units.toFixed(2)} units (it votes now; after 1.0, see \`standing terms\`).`;
}

const LEDGER_HEAD = [
  'Your capital ledger — beta capital standing. It votes now. It may not count after 1.0 —',
  'that is decided at ratification. Your gift and your founding-supporter mark are permanent.',
];

async function ledgerImpl(which: 'ledger' | 'held'): Promise<string[]> {
  const fold = foldOrNull();
  const user = await actingAccount();
  const lines = fold && user && active() ? await StandingLine.ofHolders(await holdersOfAccount(user)) : [];
  const counted = lines.filter((l) => (l.kind === 'gift' ? l.outcome === 'minted' : l.kind !== 'post' && l.kind !== 'withdraw'));
  const held = lines.filter((l) => l.kind === 'gift' && l.outcome !== 'minted');
  if (which === 'held') {
    if (held.length === 0) return ["Nothing held — your linked accounts' support is all counted."];
    return Promise.all(held.map((l) => wordLine(fold!, l, new Map())));
  }
  if (counted.length === 0) return ["No capital yet. Support given while the stream is live, from an account you've linked, counts here."];
  const cited = await Promise.all(
    [...new Set(counted.map((l) => l.cites).filter((n): n is number => n !== undefined))].map((n) => StandingLine.numbered(n)),
  );
  const byN = new Map(cited.filter((l): l is StandingLine => l !== null).map((l) => [l.n, l]));
  return [...LEDGER_HEAD, ...(await Promise.all(counted.map((l) => wordLine(fold!, l, byN))))];
}

// ─────────────────────────── the deed (D12) ───────────────────────────

/** The deed's key on the chronicle: once per person, ever. */
const DEED_KEY = 'founding-supporter';

/**
 * Write the founding-supporter deed on `subject`'s body when it is in the
 * world and a holder answering to it has a minted gift (D12). Once ever —
 * `recordChronicleOnce`; a body not loaded gets it at its next login.
 */
async function grantDeed(fold: LedgerFold, subject: string): Promise<void> {
  let show: string | null = null;
  for (const [holder, answer] of fold.answers) {
    if (answer === subject && fold.firstMinted.has(holder)) {
      show = fold.firstMinted.get(holder) ?? null;
      break;
    }
  }
  if (show === null) return;
  const body = PlayerApi.findAvatarByPlayerId(subject.slice(AVATAR_IDENTITY_PREFIX.length));
  if (!body || !MixinApi.isPersona(body)) return;
  await body.recordChronicleOnce(DEED_KEY, {
    template: "Became a founding supporter of Pantera's Box, during {{ show }}.",
    vars: { show },
  });
}

// ─────────────────────────── the Receiver-General's filing (W4, D14) ───────────────────────────

/** A service's name as a line prints it. */
const SERVICE_WORDS: Record<string, string> = { twitch: 'Twitch', youtube: 'YouTube', kick: 'Kick' };

/** `#1031` or `1031` → 1031, else null. */
function lineNumberOf(word: string): number | null {
  const m = /^#?0*(\d+)$/.exec(word.trim());
  return m ? Number(m[1]) : null;
}

async function reverseImpl(lineWord: string, reference: string, reason: string): Promise<StandingAnswer> {
  const actor = actingStuff();
  // Not a keeper of any chamber: refused before a line is looked up (nothing
  // about the ledger is told to someone with no seat over it).
  if (!actor || !(await keeps(actor, 'fund') ?? await keeps(actor, 'make') ?? await keeps(actor, 'play'))) {
    return refused('standing-reverse-not-seat');
  }
  const fold = foldOrNull();
  const n = lineNumberOf(lineWord);
  if (!fold || !active() || n === null) return refused('standing-no-line', { line: n ?? 0 });
  return serially(async () => {
    const line = await StandingLine.numbered(n);
    if (!line) return refused('standing-no-line', { line: n });
    // The line's chamber's office reverses it (ruling 15).
    const seat = await keeps(actor, CHAMBER_OF_STOCK[line.stock ?? 'capital']);
    if (!seat) return refused('standing-reverse-not-seat');
    const by = fold.reversedBy.get(n);
    if (by !== undefined) return refused('standing-already-reversed', { line: n, by });
    const awarded = line.kind === 'award' || (line.kind === 'gift' && line.outcome === 'minted');
    if (!awarded || !line.units) return refused('standing-not-reversible', { line: n });
    const hands = await handsOf(actor, seat);
    const at = Date.now();
    const reversal = await writeLine(fold, {
      stock: line.stock ?? 'capital',
      at,
      kind: 'reversal',
      ...(line.holder !== undefined ? { holder: line.holder } : {}),
      ...(line.display ? { display: line.display } : {}),
      cites: n,
      era: line.era ?? 'beta',
      units: -line.units,
      ...(line.terms ? { terms: line.terms } : {}),
      reference,
      reason,
      by: hands,
    });
    // ⭐ A reversal reverses its match (ruling 11).
    const matchN = fold.matchOf.get(n);
    const match = matchN !== undefined ? await StandingLine.numbered(matchN) : null;
    if (match && match.units && !fold.reversedBy.has(match.n)) {
      await writeLine(fold, {
        stock: 'capital',
        at,
        kind: 'reversal',
        holder: CHARTER_MATCH_HOLDER,
        cites: match.n,
        era: match.era ?? 'beta',
        units: -match.units,
        ...(match.terms ? { terms: match.terms } : {}),
        reference,
        reason,
        by: hands,
      });
    }
    const who = await nameOfHolder(fold, line.holder, line.display);
    const service = SERVICE_WORDS[line.source?.service ?? ''] ?? line.source?.service ?? 'the platform';
    return {
      ok: true,
      lines: [
        `Reversed: ${unitWords(reversal.units ?? 0)} from ${who}'s line ${refOf(n)} of ${line.day} (${service} reference ${reference}).`,
        'Both lines stay on the ledger.',
      ],
    };
  });
}

/** A units word (`5`, `2.5`) as centi-units, or null when it is not a positive amount. */
function centiOf(word: string): number | null {
  const n = Number(word.trim());
  return Number.isFinite(n) && n > 0 && n <= 1_000_000 ? Math.round(n * 100) : null;
}

/**
 * ⭐ An office's merit award (ruling 16): `units` of `chamber`'s standing to
 * the character `who` names, citing `reason` — one `award` line held by
 * that character's identity, reversible like any line. Fund is never awarded
 * (it is earned by support, under its terms).
 */
async function awardImpl(chamberWord: string, who: string, unitsWord: string, reason: string): Promise<StandingAnswer> {
  const actor = actingStuff();
  const chamber = (['play', 'make', 'fund'] as const).find((c) => c === chamberWord);
  if (!chamber) return refused('standing-no-chamber', { chamber: chamberWord });
  if (chamber === 'fund') return refused('standing-fund-not-awarded');
  const seat = await keeps(actor, chamber);
  if (!actor || !seat) return refused('standing-award-not-seat', { chamber });
  const centi = centiOf(unitsWord);
  if (centi === null) return refused('standing-award-units', { units: unitsWord });
  const fold = foldOrNull();
  const body = PlayerApi.findAvatarByName(who.trim());
  const playerId = body?.getUser()?.compactCharacterId() ?? null;
  if (!fold || !active() || !body || !playerId) return refused('standing-no-holder', { who });
  const holder = `${AVATAR_IDENTITY_PREFIX}${playerId}`;
  const hands = await handsOf(actor, seat);
  return serially(async () => {
    const line = await writeLine(fold, {
      stock: STOCK_OF_CHAMBER[chamber],
      at: Date.now(),
      kind: 'award',
      holder,
      display: body.getPresentation(),
      units: centi,
      reason: reason.trim(),
      by: hands,
    });
    const name = (await CompactApi.publicFaceOf(playerId))?.name ?? body.getPresentation();
    return {
      ok: true,
      lines: [`Awarded: ${unitWords(centi)} of ${chamberWords(chamber)} standing to ${name} (${refOf(line.n)}) — ${line.reason}.`],
    };
  });
}

/** A chamber as a line names it. */
function chamberWords(chamber: Chamber): string {
  return chamber === 'make' ? 'Make' : chamber === 'play' ? 'Play' : 'Fund';
}

/** The holders `who` names: a character's account's linked identities, a platform handle's, or `twitch:prime`. */
async function holdersNamed(who: string): Promise<{ holders: string[]; lines: StandingLine[] } | null> {
  const word = who.trim();
  if (word === PRIME_HOLDER) return { holders: [PRIME_HOLDER], lines: [] };
  const handle = /^(twitch|youtube|kick):(.+)$/.exec(word);
  if (handle) {
    const service = handle[1]!;
    const name = handle[2]!.trim();
    // The platform's own profile for that name — its id is what a line keys
    // on. (Which ACCOUNT holds it stays private: only the id is read.)
    const linked: string[] = [];
    if (service === 'twitch') {
      for (const p of await TwitchProfile.find<TwitchProfile>({ login: name })) if (p.twitchUserId) linked.push(`twitch:${p.twitchUserId}`);
    } else if (service === 'kick') {
      for (const p of await KickProfile.find<KickProfile>({ slug: name })) if (p.kickUserId) linked.push(`kick:${p.kickUserId}`);
    }
    const byName = await StandingLine.ofDisplay(service, name);
    if (linked.length === 0 && byName.length === 0) return null;
    return { holders: linked, lines: byName };
  }
  const body = PlayerApi.findAvatarByName(word);
  const user = body ? body.getUser() : null;
  if (!user || user.anonymous) return null;
  return { holders: await holdersOfAccount(user), lines: [] };
}

async function linesImpl(who: string): Promise<StandingAnswer> {
  const actor = actingStuff();
  const kept: Stock[] = [];
  for (const chamber of ['fund', 'make', 'play'] as const) if (await keeps(actor, chamber)) kept.push(STOCK_OF_CHAMBER[chamber]);
  if (!actor || kept.length === 0) return refused('standing-lines-not-seat');
  const fold = foldOrNull();
  if (!fold || !active()) return refused('standing-no-holder', { who });
  const named = await holdersNamed(who);
  if (!named) return refused('standing-no-holder', { who });
  const byN = new Map<number, StandingLine>();
  for (const l of [...(await StandingLine.ofHolders(named.holders)), ...named.lines]) byN.set(l.n, l);
  const lines = [...byN.values()]
    .filter((l) => l.kind !== 'post' && l.kind !== 'withdraw' && kept.includes(l.stock ?? 'capital'))
    .sort((a, b) => b.n - a.n);
  if (lines.length === 0) return { ok: true, lines: [`No standing lines under ${who}.`] };
  const cited = new Map(lines.map((l) => [l.n, l]));
  for (const n of lines.map((l) => l.cites).filter((c): c is number => c !== undefined && !cited.has(c))) {
    const l = await StandingLine.numbered(n);
    if (l) cited.set(n, l);
  }
  const total = lines.reduce((sum, l) => sum + (l.units ?? 0), 0);
  return {
    ok: true,
    lines: [
      `Capital lines under ${who}, newest first:`,
      ...(await Promise.all(lines.map((l) => wordLine(fold, l, cited)))),
      `Total: ${unitWords(total)}.`,
    ],
  };
}

// ─────────────────────────── the fold ───────────────────────────

/** Fold one line into the bookkeeping (not the holder answers). */
function foldLine(fold: LedgerFold, line: StandingLine): void {
  fold.lastN = Math.max(fold.lastN, line.n);
  switch (line.kind) {
    case 'post':
      fold.posts += 1;
      fold.terms = {
        state: 'posted',
        version: line.version ?? fold.posts,
        rate: line.rate ?? 1,
        era: line.era ?? 'beta',
        at: line.at,
        edition: line.edition ?? '',
        line: line.n,
      };
      fold.lastEdition = line.edition ?? '';
      return;
    case 'withdraw':
      fold.terms = { state: 'withdrawn', version: line.version ?? fold.posts, at: line.at, line: line.n };
      return;
    case 'plus-one':
      fold.plusOne = true;
      break;
    case 'match':
      if (line.cites !== undefined) fold.matchOf.set(line.cites, line.n);
      break;
    case 'reversal':
      if (line.cites !== undefined) fold.reversedBy.set(line.cites, line.n);
      break;
    case 'gift':
      if (line.outcome === 'minted' && line.holder !== undefined && line.holder !== PRIME_HOLDER && !fold.firstMinted.has(line.holder)) {
        fold.firstMinted.set(line.holder, line.broadcast?.title ?? 'the stream');
      }
      break;
  }
  if (line.holder !== undefined && line.units !== undefined && line.units !== 0) {
    fold.add(line.stock ?? 'capital', line.holder, line.era ?? '', line.units);
    fold.holderOf.set(line.n, line.holder);
  }
  if (line.holder !== undefined && !fold.answers.has(line.holder)) fold.answers.set(line.holder, null);
}

async function recomputeImpl(): Promise<void> {
  const fold = foldOrNull();
  if (!fold) return;
  if (!active()) {
    fold.clear();
    fold.warmed = true;
    return;
  }
  const lines = await StandingLine.all();
  fold.clear();
  for (const line of lines) foldLine(fold, line);
  await readEraWeights(fold, [...new Set(lines.map((l) => l.era).filter((e): e is string => !!e))]);
  for (const holder of [...fold.answers.keys()]) fold.answers.set(holder, await answerOf(holder));
  fold.warmed = true;
}

async function accountChangedImpl(userId: string): Promise<void> {
  const fold = foldOrNull();
  if (!fold || !active()) return;
  const user = await User.findById<User>(userId);
  const subject = subjectOfUser(user);
  // Every holder the account names now, and every holder that answered to
  // one of its subjects before (an unlink, a new Compact character).
  const touched = new Set<string>(user ? await identitiesOf(user) : []);
  const subjects = new Set((user?.playerIds ?? []).map((id) => `${AVATAR_IDENTITY_PREFIX}${id}`));
  if (subject) subjects.add(subject);
  for (const [holder, answer] of fold.answers) if (answer !== null && subjects.has(answer)) touched.add(holder);
  touched.add(CHARTER_MATCH_HOLDER);
  const pokes = new Set<string>();
  for (const holder of touched) {
    if (!fold.answers.has(holder)) continue;
    const before = fold.answers.get(holder) ?? null;
    const after = await answerOf(holder);
    fold.answers.set(holder, after);
    if (before) pokes.add(before);
    if (after) pokes.add(after);
  }
  for (const s of pokes) SubscriptionApi.poke(SUBSCRIPTION_SOURCES.mql, null, { durableSubject: s });
  // The deed (D12), for a supporter whose gift attached just now — a link,
  // a new Compact character, a fresh start after the reset.
  if (subject) await grantDeed(fold, subject);
}

/**
 * StandingLogic — the logic behind {@link StandingApi}: the capital ledger,
 * the fold it becomes, and the Receiver-General's acts on it. Every public
 * method carries the `FromModule` gate; sub-logic lives in module-private
 * functions so there are no intra-singleton `this.x()` calls.
 *
 * @internal
 */
/** A login: re-answer the account's holders (D4) — a first character is a Compact character no designation announced. */
async function onLoginImpl(p: { playerId: string; userId: string }): Promise<void> {
  if (!p.userId) return;
  await accountChangedImpl(p.userId);
  // The deed, for a supporter who gave while away (D12): on the Compact character only.
  const fold = foldOrNull();
  const subject = `${AVATAR_IDENTITY_PREFIX}${p.playerId}`;
  const user = await User.findById<User>(p.userId);
  if (fold && subjectOfUser(user) === subject) await grantDeed(fold, subject);
}

@Unshadowable
export class StandingLogic extends ApiLogic {
  /** See {@link StandingApi} — the login listener's answer (D4, D12), under the Api's root. */
  @CallSecurity(StandingApiCallers)
  public async answerLogin(p: { playerId: string; userId: string }): Promise<void> {
    return onLoginImpl(p);
  }

  /** See {@link StandingApi.standingOf}. */
  @CallSecurity(StandingApiCallers)
  public standingOf(subject: string): InfluenceStanding {
    // A person's standing is shown by their `privacy.standing` (D8).
    AccessApi.requireShown(subject, 'standing');
    return standingOfImpl(subject);
  }

  /** A stock's earned figure plus its ledger awards (Make's merit awards). See {@link StandingApi.standingOf}. */
  @CallSecurity(StandingApiCallers)
  public withAwards(base: InfluenceStanding, stock: Stock): InfluenceStanding {
    return withAwardsImpl(base, [base.subject], stock);
  }

  /** The account roll-up's twin of {@link withAwards}. */
  @CallSecurity(StandingApiCallers)
  public withAwardsForAccount(base: InfluenceStanding, members: readonly string[], stock: Stock): InfluenceStanding {
    return withAwardsImpl(base, members, stock);
  }

  /** See {@link StandingApi.standingForAccount}. */
  @CallSecurity(StandingApiCallers)
  public standingForAccount(subject: string, members: readonly string[]): InfluenceStanding {
    AccessApi.requireReader(members, 'standing-not-yours');
    return standingForAccountImpl(subject, members);
  }

  /** See {@link StandingApi.recompute}. The standings' warm calls it directly (it runs inside the Api's need). */
  @CallSecurity(CapitalBootCallers)
  public async recompute(): Promise<void> {
    return recomputeImpl();
  }

  /** See {@link StandingApi.accountChanged}. */
  @CallSecurity(StandingApiCallers)
  public async accountChanged(userId: string): Promise<void> {
    return accountChangedImpl(userId);
  }

  /** See {@link StandingApi.ledger}. */
  @CallSecurity(StandingApiCallers)
  public async ledger(which: 'ledger' | 'held'): Promise<string[]> {
    return ledgerImpl(which);
  }

  /** See {@link StandingApi.fundLine}. */
  @CallSecurity(StandingApiCallers)
  public fundLine(units: number, band: BandName): string {
    return fundLineImpl(units, band);
  }

  /** See {@link StandingApi.award}. */
  @CallSecurity(StandingApiCallers)
  public async award(chamber: string, who: string, units: string, reason: string): Promise<StandingAnswer> {
    return awardImpl(chamber, who, units, reason);
  }

  /** See {@link StandingApi.reverse}. */
  @CallSecurity(StandingApiCallers)
  public async reverse(line: string, reference: string, reason: string): Promise<StandingAnswer> {
    return reverseImpl(line, reference, reason);
  }

  /** See {@link StandingApi.lines}. */
  @CallSecurity(StandingApiCallers)
  public async lines(who: string): Promise<StandingAnswer> {
    return linesImpl(who);
  }

  /** See {@link StandingApi.record}. */
  @CallSecurity(StandingApiCallers)
  public async record(entry: FundGift): Promise<void> {
    return recordImpl(entry);
  }

  /** See {@link StandingApi.terms}. */
  @CallSecurity(StandingApiCallers)
  public async terms(chamber: string): Promise<TermsPage | Extract<StandingAnswer, { ok: false }>> {
    return termsImpl(chamber);
  }

  /** See {@link StandingApi.post}. */
  @CallSecurity(StandingApiCallers)
  public async post(chamber: string): Promise<StandingAnswer> {
    return postImpl(chamber);
  }

  /** See {@link StandingApi.withdraw}. */
  @CallSecurity(StandingApiCallers)
  public async withdraw(chamber: string): Promise<StandingAnswer> {
    return withdrawImpl(chamber);
  }

  /** See {@link StandingApi.crawlLineFor}. */
  @CallSecurity(StandingApiCallers)
  public async crawlLineFor(channels: Partial<Record<string, string>>): Promise<string | null> {
    return crawlLineImpl(channels);
  }
}
