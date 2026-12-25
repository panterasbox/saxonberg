/**
 * Reference — how one thing points at another in prose (forums build N3).
 *
 * A reference is a target and a label, and it **only opens**: the stored
 * tag is `<ref kind to>label</ref>`, and the client turns `kind` into a
 * fixed read-only open verb from a closed table it holds (`wiki <to>`,
 * `help <to>`, `forum read <to>`; a `web` target opens a new tab). The
 * author chooses the target; nobody but the client chooses the command,
 * so no `<ref>` can run anything its author wrote (drive 8).
 *
 * ⭐ The kinds are an engine vocabulary, not rows (C5): each needs an open
 * path in the client, so a pack cannot add one with data. A stored body
 * carries a `<ref>` only because the server's write-time stamp put it
 * there — a typed one is escaped under every policy but the wiki's
 * (`TAG_POLICIES`), which is why the client re-checks a `web` target's
 * scheme itself.
 */

import type { MmlNode } from '../../api/mml';

/** What a reference can point at (requirements § Goals). */
export const REFERENCE_KINDS = [
  'thread',
  'post',
  'board',
  'wiki',
  'help',
  'person',
  'law',
  'bill',
  'web',
] as const;

export type ReferenceKind = (typeof REFERENCE_KINDS)[number];

/** The schemes a `web` reference admits — nothing that runs in the page or the game. */
const WEB_SCHEMES: ReadonlySet<string> = new Set(['http:', 'https:']);

export class Reference {
  /** A `web` target's host, parsed once; null for any other kind or an address that is not http(s). */
  private readonly host: string | null;

  /**
   * A reference to `to`, worded `label`. A `web` one keeps only an
   * `http:`/`https:` address — ask {@link isOpenable} before stamping it.
   */
  constructor(
    private readonly kind: ReferenceKind,
    private readonly to: string,
    private readonly label: string,
  ) {
    this.host = kind === 'web' ? webHost(to) : null;
  }

  /** Whether a click can open it: always for an in-game kind; for `web`, only an http(s) address with a host. */
  isOpenable(): boolean {
    return this.kind !== 'web' || this.host !== null;
  }

  getKind(): ReferenceKind {
    return this.kind;
  }

  getTo(): string {
    return this.to;
  }

  getLabel(): string {
    return this.label;
  }

  /** A `web` reference's host, without a leading `www.` (shown beside its label); null for any other kind. */
  domain(): string | null {
    return this.host === null ? null : this.host.replace(/^www\./, '');
  }

  /** The stamped tag: `<ref kind to>label</ref>`. */
  toNode(): MmlNode {
    return {
      kind: 'tag',
      tag: 'ref',
      attrs: { kind: this.kind, to: this.to },
      children: [{ kind: 'text', text: this.label }],
    };
  }
}

/** The host of an http(s) address, or null for anything else. */
function webHost(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    // @quiet not silent: a string that is not a URL is no reference; the caller keeps it as text
    return null;
  }
  return WEB_SCHEMES.has(parsed.protocol) && parsed.hostname !== '' ? parsed.hostname : null;
}
