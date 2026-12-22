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
 * drives both. All cross-backend dispatch, the verbatim write gating
 * (mirrored from `WriteController`), and the save→go-live split (source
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
import type {
  CmsBackend,
  CmsRowForm,
  CmsTreeListing,
  CmsReadResult,
  CmsStatResult,
  CmsWriteResult,
} from '@saxonberg/types';

export type {
  CmsBackend,
  CmsNodeKind,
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
 * The single error class the CMS surface throws for the four
 * application-level failure modes. The REST layer maps `code` to an
 * HTTP status:
 *   - `denied`    → 403
 *   - `not-found` → 404
 *   - `invalid`   → 400
 *   - `stale`     → 409 — the write named a version that has moved since;
 *     `version` carries the one now stored (mcp D8)
 *
 * Sandbox escapes stay the existing `SourceTreeSandboxError` (which
 * propagates unchanged). No new `lib/cms/` module: this error lives
 * with the surface that throws it.
 */
export class CmsError extends Error {
  public readonly code: 'denied' | 'not-found' | 'invalid' | 'stale';
  /** On `stale`: the version now stored. */
  public readonly version?: string;
  constructor(
    code: 'denied' | 'not-found' | 'invalid' | 'stale',
    message: string,
    detail: { version?: string } = {}
  ) {
    super(message);
    this.name = 'CmsError';
    this.code = code;
    if (detail.version !== undefined) this.version = detail.version;
  }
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
   * at the absent version creates the row). Throws `CmsError('stale')`
   * (carrying the current version) when it has moved,
   * `('denied')` on access denial, `('not-found')` for an absent content
   * row written as JSON, `('invalid')` for a malformed body; lets
   * `SourceTreeSandboxError` propagate. The result carries the new
   * version.
   */
  public static write(
    backend: CmsBackend,
    path: string,
    body: string,
    version: string,
    form: CmsRowForm = 'json'
  ): Promise<CmsWriteResult> {
    return logic().write(backend, path, body, version, form);
  }
}

SecurityApi.decorateApiClass(CmsApi);
