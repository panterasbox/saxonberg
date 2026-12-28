/**
 * Escape battery — PLAY: what a player does in a circle is not the field's
 * play (`labor_events` refuses a circle's writes, by its schema doc), so
 * nothing in there may be noted into their account's open bucket — a bucket
 * is memory until it is kept, and is kept from the field.
 *
 * ⭐ And it must not cost them the command (#378): the play log looked for
 * the acting body's ACCOUNT on its body of record, which stands on the far
 * side of the boundary, so every command in a circle was refused — `go out`
 * with them. Driven through the real command path, over a real crossing,
 * with the play sink installed as the booted world installs it.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { SandboxApi } from '../../../../api/sandbox';
import { StuffApi } from '../../../../api/stuff';
import { ShadowApi } from '../../../../api/shadow';
import { EventApi } from '../../../../api/event';
import { AppApi } from '../../../../api/app';
import { CompactApi } from '../../../../api/compact';
import { PlayerApi } from '../../../../api/player';
import { StandingApi } from '../../../../api/standing';
import { ContainmentApi } from '../../../../api/containment';
import { ExecutionContextApi, OMNI_SCOPE } from '../../../../api/execution-context';
import { AppSettingKeys } from '../../../config/AppSettings';
import { Stuff } from '../../../stuff/Stuff';
import { User } from '../../../identity/User';
import { Document } from '../../../persistence/Document';
import { LaborLogic } from '../../../../platform/idea/api/LaborLogic';
import EventRegistry from '../../../../platform/idea/registry/EventRegistry';
import PingController from '../../../../platform/idea/cmd/system/PingController';
import Interactive from '../../../../platform/idea/Interactive';
import Avatar from '../../../../platform/agent/PrimaryAvatar';
import Location from '../../../../platform/place/Location';
import { asModule, makeStuffAtPath, seedKernelContentStore } from '../../../security/__tests__/test-setup';

// A crossing runs a whole session ceremony (see crossing.escape.test.ts).
vi.setConfig({ testTimeout: 30_000 });

const PLAYER = 'circle-player';
const SCOPE = `/home/${PLAYER}`;

const labor = (): LaborLogic => StuffApi.singletonSync('/platform/idea/api/labor', () => new LaborLogic());
/** How many accounts have play noted since this was last asked (each open bucket is ended). */
const noted = (): Promise<number> =>
  ExecutionContextApi.runRoot(StandingApi, 'test', () => labor().flush(Date.now() + 1), { acting: { system: 'test' } });

let avatar: Avatar;
let interactive: Interactive;

beforeEach(async () => {
  Document.setMarshallerResolver(() => undefined, async () => undefined);
  StuffApi.clearAll();
  ShadowApi._clearAllForTesting();
  EventApi._clearAllForTesting();
  ExecutionContextApi._clearForTesting();
  seedKernelContentStore([
    { path: '/platform/place/sandbox/CircleFloor', class: '/platform/place/sandbox/CircleFloor', data: {} },
    { path: '/platform/agent/sandbox/SandboxAvatar', class: '/platform/agent/sandbox/SandboxAvatar', data: { playerId: '' } },
    { path: '/platform/idea/cmd/system/PingController', class: '/platform/idea/cmd/system/PingController', data: {} },
  ]);
  const reg = await StuffApi.create(() => {
    const r = new EventRegistry();
    Stuff._stampTemplatePath(r, '/platform/idea/registry/EventRegistry');
    return r;
  });
  StuffApi.unregister(reg);
  StuffApi.register(reg);
  EventApi._setRegistryForTesting(reg);

  const setting = AppApi.setting.bind(AppApi);
  vi.spyOn(AppApi, 'setting').mockImplementation(((key: string) =>
    key === AppSettingKeys.laborBucketSeconds ? '600' : setting(key as never)) as never);
  ExecutionContextApi.installRootSink(StandingApi, (p) => labor().played(p));

  const user = Object.assign(new User(), { _id: 'acct', playerIds: [PLAYER] });
  avatar = await StuffApi.create(() => new Avatar(), { playerId: PLAYER });
  Stuff._stampTemplatePath(avatar, Avatar.getTemplatePath(PLAYER));
  avatar.setUser(user);
  vi.spyOn(avatar, 'save').mockResolvedValue(undefined);
  ContainmentApi.move(avatar, makeStuffAtPath(() => new Location(), '/test/place/bar'));
  interactive = await StuffApi.create(() => new Interactive('sock-play', 'sess-play', user));
  interactive.transferTo(avatar);
});

afterEach(async () => {
  if (SandboxApi.sessionForScope(SCOPE)) await SandboxApi.closeSession(SCOPE);
  ExecutionContextApi._clearForTesting();
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

/** A line typed by whoever is on the line now, rooted as the socket roots it. Its outcome. */
async function type(text: string): Promise<string> {
  const giver = interactive.getHolder() as unknown as Avatar;
  let status = 'never answered';
  await ExecutionContextApi.runRoot(giver, 'executeCommand', () => {
    const scope = giver.getCircleScope();
    if (scope !== null) ExecutionContextApi.establishCircleScope(scope);
    return giver.executeCommand(text, { interactive, clientRef: 'typed', onOutcome: (s) => { status = s; } });
  }, { acting: { actor: giver } });
  return status;
}

describe('sandbox-escape: play', () => {
  it('⭐ a command in a circle runs, and is nobody\'s play; the same one in the field is', async () => {
    expect(await type('ping')).toBe('ok');
    expect(await noted(), 'in the field it is noted').toBe(1);

    await SandboxApi.enter(avatar);
    expect((interactive.getHolder() as unknown as Stuff).getCircleScope()).toBe(SCOPE);
    expect(await type('ping')).toBe('ok');
    expect(await noted(), 'in the circle it is not').toBe(0);

    await SandboxApi.exit(SandboxApi.activeBodyFor(PLAYER)!);
    expect(await type('ping')).toBe('ok');
    expect(await noted(), 'and back out it is again').toBe(1);
  });

  it('⭐ the line that walks them out is answered, on the body it leaves them on', async () => {
    await SandboxApi.enter(avatar);
    const vessel = interactive.getHolder() as unknown as Avatar;
    const sent = new Map<string, string>();
    vi.spyOn(Interactive.prototype, 'sendEnvelope').mockImplementation((e) => {
      if (e.type === 'dispatch-response' && e.ref) sent.set(e.ref, e.outcome.status);
    });
    // `ping`, standing in for `go out` (whose modes need a booted world).
    vi.spyOn(PingController.prototype, 'execute').mockImplementation(async () => SandboxApi.exit(vessel));
    await type('ping');
    expect(vessel.isDestroyed()).toBe(true);
    expect((interactive.getHolder() as unknown as Stuff).stuffId).toBe(avatar.stuffId);
    expect([...sent]).toEqual([['typed', 'ok']]);
  });

  it('⭐ the body worn in a circle is its player\'s account: what an account may not do, it may not do from in there', async () => {
    const outside = avatar.moderationSubject().key;
    expect(outside).toBe('account:acct');
    await SandboxApi.enter(avatar);
    const vessel = interactive.getHolder() as unknown as Avatar;
    // A mute is kept by the account; keyed as a guest, the vessel walked past it.
    expect(ExecutionContextApi.runRoot(vessel, 'ask', () => vessel.moderationSubject().key, { acting: { actor: vessel }, circleScope: SCOPE })).toBe(outside);
  });

  it('⭐ a refused save leaves nothing behind: the account object is the session\'s, and outlives the circle', async () => {
    const user = avatar.getUser()!;
    Object.assign(user, { playerIds: [PLAYER, 'second'], compactPlayerId: PLAYER });
    vi.spyOn(PlayerApi, 'nameInFullOf').mockResolvedValue('Second');
    await SandboxApi.enter(avatar);
    const vessel = interactive.getHolder() as unknown as Avatar;
    await expect(
      asModule('/platform/idea/cmd/author/player/PlayerCompactController', () => {
        ExecutionContextApi.establishCircleScope(SCOPE);
        return CompactApi.designateCompactCharacter(vessel, 'second');
      }),
    ).rejects.toThrow(/field-visible/);
    expect(user.compactCharacterId()).toBe(PLAYER);
  });

  it('⭐ an act the edge stops is refused in words, and the edge\'s own text is never read', async () => {
    const far = makeStuffAtPath(() => new Location(), '/test/place/far');
    vi.spyOn(PingController.prototype, 'execute').mockImplementation(async () => { far.getPresentation(); far.getContents(); });
    const said: Array<{ status: string; notes: unknown }> = [];
    vi.spyOn(Interactive.prototype, 'sendEnvelope').mockImplementation((e) => {
      if (e.type === 'dispatch-response') said.push(e.outcome as never);
    });
    await SandboxApi.enter(avatar);
    expect(await type('ping')).toBe('declined');
    expect(said.at(-1)?.notes).toContainEqual(expect.objectContaining({ kind: 'refused', reason: 'inside-circle' }));
    expect(JSON.stringify(said)).not.toMatch(/sandbox boundary/);
  });

  it('an act finishing under the system\'s own root is still its player\'s play', () => {
    const taken = ExecutionContextApi.runRoot(avatar, 'finish', () => {
      ExecutionContextApi.markRootPlayed();
      return ExecutionContextApi.notePresence('place', '/test/place/bar');
    }, { acting: { actor: avatar }, circleScope: OMNI_SCOPE });
    expect(taken).toBe(true);
  });
});
