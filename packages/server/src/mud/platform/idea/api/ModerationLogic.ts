// ModerationLogic — the hot-reloadable logic singleton behind ModerationApi.
// (Doc comment on the class below so @internal lands on the reflection.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { Stuff } from '../../../lib/stuff/Stuff';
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
import { SecurityApi } from '../../../api/security';
import { ReactionApi } from '../../../api/reaction';
import { ChatApi } from '../../../api/chat';
import { MessageApi } from '../../../api/message';
import { CommandApi } from '../../../api/command';
import { RecordApi } from '../../../api/record';
import { ConnectionApi } from '../../../api/connection';
import { EventApi } from '../../../api/event';
import { Events } from '../../../lib/events';
import { Mml } from '../../../api/mml';
import { Channel } from '../../../lib/social/Channel';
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
import { User } from '../../../lib/identity/User';
import { TwitchProfile } from '../../../lib/identity/TwitchProfile';
import { KickProfile } from '../../../lib/identity/KickProfile';
import AccountAddress, { type AccountAddressKind } from '../../../lib/moderation/AccountAddress';
import { PersistedRecord } from '../../../lib/persistence/PersistedRecord';
import ChronicleEntry from '../../../lib/chronicle/ChronicleEntry';
import { AVATAR_IDENTITY_PREFIX } from '../../../lib/character/Estate';
import { Mixins } from '../../../lib/mixin';
import { ContainmentApi } from '../../../api/containment';
import type { Container } from '../../../lib/spatial/Container';
import type { Containable } from '../../../lib/spatial/Containable';
import ModerationRegistry from '../ModerationRegistry';
import { Traversal } from '../../../lib/place/Traversal';
import type {
  ActAnswer,
  ActRequest,
  AmendChange,
  BanEvidence,
  ConductCode,
  FileAnswer,
  FileRequest,
  QueueRow,
  Resolution,
  ResolveAnswer,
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
  return MixinApi.isModerated(body) ? body.moderationSubject().key : null;
}

/**
 * ⭐ Who the acting person answers as (W5): a body, its own subject; at the
 * sign-in screen — a `Login`, which has no body — the account the session
 * signed in as. A guest's sign-in screen, and anything else, answers as
 * nobody.
 */
function subjectOfActor(actor: Stuff): ModerationSubject | null {
  if (MixinApi.isModerated(actor)) return actor.moderationSubject();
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

/**
 * ⭐ Load a subject's acts from the record into the cache (D3) — and, the
 * first time anyone is warmed, the node modes, which every speaker's
 * question reads.
 */
async function warmImpl(subjectKey: string): Promise<void> {
  if (!PersistApi.isConnected()) return;
  if (registry().nodeModes() === null) await loadModes();
  const acts = await ModerationEvent.find<ModerationEvent>({ subjectKey, kind: 'act' });
  registry().setSanctions(subjectKey, await foldActs(acts));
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

/** A persistent channel's node key — the id its posts carry as `meta.channelId`. */
function channelNodeOf(channel: Channel): ModerationNode {
  return new ModerationNode(`channel:${channel._id ?? channel.name}`);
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
  if (/^[^\s:]+$/.test(id)) return new ModerationNode(`channel:${id}`);
  const catalogue = await ChatApi.catalogue();
  for (const channel of await Channel.find<Channel>({})) {
    const subject = await catalogue.subjectFor(channel);
    if (subject?.getGroupRef() === id) return channelNodeOf(channel);
  }
  return null;
}

/**
 * ⭐ Words for a node, for the public log and the notice: a channel by its
 * name, a place by what it is called, else the node's own label.
 */
async function whereOf(node: ModerationNode): Promise<string> {
  if (node.kind() === 'channel' && PersistApi.isConnected()) {
    const channel = await Channel.findById<Channel>(node.target()).catch(() => null);
    if (channel) return channel.name;
  }
  if (node.kind() === 'place') {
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

/** Who an act is about: already resolved, a line's speaker, or a name as typed (D4). */
async function aimOf(request: ActRequest): Promise<Aimed | Refusal> {
  if (request.subject !== undefined) return { subject: request.subject, lineNode: null };
  const commandId = request.line?.commandId;
  if (commandId) {
    const info = ReactionApi.actInfo(commandId);
    const speaker = info ? StuffApi.findById(info.subjectId) : undefined;
    // An NPC's line names nobody moderation can act on: it has no account.
    if (!info || !speaker || !MixinApi.isModerated(speaker)) {
      return new Refusal('moderation-no-such-line', {});
    }
    return { subject: speaker.moderationSubject(), lineNode: await nodeOfScope(info.scope) };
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
    const channel = await ChatApi.resolveByName(request.channel);
    if (!channel) return new Refusal('no-such-name', { what: request.channel, noun: 'channel', offered: '' });
    return channelNodeOf(channel);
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
    // One live body names the account; its user names the rest.
    const first = PlayerApi.findAvatarByUserId(subjectKey.slice('account:'.length));
    if (!first) return out;
    for (const playerId of first.getUser()?.playerIds ?? [first.getPlayerId()]) {
      const body = PlayerApi.findAvatarByPlayerId(playerId);
      if (body) out.push(body);
    }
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
 * and how to appeal — worded by the same row that refuses their next line.
 */
async function noticeNow(sanction: Sanction, where: string): Promise<void> {
  if (!sanction.isActiveAt(now())) return;
  const bodies = liveBodiesOf(sanction.subjectKey());
  if (bodies.length === 0) return;
  const notice = sanction.noticeFor(now(), where);
  const worded = await CommandApi.wordReason(notice.reason, notice.facts);
  if (worded === null) return;
  for (const body of bodies) MessageApi.scene(body).topic(worded.topic).toSelf(worded.line).send();
}

/**
 * ⭐ Retract a line everywhere it was delivered (D13): every owner's stored
 * copy, every channel history ring, every connected surface, and — through
 * the event — every overlay. The line is REPLACED with *removed by a
 * moderator*, never silently removed: a reader can always tell that
 * something was taken out, and by whom (a moderator; the log says which
 * seat).
 */
async function retractLine(commandId: string): Promise<void> {
  const body = Mml.em('removed by a moderator').toString();
  await RecordApi.retract({ commandId }, body);
  (await ChatApi.catalogue()).retractLine(commandId, body);
  for (const interactive of ConnectionApi.getAllInteractives()) {
    interactive.sendEnvelope({ type: 'line-retracted', commandId, body });
  }
  EventApi.emit(Events.LineRetracted, { commandId, body });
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
  if (!MixinApi.isModerated(body)) return false;
  const subject = body.moderationSubject();
  return activeOf(subject.key).some(
    (s) => s.act() === 'ban' && s.node().kind() === 'place' && s.covers(node) && s.holdsCharacter(subject.playerId),
  );
}

/** A warmed subject's acts in force now. */
function activeOf(subjectKey: string): Sanction[] {
  const at = now();
  return (registry().sanctionsOf(subjectKey) ?? []).filter((s) => s.isActiveAt(at));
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
  if (!MixinApi.isContainable(body)) return null;
  const to = await wayOut(body, from);
  if (to === null) {
    console.warn(`ModerationLogic: nowhere outside ${from.key()} admits ${body.stuffId}; it stays`);
    return null;
  }
  MessageApi.scene(body).topic('act.move').toPeers(Mml.compose`${Mml.actor(body)} is shown out.`).send();
  ContainmentApi.move(body as Stuff & Containable, to);
  MessageApi.scene(body).topic('act.move').toPeers(Mml.compose`${Mml.actor(body)} arrives.`).send();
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
    (b) => act === 'eject' || (MixinApi.isModerated(b) && sanction.holdsCharacter(b.moderationSubject().playerId)),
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
      const channel = PersistApi.isConnected()
        ? await Channel.findById<Channel>(node.target()).catch(() => null)
        : null;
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
  if (!body || !MixinApi.isModerated(body)) return;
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
 * notice, no roster, only `appeal` (D8); a character's realm ban refuses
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
  const level: BanLevel = request.level ?? 'character';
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
  return evidenceFor(actor, aimed.subject);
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
async function actImpl(asked: ActRequest): Promise<ActAnswer> {
  const actor = requireActingPerson('act');
  requireRecord('act');
  if (asked.everyone === true || asked.act === 'slow') return modeActImpl(actor, asked);
  const expanded = await withReport(asked, true);
  if (expanded instanceof Refusal) return expanded;
  const { request, reportNode } = expanded;
  const act = request.act;
  const level: BanLevel | null = act === 'ban' ? (request.level ?? 'character') : null;
  // A delete acts on a line and on nothing else: by name it is refused.
  if (act === 'delete' && !request.line?.commandId) return new Refusal('moderation-delete-needs-line', {});
  const aimed = await aimOf(request);
  if (aimed instanceof Refusal) {
    return act === 'delete' && aimed.reason === 'moderation-no-such-line'
      ? new Refusal('moderation-delete-needs-line', {})
      : aimed;
  }
  // An account or network ban is realm-wide by what it is.
  const resolvedNode =
    level === 'account' || level === 'network'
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
    note: request.note ?? null,
    line: request.line ?? null,
    refers: request.refers ?? null,
  });
  await refreshSubject(subject?.key ?? null);
  if (act === 'delete' && request.line?.commandId) await retractLine(request.line.commandId);
  if (act === 'ban' && level === 'network' && subject) await holdAddresses(subject.key, row.n);
  const sanction = new Sanction(row);
  const where = await whereOf(node);
  const evidence = act === 'ban' && subject ? await evidenceFor(actor, subject) : null;
  // A realm ban ends the session with its own notice (`enforce`);
  // everything else tells the person at once.
  if (sanction.isRestriction() && !(act === 'ban' && node.kind() === 'realm')) await noticeNow(sanction, where);
  await enforce(sanction, where);
  return {
    ok: true,
    entry: row.n,
    act,
    class: classed.class,
    until: classed.until,
    clamped: classed.clamped,
    seat: grant.label,
    node: node.key(),
    name: subject?.name ?? null,
    publicLine: sanction.publicLine(where),
    ...(evidence ? { evidence } : {}),
  };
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
  };
}

/* ─────────────────────────── history ──────────────────────────────── */

/**
 * ⭐ The projection every read goes through: seat, rule, node, act and
 * duration — and NEVER `subjectKey`, `playerId`, `actorPlayerId`, `note`,
 * `evidence` or an address. A view that may show more (none, today) adds
 * it explicitly.
 */
async function logRowOf(sanction: Sanction): Promise<LogRow> {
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
  };
}

async function logRowsOf(sanctions: readonly Sanction[]): Promise<LogRow[]> {
  return Promise.all(sanctions.map(logRowOf));
}

async function historyImpl(view: HistoryView, page: number, before?: number): Promise<LogRow[]> {
  if (!PersistApi.isConnected()) return [];
  const skip = Math.max(0, Math.trunc(page)) * PAGE_SIZE;
  const opts = { sort: { at: -1 as const }, limit: PAGE_SIZE, skip };
  // ⭐ A cursor that does not drift (the web log): entries older than one
  // already shown — a page number moves under a reader as entries land.
  const older = before !== undefined && Number.isInteger(before) ? { n: { $lt: before } } : {};
  if (view === 'public') {
    const acts = await ModerationEvent.find<ModerationEvent>({ kind: { $in: ['act', 'mode'] }, ...older }, opts);
    return logRowsOf(await foldActs(acts));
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
  const acts = await ModerationEvent.find<ModerationEvent>({ kind: { $in: ['act', 'mode'] }, ...older }, { sort: { at: -1 } });
  const inReach = acts.filter((a) => {
    const node = new ModerationNode(a.node ?? 'realm');
    return reaches.some((r) => r.covers(node));
  });
  return logRowsOf(await foldActs(inReach.slice(skip, skip + PAGE_SIZE)));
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
    if (!PersistApi.isConnected()) return new Refusal('moderation-no-such-person', { name: typed });
    const profiles =
      twitch
        ? await TwitchProfile.find<TwitchProfile>({ login })
        : await KickProfile.find<KickProfile>({ slug: login });
    const profileId = profiles[0] ? String((profiles[0] as { _id?: unknown })._id ?? '') : '';
    if (profileId === '') return new Refusal('moderation-no-such-person', { name: typed });
    const users = await User.find<User>(
      twitch ? { twitchProfileId: profileId } : { kickProfileId: profileId },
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
  if (body) {
    const key = subjectKeyOfBody(body);
    if (key === null) return new Refusal('moderation-no-such-person', { name: typed });
    return { key, playerId: body.getPlayerId(), name: typed };
  }
  return storedSubjectNamed(typed);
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
  const userId = users[0] ? String((users[0] as { _id?: unknown })._id ?? '') : '';
  if (userId === '') return new Refusal('moderation-no-such-person', { name: typed });
  return { key: `account:${userId}`, playerId, name: typed };
}

/* ─────────────────────────── reports and appeals (W5, D14) ────────── */

/** The kinds of entry the queue holds. */
const QUEUED: ReadonlySet<string> = new Set(['report', 'flag', 'appeal']);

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
 * ⭐ A report's evidence (D14): read, in the REPORTER's own acting context,
 * from the reporter's own delivered frames (`RecordApi.recent` derives its
 * owner from who is acting — no other person's record can be read here),
 * and COPIED into the entry. By line: the lines ending at the reported one
 * that landed where it did — the same channel, or (said in a place) the
 * other speech of places. By name: the reporter's last speech, anywhere.
 * Nothing undelivered is ever evidence; a line not in the record leaves
 * the report with what there is.
 */
async function evidenceFrom(commandId: string | null): Promise<ModerationEvidence[]> {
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
    picked = rows
      .slice(0, idx + 1)
      .filter((r) =>
        r === reported ||
        (tag !== null ? (r.tags ?? []).includes(tag) : channelTagOf(r.tags) === null && speech(r.topic)),
      );
  } else {
    picked = rows.filter((r) => speech(r.topic) || channelTagOf(r.tags) !== null);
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
  const actor = requireActingPerson('file');
  requireRecord('file');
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
  const evidence = await evidenceFrom(commandId);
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
  return { ok: true, kind: 'report', entry: row.n, evidence: evidence.length, refers: null };
}

/**
 * ⭐ File an appeal (moderation-slate § 14): of an act on the filer's OWN
 * account — from a body, or from the sign-in screen an account ban leaves
 * them at. One open appeal per act. It awaits a second reviewer: no seat
 * in this build decides one (the Court build adds the seat that does).
 */
async function appealImpl(request: FileRequest): Promise<FileAnswer> {
  const actor = requireActingPerson('file');
  requireRecord('file');
  const entry = Number(request.entry);
  if (!Number.isInteger(entry) || entry < 1) return new Refusal('moderation-no-such-entry', { entry: String(request.entry ?? '') });
  const row = await entryRow(entry);
  if (row === null || row.kind !== 'act') return new Refusal('moderation-no-such-entry', { entry });
  const subject = subjectOfActor(actor);
  if (subject === null || row.subjectKey !== subject.key) return new Refusal('appeal-not-yours', { entry });
  const earlier = await ModerationEvent.find<ModerationEvent>({ kind: 'appeal', refers: entry });
  if (earlier[0]) return new Refusal('appeal-already-filed', { entry, appeal: earlier[0].n });
  const appeal = await append({
    kind: 'appeal',
    refers: entry,
    subjectKey: subject.key,
    playerId: subject.playerId ?? row.playerId,
    node: row.node,
    actorPlayerId: subject.playerId ?? actorIdOf(actor),
    note: request.note ?? null,
  });
  return { ok: true, kind: 'appeal', entry: appeal.n, evidence: 0, refers: entry };
}

/** Every reach of the acting seat's grants (empty: no seat that moderates). */
async function reachesOf(actor: Stuff): Promise<ModerationNode[]> {
  const out: ModerationNode[] = [];
  for (const g of await grantsOf(actor)) out.push(...(await reachOf(g)));
  return out;
}

/** The entries an act or a resolution has answered, of these. */
async function answeredOf(ns: readonly number[]): Promise<Set<number>> {
  if (ns.length === 0) return new Set();
  const rows = await ModerationEvent.find<ModerationEvent>({
    kind: { $in: ['act', 'resolve'] },
    refers: { $in: [...ns] },
  });
  return new Set(rows.map((r) => r.refers).filter((n): n is number => typeof n === 'number'));
}

/** One queue row, in a seat's words — never naming who filed a report. */
async function queueRowOf(row: ModerationEvent, open: boolean): Promise<QueueRow> {
  const node = new ModerationNode(row.node ?? 'realm');
  let appealed: string | null = null;
  if (row.kind === 'appeal' && row.refers !== null) {
    const act = await entryRow(row.refers);
    if (act && (act.kind === 'act' || act.kind === 'mode') && act.act) {
      appealed = (await foldActs([act]))[0]!.publicLine(await whereOf(new ModerationNode(act.node ?? 'realm')));
    }
  }
  return {
    entry: row.n,
    at: row.at,
    kind: row.kind as QueueRow['kind'],
    about: await nameOf(row.playerId),
    where: await whereOf(node),
    rule: row.rule,
    note: row.note,
    refers: row.kind === 'appeal' ? row.refers : null,
    appealed,
    // ⭐ Honest about who decides: never the seat that acted, and in this
    // build nobody — the Court build, or a second judge.
    awaiting: row.kind === 'appeal' ? 'a second reviewer' : null,
    open: row.kind === 'appeal' ? true : open,
    evidence: (row.evidence ?? []).map((e) => ({ at: e.at, topic: e.topic, body: e.body })),
  };
}

/**
 * ⭐ The queue (D14): the reports, flags and appeals inside the acting
 * seat's reach that no act (`--report <#>`) and no resolution has answered
 * — or, by number, one entry in reach, answered or not.
 */
async function queueImpl(opts: { entry?: number }): Promise<QueueRow[] | Refusal> {
  const actor = requireActingPerson('queue');
  requireRecord('queue');
  const reaches = await reachesOf(actor);
  if (reaches.length === 0) return new Refusal('moderation-not-seated', { act: 'answer reports about' });
  const inReach = (row: ModerationEvent): boolean =>
    reaches.some((r) => r.covers(new ModerationNode(row.node ?? 'realm')));
  if (opts.entry !== undefined) {
    const row = await entryRow(opts.entry);
    if (row === null || !QUEUED.has(row.kind) || !inReach(row)) {
      return new Refusal('moderation-no-such-entry', { entry: opts.entry });
    }
    const answered = await answeredOf([row.n]);
    return [await queueRowOf(row, !answered.has(row.n))];
  }
  const rows = (
    await ModerationEvent.find<ModerationEvent>({ kind: { $in: [...QUEUED] } }, { sort: { at: -1 } })
  ).filter(inReach);
  const answered = await answeredOf(rows.map((r) => r.n));
  const open = rows.filter((r) => r.kind === 'appeal' || !answered.has(r.n));
  return Promise.all(open.slice(0, PAGE_SIZE).map((r) => queueRowOf(r, true)));
}

/**
 * Close a report or a flag without an act — appended, never an edit. The
 * seat must reach where it landed. ⛔ An appeal is refused: it is decided
 * by a second reviewer, never by a seat that may have acted, and in this
 * build there is no such seat.
 */
async function resolveImpl(entry: number, how: Resolution): Promise<ResolveAnswer> {
  const actor = requireActingPerson('resolve');
  requireRecord('resolve');
  const row = await entryRow(entry);
  if (row !== null && row.kind === 'appeal') return new Refusal('moderation-appeal-awaits-review', { entry });
  if (row === null || (row.kind !== 'report' && row.kind !== 'flag')) {
    return new Refusal('moderation-no-such-entry', { entry });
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
  return { ok: true, entry: done.n, refers: entry, resolution: how };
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
  public history(view: HistoryView, page: number, before?: number): Promise<LogRow[]> {
    return historyImpl(view, page, before);
  }

  /** See {@link ModerationApi.file}. */
  @CallSecurity(ModerationApiCallers)
  public file(kind: 'report' | 'appeal', request: FileRequest): Promise<FileAnswer> {
    return kind === 'report' ? reportImpl(request) : appealImpl(request);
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
}
