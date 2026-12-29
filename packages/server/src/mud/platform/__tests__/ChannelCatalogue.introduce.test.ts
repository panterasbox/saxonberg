/**
 * ⭐⭐ The channel introduction (species W6, D15; the requirements'
 * *Introducing yourself on a channel*).
 *
 *   - a plain post on a channel that permits anonymity signs `acquainted`:
 *     your name to a reader who knows you, your handle (job, else
 *     *someone* — never your species) to one who does not;
 *   - with `social.autoIntroduceChannels` on (the default) the post
 *     introduces you to each reader who TOOK it — so the first line already
 *     names you — sourced `channel`; a muted or ignoring reader learns
 *     nothing (muted, ignoring or blocking), and `--anon` never introduces;
 *   - the speaker opens the line, so a handle reads capitalized.
 *   - a name known only from a channel is still a stranger to the
 *     *strangers* attention rule (`metInPerson`) until the reader meets the
 *     speaker in person, introduces themself back, or keeps them as a contact.
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Idea } from '../../lib/stuff/Idea';
import { PropertiedMixin } from '../../lib/stuff/Propertied';
import { SensorMixin } from '../../lib/message/Sensor';
import { SubjectSubscriberMixin } from '../../lib/forum/SubjectSubscriber';
import { BeliefStoreMixin, RECOGNITION } from '../../lib/belief/BeliefStore';
import { AcquaintanceMixin } from '../../lib/social/Acquaintance';
import { ContactsMixin } from '../../lib/social/Contacts';
import { NamedMixin } from '../../lib/description/Named';
import { OrganismMixin } from '../../lib/species/Organism';
import { EnvironmentMixin } from '../../lib/shell/Environment';
import { PerceptibleMixin } from '../../lib/description/Perceptible';
import Subject from '../../lib/forum/Subject';
import { makeStuff, asModule } from '../../lib/security/__tests__/test-setup';
import { StuffApi } from '../../api/stuff';
import { ExecutionContextApi } from '../../api/execution-context';
import { ChatLogic } from '../idea/api/ChatLogic';
import { PlayerApi } from '../../api/player';
import { SubjectApi } from '../../api/subject';
import { EventApi } from '../../api/event';
import { Events } from '../../lib/events';
import { installChannelWorld, type ChannelWorld } from './channel-world';
import type { Stuff } from '../../lib/stuff/Stuff';
import type Avatar from '../../lib/character/Avatar';
import type { MessageFrame } from '@saxonberg/types';

class Person extends AcquaintanceMixin(
  ContactsMixin(
    BeliefStoreMixin(
      EnvironmentMixin(SubjectSubscriberMixin(SensorMixin(PropertiedMixin(OrganismMixin(NamedMixin(Idea)))))),
    ),
  ),
) {
  public frames: MessageFrame[] = [];
  private _playerId: string;
  constructor(playerId = 'p-anon') {
    super();
    this._playerId = playerId;
  }
  getPlayerId(): string {
    return this._playerId;
  }
  override getIdentityPath(): string {
    return `/platform/agent/Avatar/${this._playerId}`;
  }
  override onMessage(frame: MessageFrame): void {
    this.frames.push(frame);
  }
}

/** An NPC whose row authored her handle first (the testbed smith's `keywords: [smith, …]`). */
class Smith extends PerceptibleMixin(Person) {}

const LOUNGE = new Subject('/home/p1/lounge', { title: 'lounge', surfaces: { 'open-chat': {} } });
/** A channel that FORBIDS anonymity — every line names its speaker, so a join introduces as built. */
const HALL = new Subject('/home/p1/hall', { title: 'hall', surfaces: { 'open-chat': { anonymity: 'forbidden' } } });

let everyone: Avatar[];
let world: ChannelWorld;
let readers: Set<string>;

function person(playerId: string, name: string): Avatar & Person {
  const p = makeStuff(() => new Person(playerId)) as unknown as Avatar & Person;
  p.setName(name);
  everyone.push(p);
  readers.add(p.getIdentityPath()!);
  // In the world: the session's sign-in (the channel's live members are kept from it).
  EventApi.emit(Events.PlayerLoggedIn, { playerId, userId: '' });
  return p;
}

function lastLine(p: Person): string {
  const f = [...p.frames].reverse().find((x) => x.topic === 'speech.channel');
  return String(f?.body ?? '').replace(/<[^>]+>/g, '');
}

beforeEach(async () => {
  StuffApi.clearAll();
  everyone = [];
  readers = new Set();
  vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation((s: unknown): s is Avatar => s instanceof Person);
  world = await installChannelWorld(() => everyone);
  vi.spyOn(SubjectApi, 'audienceOf').mockImplementation(async (_s: Subject, candidates: readonly Stuff[]) =>
    candidates.filter((c) => readers.has(c.getIdentityPath() ?? '')),
  );
  vi.spyOn(SubjectApi, 'mayPost').mockResolvedValue(null);
  vi.spyOn(SubjectApi, 'readersWord').mockResolvedValue('public');
});

afterEach(() => {
  world.close();
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('a plain post introduces its speaker (the default on)', () => {
  it('⭐ the first line already names the speaker, and the reader knows them after — sourced `channel`', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    const iffy = person('p2', 'Iffy');
    await channels.postToChannel(bobalu, LOUNGE, 'Is the bar open?');
    expect(lastLine(iffy)).toBe('[lounge] Bobalu: Is the bar open?');
    expect(iffy.recognizes(bobalu)).toBe(true);
    expect(iffy.recall(RECOGNITION, bobalu.getIdentityPath()!)?.payload.learned).toBe('channel');
  });

  it('with the setting off, a stranger reads *someone* and learns nothing', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    const iffy = person('p2', 'Iffy');
    bobalu.setSetting('social.autoIntroduceChannels', false, bobalu);
    await channels.postToChannel(bobalu, LOUNGE, 'Is the bar open?');
    expect(lastLine(iffy)).toBe('[lounge] Someone: Is the bar open?');
    expect(iffy.recognizes(bobalu)).toBe(false);
    // ⭐⭐ Nor does the frame the line came in (sweep-2 D211): it carried the name.
    expect(iffy.frames.at(-1)!.payload).toMatchObject({ speaker: { displayName: 'someone' } });
    expect(JSON.stringify(iffy.frames)).not.toContain('Bobalu');
    // …and the ring, which is read by anybody, names nobody either.
    expect(JSON.stringify([...(channels as unknown as { history: Map<string, MessageFrame[]> }).history.values()])).not.toContain('Bobalu');
  });

  it('⭐ G11 — a reader who knows the speaker reads the name, with the setting off too', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    const iffy = person('p2', 'Iffy');
    bobalu.setSetting('social.autoIntroduceChannels', false, bobalu);
    asModule('/platform/idea/api/RecognitionLogic#RecognitionLogic', () => iffy.learnIdentityOf(bobalu, 'Bobalu'));
    await channels.postToChannel(bobalu, LOUNGE, 'hello');
    expect(lastLine(iffy)).toBe('[lounge] Bobalu: hello');
  });

  it('⭐ `--anon` never introduces, and reads *someone*', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    const iffy = person('p2', 'Iffy');
    await channels.postToChannel(bobalu, LOUNGE, 'Anyone know when the TPA reopens?', { anonymous: true });
    expect(lastLine(iffy)).toBe('[lounge] Someone: Anyone know when the TPA reopens?');
    expect(iffy.recognizes(bobalu)).toBe(false);
  });

  it("⭐⭐ the ring's frame of a line signed by a handle has no speaker beside it, and a pin of it still knows it was not anonymous (sweep-2 D231)", async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    person('p2', 'Iffy');
    const rings = (channels as unknown as { history: Map<string, MessageFrame[]> }).history;
    vi.spyOn(SubjectApi, 'resolve').mockImplementation(async (_r: unknown, word: unknown) => ({ ok: true, subject: word === HALL.getPath() ? HALL : LOUNGE }) as never);
    vi.spyOn(channels as unknown as { mayCallWhole(): Promise<boolean> }, 'mayCallWhole').mockResolvedValue(true);
    // (The fixture's people answer to an identity the registry does not file them by.)
    vi.spyOn(StuffApi, 'findByIdentityPath').mockReturnValue([bobalu] as never);
    const pinned = vi.spyOn(SubjectApi, 'setChatPins').mockResolvedValue(undefined as never);
    const post = async (id: string, to: Subject, anonymous: boolean): Promise<void> => {
      vi.spyOn(ExecutionContextApi, 'getCurrentCommandContext').mockReturnValue({ commandId: id } as never);
      await channels.postToChannel(bobalu, to, 'Is the bar open?', { anonymous });
      vi.mocked(ExecutionContextApi.getCurrentCommandContext).mockRestore();
      await ExecutionContextApi.runRoot(makeStuff(() => new ChatLogic()), 'test', () => channels.pinLine(bobalu, { number: 1, commandId: id }, true), {
        acting: { actor: bobalu },
      });
    };
    await post('plain', LOUNGE, false);
    await post('anon', LOUNGE, true);
    await post('named', HALL, false);

    expect(JSON.stringify(rings.get(LOUNGE.getPath()))).not.toContain(bobalu.stuffId);
    expect(rings.get(LOUNGE.getPath())!.map((f) => (f.payload as { speaker?: unknown }).speaker)).toEqual([undefined, undefined]);
    expect(rings.get(HALL.getPath())![0]!.payload).toMatchObject({ speaker: { stuffId: bobalu.stuffId, displayName: 'Bobalu' } });
    const pin = (i: number): { by?: string; handle: string } => pinned.mock.calls[i]![1].at(-1)!;
    expect(pin(0)).toMatchObject({ by: bobalu.getIdentityPath(), handle: 'Someone' });
    expect(pin(1).by).toBeUndefined();
    expect(pin(2)).toMatchObject({ by: bobalu.getIdentityPath(), handle: 'Bobalu' });
  });

  it('⭐ an NPC posting `--anon` is signed by her handle — *A smith*, never her name or a species', async () => {
    const channels = await world.catalogue();
    const hedda = makeStuff(() => new Smith('npc-hedda')) as unknown as Avatar & Smith;
    hedda.setName('Hedda');
    hedda.setKeywords(['smith', 'hedda', 'person']);
    everyone.push(hedda);
    const iffy = person('p2', 'Iffy');
    await channels.postToChannel(hedda, LOUNGE, 'Looms are quiet today.', { anonymous: true });
    expect(lastLine(iffy)).toBe('[lounge] A smith: Looms are quiet today.');
    expect(iffy.recognizes(hedda)).toBe(false);
  });

  it('⭐ a muted reader learns nothing', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    const iffy = person('p2', 'Iffy');
    await channels.setSubscription(iffy, LOUNGE, { muted: true });
    await channels.postToChannel(bobalu, LOUNGE, 'hello');
    expect(iffy.recognizes(bobalu)).toBe(false);
  });

  it('⭐ an ignoring reader learns nothing', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    const iffy = person('p2', 'Iffy');
    vi.spyOn(iffy, 'ignores').mockImplementation((s: Stuff) => s === bobalu);
    await channels.postToChannel(bobalu, LOUNGE, 'hello');
    expect(iffy.recognizes(bobalu)).toBe(false);
  });

  it('⭐ a blocking reader learns nothing — and still receives the line', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    const iffy = person('p2', 'Iffy');
    vi.spyOn(iffy, 'blocks').mockImplementation((s: Stuff) => s === bobalu);
    await channels.postToChannel(bobalu, LOUNGE, 'hello');
    expect(iffy.recognizes(bobalu)).toBe(false);
    expect(lastLine(iffy)).toBe('[lounge] Someone: hello');
  });

  it('⭐ a blocking reader of an anonymous line receives it as everyone does', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    const iffy = person('p2', 'Iffy');
    vi.spyOn(iffy, 'blocks').mockImplementation((s: Stuff) => s === bobalu);
    await channels.postToChannel(bobalu, LOUNGE, 'psst', { anonymous: true });
    expect(lastLine(iffy)).toBe('[lounge] Someone: psst');
    expect(iffy.recognizes(bobalu)).toBe(false);
  });

  it('a channel learning never overwrites a meeting', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    const iffy = person('p2', 'Iffy');
    asModule('/platform/idea/api/RecognitionLogic#RecognitionLogic', () => iffy.learnIdentityOf(bobalu, 'Bobalu'));
    iffy.forgetField(RECOGNITION, bobalu.getIdentityPath()!, 'knownAs');
    await channels.postToChannel(bobalu, LOUNGE, 'hello');
    expect(iffy.recall(RECOGNITION, bobalu.getIdentityPath()!)?.payload.learned).toBe('met');
  });
});

describe('⭐ a channel-only name is still a stranger to `notify` (metInPerson)', () => {
  it('until the reader introduces themself back', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    const iffy = person('p2', 'Iffy');
    await channels.postToChannel(bobalu, LOUNGE, 'hello');
    expect(iffy.recognizes(bobalu)).toBe(true);
    expect(iffy.metInPerson(bobalu)).toBe(false);
    // Iffy introduces herself in Bobalu's presence: he now holds a meeting of her.
    asModule('/platform/idea/api/RecognitionLogic#RecognitionLogic', () => bobalu.learnIdentityOf(iffy, 'Iffy'));
    expect(iffy.metInPerson(bobalu)).toBe(true);
  });

  it('or meets them in person, or keeps them as a contact', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    const iffy = person('p2', 'Iffy');
    const tolla = person('p3', 'Tolla');
    await channels.postToChannel(bobalu, LOUNGE, 'hello');
    asModule('/platform/idea/api/RecognitionLogic#RecognitionLogic', () => iffy.learnIdentityOf(bobalu, 'Bobalu')); // he introduced himself in a room
    expect(iffy.metInPerson(bobalu)).toBe(true);
    expect(tolla.metInPerson(bobalu)).toBe(false);
    vi.spyOn(tolla, 'keepsContact').mockImplementation((s: Stuff) => s === bobalu);
    expect(tolla.metInPerson(bobalu)).toBe(true);
  });
});

/**
 * ⭐⭐ Joining introduces, both ways (the owner's 2026-12-16 ruling):
 * `chat join` — and coming online, which joins every channel you are
 * tuned into — runs the same rule a post does, in both directions, each
 * side by its own setting. Leaving does nothing.
 */
describe('⭐ joining a channel introduces, both ways', () => {
  it('the joiner learns the members and the members learn the joiner — sourced `channel`', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    const iffy = person('p2', 'Iffy');
    await channels.setSubscription(iffy, HALL, { tunedIn: true });
    expect(bobalu.recognizes(iffy)).toBe(true);
    expect(iffy.recognizes(bobalu)).toBe(true);
    expect(bobalu.recall(RECOGNITION, iffy.getIdentityPath()!)?.payload.learned).toBe('channel');
    expect(iffy.recall(RECOGNITION, bobalu.getIdentityPath()!)?.payload.learned).toBe('channel');
  });

  it('each side by its OWN setting', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    const iffy = person('p2', 'Iffy');
    iffy.setSetting('social.autoIntroduceChannels', false, iffy);
    await channels.setSubscription(iffy, HALL, { tunedIn: true });
    expect(bobalu.recognizes(iffy)).toBe(false); // the joiner's setting is off
    expect(iffy.recognizes(bobalu)).toBe(true); // the member's is on
  });

  it('⭐⭐ a member who ignores or blocks the joiner learns nothing from them — and is not pushed to the joiner either', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    const tolla = person('p3', 'Tolla');
    const quill = person('p4', 'Quill');
    const iffy = person('p2', 'Iffy');
    vi.spyOn(bobalu, 'ignores').mockImplementation((s: Stuff) => s === iffy);
    vi.spyOn(tolla, 'blocks').mockImplementation((s: Stuff) => s === iffy);
    await channels.setSubscription(iffy, HALL, { tunedIn: true });
    expect(bobalu.recognizes(iffy)).toBe(false);
    expect(tolla.recognizes(iffy)).toBe(false);
    expect(iffy.recognizes(bobalu)).toBe(false);
    expect(iffy.recognizes(tolla)).toBe(false);
    // Nobody else is held back by it.
    expect(iffy.recognizes(quill)).toBe(true);
    expect(quill.recognizes(iffy)).toBe(true);
  });

  it('⭐⭐ a joiner who ignores or blocks a member learns nothing from them — and is not pushed to them', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    const tolla = person('p3', 'Tolla');
    const iffy = person('p2', 'Iffy');
    vi.spyOn(iffy, 'ignores').mockImplementation((s: Stuff) => s === bobalu);
    vi.spyOn(iffy, 'blocks').mockImplementation((s: Stuff) => s === tolla);
    await channels.setSubscription(iffy, HALL, { tunedIn: true });
    expect(iffy.recognizes(bobalu)).toBe(false);
    expect(bobalu.recognizes(iffy)).toBe(false);
    expect(iffy.recognizes(tolla)).toBe(false);
    expect(tolla.recognizes(iffy)).toBe(false);
  });

  it('⭐ coming online crosses no block either way', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    const iffy = person('p2', 'Iffy');
    vi.spyOn(SubjectApi, 'subjectAt').mockImplementation(async (p: string) => (p === HALL.getPath() ? HALL : null));
    vi.spyOn(bobalu, 'blocks').mockImplementation((s: Stuff) => s === iffy);
    iffy.setSubjectSubscription(HALL.getPath(), { followed: true, mutedSurfaces: [] });
    await channels.introduceOnLogin(iffy);
    expect(bobalu.recognizes(iffy)).toBe(false);
    expect(iffy.recognizes(bobalu)).toBe(false);
  });

  it('a post still reaches a blocking reader — the post path is unchanged', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    const iffy = person('p2', 'Iffy');
    vi.spyOn(bobalu, 'blocks').mockImplementation((s: Stuff) => s === iffy);
    await channels.postToChannel(bobalu, HALL, 'hello');
    expect(lastLine(iffy)).toBe('[hall] Bobalu: hello');
  });

  it('a muted member learns nothing, and is learned by nobody; a muted joiner exchanges nothing', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    const tolla = person('p3', 'Tolla');
    const iffy = person('p2', 'Iffy');
    await channels.setSubscription(tolla, HALL, { muted: true });
    await channels.setSubscription(iffy, HALL, { tunedIn: true });
    expect(tolla.recognizes(iffy)).toBe(false);
    expect(iffy.recognizes(tolla)).toBe(false);
    const quiet = person('p4', 'Quill');
    await channels.setSubscription(quiet, HALL, { muted: true });
    await channels.setSubscription(quiet, HALL, { tunedIn: true });
    expect(bobalu.recognizes(quiet)).toBe(false);
    expect(quiet.recognizes(bobalu)).toBe(false);
  });

  it('a channel learning never overwrites a meeting', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    const iffy = person('p2', 'Iffy');
    asModule('/platform/idea/api/RecognitionLogic#RecognitionLogic', () => bobalu.learnIdentityOf(iffy, 'Iffy'));
    await channels.setSubscription(iffy, HALL, { tunedIn: true });
    expect(bobalu.recall(RECOGNITION, iffy.getIdentityPath()!)?.payload.learned).toBe('met');
  });

  it('only a MISSING introduction is written', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    const iffy = person('p2', 'Iffy');
    asModule('/platform/idea/api/RecognitionLogic#RecognitionLogic', () => bobalu.learnIdentityOf(iffy, 'Iffy'));
    const bobaluLearns = vi.spyOn(bobalu, 'learnIdentityOf');
    const iffyLearns = vi.spyOn(iffy, 'learnIdentityOf');
    await channels.setSubscription(iffy, HALL, { tunedIn: true });
    expect(bobaluLearns).not.toHaveBeenCalled();
    expect(iffyLearns).toHaveBeenCalledTimes(1);
    await channels.setSubscription(iffy, HALL, { tunedIn: true });
    expect(iffyLearns).toHaveBeenCalledTimes(1);
  });

  it('leaving does nothing — no name is unlearned, none learned', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    const iffy = person('p2', 'Iffy');
    await channels.setSubscription(iffy, HALL, { tunedIn: true });
    const tolla = person('p3', 'Tolla');
    await channels.setSubscription(iffy, HALL, { tunedIn: false });
    expect(bobalu.recognizes(iffy)).toBe(true);
    expect(iffy.recognizes(bobalu)).toBe(true);
    expect(tolla.recognizes(iffy)).toBe(false);
    expect(iffy.frames.filter((f) => f.topic === 'speech.channel')).toEqual([]);
  });

  it('⭐ coming online joins again every channel you joined', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    const iffy = person('p2', 'Iffy');
    vi.spyOn(SubjectApi, 'subjectAt').mockImplementation(async (p: string) => (p === HALL.getPath() ? HALL : null));
    iffy.setSubjectSubscription(HALL.getPath(), { followed: true, mutedSurfaces: [] });
    await channels.introduceOnLogin(iffy);
    expect(bobalu.recognizes(iffy)).toBe(true);
    expect(iffy.recognizes(bobalu)).toBe(true);
  });

  it('coming online skips a channel followed only by default, one you left, and one you muted', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    const iffy = person('p2', 'Iffy');
    vi.spyOn(SubjectApi, 'subjectAt').mockImplementation(async (p: string) => (p === HALL.getPath() ? HALL : null));
    await channels.introduceOnLogin(iffy); // the default: never joined
    expect(bobalu.recognizes(iffy)).toBe(false);
    iffy.setSubjectSubscription(HALL.getPath(), { followed: false, mutedSurfaces: [] });
    await channels.introduceOnLogin(iffy);
    expect(bobalu.recognizes(iffy)).toBe(false);
    iffy.setSubjectSubscription(HALL.getPath(), { followed: true, mutedSurfaces: ['open-chat'] });
    await channels.introduceOnLogin(iffy);
    expect(bobalu.recognizes(iffy)).toBe(false);
    expect(iffy.recognizes(bobalu)).toBe(false);
  });
});

/**
 * ⭐⭐ On a channel that PERMITS anonymity, a join or a login introduces
 * only people who have posted plainly there (the owner's 2026-12-17
 * ruling: *join intros only after a plain post*) — they have shown their
 * name on it. A participant who has only ever posted `--anon` is named to
 * nobody by a join.
 */
describe('⭐ an anonymous-permitting channel introduces on a join only who has posted plainly', () => {
  it('an anon-only participant is never named on a join, and a silent joiner is named to nobody', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    const iffy = person('p2', 'Iffy');
    await channels.postToChannel(bobalu, LOUNGE, 'psst', { anonymous: true });
    await channels.setSubscription(iffy, LOUNGE, { tunedIn: true });
    expect(iffy.recognizes(bobalu)).toBe(false);
    expect(bobalu.recognizes(iffy)).toBe(false);
  });

  it('⭐ after one plain post, a join names them — both ways once each has posted plainly', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    await channels.postToChannel(bobalu, LOUNGE, 'evening');
    const iffy = person('p2', 'Iffy');
    await channels.setSubscription(iffy, LOUNGE, { tunedIn: true });
    expect(iffy.recognizes(bobalu)).toBe(true);
    expect(bobalu.recognizes(iffy)).toBe(false); // Iffy has shown no name here yet
    const tolla = person('p3', 'Tolla');
    await channels.postToChannel(iffy, LOUNGE, 'hi', { anonymous: true });
    await channels.setSubscription(iffy, LOUNGE, { tunedIn: true });
    expect(tolla.recognizes(iffy)).toBe(false);
  });

  it('⭐ coming online names only who has posted plainly there', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    const tolla = person('p3', 'Tolla');
    const iffy = person('p2', 'Iffy');
    vi.spyOn(SubjectApi, 'subjectAt').mockImplementation(async (p: string) => (p === LOUNGE.getPath() ? LOUNGE : null));
    await channels.postToChannel(tolla, LOUNGE, 'hello all');
    iffy.setSubjectSubscription(LOUNGE.getPath(), { followed: true, mutedSurfaces: [] });
    await channels.introduceOnLogin(iffy);
    expect(iffy.recognizes(tolla)).toBe(true);
    expect(iffy.recognizes(bobalu)).toBe(false);
    expect(bobalu.recognizes(iffy)).toBe(false);
  });

  it('a forbidding channel introduces on a join as built — no plain post needed', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    const iffy = person('p2', 'Iffy');
    await channels.setSubscription(iffy, HALL, { tunedIn: true });
    expect(iffy.recognizes(bobalu)).toBe(true);
    expect(bobalu.recognizes(iffy)).toBe(true);
  });

  it('a plain post is remembered on the speaker, an `--anon` one is not', async () => {
    const channels = await world.catalogue();
    const bobalu = person('p1', 'Bobalu');
    await channels.postToChannel(bobalu, LOUNGE, 'psst', { anonymous: true });
    expect(bobalu.hasPostedPlainly(LOUNGE.getPath())).toBe(false);
    await channels.postToChannel(bobalu, LOUNGE, 'it was me');
    expect(bobalu.hasPostedPlainly(LOUNGE.getPath())).toBe(true);
    expect(bobalu.getSubjectSubscription(LOUNGE.getPath())).toBeUndefined(); // a post is not a join
  });

  it('⭐ only the channel writes it — a script cannot claim a plain post', () => {
    const bobalu = person('p1', 'Bobalu');
    expect(() => bobalu.notePostedPlainly(LOUNGE.getPath())).toThrow();
    expect(bobalu.hasPostedPlainly(LOUNGE.getPath())).toBe(false);
  });
});
