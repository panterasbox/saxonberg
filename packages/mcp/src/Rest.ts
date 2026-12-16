/**
 * The CMS's web API, as the program calls it — the first of a token's two
 * doors (D2). Every call carries `Authorization: Bearer <secret>` and
 * nothing else that names the caller; the game resolves the token's own
 * character and acts as it (D3).
 *
 * A tool names a TREE — `code` · `content` · `documents` — and a path within
 * it (D14). The mapping onto the CMS's backends is 1:1 and lives here
 * ({@link Rest.BACKEND}); no path is inspected to guess a tree. A content row
 * is read and written in the YAML form, the row as an author writes it.
 */

import type {
  CmsBackend,
  CmsReadResult,
  CmsTreeListing,
  CmsWriteRequest,
  CmsWriteResult,
  DiagnosticDoc,
} from '@saxonberg/types';
import type { RestErrorBody, RestOp } from './Prose';

/** The three trees a tool names — the same split as the write scopes. */
export const TREES = ['code', 'content', 'documents'] as const;
export type Tree = (typeof TREES)[number];

/** A call the game refused: its status and its error body. */
export class RestRefused extends Error {
  constructor(
    readonly op: RestOp,
    readonly status: number,
    readonly body: RestErrorBody
  ) {
    super(body.message ?? `the game answered ${status}`);
  }
}

export class Rest {
  /** Tree → the CMS backend it is (D14). */
  static readonly BACKEND: Readonly<Record<Tree, CmsBackend>> = {
    code: 'source',
    content: 'content',
    documents: 'document',
  };

  /** This machine's names — plain http to one of them never leaves it. */
  private static readonly LOCAL_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '[::1]']);

  /**
   * Why the bearer may not be sent to `url`, or null: it goes over https,
   * or over plain http only to this machine — never in the clear across a
   * network.
   */
  static urlRefusal(url: string): string | null {
    const target = URL.canParse(url) ? new URL(url) : null;
    if (target === null || target.protocol === 'https:') return null;
    if (target.protocol === 'http:' && Rest.LOCAL_HOSTS.has(target.hostname)) return null;
    return 'SAXONBERG_URL must be https:// unless it is this machine.';
  }

  constructor(
    private readonly baseUrl: string,
    private readonly secret: string,
    private readonly fetcher: typeof fetch = fetch
  ) {}

  /** The folder listing at `path`, as the CMS shows it. */
  tree(tree: Tree, path: string): Promise<CmsTreeListing> {
    return this.get<CmsTreeListing>('read', '/api/cms/tree', {
      backend: Rest.BACKEND[tree],
      path,
    });
  }

  /** A file and its version; a content row as YAML. */
  read(tree: Tree, path: string): Promise<CmsReadResult> {
    return this.get<CmsReadResult>('read', '/api/cms/read', {
      backend: Rest.BACKEND[tree],
      path,
      ...(tree === 'content' ? { form: 'yaml' } : {}),
    });
  }

  /** Save `content` at `path` if `version` is still what is stored; it goes live. */
  async write(tree: Tree, path: string, content: string, version: string): Promise<CmsWriteResult> {
    const body: CmsWriteRequest = {
      backend: Rest.BACKEND[tree],
      path,
      body: content,
      version,
      ...(tree === 'content' ? { form: 'yaml' as const } : {}),
    };
    return this.send<CmsWriteResult>('write', '/api/cms/write', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  /** What broke, newest first, optionally under `path`. */
  async diagnostics(path?: string): Promise<DiagnosticDoc[]> {
    const out = await this.get<{ diagnostics: DiagnosticDoc[] }>(
      'read',
      '/api/cms/diagnostics',
      path ? { path } : {}
    );
    return out.diagnostics;
  }

  private get<T>(op: RestOp, route: string, query: Record<string, string>): Promise<T> {
    const q = new URLSearchParams(query).toString();
    return this.send<T>(op, q ? `${route}?${q}` : route, { method: 'GET' });
  }

  private async send<T>(op: RestOp, route: string, init: RequestInit): Promise<T> {
    const res = await this.fetcher(`${this.baseUrl.replace(/\/$/, '')}${route}`, {
      ...init,
      headers: { ...(init.headers as Record<string, string> | undefined), authorization: `Bearer ${this.secret}` },
    });
    const text = await res.text();
    let parsed: unknown = null;
    try {
      parsed = text ? (JSON.parse(text) as unknown) : null;
    } catch {
      parsed = null;
    }
    if (!res.ok) {
      const body = (parsed && typeof parsed === 'object' ? parsed : { message: text.trim() || undefined }) as RestErrorBody;
      throw new RestRefused(op, res.status, body);
    }
    return parsed as T;
  }
}
