/**
 * The record layer — the frame store, as PROPERTIES rather than as
 * method calls.
 *
 * Four things are worth proving here, and each is stated the way the
 * requirements state it:
 *
 *  - a frame delivered to a player is retained, **once per delivery
 *    rather than once per recipient-surface** — asserted by attaching
 *    two Interactives and counting rows, because a tap per socket would
 *    pass every other test in this file;
 *  - the store is **bounded**, oldest evicted first;
 *  - ⭐ **a second connection sees what the first received** — the
 *    property the store exists for, and one no per-method assertion can
 *    see;
 *  - the store is **owner-only**, and a wizard is not an exception.
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { MessageFrame } from '@saxonberg/types';
import Avatar from '../../platform/agent/PrimaryAvatar';
import Interactive from '../../platform/idea/Interactive';
import { User } from '../../lib/identity/User';
import { RecordApi } from '../record';
import { PersistenceManager } from '../../../backend/PersistenceManager';
import { AppApi } from '../app';
import { AppSettingKeys } from '../../lib/config/AppSettings';
import { Collections } from '../../lib/persistence/Collections';
import { ExecutionContextApi } from '../execution-context';
import { DiagnosticApi } from '../diagnostics';
import { DocumentApi } from '../document';
import { MessageApi } from '../message';
import { TestHarnessApi } from '../test-harness';
import { asModule, makeStuff } from '../../lib/security/__tests__/test-setup';
import {
  installRecordTestDb,
  type RecordTestDb,
} from '../../lib/persistence/__tests__/record-test-db';

let db: RecordTestDb;

function makeUser(id: string): User {
  const user = new User();
  user._id = id;
  return user;
}

function makeAvatar(playerId: string): Avatar {
  const a = makeStuff(() => new Avatar());
  a.setPlayerId(playerId);
  return a;
}

let frameSeq = 0;
function frame(body: string, topic = 'speech.vocal'): MessageFrame {
  frameSeq += 1;
  return {
    id: `f${frameSeq}`,
    topic,
    body,
    meta: { timestamp: Date.now() },
  };
}

/** Deliver `frame` to `avatar` exactly as the message fan-out would. */
function deliver(avatar: Avatar, f: MessageFrame): void {
  (avatar as unknown as { onMessage(f: MessageFrame): void }).onMessage(f);
}

/** Read the acting player's own record, as the session ceremony does. */
async function recentAs(avatar: Avatar, limit = 300) {
  return ExecutionContextApi.runRoot(null, 'test.recall', async () => {
    ExecutionContextApi.tagActingAuthor(avatar);
    return RecordApi.recent(limit);
  }, { acting: { boundary: 'test' } });
}

async function recallAs(avatar: Avatar, scope: 'frames', search: string) {
  return ExecutionContextApi.runRoot(null, 'test.recall', async () => {
    ExecutionContextApi.tagActingAuthor(avatar);
    return RecordApi.recall(scope, search);
  }, { acting: { boundary: 'test' } });
}

/** The store's rows for one owner, oldest first. */
function storedFor(owner: string): Array<Record<string, unknown>> {
  return db
    .all(Collections.PlayerFrames)
    .filter((r) => r.owner === owner)
    .sort((a, b) => Number(a.seq) - Number(b.seq));
}

beforeEach(() => {
  vi.restoreAllMocks();
  db = installRecordTestDb();
  db.reset();
  // Never let a test see a stale buffer, a stale sequence counter, or —
  // the one that actually bites — a live drain timer from a prior test.
  RecordApi._clearAllForTesting();
});

afterEach(() => {
  RecordApi._clearAllForTesting();
  vi.restoreAllMocks();
});

describe('the frame store', () => {
  it('retains a frame the player was delivered', async () => {
    const avatar = makeAvatar('p1');
    deliver(avatar, frame('a bell rings'));
    await RecordApi.flush();

    const rows = storedFor('p1');
    expect(rows).toHaveLength(1);
    expect(rows[0]!.body).toBe('a bell rings');
    expect(rows[0]!.topic).toBe('speech.vocal');
  });

  it('records once per DELIVERY, not once per connected surface', async () => {
    const avatar = makeAvatar('p1');
    const user = makeUser('u1');
    const one = makeStuff(() => new Interactive('s1', 'sess1', user));
    const two = makeStuff(() => new Interactive('s2', 'sess2', user));
    avatar.addInteractive(one);
    avatar.addInteractive(two);
    // The fan-out really does reach both surfaces — otherwise the
    // one-row assertion below would be true for the wrong reason.
    const sent = vi
      .spyOn(Interactive.prototype, 'sendMessage')
      .mockImplementation(() => undefined);

    deliver(avatar, frame('one bell, two screens'));
    await RecordApi.flush();

    expect(sent).toHaveBeenCalledTimes(2);
    expect(storedFor('p1')).toHaveLength(1);
  });

  it('⚠⚠ keeps a BODY-LESS control frame out of the store', async () => {
    const avatar = makeAvatar('p1');
    /*
     * `shell.control` and `self.group` carry everything in `payload`,
     * which the row deliberately drops. Stored, they come back on
     * backfill as bare coloured bars in the transcript — and measured
     * live they were 43% of every row in the collection, so nearly half
     * the retention window went to frames that can never be rendered.
     */
    deliver(avatar, { ...frame('', 'shell.control'), tags: ['control:schema'] });
    deliver(avatar, frame('   ', 'self.group'));
    deliver(avatar, frame('a bell rings'));
    await RecordApi.flush();

    const rows = storedFor('p1');
    // Both directions: the junk is gone AND the real frame survived —
    // a filter that took everything would satisfy half of this.
    expect(rows).toHaveLength(1);
    expect(rows[0]!.body).toBe('a bell rings');
  });

  it('⚠⚠ keeps a frame tagged record:never out of the store (a secret shown once)', async () => {
    const avatar = makeAvatar('p1');
    deliver(avatar, { ...frame('  sbg_secretsecret', 'shell.result'), tags: ['privacy:private', 'record:never'] });
    deliver(avatar, frame('a bell rings'));
    await RecordApi.flush();

    const rows = storedFor('p1');
    expect(rows).toHaveLength(1);
    expect(rows[0]!.body).toBe('a bell rings');
    expect(JSON.stringify(db.all(Collections.PlayerFrames))).not.toContain('sbg_secretsecret');
  });

  it('keeps a guest out of the store', async () => {
    const guest = makeAvatar('g1');
    (guest as unknown as { isGuest: boolean }).isGuest = true;
    deliver(guest, frame('ephemeral'));
    await RecordApi.flush();

    expect(storedFor('g1')).toHaveLength(0);
  });

  it('orders frames by arrival even when they share a millisecond', async () => {
    const avatar = makeAvatar('p1');
    const now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now);
    deliver(avatar, frame('first'));
    deliver(avatar, frame('second'));
    deliver(avatar, frame('third'));
    vi.restoreAllMocks();
    db = installRecordTestDb();
    await RecordApi.flush();

    expect(storedFor('p1').map((r) => r.body)).toEqual([
      'first',
      'second',
      'third',
    ]);
  });
});

describe('the window', () => {
  it('is bounded, and the OLDEST frames are the ones that go', async () => {
    vi.spyOn(AppApi, 'setting').mockImplementation((key: string) =>
      key === AppSettingKeys.recordFrameWindow ? '5' : '',
    );
    const avatar = makeAvatar('p1');
    for (let i = 1; i <= 12; i++) deliver(avatar, frame(`frame ${i}`));
    await RecordApi.flush();
    await RecordApi._evictNowForTesting('p1');

    const bodies = storedFor('p1').map((r) => r.body);
    expect(bodies).toHaveLength(5);
    expect(bodies).toEqual([
      'frame 8',
      'frame 9',
      'frame 10',
      'frame 11',
      'frame 12',
    ]);
  });

  it('trims one owner without touching another', async () => {
    vi.spyOn(AppApi, 'setting').mockImplementation((key: string) =>
      key === AppSettingKeys.recordFrameWindow ? '2' : '',
    );
    const a = makeAvatar('p1');
    const b = makeAvatar('p2');
    for (let i = 1; i <= 6; i++) deliver(a, frame(`a${i}`));
    for (let i = 1; i <= 6; i++) deliver(b, frame(`b${i}`));
    await RecordApi.flush();
    await RecordApi._evictNowForTesting('p1');

    expect(storedFor('p1')).toHaveLength(2);
    expect(storedFor('p2')).toHaveLength(6);
  });
});

describe('reading it back', () => {
  it('⭐ a SECOND connection sees what the first received', async () => {
    // The first connection: a player is told three things.
    const avatar = makeAvatar('p1');
    const first = makeStuff(() => new Interactive('s1', 'sess1', makeUser('u1')));
    avatar.addInteractive(first);
    vi.spyOn(Interactive.prototype, 'sendMessage').mockImplementation(
      () => undefined,
    );
    deliver(avatar, frame('the forge is lit'));
    deliver(avatar, frame('Tomas nods'));
    deliver(avatar, frame('the bar reads 1240 °C'));
    await RecordApi.flush();

    // …and then goes away entirely. A different process, a different
    // device: nothing of the first connection survives but the store.
    avatar.removeInteractive(first);
    const second = makeStuff(
      () => new Interactive('s2', 'sess2', makeUser('u1')),
    );
    avatar.addInteractive(second);

    const seen = await recentAs(avatar);
    expect(seen.map((f) => f.body)).toEqual([
      'the forge is lit',
      'Tomas nods',
      'the bar reads 1240 °C',
    ]);
  });

  it('includes frames still waiting in the write buffer', async () => {
    const avatar = makeAvatar('p1');
    deliver(avatar, frame('written'));
    await RecordApi.flush();
    deliver(avatar, frame('still buffered'));

    const seen = await recentAs(avatar);
    expect(seen.map((f) => f.body)).toEqual(['written', 'still buffered']);
  });

  it('returns oldest→newest so the client can append in arrival order', async () => {
    const avatar = makeAvatar('p1');
    for (let i = 1; i <= 4; i++) deliver(avatar, frame(`f${i}`));
    await RecordApi.flush();

    const seen = await recentAs(avatar);
    expect(seen.map((f) => f.body)).toEqual(['f1', 'f2', 'f3', 'f4']);
  });
});

describe('owner-only', () => {
  it('another character reads their own record, never yours', async () => {
    const mine = makeAvatar('p1');
    const theirs = makeAvatar('p2');
    deliver(mine, frame('my secret'));
    deliver(theirs, frame('their business'));
    await RecordApi.flush();

    const asThem = await recentAs(theirs);
    expect(asThem.map((f) => f.body)).toEqual(['their business']);
    expect(asThem.some((f) => f.body === 'my secret')).toBe(false);
  });

  it('a wizard is not an exception — the read has no owner to widen', async () => {
    const mine = makeAvatar('p1');
    const wizard = makeAvatar('wiz');
    deliver(mine, frame('my secret'));
    await RecordApi.flush();

    // A wizard read is the same call as anyone else's, because there is
    // no overload that names a subject. The wizard sees an empty record
    // — their own — rather than a refusal, which is the stronger shape:
    // there is nothing to refuse.
    const asWizard = await recentAs(wizard);
    expect(asWizard).toEqual([]);
  });

  it('an unattributable context reads nothing', async () => {
    const mine = makeAvatar('p1');
    deliver(mine, frame('my secret'));
    await RecordApi.flush();

    const orphan = await ExecutionContextApi.runRoot(
      null,
      'test.no-actor',
      async () => RecordApi.recent(), { acting: { boundary: 'test' } },
    );
    expect(orphan).toEqual([]);
  });

  it('recall over frames is scoped to the caller', async () => {
    const mine = makeAvatar('p1');
    const theirs = makeAvatar('p2');
    deliver(mine, frame('the anvil rang'));
    deliver(theirs, frame('the anvil rang'));
    await RecordApi.flush();

    const hits = await recallAs(theirs, 'frames', 'anvil');
    expect(hits).toHaveLength(1);
    expect(hits[0]!.scope).toBe('frames');
    expect(hits[0]!.excerpt).toContain('anvil');
  });
});

/**
 * ⭐ Recall over your own lines (audience-writes W3, G2 — owner,
 * 2026-12-11: *substring, all words*). No text index: one read of the
 * owner's window, matched in process.
 */
describe('recall over frames — every word, as a substring (audience-writes G2)', () => {
  async function lines(...bodies: string[]): Promise<Avatar> {
    const b = makeAvatar('p-b');
    for (const body of bodies) deliver(b, frame(body));
    await RecordApi.flush();
    return b;
  }
  const found = async (who: Avatar, search: string): Promise<string[]> =>
    (await recallAs(who, 'frames', search)).map((h) => h.excerpt);

  it('part of a word finds it; two words need both; a longer word does not find a shorter', async () => {
    const b = await lines('Wren says, "Bring the lantern down to the bar."', 'Jory says to you, "Lantern\'s behind the stool."');
    expect(await found(b, 'lantern')).toHaveLength(2);
    expect(await found(b, 'lant')).toHaveLength(2);
    expect(await found(b, 'wren lantern')).toHaveLength(1);
    expect((await found(b, 'wren lantern'))[0]).toContain('Wren');
    expect(await found(b, 'lanterns')).toHaveLength(0);
  });

  it('matches the text the player read, not its markup', async () => {
    const b = await lines('Wren says, &quot;Bring the lantern down.&quot;');
    expect(await found(b, 'quot')).toHaveLength(0);
    expect(await found(b, '"bring')).toHaveLength(1);
  });

  it("another owner's line is never found", async () => {
    const a = makeAvatar('p-a');
    deliver(a, frame('the anvil rang'));
    const b = await lines('a bell rings');
    expect(await found(b, 'anvil')).toHaveLength(0);
    expect(await found(a, 'anvil')).toHaveLength(1);
  });

  it('reads one owner-only window, newest first, and never asks for $text', async () => {
    vi.spyOn(AppApi, 'setting').mockImplementation((key: string) =>
      key === AppSettingKeys.recordFrameWindow ? '3' : '',
    );
    const b = await lines('lantern one', 'lantern two');
    const pm = PersistenceManager.get();
    vi.mocked(pm.find).mockClear();
    await found(b, 'lantern');
    const calls = vi.mocked(pm.find).mock.calls.filter(([c]) => c === Collections.PlayerFrames);
    expect(calls).toHaveLength(1);
    expect(calls[0]![1]).toEqual({ owner: 'p-b' });
    expect(calls[0]![2]).toMatchObject({ sort: { seq: -1 }, limit: 3 + 64 });
  });

  it('the wiki scope still tries its own text index first', async () => {
    const pm = PersistenceManager.get();
    vi.mocked(pm.find).mockClear();
    const b = makeAvatar('p-b');
    await ExecutionContextApi.runRoot(null, 'test.recall', async () => {
      ExecutionContextApi.tagActingAuthor(b);
      return RecordApi.recall('wiki', 'lantern');
    }, { acting: { boundary: 'test' } });
    const queries = vi.mocked(pm.find).mock.calls.map(([, q]) => q as Record<string, unknown>);
    expect(queries.some((q) => '$text' in q)).toBe(true);
  });
});

describe('the trim counts frames (audience-writes D10)', () => {
  it('64 frames in ONE drain trim the owner back to the window', async () => {
    vi.spyOn(AppApi, 'setting').mockImplementation((key: string) =>
      key === AppSettingKeys.recordFrameWindow ? '2' : '',
    );
    const a = makeAvatar('p1');
    for (let i = 1; i <= 64; i++) deliver(a, frame(`frame ${i}`));
    await RecordApi.flush();
    expect(storedFor('p1').map((r) => r.body)).toEqual(['frame 63', 'frame 64']);
  });

  it('63 frames do not trim yet', async () => {
    vi.spyOn(AppApi, 'setting').mockImplementation((key: string) =>
      key === AppSettingKeys.recordFrameWindow ? '2' : '',
    );
    const a = makeAvatar('p1');
    for (let i = 1; i <= 63; i++) deliver(a, frame(`frame ${i}`));
    await RecordApi.flush();
    expect(storedFor('p1')).toHaveLength(63);
  });
});

describe('the retraction key (moderation-go-live D13)', () => {
  it('keeps the composing command on the row, and returns it on the read', async () => {
    const avatar = makeAvatar('p1');
    const f = frame('Iffy says, "zorp"');
    f.meta.commandId = 'cmd-7';
    deliver(avatar, f);
    deliver(avatar, frame('a bell rings'));
    await RecordApi.flush();
    expect(storedFor('p1').map((r) => r.commandId)).toEqual(['cmd-7', undefined]);
    const seen = await recentAs(avatar);
    expect(seen[0]!.commandId).toBe('cmd-7');
    expect(seen[1]!.commandId).toBeUndefined();
  });

  it('keeps a relayed line\'s platform id on the row, and returns it on the read (D10)', async () => {
    const avatar = makeAvatar('p1');
    const f = frame('[twitch #bobalu] spamlord: zorp');
    (f.meta as { relayId?: string }).relayId = 'twitch:m-1';
    deliver(avatar, f);
    await RecordApi.flush();
    expect(storedFor('p1').map((r) => r.relayId)).toEqual(['twitch:m-1']);
    expect((await recentAs(avatar))[0]!.relayId).toBe('twitch:m-1');
  });

  it('⚠ the one cross-owner write is the moderation record\'s alone', async () => {
    await expect(
      (async () => RecordApi.retract({ commandId: 'cmd-7' }, 'gone'))(),
    ).rejects.toThrow(/denied/);
  });

  it('⚠ an amendment (a chat edit or pin, forums D18) is the chat catalogue\'s alone', async () => {
    await expect(
      (async () => RecordApi.amend({ commandId: 'cmd-7' }, '<msg>changed</msg>'))(),
    ).rejects.toThrow(/denied/);
  });
});

describe('⭐ the session\'s log (the inbox build)', () => {
  const line = (body: string, ...more: string[]): MessageFrame => ({
    ...frame(body, 'shell.diagnostic'),
    tags: ['level:warn', 'category:shell', 'log:line', ...more],
  });
  const asAvatar = <T>(fn: () => T): T => asModule('/lib/character/Avatar', fn);
  const signIn = (a: Avatar): void => asAvatar(() => RecordApi.sessionStarts(a.getPlayerId() ?? ''));
  const signOut = (a: Avatar): void => asAvatar(() => RecordApi.sessionEnds(a.getPlayerId() ?? ''));
  const as = <T>(a: Avatar, fn: () => Promise<T>): Promise<T> => TestHarnessApi.actAs(a, fn);
  const log = async (a: Avatar): Promise<string[]> => {
    const read = await as(a, () => RecordApi.sessionLog());
    if (!read.ok) throw new Error(`no log: ${read.reason}`);
    return read.lines.map((l) => `${l.level} ${l.category}: ${l.text}`);
  };

  it('is the lines tagged for it, printed or not, stored or still to be; never the echo or an answer', async () => {
    const a = makeAvatar('p1');
    signIn(a);
    deliver(a, line('stored', 'attention:quiet'));
    deliver(a, { ...frame('look', 'shell.diagnostic'), tags: ['level:info', 'category:command'] });
    deliver(a, frame('pong', 'shell.diagnostic'));
    await RecordApi.flush();
    deliver(a, line('pending'));
    deliver(makeAvatar('p2'), line('another\'s'));
    expect(await log(a)).toEqual(['warn shell: stored', 'warn shell: pending']);
  });

  it('holds a line whose write is under way', async () => {
    const a = makeAvatar('p1');
    signIn(a);
    deliver(a, line('in flight'));
    let land!: () => void;
    vi.spyOn(PersistenceManager.get(), 'saveMany').mockImplementationOnce(() => new Promise((r) => { land = () => r([] as never); }));
    const flushed = RecordApi.flush();
    expect(await log(a)).toEqual(['warn shell: in flight']);
    land();
    await flushed;
  });

  it('begins at sign-in, goes on through another body of theirs, and ends at sign-out', async () => {
    const a = makeAvatar('p1');
    signIn(a);
    deliver(a, line('first'));
    // A circle's body, a shade, or a dropped connection: the same player enters again.
    const other = makeAvatar('p1');
    signIn(other);
    deliver(other, line('second'));
    expect(await log(other)).toEqual(['warn shell: first', 'warn shell: second']);
    signOut(other);
    signIn(a);
    expect(await log(a)).toEqual([]);
  });

  it('shows 500 at most, the newest, and asks the store for no more', async () => {
    const a = makeAvatar('p1');
    signIn(a);
    for (let i = 0; i < 503; i++) deliver(a, line(`line ${i}`));
    await RecordApi.flush();
    const asked = vi.spyOn(PersistenceManager.get(), 'find');
    const lines = await log(a);
    expect(lines).toHaveLength(500);
    expect(lines[0]).toBe('warn shell: line 3');
    expect(asked).toHaveBeenCalledWith(Collections.PlayerFrames, expect.objectContaining({ owner: 'p1', seq: { $gte: expect.any(Number) } }), expect.objectContaining({ limit: 500 }));
  });

  it('⭐ what went wrong is under a broken command only when `errors` lists it to them', async () => {
    const a = makeAvatar('p1');
    signIn(a);
    deliver(a, { ...frame('It broke. Reference 7QF2.', 'shell.error'), tags: MessageApi.Tags.Log.broke('7QF2') });
    const listed = vi.spyOn(DiagnosticApi, 'list').mockResolvedValue([]);
    expect(await log(a)).toEqual(['error command: It broke. Reference 7QF2.']);
    expect(listed).toHaveBeenCalledWith({ ref: ['7QF2'], limit: 1 });
    listed.mockResolvedValue([{ ref: '7QF2', message: "'<b>' is not a band" } as never]);
    expect(await log(a)).toEqual(["error command: It broke. Reference 7QF2.\n'&lt;b&gt;' is not a band"]);
  });

  it('a guest has none, and nobody else begins or ends one', async () => {
    const guest = makeAvatar('');
    signIn(guest);
    expect(await as(guest, () => RecordApi.sessionLog())).toEqual({ ok: false, reason: 'log-guest', facts: {} });
    const a = makeAvatar('p1');
    expect(() => asModule('/test/x#X', () => RecordApi.sessionEnds(a.getPlayerId() ?? ''))).toThrow(/denied/i);
  });

  it('`log save` keeps the lines as words under ~/logs, never over an earlier one', async () => {
    const stored = new Map<string, Record<string, unknown>>();
    vi.spyOn(DocumentApi, 'read').mockImplementation(async (path) => (stored.has(path) ? ({ data: stored.get(path) } as never) : null));
    vi.spyOn(DocumentApi, 'save').mockImplementation(async (path, _kind, data) => {
      stored.set(path, data);
      return 'v1';
    });
    const remy = makeAvatar('remy');
    signIn(remy);
    const save = (who: Avatar, name: string) => as(who, () => RecordApi.saveSessionLog(name));
    expect(await save(remy, 'x')).toEqual({ ok: false, reason: 'log-nothing-to-save', facts: {} });
    deliver(remy, { ...line('unknown variable: $foo &lt;b&gt;'), meta: { timestamp: Date.UTC(2026, 11, 29, 10, 14) } });
    expect(await save(remy, 'Wear broke!')).toEqual({ ok: true, path: '~/logs/wear-broke' });
    expect(stored.get('/home/remy/logs/wear-broke')).toEqual({
      savedAt: expect.any(Number),
      lines: ['2026-12-29T10:14:00.000Z warn shell: unknown variable: $foo <b>'],
    });
    expect(await save(remy, 'wear-broke')).toEqual({ ok: false, reason: 'log-already-saved', facts: { name: 'wear-broke' } });
    const guest = makeAvatar('');
    expect(await save(guest, 'x')).toEqual({ ok: false, reason: 'log-no-home', facts: {} });
  });
});
