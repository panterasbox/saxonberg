/**
 * ProfileLogic.personTip — who someone is, at tooltip size (forums W11).
 *
 * ⭐ What it may say is the asker's own relationship plus what `score`
 * shows a stranger, read from what is already kept:
 *  - a stranger's tip carries no contacts label, no name they were never
 *    told, nothing a privacy setting keeps;
 *  - someone not in the world gets the asker's memory alone (no card);
 *  - a disguise that hides who they are is never tied to them;
 *  - the asker must be who is acting; anyone not a player gets nothing;
 *  - ⭐ a body by its `#<id>` only when the asker could have seen it named:
 *    in their sight, or on a channel they are both on (the /finalize audit).
 *
 * The substrate Apis are stubbed (the `ProfileLogic.test.ts` precedent):
 * a pure logic test — no DB, no perception, no real mixins.
 */

import "../../../../../test-bootstrap";

import { describe, it, expect, afterEach, vi } from 'vitest';
import { MixinApi } from '../../../../api/mixin';
import { PlayerApi } from '../../../../api/player';
import { RenownApi } from '../../../../api/renown';
import { ConnectionApi } from '../../../../api/connection';
import { ShellApi } from '../../../../api/shell';
import { StuffApi } from '../../../../api/stuff';
import { ProxyApi } from '../../../../api/proxy';
import { AccessApi } from '../../../../api/access';
import { PerceptionApi } from '../../../../api/perception';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import { ProfileLogic } from '../ProfileLogic';

function logicRaw(): ProfileLogic {
  const proxy = StuffApi.createSync(() => new ProfileLogic());
  return (proxy as never as Record<symbol, ProfileLogic>)[ProxyApi.RAW_TARGET]!;
}

const REMY = '/platform/agent/Avatar/p-remy';
const DAY = 86_400_000;

/** A player body: Remy, who shows nothing by her settings unless `shown`. */
function makeRemy(opts: { shown?: boolean; masked?: boolean; joined?: number } = {}): Stuff {
  return {
    stuffId: 's-remy',
    getIdentityPath: () => REMY,
    getTemplatePath: () => '/platform/agent/Avatar',
    getPlayerId: () => 'p-remy',
    getPresentation: () => 'Remy',
    describeFor: () => 'a short dwarf',
    getSpecies: () => ({ getCommonNames: () => ['dwarf'] }),
    getLifecycleState: () => 'adult',
    getSex: () => 'female',
    getPronouns: () => 'she/her',
    getDisguise: () => (opts.masked ? { masksIdentity: true } : null),
    getUser: () => ({ createdAt: new Date(opts.joined ?? Date.now() - 2 * DAY) }),
    presenceStatus: () => 'active',
    showsTo: () => opts.shown === true,
    competenceDigestCached: () => [{ discipline: 'smithing', band: 'novice' }],
  } as unknown as Stuff;
}

function makeViewer(opts: { contacts?: { kind: 'avatar'; playerId: string; label: string }[]; known?: string | null } = {}): Stuff {
  return {
    stuffId: 's-ava',
    getIdentityPath: () => '/platform/agent/Avatar/p-ava',
    getPlayerId: () => 'p-ava',
    allContacts: () => opts.contacts ?? [],
    knownNameOf: () => opts.known ?? null,
  } as unknown as Stuff;
}

function stub(live: Stuff | undefined): void {
  vi.spyOn(AccessApi, 'requireActor').mockImplementation(() => {});
  vi.spyOn(AccessApi, 'isReader').mockReturnValue(false);
  vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockReturnValue(live as never);
  vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation((s: Stuff) => s.stuffId === 's-remy');
  vi.spyOn(StuffApi, 'findById').mockImplementation((id: string) => (live && id === live.stuffId ? live : undefined));
  vi.spyOn(MixinApi, 'isOrganism').mockReturnValue(true);
  vi.spyOn(MixinApi, 'isGendered').mockReturnValue(true);
  vi.spyOn(MixinApi, 'isDisguisable').mockReturnValue(true);
  vi.spyOn(MixinApi, 'isContacts').mockReturnValue(true);
  vi.spyOn(MixinApi, 'isBeliefStore').mockReturnValue(true);
  vi.spyOn(MixinApi, 'isPrivacy').mockReturnValue(true);
  vi.spyOn(MixinApi, 'isAdvancing').mockReturnValue(true);
  vi.spyOn(ConnectionApi, 'originOf').mockReturnValue({ country: 'Canada' } as never);
  vi.spyOn(ShellApi, 'resolveSetting').mockReturnValue('anyone' as never);
  vi.spyOn(RenownApi, 'renownOf').mockReturnValue(0);
  // A body named on a line is in the asker's sight unless a test says not.
  vi.spyOn(PerceptionApi, 'perceives').mockReturnValue(true);
}

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('ProfileLogic.personTip', () => {
  it('a stranger in the world: how they look, the card facts, New here — nothing private', async () => {
    const remy = makeRemy();
    stub(remy);
    const viewer = makeViewer();
    const tip = (await logicRaw().personTip(viewer, REMY))!;
    expect(AccessApi.requireActor).toHaveBeenCalledWith(viewer);
    expect(tip.name).toBe('a short dwarf');
    expect(tip.relation).toEqual({ kind: 'stranger' });
    expect(tip.here).toBe(true);
    expect(tip.physical).toEqual(['dwarf', 'female', 'she/her', 'adult']);
    expect(tip.facts).toEqual(['From Canada']);
    expect(tip.joinedAt).toBeGreaterThan(Date.now() - 3 * DAY);
    // ⭐ Her settings keep her renown and skills: neither is shown.
    expect(tip.standing).toBeUndefined();
    expect(JSON.stringify(tip)).not.toContain('Remy');
  });

  it('standing shows only by the subject\'s own setting, from the cached reads', async () => {
    stub(makeRemy({ shown: true, joined: Date.now() - 30 * DAY }));
    const tip = (await logicRaw().personTip(makeViewer(), '#s-remy'))!;
    expect(tip.standing).toEqual(['renown: dormant', 'skilled: smithing (novice)']);
    // An old account is not new.
    expect(tip.joinedAt).toBeUndefined();
  });

  it('your relationship is your own: the first of your lists that keeps them, else introduced', async () => {
    stub(makeRemy());
    const contact = (await logicRaw().personTip(
      makeViewer({ contacts: [{ kind: 'avatar', playerId: 'p-remy', label: 'smiths' }, { kind: 'avatar', playerId: 'p-remy', label: 'friends' }] }),
      REMY,
    ))!;
    expect(contact.relation).toEqual({ kind: 'contact', label: 'friends' });
    const met = (await logicRaw().personTip(makeViewer({ known: 'Remy' }), REMY))!;
    expect(met.relation).toEqual({ kind: 'introduced' });
  });

  it('not in the world: your memory alone — the name you know, your relationship, no card read', async () => {
    stub(undefined);
    const tip = (await logicRaw().personTip(
      makeViewer({ known: 'Remy', contacts: [{ kind: 'avatar', playerId: 'p-remy', label: 'friends' }] }),
      REMY,
    ))!;
    expect(tip).toEqual({ name: 'Remy', relation: { kind: 'contact', label: 'friends' }, here: false });
    expect(ConnectionApi.originOf).not.toHaveBeenCalled();
  });

  it('a disguise that hides who they are is never tied to them', async () => {
    stub(makeRemy({ masked: true }));
    const viewer = makeViewer({ contacts: [{ kind: 'avatar', playerId: 'p-remy', label: 'friends' }] });
    // Hovered on a line's body: only how they look.
    expect(await logicRaw().personTip(viewer, '#s-remy')).toEqual({ name: 'a short dwarf', relation: { kind: 'stranger' }, here: true });
    // Hovered on a name: nothing ties the name to the body in the room.
    expect(await logicRaw().personTip(viewer, REMY)).toEqual({ name: null, relation: { kind: 'contact', label: 'friends' }, here: false });
  });

  it('anyone not a player gets nothing', async () => {
    stub(undefined);
    expect(await logicRaw().personTip(makeViewer(), '#s-gus')).toBeNull();
    expect(await logicRaw().personTip(makeViewer(), '/test/agent/gus')).toBeNull();
  });

  it('⭐ a body by its id answers only someone in your sight or on a channel you share (the /finalize audit)', async () => {
    stub(makeRemy());
    vi.mocked(PerceptionApi.perceives).mockReturnValue(false);
    const shares = vi.fn(async (a: string, b: string) => a === 'p-ava' && b === 'p-remy');
    const find = vi.spyOn(StuffApi, 'findByTemplatePath').mockReturnValue(undefined);
    // Neither in sight nor on a shared channel: nobody, not even whether they are in the world.
    expect(await logicRaw().personTip(makeViewer(), '#s-remy')).toBeNull();
    find.mockReturnValue({ sharesChannel: shares } as never);
    expect((await logicRaw().personTip(makeViewer(), '#s-remy'))?.here).toBe(true);
    expect(shares).toHaveBeenCalledWith('p-ava', 'p-remy');
    shares.mockResolvedValue(false);
    expect(await logicRaw().personTip(makeViewer(), '#s-remy')).toBeNull();
    // A name (a mention) is the asker's own memory and the card's public facts — unchanged.
    expect((await logicRaw().personTip(makeViewer(), REMY))?.here).toBe(true);
  });

  it('your own name: This is you', async () => {
    const remy = makeRemy();
    stub(remy);
    expect((await logicRaw().personTip(remy, REMY))?.relation).toEqual({ kind: 'self' });
  });
});
