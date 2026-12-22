// CmsLogic — the hot-reloadable logic singleton behind CmsApi. (Doc
// comment lives on the class declaration below so @internal lands on the
// reflection TypeDoc emits, not on the module.)

import { createHash } from 'crypto';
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
import { ZoneApi } from '../../../api/zone';
import { StuffApi } from '../../../api/stuff';
import { ScriptApi } from '../../../api/script';
import { DocumentApi } from '../../../api/document';
import { WikiApi } from '../../../api/wiki';
import { DialogueTreeSchema } from '../../../lib/npc/tree';
import { Template } from '../../../lib/stuff/Template';
import Brand from '../corpo/Brand';
import { StoredDocument } from '../../../lib/document/StoredDocument';
import { Zone } from '../../../lib/zone/Zone';
import { CmsError } from '../../../api/cms';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { TokenScope } from '../../../lib/identity/AccessToken';
import type { TemplateSpec } from '../../../lib/stuff/Template';
import { CMS_ABSENT_VERSION } from '@saxonberg/types';
import type {
  CmsBackend,
  CmsNodeKind,
  CmsRowForm,
  CmsTreeEntry,
  CmsTreeListing,
  CmsReadResult,
  CmsStatResult,
  CmsWriteResult,
} from '@saxonberg/types';

/** The document kind a script is stored as (declared at `/platform/kinds/shell/msh`). */
const SCRIPT_KIND = 'msh';

const CmsApiCallers = SecurityPolicies.FromModule('/api/cms#CmsApi');

/** What a private writer returns: the result before its new version. */
type CmsWritten = Omit<CmsWriteResult, 'version'>;

/** How many hex digits of the sha256 a version keeps (mcp D8). */
const VERSION_DIGITS = 12;

/**
 * JSON with every object's keys sorted, so a version does not move when
 * nothing but the stored key order did (Mongo and a pack file may order a
 * row's keys differently). `undefined` drops, as in `JSON.stringify`.
 */
function canonical(value: unknown): string {
  const norm = (v: unknown): unknown => {
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(norm);
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(v as Record<string, unknown>).sort()) {
      out[k] = norm((v as Record<string, unknown>)[k]);
    }
    return out;
  };
  return JSON.stringify(norm(value));
}

/**
 * ⭐ THE version function (mcp D8): the first {@link VERSION_DIGITS} hex
 * digits of a sha256 over the stored thing's preimage — a content row's
 * canonical raw row ({@link rowOf}), a document's canonical `{ kind, data }`,
 * a source file's bytes. Nothing is counted or stored, so every writer of
 * the thing moves it without knowing versions exist.
 */
function versionOf(preimage: string): string {
  return createHash('sha256')
    .update(preimage)
    .digest('hex')
    .slice(0, VERSION_DIGITS);
}

/**
 * A content row as an author writes it in a pack — what this row ITSELF
 * states (`own`), never the effective, merged values: `class` and
 * `extends` when present, `abstract` when true, `data`. Both the YAML
 * form and the version read this, so the two forms see one version.
 */
function rowOf(tpl: Template): TemplateSpec {
  const row: TemplateSpec = { data: tpl.own.data };
  if (tpl.own.class) row.class = tpl.own.class;
  if (tpl.extends) row.extends = tpl.extends;
  if (tpl.isAbstract()) row.abstract = true;
  // Key order as an author writes it: class, extends, abstract, data.
  const { data, ...head } = row;
  return { ...head, data };
}

/** A content row's version. */
function rowVersion(tpl: Template): string {
  return versionOf(canonical(rowOf(tpl)));
}

/** A stored document's version. */
function documentVersion(doc: StoredDocument): string {
  return versionOf(canonical({ kind: doc.getKind(), data: doc.getData() }));
}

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
 * The refusal a stale write meets — the transcript's words verbatim
 * (mcp requirements), carrying the version now stored.
 */
function staleError(current: string): CmsError {
  return new CmsError(
    'stale',
    `Not saved: changed since you read it (now version ${current}). Read it again.`,
    { version: current }
  );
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
 * Content-tree write gate — verbatim from
 * `WriteController._gateContentWrite`. Live-at-path Zone →
 * `canMutateZone`; else `can(actor, 'write', liveAtTarget)`.
 * Returns null on allow, a human-readable reason on deny.
 */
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
 * ⭐ Who holds title over `path`, as a content-write refusal names them —
 * ` — it is held by the Surveyor General (Dana)` — so the refused author
 * knows whose pen it is (paths W11; the W6 source-write refusal's shape).
 * A seat in its words, a group or an organization by name; `''` for a
 * person's title (a holder a line never names) and for no title at all.
 */
async function heldByWords(path: string): Promise<string> {
  const holder = await ParcelApi.ownerOf(path);
  if (holder === null) return '';
  if (holder.kind === 'office') return ` — it is held by ${await CompactApi.seatWords(holder.office)}`;
  if (holder.kind === 'group') return ` — it is held by ${await GroupApi.nameOf(holder.path)}`;
  if (holder.kind === 'organization') {
    const org = await StuffApi.singleton(holder.templatePath).catch(() => null);
    return org !== null && MixinApi.isOrganization(org) && org.getName() !== '' ? ` — it is held by ${org.getName()}` : '';
  }
  return '';
}

async function gateContentWrite(
  actor: Stuff | null,
  target: string
): Promise<string | null> {
  // who is acting must be who is named (call-security pass D5)
  AccessApi.requireActor(actor);
  // ⭐ A row that is a KIND has many live instances (coin, a coat): the
  // write is to the row, so the row's covering title answers — never the
  // singleton read, which threw "expected singleton" into a 500 (W8 drive).
  // (None live is the same question: the row's title, never `can(…, null)`,
  // which refused a titled author's write to a kind nobody had cloned yet.)
  const filed = StuffApi.findByIdentityPath<Stuff>(target);
  if (filed.length !== 1) {
    return (await AccessApi.canAtPath(actor, 'write-template', target))
      ? null
      : `you don't have permission to write there${await heldByWords(target)}`;
  }
  const liveAtTarget = filed[0]!;
  if (liveAtTarget instanceof Zone) {
    if (!(await AccessApi.canMutateZone(actor, liveAtTarget))) {
      return `you don't have permission to mutate that zone${await heldByWords(target)}`;
    }
    return null;
  }
  if (!(await AccessApi.can(actor, 'write', liveAtTarget))) {
    return `you don't have permission to write there${await heldByWords(target)}`;
  }
  return null;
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
 * Read/list gate on the context-derived actor. Source is OPEN to any
 * signed-in avatar (wizard-axis D14 — reading is not authoring; the
 * backend is sandboxed to the mud root by `sourceAbs`, so no secret is
 * reachable); content (templates) and document (the owned-JSON store)
 * are PER PATH (content-packs wave 3 — everyone is an author): `read`
 * refuses a path the actor cannot read, `listTree` prunes the children
 * they cannot. Throws `CmsError('denied')` (null actor fails closed).
 */
async function gateRead(backend: CmsBackend, path?: string): Promise<void> {
  const actor = actingActor();
  if (backend === 'source') {
    if (actor === null) {
      throw new CmsError('denied', 'sign in to browse source');
    }
    return;
  }
  if (backend === 'document') {
    // ⭐ The document store's one read rule (privacy-holes D3), the same the
    // shell's `cat` and `ls` meet. A null actor still reads nothing here.
    if (actor === null) throw new CmsError('denied', 'sign in to browse documents');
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
  const home = ParcelApi.homePathFor(actor.getIdentityPath());
  if (home !== null && (path === home || path.startsWith(`${home}/`))) return true;
  if (await AccessApi.canAtPath(actor, 'read', path)) return true;
  if (await isMark(path)) return true;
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
async function isMark(path: string): Promise<boolean> {
  if ((await Template.findByPath(path)) === null) return false;
  const cls = await StuffApi.classForRef(path).catch(() => null);
  return cls !== null && (cls === Brand || cls.prototype instanceof Brand);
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
 * Stateless but for one thing (no `onCreate` override): the in-flight
 * write per `backend:path`, the serial section a versioned write's compare
 * and write share (mcp D8). It composes
 * `SourceTreeApi`, `TemplateApi`, `HotReloadApi`, and `AccessApi`. The
 * write gates mirror `WriteController._gateContentWrite` /
 * `_gateSourceWrite` verbatim and live as module-private free
 * functions (no intra-singleton self-calls, same pattern as
 * `SourceTreeLogic`'s `sandboxRoot()`).
 *
 * The `FromModule` gate is applied per public method, not at the class
 * level.
 *
 * @internal
 */
@Unshadowable
export class CmsLogic extends ApiLogic {
  /**
   * The tail of each `backend:path`'s write queue — a write's compare and
   * its write run after the one before it settles, so two writers naming
   * one version cannot both land. An entry is dropped when its queue
   * drains.
   */
  private writeQueues: Map<string, Promise<unknown>> = new Map();

  /** See {@link CmsApi.listTree}. */
  @CallSecurity(CmsApiCallers)
  public async listTree(
    backend: CmsBackend,
    path: string
  ): Promise<CmsTreeListing> {
    agentGate(null, path);
    await gateRead(backend, backend === 'document' ? path : undefined);
    const listing = await this.listTreeImpl(backend, path);
    // The document listing is already the reader's: `list` omits what they
    // may not read, and folder names are never private.
    if (backend === 'source' || backend === 'document') return listing;
    // Per-path pruning: a child the actor cannot read is not shown.
    const actor = actingActor();
    const kept: CmsTreeEntry[] = [];
    for (const entry of listing.entries) {
      if (await canRead(actor, entry.path)) kept.push(entry);
    }
    return { ...listing, entries: kept };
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
          ...(kind === 'leaf' && tpl ? { version: rowVersion(tpl) } : {}),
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
      // store: a doc one segment deep is a leaf; a deeper one contributes
      // a synthetic folder (mirrors the content tree's namespace folders).
      const docs = await DocumentApi.list(path);
      const prefix = path === '/' ? '/' : path + '/';
      const leafAtChild = new Map<string, StoredDocument>();
      // ⭐ Every folder is named, whoever may read inside it (D3).
      const folders = new Set<string>(await DocumentApi.foldersUnder(path));
      // The wiki's pages are in its own store; its root is a folder here.
      if (path === '/') folders.add(WIKI_ROOT);
      for (const doc of docs) {
        if (!doc.getPath().startsWith(prefix)) continue;
        const remainder = doc.getPath().slice(prefix.length);
        if (remainder.length === 0) continue;
        const slash = remainder.indexOf('/');
        const seg = slash === -1 ? remainder : remainder.slice(0, slash);
        const childPath = (path === '/' ? '' : path) + '/' + seg;
        if (slash === -1) leafAtChild.set(childPath, doc);
        else folders.add(childPath);
      }
      const entries: CmsTreeEntry[] = [];
      for (const childPath of new Set([...leafAtChild.keys(), ...folders])) {
        const doc = leafAtChild.get(childPath);
        const isFolder = folders.has(childPath);
        entries.push({
          backend: 'document',
          path: childPath,
          name: lastSegment(childPath),
          kind: isFolder ? 'folder' : 'leaf',
          ...(!isFolder && doc ? { version: documentVersion(doc) } : {}),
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
        // ⚠ The editable body is the RAW row — what this row itself
        // states. Handing back the merged data would mean the first
        // save flattened every inherited value into the child.
        // ⭐ The YAML form is the whole row as an author writes it in a
        // pack (mcp D14); the JSON form is its `data`, the editor's.
        body:
          form === 'yaml'
            ? YAML.stringify(rowOf(tpl))
            : JSON.stringify(tpl.own.data, null, 2),
        language: form === 'yaml' ? 'yaml' : 'json',
        form,
        version: rowVersion(tpl),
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
      return { backend, path, kind: 'leaf', body: page.body, language: 'markdown', version: versionOf(page.body) };
    }
    if (backend === 'document') {
      const doc = await DocumentApi.read(path);
      if (!doc) throw new CmsError('not-found', `no document at ${path}`);
      // The record's `kind` drives the editable body + editor language
      // (script → plain-text source; other kinds → pretty-printed JSON).
      const { body, language } = documentBody(doc);
      return {
        backend,
        path,
        kind: 'leaf',
        body,
        language,
        version: documentVersion(doc),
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
      version: versionOf(body),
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
        return { backend, path, exists: false, version: CMS_ABSENT_VERSION };
      }
      const isFolder = await ZoneApi.isFolderClass(tpl.class);
      return {
        backend,
        path,
        exists: true,
        kind: isFolder ? 'folder' : 'leaf',
        ...(isFolder ? {} : { version: rowVersion(tpl) }),
      };
    }
    if (backend === 'document' && isWikiPath(path)) {
      const page = await WikiApi.sourceAt(path);
      if (page) return { backend, path, exists: true, kind: 'leaf', version: versionOf(page.body) };
      return (await WikiApi.listingAt(path)) !== null
        ? { backend, path, exists: true, kind: 'folder' }
        : { backend, path, exists: false, version: CMS_ABSENT_VERSION };
    }
    if (backend === 'document') {
      const doc = await DocumentApi.read(path);
      return doc
        ? {
            backend,
            path,
            exists: true,
            kind: 'leaf',
            version: documentVersion(doc),
          }
        : { backend, path, exists: false, version: CMS_ABSENT_VERSION };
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
        version: versionOf(await SourceTreeApi.read(abs)),
      };
    }
    return { backend, path, exists: false, version: CMS_ABSENT_VERSION };
  }

  /** See {@link CmsApi.write}. */
  @CallSecurity(CmsApiCallers)
  public async write(
    backend: CmsBackend,
    path: string,
    body: string,
    version: string,
    form: CmsRowForm = 'json'
  ): Promise<CmsWriteResult> {
    // The acting principal is derived from context inside the private
    // writers (via the gate helpers), never passed by the caller.
    refuseRowFormOff(backend, form);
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
    // ⭐ Keyed on the path as the backend resolves it: two spellings of one
    // source file (`/a/../b.ts`, `/b.ts`) share one section. Rows and
    // documents are found by their exact path, so it is already theirs.
    const section = backend === 'source' ? `source:${sourceAbs(path)}` : `${backend}:${path}`;
    return this._serially(section, async () => {
      const current = await this._currentVersion(backend, path);
      if (current !== version) throw staleError(current);
      const written =
        backend === 'content'
          ? await this._writeContent(actor, path, body, form)
          : backend === 'document'
            ? await this._writeDocument(path, body)
            : await this._writeSource(actor, path, body);
      return {
        ...written,
        version: await this._currentVersion(backend, path),
      };
    });
  }

  /**
   * Run `step` after every earlier write to the same `key` has settled —
   * the serial section a versioned write's compare and write share. A
   * failed write does not poison the queue.
   *
   * Private — reached only from the gated `write` on the same receiver.
   */
  private async _serially<T>(key: string, step: () => Promise<T>): Promise<T> {
    const before = this.writeQueues.get(key) ?? Promise.resolve();
    const run = before.then(step, step);
    const tail = run.then(
      () => undefined,
      () => undefined
    );
    this.writeQueues.set(key, tail);
    try {
      return await run;
    } finally {
      if (this.writeQueues.get(key) === tail) this.writeQueues.delete(key);
    }
  }

  /**
   * The version stored at `backend:path` now, or {@link CMS_ABSENT_VERSION}
   * when nothing is there. Read fresh every time — what any other door
   * wrote since is what the writer is compared against.
   *
   * Private — reached only from the gated `write` on the same receiver.
   */
  private async _currentVersion(
    backend: CmsBackend,
    path: string
  ): Promise<string> {
    if (backend === 'content') {
      const tpl = await Template.findByPath(path);
      return tpl ? rowVersion(tpl) : CMS_ABSENT_VERSION;
    }
    if (backend === 'document') {
      const doc = await DocumentApi.read(path);
      return doc ? documentVersion(doc) : CMS_ABSENT_VERSION;
    }
    const abs = sourceAbs(path);
    if (await SourceTreeApi.isDir(abs)) {
      throw new CmsError(
        'invalid',
        'directories have no editable body; list it instead'
      );
    }
    return (await SourceTreeApi.isFile(abs))
      ? versionOf(await SourceTreeApi.read(abs))
      : CMS_ABSENT_VERSION;
  }

  /**
   * Document write, routed by the record's `kind`. A **script** kind
   * (the only runtime-CREATABLE kind today — scripts are runtime-authored)
   * goes through `ScriptApi.saveScript`, the script chokepoint: it persists
   * the source as `kind: 'msh'` `data: { source }`, gates on owner
   * access, records provenance, and runs the script go-live (invalidate the
   * AST cache). Any other (existing) kind writes its edited JSON body back
   * via `DocumentApi.save` under its current kind — that path has no live
   * consumer to re-hydrate yet (dorm etc. land later). A denial surfaces as
   * `CmsError('denied')`; invalid JSON for a non-script kind as
   * `CmsError('invalid')`. Both derive the actor from context (anti-spoof).
   */
  private async _writeDocument(
    path: string,
    body: string
  ): Promise<CmsWritten> {
    const existing = await DocumentApi.read(path);
    // New docs default to the script kind (the runtime-authored one);
    // creating other kinds via the CMS is out of scope for v1.
    const kind = existing?.getKind() ?? SCRIPT_KIND;
    if (kind === SCRIPT_KIND) {
      try {
        await ScriptApi.saveScript(path, body);
      } catch (err) {
        throw new CmsError('denied', (err as Error).message);
      }
      return {
        backend: 'document',
        path,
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
      throw new CmsError('invalid', (err as Error).message);
    }
    try {
      await DocumentApi.save(path, kind, data);
    } catch (err) {
      throw new CmsError('denied', (err as Error).message);
    }
    return { backend: 'document', path, reloaded: false, reloadDetail: 'saved' };
  }

  /**
   * Content write: parse → gate → persist → re-hydrate live instances.
   * The JSON form (the editor's) edits `data` only, so the existing row's
   * RAW `class`/`extends` round-trip unchanged, and it cannot create (it
   * names no class). The YAML form (mcp D14) is the whole row as an
   * author writes it: on an existing row it replaces the row through the
   * same gate and `saveTemplate`; at a path with no row it CREATES through
   * `TemplateApi.writeTemplate`, the shell's `write -c` door, under that
   * door's own title gate. Naming a class is a content field decided by
   * title, as from `write --class` (access.md § the code-trust lockdown).
   *
   * Private — not gated; reached only from the gated `write` on the
   * same proxy receiver.
   */
  private async _writeContent(
    actor: Stuff | null,
    path: string,
    body: string,
    form: CmsRowForm
  ): Promise<CmsWritten> {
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

    // ⭐ The title gate FIRST — the create door's own (`writeTemplate` asks
    // it again) or the edit's — so a writer who may not write here loads
    // nothing and learns nothing of which classes load.
    if (existing) {
      const denial = await gateContentWrite(actor, path);
      if (denial) throw new CmsError('denied', denial);
    } else if (!(await AccessApi.canAtPath(actor, 'write-template', path))) {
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

    if (!existing) {
      // ⭐ Create (YAML only): the gated create door, its own title gate.
      let wrote: TemplateWrite;
      try {
        wrote = await TemplateApi.writeTemplate(path, spec);
      } catch (err) {
        if (err instanceof TemplateError) throw new CmsError('invalid', err.message);
        throw err;
      }
      if (!wrote.ok) {
        throw new CmsError('denied', "you don't have permission to write there");
      }
      return {
        backend: 'content',
        path,
        reloaded: false,
        reloadDetail: 'created',
      };
    }

    try {
      await TemplateApi.saveTemplate(path, spec);
    } catch (err) {
      if (err instanceof TemplateError) throw new CmsError('invalid', err.message);
      throw err;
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
    body: string
  ): Promise<CmsWritten> {
    // Gate on the mud-rooted source location (the one write predicate,
    // before any filesystem work).
    const display =
      path === '/' ? SOURCE_ROOT_DISPLAY : SOURCE_ROOT_DISPLAY + path;
    const denial = await gateSourceWrite(actor, display);
    if (denial) throw new CmsError('denied', denial);

    // sourceAbs throws SourceTreeSandboxError on escape (mud boundary or
    // sandbox) — let it propagate; the REST layer maps it to 400.
    const abs = sourceAbs(path);
    await SourceTreeApi.write(abs, body);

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
        reloaded: false,
        reloadDetail: (err as Error).message,
      };
    }
    return {
      backend: 'source',
      path,
      reloaded: true,
      reloadDetail: 'reloaded module',
    };
  }
}

// Re-export so the sandbox error type is reachable for narrowing at the
// REST boundary without importing api/source-tree there.
export { SourceTreeSandboxError };
