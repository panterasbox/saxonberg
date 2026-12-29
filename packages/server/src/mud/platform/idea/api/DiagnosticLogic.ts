// DiagnosticLogic — the hot-reloadable logic singleton behind
// DiagnosticApi. (Doc comment on the class so @internal lands on the
// reflection.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type {
  DiagnosticDoc,
  DiagnosticListFilter,
  RuntimeDiagnostic,
  RawDiagnostic,
  DiagnosticEvent,
  RawConsoleLine,
  RawConsoleFilter,
  TypecheckResult,
} from '@saxonberg/types';
import { ConsoleTap } from '../../../../backend/ConsoleTap';
import { Collections } from '../../../lib/persistence/Collections';
import { PersistApi } from '../../../api/persist';
import { ExecutionContextApi } from '../../../api/execution-context';
import { AccessApi } from '../../../api/access';
import { PackApi } from '../../../api/pack';
import { GroupApi } from '../../../api/group';
import { CompactApi } from '../../../api/compact';
import { ProvenanceApi } from '../../../api/provenance';
import { ParcelApi } from '../../../api/parcel';
import { PlayerApi } from '../../../api/player';
import { StuffApi } from '../../../api/stuff';
import { MixinApi } from '../../../api/mixin';
import { MudlogApi } from '../../../api/mudlog';
import { Mml } from '../../../api/mml';
import { DiagnosticChannel } from '../../../lib/diagnostics/DiagnosticChannel';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const DiagnosticApiCallers = SecurityPolicies.FromModule(
  '/api/diagnostics#DiagnosticApi'
);

/** Row lifetime in the store (TTL anchor); uniform across severities in v1. */
const TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const DEFAULT_LIMIT = 50;

/** Persistence is a no-op unless Mongo is connected (tests, pre-boot). */
function connected(): boolean {
  return PersistApi.isConnected();
}

/** Is `subject` on the maintainers group of pack `id`? (An organization-maintained pack: its staff-or-head.) */
async function maintainsPack(subject: Stuff, id: string): Promise<boolean> {
  const info = await PackApi.maintainersOf(id);
  if (!info) return false;
  const m = info.maintainers;
  if ('organization' in m) {
    return AccessApi.canAtPath(subject, 'read', m.organization);
  }
  const key = subject.getIdentityPath();
  if (!key) return false;
  return GroupApi.isMember(key, m.group);
}

/**
 * ⭐ Which rows `errors` shows `subject`: the within-your-extent pattern
 * (content-packs wave 3). A row is yours to read when its path is under an
 * extent you hold, or it is a pack's channel and you maintain that pack. No
 * author tier. The one rule, for the listing and for the detail under a
 * broken command (the inbox build, D18).
 */
async function readerOf(subject: Stuff): Promise<(row: Pick<DiagnosticDoc, 'path' | 'channel' | 'source'>) => Promise<boolean>> {
  const held = await AccessApi.heldExtents(subject);
  const maintains = new Map<string, boolean>();
  return async (row) => {
    if (row.path && held.some((e) => row.path === e || row.path!.startsWith(e + '/'))) return true;
    if (row.channel.startsWith('pack.')) {
      const id = row.channel.slice('pack.'.length);
      if (!maintains.has(id)) maintains.set(id, await maintainsPack(subject, id));
      return maintains.get(id)!;
    }
    // Compile rows are a read of source, and reading source is open
    // (wizard-axis D14): any signed-in avatar reads them.
    return row.source === 'compile';
  };
}

/** The context-derived actor for the read gates (never a passed value). */
function actor(): Stuff | null {
  return (ExecutionContextApi.getActingAuthor() as Stuff | null) ?? null;
}

/** `packages/server/` — the tsconfig the type-check reads lives here. */
const SERVER_ROOT = fileURLToPath(new URL('../../../../../', import.meta.url));
const TSCONFIG = resolve(SERVER_ROOT, 'tsconfig.json');
const CHECKER = resolve(SERVER_ROOT, 'src/backend/typecheck-child.mjs');
const KERNEL_SRC = resolve(SERVER_ROOT, 'src') + sep;
const PACKS = resolve(SERVER_ROOT, '../content') + sep;
/** A check that has not answered in this long is abandoned. */
const TYPECHECK_TIMEOUT_MS = 120_000;

/**
 * Why `file` cannot be type-checked, or `null` when it can: a `.ts`
 * source file that exists inside the program the tsconfig describes (the
 * kernel's `src/` or a pack's `src/`).
 */
function uncheckable(file: string): string | null {
  if (!file.endsWith('.ts') || file.endsWith('.d.ts')) {
    return `not a TypeScript source file: ${file}`;
  }
  const inKernel = file.startsWith(KERNEL_SRC);
  const inPack =
    file.startsWith(PACKS) &&
    file.slice(PACKS.length).split(sep)[1] === 'src';
  if (!inKernel && !inPack) {
    return `outside the server and pack sources: ${file}`;
  }
  if (!existsSync(file)) return `no such file: ${file}`;
  return null;
}

/**
 * Run the out-of-process checker on one file. A plain `node` child (no
 * tsx, no inherited NODE_OPTIONS) so it starts fast, never blocks the
 * world, and hands its memory back when it exits.
 */
function runChecker(file: string): Promise<RawDiagnostic[]> {
  const env = { ...process.env };
  delete env.NODE_OPTIONS;
  return new Promise((done, fail) => {
    execFile(
      process.execPath,
      [CHECKER, TSCONFIG, file],
      { env, timeout: TYPECHECK_TIMEOUT_MS, maxBuffer: 16 * 1024 * 1024 },
      (err, stdout) => {
        if (err) {
          return fail(new Error(`type-check failed to run: ${err.message}`));
        }
        let out: { diagnostics?: RawDiagnostic[]; error?: string };
        try {
          out = JSON.parse(stdout.trim().split('\n').pop() ?? '') as typeof out;
        } catch {
          return fail(new Error('type-check returned no result'));
        }
        if (out.error !== undefined) return fail(new Error(out.error));
        done(out.diagnostics ?? []);
      }
    );
  });
}

/**
 * Record one file's compile batch: fully replaces the file's prior compile
 * rows (a fixed file clears), firing the live stream only when `live`.
 */
async function recordCompile(
  path: string,
  versionId: string,
  diags: readonly RawDiagnostic[],
  opts: { live: boolean }
): Promise<void> {
  if (!connected()) return;
  const channel = DiagnosticChannel.pathToChannel(path);
  const author = await ProvenanceApi.authorOf(path);
  // Supersede: a recheck fully replaces this file's compile rows, so a
  // fixed file clears (empty `diags` → nothing re-inserted).
  await PersistApi.deleteMany(Collections.Diagnostics, {
    source: 'compile',
    path,
  });
  for (const d of diags) {
    const row = makeRow({
      source: 'compile',
      severity: d.severity,
      channel,
      path,
      author,
      versionId,
      code: null,
      line: d.line ?? null,
      col: d.col ?? null,
      message: d.message,
      stack: null,
    });
    await insert(row);
    if (opts.live) fire(row);
  }
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Build a persisted row from resolved parts. */
function makeRow(
  parts: Omit<DiagnosticDoc, '_id' | 'ts' | 'expiresAt'>
): DiagnosticDoc {
  const now = Date.now();
  return { ...parts, ts: now, expiresAt: new Date(now + TTL_MS) };
}

async function insert(row: DiagnosticDoc): Promise<void> {
  await PersistApi.save(
    Collections.Diagnostics,
    row as unknown as Record<string, unknown>
  );
}

/**
 * Push one live row to whoever it is for. ⭐ Called by the write itself, never
 * over an event: a listener anybody could fire was a way to write a line into
 * somebody's log (the inbox build, D17).
 */
function fire(row: DiagnosticDoc): void {
  const ev: DiagnosticEvent = {
    source: row.source,
    channel: row.channel,
    path: row.path,
    author: row.author,
    severity: row.severity,
    message: row.message,
    ts: row.ts,
  };
  pushToAuthor(ev);
}

/** Resolve an online Avatar for an author `templatePath`; undefined = offline. */
function onlineAuthor(authorPath: string): Stuff | undefined {
  try {
    return StuffApi.findByTemplatePath(authorPath) as Stuff | undefined;
  } catch {
    return undefined;
  }
}

/** The ops fallback for an unstaffed pack's diagnostics: the executive. */
const EXECUTIVE = '/compact/executive/organization/prime-minister';

/** One frame to one online recipient — best-effort, never throws. */
function pushTo(av: Stuff, ev: DiagnosticEvent): void {
  if (!MixinApi.isSensor(av)) return;
  try {
    MudlogApi.error(
      `diagnostic.${ev.channel}`,
      Mml.text(`⚠ ${ev.channel}: ${ev.message}`),
      { to: av, payload: ev }
    );
  } catch {
    // delivery is best-effort; a failed push never loses the stored row.
  }
}

/**
 * Who a pack channel's diagnostic goes to (content-packs wave 3, D7): the
 * pack's maintainers — its group's online members, or an organization's
 * staff and head — else the executive (`/compact/executive/organization/prime-minister`'s committee).
 */
async function packRecipients(packId: string): Promise<Stuff[]> {
  const info = await PackApi.maintainersOf(packId);
  const m = info?.staffed ? info.maintainers : null;
  if (m && 'group' in m) {
    return GroupApi.membersOf(m.group);
  }
  return CompactApi.committeeMembersOf(m && 'organization' in m ? m.organization : EXECUTIVE);
}

/** The channel a wrong content row's diagnostic carries. */
const CONTENT_ERROR = 'content-error';

/**
 * ⭐ The channels whose row is the code KEEPER's business, routed to
 * whoever holds title over its path (failure-model D6; call-security pass
 * D7: a protective method refused a lying claim, and the code that lied is
 * at `path`). One routing set, never a branch per channel.
 */
const TITLE_ROUTED: ReadonlySet<string> = new Set([CONTENT_ERROR, 'call-security', 'force']);

/**
 * Who holds title over `path` and is online: a player, a group's members,
 * an organization's committee. Untitled → nobody (the row is still listed
 * to whoever holds an extent over it).
 */
async function titleRecipients(path: string): Promise<Stuff[]> {
  const owner = await ParcelApi.ownerOf(path);
  if (owner === null) return [];
  if (owner.kind === 'player') {
    const av = onlineAuthor(owner.templatePath);
    return av ? [av] : [];
  }
  if (owner.kind === 'organization') return CompactApi.committeeMembersOf(owner.templatePath);
  if (owner.kind === 'office') {
    const held = await CompactApi.officeHolderOf(owner.office);
    const av = held.kind === 'seated' ? PlayerApi.findAvatarByPlayerId(held.holderPlayerId) : undefined;
    return av ? [av] : [];
  }
  return GroupApi.membersOf(owner.path);
}

/** Best-effort push — store-is-truth, push-is-courtesy. A pack channel routes to its maintainers; anything else to the author. */
function pushToAuthor(ev: DiagnosticEvent): void {
  // ⭐ A content error goes to whoever holds title over the row
  // (failure-model D6) — the maintainer, never an unrelated wizard.
  if (TITLE_ROUTED.has(ev.channel) && ev.path) {
    void titleRecipients(ev.path)
      .then((who) => { for (const av of who) pushTo(av, ev); })
      .catch(() => undefined);
    return;
  }
  if (ev.channel.startsWith('pack.')) {
    void packRecipients(ev.channel.slice('pack.'.length))
      .then((who) => { for (const av of who) pushTo(av, ev); })
      .catch(() => undefined);
    return;
  }
  if (!ev.author) return;
  const av = onlineAuthor(ev.author);
  if (!av) return;
  pushTo(av, ev);
}

/** Map a raw Mongo doc to the wire shape (stringify `_id`). */
function toDoc(raw: Record<string, unknown>): DiagnosticDoc {
  const id = raw._id;
  return {
    ...(raw as unknown as DiagnosticDoc),
    _id: id != null ? String(id) : undefined,
  };
}

/**
 * DiagnosticLogic — the hot-reloadable logic singleton behind
 * {@link DiagnosticApi}.
 *
 * Lives at `/platform/idea/api/diagnostics` (a stateless `Stuff` singleton, no
 * backing `Template`); `DiagnosticApi`'s public statics forward here via
 * `StuffApi.singletonSync`. Owns the `diagnostics` collection — the
 * single searchable store the three producers write and both readers
 * (the `errors` verb, the CMS panel) read. Plain-scalar rows, so it uses
 * the raw `getCollection` surface directly (the `HotReloadApi`
 * convention), not a `Document` subclass.
 *
 * Two write paths (`record` for runtime, `recordDiagnostics` for the
 * compile batch), two reads (`list`, gated to author-tier with a
 * non-wizard compile-row redaction; `clear`, wizard-or-author-of-path),
 * and the author push each live write makes. Member state is TS
 * `private` (proxy-wrapped Stuff — `#` would throw); internal sub-logic
 * is module-private free functions so there are no intra-singleton
 * `this.x()` calls to trip the gate.
 *
 * @internal
 */
@Unshadowable
export class DiagnosticLogic extends ApiLogic {
  /** See {@link DiagnosticApi.record}. */
  @CallSecurity(DiagnosticApiCallers)
  public async record(d: RuntimeDiagnostic): Promise<void> {
    if (!connected()) return;
    // A content error's reader is the row's title holder, not its last author.
    const author = d.path && !TITLE_ROUTED.has(d.channel ?? '') ? await ProvenanceApi.authorOf(d.path) : null;
    const row = makeRow({
      source: 'runtime',
      severity: d.severity ?? 'error',
      channel: d.channel ?? DiagnosticChannel.pathToChannel(d.path),
      path: d.path,
      author,
      versionId: null,
      code: null,
      line: null,
      col: null,
      message: d.message,
      stack: d.stack ?? null,
      ...(d.ref !== undefined ? { ref: d.ref } : {}),
    });
    await insert(row);
    fire(row); // runtime is always live
  }

  /** See {@link DiagnosticApi.recordDiagnostics}. */
  @CallSecurity(DiagnosticApiCallers)
  public async recordDiagnostics(
    path: string,
    versionId: string,
    diags: readonly RawDiagnostic[],
    opts: { live: boolean }
  ): Promise<void> {
    await recordCompile(path, versionId, diags, opts);
  }

  /**
   * Checks run ONE AT A TIME: each is a ~300 MB child, and a burst of
   * saves must not become a burst of processes.
   */
  private typecheckQueue: Promise<unknown> = Promise.resolve();

  /** See {@link DiagnosticApi.typecheck}. */
  @CallSecurity(DiagnosticApiCallers)
  public async typecheck(
    file: string,
    opts: { live: boolean }
  ): Promise<TypecheckResult> {
    const abs = resolve(file);
    const refusal = uncheckable(abs);
    if (refusal) throw new Error(refusal);
    const run = this.typecheckQueue.then(async (): Promise<TypecheckResult> => {
      const versionId = createHash('sha256')
        .update(readFileSync(abs))
        .digest('hex')
        .slice(0, 16);
      const diagnostics = await runChecker(abs);
      await recordCompile(abs, versionId, diagnostics, opts);
      return {
        file: abs,
        errors: diagnostics.filter((d) => d.severity === 'error').length,
        warnings: diagnostics.filter((d) => d.severity === 'warning').length,
        diagnostics,
      };
    });
    this.typecheckQueue = run.catch(() => undefined);
    return run;
  }

  /** See {@link DiagnosticApi.list}. */
  @CallSecurity(DiagnosticApiCallers)
  public async list(filter: DiagnosticListFilter): Promise<DiagnosticDoc[]> {
    if (!connected()) return [];
    const subject = actor();
    if (subject === null) return [];
    // ⭐ Through an access token with an extent (the MCP build, D5), the
    // listing is held inside it: no prefix reads as the extent, a prefix
    // above the extent narrows to it, and one outside it is refused.
    // ⭐ A token without `read` reads nothing here (cms D8) — `errors`
    // through `run` meets the scope the MCP's door asks.
    const noRead = AccessApi.agentRefusal('read', null);
    if (noRead !== null) throw noRead;
    const agent = ExecutionContextApi.getActingAgent();
    const bounded = agent !== null && agent.extent !== null ? agent : null;
    if (bounded !== null && bounded.extent !== null) {
      const asked = filter.pathPrefix;
      if (asked === undefined || (!bounded.covers(asked) && bounded.extent.startsWith(asked))) {
        filter = { ...filter, pathPrefix: bounded.extent };
      } else {
        const refused = AccessApi.agentRefusal(null, asked);
        if (refused !== null) throw refused;
      }
    }
    const readable = await readerOf(subject);

    const q: Record<string, unknown> = {};
    if (filter.channels && filter.channels.length) {
      q.channel = { $in: filter.channels };
    }
    if (filter.severity) q.severity = filter.severity;
    if (filter.source) q.source = filter.source;
    if (filter.author) q.author = filter.author;
    // A quoted reference is read aloud and typed: its case is not part of it.
    if (filter.ref) q.ref = filter.ref.trim().toUpperCase();
    // `mine`: the spoof-safe "my content" lens — author resolved from the
    // context actor here, never the caller. A subject with no durable
    // templatePath matches nothing.
    if (filter.mine) q.author = subject?.getIdentityPath() ?? '__no_author__';
    if (filter.since) q.ts = { $gte: filter.since };
    if (filter.pathPrefix) {
      q.path = { $regex: `^${escapeRegex(filter.pathPrefix)}` };
    }

    const rows = await PersistApi.find(Collections.Diagnostics, q, {
      sort: { ts: -1 },
      limit: filter.limit ?? DEFAULT_LIMIT,
    });
    const out: DiagnosticDoc[] = [];
    for (const row of rows.map(toDoc)) {
      // The prefix match is by string; the extent is by segment.
      if (bounded !== null && (row.path === null || !bounded.covers(row.path))) continue;
      if (filter.mine || (await readable(row))) out.push(row);
    }
    return out;
  }

  /** See {@link DiagnosticApi.shownToReader}. */
  @CallSecurity(DiagnosticApiCallers)
  public async shownToReader(row: { path: string | null; channel?: string }): Promise<boolean> {
    const subject = actor();
    if (subject === null) return false;
    // Through an access token, what the token could not list is not told either.
    if (AccessApi.agentRefusal('read', null) !== null) return false;
    const agent = ExecutionContextApi.getActingAgent();
    if (agent !== null && agent.extent !== null && (row.path === null || !agent.covers(row.path))) return false;
    const channel = row.channel ?? DiagnosticChannel.pathToChannel(row.path);
    return (await readerOf(subject))({ path: row.path, channel, source: 'runtime' });
  }

  /**
   * See {@link DiagnosticApi.clear}. Returns the delete count, or `-1`
   * when the actor neither holds title over `path` nor authored it.
   * ⭐ Clearing DELETES rows, so it keeps a gate — title, not the wizard
   * axis (wizard-axis D14): deleting a diagnostic is not authoring code.
   */
  @CallSecurity(DiagnosticApiCallers)
  public async clear(path: string): Promise<number> {
    if (!connected()) return 0;
    const subject = actor();
    let ok = await AccessApi.canAtPath(subject, 'write-document', path);
    if (!ok && subject) {
      const owner = await ProvenanceApi.authorOf(path);
      ok = !!owner && owner === subject.getIdentityPath();
    }
    if (!ok) return -1;
    return PersistApi.deleteMany(Collections.Diagnostics, { path });
  }

  /**
   * See {@link DiagnosticApi.rawTail}. ⭐ The console ring carries other
   * players' lines, so reading it is the Prime Minister's — decided HERE,
   * on the read (controller-liquidity D9), so a replaced `errors`
   * controller cannot skip it. The reader is the CONTEXT-derived acting
   * principal (the `clear` precedent) — unspoofable. `null` = refused.
   */
  @CallSecurity(DiagnosticApiCallers)
  public async rawTail(
    filter: RawConsoleFilter = {}
  ): Promise<RawConsoleLine[] | null> {
    const reader = actor();
    if (!reader) return null;
    if (!(await CompactApi.holdsOffice(reader, 'prime-minister'))) return null;
    // ⭐ Through an access token (cms D8): no `read`, refused; the ring is
    // at no path, so it is outside every extent — an extent-held token
    // reads nothing of it, and one with no extent reads it all.
    const refused = AccessApi.agentRefusal('read', null);
    if (refused !== null) throw refused;
    if (ExecutionContextApi.getActingAgent()?.bounded() === true) return [];
    return ConsoleTap.get().tail(filter);
  }
}
