// CmsLogic — the hot-reloadable logic singleton behind CmsApi. (Doc
// comment lives on the class declaration below so @internal lands on the
// reflection TypeDoc emits, not on the module.)

import YAML from 'yaml';
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { SourceTreeApi, SourceTreeSandboxError } from '../../../api/source-tree';
import { TemplateApi, TemplateError } from '../../../api/template';
import type { FillDescription, TemplateWrite } from '../../../api/template';
import { DiagnosticApi } from '../../../api/diagnostics';
import { HotReloadApi } from '../../../api/hot-reload';
import { AccessApi } from '../../../api/access';
import { ParcelApi } from '../../../api/parcel';
import { CompactApi } from '../../../api/compact';
import { GroupApi } from '../../../api/group';
import { MixinApi } from '../../../api/mixin';
import { ExecutionContextApi } from '../../../api/execution-context';
import { GrammarApi } from '../../../api/grammar';
import { ZoneApi } from '../../../api/zone';
import { StuffApi } from '../../../api/stuff';
import { ScriptApi } from '../../../api/script';
import { DocumentApi } from '../../../api/document';
import { WikiApi } from '../../../api/wiki';
import { CardApi } from '../../../api/card';
import { PlayerApi } from '../../../api/player';
import { DialogueTreeSchema } from '../../../lib/npc/tree';
import { Template } from '../../../lib/stuff/Template';
import Brand from '../corpo/Brand';
import { StoredDocument } from '../../../lib/document/StoredDocument';
import { CmsError } from '../../../api/cms';
import type { CmsLocated, CmsRowRef } from '../../../api/cms';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { TokenScope } from '../../../lib/identity/AccessToken';
import type { TemplateSpec } from '../../../lib/stuff/Template';
import { ContentVersion } from '../../../lib/persistence/ContentVersion';
import { Refusal } from '../../../lib/errors';
import type {
  CmsBackend,
  CmsDocumentKind,
  CmsNodeKind,
  CmsNodeRef,
  CmsRowForm,
  CmsSearchResult,
  CmsTreeEntry,
  CmsTreeListing,
  CmsReadResult,
  CmsStatResult,
  CmsWriteResult,
} from '@saxonberg/types';

/** The document kind a script is stored as (declared at `/platform/kinds/shell/msh`). */
const SCRIPT_KIND = 'msh';

const CmsApiCallers = SecurityPolicies.FromModule('/api/cms#CmsApi');

/** The keys a YAML row may state (a pack row's top level). */
const ROW_KEYS: ReadonlySet<string> = new Set([
  'class',
  'extends',
  'abstract',
  'data',
]);

/**
 * Parse a YAML row body into the spec `saveTemplate` takes — the whole
 * row, as a pack file states it: what is absent is absent (a row that
 * drops `extends:` stops extending). Throws `CmsError('invalid')` on bad
 * YAML or a shape that is not a row.
 */
function parseRow(body: string): TemplateSpec {
  let parsed: unknown;
  try {
    parsed = SourceTreeApi.parseYaml<unknown>(body);
  } catch (err) {
    throw new CmsError('invalid', `not YAML: ${(err as Error).message}`);
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new CmsError('invalid', 'a row is a mapping: class, extends, abstract, data');
  }
  const raw = parsed as Record<string, unknown>;
  const stray = Object.keys(raw).filter((k) => !ROW_KEYS.has(k));
  if (stray.length > 0) {
    throw new CmsError(
      'invalid',
      `a row states only class, extends, abstract and data (not ${stray.join(', ')})`
    );
  }
  for (const key of ['class', 'extends'] as const) {
    if (raw[key] !== undefined && typeof raw[key] !== 'string') {
      throw new CmsError('invalid', `${key} must be a path`);
    }
  }
  if (raw.abstract !== undefined && typeof raw.abstract !== 'boolean') {
    throw new CmsError('invalid', 'abstract must be true or false');
  }
  const data = raw.data ?? {};
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new CmsError('invalid', 'data must be a mapping');
  }
  return {
    ...(raw.class !== undefined ? { class: raw.class as string } : {}),
    ...(raw.extends !== undefined ? { extends: raw.extends as string } : {}),
    ...(raw.abstract === true ? { abstract: true } : {}),
    data: data as Record<string, unknown>,
  };
}

/**
 * Is `err` a write funnel's stale refusal (cms D6)? It passes through the
 * CMS untouched — `CmsRoutes` answers it 409 with the version now stored.
 */
function isStale(err: unknown): err is Refusal {
  return err instanceof Refusal && err.reason === 'stale-version';
}

/** Last segment of a backend path, for display. Root → ''. */
function lastSegment(path: string): string {
  const trimmed = path.endsWith('/') ? path.slice(0, -1) : path;
  const idx = trimmed.lastIndexOf('/');
  return idx >= 0 ? trimmed.slice(idx + 1) : trimmed;
}

/** Editor language hint from a source file extension. */
function languageForPath(path: string): string {
  if (path.endsWith('.ts') || path.endsWith('.tsx')) return 'typescript';
  if (path.endsWith('.json')) return 'json';
  if (path.endsWith('.yaml') || path.endsWith('.yml')) return 'yaml';
  return 'plaintext';
}

/**
 * A stored document's editable body + editor language, by `kind`. The
 * `msh` kind is plain-text source (`data.source`, the code surface);
 * any other kind is its `data` pretty-printed as JSON. The `kind` is the
 * metadata that decides the treatment — the generic store stays opaque.
 */
function documentBody(doc: StoredDocument): { body: string; language: string } {
  if (doc.getKind() === SCRIPT_KIND) {
    const source = doc.getData().source;
    return {
      body: typeof source === 'string' ? source : '',
      language: 'plaintext',
    };
  }
  return { body: JSON.stringify(doc.getData(), null, 2), language: 'json' };
}

/**
 * The CMS source backend is rooted at the **mudlib** (`packages/server/
 * src/mud`) — authors edit game content, not client/build scaffolding.
 * Source paths in the CMS are relative to this root (`/api/cms.ts`, not
 * `/server/src/mud/api/cms.ts`), and colocated `__tests__` folders are
 * hidden from the tree.
 */
const SOURCE_ROOT_DISPLAY = '/server/src/mud';

/** Hidden in the CMS source tree: colocated test folders. */
function isHiddenSourceEntry(name: string): boolean {
  return name === '__tests__';
}

/**
 * Resolve a CMS-relative source path (rooted at the mudlib) to an absolute
 * filesystem path, enforcing it stays within the mud root. A `..` that
 * climbs out of mud throws `SourceTreeSandboxError` (REST → 400), the same
 * shape as a sandbox escape — mud is a hard boundary, not just the start
 * folder.
 */
function sourceAbs(cmsPath: string): string {
  const display =
    cmsPath === '/' ? SOURCE_ROOT_DISPLAY : SOURCE_ROOT_DISPLAY + cmsPath;
  const abs = SourceTreeApi.resolvePath('/', display, { home: '/' });
  const rootAbs = SourceTreeApi.resolvePath('/', SOURCE_ROOT_DISPLAY, {
    home: '/',
  });
  if (abs !== rootAbs && !abs.startsWith(rootAbs + '/')) {
    throw new SourceTreeSandboxError(
      `path '${cmsPath}' resolves outside the source root`
    );
  }
  return abs;
}

/** Map an absolute path under the mud root back to a CMS-relative path. */
function sourceCmsPath(abs: string): string {
  const display = SourceTreeApi.toDisplayPath(abs);
  if (display === SOURCE_ROOT_DISPLAY) return '/';
  return display.startsWith(SOURCE_ROOT_DISPLAY + '/')
    ? display.slice(SOURCE_ROOT_DISPLAY.length)
    : display;
}

/**
 * Validate that every `behaviors[].brain` path in a content template's
 * `data` resolves to a real brain module (`export const brain`). The
 * **save-gate half** of brain-path validation (the other half is
 * resolution-time, in `BehavedMixin`): a typo'd or dangling brain path
 * is rejected at author time rather than silently no-op'ing at spawn.
 * No-op for templates with neither a `behaviors:` list nor seat `duties:`.
 *
 * Additionally, for a dialogue-responder spec (the resolved brain's
 * `label` is `tree-dialogue`), structurally validate its `config` tree
 * via {@link DialogueTreeSchema.validate} — so a dangling node target or
 * an unknown effect verb is caught at author time, not at conversation
 * time. (The brain knows its tree format; the gate only asks the brain
 * who it is, then runs the shared validator.)
 */
async function validateBehaviorPaths(
  data: Record<string, unknown>
): Promise<void> {
  // ⭐ A seat's duties are behavior specs too (agent-taxonomy D5): a typo
  // in a house's `positions[].duties` is refused at save the same way.
  const duties = Array.isArray(data.positions)
    ? (data.positions as unknown[]).flatMap((p) =>
        p && typeof p === 'object' && Array.isArray((p as { duties?: unknown }).duties)
          ? ((p as { duties: unknown[] }).duties)
          : [],
      )
    : [];
  const behaviors = [...(Array.isArray(data.behaviors) ? data.behaviors : []), ...duties];
  if (behaviors.length === 0) return;
  for (const entry of behaviors) {
    if (!entry || typeof entry !== 'object') continue;
    const brainPath = (entry as { brain?: unknown }).brain;
    if (typeof brainPath !== 'string') continue;
    // 'brain' is the brain category's marker export (see lib/behavior).
    const resolved = await StuffApi.resolveExport(brainPath, 'brain');
    if (!resolved) {
      throw new CmsError('invalid', `unresolvable brain path: ${brainPath}`);
    }
    if ((resolved as { label?: unknown }).label === 'tree-dialogue') {
      const errors = DialogueTreeSchema.validate(
        (entry as { config?: unknown }).config
      );
      if (errors.length > 0) {
        throw new CmsError(
          'invalid',
          `invalid dialogue tree (${brainPath}): ${errors.join('; ')}`
        );
      }
    }
  }
}

/**
 * Who holds title over `path`, by name: a seat in its words, a group or an
 * organization. Null for a person's title (a holder a line never names) and
 * for no title at all.
 */
async function titleHolderNamed(path: string): Promise<string | null> {
  const holder = await ParcelApi.ownerOf(path);
  if (holder?.kind === 'office') return CompactApi.seatWords(holder.office);
  if (holder?.kind === 'group') return GroupApi.nameOf(holder.path);
  if (holder?.kind === 'organization') {
    const org = await StuffApi.singleton(holder.templatePath).catch(() => null);
    return org !== null && MixinApi.isOrganization(org) && org.getName() !== '' ? org.getName() : null;
  }
  return null;
}

/**
 * ⭐ The holder as a content-write refusal names them — ` — it is held by the
 * Surveyor General (Dana)` — so the refused author knows whose pen it is
 * (paths W11; the W6 source-write refusal's shape); `''` when nobody is named.
 */
async function heldByWords(path: string): Promise<string> {
  const named = await titleHolderNamed(path);
  return named === null ? '' : ` — it is held by ${named}`;
}

/**
 * Who holds title to `path`, as the reader is told it: a seat, a group or an
 * organization by name — the same words a refused write uses. For a person's
 * title, what `AccessApi.readersOf` may say of it: *you*, or *its member* of
 * somebody else's home. Absent when nobody can be named.
 */
async function ownerTold(path: string): Promise<{ owner?: string }> {
  const named = await titleHolderNamed(path);
  if (named !== null) return { owner: named };
  const holder = (await AccessApi.readersOf(path)).told.holder;
  return holder === null ? {} : { owner: holder.kind === 'you' ? 'you' : holder.name };
}

/** A document's kind by name and title. A kind nobody declares any more is called by its name. */
function kindShown(name: string): CmsDocumentKind {
  return { name, title: DocumentApi.kinds().byName(name)?.getTitle() ?? name };
}

/**
 * Source-tree write gate — the one predicate,
 * `AccessApi.sourceWriteRefusal` (a code file asks for the wizard axis and
 * title; anything else, title). Returns null on allow, a human-readable
 * reason on deny.
 */
async function gateSourceWrite(
  actor: Stuff | null,
  sourceLogical: string
): Promise<string | null> {
  return AccessApi.sourceWriteRefusal(actor, sourceLogical, 'write');
}

/**
 * The acting principal for a CMS operation — resolved from the **execution
 * context** (`ExecutionContextApi.getActingAuthor`: the command-frame giver
 * on the in-game path, or the `tagActingAuthor` stamp a backend transport
 * boundary planted on the REST path), **NEVER a caller-supplied argument**.
 *
 * This is the load-bearing anti-spoof property: the CMS API takes no
 * `actor` parameter, so a caller who holds a reference to a privileged
 * Avatar (via MQL / `findByTemplatePath` / `self`) cannot substitute it for
 * the gate's subject. A context with no derivable actor (no command frame,
 * no stamp, or a forced / cross-actor chain) yields `null` → every gate
 * fails closed. Mirrors the provenance/standing pattern (derive from
 * context, never trust the call argument).
 */
function actingActor(): Stuff | null {
  return (ExecutionContextApi.getActingAuthor() as Stuff | null) ?? null;
}

/** The write scope each CMS tree asks of an access token (D5). */
const WRITE_SCOPES: Readonly<Record<CmsBackend, TokenScope>> = {
  content: 'write:content',
  document: 'write:document',
  source: 'write:source',
};

/**
 * ⭐ The access token's bounds (the MCP build, D5), asked FIRST by every
 * CMS op so a token's caller hears the token's refusal before the
 * character's: `need` null (a read, a listing) asks the extent alone — the
 * `read` scope was asked at the door — and a write asks its tree's write
 * scope. A hand passes. The funnels below ask again; the answer is the same.
 */
function agentGate(need: TokenScope | null, path: string): void {
  const refused = AccessApi.agentRefusal(need, path);
  if (refused !== null) throw refused;
}

/**
 * ⭐ The acting character, or the refusal a guest meets (cms D1, ruling 13):
 * browsing needs a character — a guest, or a request with none (a REST
 * call with no character in the game), is told so in the row's words, at
 * every door the CMS has: the `cms` verb (via `locate`), and the card's
 * own REST reads.
 */
function requireCharacter(): Stuff {
  const actor = actingActor();
  if (actor === null || (PlayerApi.isAvatarStuff(actor) && actor.getIsGuest())) {
    throw new Refusal('cms-needs-character', {}, { message: 'browsing the game needs a character' });
  }
  return actor;
}

/**
 * Read/list gate on the context-derived actor. Every tree needs a
 * character first ({@link requireCharacter}). Source is then OPEN
 * (wizard-axis D14 — reading is not authoring; the backend is sandboxed to
 * the mud root by `sourceAbs`, so no secret is reachable); content
 * (templates) and document (the owned-JSON store) are PER PATH
 * (content-packs wave 3 — everyone is an author): `read` refuses a path
 * the actor cannot read, `listTree` prunes the children they cannot.
 */
async function gateRead(backend: CmsBackend, path?: string): Promise<void> {
  const actor = requireCharacter();
  if (backend === 'source') return;
  if (backend === 'document') {
    // ⭐ The document store's one read rule (privacy-holes D3), the same the
    // shell's `cat` and `ls` meet.
    if (path !== undefined && !(await AccessApi.mayRead(path))) {
      throw new CmsError('denied', `you do not hold ${path}, and it is not public`);
    }
    return;
  }
  if (path !== undefined && !(await canRead(actor, path))) {
    // ⭐ Names whose pen it is (paths W11, D63) — a title holder is public.
    throw new CmsError('denied', `you do not hold ${path}, and it is not public${await heldByWords(path)}`);
  }
}

/** The wiki's root in the document tree. */
const WIKI_ROOT = '/wiki';

/**
 * ⭐ Is `path` the wiki's, in the document tree (paths D14)? The wiki keeps
 * its own store (a page has a revision log), so the tree lists and reads it
 * through `WikiApi` — and never writes it (G8: read-only here; `wiki edit`
 * is the one writer).
 */
function isWikiPath(path: string): boolean {
  return path === WIKI_ROOT || path.startsWith(`${WIKI_ROOT}/`);
}

/**
 * ⭐ The YAML form is a content ROW's (mcp D14) — a document or a code
 * file is read and written as it is stored. Asked of any other backend it
 * is refused, never silently ignored (#342).
 */
function refuseRowFormOff(backend: CmsBackend, form: CmsRowForm): void {
  if (form === 'yaml' && backend !== 'content') {
    throw new CmsError(
      'invalid',
      `the YAML form is a content row's; a ${backend === 'document' ? 'document' : 'code file'} is read and written as it is stored`
    );
  }
}

/**
 * What is readable at `path` in the CONTENT (template) tree for `actor`
 * (content-packs wave 3): their own home, anything they hold
 * (`canAtPath(actor, 'read', path)`), or a path whose covering zone's
 * `protection` field is `anyone` — the wiki floor, read exactly as
 * `WikiNamespaceZone` reads it. A null actor reads nothing. The document
 * backend asks `AccessApi.mayRead` instead (privacy-holes D3).
 */
async function canRead(actor: Stuff | null, path: string): Promise<boolean> {
  if (actor === null) return false;
  if (await canReadOwn(actor, path)) return true;
  return zoneIsOpen(path);
}

/**
 * The half of {@link canRead} that is about the reader and the row itself:
 * their home, their title, a mark. The other half — the covering zone's
 * `protection` — is {@link zoneIsOpen}. The search asks the same four in
 * its own order, memoized (`searchContent`).
 */
async function canReadOwn(actor: Stuff, path: string): Promise<boolean> {
  const home = ParcelApi.homePathFor(actor.getIdentityPath());
  if (home !== null && (path === home || path.startsWith(`${home}/`))) return true;
  if (await AccessApi.canAtPath(actor, 'read', path)) return true;
  return isMark(path);
}

/** Is the zone enclosing `path` open to anyone to read (`protection: anyone`)? */
async function zoneIsOpen(path: string): Promise<boolean> {
  try {
    const zone = await ZoneApi.resolveEnclosingZoneForPath(path);
    return (await zone?.lookupField<string>('protection')) === 'anyone';
  } catch {
    return false;
  }
}

/**
 * ⭐ **A mark is public to read** (paths ruling 7 after Stage 1): a row whose
 * class is a `Brand` — wherever it lies, a firm's `/corpo/<firm>/brands/…`
 * or an independent's beside its business — reads for anyone; writing it
 * stays with the pen at its path. A rule of the KIND, so no firm's
 * readers are opened to say it (the firm's own folder stays as its pen
 * keeps it).
 */
async function isMark(path: string, rowKnown = false): Promise<boolean> {
  if (!rowKnown && (await Template.findByPath(path)) === null) return false;
  const cls = await StuffApi.classForRef(path).catch(() => null);
  return cls !== null && (cls === Brand || cls.prototype instanceof Brand);
}

/**
 * ⭐ Is `path` a folder on the way to something `extents` holds (cms D5)?
 * The content listing names such a folder so a nested parcel's holder can
 * walk to it from the root — names only: nothing at the folder itself
 * becomes readable by it (a read still asks {@link canRead}).
 */
function leadsToHeld(path: string, extents: readonly string[]): boolean {
  const prefix = path === '/' ? '/' : `${path}/`;
  return extents.some((extent) => extent.startsWith(prefix));
}

/** A path with its trailing slashes dropped (the root stays `/`). */
function barePath(path: string): string {
  const bare = path.replace(/\/+$/, '');
  return bare === '' ? '/' : bare;
}

/**
 * ⭐ May the acting character write this leaf (cms D4)? Each tree's write
 * gate asked dry — the access token's write scope FIRST, as the write asks
 * it — so the **read only** chip says what the write would say. A wiki
 * page is never written here (`wiki edit` is its one writer).
 */
async function mayWriteLeaf(actor: Stuff, backend: CmsBackend, path: string): Promise<boolean> {
  if (backend === 'document' && isWikiPath(path)) return false;
  if (AccessApi.agentRefusal(WRITE_SCOPES[backend], path) !== null) return false;
  if (backend === 'content') return TemplateApi.mayWrite(path);
  if (backend === 'document') return DocumentApi.mayWrite(actor, path);
  const display = path === '/' ? SOURCE_ROOT_DISPLAY : SOURCE_ROOT_DISPLAY + path;
  return (await gateSourceWrite(actor, display)) === null;
}

/**
 * Every CMS path in the source tree, folders and files, `__tests__`
 * hidden as the tree hides them — the search's source arm (cms D2): a walk
 * of names, no file read.
 */
async function sourcePaths(): Promise<string[]> {
  const out: string[] = [];
  // Level by level, each level's folders listed side by side.
  let level = [sourceAbs('/')];
  while (level.length > 0) {
    const listed = await Promise.all(level.map(listSourceDir));
    level = [];
    for (const entries of listed) {
      for (const ent of entries) {
        if (isHiddenSourceEntry(ent.name)) continue;
        out.push(sourceCmsPath(ent.absolutePath));
        if (ent.isDir) level.push(ent.absolutePath);
      }
    }
  }
  return out;
}

/** One source folder's entries for the search's walk. */
async function listSourceDir(dir: string): Promise<Awaited<ReturnType<typeof SourceTreeApi.list>>> {
  try {
    return await SourceTreeApi.list(dir);
  } catch (err) {
    // A folder an access token does not reach holds nothing the search
    // may answer (D23); one removed since its parent was listed holds
    // nothing at all. Anything else is a real failure.
    if (err instanceof Refusal || (err as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw err;
  }
}

/** Every page and namespace path the wiki lists for the reader (the search's wiki arm). */
async function wikiPaths(): Promise<string[]> {
  const top = await WikiApi.listingAt(WIKI_ROOT);
  const out: string[] = [];
  for (const ns of top?.folders ?? []) {
    out.push(ns);
    out.push(...((await WikiApi.listingAt(ns))?.pages ?? []));
  }
  return out;
}

/**
 * ⭐ One rendering of a {@link FillDescription}, as lines an author reads.
 * Module-local because it is presentation for this subsystem's two REST
 * surfaces, and because the STRUCTURE already has one home
 * (`TemplateApi.describeFill`) — a second Api method to format it would
 * be a thin wrapper around a `map`.
 */
function fillLines(fill: FillDescription): string[] {
  const out: string[] = [];
  for (const f of fill.applies) {
    out.push(f.birthOnly ? `${f.field} (birth-only)` : f.field);
  }
  for (const key of fill.unapplied) out.push(`unapplied: ${key}`);
  for (const r of fill.remembers) out.push(`remembers: ${r.source}`);
  if (out.length === 0) out.push('nothing');
  return out;
}

/**
 * CmsLogic — the hot-reloadable logic singleton behind {@link CmsApi}.
 *
 * Lives at `/platform/idea/api/cms` (a stateless `Stuff` singleton, no backing
 * `Template`); `CmsApi`'s public statics forward here via
 * `StuffApi.singletonSync`. Any module that grabs this singleton and
 * calls a method other than through the Api gets `SecurityError`.
 *
 * Stateless (no `onCreate` override). It composes `SourceTreeApi`,
 * `TemplateApi`, `DocumentApi`, `HotReloadApi`, and `AccessApi`. ⭐ It
 * keeps no write gate and no version compare of its own (cms D6, W1):
 * a write names the version its writer read and hands it to the store's
 * own write funnel, which compares it inside that path's write section —
 * so the CMS, the shell, the Studio and the MCP lose a race the same
 * way, and the content tree's title gate is `TemplateApi`'s one gate.
 *
 * The `FromModule` gate is applied per public method, not at the class
 * level.
 *
 * @internal
 */
@Unshadowable
export class CmsLogic extends ApiLogic {
  /** See {@link CmsApi.listTree}. */
  @CallSecurity(CmsApiCallers)
  public async listTree(
    backend: CmsBackend,
    path: string
  ): Promise<CmsTreeListing> {
    agentGate(null, path);
    await gateRead(backend, backend === 'document' ? path : undefined);
    const listing = await this.listTreeImpl(backend, path);
    const actor = actingActor();
    const home = actor === null ? null : ParcelApi.homePathFor(actor.getIdentityPath());
    if (backend === 'document') {
      // ⭐ A home with nothing in it yet is still where its reader's first text goes.
      const way = home === null ? [] : ['/home', home];
      const missing = way.find((at) => at.slice(0, at.lastIndexOf('/')) === (barePath(path) === '/' ? '' : barePath(path)));
      if (missing !== undefined && !listing.entries.some((e) => e.path === missing)) {
        listing.entries.push({ backend, path: missing, name: lastSegment(missing), kind: 'folder' });
      }
      listing.writable = actor !== null && (await mayWriteLeaf(actor, backend, path));
    }
    // ⭐ `/home` lists the reader's OWN home and no other (owner, cms
    // /finalize) — in every tree: a character's home is not named to
    // anybody else. This supersedes, for the CMS, the documents' "every
    // folder is named" (privacy-holes D3).
    if (barePath(path) === '/home') {
      return { ...listing, entries: listing.entries.filter((entry) => home !== null && entry.path === home) };
    }
    // The document listing is already the reader's: `list` omits what they
    // may not read, and folder names are never private.
    if (backend === 'source' || backend === 'document') return listing;
    // Per-path pruning: a child the actor cannot read is not shown — but a
    // folder on the way to something they hold is named (cms D5).
    const held = await AccessApi.heldExtents(actor);
    const kept: CmsTreeEntry[] = [];
    for (const entry of listing.entries) {
      if (entry.kind === 'folder' && leadsToHeld(entry.path, held)) kept.push(entry);
      else if (await canRead(actor, entry.path)) kept.push(entry);
    }
    return { ...listing, entries: kept };
  }

  /** See {@link CmsApi.search}. */
  @CallSecurity(CmsApiCallers)
  public async search(query: string): Promise<CmsSearchResult> {
    const actor = requireCharacter(); // a reader with no character searches nothing
    const needle = query.trim().toLowerCase();
    if (needle === '') return { query, content: [], source: [], document: [] };
    // ⭐ Each arm keeps only what its tree's read rule admits, and only what
    // an access token's extent reaches (cms D23) — a path that fails is
    // never in the answer. The three arms run side by side. ⭐ And no arm
    // names another character's home (owner, cms /finalize): in the CMS a
    // player sees their own home and no other, as the `/home` listing does.
    const home = ParcelApi.homePathFor(actor.getIdentityPath());
    const ownOrNoHome = (path: string): boolean =>
      !path.startsWith('/home/') || (home !== null && (path === home || path.startsWith(`${home}/`)));
    const matches = (path: string): boolean =>
      path.toLowerCase().includes(needle) && ownOrNoHome(path) && AccessApi.agentRefusal(null, path) === null;
    const [content, source, document] = await Promise.all([
      this.searchContent(needle, matches),
      sourcePaths().then((paths) => paths.filter(matches)),
      this.searchDocuments(needle, matches),
    ]);
    return { query, content: content.sort(), source: source.sort(), document: document.sort() };
  }

  /**
   * The content arm (cms D2): the rows whose path holds the needle, asked of
   * the store by a path match (never the whole table), each through the
   * content read rule ({@link contentReader}).
   */
  private async searchContent(needle: string, matches: (path: string) => boolean): Promise<string[]> {
    // Browsing needs a character; the reader itself is derived in the rule.
    requireCharacter();
    const readable = this.contentReader();
    const rows = (await Template.findByPathInfix(needle, { ignoreCase: true })).filter((tpl) => matches(tpl.path));
    const verdicts = await Promise.all(rows.map(readable));
    return rows.filter((_, i) => verdicts[i]).map((tpl) => tpl.path);
  }

  /** See {@link CmsApi.readableRows}. */
  @CallSecurity(CmsApiCallers)
  public async readableRows(rows: readonly CmsRowRef[]): Promise<string[]> {
    // A public page renders for nobody: the rule's reader is then null.
    const readable = this.contentReader();
    const verdicts = await Promise.all(rows.map(readable));
    return rows.filter((_, i) => verdicts[i]).map((row) => row.path);
  }

  /** See {@link CmsApi.readableClasses}. */
  @CallSecurity(CmsApiCallers)
  public readableClasses(classes: readonly string[]): string[] {
    // The reader is derived, never told: the one acting, or nobody.
    const actor = actingActor();
    const home = actor === null ? null : ParcelApi.homePathFor(actor.getIdentityPath());
    return classes.filter(
      (cls) =>
        !cls.startsWith('/home/') ||
        (home !== null && (cls === home || cls.startsWith(`${home}/`))),
    );
  }

  /**
   * ⭐ The content read rule ({@link canRead}) asked of many rows at once,
   * for one reader. Memoized for the batch by the row's covering folder:
   * rows that share a parent share its zone's `protection`, so a broad
   * batch walks each folder's ancestors once, not once per row. With no
   * reader, only the open floor (`protection: anyone`) reads. The reader is
   * derived, never told (lint:actor-claims): the one acting, or nobody.
   */
  private contentReader(): (row: CmsRowRef) => Promise<boolean> {
    const actor = actingActor();
    const open = new Map<string, Promise<boolean>>();
    const openUnder = (folder: string): Promise<boolean> => {
      let known = open.get(folder);
      if (known === undefined) {
        known = zoneIsOpen(folder);
        open.set(folder, known);
      }
      return known;
    };
    const floor = async (row: CmsRowRef, parent: string): Promise<boolean> =>
      (await ZoneApi.isFolderClass(row.class)) ? zoneIsOpen(row.path) : openUnder(parent);
    if (actor === null) {
      return (row) => floor(row, row.path.slice(0, Math.max(row.path.lastIndexOf('/'), 1)));
    }
    // A mark is a rule of the row's CLASS, so it is asked once per class.
    const marks = new Map<string, Promise<boolean>>();
    const markClass = (path: string, cls: string): Promise<boolean> => {
      let known = marks.get(cls);
      if (known === undefined) {
        known = isMark(path, true);
        marks.set(cls, known);
      }
      return known;
    };
    // ⭐ The title answer, asked once per covering parcel AND folder (cms
    // W2b): `canAtPath` resolves the covering parcel's holder (groups,
    // positions, offices — the expensive half) and then the venue-records
    // carve-out, which reads the path up to its folder. Two rows with the
    // same covering parcel and the same folder therefore get one answer;
    // the self-home root, the one row-exact rung, is the `home` check
    // above it and never reaches here.
    const titles = new Map<string, Promise<boolean>>();
    const titleAt = (path: string, parent: string): Promise<boolean> => {
      const key = `${ParcelApi.coveringParcelOfSync(path)?.getExtent() ?? ''}\u0000${parent}`;
      let known = titles.get(key);
      if (known === undefined) {
        known = AccessApi.canAtPath(actor, 'read', path);
        titles.set(key, known);
      }
      return known;
    };
    const home = ParcelApi.homePathFor(actor.getIdentityPath());
    // The same rule as `canRead`, cheapest first: the open floor, their
    // home, a mark, then their title. ⭐ Every row is asked side by side
    // (W2b): the answers are memoized as promises, so rows that share a
    // folder, a class or a parcel wait on ONE read, and the reads of
    // different folders overlap instead of queueing.
    return async (row) => {
      const parent = row.path.slice(0, Math.max(row.path.lastIndexOf('/'), 1));
      return (
        (await floor(row, parent)) ||
        (home !== null && (row.path === home || row.path.startsWith(`${home}/`))) ||
        (await markClass(row.path, row.class)) ||
        (await titleAt(row.path, parent))
      );
    };
  }

  /**
   * The documents arm (cms D2): the store's path match (W2b — the store
   * matches, and its read rule runs on the matches only, so only what the
   * reader may read comes back) and the wiki's own listing. Through a token
   * held inside an extent, the store is matched from that extent — the one
   * folder the token may list at all.
   */
  private async searchDocuments(needle: string, matches: (path: string) => boolean): Promise<string[]> {
    const agent = ExecutionContextApi.getActingAgent();
    const docRoot = agent?.bounded() === true && agent.extent !== null ? agent.extent : '/';
    let docs: string[] = [];
    try {
      docs = (await DocumentApi.listMatching(docRoot, needle)).map((d) => d.getPath());
    } catch (err) {
      // A root the reader may not read lists nothing for them (D23).
      if (!(err instanceof Refusal)) throw err;
    }
    return [...docs, ...(await wikiPaths())].filter(matches);
  }

  /** See {@link CmsApi.locate}. */
  @CallSecurity(CmsApiCallers)
  public async locate(path?: string): Promise<CmsLocated> {
    let actor: Stuff;
    try {
      actor = requireCharacter();
    } catch (err) {
      if (err instanceof Refusal) return { ok: false, reason: 'cms-needs-character', facts: {} };
      throw err;
    }
    if (path === undefined || path.trim() === '') return { ok: true, nodes: [] };
    const at = barePath(path.trim());
    const nodes: CmsNodeRef[] = [];
    for (const backend of ['content', 'source', 'document'] as const) {
      if (await this.holdsReadably(actor, backend, at)) nodes.push({ backend, path: at });
    }
    if (nodes.length === 0) return { ok: false, reason: 'cms-nothing-at', facts: { path: path.trim() } };
    return { ok: true, nodes };
  }

  /**
   * Does `backend` hold something at `path` the actor may read (cms D3)? A
   * leaf or a folder; *denied* answers exactly as *absent*, so `locate`
   * never confirms a private path. Each tree's own read rule, the token's
   * extent first.
   */
  private async holdsReadably(actor: Stuff, backend: CmsBackend, path: string): Promise<boolean> {
    if (AccessApi.agentRefusal(null, path) !== null) return false;
    if (backend === 'content') {
      const exists = (await TemplateApi.row(path)) !== null || (await TemplateApi.rowsUnder(path)).length > 0;
      if (!exists) return false;
      return (await canRead(actor, path)) || leadsToHeld(path, await AccessApi.heldExtents(actor));
    }
    if (backend === 'source') {
      let abs: string;
      try {
        abs = sourceAbs(path);
      } catch (err) {
        if (err instanceof SourceTreeSandboxError) return false;
        throw err;
      }
      if (path.split('/').some(isHiddenSourceEntry)) return false;
      return (await SourceTreeApi.isDir(abs)) || (await SourceTreeApi.isFile(abs));
    }
    if (isWikiPath(path)) {
      return (await WikiApi.sourceAt(path)) !== null || (await WikiApi.listingAt(path)) !== null;
    }
    try {
      if ((await DocumentApi.read(path)) !== null) return true;
      // A document deeper down is in a folder here, so one level answers.
      if ((await DocumentApi.foldersUnder(path, { limit: 1 })).length > 0) return true;
      return (await DocumentApi.documentsIn(path)).length > 0;
    } catch (err) {
      // A path the reader may not read is a path that is not there (D3).
      if (err instanceof Refusal) return false;
      throw err;
    }
  }

  private async listTreeImpl(
    backend: CmsBackend,
    path: string
  ): Promise<CmsTreeListing> {
    if (backend === 'content') {
      // Immediate children of `path`. A child is either a real template doc
      // at depth+1, or a SYNTHETIC namespace folder for an intermediate
      // segment that has no template of its own (e.g. `/obj` is browsable
      // even though only `/platform/<branch>/X` templates exist) — without this, most
      // engine content is unreachable from the root.
      const descendants = await Template.findDescendants(path);
      const prefix = path === '/' ? '/' : path + '/';
      const realAtChild = new Map<string, Template>();
      const hasDeeper = new Set<string>();
      for (const tpl of descendants) {
        if (!tpl.path.startsWith(prefix)) continue;
        const remainder = tpl.path.slice(prefix.length);
        if (remainder.length === 0) continue;
        const slash = remainder.indexOf('/');
        const seg = slash === -1 ? remainder : remainder.slice(0, slash);
        const childPath = (path === '/' ? '' : path) + '/' + seg;
        if (slash === -1) realAtChild.set(childPath, tpl);
        else hasDeeper.add(childPath);
      }
      const entries: CmsTreeEntry[] = [];
      for (const childPath of new Set([
        ...realAtChild.keys(),
        ...hasDeeper,
      ])) {
        const tpl = realAtChild.get(childPath);
        const kind: CmsNodeKind = !tpl
          ? 'folder' // synthetic namespace node — no template doc here
          : (await ZoneApi.isFolderClass(tpl.class)) || hasDeeper.has(childPath)
            ? 'folder'
            : 'leaf';
        entries.push({
          backend: 'content',
          path: childPath,
          name: lastSegment(childPath),
          kind,
          ...(kind === 'leaf' && tpl ? { version: tpl.getVersion().toString() } : {}),
        });
      }
      // Folders first, then leaves; alphabetical within each.
      entries.sort((a, b) =>
        a.kind === b.kind
          ? a.name.localeCompare(b.name)
          : a.kind === 'folder'
            ? -1
            : 1
      );
      return { backend, path, entries };
    }
    if (backend === 'document' && isWikiPath(path)) {
      const wiki = await WikiApi.listingAt(path);
      const entries: CmsTreeEntry[] = [
        ...(wiki?.folders ?? []).map((p) => ({ backend, path: p, name: lastSegment(p), kind: 'folder' as const })),
        ...(wiki?.pages ?? []).map((p) => ({ backend, path: p, name: lastSegment(p), kind: 'leaf' as const })),
      ];
      return { backend, path, entries };
    }
    if (backend === 'document') {
      // Immediate children of `path` over the path-addressed document
      // store: a doc one segment deep is a leaf; the folders are named by
      // the path index, whatever lies in them (the content tree's namespace
      // folders). Nothing deeper is loaded.
      const leafAtChild = new Map((await DocumentApi.documentsIn(path)).map((doc) => [doc.getPath(), doc]));
      // ⭐ Every folder is named, whoever may read inside it (D3).
      const folders = new Set<string>(await DocumentApi.foldersUnder(path));
      // The wiki's pages are in its own store; its root is a folder here.
      if (path === '/') folders.add(WIKI_ROOT);
      const entries: CmsTreeEntry[] = [];
      for (const childPath of new Set([...leafAtChild.keys(), ...folders])) {
        const doc = leafAtChild.get(childPath);
        const isFolder = folders.has(childPath);
        entries.push({
          backend: 'document',
          path: childPath,
          name: lastSegment(childPath),
          kind: isFolder ? 'folder' : 'leaf',
          // ⭐ On a folder too: a text's head stands over its parts, and opens.
          ...(doc ? { version: doc.getVersion().toString() } : {}),
        });
      }
      entries.sort((a, b) =>
        a.kind === b.kind
          ? a.name.localeCompare(b.name)
          : a.kind === 'folder'
            ? -1
            : 1
      );
      return { backend, path, entries };
    }
    // source — rooted at the mudlib; test folders hidden. ⭐ No version
    // per file (#342): a version is the bytes' fingerprint, and reading
    // every file to list a folder made a large folder slow. `read` and
    // `stat` report it, where the bytes are in hand.
    const abs = sourceAbs(path);
    const dirEntries = await SourceTreeApi.list(abs);
    const entries: CmsTreeEntry[] = [];
    for (const ent of dirEntries) {
      if (isHiddenSourceEntry(ent.name)) continue;
      entries.push({
        backend: 'source',
        path: sourceCmsPath(ent.absolutePath),
        name: ent.name,
        kind: (ent.isDir ? 'folder' : 'leaf') as CmsNodeKind,
      });
    }
    return { backend, path, entries };
  }

  /** See {@link CmsApi.read}. */
  @CallSecurity(CmsApiCallers)
  public async read(
    backend: CmsBackend,
    path: string,
    form: CmsRowForm = 'json'
  ): Promise<CmsReadResult> {
    refuseRowFormOff(backend, form);
    agentGate(null, path);
    await gateRead(backend, path);
    if (backend === 'content') {
      const tpl = await Template.findByPath(path);
      if (!tpl) {
        throw new CmsError('not-found', `no template at ${path}`);
      }
      if (await ZoneApi.isFolderClass(tpl.class)) {
        throw new CmsError(
          'invalid',
          'folders have no editable body; list it instead'
        );
      }
      const fill = await TemplateApi.describeFill({ path: tpl.path });
      return {
        backend,
        path,
        kind: 'leaf',
        writable: await mayWriteLeaf(requireCharacter(), backend, path),
        // ⚠ The editable body is the RAW row — what this row itself
        // states. Handing back the merged data would mean the first
        // save flattened every inherited value into the child.
        // ⭐ The YAML form is the whole row as an author writes it in a
        // pack (mcp D14); the JSON form is its `data`, the editor's.
        body:
          form === 'yaml'
            ? YAML.stringify(tpl.ownRow())
            : JSON.stringify(tpl.own.data, null, 2),
        language: form === 'yaml' ? 'yaml' : 'json',
        form,
        version: tpl.getVersion().toString(),
        templateMeta: {
          // The EFFECTIVE class: the Studio composer is describing what
          // this row clones into, which a child gets from its parent.
          class: tpl.class,
          ...(tpl.extends !== undefined ? { extends: tpl.extends } : {}),
          ...(tpl.chain.length > 0 ? { chain: [...tpl.chain] } : {}),
          ...(tpl.isAbstract() ? { abstract: true as const } : {}),
          // ⭐ A removal is part of what this row says about itself; the
          // body (raw) carries the marker, this carries what it resolved to.
          ...(Object.keys(tpl.removed).length > 0
            ? {
                removed: Object.fromEntries(
                  Object.entries(tpl.removed).map(([f, list]) => [f, list.map((r) => ({ ...r }))]),
                ),
              }
            : {}),
          // ⭐ In place of the dropped `hydratorClass`: what will actually
          // fill an instance of this row in. The old field looked like it
          // answered this and did not — it named a strategy, with one
          // value, and said nothing about which of the author's keys land.
          fill: fillLines(fill),
        },
      };
    }
    if (backend === 'document' && isWikiPath(path)) {
      const page = await WikiApi.sourceAt(path);
      if (!page) throw new CmsError('not-found', `no wiki page at ${path}`);
      return {
        backend,
        path,
        kind: 'leaf',
        body: page.body,
        language: 'markdown',
        version: new ContentVersion({ bytes: page.body }).toString(),
        writable: false,
        // ⭐ A wiki page opens in the reading card by its own ref (cms D4b).
        card: `wiki ${page.ref}`,
      };
    }
    if (backend === 'document') {
      const doc = await DocumentApi.read(path);
      if (!doc) throw new CmsError('not-found', `no document at ${path}`);
      // The record's `kind` drives the editable body + editor language
      // (script → plain-text source; other kinds → pretty-printed JSON).
      const { body, language } = documentBody(doc);
      // ⭐ Which card opens this kind is the card's to say (cms D4b).
      const card = CardApi.openerFor(doc.getKind(), path, doc.getData());
      return {
        backend,
        path,
        kind: 'leaf',
        body,
        language,
        version: doc.getVersion().toString(),
        writable: await mayWriteLeaf(requireCharacter(), backend, path),
        ...(card !== null ? { card } : {}),
        documentKind: kindShown(doc.getKind()),
        ...(await ownerTold(path)),
      };
    }
    // source — rooted at the mudlib
    const abs = sourceAbs(path);
    if (await SourceTreeApi.isDir(abs)) {
      throw new CmsError(
        'invalid',
        'directories have no editable body; list it instead'
      );
    }
    if (!(await SourceTreeApi.isFile(abs))) {
      throw new CmsError('not-found', `no file at ${path}`);
    }
    const body = await SourceTreeApi.read(abs);
    return {
      backend,
      path,
      kind: 'leaf',
      body,
      language: languageForPath(path),
      version: new ContentVersion({ bytes: body }).toString(),
      writable: await mayWriteLeaf(requireCharacter(), backend, path),
    };
  }

  /** See {@link CmsApi.stat}. */
  @CallSecurity(CmsApiCallers)
  public async stat(
    backend: CmsBackend,
    path: string
  ): Promise<CmsStatResult> {
    agentGate(null, path);
    await gateRead(backend, path);
    if (backend === 'content') {
      const tpl = await Template.findByPath(path);
      if (!tpl) {
        return { backend, path, exists: false, version: ContentVersion.ABSENT };
      }
      const isFolder = await ZoneApi.isFolderClass(tpl.class);
      return {
        backend,
        path,
        exists: true,
        kind: isFolder ? 'folder' : 'leaf',
        ...(isFolder ? {} : { version: tpl.getVersion().toString() }),
      };
    }
    if (backend === 'document' && isWikiPath(path)) {
      const page = await WikiApi.sourceAt(path);
      if (page) return { backend, path, exists: true, kind: 'leaf', version: new ContentVersion({ bytes: page.body }).toString() };
      return (await WikiApi.listingAt(path)) !== null
        ? { backend, path, exists: true, kind: 'folder' }
        : { backend, path, exists: false, version: ContentVersion.ABSENT };
    }
    if (backend === 'document') {
      const doc = await DocumentApi.read(path);
      const owner = await ownerTold(path);
      return doc
        ? {
            backend,
            path,
            exists: true,
            kind: 'leaf',
            version: doc.getVersion().toString(),
            ...owner,
          }
        : { backend, path, exists: false, version: ContentVersion.ABSENT, ...owner };
    }
    // source — rooted at the mudlib
    const abs = sourceAbs(path);
    if (await SourceTreeApi.isDir(abs)) {
      return { backend, path, exists: true, kind: 'folder' };
    }
    if (await SourceTreeApi.isFile(abs)) {
      return {
        backend,
        path,
        exists: true,
        kind: 'leaf',
        version: new ContentVersion({ bytes: await SourceTreeApi.read(abs) }).toString(),
      };
    }
    return { backend, path, exists: false, version: ContentVersion.ABSENT };
  }

  /** See {@link CmsApi.write}. */
  @CallSecurity(CmsApiCallers)
  public async write(
    backend: CmsBackend,
    path: string,
    body: string,
    version: string,
    form: CmsRowForm = 'json',
    kind?: string
  ): Promise<CmsWriteResult> {
    // The acting principal is derived from context inside the private
    // writers (via the gate helpers), never passed by the caller.
    refuseRowFormOff(backend, form);
    // Only a document has a kind; said of anything else it is refused, never ignored.
    if (kind !== undefined && backend !== 'document') throw new CmsError('invalid', 'bad write request');
    // ⭐ G8 (paths W10): a wiki page is read-only here — its revision log,
    // summary and edit gate are the `wiki` verb's.
    if (backend === 'document' && isWikiPath(path)) {
      throw new CmsError('denied', `${path} is a wiki page, read-only here: \`wiki edit\` writes it`);
    }
    const actor = actingActor();
    agentGate(WRITE_SCOPES[backend], path);
    // ⭐ A write names the version it READ (mcp D8), so the writer must be
    // one who may read it — and a refused stale write never tells a
    // fingerprint to someone the read gate would not.
    await gateRead(backend, path);
    // ⭐ The version is compared by the store's own write funnel, inside
    // that path's write section (cms D6) — never here.
    if (backend === 'content') return this._writeContent(actor, path, body, form, version);
    if (backend === 'document') return this._writeDocument(path, body, version, kind);
    return this._writeSource(actor, path, body, version);
  }

  /** See {@link CmsApi.documentKinds}. */
  @CallSecurity(CmsApiCallers)
  public documentKinds(): CmsDocumentKind[] {
    requireCharacter();
    return this.makeable().map(kindShown);
  }

  /** The names of the kinds a person may make: a script's, then each declared `authored`. */
  private makeable(): string[] {
    return [SCRIPT_KIND, ...DocumentApi.kinds().declared().filter((k) => k.isAuthored()).map((k) => k.getName()).sort()];
  }

  /**
   * ⭐ The kind a write at `path` is of: the one the document there is, or for
   * a new one the one the writer named. ⛔ Nothing is guessed: a new document
   * with no kind, or one a person may not make, and a kind that is not the
   * stored document's, are refused.
   */
  private kindToWrite(existing: StoredDocument | null, named: string | undefined): string {
    if (existing !== null) {
      const is = existing.getKind();
      if (named === undefined || named === is) return is;
      throw new CmsError('invalid', `Nothing was saved: this is ${GrammarApi.articleFor(is)} ${is}, and the write says ${named}.`);
    }
    const makeable = this.makeable();
    if (named !== undefined && makeable.includes(named)) return named;
    throw new CmsError('invalid', `Nothing was saved: say what kind of document it is. You can make: ${makeable.join(', ')}.`);
  }

  /**
   * Document write, routed by the record's `kind` ({@link kindToWrite}). A
   * **script** goes through
   * `ScriptApi.saveScript`, the script chokepoint: it persists the source as
   * `kind: 'msh'` `data: { source }`, gates on owner access, records provenance,
   * and runs the script go-live (invalidate the AST cache). Any other kind
   * writes its JSON body via `DocumentApi.save`, whose gate, shape and meaning
   * checks are the ones every save of that kind passes. A denial surfaces as
   * `CmsError('denied')`; a body that is not JSON, or that its kind will not
   * read, as `CmsError('invalid')`. Both derive the actor from context
   * (anti-spoof).
   */
  private async _writeDocument(
    path: string,
    body: string,
    version: string,
    named: string | undefined
  ): Promise<CmsWriteResult> {
    const existing = await DocumentApi.read(path);
    // A writer who read a document that is gone since is told that, before they
    // are asked what kind a new one would be.
    const gone = existing === null ? new ContentVersion(null).staleFor(version) : null;
    if (gone !== null) throw gone;
    const kind = this.kindToWrite(existing, named);
    if (kind === SCRIPT_KIND) {
      let saved: string;
      try {
        saved = await ScriptApi.saveScript(path, body, version);
      } catch (err) {
        if (isStale(err)) throw err;
        throw new CmsError('denied', (err as Error).message);
      }
      return {
        backend: 'document',
        path,
        version: saved,
        reloaded: true,
        reloadDetail: 're-resolves on next invocation',
      };
    }
    let data: Record<string, unknown>;
    try {
      const parsed = JSON.parse(body) as unknown;
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('body must be a JSON object');
      }
      data = parsed as Record<string, unknown>;
    } catch (err) {
      throw new CmsError('invalid', `a ${kind} is saved as JSON: ${(err as Error).message}`);
    }
    let saved: string;
    try {
      saved = await DocumentApi.save(path, kind, data, version);
    } catch (err) {
      if (isStale(err)) throw err;
      const unreadable = err instanceof Refusal && err.reason === 'invalid-document';
      throw new CmsError(unreadable ? 'invalid' : 'denied', (err as Error).message);
    }
    return { backend: 'document', path, version: saved, reloaded: false };
  }

  /**
   * Content write: parse → gate → persist → re-hydrate live instances.
   * The JSON form (the editor's) edits `data` only, so the existing row's
   * RAW `class`/`extends` round-trip unchanged, and it cannot create (it
   * names no class). The YAML form (mcp D14) is the whole row as an
   * author writes it: on an existing row it replaces the row, and at a
   * path with no row it CREATES. ⭐ Both go through
   * `TemplateApi.writeTemplate`, the shell's `edit -c` door, under that
   * door's own title gate — the content tree's ONE gate (cms W1, #350) —
   * naming the version the editor read, which the row's write funnel
   * compares. Naming a class is a content field decided by
   * title, as from `edit --class` (access.md § the code-trust lockdown).
   *
   * Private — not gated; reached only from the gated `write` on the
   * same proxy receiver.
   */
  private async _writeContent(
    actor: Stuff | null,
    path: string,
    body: string,
    form: CmsRowForm,
    version: string
  ): Promise<CmsWriteResult> {
    AccessApi.requireActor(actor);
    const existing = await Template.findByPath(path);
    let spec: TemplateSpec;
    if (form === 'yaml') {
      spec = parseRow(body);
    } else {
      let data: Record<string, unknown>;
      try {
        const parsed = JSON.parse(body) as unknown;
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('body must be a JSON object');
        }
        data = parsed as Record<string, unknown>;
      } catch (err) {
        throw new CmsError('invalid', (err as Error).message);
      }
      if (!existing) {
        throw new CmsError(
          'not-found',
          `no template at ${path} (the JSON form edits a row's data; create a row in the YAML form)`
        );
      }
      // ⭐ The RAW row round-trips. The editor edits `data` only, and a
      // child states no class — writing back the EFFECTIVE class would
      // flatten it into a copy of its parent at the first CMS save.
      spec = {
        class: existing.own.class,
        extends: existing.extends,
        abstract: existing.isAbstract(),
        data,
      };
    }

    // ⭐ The title gate FIRST — the write door's own, asked dry
    // (`writeTemplate` asks it again) — so a writer who may not write here
    // loads nothing and learns nothing of which classes load.
    if (!(await TemplateApi.mayWrite(path))) {
      throw new CmsError('denied', `you don't have permission to write there${await heldByWords(path)}`);
    }

    // A YAML row may name a class (D14). One that does not load is refused
    // here, at the authoring door, as a dangling `extends` is: saved, it
    // would go live as a place nobody can enter.
    if (form === 'yaml' && spec.class !== undefined && spec.class !== existing?.own.class) {
      try {
        await StuffApi.loadClassByPath(spec.class);
      } catch {
        throw new CmsError('invalid', `there is no class ${spec.class}`);
      }
    }

    // Reject content that references a non-existent brain before it
    // can go live (the save-gate half of brain-path validation).
    await validateBehaviorPaths(spec.data);

    // ⭐ One door for a create and an edit: its own title gate, and the
    // version compare inside the row's write section (cms D6).
    let wrote: TemplateWrite;
    try {
      wrote = await TemplateApi.writeTemplate(path, spec, version);
    } catch (err) {
      if (err instanceof TemplateError) throw new CmsError('invalid', err.message);
      throw err;
    }
    if (!wrote.ok) {
      throw new CmsError('denied', `you don't have permission to write there${await heldByWords(path)}`);
    }
    const saved = wrote.version ?? (await Template.findByPath(path))?.getVersion().toString() ?? ContentVersion.ABSENT;
    if (!existing) {
      return {
        backend: 'content',
        path,
        version: saved,
        reloaded: false,
        reloadDetail: 'created',
      };
    }

    // Go-live: re-hydrate every live clone at this path so the new
    // `data` is observable in the running world.
    // ⚠⚠ `findByIdentityPath`, BY NAME: widening this to the row read
    // would re-hydrate every MINTED instance of the row from the seed's
    // `data` on a CMS save (the go-live-resets-live-state hazard). A
    // stamped clone's state belongs to its own record.
    const live = StuffApi.findByIdentityPath(path);
    for (const instance of live) {
      await TemplateApi.restoreFromTemplate(instance);
    }
    return {
      backend: 'content',
      path,
      version: saved,
      reloaded: live.length > 0,
      reloadDetail: `re-hydrated ${live.length} live instance(s)`,
    };
  }

  /**
   * Source write: gate → resolve → write bytes → `HotReloadApi.reload`.
   * A reload failure (compile error) leaves the file persisted but not
   * live; surface both rather than 500.
   *
   * Private — not gated; reached only from the gated `write` on the
   * same proxy receiver.
   */
  private async _writeSource(
    actor: Stuff | null,
    path: string,
    body: string,
    version: string
  ): Promise<CmsWriteResult> {
    // Gate on the mud-rooted source location (the one write predicate,
    // before any filesystem work).
    const display =
      path === '/' ? SOURCE_ROOT_DISPLAY : SOURCE_ROOT_DISPLAY + path;
    const denial = await gateSourceWrite(actor, display);
    if (denial) throw new CmsError('denied', denial);

    // sourceAbs throws SourceTreeSandboxError on escape (mud boundary or
    // sandbox) — let it propagate; the REST layer maps it to 400.
    const abs = sourceAbs(path);
    if (await SourceTreeApi.isDir(abs)) {
      throw new CmsError(
        'invalid',
        'directories have no editable body; list it instead'
      );
    }
    // The version is compared by the file's write funnel (cms D6).
    const saved = await SourceTreeApi.write(abs, body, version);

    // Type-check the saved file out of process, in the background: the
    // swap below never waits on it, and the live author push carries the
    // verdict (tsx strips types, so the reload alone cannot).
    if (abs.endsWith('.ts')) {
      void DiagnosticApi.typecheck(abs, { live: true }).catch((err: Error) =>
        console.warn(`type-check of ${abs} not run: ${err.message}`)
      );
    }

    try {
      await HotReloadApi.reload(abs);
    } catch (err) {
      return {
        backend: 'source',
        path,
        version: saved,
        reloaded: false,
        reloadDetail: (err as Error).message,
      };
    }
    return {
      backend: 'source',
      path,
      version: saved,
      reloaded: true,
      reloadDetail: 'reloaded module',
    };
  }
}

// Re-export so the sandbox error type is reachable for narrowing at the
// REST boundary without importing api/source-tree there.
export { SourceTreeSandboxError };
