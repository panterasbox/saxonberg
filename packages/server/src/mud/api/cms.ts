/**
 * CmsApi — the gated structured surface behind the CMS editor.
 *
 * One navigation model over two backends:
 *   - `content` — `Template` docs in the `content` collection (edit
 *     `data`), via `TemplateApi`.
 *   - `source`  — sandboxed files under `packages/`, via
 *     `SourceTreeApi`.
 *
 * Backend-discriminated node refs (`{backend, path}`); there is **no
 * merged namespace** — the unified-ness is that one Api / one explorer
 * drives both. All cross-backend dispatch (each write through its tree's
 * own gated, versioned write funnel — cms D6), and the save→go-live split (source
 * → `HotReloadApi.reload`; content → re-hydrate live instances via
 * `TemplateApi.restoreFromTemplate`) live in the hot-reloadable
 * {@link CmsLogic} singleton at `/platform/idea/api/cms`, reached synchronously via
 * `StuffApi.singletonSync`. `dest /platform/idea/api/cms` reloads it.
 *
 * Thin, security-gated forwarding shell — structural copy of
 * `source-tree.ts`. The error its surface throws (`CmsError`) is homed
 * here, with the surface (a class export, allowed by export discipline).
 */

import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { CmsLogic } from '../platform/idea/api/CmsLogic';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import type {
  CmsBackend,
  CmsDocumentKind,
  CmsNodeRef,
  CmsRowForm,
  CmsSearchResult,
  CmsTreeListing,
  CmsReadResult,
  CmsStatResult,
  CmsWriteResult,
} from '@saxonberg/types';

export type {
  CmsBackend,
  CmsDocumentKind,
  CmsNodeKind,
  CmsNodeRef,
  CmsSearchResult,
  CmsRowForm,
  CmsTreeEntry,
  CmsTreeListing,
  CmsReadResult,
  CmsStatResult,
  CmsWriteRequest,
  CmsWriteResult,
  CmsErrorBody,
} from '@saxonberg/types';

/**
 * The single error class the CMS surface throws for the three
 * application-level failure modes. The REST layer maps `code` to an
 * HTTP status:
 *   - `denied`    → 403
 *   - `not-found` → 404
 *   - `invalid`   → 400
 *
 * A stale write is not one of them: the store's own write funnel refuses
 * it (`Refusal('stale-version')`, cms D6), whichever door it came
 * through, and the REST layer answers it 409.
 *
 * Sandbox escapes stay the existing `SourceTreeSandboxError` (which
 * propagates unchanged). No new `lib/cms/` module: this error lives
 * with the surface that throws it.
 */
export class CmsError extends Error {
  public readonly code: 'denied' | 'not-found' | 'invalid';
  constructor(code: 'denied' | 'not-found' | 'invalid', message: string) {
    super(message);
    this.name = 'CmsError';
    this.code = code;
  }
}

/**
 * ⭐ Where `cms [<path>]` opens, for the acting character (cms D1, D3):
 * refused — a guest or a request with no character
 * (`cms-needs-character`), or a path no tree holds READABLY
 * (`cms-nothing-at` — *denied* folded into *absent*, so the line never
 * confirms a private path) — or the trees that hold it (empty for a bare
 * `cms`).
 */
export type CmsLocated =
  | { ok: true; nodes: CmsNodeRef[] }
  | { ok: false; reason: 'cms-needs-character'; facts: Record<string, never> }
  | { ok: false; reason: 'cms-nothing-at'; facts: { path: string } };

/** A content row as the read rule asks of it: its path and the class it names. */
export interface CmsRowRef {
  path: string;
  class: string;
}

const LOGIC_PATH = '/platform/idea/api/cms';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/CmsLogic', import.meta.url)
);

/** Resolve the HMR-able CmsLogic singleton (sync). */
function logic(): CmsLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'CmsLogic'
      ) as typeof CmsLogic | null) ?? CmsLogic)()
  );
}

export class CmsApi {
  /**
   * List the immediate children of one node. `path` is `/` for a backend
   * root. Reads are gated on the **context-derived** actor (source →
   * wizard, content → author); throws `CmsError('denied')` otherwise.
   *
   * Takes **no `actor` argument by design** — the acting principal is
   * resolved from the execution context (`getActingAuthor`), never from a
   * caller-supplied value, so a privileged-Avatar reference can't be
   * substituted for the gate's subject.
   */
  public static listTree(
    backend: CmsBackend,
    path: string
  ): Promise<CmsTreeListing> {
    return logic().listTree(backend, path);
  }

  /**
   * Read the editable body of one leaf, with its **version** (mcp D8).
   * Content → pretty-printed JSON of the row's own `data` +
   * `templateMeta`, or with `form: 'yaml'` the whole row as an author
   * writes it; source → raw file bytes + a language hint. Read-gated on
   * the context-derived actor. Throws `CmsError('not-found')` /
   * `('invalid')` for missing/folder targets; lets
   * `SourceTreeSandboxError` propagate.
   */
  public static read(
    backend: CmsBackend,
    path: string,
    form: CmsRowForm = 'json'
  ): Promise<CmsReadResult> {
    return logic().read(backend, path, form);
  }

  /**
   * ⭐ Every readable path, in all three trees, whose path holds `query`
   * (case ignored), grouped by tree (cms D2). Paths only, uncapped; each
   * match passes the token's extent and its tree's read rule inside the
   * logic — a path that fails is never in the answer, and nothing counts
   * it. An empty query answers nothing. The reader is derived from the
   * execution context, never passed; a guest is refused
   * `cms-needs-character`.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static search(query: string): Promise<CmsSearchResult> {
    return logic().search(query);
  }

  /**
   * ⭐ May the acting character open the CMS, and where (cms D1, D3) —
   * {@link CmsLocated}. `stat` asked of three trees with *denied* folded
   * into *absent*, decided inside the logic. The reader is derived from the
   * execution context, never passed.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static locate(path?: string): Promise<CmsLocated> {
    return logic().locate(path);
  }

  /** Lightweight existence/kind probe (no body); read-gated. */
  public static stat(
    backend: CmsBackend,
    path: string
  ): Promise<CmsStatResult> {
    return logic().stat(backend, path);
  }

  /**
   * Author one leaf, **if it is still the version the writer read**
   * (mcp D8): `version` is what `read`/`stat` (or, for a row or a
   * document, `listTree`) reported, or
   * `CMS_ABSENT_VERSION` to create. The compare and the write run in one
   * serial section per backend and path, so two writers naming one version
   * cannot both land. The acting principal is derived from context (never
   * passed); the per-backend write gates apply unchanged; then the
   * go-live step runs. A content `body` is the row's `data` as JSON, or
   * with `form: 'yaml'` the whole row as an author writes it (a YAML write
   * at the absent version creates the row). Throws
   * `Refusal('stale-version')` (its facts carrying the current version) when
   * it has moved, `CmsError('denied')` on access denial, `('not-found')` for an absent content
   * row written as JSON, `('invalid')` for a malformed body; lets
   * `SourceTreeSandboxError` propagate. The result carries the new
   * version.
   *
   * ⭐ `kind` is a document's: a NEW one is refused (`'invalid'`, nothing
   * saved) unless it names a kind a person may make ({@link documentKinds}),
   * and a kind named for a document that exists must be the one it is. Said
   * of any other tree it is refused.
   */
  public static write(
    backend: CmsBackend,
    path: string,
    body: string,
    version: string,
    form: CmsRowForm = 'json',
    kind?: string
  ): Promise<CmsWriteResult> {
    return logic().write(backend, path, body, version, form, kind);
  }

  /**
   * ⭐ Every kind of document a person may make: a script, and each kind
   * whose declaration says so. Needs a character, as browsing does.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static documentKinds(): CmsDocumentKind[] {
    return logic().documentKinds();
  }

  /**
   * ⭐ The paths of `rows` the acting reader may read by the content read
   * rule — the rule `read` and the search ask — or, when nobody is acting
   * (a public page renders for nobody), only the rows on the open floor
   * (`protection: anyone`). The reader is derived, never passed. Asked by
   * the wiki's composers panel alone, so a page never names a row its
   * reader could not open (cms /finalize).
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/registry/WikiRegistry'))
  public static readableRows(rows: readonly CmsRowRef[]): Promise<string[]> {
    return logic().readableRows(rows);
  }

  /**
   * ⭐ The class paths of `classes` the acting reader may be told of — the
   * composers panel's "composed by" line (cms /finalize). A class whose
   * source lies under a character's home (`/home/<id>/…`) is named to that
   * character alone, as their rows are; nobody acting (the public page)
   * hears only the classes on the open floor, never a home's. The reader
   * is derived, never passed. Asked by the wiki's composers panel alone.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/registry/WikiRegistry'))
  public static readableClasses(classes: readonly string[]): string[] {
    return logic().readableClasses(classes);
  }
}

SecurityApi.decorateApiClass(CmsApi);
