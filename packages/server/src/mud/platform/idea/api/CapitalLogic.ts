// CapitalLogic — the logic singleton behind CapitalApi (capital-faucet).
// (Doc comment on the class below so @internal lands on the reflection.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import CapitalLine, { CHARTER_MATCH_HOLDER, PRIME_HOLDER } from '../../../lib/standing/CapitalLine';
import { Band, DEFAULT_BAND_THRESHOLDS } from '../../../lib/standing/Band';
import type { BandThreshold } from '../../../lib/standing/Band';
import { InfluenceStanding } from '../../../lib/standing/InfluenceStanding';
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
import type CapitalStandings from '../standings/CapitalStandings';
import type { CapitalFold } from '../standings/CapitalStandings';

const CapitalApiCallers = SecurityPolicies.FromModule('/api/capital#CapitalApi');

/** Where the fold lives (a boot singleton; absent → every read is zero). */
const STANDINGS_PATH = '/platform/idea/standings/CapitalStandings';
/** Where each era's weight is read (capital-faucet D9). */
const ERA_ROOT = '/compact/eras';

/** The fold, or null before the singleton stands (tests, pre-boot). */
function foldOrNull(): CapitalFold | null {
  const standings = StuffApi.findByTemplatePath<CapitalStandings>(STANDINGS_PATH);
  return standings ? standings.getFold() : null;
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
    return DEFAULT_BAND_THRESHOLDS;
  }
}

/** Centi-units → units. */
function unitsOf(centi: number): number {
  return centi / 100;
}

function standingOfImpl(subject: string): InfluenceStanding {
  const fold = foldOrNull();
  const scalar = fold ? unitsOf(fold.weightedForSubject(subject)) : 0;
  return new InfluenceStanding(subject, 'capital', scalar, Band.fromScalar(scalar, bandThresholds()));
}

/** An account's roll-up: the members' figures summed (only its Compact subject holds any). */
function standingForAccountImpl(subject: string, members: readonly string[]): InfluenceStanding {
  const fold = foldOrNull();
  let centi = 0;
  if (fold) for (const m of members) centi += fold.weightedForSubject(m);
  const scalar = unitsOf(centi);
  return new InfluenceStanding(subject, 'capital', scalar, Band.fromScalar(scalar, bandThresholds()));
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
  if (holder === CHARTER_MATCH_HOLDER) {
    const beneficiary = await CompactApi.charterBeneficiary();
    return beneficiary ? subjectOfUser(await User.findById<User>(beneficiary.userId)) : null;
  }
  return subjectOfUser(await accountOfIdentity(holder));
}

/** Read each era's weight from its row (absent or malformed → 1). */
async function readEraWeights(fold: CapitalFold, eras: Iterable<string>): Promise<void> {
  for (const era of eras) {
    if (fold.eraWeight.has(era)) continue;
    let weight = 1;
    try {
      const doc = await DocumentApi.read(`${ERA_ROOT}/${era}`);
      const w = (doc?.data as { weight?: unknown } | undefined)?.weight;
      if (typeof w === 'number' && Number.isFinite(w) && w >= 0) weight = w;
    } catch (err) {
      console.warn(`capital: era '${era}' weight unread, counting it 1:`, err);
    }
    fold.eraWeight.set(era, weight);
  }
}

// ─────────────────────────── the fold ───────────────────────────

/** Fold one line into the bookkeeping (not the holder answers). */
function foldLine(fold: CapitalFold, line: CapitalLine): void {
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
      break;
  }
  if (line.holder !== undefined && line.units !== undefined && line.units !== 0) {
    fold.add(line.holder, line.era ?? 'beta', line.units);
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
  const lines = await CapitalLine.all();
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
}

/**
 * CapitalLogic — the logic behind {@link CapitalApi}: the capital ledger,
 * the fold it becomes, and the Receiver-General's acts on it. Every public
 * method carries the `FromModule` gate; sub-logic lives in module-private
 * functions so there are no intra-singleton `this.x()` calls.
 *
 * @internal
 */
@Unshadowable
export class CapitalLogic extends ApiLogic {
  /** See {@link CapitalApi.standingOf}. */
  @CallSecurity(CapitalApiCallers)
  public standingOf(subject: string): InfluenceStanding {
    // A person's standing is shown by their `privacy.standing` (D8).
    AccessApi.requireShown(subject, 'standing');
    return standingOfImpl(subject);
  }

  /** See {@link CapitalApi.standingForAccount}. */
  @CallSecurity(CapitalApiCallers)
  public standingForAccount(subject: string, members: readonly string[]): InfluenceStanding {
    AccessApi.requireReader(members, 'standing-not-yours');
    return standingForAccountImpl(subject, members);
  }

  /** See {@link CapitalApi.recompute}. */
  @CallSecurity(CapitalApiCallers)
  public async recompute(): Promise<void> {
    return recomputeImpl();
  }

  /** See {@link CapitalApi.accountChanged}. */
  @CallSecurity(CapitalApiCallers)
  public async accountChanged(userId: string): Promise<void> {
    return accountChangedImpl(userId);
  }
}
