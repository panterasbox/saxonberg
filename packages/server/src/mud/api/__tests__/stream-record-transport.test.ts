/**
 * ⚠⚠ The stream-record transport (broadcast D1, D7) is an ownership
 * bypass by construction — a signal lands in a log with no command frame,
 * and an arrival is filed where no player holds the pen. Two rails held
 * here: a direct call from outside `StreamLogic` throws before it is
 * entered, and the plain save refuses both kinds, naming the transport.
 * The admitted half — the body filing its own log — is
 * `lib/livestream/__tests__/BroadcastRecord.test.ts`.
 */

import "../../../test-bootstrap";
import { spySaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DocumentApi } from '../document';
import { AccessApi } from '../access';
import { ExecutionContextApi } from '../execution-context';
import { StuffApi } from '../stuff';
import { Idea } from '../../lib/stuff/Idea';
import { SecurityError } from '../../lib/security/errors';
import { PersistenceManager } from '../../../backend/PersistenceManager';
import { makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import { findDocuments } from '../../lib/document/__tests__/document-query';

const LOG = {
  title: 'The Bobalu Show',
  startedAt: 1,
  endedAt: null,
  streamEpoch: null,
  window: { backMs: 60_000, forwardMs: 15_000 },
  entries: [],
  tally: { players: 0, follows: 0, subs: 0 },
};
const HASH = 'a'.repeat(64);

let store: Map<string, Record<string, unknown>>;

beforeEach(() => {
  StuffApi.clearAll();
  store = new Map();
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(async (col: string, query: Record<string, unknown>) =>
    (col === 'documents' ? findDocuments(store.values(), query) : []) as never,
  );
  vi.spyOn(pm, 'save').mockImplementation(async (_col: string, doc: Record<string, unknown>) => {
    const id = (doc._id as string | undefined) ?? `id-${store.size}`;
    store.set(id, { ...doc, _id: id });
    return id;
  });
  spySaveMany(pm);
  vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('the stream-record transport', () => {
  it('⚠⚠ throws on a direct call from outside StreamLogic, writing nothing', () => {
    expect(() => DocumentApi.saveStreamRecord('broadcast-log', 'p1', LOG)).toThrow(SecurityError);
    expect(() => DocumentApi.saveStreamRecord('stream-arrival', HASH, { at: 1 })).toThrow(SecurityError);
    expect(store.size).toBe(0);
  });

  for (const [kind, path, data] of [
    ['broadcast-log', '/platform/broadcast-logs/p1', LOG],
    ['stream-arrival', `/platform/stream-arrivals/${HASH}`, { at: 1 }],
  ] as const) {
    it(`the plain save refuses a ${kind}, naming the transport`, async () => {
      const actor = makeStuffAtPath(() => new Idea(), '/platform/agent/Avatar/ann');
      const refused = await ExecutionContextApi.runRoot(null, 'test', () => {
        ExecutionContextApi.tagActingAuthor(actor);
        return DocumentApi.save(path, kind, data as Record<string, unknown>);
      }, { acting: { boundary: 'test' } }).then(
        () => null,
        (e: unknown) => e as { reason?: string; facts?: Record<string, unknown> },
      );
      expect(refused?.reason).toBe('document-filed');
      expect(store.size).toBe(0);
    });
  }
});
