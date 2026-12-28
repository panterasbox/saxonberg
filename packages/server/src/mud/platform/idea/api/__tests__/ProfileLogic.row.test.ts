/**
 * ⭐ What a row of `who` calls somebody (sweep-2 review): whoever the viewer
 * recognizes is named wherever they stand; a stranger, and anybody under a
 * disguise, reads as a look reads them; `who --here` is a look at the room.
 * Real beliefs, a real disguise and the real naming face; the light is a
 * sight gate that refuses.
 */

import '../../../../../test-bootstrap';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MessageFrame } from '@saxonberg/types';
import { GroupApi } from '../../../../api/group';
import { Mml } from '../../../../api/mml';
import { PlayerApi } from '../../../../api/player';
import { NotifyPolicyMixin } from '../../../../lib/social/NotifyPolicy';
import { SocialLogic } from '../SocialLogic';
import { RECOGNITION, BeliefStoreMixin } from '../../../../lib/belief/BeliefStore';
import { PerceptionMixin } from '../../../../lib/perception/Perception';
import { SensorMixin } from '../../../../lib/message/Sensor';
import { ContainableMixin } from '../../../../lib/spatial/Containable';
import { NamedMixin } from '../../../../lib/description/Named';
import { VisibleMixin } from '../../../../lib/description/Visible';
import { PerceptibleMixin } from '../../../../lib/description/Perceptible';
import { StatusMixin } from '../../../../lib/status/Status';
import { OrganismMixin } from '../../../../lib/species/Organism';
import { PersonaMixin } from '../../../../lib/character/Persona';
import { DisguisableMixin } from '../../../../lib/disguise/Disguisable';
import { Idea } from '../../../../lib/stuff/Idea';
import { StuffApi } from '../../../../api/stuff';
import { ProxyApi } from '../../../../api/proxy';
import { makeStuff, makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import { ProfileLogic } from '../ProfileLogic';

class Viewer extends BeliefStoreMixin(PerceptionMixin(SensorMixin(ContainableMixin(NamedMixin(Idea))))) {}
class Person extends PersonaMixin(
  DisguisableMixin(StatusMixin(PerceptibleMixin(VisibleMixin(OrganismMixin(NamedMixin(ContainableMixin(Idea))))))),
) {}

/** The place they stand in is dark: no one there can be made out. */
class Dark extends Idea {
  public canSee(): boolean {
    return false;
  }
}
const VISION = '/platform/idea/modalities/vision';
const HOOD = { appearsAs: 'hooded figure', covers: ['face'], masksIdentity: true };

let n = 0;
function meet(known: boolean): { v: Viewer; p: Person; row: (asSeen?: boolean) => { header: string; recognized: boolean } } {
  const v = makeStuff(() => new Viewer());
  const p = makeStuffAtPath(() => new Person(), `/obj/npc/row-${n++}`);
  p.setName('Mitch');
  p.setShortDescription('city guard');
  if (known) v.know(RECOGNITION, p.getIdentityPath()!, { knownAs: 'Mitch' });
  // The raw instance: the gate admits the viewer's own face alone.
  const logic = (StuffApi.createSync(() => new ProfileLogic()) as never as Record<symbol, ProfileLogic>)[ProxyApi.RAW_TARGET]!;
  const row = (asSeen = false): { header: string; recognized: boolean } => {
    const { header, recognized } = logic.composeRow(v, p, asSeen);
    return { header, recognized };
  };
  return { v, p, row };
}
const lightsOut = (): unknown => makeStuffAtPath(() => new Dark(), VISION);

afterEach(() => {
  for (const m of StuffApi.findAllByTemplatePath(VISION)) StuffApi.unregister(m);
});

describe('a row of who', () => {
  it('⭐⭐ names somebody the viewer knows, in the dark as in the light', () => {
    const { row } = meet(true);
    expect(row()).toEqual({ header: 'Mitch', recognized: true });
    lightsOut();
    expect(row()).toEqual({ header: 'Mitch', recognized: true });
  });

  it('⭐⭐ never names somebody veiled, in the dark or in the light, nor says the viewer knows them', () => {
    const { p, row } = meet(true);
    p.setDisguise(HOOD);
    const lit = row();
    expect(lit).toEqual({ header: 'a hooded figure', recognized: false });
    lightsOut();
    const dark = row();
    expect(dark.recognized).toBe(false);
    expect(dark.header).not.toContain('Mitch');
  });

  it('a stranger reads as a look reads them', () => {
    const { p, v, row } = meet(false);
    expect(row()).toEqual({ header: 'a city guard', recognized: false });
    lightsOut();
    expect(row()).toEqual({ header: p.describeFor(v), recognized: false });
    expect(row().header).not.toContain('city guard');
  });

  it('⭐ `--here` is a look at the room: somebody who cannot be made out there is not named', () => {
    const { p, v, row } = meet(true);
    expect(row(true).header).toBe('Mitch');
    lightsOut();
    expect(row(true).header).toBe(p.describeFor(v));
    expect(row(true).header).not.toContain('Mitch');
  });
});

/**
 * ⭐⭐ The notice that somebody came or went (sweep-2 review) names them by the
 * same rule: every one of its four lines, over the real relay.
 */
describe('the line that somebody came or went', () => {
  const GROUP = '/test/groups/friends';
  /** A reader with a rule that shows them, and what they were told. */
  class Reader extends NotifyPolicyMixin(Viewer) {
    public told: string[] = [];
    public override getPlayerId(): string { return 'reader'; }
    public isConnected(): boolean { return true; }
    protected override handleMessage(frame: unknown): void {
      const f = frame as MessageFrame;
      if (f.topic === 'session.presence') this.told.push(Mml.stripTags(String(f.body)).trim());
    }
  }
  /** Somebody with a line of their own. */
  class Caller extends Person {
    public getConnectionCountry(): undefined { return undefined; }
    public override getPlayerId(): string { return 'caller'; }
    public presenceStatus(): string { return 'active'; }
    /** How many windows they are at. */
    public windows = 1;
    public getInteractives(): ReadonlySet<number> { return new Set(Array.from({ length: this.windows }, (_, i) => i)); }
  }
  const EVENTS = [
    ['loggedIn', 'entered the game'],
    ['reconnected', 'reconnected'],
    ['loggedOut', 'left the game'],
    ['disconnected', 'disconnected'],
  ] as const;

  function stage(known: boolean): { reader: Reader; caller: Caller; hear: (event: (typeof EVENTS)[number][0]) => Promise<string> } {
    const reader = makeStuffAtPath(() => new Reader(), `/platform/agent/Avatar/reader-${n}`);
    const caller = makeStuffAtPath(() => new Caller(), `/platform/agent/Avatar/caller-${n++}`);
    caller.setName('Mitch');
    caller.setShortDescription('city guard');
    if (known) reader.know(RECOGNITION, caller.getIdentityPath()!, { knownAs: 'Mitch' });
    reader.setNotifyRule(GROUP, { onConnect: 'show', onDisconnect: 'show' });
    vi.spyOn(GroupApi, 'isMember').mockImplementation(async (_who, ref) => ref === GROUP);
    vi.spyOn(PlayerApi, 'isAvatarStuff').mockReturnValue(true);
    vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockReturnValue(caller as never);
    vi.spyOn(PlayerApi, 'connectedAvatars').mockReturnValue([reader] as never);
    const social = (StuffApi.createSync(() => new SocialLogic()) as never as Record<symbol, SocialLogic>)[ProxyApi.RAW_TARGET]!;
    return {
      reader,
      caller,
      hear: async (event) => {
        await social.relayPresence('caller', event, new Map());
        return reader.told.at(-1) ?? '';
      },
    };
  }

  afterEach(() => vi.restoreAllMocks());

  it.each(EVENTS)('⭐⭐ %s: a friend is named, in the light and in the dark', async (event, words) => {
    const { hear } = stage(true);
    expect(await hear(event)).toMatch(new RegExp(`^Mitch (has )?${words}`));
    lightsOut();
    expect(await hear(event)).toMatch(new RegExp(`^Mitch (has )?${words}`));
  });

  it.each(EVENTS)('⭐⭐ %s: a veiled friend is never named', async (event) => {
    const { caller, hear } = stage(true);
    caller.setDisguise(HOOD);
    expect(await hear(event)).toMatch(/hooded figure/i);
    lightsOut();
    expect(await hear(event)).not.toMatch(/Mitch/);
  });

  it('⭐ another window on somebody who is already here is told to nobody', async () => {
    const { caller, hear } = stage(true);
    caller.windows = 2;
    expect(await hear('reconnected')).toBe('');
    caller.windows = 1;
    expect(await hear('reconnected')).toMatch(/^Mitch has reconnected/);
  });

  it.each(EVENTS)('%s: a stranger reads as a look reads them', async (event) => {
    const { hear } = stage(false);
    expect(await hear(event)).toMatch(/city guard/i);
    lightsOut();
    const dark = await hear(event);
    expect(dark).not.toMatch(/Mitch|city guard/i);
    expect(dark).toMatch(/^some/i);
  });
});
