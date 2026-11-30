// ModerationLogic — the hot-reloadable logic singleton behind ModerationApi.
// (Doc comment on the class below so @internal lands on the reflection.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import type { Stuff } from '../../../lib/stuff/Stuff';
import { Refusal } from '../../../lib/errors';
import { StuffApi } from '../../../api/stuff';
import { MixinApi } from '../../../api/mixin';
import { PlayerApi } from '../../../api/player';
import { PersistApi } from '../../../api/persist';
import { AppApi } from '../../../api/app';
import { CompactApi } from '../../../api/compact';
import { ParcelApi } from '../../../api/parcel';
import { DocumentApi } from '../../../api/document';
import { ExecutionContextApi } from '../../../api/execution-context';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import ModerationEvent, {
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
import { User } from '../../../lib/identity/User';
import { TwitchProfile } from '../../../lib/identity/TwitchProfile';
import { KickProfile } from '../../../lib/identity/KickProfile';
import ModerationRegistry from '../ModerationRegistry';
import type {
  ActAnswer,
  ActRequest,
  AmendChange,
  ConductCode,
  ConductRule,
  HistoryView,
  LogRow,
} from '../../../api/moderation';

const ModerationApiCallers = SecurityPolicies.FromModule('/api/moderation#ModerationApi');

const REGISTRY_PATH = '/platform/idea/ModerationRegistry';

/** Rows a history page holds. */
const PAGE_SIZE = 50;

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;

/** The fallbacks when a setting is unseeded or unreadable (the shipped values). */
const FALLBACK = {
  realmOrganization: '/compact/constabulary',
  conductPath: '/platform/conduct/current',
  holdBackstop: 14 * DAY,
  sentenceOver: DAY,
  citeWindow: 10 * MINUTE,
  defaultMute: 10 * MINUTE,
  defaultBan: DAY,
  defaultNetwork: 7 * DAY,
} as const;

/* ─────────────────────────── the registry, the clock ──────────────── */

function registry(): ModerationRegistry {
  return StuffApi.singletonSync(REGISTRY_PATH, () => new ModerationRegistry());
}

/** ⭐ The moderation clock: real time, plus the test world's offset (zero in play). */
function now(): number {
  return Date.now() + registry().getClockOffset();
}

/* ─────────────────────────── settings ─────────────────────────────── */

function settingOr(key: string, fallback: string): string {
  try {
    const v = AppApi.setting(key);
    return v !== undefined && v !== null && String(v).trim() !== '' ? String(v).trim() : fallback;
  } catch {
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
  const actor = ExecutionContextApi.getActor() as Stuff | null;
  if (actor === null || typeof (actor as { getTemplatePath?: unknown }).getTemplatePath !== 'function') {
    throw new Error(`ModerationApi.${what}: nobody is acting`);
  }
  return actor;
}

/** The character id (a player's) or identity path recorded as `actorPlayerId`. */
function actorIdOf(actor: Stuff): string {
  if (PlayerApi.isAvatarStuff(actor)) return actor.getPlayerId();
  return actor.getIdentityPath() ?? actor.getTemplatePath() ?? '';
}

/** The moderation subject key of a live body: its account, else its guest principal. */
function subjectKeyOfBody(body: Stuff): string | null {
  if (!PlayerApi.isAvatarStuff(body)) return null;
  const user = body.getUser();
  const userId = user ? String((user as { _id?: unknown })._id ?? '') : '';
  return userId !== '' ? `account:${userId}` : `guest:${body.getPlayerId()}`;
}

async function grantsOf(actor: Stuff): Promise<ModerationGrant[]> {
  if (!MixinApi.isEmployed(actor)) return [];
  return actor.moderationGrants();
}

/**
 * ⭐ A grant's reach (D5): the realm when its organization is the one the
 * setting names; else each extent the organization holds title over.
 */
async function reachOf(grant: ModerationGrant): Promise<ModerationNode[]> {
  const realm = settingOr(AppSettingKeys.moderationRealmOrganization, FALLBACK.realmOrganization);
  if (grant.organization === realm) return [new ModerationNode('realm')];
  const extents = await ParcelApi.extentsHeldBy(async (owner) =>
    owner.kind === 'organization' && owner.templatePath === grant.organization,
  );
  return extents.map((e) => new ModerationNode(`place:${e}`));
}

/** The grant an act needs: `emote-only` is a mute; `slow` is the automod's. */
function grantedAs(act: ModerationAct): GrantableAct | null {
  switch (act) {
    case 'emote-only':
      return 'mute';
    case 'slow':
      return null;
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
    if (needed === null || !g.acts.includes(needed)) continue;
    if (act === 'ban' && level !== null && !g.levels.includes(level)) continue;
    for (const r of await reachOf(g)) {
      if (r.covers(node)) return g;
    }
  }
  return new Refusal('moderation-out-of-reach', { act, where: node.label() });
}

/** ⭐ The pool-of-one judiciary (Art. XI), asked in ONE place — the Court build replaces it. */
async function mayJudge(actor: Stuff): Promise<boolean> {
  return CompactApi.isFounder(actor);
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
  await row.save();
  return row;
}

async function entryRow(n: number): Promise<ModerationEvent | null> {
  const rows = await ModerationEvent.find<ModerationEvent>({ n });
  return rows[0] ?? null;
}

/** Fold act rows with the amendments that refer to them. */
async function foldActs(acts: readonly ModerationEvent[]): Promise<Sanction[]> {
  if (acts.length === 0) return [];
  const amendments = await ModerationEvent.find<ModerationEvent>({
    kind: 'amend',
    refers: { $in: acts.map((a) => a.n) },
  });
  return acts.map((a) => new Sanction(a, amendments));
}

/** ⭐ Load a subject's acts from the record into the cache (D3). */
async function warmImpl(subjectKey: string): Promise<void> {
  if (!PersistApi.isConnected()) return;
  const acts = await ModerationEvent.find<ModerationEvent>({ subjectKey, kind: 'act' });
  registry().setSanctions(subjectKey, await foldActs(acts));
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

async function ruleRefusal(rule: number | null | undefined): Promise<Refusal | null> {
  if (rule === null || rule === undefined) return null;
  const code = await conductImpl();
  const found = code?.rules.find((r) => r.number === rule && r.retired !== true);
  return found ? null : new Refusal('moderation-no-such-rule', { rule });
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
  return 0;
}

/** Rewrite a subject's cache after its record changed. */
async function refreshSubject(subjectKey: string | null): Promise<void> {
  if (subjectKey) await warmImpl(subjectKey);
}

/**
 * ⭐ Record an act (W0: the record only — nothing is enforced yet). The
 * actor is who is acting; the seat is the first grant that lists the act
 * and reaches the node.
 */
async function actImpl(request: ActRequest): Promise<ActAnswer> {
  const actor = requireActingPerson('act');
  requireRecord('act');
  const act = request.act;
  const level: BanLevel | null = act === 'ban' ? (request.level ?? 'character') : null;
  // An account or network ban is realm-wide by what it is.
  const node =
    level === 'account' || level === 'network'
      ? new ModerationNode('realm')
      : new ModerationNode(request.node);
  const once = act === 'delete' || act === 'eject';
  if (!once && request.subject === undefined) {
    throw new Error(`ModerationApi.act: a ${act} names nobody`);
  }
  const grant = await coveringGrant(actor, act, level, node);
  if (grant instanceof Refusal) return grant;
  const noRule = await ruleRefusal(request.rule);
  if (noRule) return noRule;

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

  const seat: ModerationSeatRef = {
    organization: grant.organization,
    position: grant.position,
    label: grant.label,
  };
  const subject = request.subject ?? null;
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
    note: request.note ?? null,
    line: request.line ?? null,
    refers: request.refers ?? null,
  });
  await refreshSubject(subject?.key ?? null);
  const sanction = new Sanction(row);
  return {
    ok: true,
    entry: row.n,
    act,
    class: classed.class,
    until: classed.until,
    clamped: classed.clamped,
    seat: grant.label,
    node: node.key(),
    publicLine: sanction.publicLine(),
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
  if (row === null || row.kind !== 'act' || row.act === null) {
    return new Refusal('moderation-no-such-entry', { entry });
  }
  const node = new ModerationNode(row.node ?? 'realm');
  const grant = await coveringGrant(actor, row.act, row.level, node);
  if (grant instanceof Refusal) return grant;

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
  let clamped = false;
  if (change.until !== undefined) {
    const judge = await mayJudge(actor);
    if (change.until === null && !judge) {
      return new Refusal('moderation-needs-judge', { what: 'a permanent act' });
    }
    let until = change.until;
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
  await refreshSubject(row.subjectKey);
  const folded = new Sanction(row, [amendRow]);
  return {
    ok: true,
    entry: amendRow.n,
    act: row.act,
    class: folded.classOf(),
    until: folded.until(),
    clamped,
    seat: grant.label,
    node: node.key(),
    publicLine: folded.publicLine(),
  };
}

/* ─────────────────────────── history ──────────────────────────────── */

/**
 * ⭐ The projection every read goes through: seat, rule, node, act and
 * duration — and NEVER `subjectKey`, `playerId`, `actorPlayerId`, `note`,
 * `evidence` or an address. A view that may show more (none, today) adds
 * it explicitly.
 */
function logRowOf(sanction: Sanction): LogRow {
  return {
    entry: sanction.entry(),
    at: sanction.at(),
    act: sanction.act(),
    seat: sanction.seatLabel(),
    rule: sanction.rule(),
    node: sanction.node().label(),
    until: sanction.until(),
    class: sanction.classOf(),
    lifted: sanction.isLifted(),
    line: sanction.publicLine(),
  };
}

async function historyImpl(view: HistoryView, page: number): Promise<LogRow[]> {
  if (!PersistApi.isConnected()) return [];
  const skip = Math.max(0, Math.trunc(page)) * PAGE_SIZE;
  const opts = { sort: { at: -1 as const }, limit: PAGE_SIZE, skip };
  if (view === 'public') {
    const acts = await ModerationEvent.find<ModerationEvent>({ kind: 'act' }, opts);
    return (await foldActs(acts)).map(logRowOf);
  }
  const actor = requireActingPerson('history');
  if (view === 'mine') {
    const key = subjectKeyOfBody(actor);
    if (key === null) return [];
    const acts = await ModerationEvent.find<ModerationEvent>({ subjectKey: key, kind: 'act' }, opts);
    return (await foldActs(acts)).map(logRowOf);
  }
  // `reach`: every act whose node a grant of the actor's covers.
  const reaches: ModerationNode[] = [];
  for (const g of await grantsOf(actor)) reaches.push(...(await reachOf(g)));
  if (reaches.length === 0) return [];
  const acts = await ModerationEvent.find<ModerationEvent>({ kind: 'act' }, { sort: { at: -1 } });
  const inReach = acts.filter((a) => {
    const node = new ModerationNode(a.node ?? 'realm');
    return reaches.some((r) => r.covers(node));
  });
  return (await foldActs(inReach.slice(skip, skip + PAGE_SIZE))).map(logRowOf);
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
    const service = external[1]!.toLowerCase();
    const login = external[2]!.toLowerCase();
    if (!PersistApi.isConnected()) return new Refusal('moderation-no-such-person', { name: typed });
    const profiles =
      service === 'twitch'
        ? await TwitchProfile.find<TwitchProfile>({ login })
        : await KickProfile.find<KickProfile>({ slug: login });
    const profileId = profiles[0] ? String((profiles[0] as { _id?: unknown })._id ?? '') : '';
    if (profileId === '') return new Refusal('moderation-no-such-person', { name: typed });
    const users = await User.find<User>(
      service === 'twitch' ? { twitchProfileId: profileId } : { kickProfileId: profileId },
    );
    const user = users[0];
    const userId = user ? String((user as { _id?: unknown })._id ?? '') : '';
    if (!user || userId === '') return new Refusal('moderation-no-such-person', { name: typed });
    return {
      key: `account:${userId}`,
      playerId: user.compactPlayerId ?? user.playerIds[0] ?? null,
      name: typed,
    };
  }
  const body = PlayerApi.findAvatarByName(typed);
  if (!body) return new Refusal('moderation-no-such-person', { name: typed });
  const key = subjectKeyOfBody(body);
  if (key === null) return new Refusal('moderation-no-such-person', { name: typed });
  return { key, playerId: body.getPlayerId(), name: typed };
}

/**
 * The hot-reloadable moderation logic: the record's one writer, the
 * holds-and-sentences rule, the grant-and-reach check, the three reads and
 * the subject resolver. Reached only through `ModerationApi`.
 *
 * @internal
 */
export class ModerationLogic extends ApiLogic {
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
  public history(view: HistoryView, page: number): Promise<LogRow[]> {
    return historyImpl(view, page);
  }

  /** See {@link ModerationApi.conduct}. */
  @CallSecurity(ModerationApiCallers)
  public conduct(): Promise<ConductCode | null> {
    return conductImpl();
  }

  /** See {@link ModerationApi.resolveSubject}. */
  @CallSecurity(ModerationApiCallers)
  public resolveSubject(words: string): Promise<ModerationSubject | Refusal> {
    return resolveSubjectImpl(words);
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
    return (registry().sanctionsOf(subjectKey) ?? []).filter((s) => s.isActiveAt(at));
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
  public setClockOffset(ms: number): void {
    registry().setClockOffset(ms);
  }
}
