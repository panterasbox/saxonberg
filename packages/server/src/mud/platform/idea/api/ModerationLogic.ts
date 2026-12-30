// ModerationLogic — the hot-reloadable logic singleton behind ModerationApi.
// (Doc comment on the class below so @internal lands on the reflection.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity } from '../../../lib/security/decorators';
import { law, LawClause } from '../../../lib/governance/LawBinding';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { Stuff } from '../../../lib/stuff/Stuff';
import { Refusal } from '../../../lib/errors';
import { StuffApi } from '../../../api/stuff';
import { MixinApi } from '../../../api/mixin';
import { PlayerApi } from '../../../api/player';
import { PersistApi } from '../../../api/persist';
import { TrackedApi, type TrackedDeclaration } from '../../../api/tracked';
import { AppApi } from '../../../api/app';
import { CompactApi } from '../../../api/compact';
import { EmploymentApi } from '../../../api/employment';
import type { Position } from '../../../lib/employment/Position';
import { EXITED_STATUSES } from '../../../lib/employment/Employment';
import { ParcelApi } from '../../../api/parcel';
import { TemplatePathPrefixes } from '../../../lib/paths';
import { DocumentApi } from '../../../api/document';
import { ExecutionContextApi } from '../../../api/execution-context';
import { WorldClockApi } from '../../../api/worldclock';
import { SecurityApi } from '../../../api/security';
import { ReactionApi } from '../../../api/reaction';
import { ChatApi } from '../../../api/chat';
import { MessageApi } from '../../../api/message';
import { CommandApi } from '../../../api/command';
import { RecordApi } from '../../../api/record';
import { SocialApi } from '../../../api/social';
import { ConnectionApi } from '../../../api/connection';
import { Mml } from '../../../api/mml';
import { SubjectApi } from '../../../api/subject';
import type Subject from '../../../lib/forum/Subject';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import ModerationEvent, {
  type ModerationEvidence,
  type ModerationEventFields,
  type ModerationSeatRef,
} from '../../../lib/moderation/ModerationEvent';
import {
  Sanction,
  type BanLevel,
  type GrantableAct,
  type ModerationAct,
  type ModerationGrant,
  type ModerationSubject,
  type SanctionClass,
} from '../../../lib/moderation/Sanction';
import { ModerationNode } from '../../../lib/moderation/ModerationNode';
import { HostFilter } from '../../../lib/moderation/HostFilter';
import { TokenBucket } from '../../../lib/moderation/TokenBucket';
import { readFileSync } from 'fs';
import { User } from '../../../lib/identity/User';
import { AccountLink } from '../../../lib/identity/AccountLink';
import AccountAddress, { type AccountAddressKind } from '../../../lib/moderation/AccountAddress';
import { PersistedRecord } from '../../../lib/persistence/PersistedRecord';
import ChronicleEntry from '../../../lib/chronicle/ChronicleEntry';
import { AVATAR_IDENTITY_PREFIX } from '../../../lib/character/Estate';
import { Mixins } from '../../../lib/mixin';
import { ContainmentApi } from '../../../api/containment';
import type { Container } from '../../../lib/spatial/Container';
import ModerationRegistry from '../registry/ModerationRegistry';
import { StreamApi } from '../../../api/stream';
import { CourtApi } from '../../../api/court';
import { StandingApi } from '../../../api/standing';
import { TwitchClient, TWITCH_MAX_TIMEOUT_S } from '../../../../backend/TwitchClient';
import { Traversal } from '../../../lib/place/Traversal';
import type {
  ActAnswer,
  ActRequest,
  AmendChange,
  BanEvidence,
  ConductCode,
  CourtEntered,
  CourtEntry,
  FileAnswer,
  HoldFacts,
  FileRequest,
  QueueRow,
  Resolution,
  ResolveAnswer,
  ConductRule,
  HistoryView,
  LogRow,
  AutomodAsk,
  TuneAnswer,
  TwitchOffer,
  ExternalAsk,
  Finality,
  HowStood,
} from '../../../api/moderation';

const ModerationApiCallers = SecurityPolicies.FromModule('/api/moderation#ModerationApi');

const REGISTRY_PATH = '/platform/idea/registry/ModerationRegistry';

/** Rows a history page holds. */
const PAGE_SIZE = 50;

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;

/** The fallbacks when a setting is unseeded or unreadable (the shipped values). */
const FALLBACK = {
  realmOrganization: '/compact/executive/organization/constabulary',
  conductPath: '/compact/conduct/current',
  holdBackstop: 14 * DAY,
  sentenceOver: DAY,
  citeWindow: 10 * MINUTE,
  defaultMute: 10 * MINUTE,
  defaultBan: DAY,
  defaultNetwork: 7 * DAY,
  defaultInspect: DAY,
} as const;

/* ─────────────────────────── the registry, the clock ──────────────── */

function registry(): ModerationRegistry {
  return StuffApi.singletonSync(REGISTRY_PATH, () => new ModerationRegistry());
}

/**
 * The clock's offset: zero in play; in a test world, what the sanction
 * clock set — read back from its setting the first time after a restart.
 */
function clockOffset(): number {
  const reg = registry();
  const held = reg.getClockOffset();
  if (held !== null) return held;
  let seeded = 0;
  if (SecurityApi.isTestEnvironment()) {
    const stored = Number(settingOr(AppSettingKeys.moderationTestClockOffset, '0'));
    seeded = Number.isFinite(stored) ? Math.trunc(stored) : 0;
  }
  reg.setClockOffset(seeded);
  return seeded;
}

/** ⭐ The moderation clock: real time, plus the test world's offset (zero in play). */
function now(): number {
  return Date.now() + clockOffset();
}

/**
 * Set the sanction clock (test world only — the Api static is `@TestOnly`),
 * and keep it in its setting when the acting person may write it, so a
 * restart reads the same clock.
 */
async function setClockOffsetImpl(ms: number): Promise<{ persisted: boolean }> {
  registry().setClockOffset(ms);
  if (!PersistApi.isConnected()) return { persisted: false };
  const write = await AppApi.setSetting(AppSettingKeys.moderationTestClockOffset, String(Math.trunc(ms)));
  return { persisted: write.ok };
}

/* ─────────────────────────── settings ─────────────────────────────── */

function settingOr(key: string, fallback: string): string {
  try {
    const v = AppApi.setting(key);
    return v !== undefined && v !== null && String(v).trim() !== '' ? String(v).trim() : fallback;
  } catch {
    // @quiet the settings row is not warmed (a unit world, or before boot):
    // the shipped value stands, which is what an unseeded key means.
    return fallback;
  }
}

/** A duration setting in ms; an unparseable value falls back. */
function durationSetting(key: string, fallback: number): number {
  const parsed = parseDurationImpl(settingOr(key, ''));
  return typeof parsed === 'number' ? parsed : fallback;
}

/* ─────────────────────────── durations ────────────────────────────── */

const UNIT_MS: Readonly<Record<string, number>> = { s: SECOND, m: MINUTE, h: HOUR, d: DAY, w: WEEK };

/**
 * `10m` · `90s` · `2h` · `7d` · `2w` → ms; `permanent` → `'permanent'`;
 * anything else → null (not a duration).
 */
function parseDurationImpl(text: string): number | 'permanent' | null {
  const t = String(text ?? '').trim().toLowerCase();
  if (t === 'permanent' || t === 'forever') return 'permanent';
  const m = /^(\d+)\s*([smhdw])$/.exec(t);
  if (!m) return null;
  const n = Number(m[1]);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n * UNIT_MS[m[2]!]!;
}

/** "10 minutes", "2 weeks" — for a refusal's facts. */
function spanText(ms: number): string {
  for (const [size, word] of [
    [WEEK, 'week'],
    [DAY, 'day'],
    [HOUR, 'hour'],
    [MINUTE, 'minute'],
    [SECOND, 'second'],
  ] as const) {
    if (ms >= size) {
      const n = Math.round(ms / size);
      return `${n} ${word}${n === 1 ? '' : 's'}`;
    }
  }
  return 'a moment';
}

/* ─────────────────────────── who is acting ────────────────────────── */

/** ⚠ An act with no acting context is a defect, not a refusal (P3). */
function requireActingPerson(what: string): Stuff {
  const actor: unknown = ExecutionContextApi.getActor();
  if (!(actor instanceof Stuff)) {
    throw new Error(`ModerationApi.${what}: nobody is acting`);
  }
  return actor;
}

/** The character id (a player's) or identity path recorded as `actorPlayerId`. */
function actorIdOf(actor: Stuff): string {
  if (PlayerApi.isAvatarStuff(actor)) return actor.getPlayerId();
  return actor.getIdentityPath() ?? actor.getTemplatePath() ?? '';
}

/** The moderation subject key of a live body: its account, else its guest principal (the body's own read). */
function subjectKeyOfBody(body: Stuff): string | null {
  return MixinApi.isCitizen(body) ? body.moderationSubject().key : null;
}

/**
 * ⭐ Who the acting person answers as (W5): a body, its own subject; at the
 * sign-in screen — a `Login`, which has no body — the account the session
 * signed in as. A guest's sign-in screen, and anything else, answers as
 * nobody.
 */
function subjectOfActor(actor: Stuff): ModerationSubject | null {
  if (MixinApi.isCitizen(actor)) return actor.moderationSubject();
  if (MixinApi.isHasInteractive(actor)) {
    for (const interactive of actor.getInteractives()) {
      const user = interactive.getUser();
      const userId = String(user._id ?? '');
      if (user.anonymous || userId === '') return null;
      return { key: `account:${userId}`, playerId: null, name: '' };
    }
  }
  return null;
}

/** The name a character carries now — its body's, else its stored record's — or `someone`. */
async function nameOf(playerId: string | null): Promise<string> {
  if (playerId === null) return 'someone';
  const body = PlayerApi.findAvatarByPlayerId(playerId);
  if (body && MixinApi.isNamed(body) && body.getName() !== '') return body.getName();
  if (!PersistApi.isConnected()) return 'someone';
  return (await PlayerApi.storedNameOf(playerId).catch(() => null)) ?? 'someone';
}

/**
 * What the log calls a seat: *the High Constable* for a chair held ex
 * officio (there is one of it, and it is the office's), *a constable* for
 * an appointed one.
 */
function seatLabelOf(position: Position): string {
  const noun = position.noun ?? position.label;
  if (position.exOfficio) return `the ${noun}`;
  return `${/^[aeiou]/i.test(noun) ? 'an' : 'a'} ${noun}`;
}

/** The organization at `path`: the live one, else its row stood up; `null` when neither stands. */
async function organizationAt(path: string): Promise<Stuff | null> {
  const live = StuffApi.findByIdentityPath<Stuff>(path).find((s) => !s.isDestroyed());
  if (live !== undefined) return live;
  return StuffApi.singleton<Stuff>(path).catch(() => null);
}

/**
 * ⭐ The moderation grants an actor holds (moderation-go-live D5): one per
 * non-exited employment whose position carries `moderates`, plus each
 * `exOfficio` position of an organization whose appointing authority the
 * actor holds. The grant is DATA on the seat (`Position.moderates`); the
 * READ is moderation's, so a mixin every Character composes does not carry
 * a question that answers "none" for nearly all of them (owner, !755 review).
 *
 * ⚠ The ex officio leg reads the REALM organization (the setting
 * `moderation.realmOrganization`) and the organizations the actor is
 * already employed by — never a walk of every organization (load on use,
 * never search).
 *
 * ⚠ It is the one read where holding an appointing authority does a
 * position's work — and only because the row says so (`exOfficio`).
 */
function grantsOf(actor: Stuff): Promise<ModerationGrant[]> {
  // The organizations stand in the field; what a seat there grants is a read,
  // asked from inside a circle like anywhere else.
  return SecurityApi.projectAcross(null, undefined, () => grantsRead(actor));
}

async function grantsRead(actor: Stuff): Promise<ModerationGrant[]> {
  const out: ModerationGrant[] = [];
  const seen = new Set<string>();
  const push = (path: string, position: Position, label = seatLabelOf(position)): void => {
    const moderates = position.moderates;
    if (!moderates) return;
    const key = `${path}#${position.key}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({
      organization: path,
      position: position.key,
      label,
      acts: [...moderates.acts],
      levels: [...moderates.levels],
      exOfficio: position.exOfficio,
    });
  };
  const candidates = new Set<string>();
  if (MixinApi.isEmployed(actor)) {
    for (const record of actor.getEmployments()) {
      if (EXITED_STATUSES.includes(record.status)) continue;
      candidates.add(record.organizationPath);
      const organization = await organizationAt(record.organizationPath);
      if (organization === null || !MixinApi.isOrganization(organization)) continue;
      const position = organization.getPosition(record.positionKey);
      if (position) push(record.organizationPath, position);
    }
  }
  let realm = '';
  try {
    realm = AppApi.setting(AppSettingKeys.moderationRealmOrganization) ?? '';
  } catch {
    // @quiet the settings row is not warmed (a unit world): no realm
    // organization is named, so no realm chair is read.
    realm = '';
  }
  if (realm !== '') candidates.add(realm);
  for (const path of candidates) {
    const organization = await organizationAt(path);
    if (organization === null || !MixinApi.isOrganization(organization)) continue;
    const chairs = organization.getPositions().filter((p) => p.exOfficio && p.moderates);
    if (chairs.length === 0) continue;
    const authority = organization.getAppointingAuthority();
    if (!(await EmploymentApi.holdsAuthority(actor, authority))) continue;
    // ⭐ An ex officio chair is called what its OFFICE is called (D5
    // ruling: the log reads *the High Constable*), not by a position noun.
    const office = authority?.kind === 'office' ? await CompactApi.office(authority.office) : null;
    for (const position of chairs) {
      push(path, position, office ? `the ${office.getDisplayName()}` : seatLabelOf(position));
    }
  }
  return out;
}

/** Does the body with this `stuffId` hold any seat that may moderate? */
async function moderatesImpl(bodyId: string): Promise<boolean> {
  const body = StuffApi.findById(bodyId);
  if (!body) return false;
  return (await grantsOf(body)).length > 0;
}

/**
 * ⭐ A grant's reach (D5): the realm when its organization is the one the
 * setting names; else each extent the organization holds title over — its
 * places, and (standing plan D41, Moderation Act 1.1) the channels whose
 * subject path lies at or beneath it: the Post's moderators reach Help,
 * the floor deputies the floor's channels.
 */
async function reachOf(grant: ModerationGrant): Promise<ModerationNode[]> {
  const realm = settingOr(AppSettingKeys.moderationRealmOrganization, FALLBACK.realmOrganization);
  if (grant.organization === realm) return [new ModerationNode('realm')];
  const extents = await ParcelApi.extentsOwnedBy({ kind: 'organization', templatePath: grant.organization });
  return extents.flatMap((e) => [new ModerationNode(`place:${e}`), new ModerationNode(`channels:${e}`)]);
}

/**
 * The grant an act needs: `emote-only` and `slow` are lighter mutes — a
 * seat that may mute may hold someone (or a whole node) to emotes, slow a
 * node, and lift the automod's slow hold.
 */
function grantedAs(act: ModerationAct): GrantableAct {
  switch (act) {
    case 'emote-only':
    case 'slow':
      return 'mute';
    default:
      return act;
  }
}

/**
 * The first grant that lists `act` (and `level`) and whose reach covers
 * `node`, or the refusal saying why there is none.
 */
async function coveringGrant(
  actor: Stuff,
  act: ModerationAct,
  level: BanLevel | null,
  node: ModerationNode,
): Promise<ModerationGrant | Refusal> {
  const grants = await grantsOf(actor);
  if (grants.length === 0) return new Refusal('moderation-not-seated', { act });
  const needed = grantedAs(act);
  for (const g of grants) {
    if (!g.acts.includes(needed)) continue;
    if (act === 'ban' && level !== null && !g.levels.includes(level)) continue;
    for (const r of await reachOf(g)) {
      if (r.covers(node)) return g;
    }
  }
  return new Refusal('moderation-out-of-reach', { act, where: node.label() });
}

/**
 * ⭐ The judge, asked in ONE place: the jury pool (courts-slate — the
 * anti-office; no seat judges): account tenure, `CompactApi.inJuryPool`'s
 * rule (archive D14), never this function's.
 */
async function mayJudge(actor: Stuff): Promise<boolean> {
  return CompactApi.inJuryPool(actor);
}

/* ─────────────────────────── the record ───────────────────────────── */

function requireRecord(what: string): void {
  if (!PersistApi.isConnected()) {
    throw new Error(`ModerationApi.${what}: the moderation record is not connected`);
  }
}

async function seedEntries(): Promise<void> {
  const reg = registry();
  if (reg.isEntrySeeded()) return;
  const top = await ModerationEvent.find<ModerationEvent>({}, { sort: { n: -1 }, limit: 1 });
  reg.seedEntries(top[0]?.n ?? 0);
}

/** Append one entry; returns its number. The record's one writer. */
async function append(fields: Omit<ModerationEventFields, 'n' | 'at'> & { at?: number }): Promise<ModerationEvent> {
  await seedEntries();
  const row = new ModerationEvent();
  Object.assign(row, { evidence: [], ...fields });
  row.n = registry().claimEntry();
  row.at = fields.at ?? now();
  // ⭐ The record is a beat source (standing D16): every row carries its act
  // and the game's clock, as every other beat source's writer stamps them.
  const act = ExecutionContextApi.getCurrentAct();
  row.actId = act?.actId ?? '';
  row.causeId = act?.causeId ?? null;
  row.gameAt = WorldClockApi.getNow().rawValue();
  await row.save();
  noteQueued(row);
  return row;
}

/** Keep the queue of open entries (`ModerationLogic.OPEN`) by the row just written. */
function noteQueued(row: ModerationEvent): void {
  if (QUEUED.has(row.kind)) TrackedApi.set(ModerationLogic.OPEN, row.n, nodeOf(row).coveredBy());
  else if (answers(row) && typeof row.refers === 'number') TrackedApi.drop(ModerationLogic.OPEN, row.refers);
}

/** Where an entry landed; a row with no node landed on the realm. */
function nodeOf(row: ModerationEvent): ModerationNode {
  return new ModerationNode(row.node ?? 'realm');
}

async function entryRow(n: number): Promise<ModerationEvent | null> {
  const rows = await ModerationEvent.find<ModerationEvent>({ n });
  return rows[0] ?? null;
}

/** Fold act rows with the amendments — a seat's and the court's — that refer to them. */
async function foldActs(acts: readonly ModerationEvent[]): Promise<Sanction[]> {
  if (acts.length === 0) return [];
  const amendments = await ModerationEvent.find<ModerationEvent>({
    kind: { $in: ['amend', 'court'] },
    refers: { $in: acts.map((a) => a.n) },
  });
  return acts.map((a) => new Sanction(a, amendments));
}

/**
 * ⭐ Load a subject's acts from the record into the cache (D3) — and, the
 * first time anyone is warmed, the node modes, which every speaker's
 * question reads.
 */
async function warmImpl(subjectKey: string): Promise<void> {
  if (!PersistApi.isConnected()) return;
  if (registry().nodeModes() === null) await loadModes();
  if (registry().tunedDials() === null) await loadTunes();
  const acts = await ModerationEvent.find<ModerationEvent>({ subjectKey, kind: 'act' });
  registry().setSanctions(subjectKey, await foldActs(acts), now());
}

/**
 * Load the node modes from the record. ⚠ Every mode row is read, lapsed
 * ones included — they fall out at the read, on the clock — which is fine
 * while modes are few; an index-backed `until` read is the later fix.
 */
async function loadModes(): Promise<void> {
  const rows = await ModerationEvent.find<ModerationEvent>({ kind: 'mode' });
  registry().setNodeModes(await foldActs(rows));
}

/**
 * ⭐ The node's say (D2, the third question; D15): a node put in emote-only
 * refuses any typed byte; a slowed node refuses a person's next line until
 * its wait has passed, and notes the line it lets through. Nobody is
 * exempt — a seat lifts a mode with `--entry <#> --lift`.
 *
 * @nothing no mode in force covers where the expression lands, or it admits it.
 */
function modeRefusalImpl(subjectKey: string, nodeKey: string, typed: boolean, where?: string): Refusal | null {
  const modes = registry().nodeModes();
  if (modes === null || modes.length === 0) return null;
  const node = new ModerationNode(nodeKey);
  const at = now();
  const reg = registry();
  for (const mode of modes) {
    if (!mode.isActiveAt(at) || !mode.covers(node)) continue;
    const words = mode.node().equals(node) && where ? where : mode.node().label();
    if (mode.act() === 'emote-only') {
      if (typed) return mode.noticeFor(at, words);
      continue;
    }
    if (mode.act() === 'slow') {
      const waitMs = (mode.slowSeconds() ?? 0) * SECOND;
      const last = reg.lastLineUnder(mode.entry(), subjectKey);
      if (last !== null && at - last < waitMs) {
        return new Refusal('moderation-node-slow', {
          where: words,
          seconds: Math.max(1, Math.ceil((waitMs - (at - last)) / SECOND)),
        });
      }
    }
  }
  // Admitted: every slow mode it passed starts its wait again.
  for (const mode of modes) {
    if (mode.act() === 'slow' && mode.isActiveAt(at) && mode.covers(node)) {
      reg.noteLineUnder(mode.entry(), subjectKey, at);
    }
  }
  return null;
}

/* ─────────────────────────── the host's filter (D12) ──────────────── */

/** The unset-file warning is said once per process, not once per registry. */
let hostFilterUnsetWarned = false;

/**
 * ⭐ The host's list, read ONCE from the file the operator points at
 * (`HOST_FILTER_FILE`; SSM in deployment). Unset: one warning and nothing
 * is filtered — the same contract as the deploy credential. Set but unreadable:
 * one loud error and nothing is filtered (a missing list is the
 * operator's to fix, and refusing every line would be a backstop). No
 * verb reads or writes it; no seat can change it.
 */
function hostFilter(): HostFilter {
  const reg = registry();
  const held = reg.hostFilter();
  if (held !== null) return held;
  const file = (process.env.HOST_FILTER_FILE ?? '').trim();
  let entries: string[] = [];
  if (file === '') {
    if (!hostFilterUnsetWarned) {
      hostFilterUnsetWarned = true;
      console.warn('ModerationLogic: HOST_FILTER_FILE is not set — the host filter refuses nothing.');
    }
  } else {
    try {
      entries = readFileSync(file, 'utf8').split(/\r?\n/);
    } catch (err) {
      // @quiet the operator's file is unreadable: said loudly, once, and the
      // filter refuses nothing — refusing every line would be a backstop.
      console.error(`ModerationLogic: HOST_FILTER_FILE ${file} could not be read — the host filter refuses nothing:`, err);
    }
  }
  const filter = new HostFilter(entries);
  reg.setHostFilter(filter);
  return filter;
}

/**
 * ⭐ Does `text` say one of the host's words? The plain refusal, else null.
 * Pure: it counts nothing (`automodRefusal` with `filtered` does).
 *
 * @nothing the text says none of the host's words (or there is no list).
 */
function hostFilterRefusalImpl(text: string): Refusal | null {
  return hostFilter().refuses(String(text ?? '')) ? new Refusal('host-filter', {}) : null;
}

/* ─────────────────────────── automod's dials (D16) ────────────────── */

/** The shipped values, when a dial is unseeded and untuned. */
const DIAL_FALLBACK: Readonly<Record<string, number>> = {
  [AppSettingKeys.moderationAutomodFloodBurst]: 5,
  [AppSettingKeys.moderationAutomodFloodPerMinute]: 12,
  [AppSettingKeys.moderationAutomodNewAccountBurst]: 3,
  [AppSettingKeys.moderationAutomodNewAccountPerMinute]: 4,
  [AppSettingKeys.moderationAutomodRepeats]: 3,
  [AppSettingKeys.moderationAutomodBreakerNodePerMinute]: 60,
  [AppSettingKeys.moderationAutomodBreakerNewAccountsPerMinute]: 20,
  [AppSettingKeys.moderationAutomodHostFilterFlags]: 3,
};

/**
 * ⭐ A numeric automod dial: what a seat TUNED it to (the latest `tune`
 * entry), else the setting (the Prime Minister's `config`), else the
 * shipped value. A tune is the record's, so it survives a restart and is
 * in the log; `mod dial <key> --to setting` hands the dial back.
 */
function dial(key: string): number {
  const tuned = registry().tunedDials()?.get(key);
  const raw = tuned ?? settingOr(key, '');
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : (DIAL_FALLBACK[key] ?? 1);
}

/** The bounds `tune` moves each dial within (`moderation.automod.bounds`), by key. */
function tuneBounds(): Map<string, [number, number]> {
  const out = new Map<string, [number, number]>();
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(settingOr(AppSettingKeys.moderationAutomodBounds, '{}'));
  } catch (err) {
    // @quiet a malformed bounds setting is the operator's to fix: said
    // loudly, and no dial can be tuned until it is.
    console.error('ModerationLogic: moderation.automod.bounds is not JSON — no dial can be tuned:', err);
    return out;
  }
  for (const [key, pair] of Object.entries((parsed ?? {}) as Record<string, unknown>)) {
    if (Array.isArray(pair) && pair.length === 2 && pair.every((v) => Number.isFinite(Number(v)))) {
      out.set(key, [Number(pair[0]), Number(pair[1])]);
    }
  }
  return out;
}

/** Load the tuned dials from the record: the latest `tune` row per key wins. */
async function loadTunes(): Promise<void> {
  const rows = await ModerationEvent.find<ModerationEvent>({ kind: 'tune' }, { sort: { n: 1 } });
  const dials = new Map<string, string>();
  for (const r of rows) {
    if (!r.setting) continue;
    if (r.setting.to === null) dials.delete(r.setting.key);
    else dials.set(r.setting.key, r.setting.to);
  }
  registry().setTunedDials(dials);
}

/* ─────────────────────────── automod (D16) ────────────────────────── */

/** A link, as automod reads one: a scheme, `www.`, or a bare domain on a common suffix. */
const LINK = /\b(?:[a-z][a-z0-9+.-]*:\/\/|www\.)\S|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|io|gg|tv|ly|me|co|xyz|ru|app|dev|link|info|biz)\b/i;

/** A line folded for the repeats count: case, spacing and punctuation do not make it new. */
function sameness(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** Drop the stamps older than `since` from a ring kept in time order. */
function prune(ring: number[], since: number): void {
  let drop = 0;
  while (drop < ring.length && ring[drop]! < since) drop++;
  if (drop > 0) ring.splice(0, drop);
}

/** The counting window (`moderation.automod.window`, 1m shipped), in ms. */
function automodWindow(): number {
  return durationSetting(AppSettingKeys.moderationAutomodWindow, MINUTE);
}

/** A per-minute dial scaled to the counting window. */
function perWindow(perMinute: number): number {
  return Math.max(1, Math.round((perMinute * automodWindow()) / MINUTE));
}

/**
 * ⭐ Automod's say on one expression (D2's fourth question; D16), after the
 * filter, the person's acts and the node's mode have admitted it. Nothing
 * is hidden but the host filter's words and a flood: everything else
 * automod notices it FLAGS for a seat to look at.
 *
 * In order: a released line passes once → a slow hold in force at the node
 * → a first-hour account's link → the person's refill bucket at the node
 * (smaller in the first hour) and their repeats → (admitted) the node's
 * circuit breaker counts it.
 *
 * With `filtered`, the host's filter refused the line: it is counted
 * toward the repeated-attempts flag and nothing else is asked.
 *
 * @nothing the line is admitted (or, `filtered`, only counted).
 */
function automodRefusalImpl(subject: ModerationSubject, nodeKey: string, ask: AutomodAsk): Refusal | null {
  const reg = registry();
  const at = now();
  const node = new ModerationNode(nodeKey);
  const words = ask.where ?? node.label();
  if (ask.filtered === true) {
    noteFiltered(subject, node, at);
    return null;
  }
  if (reg.takePass(subject.key)) return null;
  for (const s of activeOf(subject.key)) {
    if (s.act() === 'slow' && !s.isMode() && s.covers(node)) {
      return s.noticeFor(at, s.node().equals(node) ? words : s.node().label());
    }
  }
  const newWindow = durationSetting(AppSettingKeys.moderationAutomodNewAccountWindow, HOUR);
  // Account age is real time (an account is as old as it is; the sanction
  // clock moves acts, not birthdays).
  const isNew = ask.accountCreatedAt !== null && Date.now() - ask.accountCreatedAt < newWindow;
  if (isNew && ask.text !== null && LINK.test(ask.text)) {
    return new Refusal('automod-new-account-link', { window: spanText(newWindow) });
  }
  const burst = Math.trunc(dial(isNew ? AppSettingKeys.moderationAutomodNewAccountBurst : AppSettingKeys.moderationAutomodFloodBurst));
  const perMinute = dial(isNew ? AppSettingKeys.moderationAutomodNewAccountPerMinute : AppSettingKeys.moderationAutomodFloodPerMinute);
  const here = `${subject.key}|${nodeKey}`;
  const bucket = reg.bucket(`${here}|${burst}/${perMinute}`, () => new TokenBucket(Math.max(1, burst), perMinute / 60, at), at);
  let flood: 'burst' | 'repeats' | null = bucket.tryTake(at) ? null : 'burst';
  if (flood === null && ask.text !== null && ask.text.trim() !== '') {
    const since = at - automodWindow();
    const said = reg.said(here, since);
    while (said.length > 0 && said[0]!.at < since) said.shift();
    const folded = sameness(ask.text);
    const before = said.filter((l) => l.text === folded).length;
    said.push({ at, text: folded });
    if (said.length > 50) said.shift();
    if (before >= Math.trunc(dial(AppSettingKeys.moderationAutomodRepeats))) flood = 'repeats';
  }
  if (flood !== null) {
    const holdMs = durationSetting(AppSettingKeys.moderationAutomodSlowHold, MINUTE);
    tripFlood(subject, node, at, holdMs, flood);
    return new Refusal('automod-slow', {
      entry: 0,
      seat: 'automod',
      rule: 'uncited',
      until: `for ${spanText(holdMs)}`,
      where: words,
      seconds: Math.max(1, Math.ceil(holdMs / SECOND)),
    });
  }
  noteForBreaker(subject, node, at, isNew);
  return null;
}

/** An automod entry's seat: the check that made it, never a person. */
function automodSeat(check: string): ModerationSeatRef {
  return { automod: check };
}

/** Write a trip off the line's path — a refusal is sync; the record is not. */
function writeTrip(key: string, what: string, write: () => Promise<void>): void {
  const reg = registry();
  if (!PersistApi.isConnected() || !reg.beginTrip(key)) return;
  void write()
    .catch((err: unknown) => console.error(`ModerationLogic: automod could not record ${what}:`, err))
    .finally(() => reg.endTrip(key));
}

/**
 * ⭐ A flood (a burst, or the same line again and again): a self-ending
 * `slow` hold on the person at the node, by seat *automod*, and a `flag`
 * keeping the command they typed — a seat may release it (`mod entry <#>
 * --release`) or mark the slowdown a false positive.
 */
function tripFlood(subject: ModerationSubject, node: ModerationNode, at: number, holdMs: number, why: 'burst' | 'repeats'): void {
  const commandText = ExecutionContextApi.getCurrentCommandContext()?.commandText ?? null;
  writeTrip(`flood|${subject.key}|${node.key()}`, 'a flood hold', async () => {
    const hold = await append({
      at,
      kind: 'act',
      act: 'slow',
      subjectKey: subject.key,
      playerId: subject.playerId,
      node: node.key(),
      until: at + holdMs,
      class: 'hold',
      seat: automodSeat('flood'),
      rule: null,
      note: why === 'burst' ? 'a burst of lines' : 'the same line, again and again',
    });
    await append({
      at,
      kind: 'flag',
      subjectKey: subject.key,
      playerId: subject.playerId,
      node: node.key(),
      seat: automodSeat('flood'),
      refers: hold.n,
      note: `automod slowed them (${why === 'burst' ? 'a burst of lines' : 'repeats'}) — entry ${hold.n}`,
      held: commandText !== null ? { commandText } : null,
    });
    await refreshSubject(subject.key);
  });
}

/**
 * The host's filter refused one of this person's lines: inside the
 * window, the `hostFilterFlags`-th refusal writes a flag (and the count
 * starts again). The words are never kept.
 */
function noteFiltered(subject: ModerationSubject, node: ModerationNode, at: number): void {
  const ring = registry().stamps(`filtered|${subject.key}`, at - automodWindow());
  prune(ring, at - automodWindow());
  ring.push(at);
  if (ring.length < Math.trunc(dial(AppSettingKeys.moderationAutomodHostFilterFlags))) return;
  const count = ring.length;
  ring.length = 0;
  writeTrip(`filtered|${subject.key}`, 'a host-filter flag', async () => {
    await append({
      at,
      kind: 'flag',
      subjectKey: subject.key,
      playerId: subject.playerId,
      node: node.key(),
      seat: automodSeat('host-filter'),
      note: `the host's filter refused ${count} of their lines inside ${spanText(automodWindow())}`,
    });
  });
}

/**
 * ⭐ The circuit breaker: an admitted line counts toward its node's rate,
 * and a first-hour account toward the node's newcomers. Over either dial
 * inside the window, the node drops into the breaker's mode (slow, or
 * emote-only when `moderation.automod.breaker.mode` says) until a seat
 * ends it, and a flag says why. Never the realm — a breaker narrows a
 * place or a channel, not everyone everywhere (lens 2).
 */
function noteForBreaker(subject: ModerationSubject, node: ModerationNode, at: number, isNew: boolean): void {
  if (node.kind() === 'realm') return;
  const reg = registry();
  const since = at - automodWindow();
  const lines = reg.stamps(`node|${node.key()}`, since);
  prune(lines, since);
  lines.push(at);
  const newcomers = reg.newcomers(node.key(), since);
  for (const [k, seen] of newcomers) if (seen < since) newcomers.delete(k);
  if (isNew) newcomers.set(subject.key, at);
  const overRate = lines.length > perWindow(dial(AppSettingKeys.moderationAutomodBreakerNodePerMinute));
  const overNew = newcomers.size > perWindow(dial(AppSettingKeys.moderationAutomodBreakerNewAccountsPerMinute));
  if (!overRate && !overNew) return;
  // Already in a mode here: nothing more to trip.
  if ((reg.nodeModes() ?? []).some((m) => m.isActiveAt(at) && m.node().equals(node))) return;
  const why = overRate
    ? `${lines.length} lines inside ${spanText(automodWindow())}`
    : `${newcomers.size} first-hour accounts inside ${spanText(automodWindow())}`;
  lines.length = 0;
  newcomers.clear();
  const act: ModerationAct =
    settingOr(AppSettingKeys.moderationAutomodBreakerMode, 'slow') === 'emote-only' ? 'emote-only' : 'slow';
  // A breaker's slow mode spaces each person to the flood dial's own rate.
  const slowSeconds =
    act === 'slow'
      ? Math.min(3600, Math.max(1, Math.ceil(60 / dial(AppSettingKeys.moderationAutomodFloodPerMinute))))
      : null;
  const backstop = durationSetting(AppSettingKeys.moderationHoldBackstop, FALLBACK.holdBackstop);
  writeTrip(`breaker|${node.key()}`, 'a circuit breaker', async () => {
    const mode = await append({
      at,
      kind: 'mode',
      act,
      subjectKey: null,
      node: node.key(),
      // It stands while someone looks: a seat ends it (`mod mute --entry <#>
      // --lift`); the backstop is the latest it could stand.
      until: at + backstop,
      class: 'hold',
      seat: automodSeat('breaker'),
      rule: null,
      slowSeconds,
      note: why,
    });
    await append({
      at,
      kind: 'flag',
      subjectKey: null,
      node: node.key(),
      seat: automodSeat('breaker'),
      refers: mode.n,
      note: `the circuit breaker: ${why} — the node is in ${act === 'slow' ? `slow mode (${slowSeconds}s)` : 'emote-only'}, entry ${mode.n}; end it with \`mod mute --entry ${mode.n} --lift\``,
    });
    await loadModes();
  });
}

/* ─────────────────────────── tune (D16) ───────────────────────────── */

/** The prefix every tunable dial shares; a seat may type the dial without it. */
const AUTOMOD_PREFIX = 'moderation.automod.';

/**
 * ⭐ A seat moves one of automod's numeric dials inside its bounds — a
 * `tune` entry, in the log, and the dial reads it from then on (over the
 * setting). `setting` as the value hands the dial back to the setting.
 * Automod is realm-wide, so the seat must reach the realm with a grant that
 * may mute.
 */
async function tuneImpl(key: string, value: string): Promise<TuneAnswer> {
  const actor = requireActingPerson('tune');
  requireRecord('tune');
  const typed = String(key ?? '').trim();
  const full = typed.startsWith(AUTOMOD_PREFIX) ? typed : `${AUTOMOD_PREFIX}${typed}`;
  const bounds = tuneBounds();
  const range = bounds.get(full);
  if (!range) {
    return new Refusal('moderation-tune-unknown', {
      key: typed,
      keys: [...bounds.keys()].map((k) => k.slice(AUTOMOD_PREFIX.length)).join(', '),
    });
  }
  const grant = await coveringGrant(actor, 'mute', null, new ModerationNode('realm'));
  if (grant instanceof Refusal) return grant;
  const raw = String(value ?? '').trim();
  let to: string | null;
  if (raw === 'setting') {
    to = null;
  } else {
    const n = Number(raw);
    if (!Number.isInteger(n) || n < range[0] || n > range[1]) {
      return new Refusal('moderation-tune-out-of-bounds', {
        key: full.slice(AUTOMOD_PREFIX.length),
        value: String(value ?? ''),
        min: range[0],
        max: range[1],
      });
    }
    to = String(n);
  }
  if (registry().tunedDials() === null) await loadTunes();
  const from = String(dial(full));
  const row = await append({
    kind: 'tune',
    node: 'realm',
    seat: { organization: grant.organization, position: grant.position, label: grant.label },
    actorPlayerId: actorIdOf(actor),
    setting: { key: full, from, to },
  });
  await loadTunes();
  return {
    ok: true,
    entry: row.n,
    key: full.slice(AUTOMOD_PREFIX.length),
    from,
    to: String(dial(full)),
    toSetting: to === null,
  };
}

/* ─────────────────────────── release (D16) ────────────────────────── */

/**
 * ⭐ A held line released: the command the person typed is run again AS
 * THEM, past automod once — if they are in the world. Their own words,
 * their own body; nothing about the line is changed.
 *
 * @nothing nothing to re-run: the flag holds no line, or its speaker is not in the world.
 */
async function rerunHeld(row: ModerationEvent): Promise<boolean> {
  const text = row.held?.commandText;
  if (!text || row.playerId === null || row.subjectKey === null) return false;
  const body = PlayerApi.findAvatarByPlayerId(row.playerId);
  if (!body || !MixinApi.isCitizen(body)) return false;
  registry().grantPass(row.subjectKey);
  try {
    await body.rerunHeldLine(text);
  } finally {
    // A pass the line never used (refused before automod was asked) is
    // not left for the person's next line.
    registry().takePass(row.subjectKey);
  }
  return true;
}

/* ─────────────────────────── the conduct code ─────────────────────── */

async function conductImpl(): Promise<ConductCode | null> {
  const path = settingOr(AppSettingKeys.moderationConductPath, FALLBACK.conductPath);
  const doc = await DocumentApi.read(path);
  if (doc === null) return null;
  const d = doc.getData();
  const str = (v: unknown): string => (typeof v === 'string' ? v : '');
  const rules: ConductRule[] = [];
  for (const r of Array.isArray(d.rules) ? d.rules : []) {
    const raw = (r ?? {}) as Record<string, unknown>;
    const number = Number(raw.number);
    if (!Number.isInteger(number) || number < 1) continue;
    rules.push({
      number,
      title: str(raw.title),
      text: str(raw.text),
      ...(typeof raw.added === 'string' ? { added: raw.added } : {}),
      ...(raw.retired === true ? { retired: true } : {}),
    });
  }
  return {
    path,
    title: str(d.title),
    version: str(d.version),
    status: str(d.status),
    applies: str(d.applies),
    preamble: str(d.preamble),
    rules,
    notCovered: str(d.notCovered),
    enforcement: str(d.enforcement),
  };
}

/**
 * A cited rule must exist in the conduct code.
 *
 * @nothing no rule was cited, or the rule cited exists: nothing to refuse.
 */
async function ruleRefusal(rule: number | null | undefined): Promise<Refusal | null> {
  if (rule === null || rule === undefined) return null;
  const code = await conductImpl();
  const found = code?.rules.find((r) => r.number === rule && r.retired !== true);
  return found ? null : new Refusal('moderation-no-such-rule', { rule });
}

/* ─────────────────────────── where, and who ───────────────────────── */

/** A subject's chat's node key — its path, the id its posts carry as `meta.channelId` (floor D21). */
function channelNodeOf(channel: Subject): ModerationNode {
  return new ModerationNode(`channel:${channel.getPath()}`);
}

/** The node of a place: the place itself, or the place a thing stands in. */
function placeNodeOf(stuff: Stuff): ModerationNode | null {
  const place = stuff.isPlace() ? stuff : MixinApi.isContainable(stuff) ? stuff.getEnclosingPlace() : null;
  const path = place ? (place.getIdentityPath() ?? place.getTemplatePath()) : null;
  return path && path.startsWith('/') ? new ModerationNode(`place:${path}`) : null;
}

/**
 * The node a reactable act's scope names (D4: a line's own node): its room
 * for an in-room line, its channel for a post. A group-backed channel
 * scopes its reactions by its group, so that one is found by its group.
 */
async function nodeOfScope(scope: string): Promise<ModerationNode | null> {
  if (scope.startsWith('location:')) {
    const env = StuffApi.findById(scope.slice('location:'.length));
    return env ? placeNodeOf(env) : null;
  }
  if (!scope.startsWith('channel:')) return null;
  const id = scope.slice('channel:'.length);
  return /^[^\s:]+$/.test(id) ? new ModerationNode(`channel:${id}`) : null;
}

/**
 * ⭐ Words for a node, for the public log and the notice: a channel by its
 * name, a place by what it is called, else the node's own label.
 */
async function whereOf(node: ModerationNode): Promise<string> {
  if (node.kind() === 'channel' && PersistApi.isConnected()) {
    const channel = node.target().startsWith('/') ? await SubjectApi.subjectAt(node.target()) : null;
    if (channel) return channel.getTitle();
  }
  // A home is worded by its node (*a home*) — never by anything standing at its path (D12).
  if (node.kind() === 'place' && !node.isHome()) {
    const place = StuffApi.findByTemplatePath(node.target()) ?? StuffApi.findByIdentityPath(node.target())[0];
    if (place) return place.getPresentation();
  }
  return node.label();
}

interface Aimed {
  subject: ModerationSubject | null;
  /** Where the line acted on landed, when the way in was a line. */
  lineNode: ModerationNode | null;
}

/**
 * Who said a line (by its command), as moderation knows a person: the
 * speaker's account. An NPC's line, or one the act ring no longer holds,
 * names nobody moderation can act on.
 */
function subjectOfLineImpl(commandId: string): ModerationSubject | Refusal {
  const info = ReactionApi.actInfo(commandId);
  const speaker = info ? StuffApi.findById(info.subjectId) : undefined;
  // An NPC's line names nobody moderation can act on: it has no account.
  if (!info || !speaker || !MixinApi.isCitizen(speaker)) {
    return new Refusal('moderation-no-such-line', {});
  }
  return speaker.moderationSubject();
}

/**
 * Who a post's author answers as (forums W5): the account behind a
 * playerId — the loaded body's own subject, else the one user row that
 * lists that character (a keyed lookup, never a scan). An NPC's post, or a
 * character no account lists, names nobody moderation can act on.
 */
async function subjectOfPlayerImpl(playerId: string, name: string): Promise<ModerationSubject | Refusal> {
  const body = PlayerApi.findAvatarByPlayerId(playerId);
  if (body !== null && body !== undefined) {
    const key = subjectKeyOfBody(body);
    return key === null ? new Refusal('moderation-no-such-person', { name }) : { key, playerId, name };
  }
  if (!PersistApi.isConnected()) return new Refusal('moderation-no-such-person', { name });
  const users = await User.find<User>({ playerIds: playerId });
  const userId = users[0]?._id ?? '';
  if (userId === '') return new Refusal('moderation-no-such-person', { name });
  return { key: `account:${userId}`, playerId, name };
}

/** Who an act is about: already resolved, a line's speaker, or a name as typed (D4). */
async function aimOf(request: ActRequest): Promise<Aimed | Refusal> {
  if (request.subject !== undefined) return { subject: request.subject, lineNode: null };
  if (request.post !== undefined) {
    const subject = await subjectOfPlayerImpl(request.post.author, request.post.name);
    return subject instanceof Refusal ? subject : { subject, lineNode: null };
  }
  const commandId = request.line?.commandId;
  if (commandId) {
    const subject = subjectOfLineImpl(commandId);
    if (subject instanceof Refusal) return subject;
    const info = ReactionApi.actInfo(commandId)!;
    return { subject, lineNode: await nodeOfScope(info.scope) };
  }
  if (request.who !== undefined && request.who.trim() !== '') {
    const subject = await resolveSubjectImpl(request.who);
    if (subject instanceof Refusal) return subject;
    return { subject, lineNode: null };
  }
  return { subject: null, lineNode: null };
}

/**
 * ⭐ Where an act holds (P15: never guessed): the node named — by key, by
 * channel name, by place path or `here` — else where the line acted on
 * landed; by name with none named, refused.
 */
async function nodeOfRequest(
  request: ActRequest,
  actor: Stuff,
  lineNode: ModerationNode | null,
): Promise<ModerationNode | Refusal> {
  if (request.node !== undefined) return new ModerationNode(request.node);
  if (request.channel !== undefined) {
    // `--in twitch:<channel>` names a relayed Twitch chat (W8, D10).
    const relayed = /^twitch:(\S+)$/i.exec(request.channel.trim());
    if (relayed) {
      const found = await StreamApi.resolveTarget({ form: 'handle', platform: 'twitch', identifier: relayed[1]! });
      if (!found.ok) return new Refusal('no-such-name', { what: request.channel, noun: 'Twitch chat', offered: '' });
      return new ModerationNode(`relay:twitch:${found.target.key}`);
    }
    const named = await ChatApi.resolveFor(actor, request.channel);
    if (!named.ok) return new Refusal('no-such-name', { what: request.channel, noun: 'channel', offered: '' });
    return channelNodeOf(named.channel);
  }
  if (request.place !== undefined) {
    const typed = request.place.trim();
    const node = typed === 'here' ? placeNodeOf(actor) : /^\/\S*$/.test(typed) ? new ModerationNode(`place:${typed}`) : null;
    if (node === null) return new Refusal('no-such-name', { what: typed, noun: 'place', offered: '' });
    return node;
  }
  if (lineNode !== null) return lineNode;
  return new Refusal('moderation-needs-node', { act: request.act });
}

/**
 * The live bodies a subject answers for: an account's characters that are
 * in the world (each asked by its id), or a guest's one body.
 */
function liveBodiesOf(subjectKey: string): Stuff[] {
  const out: Stuff[] = [];
  if (subjectKey.startsWith('account:')) {
    out.push(...PlayerApi.avatarsOfUser(subjectKey.slice('account:'.length)));
  } else if (subjectKey.startsWith('guest:')) {
    const id = subjectKey.slice('guest:'.length);
    const body = PlayerApi.findAvatarByPlayerId(id) ?? StuffApi.findById(id);
    if (body) out.push(body);
  }
  return out;
}

/**
 * ⭐ The offender is told AT ONCE (moderation-slate § 12): every live body of
 * the account gets the notice — what, which rule, which seat, until when,
 * and how to contest it in the court — worded by the same row that refuses
 * their next line.
 */
async function noticeNow(sanction: Sanction, where: string): Promise<boolean> {
  if (!sanction.isActiveAt(now())) return false;
  const bodies = liveBodiesOf(sanction.subjectKey());
  if (bodies.length === 0) return false;
  const notice = sanction.noticeFor(now(), where);
  const worded = await CommandApi.wordReason(notice.reason, notice.facts);
  if (worded === null) return false;
  for (const body of bodies) MessageApi.scene(body).topic(worded.topic).toSelf(worded.line).send();
  return true;
}

/**
 * ⭐ Retract a line everywhere it was delivered (D13): every owner's stored
 * copy, every channel history ring, every inbox that quotes it (a feed's
 * forwarded copy, a mention's excerpt), and the screens of exactly the people
 * who hold it (D24 — the owners whose copy the record rewrote). A game line
 * never reaches an overlay, so no overlay is told. The line is REPLACED
 * with *removed by a moderator*, never silently removed: a reader can
 * always tell that something was taken out, and by whom (a moderator; the
 * log says which seat).
 */
async function retractLine(commandId: string): Promise<void> {
  const body = Mml.em('removed by a moderator').toString();
  const { owners } = await RecordApi.retract({ commandId }, body);
  (await ChatApi.catalogue()).retractLine(commandId, body);
  await SocialApi.retractLine(commandId, body);
  for (const playerId of owners) {
    const holder = PlayerApi.findAvatarByPlayerId(playerId);
    // getInteractives() is undefined on an avatar mid-teardown.
    for (const interactive of holder?.getInteractives() ?? []) {
      interactive.sendEnvelope({ type: 'line-retracted', commandId, body });
    }
  }
}

/* ─────────────────────────── eject, ban: the body's side ───────────── */

/** The userId an `account:` subject names, or null (an external chatter). */
function userIdOf(subjectKey: string): string | null {
  return subjectKey.startsWith('account:') ? subjectKey.slice('account:'.length) : null;
}

/** The place node a live body stands at, or null (a body in no place). */
function standingNodeOf(body: Stuff): ModerationNode | null {
  return placeNodeOf(body);
}

/**
 * ⭐ Does an act in force bar `body` from standing at `node`? The place ban
 * (D6) — the same question the body's own `beforeTraverse` asks.
 */
function barredAt(body: Stuff, node: ModerationNode): boolean {
  if (!MixinApi.isCitizen(body)) return false;
  const subject = body.moderationSubject();
  return activeOf(subject.key).some(
    (s) => s.act() === 'ban' && s.node().kind() === 'place' && s.covers(node) && s.holdsCharacter(subject.playerId),
  );
}

/** A warmed subject's acts in force now. */
function activeOf(subjectKey: string): Sanction[] {
  const at = now();
  return (registry().sanctionsOf(subjectKey, at) ?? []).filter((s) => s.isActiveAt(at));
}

/** How far the walk out looks before it falls back to the default start. */
const WALK_LIMIT = 40;

/**
 * ⭐ Where an ejected body goes (moderation-slate § 9; requirements § Where
 * an ejected body goes): **out**, along the ways out of where it stands,
 * to the nearest place outside `from` that admits it — never the lounge
 * first. The first place reached by the ways (breadth first, in each
 * place's own order of ways) that `from` does not cover and that no ban
 * bars them from wins; only when none is found does the body go to the
 * default start (the lounge).
 *
 * ⚠ Re-planned at W4: the plan said walk the `getEnclosingPlace` chain, but
 * a Location is a container and never a containable — rooms do not nest —
 * so the place "above" a room is the one its ways lead out to. A way's
 * own lock does not hold a body being put out (a bouncer opens the door).
 *
 * @nothing nothing outside `from` admits the body and the default start is
 * barred too: it stays where it is (said in the log line by the caller).
 */
async function wayOut(body: Stuff, from: ModerationNode): Promise<(Stuff & Container) | null> {
  const start = MixinApi.isContainable(body) ? body.getEnclosingPlace() : null;
  if (start !== null && MixinApi.isExitable(start)) {
    // The walk below is synchronous over what is standing: stand up the
    // places one way out first, so the street outside the door is there.
    for (const exit of start.getExits().values()) await exit.resolveDestination().catch(() => null);
  }
  const admits = (place: Stuff & Container): boolean => {
    const node = placeNodeOf(place);
    return place !== start && node !== null && !from.covers(node) && !barredAt(body, node);
  };
  if (start !== null) {
    const walk = new Traversal<Stuff & Container, null, void>({
      order: 'breadth-first',
      keyOf: (node) => node.stuffId,
      neighbours: (node) =>
        MixinApi.isExitable(node)
          ? node.getObviousNeighbours({ through: 'all' }).map(({ dest }) => ({ node: dest }))
          : [],
      bound: { nodes: WALK_LIMIT },
      enter: (node) => (admits(node) ? 'halt' : undefined),
      fold: () => null,
    });
    const found = walk.walk(start, { carry: undefined, depth: 0 }).halted;
    if (found) return found;
  }
  const fallback = settingOr(AppSettingKeys.defaultStartLocation, '');
  if (fallback === '') return null;
  const { container } = await ContainmentApi.resolveLanding(fallback);
  const node = placeNodeOf(container);
  return node !== null && barredAt(body, node) ? null : container;
}

/**
 * Put one body out of `from`, told why: the walk out, the move, a line to
 * the room it leaves. Returns what the new place is called, or null when it
 * stayed (nowhere admitted it).
 */
async function putOut(body: Stuff, from: ModerationNode, notice: Mml | null): Promise<string | null> {
  // A body moves by its own mixin — a teleport — never a raw move (#301).
  if (!MixinApi.isMobile(body)) return null;
  const to = await wayOut(body, from);
  if (to === null) {
    console.warn(`ModerationLogic: nowhere outside ${from.key()} admits ${body.stuffId}; it stays`);
    return null;
  }
  // ⭐ The cause words its own departure (W9); the arrival is the errand's
  // plain *X arrives.* — the walk out is skipped, not magicked. The
  // teleport announces both and gives the new place's look, which is how a
  // body learns where it is.
  body.teleport(to, { errand: true, cause: { out: '{{ mover }} is shown out.' } });
  if (notice !== null) MessageApi.scene(body).topic('session.notice').toSelf(notice).send();
  return to.getPresentation();
}

/** A reason row worded, for a notice (or a plain fallback when the row is missing). */
async function worded(reason: string, facts: Record<string, unknown>, fallback: string): Promise<Mml> {
  const w = await CommandApi.wordReason(reason, facts as never);
  return w ? w.line : Mml.text(fallback);
}

/**
 * End every session of the subject's account, with `notice` (D8). A guest's
 * principal is its ephemeral account. The bodies take the ordinary
 * sign-out retirement — holds included.
 */
async function endSessionsOf(subjectKey: string, notice: Mml): Promise<number> {
  const userId = userIdOf(subjectKey);
  return userId === null ? 0 : ConnectionApi.endSessions(userId, notice);
}

/**
 * ⭐ What an eject or a ban DOES, the moment it is recorded (D6, D8;
 * requirements § Where an ejected body goes): out of a place → walk out;
 * out of a channel → no longer following it; out of the realm → the session
 * ends. A place ban puts out a body already inside; a realm ban ends the
 * session of the body it holds.
 */
async function enforce(sanction: Sanction, where: string): Promise<void> {
  const act = sanction.act();
  if (act !== 'eject' && act !== 'ban') return;
  const node = sanction.node();
  const key = sanction.subjectKey();
  const bodies = liveBodiesOf(key).filter(
    (b) => act === 'eject' || (MixinApi.isCitizen(b) && sanction.holdsCharacter(b.moderationSubject().playerId)),
  );
  if (bodies.length === 0) return;
  const facts = { seat: sanction.seatLabel(), rule: sanction.rule() === null ? 'uncited' : `rule ${sanction.rule()}`, where };
  switch (node.kind()) {
    case 'place': {
      // A ban's notice was already given (`noticeNow`); an eject's is this.
      const notice = act === 'ban' ? null : await worded('moderation-ejected', facts, `You are put out of ${where}.`);
      for (const body of bodies) {
        const at = standingNodeOf(body);
        if (at !== null && node.covers(at)) await putOut(body, node, notice);
      }
      return;
    }
    case 'channel': {
      const channel =
        PersistApi.isConnected() && node.target().startsWith('/') ? await SubjectApi.subjectAt(node.target()) : null;
      if (!channel) return;
      const notice = await worded('moderation-ejected', facts, `You are put out of ${where}.`);
      for (const body of bodies) {
        if (!MixinApi.isSubjectSubscriber(body)) continue;
        await body.updateChannelSubscription(channel, { tunedIn: false });
        MessageApi.scene(body).topic('session.notice').toSelf(notice).send();
      }
      return;
    }
    case 'realm': {
      const notice =
        act === 'ban'
          ? await worded(sanction.noticeFor(now()).reason, sanction.noticeFor(now()).facts, 'You are banned.')
          : await worded('moderation-session-ended', facts, 'Your session is ending.');
      await endSessionsOf(key, notice);
      return;
    }
    default:
      return;
  }
}

/**
 * ⭐ The arrival side of the place ban (W4 census): a body that came to
 * stand where a ban holds — by any way but a walk, which `beforeTraverse`
 * refused — is put out again, told why.
 */
async function enforcePlaceBanImpl(bodyId: string): Promise<void> {
  // By the body's own id: a player may stand in two bodies (the field body
  // parked while a wire body walks a circle), and it is THIS one that moved.
  const body = StuffApi.findById(bodyId);
  if (!body || !MixinApi.isCitizen(body)) return;
  const subject = body.moderationSubject();
  // Nothing about where the body stands is read unless a place ban holds
  // the account at all — the common case asks the cache and stops.
  if (!activeOf(subject.key).some((s) => s.act() === 'ban' && s.node().kind() === 'place')) return;
  const at = standingNodeOf(body);
  if (at === null) return;
  const ban = activeOf(subject.key).find(
    (s) => s.act() === 'ban' && s.node().kind() === 'place' && s.covers(at) && s.holdsCharacter(subject.playerId),
  );
  if (!ban) return;
  const where = await whereOf(ban.node());
  const n = ban.noticeFor(now(), where);
  const notice = (await CommandApi.wordReason(n.reason, n.facts))?.line ?? null;
  await putOut(body, ban.node(), notice);
}

/* ─────────────────────────── the door: login and play ─────────────── */

/**
 * ⭐ May this account (and, at `play`, this character) come in? An account
 * or network ban at the realm refuses the account at the door — the
 * notice, no roster, only the court (D8); a character's realm ban refuses
 * that character's `play`.
 *
 * @nothing no realm ban in force holds the account or the character.
 */
async function entryRefusalImpl(subjectKey: string, playerId: string | null): Promise<Refusal | null> {
  await warmImpl(subjectKey);
  const at = now();
  for (const s of activeOf(subjectKey)) {
    if (s.act() !== 'ban' || s.node().kind() !== 'realm') continue;
    if (playerId === null && s.level() === 'character') continue;
    if (!s.holdsCharacter(playerId)) continue;
    return s.noticeFor(at);
  }
  return null;
}

/* ─────────────────────────── addresses (D7) ───────────────────────── */

/**
 * ⭐ The only write of `account_addresses`: the address an account signed
 * up from (once) and the one it last signed in from (one row, replaced).
 * ⛔ Nothing returns a row.
 */
async function noteAddressImpl(userId: string, when: 'signup' | 'signin', address: string | undefined): Promise<void> {
  if (!PersistApi.isConnected() || !userId || !address) return;
  const kind: AccountAddressKind = when;
  const existing = await AccountAddress.find<AccountAddress>({ userId, kind });
  if (kind === 'signup' && existing.length > 0) return;
  const row = existing[0] ?? new AccountAddress();
  row.userId = userId;
  row.kind = kind;
  row.address = address;
  row.at = Date.now();
  await row.save();
}

/**
 * ⭐ A network ban holds the offender's addresses: their rows are copied to
 * `ban` rows carrying the entry number. The seat never sees them.
 */
async function holdAddresses(subjectKey: string, entry: number): Promise<void> {
  const userId = userIdOf(subjectKey);
  if (userId === null) return;
  const seen = new Set<string>();
  for (const row of await AccountAddress.find<AccountAddress>({ userId, kind: { $in: ['signup', 'signin'] } })) {
    if (row.address === '' || seen.has(row.address)) continue;
    seen.add(row.address);
    const held = new AccountAddress();
    held.userId = userId;
    held.kind = 'ban';
    held.address = row.address;
    held.at = Date.now();
    held.entry = entry;
    await held.save();
  }
}

/**
 * ⭐ May a NEW account (or a guest) be made from this address? Refused while
 * a network ban holding the address is in force — never asked of an
 * account that already exists (D7).
 *
 * @nothing no address, no record, or no ban in force holds the address.
 */
async function signupRefusalImpl(address: string | undefined): Promise<Refusal | null> {
  if (!address || !PersistApi.isConnected()) return null;
  const rows = await AccountAddress.find<AccountAddress>({ address, kind: 'ban' });
  const entries = [...new Set(rows.map((r) => r.entry).filter((e): e is number => typeof e === 'number'))];
  if (entries.length === 0) return null;
  const acts = await ModerationEvent.find<ModerationEvent>({ n: { $in: entries }, kind: 'act' });
  const at = now();
  for (const s of await foldActs(acts)) {
    if (s.isActiveAt(at)) {
      return new Refusal('moderation-signup-refused', { until: s.until() === null ? 'permanently' : `until ${new Date(s.until()!).toUTCString()}` });
    }
  }
  return null;
}

/* ─────────────────────────── a ban's evidence (D20) ───────────────── */

/** "3 days", "2 hours" — an age, coarse. */
function ageWords(ms: number): string {
  return ms < MINUTE ? 'under a minute' : spanText(ms);
}

/**
 * ⭐ What a seat is shown before (an account or network ban) or with (a
 * character or place ban) the act: how old the character and the account
 * are, and how many acts on the account the seat's reach already holds.
 * Never an address, never who reported.
 */
async function evidenceFor(actor: Stuff, subject: ModerationSubject): Promise<BanEvidence> {
  let accountAge: string | null = null;
  const userId = userIdOf(subject.key);
  if (userId !== null && PersistApi.isConnected()) {
    const user = await User.findById<User>(userId).catch(() => null);
    if (user?.createdAt) accountAge = ageWords(Date.now() - new Date(user.createdAt).getTime());
  }
  let characterAge: string | null = null;
  if (subject.playerId !== null && PersistApi.isConnected()) {
    // The founding deed `embody` writes — the one real-time mark of a
    // character's making. A character made any other way has none.
    const deeds = await ChronicleEntry.find<ChronicleEntry>({
      owner: `${AVATAR_IDENTITY_PREFIX}${subject.playerId}`,
      tags: 'embody',
    }).catch(() => []);
    const made = deeds[0]?.createdAt;
    if (made) characterAge = ageWords(Date.now() - new Date(made).getTime());
  }
  const reaches: ModerationNode[] = [];
  for (const g of await grantsOf(actor)) reaches.push(...(await reachOf(g)));
  const prior = PersistApi.isConnected()
    ? (await ModerationEvent.find<ModerationEvent>({ subjectKey: subject.key, kind: 'act' })).filter((a) =>
        reaches.some((r) => r.covers(new ModerationNode(a.node ?? 'realm'))),
      )
    : [];
  const kinds = new Map<string, number>();
  for (const a of prior) kinds.set(a.act ?? 'act', (kinds.get(a.act ?? 'act') ?? 0) + 1);
  return {
    name: subject.name,
    characterAge,
    accountAge,
    priorEntries: prior.length,
    priorActs: [...kinds.entries()].map(([act, n]) => `${act} ×${n}`),
  };
}

/**
 * ⭐ The evidence a ban is confirmed on (D20), asked BEFORE it lands: every
 * check `act` makes that can refuse — who, where, the grant, the judge —
 * runs first, so a seat that may not enter the ban is told so and is
 * never shown a prompt.
 */
async function evidenceImpl(asked: ActRequest): Promise<BanEvidence | Refusal> {
  const actor = requireActingPerson('evidence');
  requireRecord('evidence');
  const expanded = await withReport(asked, true);
  if (expanded instanceof Refusal) return expanded;
  const { request, reportNode } = expanded;
  // ⭐ With `--propose` the level rides the proposal; the hold is the
  // character's (court D4), so nothing wide is confirmed here.
  const level: BanLevel = request.propose !== undefined ? 'character' : (request.level ?? 'character');
  const aimed = await aimOf(request);
  if (aimed instanceof Refusal) return aimed;
  if (aimed.subject === null) return new Refusal('moderation-needs-person', { act: 'ban' });
  const node =
    level === 'account' || level === 'network'
      ? new ModerationNode('realm')
      : await nodeOfRequest(request, actor, aimed.lineNode ?? reportNode);
  if (node instanceof Refusal) return node;
  const grant = await coveringGrant(actor, 'ban', level, node);
  if (grant instanceof Refusal) return grant;
  if ((level === 'account' || level === 'network' || request.duration === 'permanent') && !(await mayJudge(actor))) {
    return new Refusal('moderation-needs-judge', {
      what: level === 'character' ? 'a permanent act' : `an ${level} ban`,
    });
  }
  // ⭐ Only a sentence's level is confirmed first (D20): the record says
  // so, and the verb asks only when told (D25).
  return { ...(await evidenceFor(actor, aimed.subject)), confirm: level !== 'character' };
}

/* ─────────────────────────── act ──────────────────────────────────── */

interface Classed {
  class: SanctionClass;
  until: number | null;
  clamped: boolean;
}

/**
 * ⭐ Holds and sentences (D5; moderation-slate § 14a). For anyone but the
 * judge, a sentence — permanent, an account or network ban — is refused,
 * and every other act is a hold whose end is clamped to the backstop. For
 * the judge, an act longer than `sentenceOver`, at account or network
 * level, or permanent, is a sentence.
 */
function classify(
  at: number,
  span: number | 'permanent',
  level: BanLevel | null,
  judge: boolean,
): Classed | Refusal {
  const wide = level === 'account' || level === 'network';
  if (!judge) {
    if (span === 'permanent') return new Refusal('moderation-needs-judge', { what: 'a permanent act' });
    if (wide) return new Refusal('moderation-needs-judge', { what: `an ${level} ban` });
    const backstop = durationSetting(AppSettingKeys.moderationHoldBackstop, FALLBACK.holdBackstop);
    const clamped = span > backstop;
    return { class: 'hold', until: at + Math.min(span, backstop), clamped };
  }
  if (span === 'permanent') return { class: 'sentence', until: null, clamped: false };
  const over = durationSetting(AppSettingKeys.moderationSentenceOver, FALLBACK.sentenceOver);
  return { class: wide || span > over ? 'sentence' : 'hold', until: at + span, clamped: false };
}

/** The default length of an act when `--for` is not given, or null (it must be given). */
function defaultSpan(act: ModerationAct, level: BanLevel | null): number | null {
  if (act === 'mute' || act === 'emote-only' || act === 'slow') {
    return durationSetting(AppSettingKeys.moderationDefaultMute, FALLBACK.defaultMute);
  }
  if (act === 'ban') {
    if (level === 'account') return null;
    if (level === 'network') {
      return durationSetting(AppSettingKeys.moderationDefaultNetwork, FALLBACK.defaultNetwork);
    }
    return durationSetting(AppSettingKeys.moderationDefaultBan, FALLBACK.defaultBan);
  }
  if (act === 'inspect') {
    return durationSetting(AppSettingKeys.moderationDefaultInspect, FALLBACK.defaultInspect);
  }
  return 0;
}

/** Rewrite a subject's cache after its record changed. */
async function refreshSubject(subjectKey: string | null): Promise<void> {
  if (subjectKey) await warmImpl(subjectKey);
}

/* ─────────────────────────── a home: inspection, screening (D12, D13) ─ */

/** The node of a member's home — `place:/home/<playerId>` (D19: a home's key is its member's character id). */
function homeNode(homeKey: string): ModerationNode {
  return new ModerationNode(`place:${ParcelApi.homePathFor(`${TemplatePathPrefixes.avatar}${homeKey}`) ?? ''}`);
}

/** The home an inspection holds at: the named character's; nobody named, or no character, is refused. */
function homeNodeOf(subject: ModerationSubject | null): ModerationNode | Refusal {
  if (subject === null || subject.playerId === null) return new Refusal('moderation-needs-person', { act: 'inspect' });
  return homeNode(subject.playerId);
}

/**
 * What the record calls the acting seat. ⭐ An inspection opens a home to
 * the seat's ORGANIZATION — every constable and its head read it — so it
 * is entered as the organization's (*the Constabulary*); every other act
 * as the position's (*a constable*, *the High Constable*).
 */
async function seatLabelFor(act: ModerationAct, grant: ModerationGrant): Promise<string> {
  if (act !== 'inspect') return grant.label;
  const organization = await organizationAt(grant.organization);
  if (organization === null || !MixinApi.isOrganization(organization)) {
    throw new Error(`ModerationApi.act: the seat's organization ${grant.organization} does not stand`);
  }
  return organization.label();
}

/**
 * The moderation subject whose home is `/home/<homeKey>`: the account its
 * character belongs to. ⭐ Read off the ACCOUNT RECORD (`users.playerIds`,
 * the lookup `storedSubjectNamed` makes for an absent person), never off a
 * live body — an inspected member is usually signed out. A live body
 * answers first when one stands (a guest's principal has no account row).
 *
 * @nothing no account holds the character: nobody's home to inspect or flag.
 */
async function homeSubject(homeKey: string): Promise<ModerationSubject | null> {
  const body = PlayerApi.findAvatarByPlayerId(homeKey);
  if (body) {
    const key = subjectKeyOfBody(body);
    if (key !== null) return { key, playerId: homeKey, name: await nameOf(homeKey) };
  }
  if (!PersistApi.isConnected()) return null;
  const users = await User.find<User>({ playerIds: homeKey });
  const userId = users[0]?._id ?? '';
  if (userId === '') return null;
  return { key: `account:${userId}`, playerId: homeKey, name: await nameOf(homeKey) };
}

/**
 * ⭐ Is a seat the ACTING person sits in inspecting `/home/<homeKey>` now
 * (D12)? True when an `inspect` act is in force on the home's account, its
 * node is that home, and the actor holds a moderating grant in the act's
 * seat's organization — *opened to the Constabulary*: its constables and
 * its ex officio head. The account is resolved from the home's key off the
 * account record, so an absent member's home reads; the cache is warmed on
 * use. Ends with the act (its time, a lift, the court's lift) — nothing to
 * clear.
 */
async function inspectingImpl(homeKey: string): Promise<boolean> {
  const actor: unknown = ExecutionContextApi.getActor();
  if (!(actor instanceof Stuff) || !PersistApi.isConnected()) return false;
  const subject = await homeSubject(homeKey);
  if (subject === null) return false;
  if (registry().sanctionsOf(subject.key) === null) await warmImpl(subject.key);
  const home = homeNode(homeKey);
  const open = activeOf(subject.key).filter((s) => s.act() === 'inspect' && s.node().equals(home));
  if (open.length === 0) return false;
  const organizations = new Set((await grantsOf(actor)).map((g) => g.organization));
  return open.some((s) => organizations.has(s.seatOrganization() ?? ''));
}

/** The check a screening flag names (its seat), and the note a seat reads on it (G4). */
const SCREENING_CHECK = 'host-filter';
const SCREENING_NOTE = "the host's filter matched a document written into their home";

/**
 * ⭐ Screening (D13): a document saved into `/home/<homeKey>` said one of
 * the host's words. One automod flag on the home — subject its member,
 * node the home, seat *the host filter* — unless a host-filter flag on
 * that home is still open in the queue. The words are never kept. The
 * write itself already landed; this never refuses it.
 *
 * @nothing no account holds the home, or a flag on it is still open.
 */
async function flagHomeWriteImpl(homeKey: string): Promise<void> {
  requireRecord('flagHomeWrite');
  const subject = await homeSubject(homeKey);
  if (subject === null) return;
  const node = homeNode(homeKey);
  const earlier = (
    await ModerationEvent.find<ModerationEvent>({ kind: 'flag', node: node.key(), 'seat.automod': SCREENING_CHECK })
  ).map((r) => r.n);
  const answered = await answeredOf(earlier);
  if (earlier.some((n) => !answered.has(n))) return;
  await append({
    kind: 'flag',
    subjectKey: subject.key,
    playerId: subject.playerId,
    node: node.key(),
    seat: automodSeat(SCREENING_CHECK),
    note: SCREENING_NOTE,
  });
}

/**
 * ⭐ Record an act (W0: the record only — nothing is enforced yet). The
 * actor is who is acting; the seat is the first grant that lists the act
 * and reaches the node.
 */
async function actImpl(asked: ActRequest): Promise<ActAnswer> {
  const actor = requireActingPerson('act');
  requireRecord('act');
  // ⭐ `--propose` asks the court about a hold on ONE person (court D4, G1):
  // a node's mode, and an act that lasts no time, are no hold to ask about.
  if (asked.propose !== undefined) {
    if (asked.everyone === true || asked.act === 'slow') {
      return new Refusal('moderation-flags-conflict', { flags: '--propose and --everyone' });
    }
    if (asked.act !== 'mute' && asked.act !== 'emote-only' && asked.act !== 'ban') {
      return new Refusal('moderation-flags-conflict', { flags: `--propose and ${asked.act}` });
    }
  }
  if (asked.everyone === true || asked.act === 'slow') return modeActImpl(actor, asked);
  const expanded = await withReport(asked, true);
  if (expanded instanceof Refusal) return expanded;
  const { request, reportNode } = expanded;
  const act = request.act;
  // ⭐ D4: with `--propose`, `--account` / `--network` belong to the
  // proposal — the hold is a character-level act at the node named.
  let proposal: { span: number | 'permanent'; level: BanLevel | null } | null = null;
  if (request.propose !== undefined) {
    const span = parseDurationImpl(request.propose);
    if (span === null) return new Refusal('moderation-bad-duration', { duration: request.propose });
    const wide = act === 'ban' && (request.level === 'account' || request.level === 'network') ? request.level : null;
    proposal = { span, level: wide };
  }
  const level: BanLevel | null = act === 'ban' ? (proposal !== null ? 'character' : (request.level ?? 'character')) : null;
  // A delete acts on a line and on nothing else: by name it is refused.
  if (act === 'delete' && !request.line?.commandId && request.post === undefined) {
    return new Refusal('moderation-delete-needs-line', {});
  }
  const aimed = await aimOf(request);
  if (aimed instanceof Refusal) {
    return act === 'delete' && aimed.reason === 'moderation-no-such-line'
      ? new Refusal('moderation-delete-needs-line', {})
      : aimed;
  }
  // An account or network ban is realm-wide by what it is; an inspection
  // holds at the named member's home, whatever node was named (D12).
  const resolvedNode =
    act === 'inspect'
      ? homeNodeOf(aimed.subject)
      : level === 'account' || level === 'network'
        ? new ModerationNode('realm')
        : await nodeOfRequest(request, actor, aimed.lineNode ?? reportNode);
  if (resolvedNode instanceof Refusal) return resolvedNode;
  const node = resolvedNode;
  const once = act === 'delete' || act === 'eject';
  // A player's verb that named nobody is told so (P3) — never guessed.
  if (act !== 'delete' && aimed.subject === null) return new Refusal('moderation-needs-person', { act });
  const grant = await coveringGrant(actor, act, level, node);
  if (grant instanceof Refusal) return grant;
  const noRule = await ruleRefusal(request.rule);
  if (noRule) return noRule;
  // ⭐ An inspection states its cause — stored as the row's note, told to
  // the member, never in the public read (D12).
  const cause = (request.note ?? '').trim();
  if (act === 'inspect' && cause === '') {
    return new Refusal('moderation-inspect-needs-cause', { name: aimed.subject?.name ?? '' });
  }

  const at = now();
  let classed: Classed;
  if (once) {
    classed = { class: 'hold', until: at, clamped: false };
  } else {
    let span: number | 'permanent';
    if (request.duration !== undefined && request.duration !== null) {
      const parsed = parseDurationImpl(request.duration);
      if (parsed === null) return new Refusal('moderation-bad-duration', { duration: request.duration });
      span = parsed;
    } else {
      const dflt = defaultSpan(act, level);
      if (dflt === null) return new Refusal('moderation-needs-duration', { act: `${level ?? ''} ${act}`.trim() });
      span = dflt;
    }
    const c = classify(at, span, level, await mayJudge(actor));
    if (c instanceof Refusal) return c;
    classed = c;
  }

  // ⭐ *Also on Twitch* (D10): asked only when offered, entered before the
  // record so the entry says whether Twitch took it.
  let twitch: { called: boolean; ok: boolean } | null = null;
  if (request.twitch === true) {
    const plan = await twitchPlan(actor, act, aimed.subject, node);
    if (plan === null) return new Refusal('moderation-not-twitch-mod', {});
    const spanS = classed.until === null ? null : (classed.until - at) / SECOND;
    const asBan = act === 'ban' && spanS === null;
    const result = await TwitchClient.get().banUser({
      broadcasterId: plan.broadcasterId,
      moderatorId: plan.moderatorId,
      userId: plan.targetId,
      token: plan.token,
      ...(asBan ? {} : { durationS: Math.min(TWITCH_MAX_TIMEOUT_S, spanS ?? TWITCH_MAX_TIMEOUT_S) }),
      reason: request.rule ? `Saxonberg moderation, rule ${request.rule}` : 'Saxonberg moderation',
    });
    if (!result.ok) {
      console.warn(`[moderation] also on Twitch: Helix refused the ${asBan ? 'ban' : 'timeout'} (${result.status})`);
    }
    twitch = { called: true, ok: result.ok };
  }

  const seat: ModerationSeatRef = {
    organization: grant.organization,
    position: grant.position,
    label: await seatLabelFor(act, grant),
  };
  const subject = aimed.subject;
  const row = await append({
    at,
    kind: 'act',
    act,
    subjectKey: subject?.key ?? null,
    playerId: subject?.playerId ?? null,
    level,
    node: node.key(),
    until: classed.until,
    class: classed.class,
    seat,
    actorPlayerId: actorIdOf(actor),
    rule: request.rule ?? null,
    note: act === 'inspect' ? cause : (request.note ?? null),
    line: request.post !== undefined ? { entry: request.post.entry } : (request.line ?? null),
    refers: request.refers ?? null,
    twitch,
  });
  await refreshSubject(subject?.key ?? null);
  if (act === 'delete' && request.line?.commandId) await retractLine(request.line.commandId);
  if (act === 'ban' && level === 'network' && subject) await holdAddresses(subject.key, row.n);
  const sanction = new Sanction(row);
  const where = await whereOf(node);
  const evidence = act === 'ban' && subject ? await evidenceFor(actor, subject) : null;
  // A realm ban ends the session with its own notice (`enforce`);
  // everything else tells the person at once — or, signed out, at their
  // next sign-in (`owedNotices`), and the answer says which.
  const told =
    sanction.isRestriction() && !(act === 'ban' && node.kind() === 'realm') ? await noticeNow(sanction, where) : false;
  await enforce(sanction, where);
  // ⭐ The case, filed in the act that holds (court D4): the hold is
  // recorded first, then the court is asked. Every reason the court could
  // refuse was checked above, so a refusal here is a defect, never a quiet
  // act without its case.
  let filed: { number: number; proposed: string } | null = null;
  if (proposal !== null) {
    const answer = await CourtApi.file(row.n, proposal, 'moderator');
    if (answer instanceof Refusal) {
      throw new Error(`ModerationApi.act: entry ${row.n} asked the court (--propose) and the court refused it: ${answer.reason}`);
    }
    filed = { number: answer.case, proposed: answer.proposed ?? '' };
  }
  // ⭐ An act that answers a report resolves it (standing D14): a hold is
  // pledged until it or its case is final; anything else stands at once.
  if (row.refers !== null) {
    await reportResolved(actor, row, grant.organization, !(sanction.isRestriction() && classed.class === 'hold'));
  }
  return {
    ok: true,
    entry: row.n,
    act,
    class: classed.class,
    until: classed.until,
    clamped: classed.clamped,
    seat: sanction.seatLabel(),
    node: node.key(),
    name: subject?.name ?? null,
    publicLine: sanction.publicLine(where),
    length: sanction.lengthWords(),
    told,
    ...(evidence ? { evidence } : {}),
    ...(twitch ? { twitch } : {}),
    ...(filed ? { case: filed } : {}),
  };
}

/* ─────────────────────────── the court's reads and entries ────────── */

/**
 * ⭐ One act as the court reads it (court; `ModerationApi.holdFacts`). With
 * `evidence`, the lines the act cited (G4): an act that answers a report
 * carries the report's own copied lines; an act by line, the lines ending
 * at it from the ACTING person's own delivered frames (at filing, the
 * moderator's — what they saw when they acted); an act by name, none.
 */
async function holdFactsImpl(entry: number, opts: { evidence?: boolean }): Promise<HoldFacts | Refusal> {
  requireRecord('holdFacts');
  const row = await entryRow(entry);
  if (row === null) return new Refusal('moderation-no-such-entry', { entry });
  const actor: unknown = ExecutionContextApi.getActor();
  const actorKey = actor instanceof Stuff ? (subjectOfActor(actor)?.key ?? null) : null;
  const subjectKey = row.subjectKey ?? '';
  if ((row.kind !== 'act' && row.kind !== 'mode') || row.act === null) {
    return {
      entry,
      kind: row.kind,
      act: null,
      node: row.node ?? 'realm',
      where: await whereOf(new ModerationNode(row.node ?? 'realm')),
      rule: row.rule,
      seat: seatWords(row.seat),
      seatRef: row.seat,
      moderator: row.actorPlayerId ?? '',
      subjectKey,
      playerId: row.playerId,
      handle: await nameOf(row.playerId),
      at: row.at,
      until: row.until,
      inForce: false,
      lifted: false,
      class: row.class ?? 'hold',
      level: row.level,
      evidence: [],
      mine: actorKey !== null && actorKey === subjectKey,
    };
  }
  const folded = (await foldActs([row]))[0]!;
  let evidence: ModerationEvidence[] = [];
  if (opts.evidence === true) {
    const report = row.refers !== null ? await entryRow(row.refers) : null;
    if (report !== null && report.kind === 'report') evidence = [...(report.evidence ?? [])];
    else if (row.line?.commandId) evidence = await evidenceFrom(row.line.commandId, subjectKey, actorKey);
  }
  return {
    entry,
    kind: row.kind,
    act: folded.act(),
    node: folded.node().key(),
    where: await whereOf(folded.node()),
    rule: folded.rule(),
    seat: folded.seatLabel(),
    seatRef: folded.seat(),
    moderator: row.actorPlayerId ?? '',
    subjectKey,
    playerId: row.playerId,
    handle: await nameOf(row.playerId),
    at: folded.at(),
    until: folded.until(),
    inForce: folded.isActiveAt(now()),
    lifted: folded.isLifted(),
    class: folded.classOf(),
    level: folded.level(),
    evidence,
    mine: actorKey !== null && actorKey === subjectKey,
  };
}

/**
 * ⭐ Tell the standing ledger a report was resolved from a seat (standing
 * D14): the law decides whether that seat's organization earns Make for it,
 * paid at once when it stands already (`final`), else pledged.
 *
 * ⭐ A report pays ONCE: only its first answer — the lowest-numbered act,
 * mode or resolution that refers to it — is a resolution the ledger hears;
 * a later act citing the same report pays nothing. A report the resolver
 * filed themselves pays nothing either. The fact keeps the resolving
 * entry's number as its act, because the resolution's finality (a hold, its
 * case) is that entry's, not the report's.
 */
async function reportResolved(actor: Stuff, row: ModerationEvent, organization: string, final: boolean): Promise<void> {
  const subject = actor.getIdentityPath();
  if (!subject || row.refers === null || row.refers === undefined) return;
  const report = await entryRow(row.refers);
  if (report === null || (report.kind !== 'report' && report.kind !== 'flag')) return;
  if (report.actorPlayerId && report.actorPlayerId === row.actorPlayerId) return;
  const earlier = await ModerationEvent.find<ModerationEvent>({
    kind: { $in: ['act', 'mode', 'resolve'] },
    refers: report.n,
    n: { $lt: row.n },
  });
  if (earlier.length > 0) return;
  await StandingApi.fact({ kind: 'report-resolved', subject, act: `moderation:${row.n}`, seat: organization, final });
}

/**
 * ⭐ Whether each resolving entry has become final (standing D14), derived
 * from the record at the moderation clock — never stored:
 *
 *  - **stands** — a row that is no act (a dismissal, a release, a mode); an
 *    act that held nothing (a delete, an eject) or entered a sentence; a
 *    case over it pleaded, upheld, varied or lapsed; a hold that has ended
 *    (no court decides a case after its hold ends — the clerk lapses it);
 *  - **lifted** — the court lifted it, or a seat lifted the hold before it
 *    ended;
 *  - **pending** — a hold still in force, or an entry the record does not
 *    hold.
 */
async function finalityOfImpl(entries: readonly number[]): Promise<Record<number, Finality>> {
  requireRecord('finalityOf');
  const how = await howStoodImpl(entries);
  const out: Record<number, Finality> = {};
  for (const n of entries) {
    const stood = how[n] ?? 'pending';
    out[n] = stood === 'lifted' || stood === 'pending' ? stood : 'stands';
  }
  return out;
}

/** A report answered without an act, as {@link HowStood} tells it. */
const RESOLVED_AS: Record<'release' | 'dismiss' | 'false-positive', HowStood> = {
  dismiss: 'dismissed',
  'false-positive': 'false-positive',
  release: 'released',
};

/**
 * How each resolving entry stood (standing W9), the derivation
 * {@link finalityOfImpl} reads: a court's last outcome on an act wins; a
 * seat's own lift is `lifted`; an act that held nothing or entered a
 * sentence stood `at-once`; a hold in force is `pending`, an ended one with
 * no case over it `unchallenged`. A row that is no act says what answered
 * the report (a dismissal, a false positive, a release, a mode).
 */
async function howStoodImpl(entries: readonly number[]): Promise<Record<number, HowStood>> {
  const out: Record<number, HowStood> = {};
  if (entries.length === 0) return out;
  const rows = await ModerationEvent.find<ModerationEvent>({ n: { $in: [...entries] } });
  const acts = rows.filter((r) => r.kind === 'act' && r.act !== null);
  const sanctions = new Map((await foldActs(acts)).map((x) => [x.entry(), x]));
  const courts = acts.length > 0
    ? await ModerationEvent.find<ModerationEvent>({ kind: 'court', refers: { $in: acts.map((a) => a.n) } })
    : [];
  const at = now();
  for (const n of entries) {
    const row = rows.find((r) => r.n === n);
    if (!row) {
      out[n] = 'pending';
      continue;
    }
    const sanction = sanctions.get(n);
    if (!sanction) {
      out[n] = row.kind === 'mode' ? 'mode' : row.kind === 'resolve' ? RESOLVED_AS[row.resolution ?? 'dismiss'] : 'at-once';
      continue;
    }
    const last = courts.filter((c) => c.refers === n).sort((a, b) => b.n - a.n)[0];
    const outcome = last?.court?.outcome;
    if (outcome === 'lifted' || sanction.isLifted()) out[n] = 'lifted';
    else if (outcome) out[n] = outcome;
    else if (!sanction.isRestriction() || sanction.classOf() === 'sentence') out[n] = 'at-once';
    else out[n] = sanction.isActiveAt(at) ? 'pending' : 'unchallenged';
  }
  return out;
}

/**
 * ⭐ The court's entry on an act (court D2): one `court` row referring to
 * it — the court's seat, the case and the outcome, and the change (a lift,
 * a new end, a sentence's class and level) — then everything an act's
 * recording does: the subject re-warmed, a network level's addresses held,
 * the person told, the act enforced. A lapse changes nothing and tells
 * nobody here (the court tells its parties).
 */
async function enterCourtImpl(entry: number, outcome: CourtEntry): Promise<CourtEntered> {
  requireRecord('enterCourt');
  const row = await entryRow(entry);
  if (row === null || row.kind !== 'act' || row.act === null) {
    throw new Error(`ModerationApi.enterCourt: entry ${entry} is not an act`);
  }
  const change = outcome.change ?? null;
  const written = await append({
    kind: 'court',
    refers: entry,
    subjectKey: row.subjectKey,
    playerId: row.playerId,
    node: row.node,
    seat: { court: outcome.court },
    actorPlayerId: outcome.by,
    change,
    court: { case: outcome.case, outcome: outcome.outcome },
  });
  await refreshSubject(row.subjectKey);
  // ⭐ The court's outcome settles what the act earned (standing D14): a
  // plea, an uphold, a variation or a lapse (the hold ended undecided) —
  // it stands; a lift releases its pledge and reverses its beat's Play.
  await StandingApi.settled(`moderation:${entry}`, outcome.outcome === 'lifted' ? 'lifted' : 'stands', row.actId || undefined);
  const folded = (await foldActs([row]))[0]!;
  if (change !== null && change.level === 'network' && row.subjectKey) await holdAddresses(row.subjectKey, entry);
  if (change !== null && (change.until !== undefined || change.lift || change.class !== undefined || change.level !== undefined)) {
    const where = await whereOf(folded.node());
    const realmBan = folded.act() === 'ban' && folded.node().kind() === 'realm';
    if (folded.isRestriction() && !realmBan) await noticeNow(folded, where);
    await enforce(folded, where);
  }
  return { entry: written.n, until: folded.until(), class: folded.classOf() };
}

/**
 * ⭐ Put a node — a place, a channel, the realm — in a mode, for everyone
 * there (moderation-go-live W2): emote-only, or slow (one line each per so
 * many seconds). The same grant as a mute, the same reach, the same holds
 * and sentences; recorded as a `mode` row, which the node's every speaker
 * reads. Where is never guessed: it is named, or it is where a line landed.
 * Lens 2 — *never narrow everyone to restrain one*: a node is never muted
 * outright, only held to emotes or slowed.
 */
async function modeActImpl(actor: Stuff, asked: ActRequest): Promise<ActAnswer> {
  const expanded = await withReport(asked, false);
  if (expanded instanceof Refusal) return expanded;
  const { request, reportNode } = expanded;
  const act = request.act;
  if (act !== 'emote-only' && act !== 'slow') return new Refusal('moderation-mode-needs-kind', {});
  if (request.who !== undefined || request.subject !== undefined) {
    return new Refusal('moderation-mode-not-a-person', {});
  }
  let slowSeconds: number | null = null;
  if (act === 'slow') {
    const n = Number(request.slowSeconds);
    if (!Number.isInteger(n) || n < 1 || n > 3600) {
      return new Refusal('moderation-bad-slow', { seconds: String(request.slowSeconds ?? '') });
    }
    slowSeconds = n;
  }
  // A line names only the node here — where it landed — never a person.
  const aimed = await aimOf({ ...request, who: undefined });
  const lineNode = (aimed instanceof Refusal ? null : aimed.lineNode) ?? reportNode;
  if (request.line?.commandId && lineNode === null) return new Refusal('moderation-no-such-line', {});
  const node = await nodeOfRequest(request, actor, lineNode);
  if (node instanceof Refusal) return node;
  const grant = await coveringGrant(actor, act, null, node);
  if (grant instanceof Refusal) return grant;
  const noRule = await ruleRefusal(request.rule);
  if (noRule) return noRule;

  const at = now();
  let span: number | 'permanent';
  if (request.duration !== undefined && request.duration !== null) {
    const parsed = parseDurationImpl(request.duration);
    if (parsed === null) return new Refusal('moderation-bad-duration', { duration: request.duration });
    span = parsed;
  } else {
    span = defaultSpan(act, null) ?? FALLBACK.defaultMute;
  }
  const classed = classify(at, span, null, await mayJudge(actor));
  if (classed instanceof Refusal) return classed;

  const row = await append({
    at,
    kind: 'mode',
    act,
    subjectKey: null,
    node: node.key(),
    until: classed.until,
    class: classed.class,
    seat: { organization: grant.organization, position: grant.position, label: grant.label },
    actorPlayerId: actorIdOf(actor),
    rule: request.rule ?? null,
    note: request.note ?? null,
    line: request.line ?? null,
    refers: request.refers ?? null,
    slowSeconds,
  });
  await loadModes();
  // A node's mode answering a report stands at once — no court hears a mode (standing D14).
  if (row.refers !== null) await reportResolved(actor, row, grant.organization, true);
  const sanction = new Sanction(row);
  const where = await whereOf(node);
  return {
    ok: true,
    entry: row.n,
    act,
    class: classed.class,
    until: classed.until,
    clamped: classed.clamped,
    seat: grant.label,
    node: node.key(),
    name: null,
    publicLine: sanction.publicLine(where),
    length: sanction.lengthWords(),
    told: false,
  };
}

/* ─────────────────────────── amend ────────────────────────────────── */

/**
 * ⭐ Change an act by appending — never an edit. A lift, a new end, or a
 * late citation (act now, cite after — D17: a rule may be added while the
 * act is younger than the cite window). The actor must hold a grant that
 * reaches the act's node; a non-judge's new end is clamped to the backstop
 * from when the act was recorded, and may not be permanent.
 */
async function amendImpl(entry: number, change: AmendChange): Promise<ActAnswer> {
  const actor = requireActingPerson('amend');
  requireRecord('amend');
  const row = await entryRow(entry);
  if (row === null || (row.kind !== 'act' && row.kind !== 'mode') || row.act === null) {
    return new Refusal('moderation-no-such-entry', { entry });
  }
  const node = new ModerationNode(row.node ?? 'realm');
  const grant = await coveringGrant(actor, row.act, row.level, node);
  if (grant instanceof Refusal) return grant;
  // ⭐ A case's act is the court's, and the verdict is final: an act with a
  // case open, decided or pleaded is refused by the court's own words. A
  // lapsed case's hold has ended — the act is the seats' again. (This also
  // keeps a seat off a court row's wider level: a court row exists only
  // with a case.)
  if (row.kind === 'act') {
    const court = await CourtApi.amendRefusal(entry);
    if (court !== null) return court;
  }

  const at = now();
  const out: { lift?: true; until?: number | null; rule?: number } = {};
  if (change.rule !== undefined) {
    const window = durationSetting(AppSettingKeys.moderationCiteWindow, FALLBACK.citeWindow);
    if (at - row.at > window) {
      return new Refusal('moderation-cite-window-closed', { entry, window: spanText(window) });
    }
    const noRule = await ruleRefusal(change.rule);
    if (noRule) return noRule;
    out.rule = change.rule;
  }
  // `extend` adds to the act's current end; `span` is a new length from
  // when the act was recorded. Both become a new end, below.
  let targetUntil = change.until;
  const lengthText = change.extend ?? change.span;
  if (lengthText !== undefined) {
    const parsed = parseDurationImpl(lengthText);
    if (parsed === null) return new Refusal('moderation-bad-duration', { duration: lengthText });
    const current = (await foldActs([row]))[0]!;
    const base = change.extend !== undefined ? current.until() : row.at;
    targetUntil = parsed === 'permanent' || base === null ? null : base + parsed;
  }
  let clamped = false;
  if (targetUntil !== undefined) {
    const judge = await mayJudge(actor);
    if (targetUntil === null && !judge) {
      return new Refusal('moderation-needs-judge', { what: 'a permanent act' });
    }
    let until = targetUntil;
    if (until !== null && !judge) {
      const backstop = durationSetting(AppSettingKeys.moderationHoldBackstop, FALLBACK.holdBackstop);
      if (until > row.at + backstop) {
        until = row.at + backstop;
        clamped = true;
      }
    }
    out.until = until;
  }
  if (change.lift) out.lift = true;

  const amendRow = await append({
    at,
    kind: 'amend',
    refers: entry,
    subjectKey: row.subjectKey,
    node: row.node,
    seat: { organization: grant.organization, position: grant.position, label: grant.label },
    actorPlayerId: actorIdOf(actor),
    change: out,
  });
  if (row.kind === 'mode') await loadModes();
  else await refreshSubject(row.subjectKey);
  const folded = (await foldActs([row]))[0]!;
  const where = await whereOf(node);
  if (!folded.isMode() && folded.isRestriction() && (out.until !== undefined || out.lift)) {
    await noticeNow(folded, where);
  }
  return {
    ok: true,
    entry: amendRow.n,
    act: row.act,
    class: folded.classOf(),
    until: folded.until(),
    clamped,
    seat: grant.label,
    node: node.key(),
    name: null,
    publicLine: folded.publicLine(where),
    length: folded.lengthWords(),
    told: false,
  };
}

/* ─────────────────────────── history ──────────────────────────────── */

/** A log row before its day is worded (`historyImpl` adds it). */
type BareRow = Omit<LogRow, 'day'>;

/**
 * ⭐ The projection every read goes through: seat, rule, node, act and
 * duration — and NEVER `subjectKey`, `playerId`, `actorPlayerId`, `note`,
 * `evidence` or an address. A view that may show more (none, today) adds
 * it explicitly.
 */
async function logRowOf(sanction: Sanction): Promise<BareRow> {
  const where = await whereOf(sanction.node());
  return {
    entry: sanction.entry(),
    at: sanction.at(),
    act: sanction.act(),
    seat: sanction.seatLabel(),
    rule: sanction.rule(),
    node: where,
    until: sanction.until(),
    class: sanction.classOf(),
    lifted: sanction.isLifted(),
    line: sanction.publicLine(where),
    court: null,
  };
}

async function logRowsOf(sanctions: readonly Sanction[]): Promise<BareRow[]> {
  return Promise.all(sanctions.map(logRowOf));
}

/** A seat's words from an entry's seat (an automod check reads `automod`). */
function seatWords(seat: ModerationSeatRef | null): string {
  if (seat === null) return 'a moderator';
  if (automodCheckOf(seat) !== null) return 'automod';
  // The court's own entry names the court (a stored union, read by its field).
  if ((seat as { court?: string }).court !== undefined) return 'the court';
  return (seat as { label: string }).label;
}

/**
 * The automod check an entry's seat names, or null for a seat held by a
 * person. (A stored union, read by its discriminating field.)
 *
 * @nothing a person's seat: no automod check made the entry.
 */
function automodCheckOf(seat: ModerationSeatRef | null): string | null {
  return (seat as { automod?: string } | null)?.automod ?? null;
}

/** What an automod flag was about, in the log's words. */
const FLAG_WORDS: Readonly<Record<string, string>> = {
  flood: 'an automod slowdown',
  breaker: 'an automod circuit breaker',
  'host-filter': "an automod flag on the host's filter",
};

/**
 * ⭐ An OVERRIDE in the log (D16; requirements § Automod: *each is a logged
 * act*): a seat releasing a held line, marking an automod flag a false
 * positive or dismissing it, or tuning a dial. Same projection as an act —
 * the seat, the node, never the person. A report's dismissal is not here:
 * a report is not public, so neither is its handling.
 *
 * @nothing the row is the handling of a report, not of automod.
 */
async function overrideRowOf(row: ModerationEvent, flags: ReadonlyMap<number, ModerationEvent>): Promise<BareRow | null> {
  const seat = seatWords(row.seat);
  const base = { entry: row.n, at: row.at, seat, rule: null, until: null, class: 'hold' as const, lifted: false, court: null };
  if (row.kind === 'tune' && row.setting) {
    const dialName = row.setting.key.startsWith(AUTOMOD_PREFIX) ? row.setting.key.slice(AUTOMOD_PREFIX.length) : row.setting.key;
    const to = row.setting.to === null ? 'back to its setting' : `to ${row.setting.to}`;
    return { ...base, act: 'tune', node: 'the realm', line: `${seat} tuned automod's ${dialName} from ${row.setting.from} ${to}` };
  }
  const flag = row.refers !== null ? flags.get(row.refers) : undefined;
  if (row.kind !== 'resolve' || !flag || !row.resolution) return null;
  const where = await whereOf(new ModerationNode(row.node ?? 'realm'));
  const check = automodCheckOf(flag.seat) ?? '';
  const what = FLAG_WORDS[check] ?? 'an automod flag';
  const line =
    row.resolution === 'release'
      ? `${seat} released a line automod held in ${where}`
      : row.resolution === 'false-positive'
        ? `${seat} marked ${what} in ${where} a false positive`
        : `${seat} dismissed ${what} in ${where}`;
  return { ...base, act: row.resolution, node: where, line };
}

/**
 * Rows of the record as the log reads them: acts and modes folded with
 * their amendments, overrides of automod in their own words, newest first.
 */
async function logOf(rows: readonly ModerationEvent[]): Promise<BareRow[]> {
  const acts = rows.filter((r) => r.kind === 'act' || r.kind === 'mode');
  const folded = new Map((await logRowsOf(await foldActs(acts))).map((r) => [r.entry, r]));
  const refersTo = [...new Set(rows.filter((r) => r.kind === 'resolve' && r.refers !== null).map((r) => r.refers!))];
  const flags = new Map<number, ModerationEvent>();
  if (refersTo.length > 0) {
    for (const f of await ModerationEvent.find<ModerationEvent>({ n: { $in: refersTo }, kind: 'flag' })) flags.set(f.n, f);
  }
  const courtActs = await courtActsOf(rows);
  const out: BareRow[] = [];
  for (const r of rows) {
    const shown =
      folded.get(r.n) ??
      (r.kind === 'resolve' || r.kind === 'tune'
        ? await overrideRowOf(r, flags)
        : r.kind === 'court'
          ? await courtRowOf(r, courtActs)
          : null);
    if (shown) out.push(shown);
  }
  return out;
}

/** The acts the `court` rows among `rows` refer to, folded, by entry. */
async function courtActsOf(rows: readonly ModerationEvent[]): Promise<Map<number, Sanction>> {
  const ns = [...new Set(rows.filter((r) => r.kind === 'court' && r.refers !== null).map((r) => r.refers!))];
  if (ns.length === 0) return new Map();
  const acts = await ModerationEvent.find<ModerationEvent>({ n: { $in: ns }, kind: 'act' });
  return new Map((await foldActs(acts)).map((s) => [s.entry(), s]));
}

/**
 * ⭐ The court's entry in the log (court): *case 8 · rule 2 · a constable ·
 * lapsed* — the case, the act's rule and the SEAT that acted, and the
 * outcome. Never the person (conduct rule 4): a plea and a lapse stay in
 * the unnamed log like any act.
 *
 * @nothing the act it refers to is not in the record.
 */
async function courtRowOf(row: ModerationEvent, acts: ReadonlyMap<number, Sanction>): Promise<BareRow | null> {
  const act = row.refers !== null ? acts.get(row.refers) : undefined;
  if (!act || row.court === null) return null;
  const rule = act.rule() === null ? 'uncited' : `rule ${act.rule()}`;
  return {
    entry: row.n,
    at: row.at,
    act: 'court',
    seat: act.seatLabel(),
    rule: act.rule(),
    node: await whereOf(act.node()),
    until: act.until(),
    class: act.classOf(),
    lifted: act.isLifted(),
    line: `case ${row.court.case} · ${rule} · ${act.seatLabel()} · ${row.court.outcome}`,
    court: { case: row.court.case, outcome: row.court.outcome },
  };
}

/** The kinds of entry a log reads: acts, modes, the overrides of automod, and the court's entries. */
const LOGGED: readonly string[] = ['act', 'mode', 'resolve', 'tune', 'court'];

/** The day an entry was made, as the log's sentence form says it: `5 Dec` (UTC). */
function dayWords(at: number): string {
  const day = new Date(at);
  return `${day.getUTCDate()} ${day.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })}`;
}

/** ⭐ A read of the record, each row carrying its day in the log's words. */
async function historyImpl(view: HistoryView, page: number, before?: number): Promise<LogRow[]> {
  return (await historyRowsOf(view, page, before)).map((row) => ({ ...row, day: dayWords(row.at) }));
}

async function historyRowsOf(view: HistoryView, page: number, before?: number): Promise<Omit<LogRow, 'day'>[]> {
  if (!PersistApi.isConnected()) return [];
  const skip = Math.max(0, Math.trunc(page)) * PAGE_SIZE;
  const opts = { sort: { at: -1 as const }, limit: PAGE_SIZE, skip };
  // ⭐ A cursor that does not drift (the web log): entries older than one
  // already shown — a page number moves under a reader as entries land.
  const older = before !== undefined && Number.isInteger(before) ? { n: { $lt: before } } : {};
  if (view === 'public') {
    const rows = await ModerationEvent.find<ModerationEvent>({ kind: { $in: [...LOGGED] }, ...older }, opts);
    return logOf(rows);
  }
  const actor = requireActingPerson('history');
  if (view === 'mine') {
    const key = subjectOfActor(actor)?.key ?? null;
    if (key === null) return [];
    const acts = await ModerationEvent.find<ModerationEvent>({ subjectKey: key, kind: 'act', ...older }, opts);
    return logRowsOf(await foldActs(acts));
  }
  // `reach`: every act whose node a grant of the actor's covers.
  const reaches: ModerationNode[] = [];
  for (const g of await grantsOf(actor)) reaches.push(...(await reachOf(g)));
  if (reaches.length === 0) return [];
  // One page, of the entries that landed on a node the seat reaches.
  const nodes: Array<string | { $gte: string; $lt: string }> = [];
  let everywhere = false;
  for (const r of reaches) {
    const stored = r.storedWithin();
    if (stored === null) everywhere = true;
    else nodes.push(...stored);
  }
  const within = everywhere ? {} : { $or: nodes.map((node) => ({ node })) };
  return logOf(await ModerationEvent.find<ModerationEvent>({ kind: { $in: [...LOGGED] }, ...older, ...within }, opts));
}

/* ─────────────────────────── targeting ────────────────────────────── */

/**
 * ⭐ Who `words` names (D4) — read off ACCOUNTS, never belief: nothing here
 * asks `BeliefStore`, `introduce` or perception, and the answer names the
 * person by the words typed. `twitch:<login>` / `kick:<login>` resolve a
 * linked account; a bare name resolves a character in the world.
 *
 * ⚠ W0 resolves a character only while their body is in the world, and an
 * unlinked external login not at all — the relay wave adds the chatters it
 * has seen, and a stored-name read can widen the first.
 */
async function resolveSubjectImpl(words: string): Promise<ModerationSubject | Refusal> {
  const typed = String(words ?? '').trim();
  if (typed === '') return new Refusal('moderation-no-such-person', { name: typed });
  const external = /^(twitch|kick):(\S+)$/i.exec(typed);
  if (external) {
    // Which service, by the pattern itself — a login is stored lower-cased.
    const twitch = /^twitch:/i.test(typed);
    const login = external[2]!.toLowerCase();
    if (!PersistApi.isConnected()) return heardChatter(typed, twitch ? 'twitch' : 'kick', login);
    const [link] = await AccountLink.byHandle(twitch ? 'twitch' : 'kick', login);
    if (!link?.userId) return heardChatter(typed, twitch ? 'twitch' : 'kick', login);
    const user = await User.findById<User>(link.userId);
    const userId = user?._id ?? '';
    if (!user || userId === '') return heardChatter(typed, twitch ? 'twitch' : 'kick', login);
    return {
      key: `account:${userId}`,
      playerId: user.compactPlayerId ?? user.playerIds[0] ?? null,
      name: typed,
    };
  }
  const body = PlayerApi.findAvatarByName(typed);
  if (body) {
    const key = subjectKeyOfBody(body);
    if (key === null) return new Refusal('moderation-no-such-person', { name: typed });
    return { key, playerId: body.getPlayerId(), name: typed };
  }
  return storedSubjectNamed(typed);
}

/**
 * ⭐ Who a PLAYER'S words name, for their own lists (`contacts ignore` ·
 * `block`; D25): a character name, echoed back as typed (D4). ⛔ Never a
 * platform login — that would answer, for any player, which character a
 * Twitch or Kick account is linked to (the relay-speaker ignore is a
 * recorded gap).
 */
async function listSubjectNamedImpl(words: string): Promise<ModerationSubject | Refusal> {
  const typed = String(words ?? '').trim();
  if (/^(twitch|kick):/i.test(typed)) return new Refusal('list-no-platform-login', { name: typed });
  return resolveSubjectImpl(typed);
}

/**
 * ⭐ Who said a line, as the ACTING person was told (D25): a line signed
 * anonymously (a channel's `handle`), or one whose speaker the viewer does
 * not recognize — a stranger, or a disguise that masks who they are — is
 * refused `list-speaker-unknown`; otherwise the name is the one THIS viewer
 * knows them by (a channel's `bare` name, or the viewer's own recognition),
 * never the account's. A line the act ring no longer holds, or an NPC's,
 * is `list-no-such-line`. Recognition is read now, not at the line: a
 * viewer who has since learned who spoke may name them.
 */
function listSubjectOfLineImpl(commandId: string): ModerationSubject | Refusal {
  const noLine = new Refusal('list-no-such-line', {});
  const subject = subjectOfLineImpl(commandId);
  if (subject instanceof Refusal) return noLine;
  const info = ReactionApi.actInfo(commandId);
  const speaker = info ? StuffApi.findById(info.subjectId) : undefined;
  if (!info || !speaker) return noLine;
  const viewer: unknown = ExecutionContextApi.getActor();
  const unknown = new Refusal('list-speaker-unknown', {});
  if (info.form === 'handle') return unknown;
  if (info.form === 'bare') {
    return { ...subject, name: speaker.describeFor(viewer instanceof Stuff ? viewer : undefined, 'bare') };
  }
  if (!(viewer instanceof Stuff) || !MixinApi.isBeliefStore(viewer)) return unknown;
  // A plain channel post (`acquainted`, species W6) saw no body: a hood
  // did not reach it, so it does not hide the speaker here either.
  if (info.form !== 'acquainted' && MixinApi.isDisguisable(speaker) && (speaker.getDisguise()?.masksIdentity ?? false)) return unknown;
  const known = viewer.knownNameOf(speaker.getIdentityPath() ?? '');
  return known === null ? unknown : { ...subject, name: known };
}

/**
 * ⭐ A character NOT in the world, by name (W4): the record a signed-out
 * body leaves — its `holder_snapshots` row, the one `PlayerApi
 * .storedNameOf` reads playerId → name — read the other way, name →
 * playerId, then the account that holds that character. No new index and no
 * new store: the scope prefix rides the `{scope: 1}` index and the name
 * compare runs over avatar rows only. Two characters of one name are
 * refused, never guessed — a line or a report names one of them exactly.
 */
async function storedSubjectNamed(typed: string): Promise<ModerationSubject | Refusal> {
  if (!PersistApi.isConnected()) return new Refusal('moderation-no-such-person', { name: typed });
  const escaped = typed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const prefix = AVATAR_IDENTITY_PREFIX.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rows = await PersistedRecord.find<PersistedRecord>({
    scope: { $regex: `^${prefix}` },
    [`state.${Mixins.Named}.fields.name`]: { $regex: `^${escaped}$`, $options: 'i' },
  });
  const playerIds = [...new Set(rows.map((r) => r.getScope().slice(AVATAR_IDENTITY_PREFIX.length)).filter((id) => id !== ''))];
  if (playerIds.length === 0) return new Refusal('moderation-no-such-person', { name: typed });
  if (playerIds.length > 1) return new Refusal('moderation-ambiguous-name', { name: typed, count: playerIds.length });
  const playerId = playerIds[0]!;
  const users = await User.find<User>({ playerIds: playerId });
  const userId = users[0]?._id ?? '';
  if (userId === '') return new Refusal('moderation-no-such-person', { name: typed });
  return { key: `account:${userId}`, playerId, name: typed };
}

/* ─────────────────────────── reports (W5, D14) ────────────────────── */

/**
 * The kinds of entry the queue holds. ⚠ An `appeal` row is no longer
 * queued: the appeal retired into the court (court C2) — nothing writes
 * one, and its old rows stay in the record, unread.
 */
const QUEUED: ReadonlySet<string> = new Set(['report', 'flag']);

/** How many delivered lines a report copies (the setting; 20 shipped). */
function evidenceLimit(): number {
  const n = Math.trunc(Number(settingOr(AppSettingKeys.moderationReportEvidenceLines, '20')));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 100) : 20;
}

/** A frame's channel tag (`channel:<name>`), or null for a line said in a place. */
function channelTagOf(tags: readonly string[] | undefined): string | null {
  return tags?.find((t) => t.startsWith('channel:')) ?? null;
}

/**
 * The account a delivered line's speaker answers for, off its act (the
 * reaction layer); null when the act ring no longer remembers it or the
 * speaker has no account (an NPC, a narration).
 */
function speakerKeyOf(row: { commandId?: string }): string | null {
  if (row.commandId === undefined) return null;
  const info = ReactionApi.actInfo(row.commandId);
  const speaker = info ? StuffApi.findById(info.subjectId) : undefined;
  return speaker && MixinApi.isCitizen(speaker) ? speaker.moderationSubject().key : null;
}

/**
 * ⭐ A report's evidence (D14; narrowed D25): read, in the REPORTER's own
 * acting context, from the reporter's own delivered frames
 * (`RecordApi.recent` derives its owner from who is acting — no other
 * person's record can be read here), and COPIED into the entry. The
 * reporter's consent covers what was said to them, not what third parties
 * said to each other in private:
 *
 *   - by line: the lines ending at the reported one that landed where it
 *     did — the same channel, or (said in a place) the other speech of
 *     places — less any PRIVATE line (a DM, a private frequency) whose
 *     speaker is neither the reporter nor the person reported;
 *   - by name: only the reported person's own lines, and never a PRIVATE
 *     one (a DM, a private frequency) — the owner's ruling: a DM is
 *     reported by its line (`conduct report --msg <#>`), never swept in.
 *
 * Nothing undelivered is ever evidence; a line not in the record leaves
 * the report with what there is. A line whose speaker the act ring no
 * longer knows counts as a third party's.
 */
async function evidenceFrom(
  commandId: string | null,
  subjectKey: string,
  reporterKey: string | null,
): Promise<ModerationEvidence[]> {
  const rows = await RecordApi.recent(300);
  const limit = evidenceLimit();
  const speech = (topic: string): boolean => MessageApi.isCommunicative(topic);
  let picked: typeof rows;
  if (commandId !== null) {
    let idx = -1;
    for (let i = rows.length - 1; i >= 0; i--) {
      if (rows[i]!.commandId === commandId) {
        idx = i;
        break;
      }
    }
    if (idx < 0) return [];
    const reported = rows[idx]!;
    const tag = channelTagOf(reported.tags);
    const consented = (r: (typeof rows)[number]): boolean => {
      if (r === reported || !(r.tags ?? []).includes(MessageApi.Tags.Privacy.Private)) return true;
      const speaker = speakerKeyOf(r);
      return speaker !== null && (speaker === subjectKey || speaker === reporterKey);
    };
    picked = rows
      .slice(0, idx + 1)
      .filter((r) =>
        r === reported ||
        (tag !== null ? (r.tags ?? []).includes(tag) : channelTagOf(r.tags) === null && speech(r.topic)),
      )
      .filter(consented);
  } else {
    picked = rows.filter(
      (r) =>
        (speech(r.topic) || channelTagOf(r.tags) !== null) &&
        !(r.tags ?? []).includes(MessageApi.Tags.Privacy.Private) &&
        speakerKeyOf(r) === subjectKey,
    );
  }
  return picked.slice(-limit).map((r) => ({ at: r.at, topic: r.topic, tags: [...(r.tags ?? [])], body: r.body }));
}

/**
 * ⭐ File a report (D14): who, by a line on the reporter's own screen or by
 * name; the rule must exist; the lines the reporter was delivered are
 * copied in. The reporter is recorded as `actorPlayerId`, which no read
 * returns — not to the person reported, and not to a seat.
 */
async function reportImpl(request: FileRequest): Promise<FileAnswer> {
  const actor = requireActingPerson('report');
  requireRecord('report');
  const noRule = await ruleRefusal(request.rule);
  if (noRule) return noRule;
  const commandId = request.line?.commandId ?? null;
  let subject: ModerationSubject | null = null;
  let node: ModerationNode | null = null;
  if (commandId !== null) {
    const aimed = await aimOf({ act: 'mute', line: { commandId } });
    if (aimed instanceof Refusal) return aimed;
    subject = aimed.subject;
    node = aimed.lineNode;
  } else if (request.who !== undefined && request.who.trim() !== '') {
    const found = await resolveSubjectImpl(request.who);
    if (found instanceof Refusal) return found;
    subject = found;
  }
  if (subject === null) return new Refusal('moderation-needs-person', { act: 'report' });
  const evidence = await evidenceFrom(
    commandId,
    subject.key,
    MixinApi.isCitizen(actor) ? actor.moderationSubject().key : null,
  );
  const row = await append({
    kind: 'report',
    subjectKey: subject.key,
    playerId: subject.playerId,
    // A report by name has no line to say where: the realm's seats read it.
    node: (node ?? new ModerationNode('realm')).key(),
    actorPlayerId: actorIdOf(actor),
    rule: request.rule ?? null,
    note: request.note ?? null,
    evidence,
    line: commandId !== null ? { commandId } : null,
  });
  return { ok: true, entry: row.n, evidence: evidence.length };
}

/** Every reach of the acting seat's grants (empty: no seat that moderates). */
async function reachesOf(actor: Stuff): Promise<ModerationNode[]> {
  const out: ModerationNode[] = [];
  for (const g of await grantsOf(actor)) out.push(...(await reachOf(g)));
  return out;
}

/**
 * Does this row answer the entry it refers to? An act does, and a
 * resolution. ⚠ A RELEASE answers nothing: it is about the held line, not the
 * flag — the flag stays open until a seat dismisses it or marks it a false
 * positive.
 */
function answers(row: ModerationEvent): boolean {
  return row.kind === 'act' || (row.kind === 'resolve' && row.resolution !== 'release');
}

/** The entries an act or a resolution has answered ({@link answers}), of these. */
async function answeredOf(ns: readonly number[]): Promise<Set<number>> {
  if (ns.length === 0) return new Set();
  const rows = await ModerationEvent.find<ModerationEvent>({
    kind: { $in: ['act', 'resolve'] },
    refers: { $in: [...ns] },
  });
  return new Set(
    rows
      .filter(answers)
      .map((r) => r.refers)
      .filter((n): n is number => typeof n === 'number'),
  );
}

/** An automod check, as the queue names the one that filed a flag on a home. */
const CHECK_WORDS: Readonly<Record<string, string>> = {
  [SCREENING_CHECK]: 'the host filter',
};

/**
 * One queue row, in a seat's words — never naming who filed a report.
 * ⭐ A flag on a home (screening, D13) landed nowhere anyone speaks: it is
 * about *a home (Wren's)*, and filed by its check (*the host filter*).
 */
async function queueRowOf(row: ModerationEvent, open: boolean): Promise<QueueRow> {
  const node = new ModerationNode(row.node ?? 'realm');
  const name = await nameOf(row.playerId);
  const where = await whereOf(node);
  const check = automodCheckOf(row.seat);
  const home = node.isHome();
  return {
    entry: row.n,
    at: row.at,
    kind: row.kind as QueueRow['kind'],
    about: home ? `a home (${name}'s)` : name,
    where,
    whence: home && check !== null ? (CHECK_WORDS[check] ?? seatWords(row.seat)) : `in ${where}`,
    rule: row.rule,
    note: row.note,
    open,
    held: row.held?.commandText ?? null,
    evidence: (row.evidence ?? []).map((e) => ({ at: e.at, topic: e.topic, body: e.body })),
  };
}

/**
 * ⭐ The queue (D14): the reports and flags inside the acting
 * seat's reach that no act (`--report <#>`) and no resolution has answered
 * — or, by number, one entry in reach, answered or not.
 */
async function queueImpl(opts: { entry?: number }): Promise<QueueRow[] | Refusal> {
  const actor = requireActingPerson('queue');
  requireRecord('queue');
  const reaches = await reachesOf(actor);
  if (reaches.length === 0) return new Refusal('moderation-not-seated', { act: 'answer reports about' });
  const inReach = (row: ModerationEvent): boolean => reaches.some((r) => r.covers(nodeOf(row)));
  if (opts.entry !== undefined) {
    const row = await entryRow(opts.entry);
    if (row === null || !QUEUED.has(row.kind) || !inReach(row)) {
      return new Refusal('moderation-no-such-entry', { entry: opts.entry });
    }
    const answered = await answeredOf([row.n]);
    return [await queueRowOf(row, !answered.has(row.n))];
  }
  await TrackedApi.ready(ModerationLogic.OPEN);
  const open = new Set<number>();
  for (const r of reaches) for (const n of TrackedApi.members(ModerationLogic.OPEN, r.key())) open.add(n);
  if (open.size === 0) return [];
  const rows = await ModerationEvent.find<ModerationEvent>({ n: { $in: [...open] } }, { sort: { at: -1 }, limit: PAGE_SIZE });
  return Promise.all(rows.map((r) => queueRowOf(r, true)));
}

/**
 * Close a report or a flag without an act — appended, never an edit:
 * dismissed, a false positive, or (an automod flood flag) its held line
 * released and run again as its speaker. The seat must reach where it
 * landed.
 */
async function resolveImpl(entry: number, how: Resolution): Promise<ResolveAnswer> {
  const actor = requireActingPerson('resolve');
  requireRecord('resolve');
  const row = await entryRow(entry);
  if (row === null || (row.kind !== 'report' && row.kind !== 'flag')) {
    return new Refusal('moderation-no-such-entry', { entry });
  }
  // Only automod's flood flag holds a line to release.
  if (how === 'release') {
    if (!row.held?.commandText) return new Refusal('moderation-nothing-held', { entry });
    // A held line runs again once.
    const earlier = await ModerationEvent.find<ModerationEvent>({ kind: 'resolve', refers: entry, resolution: 'release' });
    if (earlier[0]) return new Refusal('moderation-already-released', { entry, release: earlier[0].n });
  }
  if ((await answeredOf([entry])).has(entry)) return new Refusal('moderation-no-such-entry', { entry });
  const node = new ModerationNode(row.node ?? 'realm');
  const grants = await grantsOf(actor);
  if (grants.length === 0) return new Refusal('moderation-not-seated', { act: 'answer reports about' });
  let seat: ModerationGrant | null = null;
  for (const g of grants) {
    if ((await reachOf(g)).some((r) => r.covers(node))) {
      seat = g;
      break;
    }
  }
  if (seat === null) return new Refusal('moderation-out-of-reach', { act: 'answer reports', where: await whereOf(node) });
  const done = await append({
    kind: 'resolve',
    refers: entry,
    resolution: how,
    subjectKey: row.subjectKey,
    node: row.node,
    seat: { organization: seat.organization, position: seat.position, label: seat.label },
    actorPlayerId: actorIdOf(actor),
  });
  // A dismissal, a false positive, a release: the resolution stands at once (standing D14).
  await reportResolved(actor, done, seat.organization, true);
  // A released line runs again as its speaker — if they are in the world.
  const rerun = how === 'release' ? await rerunHeld(row) : false;
  return { ok: true, entry: done.n, refers: entry, resolution: how, ...(how === 'release' ? { rerun } : {}) };
}

/**
 * ⭐ The way in by report (`--report <#>`): the person the report is about,
 * the line it names and the node it landed at become the act's, and the
 * act refers to the report (which leaves the queue). A node's mode takes
 * only the node — never a person.
 */
async function withReport(
  request: ActRequest,
  person: boolean,
): Promise<{ request: ActRequest; reportNode: ModerationNode | null } | Refusal> {
  if (request.report === undefined) return { request, reportNode: null };
  const row = await entryRow(request.report);
  if (row === null || (row.kind !== 'report' && row.kind !== 'flag')) {
    return new Refusal('moderation-no-such-entry', { entry: request.report });
  }
  const named = request.subject !== undefined || (request.who !== undefined && request.who.trim() !== '');
  const subject: ModerationSubject | null =
    person && !named && row.subjectKey
      ? { key: row.subjectKey, playerId: row.playerId, name: await nameOf(row.playerId) }
      : null;
  const line = request.line ?? (row.line?.commandId ? { commandId: row.line.commandId } : null);
  return {
    request: {
      ...request,
      ...(subject !== null ? { subject } : {}),
      ...(line !== null ? { line } : {}),
      refers: request.refers ?? row.n,
    },
    reportNode: row.node ? new ModerationNode(row.node) : null,
  };
}

/* ─────────────────────────── the relay (W8, D10) ──────────────────── */

/** An unlinked chatter the relay has heard, by login — else nobody (W8). */
function heardChatter(typed: string, service: 'twitch' | 'kick', login: string): ModerationSubject | Refusal {
  const id = registry().chatterId(`${service}:${login}`);
  if (id === null) return new Refusal('moderation-no-such-person', { name: typed });
  return { key: `${service}:${id}`, playerId: null, name: typed };
}

/**
 * ⭐ The relay's intake, for a speaker with no body (D2, D10): the host's
 * filter → the acts in force on the chatter that cover the relay chat → the
 * chat's mode → automod. Every byte a chatter sends is typed, so an
 * emote-only hold refuses it too. The chatter is warmed the first time
 * they speak, and an unlinked chatter's login is remembered so a seat can
 * name them (`mod mute twitch:<login>`).
 */
async function admitExternalImpl(ask: ExternalAsk): Promise<Refusal | null> {
  // Heard first — a chatter whose line the filter refuses is the one a
  // seat most wants to name.
  if (!ask.subjectKey.startsWith('account:') && ask.login !== '') {
    registry().noteChatter(`${ask.service}:${ask.login.toLowerCase()}`, ask.externalId);
  }
  const filtered = hostFilterRefusalImpl(ask.text);
  const subject: ModerationSubject = { key: ask.subjectKey, playerId: null, name: ask.display };
  const node = new ModerationNode(ask.node);
  if (filtered !== null) {
    automodRefusalImpl(subject, node.key(), { text: null, accountCreatedAt: null, filtered: true });
    return filtered;
  }
  if (registry().sanctionsOf(ask.subjectKey) === null) await warmImpl(ask.subjectKey);
  const at = now();
  for (const sanction of activeOf(ask.subjectKey)) {
    if (!sanction.covers(node)) continue;
    const where = sanction.node().equals(node) ? ask.where : sanction.node().label();
    const act = sanction.act();
    if (act === 'mute' || act === 'emote-only') return sanction.noticeFor(at, where);
    if (act === 'ban' && sanction.node().kind() !== 'place') return sanction.noticeFor(at, where);
  }
  const mode = modeRefusalImpl(ask.subjectKey, node.key(), true, ask.where);
  if (mode !== null) return mode;
  return automodRefusalImpl(subject, node.key(), { text: ask.text, accountCreatedAt: null, where: ask.where });
}

/**
 * ⭐ Relayed lines the platform removed (D10): replaced with *removed by a
 * moderator* in every owner's stored copy. The live side is the relay's
 * (D24): `StreamRelay.retractRelayed` rewrites its history ring, tells the
 * tuned players' screens and emits `Events.RelayRetracted` for the owning
 * channel's overlays — the mirror of `deliver`.
 */
async function retractRelayedImpl(relayIds: readonly string[]): Promise<number> {
  const ids = [...new Set(relayIds.filter((id) => id !== ''))];
  if (ids.length === 0) return 0;
  const body = Mml.em('removed by a moderator').toString();
  return (await RecordApi.retract({ relayIds: ids }, body)).count;
}

/** What entering an act on Twitch takes — never leaves this module (it holds a token). */
interface TwitchPlan {
  channel: string;
  broadcasterId: string;
  moderatorId: string;
  targetId: string;
  token: string;
}

/** The Twitch user id a subject answers to: a relayed chatter's own, or a linked account's. */
async function twitchIdOf(subject: ModerationSubject | null): Promise<string | null> {
  if (subject === null) return null;
  if (subject.key.startsWith('twitch:')) return subject.key.slice('twitch:'.length);
  const userId = userIdOf(subject.key);
  if (userId === null || !PersistApi.isConnected()) return null;
  const [link] = await AccountLink.forUser(userId, 'twitch');
  return link?.externalId || null;
}

/**
 * The acting seat's own Twitch link, or null. Read from the STORE, never
 * the body's copy: a body keeps the `User` it entered with, and a Twitch
 * account linked since (a reauth, a sign-in that linked it) must count at
 * once — found by the W10 drive. A link names its account, so the store's
 * answer is always current.
 */
async function twitchProfileOf(actor: Stuff): Promise<AccountLink | null> {
  if (!PlayerApi.isAvatarStuff(actor) || !PersistApi.isConnected()) return null;
  const userId = actor.getUser()?._id;
  if (!userId) return null;
  return (await AccountLink.forUser(String(userId), 'twitch'))[0] ?? null;
}

/**
 * The Twitch channel an act concerns: the relay chat it holds in, else the
 * featured program's Twitch channel (the owner's) — or null.
 */
async function twitchChannelOf(node: ModerationNode): Promise<{ id: string; login: string | null } | null> {
  const key = node.key();
  let login: string | null = null;
  if (key.startsWith('relay:twitch:')) {
    const id = key.slice('relay:twitch:'.length);
    return id === '' ? null : { id, login: null };
  }
  const show = await StreamApi.frontListing(undefined, 'twitch');
  login = show?.feeds.twitch?.trim().toLowerCase() ?? null;
  if (!login) return null;
  const found = await StreamApi.resolveTarget({ form: 'handle', platform: 'twitch', identifier: login });
  return found.ok ? { id: found.target.key, login: found.target.handle } : null;
}

/**
 * ⭐ Whether *also on Twitch* stands for this act (D10): a mute or ban of
 * someone with a Twitch id, by a seat whose OWN linked Twitch account
 * moderates the channel — asked of Helix with that seat's own token, and
 * remembered `moderation.twitch.modCacheS`. Twitch decides: when it will
 * not say (the scope was never granted, an error), nothing is offered.
 *
 * @nothing it does not stand — the act lands in the game only; the caller
 * that was asked for it (`--twitch`) refuses with its reason row.
 */
async function twitchPlan(
  actor: Stuff,
  act: ModerationAct,
  subject: ModerationSubject | null,
  node: ModerationNode,
): Promise<TwitchPlan | null> {
  if (act !== 'mute' && act !== 'ban') return null;
  const targetId = await twitchIdOf(subject);
  if (targetId === null) return null;
  const profile = await twitchProfileOf(actor);
  if (profile === null || !profile.externalId) return null;
  const channel = await twitchChannelOf(node);
  if (channel === null) return null;
  let token: string;
  try {
    token = await TwitchClient.get().tokenFor(profile);
  } catch (err) {
    // @quiet a seat whose Twitch grant cannot be refreshed is not offered
    // the call; the act still lands in the game.
    console.warn('[moderation] also on Twitch: no usable token', err);
    return null;
  }
  const cacheKey = `${profile.externalId}|${channel.id}`;
  const maxAge = Number(settingOr(AppSettingKeys.moderationTwitchModCacheS, '300')) * SECOND;
  let mod = registry().twitchMod(cacheKey, now(), Number.isFinite(maxAge) ? maxAge : 300 * SECOND);
  if (mod === undefined) {
    const said = await TwitchClient.get().moderates(
      profile.externalId,
      { id: channel.id, ...(channel.login ? { login: channel.login } : {}) },
      token,
    );
    if (said === null) return null;
    mod = said;
    registry().noteTwitchMod(cacheKey, mod, now());
  }
  if (mod === false) return null;
  return {
    channel: mod || channel.login || channel.id,
    broadcasterId: channel.id,
    moderatorId: profile.externalId,
    targetId,
    token,
  };
}

/** See {@link ModerationApi.twitchOffer}: every check `act` makes, then the plan. */
async function twitchOfferImpl(asked: ActRequest): Promise<TwitchOffer | null> {
  const actor = requireActingPerson('twitchOffer');
  if (asked.everyone === true || (asked.act !== 'mute' && asked.act !== 'ban')) return null;
  const expanded = await withReport(asked, true);
  if (expanded instanceof Refusal) return null;
  const { request, reportNode } = expanded;
  const level: BanLevel | null = request.act === 'ban' ? (request.level ?? 'character') : null;
  const aimed = await aimOf(request);
  if (aimed instanceof Refusal || aimed.subject === null) return null;
  const node =
    level === 'account' || level === 'network'
      ? new ModerationNode('realm')
      : await nodeOfRequest(request, actor, aimed.lineNode ?? reportNode);
  if (node instanceof Refusal) return null;
  if ((await coveringGrant(actor, request.act, level, node)) instanceof Refusal) return null;
  const plan = await twitchPlan(actor, request.act, aimed.subject, node);
  if (plan === null) return null;
  const span = request.duration ? parseDurationImpl(request.duration) : defaultSpan(request.act, level);
  return { channel: plan.channel, as: request.act === 'ban' && span === 'permanent' ? 'ban' : 'timeout' };
}

/**
 * The hot-reloadable moderation logic: the record's one writer, the
 * holds-and-sentences rule, the grant-and-reach check, the three reads and
 * the subject resolver. Reached only through `ModerationApi`.
 *
 * @internal
 */
export class ModerationLogic extends ApiLogic {
  /**
   * ⭐ **The open queue** (sweep-2): the number of every report and flag
   * nothing has answered, under each node that covers where it landed. Kept current
   * by the record's one writer: a report or a flag opens one, and the act or
   * the resolution that refers to it closes it, once and for good. The record
   * outlives the nightly wipe, so nothing else moves it.
   */
  static readonly OPEN: TrackedDeclaration<number> = {
    name: 'moderation.open',
    storage: 'index',
    feed: { kind: 'written' },
    lifetime: 'relation',
    rebuild: async () => {
      const rows = await ModerationEvent.find<ModerationEvent>({ kind: { $in: [...QUEUED] } });
      const answered = await answeredOf(rows.map((r) => r.n));
      return rows.filter((r) => !answered.has(r.n)).map((r) => ({ member: r.n, keys: nodeOf(r).coveredBy() }));
    },
    readers: SecurityPolicies.FromModule('/platform/idea/api/ModerationLogic#ModerationLogic'),
    writers: SecurityPolicies.FromModule('/platform/idea/api/ModerationLogic#ModerationLogic'),
  };

  /** See {@link ModerationApi.act}. */
  @CallSecurity(ModerationApiCallers)
  public act(request: ActRequest): Promise<ActAnswer> {
    return actImpl(request);
  }

  /** See {@link ModerationApi.amend}. */
  @CallSecurity(ModerationApiCallers)
  public amend(entry: number, change: AmendChange): Promise<ActAnswer> {
    return amendImpl(entry, change);
  }

  /** See {@link ModerationApi.history}. */
  @CallSecurity(ModerationApiCallers)
  public history(view: HistoryView, page: number, before?: number): Promise<LogRow[]> {
    return historyImpl(view, page, before);
  }

  /** See {@link ModerationApi.report}. */
  @CallSecurity(ModerationApiCallers)
  public report(request: FileRequest): Promise<FileAnswer> {
    return reportImpl(request);
  }

  /** See {@link ModerationApi.reaches}. */
  @CallSecurity(ModerationApiCallers)
  public async reaches(nodeKey: string): Promise<boolean> {
    const node = new ModerationNode(nodeKey);
    return (await reachesOf(requireActingPerson('reaches'))).some((r) => r.covers(node));
  }

  /** See {@link ModerationApi.queue}. */
  @CallSecurity(ModerationApiCallers)
  public queue(opts: { entry?: number }): Promise<QueueRow[] | Refusal> {
    return queueImpl(opts);
  }

  /** See {@link ModerationApi.resolve}. */
  @CallSecurity(ModerationApiCallers)
  public resolve(entry: number, how: Resolution): Promise<ResolveAnswer> {
    return resolveImpl(entry, how);
  }

  /** See {@link ModerationApi.conduct}. */
  @CallSecurity(ModerationApiCallers)
  public conduct(): Promise<ConductCode | null> {
    return conductImpl();
  }

  /** See {@link ModerationApi.resolveSubject}. */
  @CallSecurity(ModerationApiCallers)
  public resolveSubject(words: string): Promise<ModerationSubject | Refusal> {
    return listSubjectNamedImpl(words);
  }

  /** See {@link ModerationApi.subjectOfLine}. */
  @CallSecurity(ModerationApiCallers)
  public subjectOfLine(commandId: string): ModerationSubject | Refusal {
    return listSubjectOfLineImpl(commandId);
  }

  /** See {@link ModerationApi.warm}. */
  @CallSecurity(ModerationApiCallers)
  public warm(subjectKey: string): Promise<void> {
    return warmImpl(subjectKey);
  }

  /** See {@link ModerationApi.activeSanctions}. */
  @CallSecurity(ModerationApiCallers)
  public activeSanctions(subjectKey: string): readonly Sanction[] {
    const at = now();
    return (registry().sanctionsOf(subjectKey, at) ?? []).filter((s) => s.isActiveAt(at));
  }

  /** See {@link ModerationApi.modeRefusal}. */
  @CallSecurity(ModerationApiCallers)
  public modeRefusal(subjectKey: string, nodeKey: string, typed: boolean, where?: string): Refusal | null {
    return modeRefusalImpl(subjectKey, nodeKey, typed, where);
  }

  /** See {@link ModerationApi.evidence}. */
  @CallSecurity(ModerationApiCallers)
  public evidence(request: ActRequest): Promise<BanEvidence | Refusal> {
    return evidenceImpl(request);
  }

  /** See {@link ModerationApi.entryRefusal}. */
  @CallSecurity(ModerationApiCallers)
  public entryRefusal(subjectKey: string, playerId: string | null): Promise<Refusal | null> {
    return entryRefusalImpl(subjectKey, playerId);
  }

  /** See {@link ModerationApi.moderates}. */
  @CallSecurity(ModerationApiCallers)
  public moderates(bodyId: string): Promise<boolean> {
    return moderatesImpl(bodyId);
  }

  /** See {@link ModerationApi.enforcePlaceBan}. */
  @CallSecurity(ModerationApiCallers)
  public enforcePlaceBan(bodyId: string): Promise<void> {
    return enforcePlaceBanImpl(bodyId);
  }

  /** See {@link ModerationApi.noteAddress}. */
  @CallSecurity(ModerationApiCallers)
  public noteAddress(userId: string, when: 'signup' | 'signin', address: string | undefined): Promise<void> {
    return noteAddressImpl(userId, when, address);
  }

  /** See {@link ModerationApi.signupRefusal}. */
  @CallSecurity(ModerationApiCallers)
  public signupRefusal(address: string | undefined): Promise<Refusal | null> {
    return signupRefusalImpl(address);
  }

  /** See {@link ModerationApi.holdFacts}. */
  @CallSecurity(ModerationApiCallers)
  public holdFacts(entry: number, opts: { evidence?: boolean }): Promise<HoldFacts | Refusal> {
    return holdFactsImpl(entry, opts);
  }

  /**
   * See {@link ModerationApi.finalityOf} — when a resolution under a hold is
   * final (the Standing Act B.1, bound).
   */
  @CallSecurity(ModerationApiCallers)
  @law(LawClause.PledgedUntilFinal)
  public finalityOf(entries: readonly number[]): Promise<Record<number, Finality>> {
    return finalityOfImpl(entries);
  }

  /** See {@link ModerationApi.howStoodOf}. */
  @CallSecurity(ModerationApiCallers)
  public howStoodOf(entries: readonly number[]): Promise<Record<number, HowStood>> {
    requireRecord('howStoodOf');
    return howStoodImpl(entries);
  }

  /** See {@link ModerationApi.enterCourt}. */
  @CallSecurity(ModerationApiCallers)
  public enterCourt(entry: number, outcome: CourtEntry): Promise<CourtEntered> {
    return enterCourtImpl(entry, outcome);
  }

  /** See {@link ModerationApi.parseDuration}. */
  @CallSecurity(ModerationApiCallers)
  public parseDuration(text: string): number | 'permanent' | null {
    return parseDurationImpl(text);
  }

  /** See {@link ModerationApi.now}. */
  @CallSecurity(ModerationApiCallers)
  public now(): number {
    return now();
  }

  /** See {@link ModerationApi.setClockOffsetForTest}. */
  @CallSecurity(ModerationApiCallers)
  public setClockOffset(ms: number): Promise<{ persisted: boolean }> {
    return setClockOffsetImpl(ms);
  }

  /** See {@link ModerationApi.hostFilterRefusal}. */
  @CallSecurity(ModerationApiCallers)
  public hostFilterRefusal(text: string): Refusal | null {
    return hostFilterRefusalImpl(text);
  }

  /** See {@link ModerationApi.inspecting}. */
  @CallSecurity(ModerationApiCallers)
  public inspecting(homeKey: string): Promise<boolean> {
    return inspectingImpl(homeKey);
  }

  /** See {@link ModerationApi.flagHomeWrite}. */
  @CallSecurity(ModerationApiCallers)
  public flagHomeWrite(homeKey: string): Promise<void> {
    return flagHomeWriteImpl(homeKey);
  }

  /** See {@link ModerationApi.automodRefusal}. */
  @CallSecurity(ModerationApiCallers)
  public automodRefusal(nodeKey: string, subject: ModerationSubject, ask: AutomodAsk): Refusal | null {
    return automodRefusalImpl(subject, nodeKey, ask);
  }

  /** See {@link ModerationApi.tune}. */
  @CallSecurity(ModerationApiCallers)
  public tune(key: string, value: string): Promise<TuneAnswer> {
    return tuneImpl(key, value);
  }

  /** See {@link ModerationApi.twitchOffer}. */
  @CallSecurity(ModerationApiCallers)
  public twitchOffer(request: ActRequest): Promise<TwitchOffer | null> {
    return twitchOfferImpl(request);
  }

  /** See {@link ModerationApi.admitExternal}. */
  @CallSecurity(ModerationApiCallers)
  public admitExternal(ask: ExternalAsk): Promise<Refusal | null> {
    return admitExternalImpl(ask);
  }

  /** See {@link ModerationApi.retractRelayed}. */
  @CallSecurity(ModerationApiCallers)
  public retractRelayed(relayIds: readonly string[]): Promise<number> {
    return retractRelayedImpl(relayIds);
  }
}
