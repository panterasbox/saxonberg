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
import { rowFile, documentFile } from '@saxonberg/server/pack-roots';
import { Position } from '@saxonberg/server/mud/lib/employment/Position';
import { Ad } from '@saxonberg/server/mud/lib/employment/Ad';

const STUDIO = '/world/saxonberg/studio/idea/panteras-box-studios';
const STUDIO_COMMITTEE = '/world/saxonberg/studio/groups/committee';

describe('the shipped rows — the guild, its ad, and the seats that hire its members (D3, D10; standing D41, D42)', () => {
  const yamlAt = (file: string): Record<string, unknown> => parseYaml(readFileSync(file, 'utf8')) as Record<string, unknown>;
  /** A pack's manifest, by its folder. */
  const manifestOf = (pack: string): Record<string, unknown> => yamlAt(fileURLToPath(new URL(`../../../${pack}/pack.yaml`, import.meta.url)));
  const positionsOf = (row: Record<string, unknown>): Position[] =>
    ((row.data as { positions: Record<string, unknown>[] }).positions).map((p) => Position.fromData(p));

  it("⭐ the constable seat: five seats, hires members, requires the Moderators' Guild", () => {
    const constable = positionsOf(yamlAt(rowFile('/compact/executive/organization/constabulary'))).find((p) => p.key === 'constable')!;
    expect(constable.headcount).toBe(5);
    expect(constable.hiring).toBe('members');
    expect(constable.requires).toEqual({ member: '/guild/moderators' });
  });

  it("the guild: a private guild headed by its body's elected seat (the Clerk's office caretaker) with one unpaid membership seat, hired from by the constable, the Post and the Sergeant at Arms", () => {
    const row = yamlAt(rowFile('/guild/moderators'));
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
      { organization: '/compact/executive/organization/constabulary', position: 'constable' },
      { organization: '/world/saxonberg/post/idea/saxonberg-post', position: 'moderator' },
      { organization: '/compact/legislature/organization/sergeant-at-arms', position: 'floor-deputy' },
    ]);
  });

  it("⭐ Pantera's Box Studios (alpha-places D23; standing D42): the show's company, headed by its committee, operating the set and the green room — and holding NO seats: the stream is the constables'", () => {
    const row = yamlAt(rowFile('/world/saxonberg/studio/idea/panteras-box-studios'));
    expect(row.class).toBe('/platform/idea/Business');
    const data = row.data as Record<string, unknown>;
    expect(data.name).toBe("Pantera's Box Studios");
    // Headed by whoever holds title to its own row, a group: never a person.
    expect(data.appointingAuthority).toEqual({ kind: 'committee', parcel: STUDIO });
    const { requires } = manifestOf('saxonberg') as { requires: { title: Array<{ extent: string; holder: unknown }>; groups: Array<{ path: string; members?: unknown }> } };
    expect(requires.title.find((t) => t.extent === STUDIO)?.holder).toEqual({ group: STUDIO_COMMITTEE });
    expect(requires.groups.find((g) => g.path === STUDIO_COMMITTEE)).not.toHaveProperty('members');
    expect(data.realm ?? 'ooc').toBe('ooc');
    expect(data.operatingLocations).toEqual(['/world/saxonberg/studio/place/set', '/world/saxonberg/studio/place/green-room']);
    expect(data.banksAt).toBe('goodkin');
    // ⭐ moderation-slate § 25a″ item 2: the show-moderator seats are deleted.
    expect(data.positions ?? []).toEqual([]);
  });

  it("⭐ the Post's moderator (standing D41): two seats, members only, delete · mute · eject at the character level; the Post holds its channels, Help among them", () => {
    const seat = positionsOf(yamlAt(rowFile('/world/saxonberg/post/idea/saxonberg-post'))).find((p) => p.key === 'moderator')!;
    expect(seat).toMatchObject({ headcount: 2, hiring: 'members', wageRate: 0 });
    expect(seat.requires).toEqual({ member: '/guild/moderators' });
    expect(seat.moderates).toEqual({ acts: ['delete', 'mute', 'eject'], levels: ['character'] });
    const pack = manifestOf('saxonberg') as { requires: { title: Array<Record<string, unknown>> } };
    expect(pack.requires.title.find((t) => t.extent === '/world/saxonberg/post/channels')).toEqual({
      extent: '/world/saxonberg/post/channels',
      holder: { organization: '/world/saxonberg/post/idea/saxonberg-post' },
    });
    const help = yamlAt(documentFile('/world/saxonberg/post/channels/help'));
    expect(help.path).toBe('/world/saxonberg/post/channels/help');
    expect(help.channel).toBe(true);
  });

  it("⭐ the Sergeant at Arms (standing D42, R-G1): seated by the Speakers; three floor-deputy seats from the guild, delete · mute · eject at the character level; the legislature holds the floor's channels through it", () => {
    const office = yamlAt(documentFile('/compact/offices/sergeant-at-arms'));
    expect(office).toMatchObject({ branch: 'legislative', createdBy: 'offices-act/S.10' });
    expect(office.appointedBy).toEqual(['speaker-capital-house', 'speaker-labor-house', 'speaker-consumer-house']);
    const row = yamlAt(rowFile('/compact/legislature/organization/sergeant-at-arms'));
    expect((row.data as Record<string, unknown>).appointingAuthority).toEqual({ kind: 'office', office: 'sergeant-at-arms' });
    const [deputy, ...rest] = positionsOf(row);
    expect(rest).toEqual([]);
    expect(deputy).toMatchObject({ key: 'floor-deputy', headcount: 3, hiring: 'members', wageRate: 0 });
    expect(deputy!.requires).toEqual({ member: '/guild/moderators' });
    expect(deputy!.moderates).toEqual({ acts: ['delete', 'mute', 'eject'], levels: ['character'] });
    const pack = manifestOf('platform') as { requires: { title: Array<Record<string, unknown>> } };
    expect(pack.requires.title.find((t) => t.extent === '/compact/legislature/floor')).toEqual({
      extent: '/compact/legislature/floor',
      holder: { organization: '/compact/legislature/organization/sergeant-at-arms' },
    });
  });

  it("its ad: § 25c's questions in order — 6, plus 1 optional; read from anywhere", () => {
    const ad = new Ad('/world/saxonberg/ads/moderators-guild', yamlAt(documentFile('/world/saxonberg/ads/moderators-guild')));
    expect(ad.title).toBe("Moderators' Guild");
    expect(ad.readFromAnywhere()).toBe(true);
    expect(ad.questions.map((q) => q.promptLine())).toEqual([
      'What would you like to do? (any of: constable, the Post, the floor)',
      'Have you moderated anywhere before? Where, and for how long — "never" is fine.',
      'Why do you want to?',
      'Two people are arguing in a public channel and it is turning personal. What do you do first?',
      'Anything else we should know?',
      'Are you 18 or over? (yes/no)',
      'Off-platform handles (Twitch, Discord, YouTube) — optional. Press enter to skip.',
    ]);
  });

  it("⭐ its government (floor bodies D146): one house of its members by heads, the Guild Master its seat, the Clerk attesting, no executive, its own rule numbers", () => {
    const body = yamlAt(documentFile('/guild/moderators'));
    expect(body.path).toBe('/guild/moderators');
    expect(body.name).toBe("Moderators' Guild");
    expect(body.passes).toBe(1);
    expect(body.laws).toBe('/guild/moderators/rules');
    expect(body.attests).toEqual({ office: 'clerk-of-the-courts' });
    expect(body.executive).toBeUndefined();
    expect(body.crawl).toBeUndefined();
    expect(body.houses).toEqual([
      { key: 'members', counts: 'votes-act/4.5', roll: { group: '/guild/moderators/members' }, seat: { title: 'Guild Master', name: "Guild Master of the Moderators' Guild" } },
    ]);
    // Every rule number its own, at the placeholders' values (G-B4) — out of `config`'s reach.
    expect(Object.keys(body.rule as Record<string, unknown>).sort()).toEqual([
      'buildPeriodSeconds', 'carryShare', 'certifyWindowSeconds', 'floorLapseSeconds', 'quorumShare', 'seatVoteSeconds', 'secondLapseSeconds',
    ]);
  });

  it("⭐ the guild holds its own path, members-only (D148, G-B5) — a claim whose readers is not stated leaves the guild public", () => {
    const pack = manifestOf('saxonberg') as { requires: { title: Array<Record<string, unknown>> } };
    const claim = pack.requires.title.find((t) => t.extent === '/guild/moderators');
    expect(claim).toEqual({ extent: '/guild/moderators', holder: { organization: '/guild/moderators' }, readers: 'private' });
  });
});
