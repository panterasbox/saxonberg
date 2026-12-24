/**
 * Drafts on the account (forums W6, D12, D13) — what `SubjectLogic` keeps
 * under a person's home, over the kept transport's in-memory fake:
 *
 *   - a draft is kept per place, under `/home/<key>/drafts/<leaf>`, and
 *     read back for that place only (the leaf is a hash; another place's
 *     record is no draft of this one);
 *   - keeping again replaces it; `null` (or an empty body) drops it;
 *   - a guest has no home: nothing is kept and nothing is read;
 *   - a body past the cap is not kept;
 *   - ⭐ only a place key a composer makes is kept or read, and a home
 *     keeps its newest 50 drafts (the /finalize audit);
 *   - ⭐ the keeper's door admits only the person, of themselves — another
 *     body cannot read someone's draft.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SubjectLogic } from '../SubjectLogic';
import { ProxyApi } from '../../../../api/proxy';
import { ParcelApi } from '../../../../api/parcel';
import { makeStuff } from '../../../../lib/security/__tests__/test-setup';
import { installKeptFake, type KeptFake } from '../../../../lib/document/__tests__/kept-fake';
import type { Stuff } from '../../../../lib/stuff/Stuff';

const AVA = '/platform/agent/Avatar/ava';
const GUEST = '/platform/agent/Guest/g1';
/** A channel's line — a place key the composer makes. */
const P = 'chat:/p';

let logic: SubjectLogic;
let kept: KeptFake;

function holder(path: string): Stuff {
  return { getIdentityPath: () => path } as unknown as Stuff;
}

beforeEach(() => {
  vi.restoreAllMocks();
  kept = installKeptFake();
  vi.spyOn(ParcelApi, 'homePathFor').mockImplementation((p) =>
    typeof p === 'string' && p.startsWith('/platform/agent/Avatar/') ? `/home/${p.slice(p.lastIndexOf('/') + 1)}` : null,
  );
  logic = ProxyApi.unwrap(makeStuff(() => new SubjectLogic()) as unknown as Stuff) as unknown as SubjectLogic;
});

describe('a draft per place, on the account', () => {
  it('keeps and reads back the draft for one place, under the home', async () => {
    await logic.keepDraft(holder(AVA), 'compose:forum reply 6b29', { body: 'half a **thought**' });
    const paths = [...kept.docs.keys()];
    expect(paths).toHaveLength(1);
    expect(paths[0]).toMatch(/^\/home\/ava\/drafts\/[0-9a-f]{24}$/);
    expect(kept.docs.get(paths[0]!)!.data).toMatchObject({
      place: 'compose:forum reply 6b29',
      body: 'half a **thought**',
      wipedWithAccounts: true,
    });
    const draft = await logic.draftAt(holder(AVA), 'compose:forum reply 6b29');
    expect(draft).toMatchObject({ place: 'compose:forum reply 6b29', body: 'half a **thought**' });
    expect(await logic.draftAt(holder(AVA), 'compose:forum reply 7c31')).toBeNull();
  });

  it('keeps a title and a flair beside the body (a new post)', async () => {
    await logic.keepDraft(holder(AVA), 'compose:forum post /forum/tavern-talk', { body: 'b', title: 'Sundays?', flair: 'proposal' });
    expect(await logic.draftAt(holder(AVA), 'compose:forum post /forum/tavern-talk')).toMatchObject({
      body: 'b',
      title: 'Sundays?',
      flair: 'proposal',
    });
  });

  it('keeping again replaces; null or an empty body drops it', async () => {
    await logic.keepDraft(holder(AVA), P, { body: 'one' });
    await logic.keepDraft(holder(AVA), P, { body: 'two' });
    expect(kept.docs.size).toBe(1);
    expect((await logic.draftAt(holder(AVA), P))?.body).toBe('two');
    await logic.keepDraft(holder(AVA), P, null);
    expect(await logic.draftAt(holder(AVA), P)).toBeNull();
    await logic.keepDraft(holder(AVA), P, { body: 'three' });
    await logic.keepDraft(holder(AVA), P, { body: '   ' });
    expect(await logic.draftAt(holder(AVA), P)).toBeNull();
  });

  it('a record at the leaf for another place is no draft of this one', async () => {
    await logic.keepDraft(holder(AVA), P, { body: 'x' });
    const [path] = [...kept.docs.keys()];
    kept.docs.get(path!)!.data.place = 'chat:/q';
    expect(await logic.draftAt(holder(AVA), P)).toBeNull();
  });

  it('a guest has no home: nothing kept, nothing read', async () => {
    await logic.keepDraft(holder(GUEST), P, { body: 'x' });
    expect(kept.docs.size).toBe(0);
    expect(await logic.draftAt(holder(GUEST), P)).toBeNull();
  });

  it('a body past the cap, or a place past its cap, is not kept', async () => {
    await logic.keepDraft(holder(AVA), P, { body: 'x'.repeat(40_001) });
    await logic.keepDraft(holder(AVA), `chat:/${'p'.repeat(200)}`, { body: 'x' });
    expect(kept.docs.size).toBe(0);
  });
});

describe('⭐ a bounded drafts folder (the /finalize audit)', () => {
  it('a place no composer makes is neither kept nor read', async () => {
    for (const place of ['p', 'post:/forum/x', 'compose:', 'chat: x', '/home/bo/drafts']) {
      await logic.keepDraft(holder(AVA), place, { body: 'x' });
      expect(await logic.draftAt(holder(AVA), place)).toBeNull();
    }
    expect(kept.docs.size).toBe(0);
  });

  it('a home keeps its newest 50 drafts; filing the 51st drops the oldest', async () => {
    const now = vi.spyOn(Date, 'now');
    for (let i = 0; i < 51; i++) {
      now.mockReturnValue(1_000 + i);
      await logic.keepDraft(holder(AVA), `dm:${i}`, { body: `draft ${i}` });
    }
    expect(kept.docs.size).toBe(50);
    expect(await logic.draftAt(holder(AVA), 'dm:0')).toBeNull();
    expect((await logic.draftAt(holder(AVA), 'dm:1'))?.body).toBe('draft 1');
    expect((await logic.draftAt(holder(AVA), 'dm:50'))?.body).toBe('draft 50');
    // Keeping an existing place again never lists or prunes.
    now.mockReturnValue(5_000);
    await logic.keepDraft(holder(AVA), 'dm:1', { body: 'kept again' });
    expect(kept.docs.size).toBe(50);
  });
});

describe('⭐ the keeper door: the person, of themselves (D12)', () => {
  it('the gated logic refuses a caller that is not the person asking of themselves', async () => {
    const gated = makeStuff(() => new SubjectLogic()) as unknown as SubjectLogic;
    await expect(Promise.resolve().then(() => gated.draftAt(holder(AVA), P))).rejects.toThrow(/denied/);
    await expect(Promise.resolve().then(() => gated.keepDraft(holder(AVA), P, { body: 'x' }))).rejects.toThrow(/denied/);
  });
});
