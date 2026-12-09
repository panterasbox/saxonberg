/**
 * Ignore and block (moderation-go-live W7, D9): two reserved contact lists
 * that change DELIVERY.
 *
 *   - `ignores()` / `blocks()` match a person by any character of their
 *     own account — an alt does not evade, and the entry names one;
 *   - an ignored speaker's communicative frame is dropped at the body's
 *     `filterMessage` (by the act ring's speaker, else the frame's own
 *     ref), before it is held or recorded; anyone else's is delivered;
 *   - an anonymous channel line names nobody, so ignoring never unmasks it
 *     (even though the act ring, noted before fan-out, knows its poster);
 *   - both lists stand even empty, beside `friends` and `foes`;
 *   - a group DM's cohort leaves out anyone who blocks its maker.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Avatar from '../../../platform/agent/PrimaryAvatar';
import { StuffApi } from '../../../api/stuff';
import { MessageApi } from '../../../api/message';
import { ReactionApi } from '../../../api/reaction';
import { RecordApi } from '../../../api/record';
import { MqlApi } from '../../../api/mql';
import { ContainmentApi } from '../../../api/containment';
import Locale from '../../../platform/place/Locale';
import { Emote } from '../Emote';
import { EmoteGrammarRunner } from '../EmoteGrammar';
import ChannelCatalogue from '../../../platform/idea/catalogue/ChannelCatalogue';
import { makeStuffAtPath } from '../../security/__tests__/test-setup';
import { IGNORED_LIST, BLOCKED_LIST } from '../Contacts';
import type { User } from '../../identity/User';
import type { MessageFrame } from '@saxonberg/types';

function avatar(id: string, user?: { _id: string; playerIds: string[] }): Avatar {
  const av = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${id}`);
  av.setPlayerId(id);
  if (user) av.setUser(user as unknown as User);
  return av;
}

function keep(holder: Avatar, list: string, playerId: string): void {
  holder.addContact({ kind: 'avatar', playerId, label: list, source: 'self', addedAt: 0 });
}

function frame(topic: string, extra: Partial<MessageFrame> = {}): MessageFrame {
  return { id: `f-${Math.random()}`, topic, body: 'hello', meta: { timestamp: 0 }, ...extra } as MessageFrame;
}

/** Which frames reached the body's delivery (the record layer's one producer). */
function deliveredTo(av: Avatar): MessageFrame[] {
  const got: MessageFrame[] = [];
  vi.spyOn(RecordApi, 'record').mockImplementation(((owner: unknown, f: MessageFrame) => {
    if (owner === av) got.push(f);
  }) as never);
  return got;
}

let bea: Avatar;
let cal: Avatar;
let calAlt: Avatar;
let iffy: Avatar;

beforeEach(() => {
  StuffApi.clearAll();
  const calsAccount = { _id: 'u-cal', playerIds: ['cal', 'cal2'] };
  bea = avatar('bea', { _id: 'u-bea', playerIds: ['bea'] });
  cal = avatar('cal', calsAccount);
  calAlt = avatar('cal2', calsAccount);
  iffy = avatar('iffy', { _id: 'u-iffy', playerIds: ['iffy'] });
  vi.spyOn(MessageApi, 'isCommunicative').mockImplementation(
    (t: string) => t.startsWith('speech.') || t === 'act.emote',
  );
  vi.spyOn(ReactionApi, 'actInfo').mockReturnValue(null);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('ignores() / blocks()', () => {
  it('⭐ match any character of the account the entry names one of — and nobody else', () => {
    keep(bea, IGNORED_LIST, 'cal');
    expect(bea.ignores(cal)).toBe(true);
    expect(bea.ignores(calAlt)).toBe(true);
    expect(bea.ignores(iffy)).toBe(false);
    expect(bea.blocks(cal)).toBe(false);
    keep(bea, BLOCKED_LIST, 'cal2');
    // Blocked by the alt's entry: the main character answers for it too.
    expect(bea.blocks(cal)).toBe(true);
    expect(bea.blocks(iffy)).toBe(false);
  });

  it('an empty list ignores nobody, and nobody ignores themselves', () => {
    expect(bea.ignores(cal)).toBe(false);
    keep(bea, IGNORED_LIST, 'bea');
    expect(bea.ignores(bea)).toBe(false);
  });

  it('both lists stand even empty, beside friends and foes', () => {
    expect(bea.groupRefOf(IGNORED_LIST, bea)).toBe('contacts:bea:ignored');
    expect(bea.groupRefOf(BLOCKED_LIST, bea)).toBe('contacts:bea:blocked');
    expect(bea.groupRefOf('rivals', bea)).toBeNull();
  });
});

describe('ignore at delivery', () => {
  it("⭐ an ignored speaker's line never reaches you — by their ref, by the act ring, from an alt", () => {
    keep(bea, IGNORED_LIST, 'cal');
    const got = deliveredTo(bea);
    bea.onMessage(frame('speech.vocal', { payload: { speaker: { stuffId: cal.stuffId }, text: 'hi' } }));
    bea.onMessage(frame('speech.vocal', { payload: { speaker: { stuffId: calAlt.stuffId }, text: 'hi' } }));
    // An emote carries no speaker ref: the act ring names its speaker.
    vi.mocked(ReactionApi.actInfo).mockReturnValue({ subjectId: cal.stuffId, scope: 'location:/x' });
    bea.onMessage(frame('act.emote', { meta: { timestamp: 0, commandId: 'c-emote' }, payload: { verb: 'wave' } }));
    expect(got).toEqual([]);
  });

  it('everyone else is heard, and what is not speech is never dropped', () => {
    keep(bea, IGNORED_LIST, 'cal');
    const got = deliveredTo(bea);
    bea.onMessage(frame('speech.vocal', { payload: { speaker: { stuffId: iffy.stuffId }, text: 'hi' } }));
    bea.onMessage(frame('world.weather', { payload: { speaker: { stuffId: cal.stuffId } } }));
    expect(got.map((f) => f.topic)).toEqual(['speech.vocal', 'world.weather']);
  });

  it('⛔ an anonymous channel line names nobody, so ignoring never unmasks it', () => {
    keep(bea, IGNORED_LIST, 'cal');
    const got = deliveredTo(bea);
    // The channel notes its act BEFORE fan-out (so its gutter number
    // resolves), so the act ring DOES know the poster — a channel line is
    // read by its payload's speaker ref only, and an anonymous one has none.
    vi.mocked(ReactionApi.actInfo).mockReturnValue({ subjectId: cal.stuffId, scope: 'channel:help' });
    bea.onMessage(frame('speech.channel', { meta: { timestamp: 0, commandId: 'c-anon', channelId: 'help' }, payload: { channelName: 'Help', text: 'hi' } }));
    expect(got).toHaveLength(1);
    // A named channel line from the ignored poster is still dropped (by its ref).
    bea.onMessage(frame('speech.channel', { meta: { timestamp: 0, commandId: 'c-named', channelId: 'help' }, payload: { channelName: 'Help', speaker: { stuffId: cal.stuffId }, text: 'hi' } }));
    expect(got).toHaveLength(1);
  });

  it("the ignored speaker's own delivery is untouched — they see nothing different", () => {
    keep(bea, IGNORED_LIST, 'cal');
    const got = deliveredTo(cal);
    cal.onMessage(frame('speech.vocal', { tags: ['audience:actor'], payload: { speaker: { stuffId: cal.stuffId } } }));
    expect(got).toHaveLength(1);
  });
});

describe('block at the group DM', () => {
  it('⭐ a group DM leaves out whoever blocks its maker — the rest are in it', async () => {
    keep(bea, BLOCKED_LIST, 'cal');
    const channels = makeStuffAtPath(() => new ChannelCatalogue(), '/platform/idea/catalogue/ChannelCatalogue');
    const ad = channels.openAdHoc(cal, [cal, bea, iffy]);
    expect([...ad.members]).toEqual([cal, iffy]);
  });
});

describe('block at a remote emote', () => {
  function hug(): Emote {
    const e = new Emote();
    e.verb = 'hug';
    e.tags = [];
    e.grammar = { slots: { target: { kind: 'stuff' } }, template: '{{ actor }} hug{{ s }} {{ target }}.' };
    return e;
  }

  it('⭐ someone elsewhere who blocks you is not found — the emote binds as though they were not in the world', () => {
    const square = makeStuffAtPath(() => new Locale(), '/test/place/square');
    const parlor = makeStuffAtPath(() => new Locale(), '/test/place/parlor');
    ContainmentApi.move(cal, square);
    ContainmentApi.move(bea, parlor);
    vi.spyOn(MqlApi, 'resolveOne').mockReturnValue({ stuff: bea } as never);
    // Not blocked: she is the target, across the world.
    expect(new EmoteGrammarRunner(hug()).bind(['bea'], cal).target).toBe(bea);
    keep(bea, BLOCKED_LIST, 'cal');
    // Blocked: the same words fail exactly as for nobody found.
    vi.mocked(MqlApi.resolveOne).mockReturnValue({ stuff: null } as never);
    const absent = (() => { try { new EmoteGrammarRunner(hug()).bind(['bea'], cal); return null; } catch (e) { return String(e); } })();
    vi.mocked(MqlApi.resolveOne).mockReturnValue({ stuff: bea } as never);
    const blocked = (() => { try { new EmoteGrammarRunner(hug()).bind(['bea'], cal); return null; } catch (e) { return String(e); } })();
    expect(absent).not.toBeNull();
    expect(blocked).toBe(absent);
  });

  it('in the same room the room carries it: a block is about reaching past the room', () => {
    const square = makeStuffAtPath(() => new Locale(), '/test/place/square');
    ContainmentApi.move(cal, square);
    ContainmentApi.move(bea, square);
    keep(bea, BLOCKED_LIST, 'cal');
    vi.spyOn(MqlApi, 'resolveOne').mockReturnValue({ stuff: bea } as never);
    expect(new EmoteGrammarRunner(hug()).bind(['bea'], cal).target).toBe(bea);
  });
});
