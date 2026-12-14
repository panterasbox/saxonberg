/**
 * AuthoringEvent — one row of the append-only **authorship ledger**, one
 * document per authoring act in the dedicated `authoring_events` collection.
 *
 * Authorship is **derived, never stored as a mutable stamp**. A
 * `createdByPlayerId` field on a `domain` template would be (a) not an
 * authority — the author controls the `data` blob and could overwrite it,
 * (b) re-stampable on every save, and (c) audit-gapped. So authorship is the
 * `renown_events` / `chronicle` "dumb store, smart consumer" pattern: a
 * row per authoring act, nothing ever overwritten, and `authorOf(path)`
 * **derives** the answer (v1 = the earliest row's author = the original
 * author). This is the first concrete brick of the provenance substrate
 * (see docs/slates/platform/provenance-slate.md); the contributor-set / team
 * split is the deferred enrichment behind the same derivation seam.
 *
 * `author` is the authenticated author's durable identity path — but it is
 * **never supplied by the caller**: the `ProvenanceLogic` write derives it
 * from the dispatched execution context (`ExecutionContextApi.getActingAuthor`),
 * so it cannot be spoofed and is never read from the author-controlled `data`
 * blob. `path` is the authored template path; the collection is indexed on
 * both. `agent` says how the act arrived: through an access token (its name
 * and id), or absent when a hand did it (the MCP build, D4).
 */

import { Document } from '../persistence/Document';
import { Collections } from '../persistence/Collections';
import type { FieldMeta } from '../mixin';

/** Provenance of an authoring act. Open vocabulary; `save` is the v1 kind. */
export type AuthoringEventKind = 'save';

/**
 * The fields a caller supplies to record one authoring act — the
 * `ProvenanceApi.recordAuthoring` call shape. Only `path` is given; the
 * **author is derived from the execution context, never passed** (the
 * anti-spoof contract). `kind` defaults to `save`, `at` to the game-time
 * witness, `realAt` to the wall clock (resolved by the `ProvenanceLogic` seam).
 */
export interface AuthoringEventFields {
  /** The authored template path. */
  path: string;
  kind?: AuthoringEventKind;
  /** Game-time SECONDS witness. */
  at?: number;
  /** Real-time epoch MILLISECONDS — the original-author ordering key. */
  realAt?: number;
}

/** How an authoring act arrived through an access token (D4). */
export interface AuthoringAgent {
  /** The token's name, as its holder issued it. */
  token: string;
  /** The token's id: the sha256 hex of its secret. */
  id: string;
}

export default class AuthoringEvent extends Document {
  static collectionName = Collections.AuthoringEvents;
  static fieldMeta: FieldMeta = {
    path: { persistent: true },
    author: { persistent: true },
    kind: { persistent: true },
    at: { persistent: true },
    realAt: { persistent: true },
    agent: { persistent: true },
  };

  /** The authored template path — indexed (derive authorship of a path). */
  path = '';
  /**
   * The authenticated author's durable identity path
   * (`/platform/agent/Avatar/<playerId>` for a player) — indexed.
   */
  author = '';
  /** Authoring-act provenance; `save` is the v1 kind. */
  kind: AuthoringEventKind = 'save';
  /** Game-time SECONDS witness. */
  at = 0;
  /** Real-time epoch MILLISECONDS — the earliest-row ordering key. */
  realAt = 0;
  /**
   * The access token the act came through — its name and id (the sha256 of
   * its secret, never the secret) — or absent when it was not through a
   * token (stored as null — every persistent field is written). Written only
   * by the ledger's writer, from the acting context.
   */
  agent?: AuthoringAgent;
}
