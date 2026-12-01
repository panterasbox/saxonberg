/**
 * ⭐ **The Moderators' Guild, as shipped** (hiring W4 — D3, D10, D13): the
 * realm's guild row and its ad (this pack's), and the platform's constable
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

describe('the shipped rows — the guild, its ad and the constable seat (D3, D10)', () => {
  const contentRoot = new URL('../../../', import.meta.url);
  const yamlAt = (rel: string): Record<string, unknown> =>
    parseYaml(readFileSync(fileURLToPath(new URL(rel, contentRoot)), 'utf8')) as Record<string, unknown>;
  const positionsOf = (row: Record<string, unknown>): Position[] =>
    ((row.data as { positions: Record<string, unknown>[] }).positions).map((p) => Position.fromData(p));

  it("⭐ the constable seat: five seats, hires members, requires the Moderators' Guild", () => {
    const constable = positionsOf(yamlAt('platform/content/compact/constabulary.yaml')).find((p) => p.key === 'constable')!;
    expect(constable.headcount).toBe(5);
    expect(constable.hiring).toBe('members');
    expect(constable.requires).toEqual({ member: '/stuff/idea/Organization/the-moderators-guild' });
  });

  it("the guild: a founder's private guild with one unpaid membership seat, hired from by the constable", () => {
    const row = yamlAt('terminus/content/stuff/idea/Organization/the-moderators-guild.yaml');
    const data = row.data as Record<string, unknown>;
    expect(data.appointingAuthority).toEqual({ kind: 'founder' });
    expect(data.realm).toBe('ooc');
    expect(data.description).toBe('a private guild');
    const [member, ...rest] = positionsOf(row);
    expect(rest).toEqual([]);
    expect(member).toMatchObject({ key: 'member', noun: 'member', membership: true, wageRate: 0, hiring: 'reviewed' });
    expect(member!.headcount ?? null).toBeNull();
    expect(member!.ads).toEqual(['/world/terminus/ads/moderators-guild']);
    expect(member!.hiredBy).toEqual([{ organization: '/compact/constabulary', position: 'constable' }]);
  });

  it("its ad: § 25c's questions in order — 6, plus 1 optional; read from anywhere", () => {
    const ad = new Ad('/world/terminus/ads/moderators-guild', yamlAt('terminus/content/ads/moderators-guild.yaml'));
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
});
