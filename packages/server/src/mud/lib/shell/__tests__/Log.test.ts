/**
 * LogMixin — `log save`: a copy in the person's own home, once per name, and
 * the three ways there is nothing to keep. What feeds the log, and what it
 * prints, is `api/__tests__/mudlog.test.ts`.
 */

import '../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Avatar from '../../../platform/agent/PrimaryAvatar';
import { DocumentApi } from '../../../api/document';
import { StuffApi } from '../../../api/stuff';
import { TestHarnessApi } from '../../../api/test-harness';
import { asModule, makeStuffAtPath } from '../../security/__tests__/test-setup';

const HOME = '/home/remy';
let stored: Map<string, Record<string, unknown>>;

function person(identity: string, id: string): Avatar {
  const av = makeStuffAtPath(() => new Avatar(), identity);
  av.setPlayerId(id);
  return av;
}
const told = (who: Avatar, said: string): void =>
  asModule('/platform/idea/api/MudlogLogic#MudlogLogic', () =>
    who.keepLogLine({ id: said, at: Date.UTC(2026, 11, 29, 10, 14), level: 'warn', category: 'shell', said }),
  );
const save = (who: Avatar, name: string) => TestHarnessApi.actAs(who, () => who.saveLog(name));

beforeEach(() => {
  StuffApi.clearAll();
  stored = new Map();
  vi.spyOn(DocumentApi, 'read').mockImplementation(async (path) => (stored.has(path) ? ({ data: stored.get(path) } as never) : null));
  vi.spyOn(DocumentApi, 'save').mockImplementation(async (path, _kind, data) => {
    stored.set(path, data);
    return 'v1';
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('log save', () => {
  it('keeps the lines as words under ~/logs, never over an earlier one', async () => {
    const remy = person('/platform/agent/Avatar/remy', 'remy');
    told(remy, 'unknown variable: $foo &lt;b&gt;');
    expect(await save(remy, 'Wear broke!')).toEqual({ ok: true, path: '~/logs/wear-broke' });
    expect(stored.get(`${HOME}/logs/wear-broke`)).toEqual({
      savedAt: expect.any(Number),
      lines: ['2026-12-29T10:14:00.000Z warn shell: unknown variable: $foo <b>'],
    });
    expect(await save(remy, 'wear-broke')).toEqual({ ok: false, reason: 'log-already-saved', facts: { name: 'wear-broke' } });
  });

  it('refuses an empty log, and a guest, who has no home', async () => {
    const remy = person('/platform/agent/Avatar/remy', 'remy');
    expect(await save(remy, 'x')).toEqual({ ok: false, reason: 'log-nothing-to-save', facts: {} });
    const guest = person('/platform/agent/Avatar/guest-1', 'guest-1');
    told(guest, 'hm');
    expect(await save(guest, 'x')).toEqual({ ok: false, reason: 'log-no-home', facts: {} });
    expect(stored.size).toBe(0);
  });

  it('⛔ nobody else reads or saves it, though their code holds the body', () => {
    const remy = person('/platform/agent/Avatar/remy', 'remy');
    const wren = person('/platform/agent/Avatar/wren', 'wren');
    expect(() => TestHarnessApi.actAs(wren, () => remy.sessionLog())).toThrow(/TheirOwnAct/);
    expect(() => TestHarnessApi.actAs(wren, () => remy.saveLog('x'))).toThrow(/TheirOwnAct/);
  });
});
