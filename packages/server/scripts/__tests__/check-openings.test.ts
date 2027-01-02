/**
 * check-openings — the hiring arms (6, 7): every D8 agreement is green
 * when both rows agree and RED when either side is missing, in either
 * direction; a person-run seat that can open says how it is filled.
 *
 * ⭐ Each red case is the green fixture with exactly one reference
 * removed, so a finding that fired on everything would fail the green
 * case and one that fired on nothing would fail the red one.
 */

import '../../src/test-bootstrap';
import { describe, it, expect } from 'vitest';
import { hiringFindings, payable, type HiringAdRow, type HiringOrgRow } from '../check-openings';

const GUILD = '/stuff/idea/Organization/guild';
const SHOP = '/stuff/idea/Business/shop';
const AD = '/test/ads/hands';

interface World {
  orgs: HiringOrgRow[];
  ads: HiringAdRow[];
}

/** A world where every reference agrees. */
function agreed(): World {
  return {
    orgs: [
      {
        path: GUILD,
        file: 'guild.yaml',
        data: {
          appointingAuthority: { kind: 'office', office: 'guild-master' },
          realm: 'ooc',
          positions: [
            {
              key: 'member',
              label: 'a member',
              wageRate: 0,
              hiring: 'reviewed',
              membership: true,
              ads: [AD],
              hiredBy: [{ organization: SHOP, position: 'constable' }],
            },
          ],
        },
      },
      {
        path: SHOP,
        file: 'shop.yaml',
        data: {
          appointingAuthority: { kind: 'office', office: 'high-constable' },
          positions: [
            {
              key: 'constable',
              label: 'keeping the peace',
              wageRate: 0,
              headcount: 5,
              hiring: 'members',
              requires: { member: GUILD },
            },
          ],
        },
      },
    ],
    ads: [
      {
        path: AD,
        file: 'ads/hands.yaml',
        data: {
          title: 'Hands',
          postedBy: GUILD,
          realm: 'ooc',
          jobs: [{ organization: GUILD, position: 'member' }],
        },
      },
    ],
  };
}

type Pos = Record<string, unknown>;
const seatOf = (w: World, org: string): Pos =>
  ((w.orgs.find((o) => o.path === org)!.data.positions as Pos[])[0])!;

describe('check-openings — the hiring arms', () => {
  it('⭐ green when every pair agrees', () => {
    const w = agreed();
    expect(hiringFindings(w.orgs, w.ads)).toEqual([]);
  });

  describe('job ↔ ad', () => {
    it('RED: the seat names the ad, the ad does not list the seat', () => {
      const w = agreed();
      w.ads[0]!.data.jobs = [{ organization: SHOP, position: 'constable' }];
      seatOf(w, SHOP).ads = [];
      const f = hiringFindings(w.orgs, w.ads).join('\n');
      expect(f).toMatch(/names the ad \/test\/ads\/hands, whose `jobs` does not list it back/);
    });

    it('RED: the ad lists the job, the seat does not name the ad', () => {
      const w = agreed();
      seatOf(w, GUILD).ads = [];
      const f = hiringFindings(w.orgs, w.ads).join('\n');
      expect(f).toMatch(/lists the job 'member' at .*guild, but that seat's `ads` does not name/);
    });

    it('RED: a seat names an ad no pack ships; an ad names a seat nobody authors', () => {
      const w = agreed();
      seatOf(w, GUILD).ads = [AD, '/test/ads/ghost'];
      w.ads[0]!.data.jobs = [
        { organization: GUILD, position: 'member' },
        { organization: GUILD, position: 'cook' },
      ];
      const f = hiringFindings(w.orgs, w.ads).join('\n');
      expect(f).toMatch(/names the ad \/test\/ads\/ghost, which no pack ships/);
      expect(f).toMatch(/lists the job 'cook' at .*, which no organization row authors/);
    });
  });

  describe('employer ↔ guild', () => {
    it('RED: the employer requires the guild, the guild does not list the employer', () => {
      const w = agreed();
      seatOf(w, GUILD).hiredBy = [];
      const f = hiringFindings(w.orgs, w.ads).join('\n');
      expect(f).toMatch(/requires membership of .*guild, whose membership seat's `hiredBy` does not list it back/);
    });

    it('RED: the guild lists the employer, the employer does not require the guild', () => {
      const w = agreed();
      const constable = seatOf(w, SHOP);
      delete constable.requires;
      constable.hiring = 'reviewed';
      constable.ads = [];
      const f = hiringFindings(w.orgs, w.ads).join('\n');
      expect(f).toMatch(/is hired from by 'constable' at .*shop, which does not require membership/);
    });

    it('RED: an employer requires a guild with no membership seat', () => {
      const w = agreed();
      const member = seatOf(w, GUILD);
      member.membership = false;
      delete member.hiredBy;
      const f = hiringFindings(w.orgs, w.ads).join('\n');
      expect(f).toMatch(/which has no membership seat/);
    });
  });

  describe('ad ↔ anywhere (realm)', () => {
    it('RED: the ad says ooc, its poster is in the fiction', () => {
      const w = agreed();
      w.orgs[0]!.data.realm = 'world';
      const f = hiringFindings(w.orgs, w.ads).join('\n');
      expect(f).toMatch(/says `realm: ooc` but its poster .* is `realm: world`/);
    });

    it("GREEN: a poster with no authored realm is the publisher default, `ooc` (lint:row-repeats deletes it)", () => {
      const w = agreed();
      delete w.orgs[0]!.data.realm;
      expect(hiringFindings(w.orgs, w.ads).join('\n')).not.toMatch(/realm/);
    });

    it('GREEN: an ad that does not say ooc is read where its houses are, whatever the poster', () => {
      const w = agreed();
      delete w.ads[0]!.data.realm;
      expect(hiringFindings(w.orgs, w.ads).join('\n')).not.toMatch(/realm/);
    });

    it('RED: an ad posted by no organization row', () => {
      const w = agreed();
      w.ads[0]!.data.postedBy = '/stuff/idea/Organization/nobody';
      expect(hiringFindings(w.orgs, w.ads).join('\n')).toMatch(/which is no organization row/);
    });
  });

  describe('a person-run seat that can open says how it is filled (D6)', () => {
    const shop = (authority: unknown, seat: Pos, roster: Pos[] = []): HiringOrgRow => ({
      path: SHOP,
      file: 'shop.yaml',
      data: { appointingAuthority: authority, positions: [seat], rosterSlots: roster },
    });
    const hand = (extra: Pos = {}): Pos => ({ key: 'hand', label: 'hauling', wageRate: 4, ...extra });

    it('RED: an office-run seat with a headcount and no `hiring`', () => {
      const f = hiringFindings([shop({ kind: 'office', office: 'pm' }, hand({ headcount: 1 }))], []).join('\n');
      expect(f).toMatch(/can open and a person appoints here \(office\)/);
    });

    it('RED: a committee-run seat a rostered hand can walk off', () => {
      const f = hiringFindings(
        [shop({ kind: 'committee', parcel: '/p' }, hand(), [{ positionKey: 'hand', assignee: '/npc/x', schedule: [] }])],
        [],
      ).join('\n');
      expect(f).toMatch(/\(committee\)/);
    });

    it('green: stated, or an NPC proprietor, or a seat that cannot open', () => {
      expect(hiringFindings([shop({ kind: 'office', office: 'pm' }, hand({ headcount: 1, hiring: 'on-the-spot' }))], [])).toEqual(
        [],
      );
      expect(hiringFindings([shop({ kind: 'entity', path: '/npc/dave' }, hand({ headcount: 1 }))], [])).toEqual([]);
      expect(hiringFindings([shop('/npc/dave', hand({ headcount: 1 }))], [])).toEqual([]);
      expect(hiringFindings([shop(null, hand({ headcount: 1 }))], [])).toEqual([]);
      expect(hiringFindings([shop({ kind: 'office', office: 'pm' }, hand())], [])).toEqual([]);
    });
  });

  it('RED: a seat or an ad the runtime would throw on', () => {
    const f = hiringFindings(
      [
        {
          path: SHOP,
          file: 'shop.yaml',
          data: { positions: [{ key: 'hand', label: 'x', wageRate: 0, hiring: 'members' }] },
        },
      ],
      [{ path: AD, file: 'ads/hands.yaml', data: { title: 'Hands', postedBy: SHOP, jobs: [] } }],
    ).join('\n');
    expect(f).toMatch(/names no guild/);
    expect(f).toMatch(/at least one job/);
  });

  it('RED: two membership seats in one organization', () => {
    const w = agreed();
    (w.orgs[0]!.data.positions as Pos[]).push({ key: 'fellow', label: 'a fellow', wageRate: 0, membership: true, hiring: 'reviewed' });
    expect(hiringFindings(w.orgs, w.ads).join('\n')).toMatch(/has 2 membership seats/);
  });
});

describe('a waged seat is paid from somewhere (alpha-money D2)', () => {
  it('its own bank, or ground somebody holds; and neither is nowhere', () => {
    expect(payable('/a/b/idea/house', 'goodkin', [])).toBe(true);
    expect(payable('/a/b/idea/house', undefined, ['/c', '/a/b'])).toBe(true);
    expect(payable('/a/b/idea/house', undefined, ['/c'])).toBe(false);
    // Ground beside it with a longer name is not the ground it stands on.
    expect(payable('/a/bc/idea/house', '', ['/a/b'])).toBe(false);
  });
});
