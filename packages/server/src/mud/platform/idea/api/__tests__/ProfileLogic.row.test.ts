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
import { ExecutionContextApi } from '../../../../api/execution-context';
import { GroupApi } from '../../../../api/group';
import { Mml } from '../../../../api/mml';
import { RESERVED } from '../../../../lib/social/NotifyRule';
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
import type { ProfileCard, RosterFrame, RosterRow } from '../../../../api/social';
import { PresenceLogic } from '../PresenceLogic';
import { VocalMixin } from '../../../../lib/message/Vocal';
import Place from '../../../../lib/stuff/Place';
import { ContainmentApi } from '../../../../api/containment';
import { Agent } from '../../../../lib/stuff/Agent';
import type { Stuff } from '../../../../lib/stuff/Stuff';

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
function meet(known: boolean): {
  v: Viewer;
  p: Person;
  row: (asSeen?: boolean) => { header: string; recognized: boolean };
  /** The row and the card whole, as they are sent. */
  sent: () => Promise<{ row: RosterRow; card: ProfileCard }>;
} {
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
  const sent = () =>
    ExecutionContextApi.runRoot(v, 'test', async () => ({ row: logic.composeRow(v, p), card: await logic.composeCard(v, p) }), {
      acting: { actor: v },
    });
  return { v, p, row, sent };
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
 * ⭐⭐ What is SENT says no more than what is printed (sweep-2 D211): the browser
 * has the whole row and the whole card.
 */
describe('a hooded acquaintance, in the data', () => {
  it('⭐⭐ the card holds no name, bio, deed, standing or note of the reader\'s own; bare-faced it does', async () => {
    const { v, p, sent } = meet(true);
    p.setBio('Kept the north gate for thirty years.');
    p.setStatus('Mitch the Iceland champion');
    vi.spyOn(PlayerApi, 'isAvatarStuff').mockReturnValue(true);
    Object.assign(p, { getConnectionCountry: () => 'Iceland', getUser: () => null, presenceStatus: () => 'active' });
    vi.spyOn(v, 'regardFor').mockReturnValue(5);
    const bare = await sent();
    expect(bare.card).toMatchObject({ recognized: true, nameSurface: { name: 'Mitch' }, bio: expect.stringContaining('north gate') });
    expect(bare.card.yourRegard).toBeDefined();
    expect([bare.card.country, bare.row.country, bare.card.flavor]).toEqual(['Iceland', 'Iceland', 'Mitch the Iceland champion']);
    expect(bare.card.handle).toBe(p.getIdentityPath());

    p.setDisguise(HOOD);
    const { card, row } = await sent();
    expect(card.header).toBe('a hooded figure');
    expect(card.recognized).toBe(false);
    for (const field of ['nameSurface', 'bio', 'chronicle', 'renownBand', 'competenceBands', 'yourLabel', 'yourRegard', 'address', 'species', 'pronouns', 'country', 'flavor'] as const) {
      expect(card[field], field).toBeUndefined();
    }
    for (const said of [JSON.stringify(card), JSON.stringify(row)]) {
      expect(said).not.toContain('Mitch');
      expect(said).not.toContain('Iceland');
      expect(said).not.toContain(p.getIdentityPath());
      expect(said).not.toContain(p.stuffId);
    }
    expect(row.veiled).toBe(true);
    // …and nothing ties this row to the next one, or to who they were.
    expect((await sent()).row.handle).not.toBe(row.handle);
  });
});

describe('a line somebody says, in the data', () => {
  class Speaker extends VocalMixin(SensorMixin(Person)) {}
  class Hearer extends Viewer {
    public frames: MessageFrame[] = [];
    protected override handleMessage(frame: unknown): void { this.frames.push(frame as MessageFrame); }
  }

  it('⭐⭐ each who hears it is told of the speaker what their own line says', () => {
    const room = makeStuff(() => new Place());
    const speaker = makeStuffAtPath(() => new Speaker(), `/obj/npc/speaker-${n++}`);
    speaker.setName('Mitch');
    speaker.setShortDescription('city guard');
    const [friend, stranger] = [makeStuff(() => new Hearer()), makeStuff(() => new Hearer())];
    friend.know(RECOGNITION, speaker.getIdentityPath()!, { knownAs: 'Mitch' });
    for (const x of [speaker, friend, stranger]) ContainmentApi.move(x, room);
    const heard = (h: Hearer): unknown => (h.frames.at(-1)!.payload as { speaker: { displayName: string } }).speaker.displayName;

    speaker.say('Move along.');
    expect(heard(friend)).toBe('Mitch');
    expect(heard(stranger)).toBe('a city guard');
    expect(JSON.stringify(stranger.frames)).not.toContain('Mitch');

    speaker.setDisguise(HOOD);
    friend.frames = [];
    speaker.say('Move along.');
    expect(heard(friend)).toBe('a hooded figure');
    expect(JSON.stringify(friend.frames)).not.toContain('Mitch');
  });
});

describe('a name asked for by its field', () => {
  const nameField = (NamedMixin(Idea) as unknown as { subscribableFields: Array<{ name: string; read(s: Stuff, v: Stuff): unknown }> })
    .subscribableFields.find((f) => f.name === 'name')!;
  class Body extends PersonaMixin(
    DisguisableMixin(PerceptibleMixin(VisibleMixin(OrganismMixin(NamedMixin(ContainableMixin(Agent)))))),
  ) {}

  it('⭐ a stranger\'s is how they look, an acquaintance\'s is their name until a hood is up; a place says its own', () => {
    const { v } = meet(false);
    const body = makeStuffAtPath(() => new Body(), `/obj/npc/named-${n++}`);
    body.setName('Orla');
    body.setShortDescription('tall woman');
    expect(nameField.read(body, v)).toBe('a tall woman');
    expect(nameField.read(body, body)).toBe('Orla');
    v.know(RECOGNITION, body.getIdentityPath()!, { knownAs: 'Orla' });
    expect(nameField.read(body, v)).toBe('Orla');
    body.setDisguise(HOOD);
    expect(nameField.read(body, v)).toBe('a hooded figure');
    const { p: thing } = meet(false);
    expect(nameField.read(thing, v)).toBe('Mitch');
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
    /** The frames whole. */
    public frames: MessageFrame[] = [];
    public override getPlayerId(): string { return 'reader'; }
    public isConnected(): boolean { return true; }
    protected override handleMessage(frame: unknown): void {
      const f = frame as MessageFrame;
      if (f.topic !== 'session.presence') return;
      this.told.push(Mml.stripTags(String(f.body)).trim());
      this.frames.push(f);
    }
  }
  /** Somebody with a line of their own. */
  class Caller extends Person {
    public getConnectionCountry(): string { return 'Iceland'; }
    public override getPlayerId(): string { return 'caller'; }
    public presenceStatus(): string { return 'active'; }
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
    const { reader, caller, hear } = stage(true);
    caller.setDisguise(HOOD);
    // ⭐ The rule that shows them is not asked: it would say who they are (D232).
    expect(await hear(event)).toBe('');
    reader.setNotifyRule(RESERVED.strangers, { onConnect: 'show', onDisconnect: 'show' });
    expect(await hear(event)).toMatch(/hooded figure/i);
    lightsOut();
    expect(await hear(event)).not.toMatch(/Mitch/);
  });

  it.each(EVENTS)('⭐⭐ %s: the frame names them no better than the line does', async (event) => {
    const friend = stage(true);
    await friend.hear(event);
    expect(friend.reader.frames[0]!.payload).toMatchObject({ actor: { displayName: 'Mitch', stuffId: friend.caller.stuffId } });

    const stranger = stage(false);
    await stranger.hear(event);
    expect(stranger.reader.frames[0]!.payload).toMatchObject({ actor: { displayName: 'a city guard' } });
    expect(JSON.stringify(stranger.reader.frames)).not.toContain('Mitch');

    const veiled = stage(true);
    veiled.caller.setDisguise(HOOD);
    veiled.reader.setNotifyRule(RESERVED.strangers, { onConnect: 'show', onDisconnect: 'show' });
    await veiled.hear(event);
    const sent = JSON.stringify(veiled.reader.frames);
    expect(sent).toContain('hooded figure');
    expect(sent).not.toContain('Mitch');
    expect(sent).not.toContain(veiled.caller.stuffId);
    expect(sent).not.toContain('Iceland');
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

/**
 * ⭐⭐ The roster a browser keeps (sweep-2 D211): a hooded player's row is keyed to
 * nobody, so their coming and going is told by the list sent afresh.
 */
describe('the roster on somebody\'s screen', () => {
  class Screen extends NotifyPolicyMixin(Viewer) {
    public presenceStatus(): string { return 'active'; }
    public frames: RosterFrame[] = [];
    public getConnectionCountry(): undefined { return undefined; }
    public override getPlayerId(): string { return 'reader'; }
    public isConnected(): boolean { return true; }
    protected override handleMessage(frame: unknown): void {
      const f = frame as MessageFrame;
      if (f.topic === 'self.group') this.frames.push(f.payload as RosterFrame);
    }
  }
  class Hooded extends Person {
    public override getPlayerId(): string { return 'caller'; }
    /** Their own screen is not what is read here. */
    public isConnected(): boolean { return false; }
    public getConnectionCountry(): undefined { return undefined; }
    public presenceStatus(): string { return 'active'; }
  }
  let online: Stuff[] = [];
  function stage(): { screen: Screen; who: Hooded; tell: (event: 'loggedIn' | 'loggedOut') => Promise<void> } {
    const screen = makeStuffAtPath(() => new Screen(), `/platform/agent/Avatar/reader-${n++}`);
    const who = makeStuffAtPath(() => new Hooded(), '/platform/agent/PrimaryAvatar', '/platform/agent/Avatar/caller');
    who.setName('Mitch');
    who.setShortDescription('city guard');
    screen.know(RECOGNITION, who.getIdentityPath()!, { knownAs: 'Mitch' });
    online = [screen, who];
    vi.spyOn(PlayerApi, 'isAvatarStuff').mockReturnValue(true);
    vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockReturnValue(who as never);
    vi.spyOn(PlayerApi, 'connectedAvatars').mockImplementation(() => online as never);
    const logic = (StuffApi.createSync(() => new PresenceLogic()) as never as Record<symbol, PresenceLogic>)[ProxyApi.RAW_TARGET]!;
    return { screen, who, tell: (event) => logic.relayRoster('caller', event) };
  }
  afterEach(() => {
    vi.restoreAllMocks();
    for (const m of StuffApi.findByIdentityPath('/platform/agent/Avatar/caller')) StuffApi.unregister(m);
  });

  it('bare-faced: added and taken off by who they are', async () => {
    const { screen, who, tell } = stage();
    await tell('loggedIn');
    await tell('loggedOut');
    const handle = who.getIdentityPath();
    expect(screen.frames.filter((f) => f.action !== 'snapshot')).toEqual([
      expect.objectContaining({ action: 'add', handle }),
      { kind: 'roster', action: 'remove', handle },
    ]);
  });

  it('⭐⭐ hooded: the whole list each time, and their id in none of it; still so once the hood is down', async () => {
    const { screen, who, tell } = stage();
    who.setDisguise(HOOD);
    await tell('loggedIn');
    const [arrived] = screen.frames as Array<Extract<RosterFrame, { action: 'snapshot' }>>;
    expect(screen.frames.map((f) => f.action)).toEqual(['snapshot']);
    expect(arrived!.rows.map((r) => r.header)).toContain('a hooded figure');
    online = [screen];
    await tell('loggedOut');
    expect(screen.frames.map((f) => f.action)).toEqual(['snapshot', 'snapshot']);
    for (const said of [JSON.stringify(screen.frames)]) {
      expect(said).not.toContain('Mitch');
      expect(said).not.toContain('Avatar/caller');
    }
    // Listed veiled, then bare-faced, then gone: a `remove` would leave the hooded row standing.
    who.clearDisguise();
    await tell('loggedOut');
    expect(screen.frames.at(-1)!.action).toBe('snapshot');
  });
});
