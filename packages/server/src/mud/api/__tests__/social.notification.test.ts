/**
 * ⭐ Who may put an entry on somebody's phone, and who may take one off (the
 * inbox build, D7; P23, P29): each branch of the gates on
 * `SocialApi.notification`, `phoneList`, `readPhone` and `clearApp`, refusing.
 * Driven through the DECORATED Api, called as each caller by a frame that
 * names it, as `social.notice.test.ts` is.
 *
 *   (a) a person's own line files for the person, and nobody else;
 *   (b) the kernel's three message producers file on Messages alone;
 *   (c) a message's sender files on Messages alone, in their own name.
 *
 * And inside: the key must be declared on the app's row, read at the act.
 */

import '../../../test-bootstrap';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SocialApi, type NotificationSpec } from '../social';
import { ExecutionContextApi } from '../execution-context';
import { ModuleApi } from '../module';
import { ParcelApi } from '../parcel';
import { PlayerApi } from '../player';
import { PersistableApi } from '../persistable';
import { SubscriptionApi } from '../subscription';
import { StuffApi } from '../stuff';
import { Template } from '../../lib/stuff/Template';
import { SecurityError } from '../../lib/security/errors';
import { installKeptFake, type KeptFake } from '../../lib/document/__tests__/kept-fake';

const AVA = '/platform/agent/Avatar/ava';
const BO = '/platform/agent/Avatar/bo';
const MESSAGES = '/platform/idea/app/messages';
const PLOT = '/trade/farming/idea/app/plot';

class Employment {}
class Contract {}
class Player {}
class Court {}
/** A body with a line, and one that also sends messages: the mixins' markers, and an identity. */
class Lined {
  static _mixinName = 'HasLineMixin';
  constructor(private readonly path: string) {}
  getIdentityPath(): string {
    return this.path;
  }
}
class Sender {
  static _mixinName = 'CommsMixin';
  constructor(private readonly path: string) {}
  getIdentityPath(): string {
    return this.path;
  }
}

let kept: KeptFake;

const as = <T>(caller: unknown, act: () => Promise<T>): Promise<T> =>
  ExecutionContextApi.run(null, caller, 'act', undefined, async () => act()) as Promise<T>;
const file = (caller: unknown, who: string, spec: NotificationSpec): Promise<void> =>
  as(caller, () => SocialApi.notification(who, spec));

const message = (over: Partial<NotificationSpec> = {}): NotificationSpec => ({
  app: MESSAGES, key: 'message', facts: { text: 'you coming tonight?' }, ...over,
});
const ripe: NotificationSpec = { app: PLOT, key: 'ripe', facts: {} };
const filed = (): string[] => [...kept.docs.keys()];

beforeEach(() => {
  vi.restoreAllMocks();
  ModuleApi._stampForTest(Employment, '/platform/idea/api/EmploymentLogic#EmploymentLogic');
  ModuleApi._stampForTest(Contract, '/platform/idea/api/ContractLogic#ContractLogic');
  ModuleApi._stampForTest(Player, '/platform/idea/api/PlayerLogic#PlayerLogic');
  ModuleApi._stampForTest(Court, '/platform/idea/api/CourtLogic#CourtLogic');
  kept = installKeptFake();
  const rows: Record<string, unknown> = {
    [MESSAGES]: { notifications: { message: { reason: 'message-said' } } },
    [PLOT]: { notifications: { ripe: { reason: '/trade/farming/reasons/ripe' } } },
  };
  vi.spyOn(Template, 'findByPath').mockImplementation((async (p: string) => (rows[p] ? { data: rows[p] } : null)) as never);
  vi.spyOn(PlayerApi, 'isAvatarIdentityPath').mockImplementation((p) => typeof p === 'string' && p.startsWith('/platform/agent/Avatar/'));
  vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockReturnValue(undefined);
  vi.spyOn(ParcelApi, 'homePathFor').mockImplementation((p) => `/home/${String(p).slice(String(p).lastIndexOf('/') + 1)}`);
  vi.spyOn(StuffApi, 'findByIdentityPath').mockReturnValue([]);
  vi.spyOn(PersistableApi, 'storedField').mockResolvedValue(undefined);
  vi.spyOn(SubscriptionApi, 'poke').mockImplementation(() => undefined);
});

describe('⭐ who may file on a phone (D7)', () => {
  it('(a) a person’s own line files for them, any app’s; never on another’s phone', async () => {
    await file(new Lined(AVA), AVA, ripe);
    expect(filed()).toEqual(['/home/ava/phone/1']);
    await expect(file(new Lined(BO), AVA, ripe)).rejects.toThrow(SecurityError);
    expect(filed()).toHaveLength(1);
  });

  it('(b) each kernel producer files on Messages, and on no other app', async () => {
    for (const caller of [new Employment(), new Contract(), new Player()]) {
      await file(caller, AVA, message({ who: "Dave's Bar" }));
      await expect(file(caller, AVA, ripe)).rejects.toThrow(SecurityError);
    }
    expect(filed()).toHaveLength(3);
  });

  it('(b) any other module is refused, the court included', async () => {
    await expect(file(new Court(), AVA, message())).rejects.toThrow(SecurityError);
    expect(filed()).toEqual([]);
  });

  it('(c) a message’s sender files it in their own name only, on Messages only', async () => {
    await file(new Sender(BO), AVA, message({ from: BO, who: 'Bo' }));
    expect(filed()).toEqual(['/home/ava/phone/1']);
    await expect(file(new Sender(BO), AVA, message({ from: '/platform/agent/Avatar/cal' }))).rejects.toThrow(SecurityError);
    await expect(file(new Sender(BO), AVA, message())).rejects.toThrow(SecurityError);
    await expect(file(new Sender(BO), AVA, { ...ripe, from: BO })).rejects.toThrow(SecurityError);
    expect(filed()).toHaveLength(1);
  });

  it('nobody, and code with no name, is refused', async () => {
    for (const caller of [null, {}]) await expect(file(caller, AVA, message())).rejects.toThrow(SecurityError);
    expect(filed()).toEqual([]);
  });

  it('⭐ a key the app’s row does not declare throws, never drops; and an app with no row', async () => {
    await expect(file(new Lined(AVA), AVA, { ...ripe, key: 'rotten' })).rejects.toThrow(/declares no notification 'rotten'/);
    await expect(file(new Lined(AVA), AVA, { ...ripe, app: '/home/bo/idea/app/forged' })).rejects.toThrow(/declares no/);
    expect(filed()).toEqual([]);
  });

  it('a fact that is a live thing is a defect, never stored', async () => {
    await expect(file(new Employment(), AVA, message({ facts: { text: {} as never } }))).rejects.toThrow(TypeError);
    expect(filed()).toEqual([]);
  });
});

describe('⭐ whose list it is', () => {
  it('the list, its marks and its clearing are the person’s own line’s alone', async () => {
    await file(new Lined(AVA), AVA, ripe);
    for (const caller of [new Lined(BO), new Sender(AVA), new Employment(), null]) {
      await expect(as(caller, async () => SocialApi.phoneList(AVA, null))).rejects.toThrow(SecurityError);
      await expect(as(caller, async () => SocialApi.readPhone(AVA, 'all', null))).rejects.toThrow(SecurityError);
      await expect(as(caller, async () => SocialApi.clearApp(AVA, PLOT))).rejects.toThrow(SecurityError);
    }
    expect(filed()).toHaveLength(1);
    await as(new Lined(AVA), () => SocialApi.clearApp(AVA, PLOT));
    expect(filed()).toEqual([]);
  });
});
