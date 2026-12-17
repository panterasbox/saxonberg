/**
 * ⭐ **The Moderators' Guild, as shipped** (hiring W4 — D3, D10, D13): the
 * guild row and its ad (this pack's, on B Street — alpha-places D23), and the platform's constable
 * seat that hires its members. The two rows name each other (D8); the pair
 * is proven both ways before boot by `lint:openings` — this reads each row
 * through the runtime classes, so a row the engine would refuse fails here.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';
import { Position } from '@saxonberg/server/mud/lib/employment/Position';
import { Ad } from '@saxonberg/server/mud/lib/employment/Ad';

describe('the shipped rows — the guild, its ad, the constable seat and the show moderator seat (D3, D10)', () => {
  const contentRoot = new URL('../../../', import.meta.url);
  const yamlAt = (rel: string): Record<string, unknown> =>
    parseYaml(readFileSync(fileURLToPath(new URL(rel, contentRoot)), 'utf8')) as Record<string, unknown>;
  const positionsOf = (row: Record<string, unknown>): Position[] =>
    ((row.data as { positions: Record<string, unknown>[] }).positions).map((p) => Position.fromData(p));

  it("⭐ the constable seat: five seats, hires members, requires the Moderators' Guild", () => {
    const constable = positionsOf(yamlAt('platform/content/compact/constabulary.yaml')).find((p) => p.key === 'constable')!;
    expect(constable.headcount).toBe(5);
    expect(constable.hiring).toBe('members');
    expect(constable.requires).toEqual({ member: '/guild/moderators' });
  });

  it("the guild: a private guild headed by its body's elected seat (the Clerk's office caretaker) with one unpaid membership seat, hired from by the constable, the show and the Post", () => {
    const row = yamlAt('saxonberg/content/guild/moderators.yaml');
    const data = row.data as Record<string, unknown>;
    // ⭐ Floor bodies D150 / G-B3: the Guild Master its body elects; while
    // the seat is vacant, the Clerk of the Courts' office as caretaker.
    expect(data.appointingAuthority).toEqual({
      kind: 'body-seat',
      body: '/guild/moderators',
      house: 'members',
      caretaker: { kind: 'office', office: 'clerk-of-the-courts' },
    });
    expect(data.realm ?? 'ooc').toBe('ooc'); // the publisher default — lint:row-repeats deletes it
    expect(data.description).toBe('a private guild');
    const [member, ...rest] = positionsOf(row);
    expect(rest).toEqual([]);
    expect(member).toMatchObject({ key: 'member', noun: 'member', membership: true, wageRate: 0, hiring: 'reviewed' });
    expect(member!.headcount ?? null).toBeNull();
    expect(member!.ads).toEqual(['/world/saxonberg/ads/moderators-guild']);
    expect(member!.issuedBy).toEqual(['/system/tpa/idea/teleport-authority']);
    expect(member!.hiredBy).toEqual([
      { organization: '/compact/constabulary', position: 'constable' },
      { organization: '/world/saxonberg/studio/idea/panteras-box-studios', position: 'show-moderator' },
      { organization: '/world/saxonberg/post/idea/saxonberg-post', position: 'moderator' },
    ]);
  });

  it("⭐ Pantera's Box Studios (W5 — D10, D11; alpha-places D23): the show's company, headed by Bobalu Smallberries' account, operating the set and the green room, paying a show moderator 1z a game-hour", () => {
    const row = yamlAt('saxonberg/content/world/saxonberg/studio/idea/panteras-box-studios.yaml');
    expect(row.class).toBe('/platform/idea/Business');
    const data = row.data as Record<string, unknown>;
    expect(data.name).toBe("Pantera's Box Studios");
    // Headed by its owner, a person named by his public Twitch login (archive D52).
    expect(data.appointingAuthority).toEqual({ kind: 'account', twitch: 'Bobalu_Smallberries' });
    expect(data.realm ?? 'ooc').toBe('ooc');
    // Its premises on B Street — the crew jar's house; the seat fulfils
    // nothing, so a show moderator still clocks on from anywhere (D11).
    expect(data.operatingLocations).toEqual(['/world/saxonberg/studio/place/set', '/world/saxonberg/studio/place/green-room']);
    // It banks at Goodkin, the realm's one branch (D12).
    expect(data.banksAt).toBe('goodkin');
    const [seat, ...rest] = positionsOf(row);
    expect(rest).toEqual([]);
    expect(seat).toMatchObject({ key: 'show-moderator', noun: 'show-moderator', headcount: 3, hiring: 'members', wageRate: 1 });
    expect(seat!.requires).toEqual({ member: '/guild/moderators' });
    expect(seat!.payPhrase()).toBe('1 zorkmid a game-hour');
  });

  it("its ad: § 25c's questions in order — 6, plus 1 optional; read from anywhere", () => {
    const ad = new Ad('/world/saxonberg/ads/moderators-guild', yamlAt('saxonberg/content/ads/moderators-guild.yaml'));
    expect(ad.title).toBe("Moderators' Guild");
    expect(ad.readFromAnywhere()).toBe(true);
    expect(ad.questions.map((q) => q.promptLine())).toEqual([
      'What would you like to do? (any of: constable, show moderator, the Post, the floor)',
      'Have you moderated anywhere before? Where, and for how long — "never" is fine.',
      'Why do you want to?',
      'Two people are arguing in a public channel and it is turning personal. What do you do first?',
      'Anything else we should know?',
      'Are you 18 or over? (yes/no)',
      'Off-platform handles (Twitch, Discord, YouTube) — optional. Press enter to skip.',
    ]);
  });

  it("⭐ its government (floor bodies D146): one house of its members by heads, the Guild Master its seat, the Clerk attesting, no executive, its own rule numbers", () => {
    const body = yamlAt('saxonberg/content/bodies/moderators.yaml');
    expect(body.path).toBe('/guild/moderators');
    expect(body.name).toBe("Moderators' Guild");
    expect(body.passes).toBe(1);
    expect(body.laws).toBe('/guild/moderators/rules');
    expect(body.attests).toEqual({ office: 'clerk-of-the-courts' });
    expect(body.executive).toBeUndefined();
    expect(body.crawl).toBeUndefined();
    expect(body.houses).toEqual([
      { key: 'members', roll: { group: '/guild/moderators/members' }, seat: { title: 'Guild Master', name: "Guild Master of the Moderators' Guild" } },
    ]);
    // Every rule number its own, at the placeholders' values (G-B4) — out of `config`'s reach.
    expect(Object.keys(body.rule as Record<string, unknown>).sort()).toEqual([
      'buildPeriodSeconds', 'carryShare', 'certifyWindowSeconds', 'floorLapseSeconds', 'quorumShare', 'seatVoteSeconds', 'secondLapseSeconds',
    ]);
  });

  it("⭐ the guild holds its own path, members-only (D148, G-B5) — a claim whose readers is not stated leaves the guild public", () => {
    const pack = yamlAt('saxonberg/pack.yaml') as { requires: { title: Array<Record<string, unknown>> } };
    const claim = pack.requires.title.find((t) => t.extent === '/guild/moderators');
    expect(claim).toEqual({ extent: '/guild/moderators', holder: { organization: '/guild/moderators' }, readers: 'private' });
  });
});
