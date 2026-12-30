// StandingLogic — the logic singleton behind StandingApi (capital-faucet).
// (Doc comment on the class below so @internal lands on the reflection.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import StandingLine, { CHARTER_MATCH_HOLDER, PRIME_HOLDER } from '../../../lib/standing/StandingLine';
import { Band } from '../../../lib/standing/Band';
import type { BandThreshold } from '../../../lib/standing/Band';
import type LawCatalogue from '../catalogue/LawCatalogue';
import type { AwardClause, ProvisionRef } from '../../../lib/governance/Law';
import { InfluenceStanding } from '../../../lib/standing/InfluenceStanding';
import { CHAMBER_OF_STOCK, STOCK_OF_CHAMBER } from '../../../lib/standing/InfluenceStanding';
import type { Chamber, Stock } from '../../../lib/standing/InfluenceStanding';
import { AppApi } from '../../../api/app';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import { PersistApi } from '../../../api/persist';
import { StuffApi } from '../../../api/stuff';
import { SecurityApi } from '../../../api/security';
import { AccessApi } from '../../../api/access';
import { CompactApi } from '../../../api/compact';
import { DocumentApi } from '../../../api/document';
import { SubscriptionApi } from '../../../api/subscription';
import { SUBSCRIPTION_SOURCES } from '@saxonberg/types';
import { createHash } from 'crypto';
import { User } from '../../../lib/identity/User';
import { AccountLink } from '../../../lib/identity/AccountLink';
import { AVATAR_IDENTITY_PREFIX } from '../../../lib/character/Estate';
import type LedgerStandings from '../standings/LedgerStandings';
import { LedgerFold } from '../standings/LedgerStandings';
import type { StandingLineFields, StandingLinePart } from '../../../lib/standing/StandingLine';
import { ProvenanceApi } from '../../../api/provenance';
import type { ClauseBinding, CreditShare } from '../../../api/provenance';
import type {
  StandingAnswer,
  FundGift,
  TermsPage,
  StandingFact,
  StandingFactKind,
  PlayParts,
  ChamberFigure,
  TropeMatch,
  Settlement,
  WeekClose,
  BucketUse,
  StandingApi,
  ReceiptAnswer,
  RollMember,
} from '../../../api/standing';
import { TemplateApi } from '../../../api/template';
import { StandingWeek } from '../../../lib/standing/StandingWeek';
import type { StandingWeekSpan } from '../../../lib/standing/StandingWeek';
import { ModerationApi } from '../../../api/moderation';
import type { HowStood } from '../../../api/moderation';
import type { Pledge } from '../standings/LedgerStandings';
import type { ScheduleEntry } from '../../../lib/governance/Law';
import { MessageApi } from '../../../api/message';
import { CommandApi } from '../../../api/command';
import { ParcelApi } from '../../../api/parcel';
import { GrammarApi } from '../../../api/grammar';
import { ModerationNode } from '../../../lib/moderation/ModerationNode';
import ModerationEvent from '../../../lib/moderation/ModerationEvent';
import type { BandName } from '../../../lib/standing/Band';
import type { CapitalOutcome, LineOutcome } from '../../../lib/standing/StandingLine';
import { Stuff } from '../../../lib/stuff/Stuff';
import { ExecutionContextApi } from '../../../api/execution-context';
import { MixinApi } from '../../../api/mixin';
import { SocialApi } from '../../../api/social';
import { WorldClockApi } from '../../../api/worldclock';
import Place from '../../../lib/stuff/Place';
import { PlayerApi } from '../../../api/player';
import type { RefusalFacts } from '../../../lib/errors';
import { TrackedApi, type TrackedDeclaration } from '../../../api/tracked';

const StandingApiCallers = SecurityPolicies.FromModule('/api/standing#StandingApi');

/** Where the fold lives (a boot singleton; absent → every read is zero). */
const STANDINGS_PATH = '/platform/idea/standings/LedgerStandings';
/** Where each era's weight is read (capital-faucet D9). */
const ERA_ROOT = '/compact/eras';
/** The terms draft the Receiver-General posts (D8). */
const TERMS_PATH = '/compact/executive/organization/capital/terms/alpha';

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
  // Read across: the first to ask after a reload of this module may be
  // standing in a circle, and everybody's standing is in the field.
  const fold = SecurityApi.projectAcross(
    standings,
    undefined,
    () => standings.getFold(),
    StuffApi.findByTemplatePath('/platform/idea/api/standing') ?? undefined,
  );
  kept = { standings, fold };
  return kept.fold;
}

/** Persistence is a no-op unless Mongo is connected (tests, pre-boot). */
function active(): boolean {
  return PersistApi.isConnected();
}

/** The kind of news a holder is told their standing by. */
const STANDING_NEWS = '/platform/news/standing';

/** Where the one reader of law stands (standing plan N2). */
const LAW_CATALOGUE = '/platform/idea/catalogue/LawCatalogue';

/** The one reader of law, stood up on first use (imported on use: the document layer it stands on loads later). */
async function laws(): Promise<LawCatalogue> {
  const { default: Catalogue } = await import('../catalogue/LawCatalogue');
  return StuffApi.singletonSync(LAW_CATALOGUE, () => new Catalogue());
}

/** A setting the law projects, or null before settings warm or where no law sets it (D4). */
function lawSetting(key: string): string | null {
  try {
    return AppApi.setting(key) ?? null;
  } catch {
    // @quiet settings not warmed (a unit test, pre-boot): no law read yet, so nothing fades and no ladder bands
    return null;
  }
}

/**
 * The half-life of Make and Play, in seconds (Standing Act S.2). Absent law
 * — nothing fades (D4: no code default).
 */
function halfLifeS(): number {
  const n = Number(lawSetting(AppSettingKeys.standingHalfLifeSeconds));
  return Number.isFinite(n) && n > 0 ? n : Number.POSITIVE_INFINITY;
}

/** Each chamber's ladder key (Standing Act S.3). */
const BANDS_KEY: Readonly<Record<Stock, string>> = {
  consumer: AppSettingKeys.standingBandsPlay,
  labor: AppSettingKeys.standingBandsMake,
  capital: AppSettingKeys.standingBandsFund,
};

/** A chamber's ladder from the law (Standing Act S.3); absent law — none, so every figure reads dormant (D4). */
function bandsOf(stock: Stock): readonly BandThreshold[] {
  const raw = lawSetting(BANDS_KEY[stock]);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as BandThreshold[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    // @quiet a ladder the law wrote that is not JSON bands nothing; the law's own parse names it at projection
    return [];
  }
}

/** The one band reader (D22): a chamber's figure on its own ladder. */
function bandFor(stock: Stock, scalar: number): Band {
  return Band.fromScalar(scalar, bandsOf(stock));
}

/** Centi-units → units. */
function unitsOf(centi: number): number {
  return centi / 100;
}

/**
 * ⭐ The real instant every line, stage and week here is dated by, and every
 * figure is faded to — the clock a vote's close is on (front-page D1), so a
 * roll read as of a close compares one clock with itself (#319).
 */
function realNow(): number {
  return WorldClockApi.wallNowMs();
}

/** Every chamber's stock. */
const STOCKS = Object.keys(CHAMBER_OF_STOCK) as Stock[];

/** The Compact subject a holder answers to — a staged subject to itself — or null. */
function answersTo(fold: LedgerFold, holder: string): string | null {
  return fold.answers.get(holder) ?? (STOCKS.some((s) => fold.staged.has(`${s}|${holder}`)) ? holder : null);
}

/** What a holder is tracked under in {@link StandingLogic.ROLL}: each stock it has standing in, whole and for whoever it answers to. */
function rollKeysOf(fold: LedgerFold, holder: string): string[] {
  const subject = answersTo(fold, holder);
  if (subject === null) return [];
  return STOCKS.filter((s) => fold.holds(s, holder) || fold.staged.has(`${s}|${holder}`)).flatMap((s) => [s, `${s}|${subject}`]);
}

/** ⭐ A line, a link or a stage moved this holder: the roll keeps it where it now stands. */
function keepOnRoll(fold: LedgerFold, holder: string): void {
  TrackedApi.set(StandingLogic.ROLL, holder, rollKeysOf(fold, holder));
}

/** A subject's weighted units in `stock` at `now` (centi-units), over the holders that answer to it. */
function weightedForSubject(fold: LedgerFold, subject: string, stock: Stock, now: number, h: number): number {
  let total = 0;
  for (const holder of TrackedApi.members(StandingLogic.ROLL, `${stock}|${subject}`)) total += fold.weighted(stock, holder, now, h);
  return total;
}

/**
 * ⭐ Fund standing nobody has claimed (front-page D20): the weighted Fund
 * units of every holder the fold has seen answered by nobody that a person
 * could claim by linking — whole units, rounded down. One number, no holder.
 */
function unclaimedFundImpl(): number | null {
  const fold = foldOrNull();
  if (!fold) return null;
  const now = realNow();
  const h = halfLifeS();
  let centi = 0;
  for (const holder of fold.unclaimed) centi += fold.weighted('capital', holder, now, h);
  return Math.max(0, Math.floor(unitsOf(centi)));
}

/** A subject's figure in `stock`, from the fold, now. */
function standingOfImpl(subject: string, stock: Stock): InfluenceStanding {
  const fold = foldOrNull();
  const scalar = fold ? unitsOf(weightedForSubject(fold, subject, stock, realNow(), halfLifeS())) : 0;
  return new InfluenceStanding(subject, stock, scalar, bandFor(stock, scalar));
}

/** An account's roll-up in `stock`: its characters' figures summed (D21 — one ledger for three chambers). */
function standingForAccountImpl(subject: string, members: readonly string[], stock: Stock): InfluenceStanding {
  const fold = foldOrNull();
  let centi = 0;
  if (fold) {
    const now = realNow();
    const h = halfLifeS();
    for (const m of members) centi += weightedForSubject(fold, m, stock, now, h);
  }
  const scalar = unitsOf(centi);
  return new InfluenceStanding(subject, stock, scalar, bandFor(stock, scalar));
}

/**
 * ⭐ See {@link StandingApi.rollOf}. The subjects with standing in the stock
 * come off the tracked roll, and their accounts by the character: a read of who
 * is on it, never of every account.
 */
async function rollImpl(stock: Stock): Promise<RollMember[]> {
  const fold = foldOrNull();
  if (!fold) return [];
  const subjects = new Set<string>();
  for (const holder of TrackedApi.members(StandingLogic.ROLL, stock)) {
    const subject = answersTo(fold, holder);
    if (subject !== null) subjects.add(subject);
  }
  const users = await accountsOfSubjects(subjects);
  const now = realNow();
  const h = halfLifeS();
  return membersFrom(users, (subject) => fold.staged.figureAt(stock, subject, now), (character) => weightedForSubject(fold, character, stock, now, h));
}

/**
 * ⭐⭐ The roll as it stood at `atMs` (#319): the stock's lines written up to
 * that instant, folded apart from the live fold and faded to it. What was
 * earned since is not on it; what was held then is, whatever became of it.
 * ⚠ The rest is read as it is now, because nothing keeps when it changed: the
 * half-life, an era's weight, and which account an outside identity answers to.
 */
async function rollAsOfImpl(stock: Stock, atMs: number): Promise<RollMember[]> {
  const live = foldOrNull();
  const h = halfLifeS();
  const then = new LedgerFold();
  if (active()) {
    const lines = await StandingLine.ofStockUntil(stock, atMs);
    for (const line of lines) foldLine(then, line, h);
    await readEraWeights(then, new Set(lines.flatMap((l) => (l.era ? [l.era] : []))));
  }
  const bySubject = new Map<string, number>();
  for (const holder of then.answers.keys()) {
    const subject = live?.answers.has(holder) ? live.answers.get(holder) ?? null : await answerOf(holder);
    if (subject !== null) bySubject.set(subject, (bySubject.get(subject) ?? 0) + then.weighted(stock, holder, atMs, h));
  }
  const staged = (subject: string): number | null => live?.staged.figureAt(stock, subject, atMs) ?? null;
  const stagedThen = [...(live?.staged.keys() ?? [])].flatMap((key) => (key.startsWith(`${stock}|`) ? [key.slice(stock.length + 1)] : []));
  return membersFrom(await accountsOfSubjects(new Set([...bySubject.keys(), ...stagedThen])), staged, (c) => bySubject.get(c) ?? 0);
}

/** The accounts these characters belong to, oldest first. */
async function accountsOfSubjects(subjects: ReadonlySet<string>): Promise<User[]> {
  const ids = [...subjects].flatMap((s) => (s.startsWith(AVATAR_IDENTITY_PREFIX) ? [s.slice(AVATAR_IDENTITY_PREFIX.length)] : []));
  if (ids.length === 0) return [];
  const users = await User.find<User>({ playerIds: { $in: ids } });
  return users.sort((a, b) => (String(a._id) < String(b._id) ? -1 : 1));
}

/**
 * The accounts as roll members: a staged figure for the Compact character
 * first (floor D31), else its characters' figures summed (centi-units).
 */
function membersFrom(users: readonly User[], staged: (subject: string) => number | null, figure: (character: string) => number): RollMember[] {
  const members: RollMember[] = [];
  for (const user of users) {
    const subject = subjectOfUser(user);
    const id = String(user._id ?? '');
    if (subject === null || id === '') continue;
    const scalar = staged(subject) ?? unitsOf((user.playerIds ?? []).reduce((sum, p) => sum + figure(`${AVATAR_IDENTITY_PREFIX}${p}`), 0));
    if (scalar > 0) members.push({ accountKey: `account:${id}`, subject, scalar });
  }
  return members;
}

// ─────────────────────────── identities ───────────────────────────

/** A git author no account has linked is held as `git:<email>` (D30) — the service word. */
const GIT_HOLDER = 'git';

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
  // ⭐ A git author (`git:<email>`, D30) is the account whose GitLab link
  // holds that email verified — a `contribution` link.
  if (service === GIT_HOLDER) {
    for (const l of await AccountLink.byEmail(id)) {
      if (l.isFor('contribution') && l.userId) return User.findById<User>(l.userId);
    }
    return null;
  }
  // A broadcast platform's identity (`twitch:` · `kick:` · `youtube:<channel>`)
  // resolves through the link that holds it (account links D31).
  const link = await AccountLink.of(service, id);
  if (!link?.userId || !link.isFor('broadcast')) return null;
  return User.findById<User>(link.userId);
}

/**
 * The outside identities an account has linked: its broadcast links
 * (`<service>:<id>`), and each verified email of its contribution links as
 * a git author (`git:<email>`, D30).
 */
async function identitiesOf(user: User): Promise<string[]> {
  if (!user._id) return [];
  const out: string[] = [];
  for (const l of await AccountLink.forUser(user._id)) {
    if (l.isFor('broadcast') && l.externalId) out.push(`${l.provider}:${l.externalId}`);
    if (l.isFor('contribution')) for (const e of l.emails) out.push(`${GIT_HOLDER}:${e.toLowerCase()}`);
  }
  return [...new Set(out)];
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
      const w = (doc?.getData() as { weight?: unknown } | undefined)?.weight;
      if (typeof w === 'number' && Number.isFinite(w) && w >= 0) weight = w;
    } catch (err) {
      // @quiet an unreadable era row counts its standing at weight 1 (the alpha's own), warned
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
function refused(reason: string, facts: RefusalFacts = {}): Extract<StandingAnswer, { ok: false }> {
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

/**
 * The seat whoever is acting exercises over `chamber`'s ledger, or null —
 * its holder, or its vacancy's default holder. Reads the acting person
 * itself: it is never asked about anyone else.
 */
async function keeps(chamber: Chamber): Promise<string | null> {
  // ⭐ Play has no office (Standing Act 1.7, P23): whatever an office row
  // says, no seat keeps it — only the court reverses a Play line.
  if (chamber === 'play') return null;
  const actor = actingStuff();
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
  foldLine(fold, line, halfLifeS());
  if (zone) fold.zone = zone;
  if (line.holder !== undefined && !fold.answers.has(line.holder)) {
    fold.setAnswer(line.holder, await answerOf(line.holder));
  } else if (line.holder !== undefined && fold.answers.get(line.holder) === null && line.units) {
    fold.setAnswer(line.holder, await answerOf(line.holder));
  }
  if (line.holder !== undefined) keepOnRoll(fold, line.holder);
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

/**
 * Only Fund has terms (ruling 14): any other chamber's word is refused.
 *
 * @nothing `null` — the chamber has terms; there is nothing to refuse.
 */
function termsRefusal(chamber: string): StandingAnswer | null {
  if (chamber === 'fund') return null;
  return (['play', 'make'] as string[]).includes(chamber)
    ? refused('standing-no-terms', { chamber })
    : refused('standing-no-chamber', { chamber });
}

async function termsImpl(chamberWord: string): Promise<TermsPage | Extract<StandingAnswer, { ok: false }>> {
  const chamber = chamberOf(chamberWord);
  if (chamber === null) return { ok: false, reason: 'standing-no-chamber', facts: { chamber: chamberWord } };
  // Make's and Play's terms are the law's own provisions (W1); Fund's the posted capital terms.
  if (chamber !== 'fund') return lawTermsImpl(chamber);
  const fold = foldOrNull();
  const draft = await readDraft();
  const state = fold?.terms ?? { state: 'draft' as const };
  const title = draft?.title ?? 'Alpha capital terms';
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
  const seat = await keeps('fund');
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
    const at = realNow();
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
        `Posted: the alpha capital terms, version ${version}, in effect from ${when} — ${rateWords(draft.rate)} unit${draft.rate === 1 ? '' : 's'} per net US dollar.`,
        'Support given while the stream is live now earns capital standing.',
      ],
    };
  });
}

async function withdrawImpl(chamber: string): Promise<StandingAnswer> {
  const no = termsRefusal(chamber);
  if (no) return no;
  const actor = actingStuff();
  const seat = await keeps('fund');
  if (!actor || !seat) return refused('standing-withdraw-not-seat');
  const fold = foldOrNull();
  if (!fold || !active()) return refused('standing-nothing-to-withdraw');
  return serially(async () => {
    if (fold.terms.state !== 'posted') return refused('standing-nothing-to-withdraw');
    const line = await writeLine(fold, {
      stock: 'capital',
      at: realNow(),
      kind: 'withdraw',
      version: fold.terms.version,
      by: await handsOf(actor, seat),
    });
    const when = stampOf(line.at, zoneOf(fold)).time;
    return {
      ok: true,
      lines: [
        `Withdrawn: the alpha capital terms, from ${when}. Nothing mints until terms are posted again.`,
        'Standing already earned is unchanged.',
      ],
    };
  });
}

/** Fund's ticker line while its terms are posted, else null (D17). */
async function fundTickerLineImpl(): Promise<string | null> {
  const fold = foldOrNull();
  if (!fold || fold.terms.state !== 'posted') return null;
  return (await readDraft())?.tickerLine ?? null;
}

// ─────────────────────────── a gift (D5, D6, D11) ───────────────────────────

/** Round half to even (banker's) — units = net × rate. */
function halfEven(x: number): number {
  const r = Math.round(x);
  return Math.abs(x % 1) === 0.5 ? (r % 2 === 0 ? r : r - 1) : r;
}



/** Why a gift earns nothing, in the held line's words. */
const HELD_WHY: Record<Exclude<CapitalOutcome, 'minted'>, string> = {
  'off-air': 'given off air',
  'no-terms': 'no terms were posted',
  'not-usd': 'not US dollars',
  unpriced: 'no price is posted for it',
  anonymous: 'given anonymously',
};

// ─────────────────────────── a holder is told (the inbox build, D14) ───────────────────────────

/** Cents as a line says them: `$25`, `$4.99`. */
function moneyWords(cents: number): string {
  return cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`;
}

/** Centi-units as a line says them: `12`, `2.49`. */
function figureWords(centi: number): string {
  return centi % 100 === 0 ? String(centi / 100) : (centi / 100).toFixed(2);
}

/** A list in words: `Twitch`, `Twitch and YouTube`, `Twitch, YouTube and Kick`. */
function listWords(words: readonly string[]): string {
  return words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]!}`;
}

/** What was given, in cents: what they paid, or what reached the project where the platform says no price. */
function givenOf(line: StandingLine): number {
  return line.money?.paid ?? line.money?.net ?? 0;
}

/** A gift that counts for somebody: minted, and not since reversed. */
function countsNow(fold: LedgerFold, line: StandingLine): boolean {
  return line.kind === 'gift' && line.outcome === 'minted' && (line.units ?? 0) > 0 && !fold.reversedBy.has(line.n);
}

/** What a line adds to the figure `standing` shows, in centi-units: its units at its era's weight. */
function weightedUnits(fold: LedgerFold, line: StandingLine): number {
  return Math.round((line.units ?? 0) * (fold.eraWeight.get(line.era ?? '') ?? 1));
}

/**
 * ⭐ Tell an account its support is standing now: one line for them all,
 * however many gifts. Its figures are the ledger's own; it says the sum given
 * and the platforms, and the entry holds nothing more (B9).
 */
async function tellAttached(fold: LedgerFold, userId: string, lines: readonly StandingLine[]): Promise<void> {
  const gifts = lines.filter((l) => countsNow(fold, l));
  if (gifts.length === 0) return;
  const platforms = [...new Set(gifts.map((l) => SERVICE_WORDS[l.source?.service ?? ''] ?? l.source?.service ?? 'the stream'))].sort();
  await SocialApi.notice(userId, {
    kind: STANDING_NEWS,
    reason: platforms.length === 1 ? 'standing-attached' : 'standing-attached-many',
    facts: {
      units: figureWords(gifts.reduce((sum, l) => sum + weightedUnits(fold, l), 0)),
      money: moneyWords(gifts.reduce((sum, l) => sum + givenOf(l), 0)),
      platforms: listWords(platforms),
    },
    opens: { runs: 'standing' },
  });
}

/** The account that answers for `line`'s holder, or null: a gift nobody has claimed is nobody's. */
async function accountAnsweringFor(fold: LedgerFold, line: StandingLine): Promise<string | null> {
  const subject = line.holder === undefined ? null : (fold.answers.get(line.holder) ?? null);
  return subject === null ? null : ((await accountOfCharacter(subject))?._id ?? null);
}

/** Tell the account a gift counted for that it was reversed; a gift that counted for nobody tells nobody. */
async function tellReversed(fold: LedgerFold, line: StandingLine): Promise<void> {
  const userId = line.kind === 'gift' ? await accountAnsweringFor(fold, line) : null;
  if (userId === null) return;
  await SocialApi.notice(userId, {
    kind: STANDING_NEWS,
    reason: 'standing-reversed',
    facts: { units: figureWords(weightedUnits(fold, line)), money: moneyWords(givenOf(line)) },
    opens: { runs: 'standing' },
  });
}

async function recordImpl(gift: FundGift): Promise<void> {
  const fold = foldOrNull();
  if (!fold || !active()) return;
  const minted = await writeGift(fold, gift);
  if (minted === undefined) return;
  // Told once it is written, outside the writer's turn: a giver whose account
  // already answers for it. An unlinked giver is told when they link.
  const userId = await accountAnsweringFor(fold, minted);
  if (userId !== null) await tellAttached(fold, userId, [minted]);
}

/** Write one gift, and the match it earns the founder; the line, when it is standing for whoever gave it. */
async function writeGift(fold: LedgerFold, gift: FundGift): Promise<StandingLine | undefined> {
  const { source, value, holder } = gift;
  return serially(async () => {
    if (source.eventId && (await StandingLine.ofEvent(source.service, source.eventId))) return;
    const terms = fold.terms;
    let outcome: CapitalOutcome;
    if (!value.ok) outcome = value.outcome;
    else if (holder === undefined) outcome = 'anonymous';
    else if (gift.onAir === null) outcome = 'off-air';
    else if (terms.state !== 'posted') outcome = 'no-terms';
    else outcome = 'minted';
    const rate = terms.state === 'posted' ? terms.rate : undefined;
    const era = terms.state === 'posted' ? terms.era : 'alpha';
    const units = outcome === 'minted' && value.ok && rate !== undefined ? halfEven(value.net * rate) : undefined;
    const line = await writeLine(fold, {
      stock: 'capital',
      at: gift.at,
      kind: 'gift',
      ...(holder !== undefined ? { holder } : {}),
      ...(gift.display ? { display: gift.display } : {}),
      source,
      money: value.ok
        ? {
            currency: 'USD',
            ...(value.paid !== undefined ? { paid: value.paid } : {}),
            ...(value.kept !== undefined ? { kept: value.kept } : {}),
            net: value.net,
          }
        : { currency: value.currency, ...(value.amount !== undefined ? { amount: value.amount } : {}) },
      ...(value.ok ? { split: value.split } : {}),
      ...(gift.onAir ? { broadcast: { title: gift.onAir.title, startedAt: gift.onAir.startedAt } } : {}),
      ...(terms.state === 'posted' ? { terms: { version: terms.version, rate: terms.rate } } : {}),
      era,
      ...(units !== undefined ? { units } : {}),
      outcome,
      label: outcome === 'minted' ? gift.label : gift.heldLabel,
      ...(gift.words !== undefined ? { words: gift.words } : {}),
      ...(gift.onAir ? { zone: gift.onAir.zone } : {}),
    });
    if (outcome !== 'minted' || units === undefined || holder === PRIME_HOLDER) return;
    // The founding-supporter deed, at once when the giver is in the world (D12).
    const answered = fold.answers.get(holder ?? '') ?? null;
    if (answered) await grantDeed(fold, answered);
    // ⭐ The founder's match (ruling 11): every minted supporter unit, held
    // gifts included — but not the founder's own gift.
    const founder = await answerOf(CHARTER_MATCH_HOLDER);
    if (founder !== null && answered === founder) return line;
    await writeLine(fold, {
      stock: 'capital',
      at: gift.at,
      kind: 'match',
      holder: CHARTER_MATCH_HOLDER,
      cites: line.n,
      era,
      units,
      ...(line.terms ? { terms: line.terms } : {}),
      ...(gift.onAir ? { zone: gift.onAir.zone } : {}),
    });
    if (!fold.plusOne) {
      await writeLine(fold, {
        stock: 'capital',
        at: gift.at,
        kind: 'plus-one',
        holder: CHARTER_MATCH_HOLDER,
        era,
        units: 100,
        ...(gift.onAir ? { zone: gift.onAir.zone } : {}),
      });
    }
    return line;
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

/** A line's id as the ledger prints it: its chamber's letter and its number (`#f-1031`, `#m-0007`, `#p-0001`; D22). */
function refOf(n: number, stock: Stock): string {
  return `#${CHAMBER_OF_STOCK[stock][0]}-${String(n).padStart(4, '0')}`;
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
  const head = `${refOf(line.n, line.stock ?? 'capital')}  ${line.day}`;
  const units = line.units ?? 0;
  switch (line.kind) {
    case 'gift': {
      if (line.outcome !== 'minted') {
        return `${head}  ${line.label ?? 'support'} — ${HELD_WHY[(line.outcome ?? 'unpriced') as Exclude<CapitalOutcome, 'minted'>]}: support, earns no standing`;
      }
      const show = line.broadcast?.title ? `${line.broadcast.title} · ` : '';
      const rate = line.terms ? rateWords(line.terms.rate) : '1';
      return `${head}  ${show}${line.label ?? ''}  ${line.words ?? ''} · ×${rate} → ${unitWords(units)}`;
    }
    case 'match': {
      const gift = line.cites !== undefined ? byN.get(line.cites) : undefined;
      const who = gift ? await nameOfHolder(fold, gift.holder, gift.display) : 'a supporter';
      const what = gift?.label ?? 'gift';
      return `${head}  matched: ${who}'s ${what} (${line.cites !== undefined ? refOf(line.cites, 'capital') : '?'}), founding charter term 3 → ${unitWords(units)}`;
    }
    case 'award': {
      const office = line.by?.seat ? await CompactApi.seatWords(line.by.seat) : 'an office';
      return `${head}  awarded by ${office}: ${line.reason ?? 'merit'} (${chamberWords(CHAMBER_OF_STOCK[line.stock ?? 'labor'])}) → ${unitWords(units)}`;
    }
    case 'draw':
      // `--held` lays a held draw out itself (`heldDrawRow`); this is the fallback.
      return line.outcome === 'unlinked' ? `${head}  draw  held for an unlinked author` : `${head}  ${line.kind}`;
    case 'plus-one':
      return `${head}  plus one: the founder's majority, founding charter term 3 → ${unitWords(units)}`;
    case 'reversal': {
      const filed = line.by ? ', filed by the Receiver-General' : '';
      const ref = line.reference ? ` (${line.reference})` : '';
      return `${head}  reversal of ${line.cites !== undefined ? refOf(line.cites, line.stock ?? 'capital') : '?'}: ${line.reason ?? 'reversed'}${ref}${filed} → ${unitWords(units)}`;
    }
    default:
      return `${head}  ${line.kind}`;
  }
}

/** The holders the acting account answers for: its linked identities, and the charter's match when it receives it. */
async function holdersOfAccount(user: User): Promise<string[]> {
  const holders = await identitiesOf(user);
  // Make and Play lines are held by the account's characters (ruling 16):
  // its Compact character's, and every other's (D21 — the account's).
  const compact = subjectOfUser(user);
  if (compact) holders.push(compact);
  for (const id of user.playerIds ?? []) {
    const subject = `${AVATAR_IDENTITY_PREFIX}${id}`;
    if (subject !== compact) holders.push(subject);
  }
  const beneficiary = await CompactApi.charterBeneficiary();
  if (beneficiary && beneficiary.userId === String(user._id ?? '')) holders.push(CHARTER_MATCH_HOLDER);
  return holders;
}

const LEDGER_HEAD = [
  'Your capital ledger — alpha capital standing. It votes now. It may not count after Ratification —',
  'that is decided at Ratification. Your gift and your founding-supporter mark are permanent.',
];

/** What each fact the law pays for is called on a line (the requirements' names). */
const FACT_LABEL: Readonly<Record<StandingFactKind, string>> = {
  'first-arrival': 'membership',
  'first-walk': 'found',
  'report-resolved': 'moderation pay',
};

/** A law's title as a line cites it — *Standing Act*. */
function shortTitle(title: string): string {
  return title.replace(/^The\s+/, '');
}

/** Signed units as a Make or Play line prints them (`+10`, `−2.5`). */
function signedUnits(centi: number): string {
  const abs = Math.abs(centi) / 100;
  const words = Number.isInteger(abs) ? String(abs) : String(Number(abs.toFixed(2)));
  return `${centi < 0 ? '−' : '+'}${words}`;
}

/** The award clause a line was paid under (its citation and, for a fact, its trigger), or null. */
function clauseOf(clauses: readonly AwardClause[], line: StandingLine): AwardClause | null {
  return clauses.find((c) => c.getCitation() === line.rule) ?? null;
}

/** A Make or Play line's columns: id · date · what · units · why (the requirements' transcript). */
async function columnsOf(line: StandingLine, clauses: readonly AwardClause[], draws: ReadonlyMap<string, DrawRule> = new Map()): Promise<string[]> {
  const stock = line.stock ?? 'capital';
  const date = line.day.slice(5);
  const units = signedUnits(line.units ?? 0);
  const clause = clauseOf(clauses, line);
  if (line.kind === 'draw') return drawColumnsOf(line, draws);
  if (line.kind === 'award' && clause?.getTrigger() === 'first-walk') {
    // A milestone (B.2): "Dave's Bar found · Standing Act — first walked into Dave's Bar".
    const place = line.label ?? clause.getPlace() ?? '';
    return [refOf(line.n, stock), date, `${place} ${FACT_LABEL['first-walk']}`, units, `${shortTitle(clause.getRef().title)} — first walked into ${place}`];
  }
  if (line.kind === 'award' && clause && clause.getTrigger() !== 'merit') {
    const trigger = clause.getTrigger() as StandingFactKind;
    const label = FACT_LABEL[trigger] ?? clause.getRef().provision;
    const fact = trigger.replace(/-/g, ' ');
    const why = `${shortTitle(clause.getRef().title)} — ${fact}${line.fades === false ? ' · never fades' : ''}`;
    return [refOf(line.n, stock), date, label, units, why];
  }
  if (line.kind === 'award') {
    const office = line.by?.seat ? await CompactApi.seatWords(line.by.seat) : 'an office';
    return [refOf(line.n, stock), date, 'merit award', units, `"${line.reason ?? ''}" · ${office}`];
  }
  if (line.kind === 'reversal') {
    const of = line.cites !== undefined ? refOf(line.cites, stock) : '?';
    return [refOf(line.n, stock), date, `reversal of ${of}`, units, line.reason ?? ''];
  }
  return [refOf(line.n, stock), date, line.kind, units, ''];
}

/** Rows of columns, each column padded to its widest cell (two spaces between). */
function tabulate(rows: readonly string[][]): string[] {
  const widths: number[] = [];
  for (const row of rows) row.forEach((cell, i) => (widths[i] = Math.max(widths[i] ?? 0, cell.length)));
  return rows.map((row) =>
    row
      .map((cell, i) => (i === row.length - 1 ? cell : cell.padEnd((widths[i] ?? 0) + 2)))
      .join('')
      .trimEnd(),
  );
}

/** Is the line one a ledger lists (not a terms act; a gift only when minted)? */
function listed(l: StandingLine): boolean {
  // A line that only records a debt earns nothing: `standing` shows the debt (D19).
  if (l.kind === 'trope' && !l.units && (l.debt ?? 0) > 0) return false;
  // A pledge and its release count toward nobody — the pledge book shows them (D13).
  if (l.kind === 'pledge' || l.kind === 'release') return false;
  // A draw held for an unlinked author earns nothing: `--held` shows it (D11).
  if (l.outcome === 'unlinked') return false;
  return l.kind === 'gift' ? l.outcome === 'minted' : l.kind !== 'post' && l.kind !== 'withdraw' && l.kind !== 'close';
}

/** A trope's title as a ledger names it: *the Word Kept*, *Keeping the Peace*. */
function tropeLabel(title: string): string {
  return title.replace(/^The\s+/, 'the ');
}

/**
 * ⭐ A holder's trope lines, one row per (provision, week) (D20): the
 * group's first line names it, its units summed, its matches counted —
 * `#p-1184  week of 12-20  the Word Kept  +3  Schedule C.3 · 1 match`.
 * Never which act, never with whom (the receipt's rule: counts by week).
 */
function tropeRows(lines: readonly StandingLine[], entries: readonly ScheduleEntry[]): Map<number, string[]> {
  const groups = new Map<string, StandingLine[]>();
  for (const l of lines) {
    if (l.kind !== 'trope') continue;
    const key = `${l.rule ?? ''}|${l.week ?? ''}`;
    groups.set(key, [...(groups.get(key) ?? []), l]);
  }
  const rows = new Map<number, string[]>();
  for (const group of groups.values()) {
    const first = group.reduce((a, b) => (b.n < a.n ? b : a));
    const newest = group.reduce((a, b) => (b.n > a.n ? b : a));
    const entry = entries.find((e) => e.getCitation() === first.rule);
    const provision = entry ? `Schedule ${entry.getRef().provision}` : (first.rule ?? '');
    const centi = group.reduce((sum, l) => sum + (l.units ?? 0), 0);
    const matches = `${group.length} match${group.length === 1 ? '' : 'es'}`;
    rows.set(newest.n, [
      refOf(first.n, first.stock ?? 'consumer'),
      `week of ${(first.week ?? first.day).slice(5)}`,
      tropeLabel(first.label ?? ''),
      signedUnits(centi),
      `${provision} · ${matches}`,
    ]);
  }
  return rows;
}

/**
 * ⭐ A holder's moderation pay, one row per (provision, week) (D20) — the
 * group's first line names it, its units summed, its reports counted:
 * `#m-0031  week of 12-20  moderation pay  +160  Standing Act Sched. B.1 ·
 * 8 reports resolved and standing`.
 */
function payRows(lines: readonly StandingLine[], clauses: readonly AwardClause[]): Map<number, string[]> {
  const groups = new Map<string, StandingLine[]>();
  for (const l of lines) {
    if (l.kind !== 'award' || clauseOf(clauses, l)?.getTrigger() !== 'report-resolved') continue;
    const key = `${l.rule ?? ''}|${l.week ?? l.day}`;
    groups.set(key, [...(groups.get(key) ?? []), l]);
  }
  const rows = new Map<number, string[]>();
  for (const group of groups.values()) {
    const first = group.reduce((a, b) => (b.n < a.n ? b : a));
    const newest = group.reduce((a, b) => (b.n > a.n ? b : a));
    const ref = clauseOf(clauses, first)!.getRef();
    const centi = group.reduce((sum, l) => sum + (l.units ?? 0), 0);
    const reports = `${group.length} report${group.length === 1 ? '' : 's'} resolved and standing`;
    rows.set(newest.n, [
      refOf(first.n, first.stock ?? 'labor'),
      `week of ${(first.week ?? first.day).slice(5)}`,
      FACT_LABEL['report-resolved'],
      signedUnits(centi),
      `${shortTitle(ref.title)} Sched. ${ref.provision} · ${reports}`,
    ]);
  }
  return rows;
}

/**
 * The acting person's own lines (`standing --ledger [--chamber]`), newest
 * first, every chamber — or one; `held`, Fund's gifts that earn nothing.
 * Make and Play lines in columns; Fund's in its terms' words (D20, D22).
 */
async function ledgerImpl(which: 'ledger' | 'held', chamberWord?: string): Promise<StandingAnswer> {
  const chamber = chamberWord === undefined ? null : chamberOf(chamberWord);
  if (chamberWord !== undefined && chamber === null) return refused('standing-no-chamber', { chamber: chamberWord });
  const fold = foldOrNull();
  const user = await actingAccount();
  const holders = fold && user && active() ? await holdersOfAccount(user) : [];
  // A hold of yours that has ended since: its pledge settles before you read (D14).
  if (fold && holders.length > 0) await reconcile(fold, new Set(holders));
  const lines = holders.length > 0 ? await StandingLine.ofHolders(holders) : [];
  if (which === 'held') {
    // Fund's gifts that earn nothing, and Make held for an unlinked author —
    // a git identity's draw from before its account linked it (D11).
    const held = lines.filter((l) => (l.kind === 'gift' && l.outcome !== 'minted') || l.outcome === 'unlinked');
    if (held.length === 0) return { ok: true, lines: ["Nothing held — your linked accounts' support is all counted."] };
    const draws = held.some((l) => l.kind === 'draw') ? await drawRules() : new Map<string, DrawRule>();
    return {
      ok: true,
      lines: await Promise.all(held.map((l) => (l.kind === 'draw' ? heldDrawRow(l, draws) : wordLine(fold!, l, new Map())))),
    };
  }
  const stocks: Stock[] = chamber ? [STOCK_OF_CHAMBER[chamber]] : ['consumer', 'labor', 'capital'];
  const counted = lines.filter((l) => listed(l) && stocks.includes(l.stock ?? 'capital')).sort((a, b) => b.n - a.n);
  if (counted.length === 0) {
    if (chamber === 'fund') {
      return { ok: true, lines: ["No capital yet. Support given while the stream is live, from an account you've linked, counts here."] };
    }
    return refused('standing-ledger-empty', { chamber: chamber ?? 'make' });
  }
  const cited = await Promise.all(
    [...new Set(counted.map((l) => l.cites).filter((n): n is number => n !== undefined))].map((n) => StandingLine.numbered(n)),
  );
  const byN = new Map(cited.filter((l): l is StandingLine => l !== null).map((l) => [l.n, l]));
  // Make and Play in columns (one table), Fund in its own words — kept in order, newest first.
  const table = counted.filter((l) => (l.stock ?? 'capital') !== 'capital');
  const catalogue = table.some((l) => l.rule !== undefined) ? await laws() : null;
  const clauses = catalogue ? await catalogue.awards() : [];
  // Trope lines fold into one row per provision and week (D20), shown where the newest falls.
  const grouped = new Map([...tropeRows(table, catalogue ? await catalogue.schedule() : []), ...payRows(table, clauses)]);
  const shown = table.filter((l) => (l.kind !== 'trope' && clauseOf(clauses, l)?.getTrigger() !== 'report-resolved') || grouped.has(l.n));
  const draws = table.some((l) => l.kind === 'draw') ? await drawRules() : new Map<string, DrawRule>();
  const cells = await Promise.all(shown.map(async (l) => grouped.get(l.n) ?? (await columnsOf(l, clauses, draws))));
  const rows = tabulate(cells);
  const rowOf = new Map(shown.map((l, i) => [l.n, rows[i] ?? '']));
  const hidden = new Set(table.filter((l) => !rowOf.has(l.n)).map((l) => l.n));
  const out: string[] = chamber === 'fund' ? [...LEDGER_HEAD] : [];
  for (const l of counted) {
    if (hidden.has(l.n)) continue;
    out.push(rowOf.get(l.n) ?? (await wordLine(fold!, l, byN)));
  }
  return { ok: true, lines: out };
}

// ─────────────────────────── facts the law pays for (D12) ───────────────────────────

// ─────────────────────────── accounts, debt, telling (D18, D19) ───────────────────────────

/** An account as a payment reads it: its key, its Compact character, every character's identity. */
interface PayingAccount {
  key: string;
  holder: string;
  members: string[];
}

/** A user as a paying account, or null (anonymous, or no Compact character to hold the line). */
function payingAccountOf(user: User | null): PayingAccount | null {
  if (!user || user.anonymous || !user._id) return null;
  const holder = subjectOfUser(user);
  if (!holder) return null;
  const members = (user.playerIds ?? []).map((id) => `${AVATAR_IDENTITY_PREFIX}${id}`);
  if (!members.includes(holder)) members.push(holder);
  return { key: `account:${String(user._id)}`, holder, members };
}

/** The account a played character belongs to, or null — an NPC, a guest, nobody. */
async function accountOfCharacter(identity: string): Promise<User | null> {
  if (!identity.startsWith(AVATAR_IDENTITY_PREFIX)) return null;
  const playerId = identity.slice(AVATAR_IDENTITY_PREFIX.length);
  if (!playerId) return null;
  const body = PlayerApi.findAvatarByPlayerId(playerId);
  const live = body && SecurityApi.projectAcross(body, undefined, () => body.getUser());
  if (live) return live.anonymous ? null : live;
  return (await User.find<User>({ playerIds: playerId }))[0] ?? null;
}

/**
 * The account a party to a match answers to: a played character's own, an
 * institution's through its proprietor (D18), else null — an NPC, an
 * unowned house, nobody loaded.
 */
async function accountOfParty(identity: string): Promise<User | null> {
  const own = await accountOfCharacter(identity);
  if (own) return own;
  const body = StuffApi.findByIdentityPath(identity)[0] ?? StuffApi.findByTemplatePath(identity) ?? null;
  if (!body || !MixinApi.isOrganization(body)) return null;
  const proprietor = body.getProprietor();
  return proprietor ? accountOfCharacter(proprietor) : null;
}

/** An account's outstanding Play debt now (centi-units, decayed), over every character it holds lines on. */
function debtNowOf(fold: LedgerFold, members: readonly string[]): number {
  const now = realNow();
  const h = halfLifeS();
  return members.reduce((sum, m) => sum + fold.debtOf(m, now, h), 0);
}

/** A law number this build reads (D4: absent law — null, and the pass it gates does not run). */
function lawNumber(key: string): number | null {
  const raw = lawSetting(key);
  if (raw === null || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/**
 * Tell a character a line the law's pay produced — only a body in the world
 * hears it (P17: the person it is about, never a broadcast). A row that is
 * not shipped says nothing (a telling the surface does not give is not
 * invented here).
 */
async function tellSelf(identity: string, reason: string, facts: Record<string, string | number>): Promise<void> {
  const body = StuffApi.findByIdentityPath(identity)[0];
  if (!body || !MixinApi.isSensor(body)) return;
  const worded = await CommandApi.wordReason(reason, facts);
  if (worded === null) return;
  MessageApi.scene(body).topic(worded.topic).toSelf(worded.line).send();
}

/** Is `path` the place `at` names, or inside it (a milestone's prefix, by whole segments)? */
function within(path: string, at: string): boolean {
  const root = at.length > 1 ? at.replace(/\/+$/, '') : at;
  return path === root || path.startsWith(`${root}/`);
}

// ─────────────────────────── facts the law pays for (D12) ───────────────────────────

/** Who a fact pays: its account, resolved — the arriving body names its own; a walker is looked up. */
async function whoseFact(fact: StandingFact): Promise<PayingAccount | null> {
  if (fact.kind === 'first-arrival') {
    if (!fact.account?.startsWith('account:')) return null;
    // The arriving body named its own account and Compact character (the gate checked both).
    const user = await User.findById<User>(fact.account.slice('account:'.length));
    const members = payingAccountOf(user)?.members ?? [fact.subject];
    return { key: fact.account, holder: fact.subject, members };
  }
  return payingAccountOf(await accountOfCharacter(fact.subject));
}

/**
 * ⭐ A fact the law pays for (D12): every award clause whose trigger is the
 * fact's kind writes one `award` line — its `rule` the clause, its `act` the
 * fact — held by the account's Compact character. A clause that pays `once`
 * pays once per act, ever (the fold's paid set, checked inside the one
 * writer); a milestone's act names its place too (B.2's three clauses share
 * one citation). A `fades: false` clause's line never fades; any other Play
 * line pays the account's debt first (D19). A milestone is announced, once,
 * to the walker (`standing-milestone`). Absent law — nothing is paid (D4).
 * Answers how many lines it wrote.
 */
async function factImpl(fact: StandingFact): Promise<number> {
  const fold = foldOrNull();
  if (!fold || !active()) return 0;
  const clauses = await (await laws()).awards(fact.kind);
  if (clauses.length === 0) return 0;
  if (fact.kind === 'report-resolved') return reportResolved(fold, fact, clauses);
  const who = await whoseFact(fact);
  if (!who) return 0;
  const found: string[] = [];
  const wrote = await serially(async () => {
    let n = 0;
    for (const clause of clauses) {
      const amount = clause.getAmount();
      const chamber = chamberOf(clause.getChamber());
      if (amount === null || !(amount > 0) || chamber === null || chamber === 'fund') continue;
      const at = clause.getAt();
      if (at !== null && !(fact.place && within(fact.place, at))) continue;
      if (at === null && fact.kind === 'first-walk') continue;
      const act = at === null ? `${fact.kind}:${who.key}` : `${fact.kind}:${who.key}@${at}`;
      if (clause.isOnce() && fold.paid.has(`${clause.getCitation()}|${act}`)) continue;
      const centi = Math.round(amount * 100);
      const debtPaid = chamber === 'play' && clause.fades() ? Math.min(centi, Math.round(debtNowOf(fold, who.members))) : 0;
      const place = clause.getPlace();
      await writeLine(fold, {
        stock: STOCK_OF_CHAMBER[chamber],
        at: realNow(),
        kind: 'award',
        holder: who.holder,
        units: centi,
        rule: clause.getCitation(),
        act,
        ...(place !== null ? { label: place } : {}),
        ...(debtPaid > 0 ? { debtPaid } : {}),
        ...(clause.fades() ? {} : { fades: false }),
      });
      if (fact.kind === 'first-walk' && place !== null) found.push(place);
      n += 1;
    }
    return n;
  });
  // A milestone announces once (the line is its once-ness): "You've found Dave's Bar."
  for (const place of found) await tellSelf(fact.subject, 'standing-milestone', { place });
  return wrote;
}

// ─────────────────────────── pledges and moderation pay (D13–D15) ───────────────────────────

/** The standing week `at` falls in, or null — absent law, nothing that counts by the week pays (D4). */
function weekAt(at: number): StandingWeekSpan | null {
  return new StandingWeek(lawSetting(AppSettingKeys.standingWeekOpens)).weekOf(at);
}

/** A whole number as a person reads it (`2,000`). */
function countWords(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

/** The last segment of a body's path — the word a person types for it (`/compact/executive` → `executive`). */
function leafOf(path: string): string {
  return path.replace(/\/+$/, '').split('/').pop() ?? path;
}

/** The members a holder's account answers for (the holder alone when it answers to none). */
async function membersOf(holder: string): Promise<string[]> {
  return payingAccountOf(await accountOfCharacter(holder))?.members ?? [holder];
}

/**
 * ⭐ Mint Make under `clause` (D14, D15): one `award` line to `holder`,
 * cut to what the clause's weekly cap leaves in the week it mints in — a
 * cut line says `capped` — citing the pledge it keeps, if any. Absent the
 * law's week a capped clause mints nothing (D4). Call inside `serially`.
 */
async function mintUnder(
  fold: LedgerFold,
  clause: AwardClause | null,
  holder: string,
  centi: number,
  extra: Partial<StandingLineFields> & { rule: string },
): Promise<StandingLine | null> {
  const at = realNow();
  const week = weekAt(at);
  const cap = clause?.getCap() ?? null;
  if (week === null && cap !== null) return null;
  let units = centi;
  if (cap !== null && week !== null) {
    const members = await membersOf(holder);
    const minted = (await StandingLine.ofHolders(members))
      .filter((l) => l.kind === 'award' && l.rule === extra.rule && l.week === week.name)
      .reduce((sum, l) => sum + (l.units ?? 0), 0);
    units = Math.max(0, Math.min(centi, Math.round(cap * 100 - minted)));
  }
  return writeLine(fold, {
    stock: 'labor',
    at,
    kind: 'award',
    holder,
    units,
    ...(week !== null ? { week: week.name } : {}),
    ...(units < centi ? { outcome: 'capped' as const } : {}),
    ...extra,
  });
}

/**
 * ⭐ A report resolved from a moderation seat (D14): B.1 pays the resolver's
 * account Make for each report resolved from a seat of its bodies — at once
 * when the resolution stands already (a dismissal, a release, an act with
 * no hold), else pledged by the seat's organization until the hold or its
 * case is final. One resolution pays once. A seat no clause names pays
 * nothing here (a private seat earns Play, through the schedule — D17).
 */
async function reportResolved(fold: LedgerFold, fact: StandingFact, clauses: readonly AwardClause[]): Promise<number> {
  const { seat, act } = fact;
  if (!seat || !act) return 0;
  const paying = clauses.filter((c) => c.getChamber() === 'make' && c.getBodies().includes(seat) && (c.getAmount() ?? 0) > 0);
  if (paying.length === 0) return 0;
  const who = await whoseFact(fact);
  if (!who) return 0;
  return serially(async () => {
    let n = 0;
    for (const clause of paying) {
      const rule = clause.getCitation();
      const pledged = [...fold.pledges.values()].some((p) => p.rule === rule && p.act === act);
      if (pledged || fold.paid.has(`${rule}|${act}`)) continue;
      const centi = Math.round((clause.getAmount() ?? 0) * 100);
      if (fact.final === true) {
        // The seat's body rides the line: its receipt names the seat (W9).
        if (await mintUnder(fold, clause, who.holder, centi, { rule, act, body: seat })) n += 1;
        continue;
      }
      await writeLine(fold, { stock: 'labor', at: realNow(), kind: 'pledge', holder: who.holder, body: seat, units: centi, rule, act });
      n += 1;
    }
    return n;
  });
}

/**
 * Close one pledge (D13): `stands` mints it under its clause (a merit
 * award's line keeps its reason and its office); `lifted` releases it.
 * Call inside `serially`.
 */
async function settleOne(fold: LedgerFold, pledge: Pledge, outcome: Settlement, clauses: readonly AwardClause[]): Promise<void> {
  if (!fold.pledges.has(pledge.n)) return;
  const closes = { rule: pledge.rule, cites: pledge.n, ...(pledge.act !== undefined ? { act: pledge.act } : {}) };
  if (outcome === 'lifted') {
    await writeLine(fold, { stock: 'labor', at: realNow(), kind: 'release', holder: pledge.holder, body: pledge.body, ...closes });
    return;
  }
  const line = await StandingLine.numbered(pledge.n);
  await mintUnder(fold, clauses.find((c) => c.getCitation() === pledge.rule) ?? null, pledge.holder, pledge.units, {
    ...closes,
    body: pledge.body,
    ...(line?.display ? { display: line.display } : {}),
    ...(line?.reason !== undefined ? { reason: line.reason } : {}),
    ...(line?.by ? { by: line.by } : {}),
  });
}

/**
 * ⭐ Reverse the Play an act's beat paid (D17): a lifted act's *Keeping the
 * Peace* line — every trope line keyed on the beat's act, each by a
 * reversal citing it (what paid debt stays paid). Call inside `serially`.
 */
async function reversePlayOf(fold: LedgerFold, beatAct: string): Promise<void> {
  for (const line of await StandingLine.find<StandingLine>({ kind: 'trope', stock: 'consumer', act: beatAct })) {
    const credit = (line.units ?? 0) - (line.debtPaid ?? 0);
    if (credit <= 0 || fold.reversedBy.has(line.n) || line.holder === undefined) continue;
    await writeLine(fold, { stock: 'consumer', at: realNow(), kind: 'reversal', holder: line.holder, cites: line.n, units: -credit });
  }
}

/** ⭐ A pledged resolution came out (D14): mint or release its pledge; a lifted act's Play is reversed (D17). */
async function settledImpl(act: string, outcome: Settlement, beatAct?: string): Promise<void> {
  const fold = foldOrNull();
  if (!fold || !active()) return;
  const clauses = await (await laws()).awards();
  await serially(async () => {
    for (const pledge of [...fold.pledges.values()].filter((p) => p.act === act)) await settleOne(fold, pledge, outcome, clauses);
    if (outcome === 'lifted' && beatAct) await reversePlayOf(fold, beatAct);
  });
}

/** The moderation entry a pledge's act names (`moderation:41` → 41), or null. */
function entryOf(act: string | undefined): number | null {
  const m = /^moderation:(\d+)$/.exec(act ?? '');
  return m ? Number(m[1]) : null;
}

/**
 * ⭐ Reconcile on read (D14): ask the moderation record which outstanding
 * resolutions have become final — a hold that ended unchallenged, a case
 * that closed — and settle them. No timer: the pledge book, the holder's
 * ledger and the week's close each run it first. `only` narrows it to some
 * holders (a holder's own ledger).
 */
async function reconcile(fold: LedgerFold, only?: ReadonlySet<string>): Promise<void> {
  const open = [...fold.pledges.values()].filter((p) => entryOf(p.act) !== null && (!only || only.has(p.holder)));
  if (open.length === 0) return;
  const entries = open.map((p) => entryOf(p.act)!);
  const finality = await ModerationApi.finalityOf(entries);
  const clauses = await (await laws()).awards();
  // ⭐ A lift found on read reverses the act's Play as the court's does
  // (D17): the beat's act is the moderation row's own.
  const lifted = entries.filter((n) => finality[n] === 'lifted');
  const beatActs = new Map<number, string>();
  if (lifted.length > 0) {
    for (const row of await ModerationEvent.find<ModerationEvent>({ n: { $in: lifted } })) {
      if (row.actId) beatActs.set(row.n, row.actId);
    }
  }
  await serially(async () => {
    for (const pledge of open) {
      const n = entryOf(pledge.act)!;
      const outcome = finality[n];
      if (outcome === 'stands' || outcome === 'lifted') await settleOne(fold, pledge, outcome, clauses);
      const beatAct = beatActs.get(n);
      if (outcome === 'lifted' && beatAct) await reversePlayOf(fold, beatAct);
    }
  });
}

/**
 * One group of the pledge book: the clauses that pledge for one purpose —
 * moderation pay's bodies, or the executive's merit awards — and the word
 * a person reads it by.
 */
interface PledgeGroup {
  word: string;
  merit: boolean;
  rules: Set<string>;
  bodies: string[];
  ceiling: number | null;
}

/** The pledge book's groups, from the law (D13): B.1's bodies as `moderation`; each pledging body by its own word. */
function pledgeGroups(clauses: readonly AwardClause[]): PledgeGroup[] {
  const groups = new Map<string, PledgeGroup>();
  for (const clause of clauses) {
    const by = clause.getPledgedBy();
    const word = by !== null ? leafOf(by) : clause.getTrigger() === 'report-resolved' ? 'moderation' : null;
    if (word === null) continue;
    const group = groups.get(word) ?? { word, merit: by !== null, rules: new Set<string>(), bodies: [], ceiling: null };
    group.rules.add(clause.getCitation());
    group.bodies.push(...(by !== null ? [by] : clause.getBodies()));
    if (clause.getCeiling() !== null) group.ceiling = (group.ceiling ?? 0) + (clause.getCeiling() ?? 0);
    groups.set(word, group);
  }
  return [...groups.values()];
}

/** Outstanding centi-units and pledges in a group. */
function outstandingIn(fold: LedgerFold, group: PledgeGroup): { centi: number; count: number } {
  let centi = 0;
  let count = 0;
  for (const p of fold.pledges.values()) {
    if (!group.rules.has(p.rule)) continue;
    centi += p.units;
    count += 1;
  }
  return { centi, count };
}

/**
 * ⭐ The pledge book (`standing pledges [<body>]`, D13): outstanding Make by
 * the body that pledged it, beside its ceiling, and what was minted this
 * week — public. Settles what has become final first (D14).
 */
async function pledgesImpl(body?: string): Promise<StandingAnswer> {
  const fold = foldOrNull();
  const clauses = fold && active() ? await (await laws()).awards() : [];
  if (fold && active()) await reconcile(fold);
  const all = pledgeGroups(clauses);
  // A body is named by the one naming rule: its row's word, or a body's own (`constabulary`).
  const named =
    body === undefined || body.trim() === ''
      ? null
      : GrammarApi.nameAmong(body, all.map((g) => ({ value: g, title: g.word, keywords: [g.word, ...g.bodies.map(leafOf)] })));
  const groups = named === null ? all : named.kind === 'one' ? [named.one] : named.kind === 'tie' ? named.tie : [];
  const rows = groups.map((g) => {
    const { centi, count } = fold ? outstandingIn(fold, g) : { centi: 0, count: 0 };
    const what = g.merit
      ? `${g.ceiling !== null ? `of a ${countWords(g.ceiling)} ceiling — ` : ''}${count} merit award${count === 1 ? '' : 's'} vesting at the week's close`
      : `${count} resolution${count === 1 ? ' awaiting its case or hold' : 's awaiting their cases or holds'}`;
    return { word: g.word, units: countWords(centi / 100), what };
  });
  const wordWidth = rows.reduce((w, r) => Math.max(w, r.word.length), 0);
  const unitWidth = rows.reduce((w, r) => Math.max(w, r.units.length), 0);
  const week = weekAt(realNow());
  let minted = 0;
  if (week !== null && active()) {
    const lines = await StandingLine.find<StandingLine>({
      stock: 'labor',
      kind: { $in: ['award', 'draw'] },
      at: { $gte: week.startMs, $lt: week.endMs },
    });
    minted = lines.reduce((sum, l) => sum + (l.units ?? 0), 0);
  }
  return {
    ok: true,
    lines: [
      'Pledged Make, outstanding',
      ...rows.map((r) => `  ${r.word.padEnd(wordWidth)}${r.units.padStart(unitWidth + 3)}   ${r.what}`),
      `Minted this week: ${countWords(minted / 100)}`,
    ],
  };
}

// ─────────────────────────── the week's close (D10, D11) ───────────────────────────

/**
 * The play log, through its facade (the bucket log is `LaborLogic`'s, and
 * only `StandingApi` reaches it). Dynamic: the Api module imports this one.
 */
async function playLog(): Promise<typeof StandingApi> {
  return (await import('../../../api/standing')).StandingApi;
}

/** Has `week` been closed? The `close` line is the close's idempotence key (D10). */
async function closedAlready(week: string): Promise<boolean> {
  return (await StandingLine.find<StandingLine>({ kind: 'close', week }, { limit: 1 })).length > 0;
}

/** Most weeks one reconcile will catch up (a decade): past it, the oldest are left for the next. */
const CATCH_UP_WEEKS = 520;

/**
 * The ended weeks a close still owes, oldest first (D10): from the week
 * after the newest close — or, when nothing was ever closed, the week of
 * the oldest bucket kept — to the week that ended last. A world with
 * neither owes the last week alone.
 */
async function weeksOwed(weekly: StandingWeek): Promise<StandingWeekSpan[]> {
  const current = weekly.weekOf(realNow());
  const last = current ? weekly.before(current) : null;
  if (!last) return [];
  const newest = (await StandingLine.find<StandingLine>({ kind: 'close' }, { sort: { at: -1 }, limit: 1 }))[0];
  let from: StandingWeekSpan | null;
  if (newest?.week) {
    const closed = weekly.named(newest.week);
    from = closed ? weekly.weekOf(closed.endMs) : null;
  } else {
    const earliest = await (await playLog()).earliestPlay();
    from = earliest !== null ? weekly.weekOf(earliest) : last;
  }
  const owed: StandingWeekSpan[] = [];
  for (let w = from; w && w.startMs <= last.startMs && owed.length < CATCH_UP_WEEKS; w = weekly.weekOf(w.endMs)) owed.push(w);
  return owed;
}

/**
 * One holder's draw for one week, as content author or as developer: the
 * account's Compact character and each part (a path's, or a clause's) —
 * or, `unlinked`, a git author no account has linked (`git:<email>`), whose
 * part is held and lapses (D11).
 */
interface ContentDraw {
  holder: string;
  unlinked: boolean;
  parts: Map<string, { units: number; buckets: number; players: Set<string> }>;
}

/** Which of an author's two draw lines (A.2 content, A.3 code). */
type DrawKind = 'content' | 'code';

/** One draw line a close writes (or wrote): keyed by account, or by the unlinked holder. */
interface DrawLine {
  kind: DrawKind;
  key: string;
  holder: string;
  parts: StandingLinePart[];
  units: number;
  unlinked: boolean;
}

/**
 * ⭐ Draw as content author over a week's buckets (Standing Act A.2, D9,
 * D11): each bucket mints the content rate, split across the paths its
 * acts touched by the provisional meter; each path's part goes to the
 * path's shares (`ProvenanceApi.sharesOf`) in proportion to their weights,
 * resolved to the account each share's holder is one of. A share whose
 * account is the bucket's own is dropped — never redistributed (own content
 * earns nothing). A git author no account answers for (`git:<email>`) is
 * kept apart, its part held for an unlinked author; any other share nobody
 * answers for credits nobody. Keyed by account (or by the unlinked
 * holder); units in centi-units, unrounded.
 */
async function contentDrawOf(uses: readonly BucketUse[], rateCenti: number): Promise<Map<string, ContentDraw>> {
  const shares = new Map<string, CreditShare[]>();
  const credit = new DrawCredit();
  for (const use of uses) {
    for (const { path, share } of use.paths) {
      let of = shares.get(path);
      if (!of) shares.set(path, (of = await ProvenanceApi.sharesOf(path)));
      await credit.split(use.account, path, rateCenti * share, of);
    }
  }
  return credit.out;
}

/**
 * The holders a week's draw credits, by account (or unlinked holder): one
 * part's units split across its shares by weight. A share on the bucket's
 * own account is dropped — never redistributed (own work earns nothing); a
 * git author no account answers for is held apart; any other share nobody
 * answers for credits nobody.
 */
class DrawCredit {
  public readonly out = new Map<string, ContentDraw>();
  private readonly accounts = new Map<string, PayingAccount | null>();

  /** Credit `centi` of the bucket `account` played, for `partKey`, to `shares`. */
  public async split(account: string, partKey: string, centi: number, shares: readonly CreditShare[]): Promise<void> {
    const total = shares.reduce((sum, s) => sum + s.weight, 0);
    if (!(total > 0) || !(centi > 0)) return;
    for (const s of shares) {
      if (!this.accounts.has(s.holder)) this.accounts.set(s.holder, payingAccountOf(await accountOfCharacter(s.holder)));
      const payee = this.accounts.get(s.holder) ?? null;
      if (payee?.key === account) continue;
      const unlinked = !payee && s.holder.startsWith(`${GIT_HOLDER}:`);
      if (!payee && !unlinked) continue;
      const key = payee ? payee.key : s.holder;
      const draw = this.out.get(key) ?? { holder: payee ? payee.holder : s.holder, unlinked, parts: new Map() };
      this.out.set(key, draw);
      const part = draw.parts.get(partKey) ?? { units: 0, buckets: 0, players: new Set<string>() };
      draw.parts.set(partKey, part);
      part.units += (centi * s.weight) / total;
      part.buckets += 1;
      part.players.add(account);
    }
  }
}

/**
 * ⭐ Draw as developer over a week's buckets (Standing Act A.3, D9): each
 * bucket that ran a VERIFIED binding of law mints the code rate, split
 * across the clauses it ran by `weight × the acts that ran each` (a
 * clause's weight is its law's `weight:`, 1 when the law states none —
 * labor-standing slate § 9c); a clause's part across its bindings that ran,
 * by `coverage × acts`; a binding's part across who wrote it, by surviving
 * lines (`ProvenanceApi.bindingsOf`). A binding no passing test of its
 * clause ran mints nothing, and a bucket that ran no verified binding mints
 * no code units at all. Parts are keyed by clause citation.
 */
async function codeDrawOf(uses: readonly BucketUse[], rateCenti: number): Promise<Map<string, ContentDraw>> {
  const verified = new Map<string, Map<string, ClauseBinding>>();
  const weights = new Map<string, number>();
  const credit = new DrawCredit();
  const bound = async (clause: string): Promise<Map<string, ClauseBinding>> => {
    let of = verified.get(clause);
    if (!of) {
      of = new Map((await ProvenanceApi.bindingsOf(clause)).filter((b) => b.verified).map((b) => [b.binding, b]));
      verified.set(clause, of);
    }
    return of;
  };
  for (const use of uses) {
    const clauseActs = new Map<string, number>();
    const bindingActs = new Map<string, number>();
    for (const act of use.runs) {
      const clauses = new Set<string>();
      for (const key of act) {
        const clause = key.slice(0, Math.max(0, key.indexOf('#')));
        if (!clause || !(await bound(clause)).has(key)) continue;
        bindingActs.set(key, (bindingActs.get(key) ?? 0) + 1);
        clauses.add(clause);
      }
      for (const c of clauses) clauseActs.set(c, (clauseActs.get(c) ?? 0) + 1);
    }
    if (clauseActs.size === 0) continue;
    for (const c of clauseActs.keys()) {
      if (!weights.has(c)) weights.set(c, (await (await laws()).weight(c)) ?? 1);
    }
    const score = (c: string): number => (weights.get(c) ?? 1) * (clauseActs.get(c) ?? 0);
    const total = [...clauseActs.keys()].reduce((sum, c) => sum + score(c), 0);
    for (const c of clauseActs.keys()) {
      const clauseCenti = (rateCenti * score(c)) / total;
      const ran = [...(await bound(c)).values()].filter((b) => bindingActs.has(b.binding));
      const part = (b: ClauseBinding): number => (b.coverage ?? 1) * (bindingActs.get(b.binding) ?? 0);
      const parts = ran.reduce((sum, b) => sum + part(b), 0);
      for (const b of ran) await credit.split(use.account, c, (clauseCenti * part(b)) / parts, b.shares);
    }
  }
  return credit.out;
}

/** A week's draw of one kind as the lines it writes: holder, parts (rounded, largest first) and units. */
function drawLinesOf(kind: DrawKind, draws: Map<string, ContentDraw>): DrawLine[] {
  const lines: DrawLine[] = [];
  for (const [key, draw] of draws) {
    const parts = [...draw.parts]
      .map(([key, p]): StandingLinePart => ({ key, units: Math.round(p.units), count: p.buckets, players: p.players.size }))
      .filter((p) => p.units > 0)
      .sort((a, b) => b.units - a.units || a.key.localeCompare(b.key));
    const units = parts.reduce((sum, p) => sum + p.units, 0);
    if (units > 0) lines.push({ kind, key, holder: draw.holder, parts, units, unlinked: draw.unlinked });
  }
  return lines.sort((a, b) => a.holder.localeCompare(b.holder));
}

/**
 * A draw line's act — its paid-once key: the week and whose draw it is.
 * An unlinked author's is keyed by a digest of its holder, so the act never
 * carries an email.
 */
function drawActOf(week: string, d: DrawLine): string {
  if (!d.unlinked) return `draw:${d.kind}:${week}:${d.key}`;
  return `draw:${d.kind}:${week}:unlinked:${createHash('sha256').update(d.holder).digest('hex').slice(0, 16)}`;
}

/**
 * ⭐ A week's draw, recomputed from the raw facts alone (D8): the lines a
 * close of `week` writes — or wrote — as content author (A.2) and as
 * developer (A.3), each under its own rate (absent rate → no lines of that
 * kind, D4). The same rows and the same projection always give the same
 * lines.
 */
async function weekDrawImpl(week: StandingWeekSpan): Promise<DrawLine[]> {
  const content = lawNumber(AppSettingKeys.standingMakeContentRate);
  const code = lawNumber(AppSettingKeys.standingMakeCodeRate);
  const hasContent = content !== null && content > 0;
  const hasCode = code !== null && code > 0;
  if (!hasContent && !hasCode) return [];
  const uses = await (await playLog()).playUses(week.startMs, week.endMs);
  return [
    ...(hasContent ? drawLinesOf('content', await contentDrawOf(uses, Math.round(content * 100))) : []),
    ...(hasCode ? drawLinesOf('code', await codeDrawOf(uses, Math.round(code * 100))) : []),
  ];
}

/**
 * Close one week (D11): keep every open bucket that opened in it, settle
 * what has become final, then — inside the one writer, and only if no
 * `close` line names the week yet — mint every merit award pledged before
 * the close, write each author's draw lines (as content author under A.2,
 * as developer under A.3 — two lines for one who is both), and write the
 * `close` line.
 */
async function closeOne(fold: LedgerFold, week: StandingWeekSpan): Promise<{ minted: number; drawn: number } | null> {
  if (await closedAlready(week.name)) return null;
  const cut = Math.min(realNow(), week.endMs);
  await (await playLog()).rollPlay(week.endMs);
  await reconcile(fold);
  const clauses = await (await laws()).awards();
  const merit = new Set(clauses.filter((c) => c.getPledgedBy() !== null).map((c) => c.getCitation()));
  const draws = await weekDrawImpl(week);
  const rules: Record<DrawKind, string | undefined> = {
    content: (await (await laws()).parameter(AppSettingKeys.standingMakeContentRate))?.getCitation(),
    code: (await (await laws()).parameter(AppSettingKeys.standingMakeCodeRate))?.getCitation(),
  };
  const meter = lawSetting(AppSettingKeys.standingMakeMeter);
  return serially(async () => {
    if (await closedAlready(week.name)) return null;
    let minted = 0;
    for (const pledge of [...fold.pledges.values()]) {
      if (!merit.has(pledge.rule) || pledge.at > cut) continue;
      await settleOne(fold, pledge, 'stands', clauses);
      minted += 1;
    }
    let drawn = 0;
    for (const d of draws) {
      const rule = rules[d.kind];
      if (rule) {
        const act = drawActOf(week.name, d);
        if (fold.paid.has(`${rule}|${act}`)) continue;
        // ⭐ An unlinked git author's draw is held, never minted (D11): its
        // parts say what it was, it carries no units, and it lapses with the
        // week — a link later does not claim it backward.
        await writeLine(fold, {
          stock: 'labor',
          at: realNow(),
          kind: 'draw',
          holder: d.holder,
          ...(d.unlinked ? { outcome: 'unlinked' as const } : { units: d.units }),
          rule,
          act,
          week: week.name,
          parts: d.parts,
          ...(meter ? { meter } : {}),
        });
        if (!d.unlinked) drawn += 1;
      }
    }
    await writeLine(fold, { stock: 'labor', at: realNow(), kind: 'close', week: week.name });
    return { minted, drawn };
  });
}

/**
 * ⭐ The week's close (D10, D11): `week` names one week (its opening date)
 * to close now, ended or not — a test world's close; with none, every
 * ended week a close still owes, oldest first — the schedule's and boot's.
 * A week closes once. Absent the law's week — nothing (D4).
 */
async function closeWeekImpl(week?: string): Promise<WeekClose> {
  const none: WeekClose = { closed: [], minted: 0, drawn: 0 };
  const fold = foldOrNull();
  if (!fold || !active()) return none;
  const weekly = new StandingWeek(lawSetting(AppSettingKeys.standingWeekOpens));
  if (!weekly.isDefined()) return none;
  const named = week !== undefined ? weekly.named(week) : null;
  if (week !== undefined && !named) return none;
  const weeks = named ? [named] : await weeksOwed(weekly);
  const out: WeekClose = { closed: [], minted: 0, drawn: 0 };
  for (const w of weeks) {
    const done = await closeOne(fold, w);
    if (!done) continue;
    out.closed.push(w.name);
    out.minted += done.minted;
    out.drawn += done.drawn;
  }
  return out;
}

/** How long until the current week closes (ms; a second past its end), or null — absent law. */
function msToCloseImpl(): number | null {
  const week = new StandingWeek(lawSetting(AppSettingKeys.standingWeekOpens)).weekOf(realNow());
  return week ? Math.max(1000, week.endMs - realNow() + 1000) : null;
}

// ─────────────────────────── the schedule (D17–D19) ───────────────────────────

/**
 * ⭐ One act, one chamber, and not your own space (D17): a match that
 * carries a `seat` an award clause pays Make for (`report-resolved`) earned
 * Make, so it earns no Play; nor does a resolution at a node whose path the
 * resolver's own account holds title to.
 */
async function earnedElsewhere(m: TropeMatch, payer: PayingAccount, makeSeats: ReadonlySet<string>): Promise<boolean> {
  const seat = m.params.seat;
  if (typeof seat === 'string' && makeSeats.has(seat)) return true;
  const key = m.params.node;
  if (typeof key !== 'string') return false;
  let node: ModerationNode;
  try {
    node = new ModerationNode(key);
  } catch {
    // @quiet a node a row wrote that is not a node key names no path, so no title to hold
    return false;
  }
  const path = node.target();
  if ((node.kind() !== 'place' && node.kind() !== 'channel') || !path.startsWith('/')) return false;
  const owner = await ParcelApi.ownerOf(path);
  return owner?.kind === 'player' && payer.members.includes(owner.templatePath);
}

/** The once-keys of a schedule entry (D18): `every` by the act, `once` per account, `once-per-other` per pair. */
function scheduleAct(entry: ScheduleEntry, m: TropeMatch, payer: PayingAccount, other: string): string | undefined {
  switch (entry.getPays()) {
    case 'once':
      return `once:${payer.key}`;
    case 'once-per-other':
      return `once:${payer.key}|${other}`;
    default:
      return m.actId || undefined;
  }
}

/**
 * ⭐ A trope matched (D18, D19): each Schedule C entry for the trope whose
 * pinned version is the trope's digest pays the filler of its role — a
 * played character of an account — when every other role resolves to a
 * DIFFERENT account (an institution to its proprietor; nobody → nothing).
 * `units = amount × factor`, cut to what the entry's weekly cap and the
 * all-tropes cap leave (a cut line says `capped`), paying any debt first. A
 * debt entry records `amount × factor`, cut to what the ceiling leaves, and
 * tells the chooser once. One `trope` line per match.
 */
async function tropeMatchedImpl(m: TropeMatch): Promise<number> {
  const fold = foldOrNull();
  if (!fold || !active()) return 0;
  const catalogue = await laws();
  const entries = (await catalogue.schedule(m.key)).filter((e) => e.getVersion() !== null && e.getVersion() === m.digest);
  if (entries.length === 0) return 0;
  const week = new StandingWeek(lawSetting(AppSettingKeys.standingWeekOpens)).weekOf(realNow());
  if (week === null) return 0;
  const makeSeats = new Set((await catalogue.awards('report-resolved')).flatMap((c) => [...c.getBodies()]));
  const debts: Array<{ identity: string; other: string; debt: number }> = [];
  const wrote = await serially(async () => {
    let n = 0;
    for (const entry of entries) {
      const chooser = m.binding[entry.getRole()];
      if (!chooser) continue;
      const payer = payingAccountOf(await accountOfCharacter(chooser));
      if (!payer) continue;
      // Every other party is another account's — one account's characters pay each other nothing.
      const others: string[] = [];
      let fair = true;
      for (const [role, id] of Object.entries(m.binding)) {
        if (role === entry.getRole()) continue;
        const account = await accountOfParty(id);
        if (!account?._id || payer.key === `account:${String(account._id)}`) {
          fair = false;
          break;
        }
        others.push(`account:${String(account._id)}`);
      }
      if (!fair || (await earnedElsewhere(m, payer, makeSeats))) continue;
      const act = scheduleAct(entry, m, payer, others.join(','));
      if (act !== undefined && fold.paid.has(`${entry.getCitation()}|${act}`)) continue;
      const full = Math.round(entry.getAmount() * m.factor * 100);
      const owed = debtNowOf(fold, payer.members);
      const base = {
        stock: 'consumer' as const,
        at: realNow(),
        kind: 'trope' as const,
        holder: payer.holder,
        rule: entry.getCitation(),
        ...(act !== undefined ? { act } : {}),
        week: week.name,
        label: m.title,
      };
      if (entry.isDebt()) {
        const ceiling = lawNumber(AppSettingKeys.standingPlayDebtCeiling);
        if (ceiling === null) continue;
        const debt = Math.max(0, Math.min(full, Math.round(ceiling * 100 - owed)));
        const outcome: LineOutcome | undefined = debt < full ? 'capped' : undefined;
        await writeLine(fold, { ...base, units: 0, debt, ...(outcome ? { outcome } : {}) });
        if (debt > 0) debts.push({ identity: chooser, other: Object.values(m.binding).find((id) => id !== chooser) ?? '', debt: owed + debt });
        n += 1;
        continue;
      }
      const weekly = lawNumber(AppSettingKeys.standingPlayWeeklyCap);
      if (weekly === null) continue;
      const thisWeek = (await StandingLine.ofHolders(payer.members)).filter(
        (l) => l.kind === 'trope' && l.stock === 'consumer' && l.week === week.name,
      );
      const sum = (lines: readonly StandingLine[]): number => lines.reduce((t, l) => t + (l.units ?? 0), 0);
      const entryCap = entry.getCap();
      const room = Math.min(
        weekly * 100 - sum(thisWeek),
        entryCap === null ? Number.POSITIVE_INFINITY : entryCap * 100 - sum(thisWeek.filter((l) => l.rule === entry.getCitation())),
      );
      const units = Math.max(0, Math.min(full, Math.round(room)));
      const debtPaid = Math.min(units, Math.round(owed));
      await writeLine(fold, {
        ...base,
        units,
        ...(units < full ? { outcome: 'capped' as const } : {}),
        ...(debtPaid > 0 ? { debtPaid } : {}),
      });
      n += 1;
    }
    return n;
  });
  // ⭐ A debt is said once, as it is recorded; a payment never is (D19, Lens 3a).
  for (const d of debts) {
    const other = StuffApi.findByIdentityPath(d.other)[0] ?? StuffApi.findByTemplatePath(d.other) ?? null;
    await tellSelf(d.identity, `standing-debt-${m.beat}`, {
      counterparty: other?.getPresentation() ?? 'someone',
      debt: Math.round(unitsOf(d.debt)),
    });
  }
  return wrote;
}

/**
 * What an account's Play is made of, now (`standing`'s Play line): its
 * membership, and what its milestones still count — each decayed as the fold
 * decays it (D21). Read off the account's own lines.
 */
async function playPartsImpl(members: readonly string[]): Promise<PlayParts> {
  if (!active() || members.length === 0) return { membership: 0, places: 0, debt: 0 };
  const clauses = await (await laws()).awards();
  const triggerOf = new Map(clauses.map((c) => [c.getCitation(), c.getTrigger()]));
  const now = realNow();
  const h = halfLifeS();
  const lines = (await StandingLine.ofHolders(members)).filter((l) => l.stock === 'consumer' && l.kind === 'award');
  let membership = 0;
  let places = 0;
  for (const l of lines) {
    const trigger = l.rule !== undefined ? triggerOf.get(l.rule) : undefined;
    // What paid a debt was not credited (D19).
    const centi = (l.units ?? 0) - (l.debtPaid ?? 0);
    const worth = l.fades === false || !Number.isFinite(h) ? centi : centi * Math.pow(2, -(now - l.at) / 1000 / h);
    if (trigger === 'first-arrival') membership += worth;
    else if (trigger === 'first-walk') places += worth;
  }
  const fold = foldOrNull();
  const debt = fold ? Math.round(unitsOf(debtNowOf(fold, members))) : 0;
  return { membership: Math.round(unitsOf(membership)), places: Math.round(unitsOf(places)), debt };
}

/** A chamber as `standing` names it. */
const CHAMBER_NAME: Readonly<Record<Chamber, string>> = { play: 'Play', make: 'Make', fund: 'Fund' };

/**
 * `standing`'s three figures in columns — the chamber, its band, its units
 * — each column as wide as its widest (the requirements' transcript: `Play
 * emerging  12`). Make and Play print whole units (they fade continuously),
 * Fund to the cent.
 */
function laidOutImpl(figures: ReadonlyArray<{ chamber: Chamber; band: BandName; units: number }>): ChamberFigure[] {
  const cells = figures.map((f) => [
    CHAMBER_NAME[f.chamber],
    f.band,
    f.chamber === 'fund' ? String(Number(f.units.toFixed(2))) : String(Math.round(f.units)),
  ]);
  const name = Math.max(0, ...cells.map((c) => c[0]!.length)) + 3;
  const band = Math.max(0, ...cells.map((c) => c[1]!.length)) + 2;
  const units = Math.max(0, ...cells.map((c) => c[2]!.length));
  return figures.map((f, i) => {
    const [n, b, u] = cells[i]!;
    return { ...f, figures: `${n!.padEnd(name)}${b!.padEnd(band)}${u!.padStart(units)}` };
  });
}

// ─────────────────────────── a chamber's terms in law (Make, Play) ───────────────────────────

/** Does a parameter key belong to `chamber`'s terms? */
function termsKey(chamber: 'make' | 'play', key: string): boolean {
  return (
    key.startsWith(`standing.${chamber}.`) ||
    key === `standing.bands.${chamber}` ||
    key === AppSettingKeys.standingHalfLifeSeconds ||
    (chamber === 'make' && key === AppSettingKeys.standingWeekOpens)
  );
}

/** A law value as a provision's sentence says it. */
function valueWords(value: unknown): string {
  if (Array.isArray(value)) {
    return value
      .map((v) => {
        const band = v as { name?: unknown; min?: unknown };
        return typeof band.name === 'string' && typeof band.min === 'number' ? `${band.name} ${band.min}` : valueWords(v);
      })
      .join(', ');
  }
  if (value !== null && typeof value === 'object') {
    const w = value as { day?: unknown; hour?: unknown; zone?: unknown };
    if (typeof w.day === 'string' && typeof w.hour === 'number' && typeof w.zone === 'string') {
      return `${w.day.charAt(0).toUpperCase()}${w.day.slice(1)} at ${String(w.hour).padStart(2, '0')}:00 (${w.zone})`;
    }
    return Object.entries(value as Record<string, unknown>).map(([k, v]) => `${k} ${valueWords(v)}`).join(', ');
  }
  return String(value);
}

/**
 * Make's or Play's terms (`standing terms make|play`): every provision of the
 * Compact's law that sets that chamber's numbers, pays it or schedules it,
 * in the law's own words with its numbers filled in, each citing its
 * provision. Fund's terms are the posted capital terms (`termsImpl`).
 */
async function lawTermsImpl(chamber: 'make' | 'play'): Promise<TermsPage | Extract<StandingAnswer, { ok: false }>> {
  const catalogue = await laws();
  const params = await catalogue.parameters();
  const valueOf = new Map(params.map((p) => [p.getKey(), p.getValue()]));
  const byCitation = new Map<string, { ref: ProvisionRef; fill: Record<string, unknown> }>();
  const add = (ref: ProvisionRef, fill: Record<string, unknown>): void => {
    if (!byCitation.has(ref.citation) && ref.text !== '') byCitation.set(ref.citation, { ref, fill });
  };
  for (const p of params) if (termsKey(chamber, p.getKey())) add(p.getRef(), {});
  for (const a of await catalogue.awards()) {
    if (a.getChamber() === chamber) add(a.getRef(), { amount: a.getAmount(), cap: a.getCap(), ceiling: a.getCeiling() });
  }
  if (chamber === 'play') {
    for (const e of await catalogue.schedule()) add(e.getRef(), { amount: e.getAmount(), cap: e.getCap() });
  }
  if (byCitation.size === 0) return { ok: false, reason: 'standing-no-terms', facts: { chamber } };
  const lines = [...byCitation.values()].map(({ ref, fill }) => {
    const text = ref.text.replace(/\{([A-Za-z0-9_.-]+)\}/g, (whole, key: string) => {
      const v = key in fill ? fill[key] : valueOf.get(key);
      return v === undefined || v === null ? whole : valueWords(v);
    });
    return `${text} (${shortTitle(ref.title)} ${ref.provision})`;
  });
  return { ok: true, state: 'law', heading: '', tickerLine: '', pages: lines };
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

/** `#m-0007`, `#0007` or `7` → 7, else null (D22). */
function lineNumberOf(word: string): number | null {
  const m = /^#?(?:[pmf]-)?0*(\d+)$/i.exec(word.trim());
  return m ? Number(m[1]) : null;
}

async function reverseImpl(lineWord: string, reference: string, reason: string): Promise<StandingAnswer> {
  const actor = actingStuff();
  // Not a keeper of any chamber: refused before a line is looked up (nothing
  // about the ledger is told to someone with no seat over it).
  if (!actor || !(await keeps('fund') ?? await keeps('make'))) {
    return refused('standing-reverse-not-seat');
  }
  const fold = foldOrNull();
  const n = lineNumberOf(lineWord);
  if (!fold || !active() || n === null) return refused('standing-no-line', { line: n ?? 0 });
  const reversed: StandingLine[] = [];
  const answer = await serially(async (): Promise<StandingAnswer> => {
    const line = await StandingLine.numbered(n);
    if (!line) return refused('standing-no-line', { line: n });
    // ⭐ Only the court reverses a Play line (P23).
    if (line.stock === 'consumer') return refused('standing-play-no-office');
    // The line's chamber's office reverses it (ruling 15).
    const seat = await keeps(CHAMBER_OF_STOCK[line.stock ?? 'capital']);
    if (!seat) return refused('standing-reverse-not-seat');
    const by = fold.reversedBy.get(n);
    // The refs as the ledger prints them (`#f-0007`), never the bare number (W13 drive).
    const stock = line.stock ?? 'capital';
    if (by !== undefined) return refused('standing-already-reversed', { line: refOf(n, stock), by: refOf(by, stock) });
    // ⭐ An unminted pledge is released, not reversed (D15): it counted toward nobody.
    const pledge = line.kind === 'pledge' ? fold.pledges.get(n) : undefined;
    if (line.kind === 'pledge' && !pledge) return refused('standing-not-reversible', { line: refOf(n, stock) });
    if (pledge) {
      await writeLine(fold, {
        stock: line.stock ?? 'labor',
        at: realNow(),
        kind: 'release',
        holder: pledge.holder,
        body: pledge.body,
        cites: n,
        rule: pledge.rule,
        reference,
        reason,
        by: await handsOf(actor, seat),
      });
      return {
        ok: true,
        lines: [
          `Reversed: ${unitWords(-pledge.units)} from ${line.display || (await nameOfHolder(fold, line.holder, undefined))}'s line ${refOf(n, line.stock ?? 'labor')} of ${line.day} (the platform reference ${reference}).`,
          'Both lines stay on the ledger.',
        ],
      };
    }
    const awarded = line.kind === 'award' || (line.kind === 'gift' && line.outcome === 'minted');
    if (!awarded || !line.units) return refused('standing-not-reversible', { line: refOf(n, line.stock ?? 'capital') });
    const hands = await handsOf(actor, seat);
    const at = realNow();
    const reversal = await writeLine(fold, {
      stock: line.stock ?? 'capital',
      at,
      kind: 'reversal',
      ...(line.holder !== undefined ? { holder: line.holder } : {}),
      ...(line.display ? { display: line.display } : {}),
      cites: n,
      ...(line.era !== undefined ? { era: line.era } : {}),
      units: -line.units,
      ...(line.terms ? { terms: line.terms } : {}),
      reference,
      reason,
      by: hands,
    });
    reversed.push(line);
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
        era: match.era ?? 'alpha',
        units: -match.units,
        ...(match.terms ? { terms: match.terms } : {}),
        reference,
        reason,
        by: hands,
      });
    }
    // As the ledger lists the holder (the name they gave under) — never the
    // character behind a platform handle, and never a raw identity or id.
    const who = line.display || (await nameOfHolder(fold, line.holder, undefined));
    const service = SERVICE_WORDS[line.source?.service ?? ''] ?? line.source?.service ?? 'the platform';
    return {
      ok: true,
      lines: [
        `Reversed: ${unitWords(reversal.units ?? 0)} from ${who}'s line ${refOf(n, line.stock ?? 'capital')} of ${line.day} (${service} reference ${reference}).`,
        'Both lines stay on the ledger.',
      ],
    };
  });
  for (const line of reversed) await tellReversed(fold, line);
  return answer;
}

/** A units word (`5`, `2.5`) as centi-units, or null when it is not a positive amount. */
function centiOf(word: string): number | null {
  const n = Number(word.trim());
  return Number.isFinite(n) && n > 0 && n <= 1_000_000 ? Math.round(n * 100) : null;
}

/**
 * ⭐ An office's merit award (ruling 16, D15): `units` of `chamber`'s
 * standing to the character `who` names, citing `reason` — **pledged** by
 * the body the law's merit clause names (B.3: the executive), minted at the
 * week's close, refused past that body's ceiling with what is left. Fund is
 * never awarded (it is earned by support, under its terms). Absent the
 * clause no body may pledge it (D4) and the award is refused as not the
 * office's to make.
 */
async function awardImpl(chamberWord: string, who: string, unitsWord: string, reason: string): Promise<StandingAnswer> {
  const actor = actingStuff();
  const chamber = chamberOf(chamberWord);
  if (!chamber) return refused('standing-no-chamber', { chamber: chamberWord });
  if (chamber === 'fund') return refused('standing-fund-not-awarded');
  if (chamber === 'play') return refused('standing-play-no-office');
  const seat = await keeps(chamber);
  if (!actor || !seat) return refused('standing-award-not-seat', { chamber });
  const centi = centiOf(unitsWord);
  if (centi === null) return refused('standing-award-units', { units: unitsWord });
  const fold = foldOrNull();
  const body = PlayerApi.findAvatarByName(who.trim());
  const playerId = body?.getUser()?.compactCharacterId() ?? null;
  if (!fold || !active() || !body || !playerId) return refused('standing-no-holder', { who });
  const holder = `${AVATAR_IDENTITY_PREFIX}${playerId}`;
  const clause = (await (await laws()).awards('merit')).find((c) => c.getChamber() === chamber && c.getPledgedBy() !== null);
  const pledgedBy = clause?.getPledgedBy() ?? null;
  if (!clause || pledgedBy === null) return refused('standing-award-not-seat', { chamber });
  const hands = await handsOf(actor, seat);
  return serially(async () => {
    // ⭐ The ceiling (D13), checked inside the one writer: no body pledges past it.
    const ceiling = clause.getCeiling();
    if (ceiling !== null) {
      const outstanding = [...fold.pledges.values()]
        .filter((p) => p.body === pledgedBy)
        .reduce((sum, p) => sum + p.units, 0);
      if (outstanding + centi > Math.round(ceiling * 100)) {
        const left = Math.max(0, Math.round(ceiling * 100) - outstanding);
        return refused('standing-pledge-ceiling', {
          body: leafOf(pledgedBy),
          ceiling: countWords(ceiling),
          outstanding: countWords(outstanding / 100),
          left: countWords(Math.floor(left / 100)),
        });
      }
    }
    const line = await writeLine(fold, {
      stock: STOCK_OF_CHAMBER[chamber],
      at: realNow(),
      kind: 'pledge',
      holder,
      body: pledgedBy,
      display: body.getPresentation(),
      units: centi,
      rule: clause.getCitation(),
      reason: reason.trim(),
      by: hands,
    });
    // The name the office typed — never the account's Compact character's, which would tie an alt to its account.
    const name = body.getPresentation();
    return {
      ok: true,
      lines: [`Awarded: ${unitWords(centi)} of ${chamberWords(chamber)} standing to ${name} (${refOf(line.n, line.stock ?? 'capital')}) — ${line.reason}.`],
    };
  });
}

/** A chamber as a line names it. */
function chamberWords(chamber: Chamber): string {
  return chamber === 'make' ? 'Make' : chamber === 'play' ? 'Play' : 'Fund';
}

/** A chamber a person typed (`make`, `play`, `fund`), or null — the closed word, as the view's argument is. */
function chamberOf(word: string): Chamber | null {
  return (['play', 'make', 'fund'] as const).find((c) => c === word) ?? null;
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
    if (service === 'twitch' || service === 'kick') {
      for (const l of await AccountLink.byHandle(service, name)) linked.push(`${service}:${l.externalId}`);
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

async function linesImpl(who: string, chamberWord?: string): Promise<StandingAnswer> {
  const actor = actingStuff();
  const asked = chamberWord === undefined ? null : chamberOf(chamberWord);
  if (chamberWord !== undefined && asked === null) return refused('standing-no-chamber', { chamber: chamberWord });
  // ⭐ Play has no office (P23): nobody lists a Play holder's lines.
  if (asked === 'play') return refused('standing-play-no-office');
  const keptStocks: Stock[] = [];
  for (const chamber of asked ? [asked] : (['fund', 'make'] as const)) {
    if (await keeps(chamber)) keptStocks.push(STOCK_OF_CHAMBER[chamber]);
  }
  if (!actor || keptStocks.length === 0) return refused('standing-lines-not-seat');
  const fold = foldOrNull();
  if (!fold || !active()) return refused('standing-no-holder', { who });
  const named = await holdersNamed(who);
  if (!named) return refused('standing-no-holder', { who });
  const byN = new Map<number, StandingLine>();
  for (const l of [...(await StandingLine.ofHolders(named.holders)), ...named.lines]) byN.set(l.n, l);
  const lines = [...byN.values()]
    .filter((l) => l.kind !== 'post' && l.kind !== 'withdraw' && keptStocks.includes(l.stock ?? 'capital'))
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
      `${keptStocks.map((k) => chamberWords(CHAMBER_OF_STOCK[k])).join(' and ')} lines under ${who}, newest first:`,
      ...(await Promise.all(lines.map((l) => wordLine(fold, l, cited)))),
      `Total: ${unitWords(total)}.`,
    ],
  };
}

// ─────────────────────────── draws on the ledger (W9) ───────────────────────────

/** Which draw a provision pays (A.2 content, A.3 code) and the provision itself. */
interface DrawRule {
  kind: DrawKind;
  ref: ProvisionRef;
}

/** Each draw's name — the requirements' *draw as content author* · *draw as developer*. */
const DRAW_NAME: Readonly<Record<DrawKind, string>> = {
  content: 'draw as content author',
  code: 'draw as developer',
};

/** The two draws by the provision each is paid under (the law's A.2 and A.3), read from the law. */
async function drawRules(): Promise<Map<string, DrawRule>> {
  const catalogue = await laws();
  const out = new Map<string, DrawRule>();
  for (const [key, kind] of [
    [AppSettingKeys.standingMakeContentRate, 'content'],
    [AppSettingKeys.standingMakeCodeRate, 'code'],
  ] as const) {
    const p = await catalogue.parameter(key);
    if (p) out.set(p.getCitation(), { kind, ref: p.getRef() });
  }
  return out;
}

/** A provision as a Make row cites it — *Standing Act Sched. A.2* (the transcript's B.1 form). */
function schedWords(ref: ProvisionRef): string {
  return `${shortTitle(ref.title)} Sched. ${ref.provision}`;
}

/** The week a line falls in as a row names it (`week of 12-19`). */
function weekWords(line: StandingLine): string {
  return `week of ${(line.week ?? line.day).slice(5)}`;
}

/** A draw line's ledger columns: id · week · which draw · units · its provision. */
function drawColumnsOf(line: StandingLine, draws: ReadonlyMap<string, DrawRule>): string[] {
  const rule = line.rule !== undefined ? draws.get(line.rule) : undefined;
  return [
    refOf(line.n, line.stock ?? 'labor'),
    weekWords(line),
    rule ? DRAW_NAME[rule.kind] : 'draw',
    signedUnits(line.units ?? 0),
    rule ? schedWords(rule.ref) : (line.rule ?? ''),
  ];
}

/** A held draw on `--held` — the surface's phrase where the units would be; no figure (W7-9). */
function heldDrawRow(line: StandingLine, draws: ReadonlyMap<string, DrawRule>): string {
  const rule = line.rule !== undefined ? draws.get(line.rule) : undefined;
  return [refOf(line.n, line.stock ?? 'labor'), weekWords(line), rule ? DRAW_NAME[rule.kind] : 'draw', 'held for an unlinked author'].join('  ');
}

// ─────────────────────────── receipts (W9) ───────────────────────────

/** A whole or fractional amount of units as a person reads it (`12,720`, `2.5`). */
function amountWords(centi: number): string {
  const abs = Math.abs(centi) / 100;
  const words = abs.toLocaleString('en-US', { maximumFractionDigits: 2 });
  return centi < 0 ? `−${words}` : words;
}

/** The half-life as a receipt says it (`14 days`), or null when nothing fades. */
function halfLifeWords(h: number): string | null {
  if (!Number.isFinite(h)) return null;
  const days = Number((h / 86_400).toFixed(2));
  return `${days} day${days === 1 ? '' : 's'}`;
}

/**
 * The decay line (the transcript's *Decay: minted 12,720 · worth 12,720 now
 * (half-life 14 days).*): what the lines credited when written and what that
 * is worth now, each from its own instant; a line that never fades says so.
 */
function decayLine(lines: readonly StandingLine[]): string {
  const h = halfLifeS();
  const now = realNow();
  let minted = 0;
  let worth = 0;
  for (const l of lines) {
    const credit = (l.units ?? 0) - (l.debtPaid ?? 0);
    minted += credit;
    const fades = (l.stock ?? 'capital') !== 'capital' && l.fades !== false && Number.isFinite(h);
    worth += fades ? credit * Math.pow(2, -(now - l.at) / 1000 / h) : credit;
  }
  if (lines.every((l) => l.fades === false)) return `  Decay: minted ${amountWords(minted)} · never fades.`;
  const life = halfLifeWords(h);
  return `  Decay: minted ${amountWords(minted)} · worth ${amountWords(Math.round(worth))} now${life ? ` (half-life ${life})` : ''}.`;
}

/** The reversals of a receipt's lines, each as the ledger prints it (`#m-0040  …  reversal of #m-0031  −20`). */
async function reversalRows(fold: LedgerFold, lines: readonly StandingLine[], clauses: readonly AwardClause[]): Promise<string[]> {
  const out: string[] = [];
  for (const l of lines) {
    const by = fold.reversedBy.get(l.n);
    const reversal = by !== undefined ? await StandingLine.numbered(by) : null;
    if (reversal) out.push(`  ${(await columnsOf(reversal, clauses)).filter((c) => c !== '').join('  ')}`);
  }
  return out;
}

/** Is a ledger line one the award log lists — a Make award? Those receipts are public. */
function onAwardLog(line: StandingLine): boolean {
  return line.stock === 'labor' && line.kind === 'award';
}

/** The lines a receipt opens with `line` (D20): a trope or moderation-pay line's (provision, week) group, else itself. */
async function groupOf(line: StandingLine, clauses: readonly AwardClause[]): Promise<StandingLine[]> {
  const grouped = line.kind === 'trope' || (line.kind === 'award' && clauseOf(clauses, line)?.getTrigger() === 'report-resolved');
  if (!grouped || line.holder === undefined || line.rule === undefined) return [line];
  const members = new Set(await membersOf(line.holder));
  const week = line.week ?? line.day;
  const same = await StandingLine.find<StandingLine>({ kind: line.kind, rule: line.rule });
  return same.filter((l) => l.holder !== undefined && members.has(l.holder) && (l.week ?? l.day) === week).sort((a, b) => a.n - b.n);
}

/** A seat's body as a receipt names it (`Constabulary`), from its row; else its path's last word. */
async function seatName(body: string): Promise<string> {
  try {
    const named = await TemplateApi.presentationOf(body);
    if (named) return named.bare();
  } catch {
    // @quiet a body no row names is called by its path's last word
  }
  const leaf = leafOf(body).replace(/-/g, ' ');
  return `${leaf.charAt(0).toUpperCase()}${leaf.slice(1)}`;
}

/**
 * A content path as a receipt names it (`Dave's Bar`, `the pint glass`): a
 * PLACE standing now by its own name (the lounge's is the game's — *The
 * Pantera's Box Lounge* — and only the live place says so), else from its
 * row; else its last word.
 */
async function pathName(path: string): Promise<string> {
  // ⚠ All by the path, never the singleton read: a kind's path (an exit, a glass) has many and that read throws.
  const live = StuffApi.findAllByTemplatePath(path);
  const place = live.length === 1 ? live[0] : undefined;
  if (place instanceof Place) return place.presentationPhrase().definite();
  try {
    const named = await TemplateApi.presentationOf(path);
    if (named) return named.definite();
  } catch {
    // @quiet a path no row names is called by its last word
  }
  return leafOf(path).replace(/-/g, ' ');
}

/** `a × b = c` when it is exact, else `a × b → c` (the ledger's own arrow). */
function product(count: number, rate: number, centi: number): string {
  const exact = Math.round(count * rate * 100) === centi;
  return `${countWords(count)} × ${rateWords(rate)} ${exact ? '=' : '→'} ${amountWords(centi)}`;
}

/** The holder's name on its own receipt — the Compact character's public name. */
async function holderName(fold: LedgerFold, holder: string): Promise<string> {
  return nameOfHolder(fold, holder, undefined);
}

/**
 * ⭐ A draw's receipt (the transcript's two): the week's player-buckets that
 * touched the author's content (or ran a bound clause) × the rate, the parts
 * — places by name, the things used together, clauses with the reader's
 * share and their verification — the credit and its commits, and the decay.
 * Counts only: no player, no instant.
 */
async function drawReceipt(fold: LedgerFold, line: StandingLine, rule: DrawRule | undefined): Promise<{ heading: string; lines: string[]; commits: string[] }> {
  const kind = rule?.kind ?? 'content';
  const parts = line.parts ?? [];
  const unlinked = line.outcome === 'unlinked';
  const meter = line.meter === 'provisional' ? 'provisional (alpha meter)' : line.meter;
  const name = DRAW_NAME[kind];
  const heading = [`${name.charAt(0).toUpperCase()}${name.slice(1)}, ${weekWords(line)}`, ...(meter ? [meter] : []), ...(unlinked ? ['held for an unlinked author'] : [])].join(' · ');
  const total = parts.reduce((sum, p) => sum + p.units, 0);
  const keys = new Set(parts.map((p) => p.key));
  const span = line.week ? new StandingWeek(lawSetting(AppSettingKeys.standingWeekOpens)).named(line.week) : null;
  const uses = span ? await (await playLog()).playUses(span.startMs, span.endMs) : [];
  const rate = lawNumber(kind === 'content' ? AppSettingKeys.standingMakeContentRate : AppSettingKeys.standingMakeCodeRate);
  const commits = new Set<string>();
  const out: string[] = [];
  if (kind === 'content') {
    const touched = uses.filter((u) => u.paths.some((p) => keys.has(p.path))).length;
    if (touched > 0 && rate !== null) out.push(`  ${countWords(touched)} player-bucket${touched === 1 ? '' : 's'} touched your content × ${rateWords(rate)} ${Math.round(touched * rate * 100) === total ? '=' : '→'} ${amountWords(total)}`);
    const rows: string[][] = [];
    const things: { units: number; names: string[] } = { units: 0, names: [] };
    for (const p of parts) {
      const shares = await ProvenanceApi.sharesOf(p.key);
      for (const s of shares) if (s.holder === line.holder && s.commit) commits.add(s.commit);
      if (p.key.includes('/place/') || p.key.startsWith('/wiki/')) {
        const counts = p.count !== undefined ? `${countWords(p.count)} bucket${p.count === 1 ? '' : 's'}${p.players !== undefined ? ` · ${countWords(p.players)} player${p.players === 1 ? '' : 's'}` : ''}` : '';
        rows.push([await pathName(p.key), amountWords(p.units), counts]);
      } else {
        things.units += p.units;
        things.names.push(await pathName(p.key));
      }
    }
    if (things.units > 0) {
      const shown = things.names.slice(0, 2).join(', ');
      rows.push(['the things used', amountWords(things.units), `(${shown}${things.names.length > 2 ? ', …' : ''})`]);
    }
    out.push(...tabulateRight(rows).map((r) => `    ${r}`));
    const who = unlinked ? 'Held for an unlinked author' : `Credited to ${await holderName(fold, line.holder ?? '')} as the author of record`;
    out.push(`  ${who}${commits.size > 0 ? " — from git (commits on the line's card)" : ''}.`);
  } else {
    const clauses = new Set(parts.map((p) => p.key));
    const ran = uses.filter((u) => u.runs.some((act) => act.some((key) => clauses.has(key.slice(0, Math.max(0, key.indexOf('#'))))))).length;
    if (ran > 0 && rate !== null) out.push(`  ${countWords(ran)} player-bucket${ran === 1 ? '' : 's'} ran a bound clause × ${rateWords(rate)} ${Math.round(ran * rate * 100) === total ? '=' : '→'} ${amountWords(total)}, by clause weight:`);
    const rows: string[][] = [];
    let first = true;
    const catalogue = await laws();
    for (const p of parts) {
      const bindings = (await ProvenanceApi.bindingsOf(p.key)).filter((b) => b.verified);
      const all = bindings.reduce((sum, b) => sum + b.shares.reduce((t, s) => t + s.weight, 0), 0);
      const mine = bindings.reduce((sum, b) => sum + b.shares.filter((s) => s.holder === line.holder).reduce((t, s) => t + s.weight, 0), 0);
      for (const b of bindings) {
        if (b.verifiedAt) commits.add(b.verifiedAt);
        for (const s of b.shares) if (s.holder === line.holder && s.commit) commits.add(s.commit);
      }
      const at = bindings.find((b) => b.verifiedAt)?.verifiedAt ?? null;
      const notes: string[] = [];
      if (all > 0) notes.push(`your share ${Math.round((mine / all) * 100)}% (git)`);
      if (at !== null) notes.push(first ? `verified: its clause test passed in the suite at ${at.slice(0, 4)}…` : 'verified');
      if (at !== null) first = false;
      const provision = p.key.slice(p.key.indexOf('/') + 1);
      const title = await catalogue.titleOf(p.key);
      rows.push([`${title ? shortTitle(title) : p.key.split('/')[0]} ${provision}`, amountWords(p.units), notes.join(' · ')]);
    }
    out.push(...tabulateRight(rows).map((r) => `    ${r}`));
    out.push('  Code bound to no clause earns nothing by draw.');
  }
  if (!unlinked) out.push(decayLine([line]));
  return { heading, lines: out, commits: [...commits] };
}

/** Name · amount (right-aligned) · note — a receipt's part rows. */
function tabulateRight(rows: readonly string[][]): string[] {
  const name = Math.max(0, ...rows.map((r) => (r[0] ?? '').length));
  const amount = Math.max(0, ...rows.map((r) => (r[1] ?? '').length));
  return rows.map(([n = '', a = '', note = '']) => `${n.padEnd(name)}  ${a.padStart(amount)}${note ? `   ${note}` : ''}`.trimEnd());
}

/**
 * How a seat's resolutions stood, in the transcript's words and order
 * (*5 holds ended unchallenged, 2 pleaded, 1 dismissal*). ⚠ Only those
 * three have words: an upheld, varied or lapsed case, a false positive, a
 * release, a mode and an act that stood at once are counted in the total
 * and named nowhere (a product gap, standing plan W9).
 */
function stoodWords(how: readonly (HowStood | undefined)[]): string {
  const count = (k: HowStood): number => how.filter((h) => h === k).length;
  const held = count('unchallenged');
  const pleaded = count('pleaded');
  const dismissed = count('dismissed');
  const parts: string[] = [];
  if (held > 0) parts.push(`${countWords(held)} hold${held === 1 ? '' : 's'} ended unchallenged`);
  if (pleaded > 0) parts.push(`${countWords(pleaded)} pleaded`);
  if (dismissed > 0) parts.push(`${countWords(dismissed)} dismissal${dismissed === 1 ? '' : 's'}`);
  return parts.join(', ');
}

/**
 * ⭐ Moderation pay's receipt (the transcript's `#m-0031`): the week's
 * resolutions by the seat they were resolved from — *your* seat to its
 * holder, *the* seat to anyone else (the award log is public) — the
 * arithmetic under the weekly cap, reversals and decay. Counts only.
 */
async function payReceipt(fold: LedgerFold, group: readonly StandingLine[], clause: AwardClause, yours: boolean): Promise<string[]> {
  const out: string[] = [];
  const bySeat = new Map<string, StandingLine[]>();
  let unnamed = 0;
  for (const l of group) {
    if (l.body) bySeat.set(l.body, [...(bySeat.get(l.body) ?? []), l]);
    else unnamed += 1;
  }
  const entries = group.map((l) => entryOf(l.act)).filter((e): e is number => e !== null);
  const how = entries.length > 0 ? await ModerationApi.howStoodOf(entries) : {};
  for (const [body, lines] of bySeat) {
    const n = lines.length;
    const split = stoodWords(lines.map((l) => how[entryOf(l.act) ?? -1]));
    out.push(`  ${countWords(n)} report${n === 1 ? '' : 's'} resolved from ${yours ? 'your' : 'the'} ${await seatName(body)} seat${split ? `: ${split}` : ''}.`);
  }
  if (unnamed > 0) out.push(`  ${countWords(unnamed)} report${unnamed === 1 ? '' : 's'} resolved and standing.`);
  const paid = group.reduce((sum, l) => sum + (l.units ?? 0), 0);
  const amount = clause.getAmount();
  const cap = clause.getCap();
  const sum = amount !== null ? product(group.length, amount, Math.round(group.length * amount * 100)) : amountWords(paid);
  const capped = group.some((l) => l.outcome === 'capped');
  if (cap !== null) out.push(`  ${sum}${capped ? `; ${amountWords(paid)}` : ','} under the weekly cap (${countWords(cap)}).`);
  else out.push(`  ${sum}.`);
  out.push(...(await reversalRows(fold, group, [clause])));
  out.push(decayLine(group));
  return out;
}

/**
 * A trope's receipt (D20 — a provision's week of matches): the trope's name
 * and its provision on the heading (the ledger's own row), the matches and
 * their arithmetic — the weekly cap where it cut, debt paid first, debt
 * recorded — reversals and decay. ⚠ Never the trope's telling, never with
 * whom, never when.
 */
async function tropeReceipt(fold: LedgerFold, group: readonly StandingLine[], entry: ScheduleEntry | undefined): Promise<string[]> {
  const out: string[] = [];
  const gross = group.reduce((sum, l) => sum + (l.units ?? 0), 0);
  const debt = group.reduce((sum, l) => sum + (l.debt ?? 0), 0);
  const debtPaid = group.reduce((sum, l) => sum + (l.debtPaid ?? 0), 0);
  const n = group.length;
  if (entry && !entry.isDebt()) out.push(`  ${product(n, entry.getAmount(), gross)}`);
  if (group.some((l) => l.outcome === 'capped')) {
    const cap = entry?.getCap() ?? lawNumber(AppSettingKeys.standingPlayWeeklyCap);
    if (cap !== null) out.push(`  ${amountWords(entry?.isDebt() ? debt : gross)}, under the weekly cap (${countWords(cap)}).`);
  }
  if (debt > 0) out.push(`  debt ${amountWords(debt)}`);
  if (debtPaid > 0) out.push(`  ${amountWords(gross)} − ${amountWords(debtPaid)} debt = ${amountWords(gross - debtPaid)}`);
  out.push(...(await reversalRows(fold, group, [])));
  if (gross > 0) out.push(decayLine(group));
  return out;
}

/**
 * ⭐ One line opened (`standing receipt <#line>`, standing plan W9): the
 * line's heading — the ledger's own row, or the transcript's draw heading —
 * then its parts, acts and arithmetic. A Make award line is public (the
 * award log's); any other opens only for the account holding it, and a
 * Play line never for anyone else. ⚠ Never names another player, never
 * says when an act happened, and the frame carries no identity path.
 */
async function receiptImpl(lineWord: string): Promise<ReceiptAnswer> {
  const n = lineNumberOf(lineWord);
  const fold = foldOrNull();
  if (!fold || !active() || n === null) return refused('standing-no-line', { line: n ?? 0 });
  const line = await StandingLine.numbered(n);
  if (!line || line.kind === 'post' || line.kind === 'withdraw' || line.kind === 'close') return refused('standing-no-line', { line: n });
  const user = await actingAccount();
  const holders = user ? await holdersOfAccount(user) : [];
  const yours = line.holder !== undefined && holders.includes(line.holder);
  if (!yours && !onAwardLog(line)) {
    // The transcript's refusal for a Play line; any other line is the reader's own standing's.
    return refused(line.stock === 'consumer' ? 'standing-receipt-not-yours' : 'standing-not-yours');
  }
  const catalogue = await laws();
  const clauses = await catalogue.awards();
  const stock = line.stock ?? 'capital';
  const ref = refOf(line.n, stock);
  const frame = (heading: string, lines: string[], commits: string[] = []): ReceiptAnswer => ({ ok: true, receipt: { ref, heading, lines, commits } });
  if (line.kind === 'draw') {
    const drawn = await drawReceipt(fold, line, line.rule !== undefined ? (await drawRules()).get(line.rule) : undefined);
    return frame(drawn.heading, drawn.lines, drawn.commits);
  }
  if (stock === 'capital') {
    const byN = new Map<number, StandingLine>();
    if (line.cites !== undefined) {
      const cited = await StandingLine.numbered(line.cites);
      if (cited) byN.set(cited.n, cited);
    }
    const era = line.era ? [`  era ${line.era} · weight ${rateWords(fold.eraWeight.get(line.era) ?? 1)}`] : [];
    return frame(await wordLine(fold, line, byN), era);
  }
  const group = await groupOf(line, clauses);
  const first = group[0] ?? line;
  const clause = clauseOf(clauses, first);
  if (line.kind === 'trope') {
    const entries = await catalogue.schedule();
    const row = tropeRows(group, entries).get(group[group.length - 1]?.n ?? line.n);
    return frame((row ?? (await columnsOf(first, clauses))).join('  '), await tropeReceipt(fold, group, entries.find((e) => e.getCitation() === first.rule)));
  }
  if (clause?.getTrigger() === 'report-resolved') {
    const row = payRows(group, clauses).get(group[group.length - 1]?.n ?? line.n);
    return frame((row ?? (await columnsOf(first, clauses))).join('  '), await payReceipt(fold, group, clause, yours));
  }
  const body: string[] = [];
  if ((line.debtPaid ?? 0) > 0) {
    body.push(`  ${amountWords(line.units ?? 0)} − ${amountWords(line.debtPaid ?? 0)} debt = ${amountWords((line.units ?? 0) - (line.debtPaid ?? 0))}`);
  }
  if (line.outcome === 'capped' && clause?.getCap() != null) {
    body.push(`  ${amountWords(line.units ?? 0)}, under the weekly cap (${countWords(clause.getCap() ?? 0)}).`);
  }
  body.push(...(await reversalRows(fold, [line], clauses)));
  if (line.kind !== 'pledge' && line.kind !== 'release' && line.kind !== 'reversal') body.push(decayLine([line]));
  return frame((await columnsOf(line, clauses)).filter((c) => c !== '').join('  '), body);
}

// ─────────────────────────── the award log (W9) ───────────────────────────

/**
 * ⭐ The award log (`standing awards [--week <date>]`): every Make award line
 * minted in one standing week — the current one, or the one a date falls in
 * — as *kind · recipient · amount · act · provision*: moderation pay one row
 * per recipient (its reports counted), each merit award its own row (its
 * reason and its office). The provision is cited on the first row of each.
 * Public — the government spending. A recipient is named as the line names
 * them (the name an office typed), else by their Compact character's public
 * name; nothing else of theirs.
 */
/**
 * ⭐ The stake (standing plan D39; the Votes Act 4.3): each subject's share
 * of the units paid under `citations` in the last closed week (the newest
 * `close` line's) — a ledger sum by `rule` over the lines naming that week, each line counted for the Compact subject its holder
 * answers to. A whole share of nothing is 0. Lines that pay nobody yet
 * (`pledge`, `release`) are not paid.
 */
async function stakesImpl(citations: readonly string[], subjects: readonly string[]): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const s of subjects) out[s] = 0;
  const fold = foldOrNull();
  if (citations.length === 0 || !fold || !active()) return out;
  const weekly = new StandingWeek(lawSetting(AppSettingKeys.standingWeekOpens));
  // ⚠ The last CLOSED week is the newest `close` line's (W13 drive): the
  // close runs a second past the week's end, so its draw lines are dated
  // in the NEXT calendar week — a line belongs to the week it names
  // (`week`), and only a line naming none is placed by when it was written.
  const newest = (await StandingLine.find<StandingLine>({ kind: 'close' }, { sort: { at: -1 }, limit: 1 }))[0];
  const current = weekly.weekOf(realNow());
  const last = (newest?.week ? weekly.named(newest.week) : null) ?? (current ? weekly.before(current) : null);
  if (!last) return out;
  const lines = await StandingLine.find<StandingLine>({
    rule: { $in: [...citations] },
    kind: { $nin: ['pledge', 'release'] },
    $or: [{ week: last.name }, { week: { $exists: false }, at: { $gte: last.startMs, $lt: last.endMs } }],
  });
  let total = 0;
  const by = new Map<string, number>();
  for (const l of lines) {
    const units = l.units ?? 0;
    total += units;
    if (l.holder === undefined) continue;
    if (!fold.answers.has(l.holder)) {
      fold.setAnswer(l.holder, await answerOf(l.holder));
      keepOnRoll(fold, l.holder);
    }
    const subject = fold.answers.get(l.holder);
    if (subject) by.set(subject, (by.get(subject) ?? 0) + units);
  }
  if (total <= 0) return out;
  for (const s of subjects) out[s] = Math.max(0, (by.get(s) ?? 0) / total);
  return out;
}

async function awardsImpl(weekWord?: string): Promise<StandingAnswer> {
  const weekly = new StandingWeek(lawSetting(AppSettingKeys.standingWeekOpens));
  const word = weekWord?.trim();
  const week = word ? (weekly.named(word) ?? weekly.containing(word)) : weekly.weekOf(realNow());
  if (!week) return refused('standing-awards-no-week', { week: word ?? '' });
  const heading = `Week of ${week.name.slice(5)}`;
  const fold = foldOrNull();
  if (!fold || !active()) return { ok: true, lines: [heading] };
  const clauses = await (await laws()).awards();
  const lines = await StandingLine.find<StandingLine>(
    { stock: 'labor', kind: 'award', at: { $gte: week.startMs, $lt: week.endMs } },
    { sort: { n: 1 } },
  );
  const rows: Array<{ rule: string; cells: string[]; units: number }> = [];
  const pay = new Map<string, { rule: string; holder: string; lines: StandingLine[] }>();
  for (const l of lines) {
    const clause = clauseOf(clauses, l);
    if (clause?.getTrigger() === 'report-resolved' && l.holder !== undefined) {
      const key = `${l.rule ?? ''}|${fold.answers.get(l.holder) ?? l.holder}`;
      const group = pay.get(key) ?? { rule: l.rule ?? '', holder: l.holder, lines: [] };
      group.lines.push(l);
      pay.set(key, group);
      continue;
    }
    const who = await nameOfHolder(fold, l.holder, l.display);
    const ref = clause ? schedWords(clause.getRef()) : (l.rule ?? '');
    if (clause?.getPledgedBy() != null || clause?.getTrigger() === 'merit') {
      const office = l.by?.seat ? await CompactApi.seatWords(l.by.seat) : 'an office';
      rows.push({ rule: l.rule ?? '', units: l.units ?? 0, cells: ['merit award', who, amountWords(l.units ?? 0), `"${l.reason ?? ''}" · ${office}`, ref] });
    } else {
      rows.push({ rule: l.rule ?? '', units: l.units ?? 0, cells: [clause?.getRef().provision ?? l.rule ?? 'award', who, amountWords(l.units ?? 0), '', ref] });
    }
  }
  const payRowsOut: typeof rows = [];
  for (const g of pay.values()) {
    const clause = clauseOf(clauses, g.lines[0]!);
    const units = g.lines.reduce((sum, l) => sum + (l.units ?? 0), 0);
    const reports = `${g.lines.length} report${g.lines.length === 1 ? '' : 's'}`;
    payRowsOut.push({
      rule: g.rule,
      units,
      cells: [FACT_LABEL['report-resolved'], await nameOfHolder(fold, g.holder, undefined), amountWords(units), reports, clause ? schedWords(clause.getRef()) : g.rule],
    });
  }
  payRowsOut.sort((a, b) => b.units - a.units);
  const all = [...payRowsOut, ...rows];
  // The provision cited once, on the first row under it (the transcript's log).
  const cited = new Set<string>();
  const cells = all.map((r) => {
    const [kind = '', who = '', amount = '', act = '', ref = ''] = r.cells;
    const why = cited.has(r.rule) ? act : [act, ref].filter((x) => x !== '').join(' · ');
    cited.add(r.rule);
    return [kind, who, amount, why];
  });
  const kindW = Math.max(0, ...cells.map((c) => c[0]!.length));
  const whoW = Math.max(0, ...cells.map((c) => c[1]!.length));
  const amountW = Math.max(0, ...cells.map((c) => c[2]!.length));
  return {
    ok: true,
    lines: [
      heading,
      ...cells.map(([k = '', w = '', a = '', why = '']) => `  ${k.padEnd(kindW)}   ${w.padEnd(whoW)}  ${a.padStart(amountW)}   ${why}`.trimEnd()),
    ],
  };
}

// ─────────────────────────── the fold ───────────────────────────

/**
 * Fold one line into the bookkeeping (not the holder answers), its fading
 * units at half-life `h` (D21): Make and Play fade from the line's own
 * instant — a reversal from the line it reverses, so the two cancel exactly
 * — and Fund and a `fades: false` line (membership) never fade.
 */
function foldLine(fold: LedgerFold, line: StandingLine, h: number): void {
  fold.lastN = Math.max(fold.lastN, line.n);
  switch (line.kind) {
    case 'post':
      fold.posts += 1;
      fold.terms = {
        state: 'posted',
        version: line.version ?? fold.posts,
        rate: line.rate ?? 1,
        era: line.era ?? 'alpha',
        at: line.at,
        edition: line.edition ?? '',
        line: line.n,
      };
      fold.lastEdition = line.edition ?? '';
      return;
    case 'withdraw':
      fold.terms = { state: 'withdrawn', version: line.version ?? fold.posts, at: line.at, line: line.n };
      return;
    // ⭐ A pledge counts toward nobody (D13): it opens a promise in the book,
    // and a release closes one — neither moves a figure.
    case 'pledge':
      if (line.holder !== undefined && line.body !== undefined && line.rule !== undefined) {
        fold.pledges.set(line.n, {
          n: line.n,
          body: line.body,
          holder: line.holder,
          units: line.units ?? 0,
          rule: line.rule,
          ...(line.act !== undefined ? { act: line.act } : {}),
          at: line.at,
        });
      }
      return;
    case 'release':
      if (line.cites !== undefined) fold.pledges.delete(line.cites);
      return;
    case 'award':
      // The mint that keeps a promise closes it (D13).
      if (line.cites !== undefined) fold.pledges.delete(line.cites);
      break;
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
  if (line.rule !== undefined && line.act !== undefined) fold.paid.add(`${line.rule}|${line.act}`);
  // ⭐ Debt (D19): recorded by a debt line, paid by an earning line's `debtPaid`,
  // each fading from its own line's instant; what paid a debt is not credited.
  if (line.holder !== undefined && ((line.debt ?? 0) > 0 || (line.debtPaid ?? 0) > 0)) {
    fold.addDebt(line.holder, line.at, (line.debt ?? 0) - (line.debtPaid ?? 0), h);
  }
  const credit = (line.units ?? 0) - (line.debtPaid ?? 0);
  if (line.holder !== undefined && line.units !== undefined && credit !== 0) {
    const stock = line.stock ?? 'capital';
    const from =
      line.kind === 'reversal'
        ? (line.cites !== undefined ? fold.fadesFrom.get(line.cites) : undefined)
        : stock !== 'capital' && line.fades !== false
          ? line.at
          : undefined;
    if (from !== undefined) {
      fold.addFading(stock, line.holder, from, credit, h);
      fold.fadesFrom.set(line.n, from);
    } else {
      fold.add(stock, line.holder, line.era ?? '', credit);
    }
    fold.holderOf.set(line.n, line.holder);
  }
  if (line.holder !== undefined && !fold.answers.has(line.holder)) fold.setAnswer(line.holder, null);
}

async function recomputeImpl(): Promise<void> {
  const fold = foldOrNull();
  if (!fold) return;
  // Inside the one writer (D13): no line lands between the read and the
  // swap, and nothing reads a half-built fold — the new state is built
  // aside, every await done, then swapped in at once.
  return serially(async () => {
    if (!active()) {
      const before = [...fold.answers.keys()];
      fold.clear();
      for (const holder of before) keepOnRoll(fold, holder);
      fold.warmed = true;
      return;
    }
    const lines = await StandingLine.all();
    const h = halfLifeS();
    const scratch = new LedgerFold();
    for (const line of lines) foldLine(scratch, line, h);
    await readEraWeights(scratch, [...new Set(lines.map((l) => l.era).filter((e): e is string => !!e))]);
    const answers = new Map<string, string | null>();
    for (const holder of scratch.answers.keys()) answers.set(holder, await answerOf(holder));
    // The swap: synchronous from here — the roll moves with it.
    const before = [...fold.answers.keys()];
    fold.clear();
    for (const line of lines) foldLine(fold, line, h);
    for (const [era, weight] of scratch.eraWeight) fold.eraWeight.set(era, weight);
    for (const [holder, answer] of answers) fold.setAnswer(holder, answer);
    for (const holder of new Set([...before, ...fold.answers.keys()])) keepOnRoll(fold, holder);
    fold.warmed = true;
  });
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
  /** The holders whose support counts for this account now and did not before. */
  const attached: string[] = [];
  for (const holder of touched) {
    if (!fold.answers.has(holder)) continue;
    const after = await answerOf(holder);
    // Read and written with no wait between: of two changes at once, one attaches it.
    const before = fold.answers.get(holder) ?? null;
    fold.setAnswer(holder, after);
    if (after !== null && after === subject && (before === null || !subjects.has(before))) attached.push(holder);
    keepOnRoll(fold, holder);
    if (before) pokes.add(before);
    if (after) pokes.add(after);
  }
  for (const s of pokes) SubscriptionApi.poke(SUBSCRIPTION_SOURCES.mql, null, { durableSubject: s });
  // The deed (D12), for a supporter whose gift attached just now — a link,
  // a new Compact character, a fresh start after the reset.
  if (subject) await grantDeed(fold, subject);
  if (attached.length > 0) await tellAttached(fold, userId, await StandingLine.ofHolders(attached));
}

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

/**
 * StandingLogic — the logic behind {@link StandingApi}: the capital ledger,
 * the fold it becomes, and the Receiver-General's acts on it. Every public
 * method carries the `FromModule` gate; sub-logic lives in module-private
 * functions so there are no intra-singleton `this.x()` calls.
 *
 * @internal
 */
@Unshadowable
export class StandingLogic extends ApiLogic {
  /**
   * ⭐⭐ **Who has standing in which chamber** (sweep-2 K15): a ledger holder
   * under each stock it has lines in, whole (`<stock>`) and for the character
   * it answers to (`<stock>|<subject>`). Kept current by what moves the fold: a line
   * written, an account's holders re-answered (a link, an unlink, a new
   * Compact character, a login), a refold, a stage. It only says who to
   * weigh: the ledger is the truth, and a figure is folded and faded when read.
   */
  static readonly ROLL: TrackedDeclaration<string> = {
    name: 'standing.roll',
    storage: 'index',
    feed: { kind: 'written' },
    lifetime: 'relation',
    rebuild() {
      const fold = foldOrNull();
      if (!fold) return [];
      const staged = [...fold.staged.keys()].map((key) => key.slice(key.indexOf('|') + 1));
      return [...new Set([...fold.answers.keys(), ...staged])].map((holder) => ({ member: holder, keys: rollKeysOf(fold, holder) }));
    },
    readers: SecurityPolicies.FromModule('/platform/idea/api/StandingLogic#StandingLogic'),
    writers: SecurityPolicies.FromModule('/platform/idea/api/StandingLogic#StandingLogic'),
  };

  /** See {@link StandingApi} — the login listener's answer (D4, D12), under the Api's root. */
  @CallSecurity(StandingApiCallers)
  public async answerLogin(p: { playerId: string; userId: string }): Promise<void> {
    return onLoginImpl(p);
  }

  /** See {@link StandingApi.unclaimedFund}. */
  @CallSecurity(StandingApiCallers)
  public unclaimedFund(): number | null {
    return unclaimedFundImpl();
  }

  /** See {@link StandingApi.standingOf}. */
  @CallSecurity(StandingApiCallers)
  public standingOf(subject: string, stock: Stock): InfluenceStanding {
    // A figure a test world staged answers first (floor D31).
    const staged = foldOrNull()?.staged.figureAt(stock, subject, realNow()) ?? null;
    if (staged !== null) return new InfluenceStanding(subject, stock, staged, bandFor(stock, staged));
    // A person's standing is shown by their `privacy.standing` (D8).
    AccessApi.requireShown(subject, 'standing');
    return standingOfImpl(subject, stock);
  }

  /**
   * See {@link StandingApi.rollOf}. Read as the world: a private standing
   * still weighs, so nobody's `privacy.standing` is asked.
   */
  @CallSecurity(StandingApiCallers)
  public async rollOf(stock: Stock, atMs?: number): Promise<RollMember[]> {
    return atMs === undefined ? rollImpl(stock) : rollAsOfImpl(stock, atMs);
  }

  /** See {@link StandingApi.stageStandingForTest}. */
  @CallSecurity(StandingApiCallers)
  public stage(subject: string, stock: Stock, scalar: number | null): void {
    const fold = foldOrNull();
    if (!fold) throw new Error('StandingLogic.stage: no fold stands to stage on');
    const key = `${stock}|${subject}`;
    fold.staged.set(key, [...(fold.staged.get(key) ?? []), [realNow(), scalar]]);
    keepOnRoll(fold, subject);
  }

  /** See {@link StandingApi.standingForAccount}. */
  @CallSecurity(StandingApiCallers)
  public standingForAccount(subject: string, members: readonly string[], stock: Stock): InfluenceStanding {
    // An account's roll-up is its own (privacy-holes D8): its characters'
    // and the system's — no single character's setting speaks for it.
    AccessApi.requireReader(members, 'standing-not-yours');
    return standingForAccountImpl(subject, members, stock);
  }

  /** The band a figure in `stock` sits in, on that chamber's own ladder (D22). */
  @CallSecurity(StandingApiCallers)
  public bandFor(stock: Stock, scalar: number): Band {
    return bandFor(stock, scalar);
  }

  /** See {@link StandingApi.fact}. */
  @CallSecurity(StandingApiCallers)
  public async fact(fact: StandingFact): Promise<number> {
    return factImpl(fact);
  }

  /** See {@link StandingApi.settled}. */
  @CallSecurity(StandingApiCallers)
  public async settled(act: string, outcome: Settlement, beatAct?: string): Promise<void> {
    return settledImpl(act, outcome, beatAct);
  }

  /** See {@link StandingApi.pledges}. */
  @CallSecurity(StandingApiCallers)
  public async pledges(body?: string): Promise<StandingAnswer> {
    return pledgesImpl(body);
  }

  /** See {@link StandingApi.closeWeek}. */
  @CallSecurity(StandingApiCallers)
  public async closeWeek(week?: string): Promise<WeekClose> {
    return closeWeekImpl(week);
  }

  /** See {@link StandingApi.armWeekly} — how long until the week closes. */
  @CallSecurity(StandingApiCallers)
  public msToClose(): number | null {
    return msToCloseImpl();
  }

  /** The draw a close of `week` writes, recomputed from the raw facts (D8). */
  @CallSecurity(StandingApiCallers)
  public async weekDraw(week: string): Promise<Array<{ holder: string; parts: StandingLinePart[]; units: number; outcome?: 'unlinked' }>> {
    const span = new StandingWeek(lawSetting(AppSettingKeys.standingWeekOpens)).named(week);
    if (!span || !active()) return [];
    return (await weekDrawImpl(span)).map(({ holder, parts, units, unlinked }) =>
      unlinked ? { holder, parts, units: 0, outcome: 'unlinked' as const } : { holder, parts, units });
  }

  /** See {@link StandingApi.tropeMatched}. */
  @CallSecurity(StandingApiCallers)
  public async tropeMatched(match: TropeMatch): Promise<number> {
    return tropeMatchedImpl(match);
  }

  /** See {@link StandingApi.readout} — the three figures laid out in columns. */
  @CallSecurity(StandingApiCallers)
  public laidOut(figures: ReadonlyArray<{ chamber: Chamber; band: BandName; units: number }>): ChamberFigure[] {
    return laidOutImpl(figures);
  }

  /** See {@link StandingApi.readout} — what an account's Play is made of. */
  @CallSecurity(StandingApiCallers)
  public async playParts(members: readonly string[]): Promise<PlayParts> {
    AccessApi.requireReader(members, 'standing-not-yours');
    return playPartsImpl(members);
  }

  /** See {@link StandingApi.refoldLedger}. The Api's need calls it directly (a need cannot go through its own Api). */
  @CallSecurity(StandingApiCallers)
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
  public async ledger(which: 'ledger' | 'held', chamber?: string): Promise<StandingAnswer> {
    return ledgerImpl(which, chamber);
  }

  /** See {@link StandingApi.award}. */
  @CallSecurity(StandingApiCallers)
  public async award(chamber: string, who: string, units: string, reason: string): Promise<StandingAnswer> {
    return awardImpl(chamber, who, units, reason);
  }

  /** See {@link StandingApi.receipt}. */
  @CallSecurity(StandingApiCallers)
  public async receipt(line: string): Promise<ReceiptAnswer> {
    return receiptImpl(line);
  }

  /** See {@link StandingApi.awards}. */
  @CallSecurity(StandingApiCallers)
  public async awards(week?: string): Promise<StandingAnswer> {
    return awardsImpl(week);
  }

  /** See {@link StandingApi.stakes}. */
  @CallSecurity(StandingApiCallers)
  public async stakes(citations: readonly string[], subjects: readonly string[]): Promise<Record<string, number>> {
    return stakesImpl(citations, subjects);
  }

  /** See {@link StandingApi.reverse}. */
  @CallSecurity(StandingApiCallers)
  public async reverse(line: string, reference: string, reason: string): Promise<StandingAnswer> {
    return reverseImpl(line, reference, reason);
  }

  /** See {@link StandingApi.lines}. */
  @CallSecurity(StandingApiCallers)
  public async lines(who: string, chamber?: string): Promise<StandingAnswer> {
    return linesImpl(who, chamber);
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

  /** See {@link StandingApi.fundTickerLine}. */
  @CallSecurity(StandingApiCallers)
  public async fundTickerLine(): Promise<string | null> {
    return fundTickerLineImpl();
  }
}
