/**
 * Sanction — one act folded with its amendments, read against a clock.
 * Nothing is scheduled to lift anything: a mute ends because its `until`
 * passed (moderation-go-live D3).
 */
import '../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { Sanction } from '../Sanction';
import { ModerationNode } from '../ModerationNode';
import type { ModerationEventFields } from '../ModerationEvent';

const MIN = 60_000;

function act(over: Partial<ModerationEventFields> = {}): ModerationEventFields {
  return {
    n: 7,
    at: 1_000_000,
    kind: 'act',
    act: 'mute',
    subjectKey: 'account:u1',
    playerId: 'p1',
    node: 'channel:help',
    until: 1_000_000 + 10 * MIN,
    class: 'hold',
    seat: { organization: '/test/idea/constabulary', position: 'high-constable', label: 'the High Constable' },
    rule: 2,
    ...over,
  };
}

function amend(n: number, change: ModerationEventFields['change']): ModerationEventFields {
  return { n, at: 1_000_000 + n, kind: 'amend', refers: 7, change };
}

describe('Sanction', () => {
  it("names its person seat's organization, and none for an automod's or the court's (D100)", () => {
    expect(new Sanction(act()).seatOrganization()).toBe('/test/idea/constabulary');
    expect(new Sanction(act({ seat: { automod: 'host-filter' } })).seatOrganization()).toBeNull();
    expect(new Sanction(act({ seat: { court: '/compact/court' } })).seatOrganization()).toBeNull();
  });

  it('is active until its end, and lapses on its own', () => {
    const s = new Sanction(act());
    expect(s.isActiveAt(1_000_000)).toBe(true);
    expect(s.isActiveAt(1_000_000 + 10 * MIN - 1)).toBe(true);
    expect(s.isActiveAt(1_000_000 + 10 * MIN)).toBe(false);
  });

  it('a lift ends it at once', () => {
    const s = new Sanction(act(), [amend(9, { lift: true })]);
    expect(s.isLifted()).toBe(true);
    expect(s.isActiveAt(1_000_000)).toBe(false);
  });

  it('an extension and a shortening move its end, in entry order', () => {
    const longer = new Sanction(act(), [amend(8, { until: 1_000_000 + 60 * MIN })]);
    expect(longer.isActiveAt(1_000_000 + 30 * MIN)).toBe(true);
    const shorter = new Sanction(act(), [
      amend(9, { until: 1_000_000 + 2 * MIN }),
      amend(8, { until: 1_000_000 + 60 * MIN }),
    ]);
    expect(shorter.until()).toBe(1_000_000 + 2 * MIN);
    expect(shorter.isActiveAt(1_000_000 + 5 * MIN)).toBe(false);
  });

  it("only the act's own amendments count", () => {
    const s = new Sanction(act(), [{ n: 9, at: 0, kind: 'amend', refers: 8, change: { lift: true } }]);
    expect(s.isLifted()).toBe(false);
  });

  it('a late citation fills the rule', () => {
    const s = new Sanction(act({ rule: null }), [amend(8, { rule: 6 })]);
    expect(s.rule()).toBe(6);
  });

  it('a permanent act never lapses; a delete or an eject never restricts', () => {
    expect(new Sanction(act({ until: null, class: 'sentence' })).isActiveAt(Number.MAX_SAFE_INTEGER)).toBe(true);
    expect(new Sanction(act({ act: 'delete', until: 1_000_000 })).isActiveAt(0)).toBe(false);
    expect(new Sanction(act({ act: 'eject', until: 1_000_000 })).isRestriction()).toBe(false);
  });

  it('covers by its node', () => {
    const s = new Sanction(act({ node: 'place:/test/town' }));
    expect(s.covers(new ModerationNode('place:/test/town/square'))).toBe(true);
    expect(s.covers(new ModerationNode('place:/test/other'))).toBe(false);
  });

  it('⭐ the notice names what, which rule, which seat, until when, and the entry to appeal', () => {
    const notice = new Sanction(act()).noticeFor(1_000_000 + MIN, 'Help');
    expect(notice.reason).toBe('moderation-muted');
    expect(notice.facts).toMatchObject({
      entry: 7,
      seat: 'the High Constable',
      rule: 'rule 2',
      until: 'for 9 minutes more',
      where: 'Help',
    });
  });

  it('⭐ the public log line names the seat, the act, the node, the rule and the length — never the person', () => {
    const line = new Sanction(act()).publicLine('Help');
    expect(line).toBe('the High Constable muted someone in Help under rule 2 for 10 minutes');
    expect(line).not.toMatch(/p1|u1/);
    expect(new Sanction(act({ rule: null })).publicLine('Help')).toContain('uncited');
  });

  it('⭐ a removed forum post reads "removed a post"; a deleted chat line keeps "a line" (forums, after W5)', () => {
    const post = act({ act: 'delete', until: null, line: { entry: 'e1' } });
    expect(new Sanction(post).publicLine('tavern-talk')).toBe('the High Constable removed a post in tavern-talk, under rule 2');
    const line = act({ act: 'delete', until: null, line: { commandId: 'c1' } });
    expect(new Sanction(line).publicLine('Help')).toBe('the High Constable removed a line in Help, under rule 2');
  });

  it('folding a row that is not an act is a defect', () => {
    expect(() => new Sanction({ n: 1, at: 0, kind: 'report' })).toThrow();
  });
});

describe('Sanction — the court\'s entries fold like an amendment (court D2)', () => {
  function court(n: number, change: ModerationEventFields['change'], outcome: 'pleaded' | 'upheld' | 'lifted' | 'varied' | 'lapsed'): ModerationEventFields {
    return { n, at: 1_000_000 + n, kind: 'court', refers: 7, seat: { court: '/compact' }, change, court: { case: 3, outcome } };
  }

  it('⭐ a court entry makes the hold a sentence, with a new end', () => {
    const s = new Sanction(act(), [court(9, { class: 'sentence', until: 1_000_000 + 30 * 24 * 60 * MIN }, 'pleaded')]);
    expect(s.classOf()).toBe('sentence');
    expect(s.until()).toBe(1_000_000 + 30 * 24 * 60 * MIN);
    expect(s.isActiveAt(1_000_000 + 20 * 24 * 60 * MIN)).toBe(true);
  });

  it('⭐ a court entry at an account or network level moves the node to the realm', () => {
    const ban = act({ act: 'ban', level: 'character', node: 'place:/test/place/plaza' });
    const account = new Sanction(ban, [court(9, { class: 'sentence', level: 'account', until: null }, 'upheld')]);
    expect(account.level()).toBe('account');
    expect(account.node().kind()).toBe('realm');
    expect(account.isPermanent()).toBe(true);
    // A character ban held one character; an account ban holds every one.
    expect(new Sanction(ban).holdsCharacter('p2')).toBe(false);
    expect(account.holdsCharacter('p2')).toBe(true);
  });

  it('a court lift ends it now', () => {
    const s = new Sanction(act(), [court(9, { lift: true }, 'lifted')]);
    expect(s.isLifted()).toBe(true);
    expect(s.isActiveAt(1_000_000)).toBe(false);
  });

  it('a lapse entry changes nothing', () => {
    const plain = new Sanction(act());
    const lapsed = new Sanction(act(), [court(9, null, 'lapsed')]);
    expect([lapsed.classOf(), lapsed.until(), lapsed.level(), lapsed.node().key(), lapsed.isLifted()]).toEqual([
      plain.classOf(),
      plain.until(),
      plain.level(),
      plain.node().key(),
      plain.isLifted(),
    ]);
  });

  it('⛔ a seat\'s amendment never moves the class or the level — only the court\'s entry does', () => {
    const s = new Sanction(act({ act: 'ban', level: 'character' }), [amend(9, { class: 'sentence', level: 'account' })]);
    expect(s.classOf()).toBe('hold');
    expect(s.level()).toBe('character');
    expect(s.node().kind()).toBe('channel');
  });

  it('the court\'s own entry is labeled *the court*', () => {
    expect(new Sanction(act({ seat: { court: '/compact' } })).seatLabel()).toBe('the court');
  });
});
