/**
 * PrivacyMixin (privacy-holes W5, D8) — what others may see about a person.
 *
 * Each kind × each value × each reader (self, a contact, a list member, a
 * stranger, the system); `privacy` and `settings set` are one write; a list
 * must exist; a guest keeps nothing; and the reads themselves ask the
 * subject — the chronicle, the band reads and the by-key figures — so every
 * route gets the same answer. An authored character is public, and a player
 * not in the world answers only to themselves and the system.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, afterEach, vi } from 'vitest';
import { PrivacyMixin, type PrivacyKind } from '../Privacy';
import { ContactsMixin, type ContactEntry } from '../Contacts';
import { EnvironmentMixin } from '../../shell/Environment';
import { NotifyPolicyMixin } from '../NotifyPolicy';
import { PersonaMixin } from '../../character/Persona';
import { AdvancementMixin } from '../../advancement/Advancement';
import { Idea } from '../../stuff/Idea';
import { SensorMixin } from '../../message/Sensor';
import type { Stuff } from '../../stuff/Stuff';
import { StuffApi } from '../../../api/stuff';
import { AccessApi } from '../../../api/access';
import { RenownApi } from '../../../api/renown';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';
import { Mml } from '../../../api/mml';
import ReasonCatalogue from '../../../platform/idea/catalogue/ReasonCatalogue';
import { StandingApi } from '../../../api/standing';
import { TestHarnessApi } from '../../../api/test-harness';
import { asSystem, makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { ProfileLogic } from '../../../platform/idea/api/ProfileLogic';
import { ExecutionContextApi } from '../../../api/execution-context';

class Person extends PrivacyMixin(NotifyPolicyMixin(ContactsMixin(EnvironmentMixin(AdvancementMixin(PersonaMixin(SensorMixin(Idea))))))) {}

const KINDS: PrivacyKind[] = ['history', 'competence', 'standing', 'renown'];

/** A player-held person at `/platform/agent/Avatar/<key>`. */
function player(key: string): Person {
  const p = makeStuffAtPath(() => new Person(), `/test/agent/person-${key}`, `/platform/agent/Avatar/${key}`);
  vi.spyOn(p, 'getPlayerId').mockReturnValue(key as never);
  return p;
}

function entry(playerId: string, label: string): ContactEntry {
  return { kind: 'avatar', playerId, label, source: 'self', addedAt: 1 };
}

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('showsTo — kind × value × reader', () => {
  const cases: Array<[string, { self: boolean; contact: boolean; member: boolean; stranger: boolean }]> = [
    ['public', { self: true, contact: true, member: true, stranger: true }],
    ['contacts', { self: true, contact: true, member: true, stranger: false }],
    ['private', { self: true, contact: false, member: false, stranger: false }],
    ['list:friends', { self: true, contact: false, member: true, stranger: false }],
  ];
  for (const kind of KINDS) {
    for (const [value, want] of cases) {
      it(`${kind} = ${value}`, () => {
        const a = player('a');
        const contact = player('c');
        const member = player('m');
        const stranger = player('s');
        a.addContact(entry('c', 'work'));
        a.addContact(entry('m', 'friends'));
        TestHarnessApi.actAs(a, () => a.setSetting(`privacy.${kind}`, value, a));
        expect(TestHarnessApi.actAs(a, () => a.showsTo(kind))).toBe(want.self);
        expect(TestHarnessApi.actAs(contact, () => a.showsTo(kind))).toBe(want.contact);
        expect(TestHarnessApi.actAs(member, () => a.showsTo(kind))).toBe(want.member);
        expect(TestHarnessApi.actAs(stranger, () => a.showsTo(kind))).toBe(want.stranger);
        expect(asSystem(() => a.showsTo(kind))).toBe(true);
        // Nobody acting is no reader — but public is anyone's.
        expect(a.showsTo(kind)).toBe(value === 'public');
      });
    }
  }

  it('the defaults: history and standing private, competence and renown public', () => {
    const a = player('a');
    const s = player('s');
    expect(TestHarnessApi.actAs(s, () => KINDS.map((k) => a.showsTo(k)))).toEqual([false, true, false, true]);
  });
});

describe('privacy and settings — one write', () => {
  it('`choosePrivacy` writes the setting `settings set` writes, and lists it back', () => {
    const a = player('a');
    a.addContact(entry('c', 'employers'));
    expect(TestHarnessApi.actAs(a, () => a.choosePrivacy('competence', 'list:employers'))).toEqual({
      ok: true,
      facts: { kind: 'competence', audience: 'list', list: 'employers' },
    });
    expect(a.getSetting('privacy.competence')).toBe('list:employers');
    TestHarnessApi.actAs(a, () => a.setSetting('privacy.history', 'public', a));
    const listed = TestHarnessApi.actAs(a, () => a.privacyChoices());
    expect(listed.ok && listed.facts).toEqual({
      history: 'public',
      competence: 'list:employers',
      standing: 'private',
      renown: 'public',
      status: 'anyone',
    });
  });

  it('`status` sets the shipped privacy.showStatus, its two values unchanged', () => {
    const a = player('a');
    expect(TestHarnessApi.actAs(a, () => a.choosePrivacy('status', 'contacts+'))).toMatchObject({ ok: true, facts: { audience: 'contacts' } });
    expect(a.getSetting('privacy.showStatus')).toBe('contacts+');
    expect(TestHarnessApi.actAs(a, () => a.choosePrivacy('status', 'private'))).toMatchObject({ ok: false, reason: 'privacy-not-a-value' });
  });

  it('a list that does not exist is refused, and nothing is written', () => {
    const a = player('a');
    expect(TestHarnessApi.actAs(a, () => a.choosePrivacy('competence', 'list:rivals'))).toEqual({
      ok: false,
      reason: 'privacy-no-such-list',
      facts: { list: 'rivals' },
    });
    expect(a.getSetting('privacy.competence')).toBe('public');
  });

  it('a value that is none of the words is refused by both doors', () => {
    const a = player('a');
    expect(TestHarnessApi.actAs(a, () => a.choosePrivacy('history', 'everyone'))).toMatchObject({ ok: false, reason: 'privacy-not-a-value' });
    expect(() => TestHarnessApi.actAs(a, () => a.setSetting('privacy.history', 'everyone', a))).toThrow(/public \| contacts \| private/);
  });
});

describe('the reads ask their subject', () => {
  it('the chronicle: refused to a stranger by default, read once public', async () => {
    const a = player('a');
    const s = player('s');
    await expect(TestHarnessApi.actAs(s, () => a.chronicleEntries())).rejects.toMatchObject({
      reason: 'history-kept-private',
      facts: { subject: a.getPresentation() },
    });
    await expect(TestHarnessApi.actAs(a, () => a.chronicleEntries())).resolves.toEqual([]);
    await expect(asSystem(() => a.chronicleEntries())).resolves.toEqual([]);
    TestHarnessApi.actAs(a, () => a.setSetting('privacy.history', 'public', a));
    await expect(TestHarnessApi.actAs(s, () => a.chronicleEntries())).resolves.toEqual([]);
  });

  it('competence: the band reads refuse a stranger only when the subject keeps it private', async () => {
    const a = player('a');
    const s = player('s');
    expect(() => TestHarnessApi.actAs(s, () => a.competenceDigestCached())).not.toThrow();
    TestHarnessApi.actAs(a, () => a.setSetting('privacy.competence', 'private', a));
    expect(() => TestHarnessApi.actAs(s, () => a.competenceDigestCached())).toThrow(
      expect.objectContaining({ reason: 'competence-kept-private' }),
    );
    expect(() => TestHarnessApi.actAs(s, () => a.practicingCompetenceCached())).toThrow(
      expect.objectContaining({ reason: 'competence-kept-private' }),
    );
    await expect(TestHarnessApi.actAs(s, () => a.competenceBands())).rejects.toMatchObject({
      reason: 'competence-kept-private',
    });
    await expect(TestHarnessApi.actAs(s, () => a.competenceBandFor('mixology'))).rejects.toMatchObject({
      reason: 'competence-kept-private',
    });
    expect(() => TestHarnessApi.actAs(a, () => a.competenceDigestCached())).not.toThrow();
  });

  it('an authored character is public and never asked', async () => {
    const dave = makeStuffAtPath(() => new Person(), '/test/agent/dave');
    TestHarnessApi.actAs(dave, () => dave.setSetting('privacy.history', 'private', dave));
    const s = player('s');
    await expect(TestHarnessApi.actAs(s, () => dave.chronicleEntries())).resolves.toEqual([]);
    expect(() => TestHarnessApi.actAs(s, () => AccessApi.requireShown('/test/agent/dave', 'standing'))).not.toThrow();
  });

  it('by key: a person in the world by their setting; one away only to themselves and the system', () => {
    const a = player('a');
    const s = player('s');
    const key = a.getIdentityPath()!;
    const ask = (who: Stuff, kind: PrivacyKind) => TestHarnessApi.actAs(who, () => AccessApi.requireShown(key, kind));
    expect(() => ask(s, 'renown')).not.toThrow();
    expect(() => ask(s, 'standing')).toThrow(expect.objectContaining({ reason: 'standing-kept-private' }));
    expect(() => ask(a, 'standing')).not.toThrow();
    // Away: no live setting, so a stranger is refused even for a public kind.
    const away = '/platform/agent/Avatar/away';
    expect(() => TestHarnessApi.actAs(s, () => AccessApi.requireShown(away, 'renown'))).toThrow(
      expect.objectContaining({ reason: 'standing-not-yours' }),
    );
    expect(() => asSystem(() => AccessApi.requireShown(away, 'renown'))).not.toThrow();
  });

  it('⭐ standing shown, renown kept: standing is read — its renown input is the world\'s (D98)', () => {
    const a = player('a');
    const s = player('s');
    const key = a.getIdentityPath()!;
    TestHarnessApi.actAs(a, () => a.setSetting('privacy.standing', 'public', a));
    TestHarnessApi.actAs(a, () => a.setSetting('privacy.renown', 'private', a));
    expect(() => TestHarnessApi.actAs(s, () => RenownApi.renownOf(key))).toThrow(
      expect.objectContaining({ reason: 'renown-kept-private' }),
    );
    expect(TestHarnessApi.actAs(s, () => StandingApi.standingOf(key, 'consumer')).subject).toBe(key);
  });
});

describe('keepsContact', () => {
  it('names one character, on any list or the one asked', () => {
    const a = player('a');
    const c = player('c');
    const s = player('s');
    a.addContact(entry('c', 'friends'));
    expect(TestHarnessApi.actAs(a, () => a.keepsContact(c))).toBe(true);
    expect(TestHarnessApi.actAs(a, () => a.keepsContact(c, 'friends'))).toBe(true);
    expect(TestHarnessApi.actAs(a, () => a.keepsContact(c, 'work'))).toBe(false);
    expect(TestHarnessApi.actAs(a, () => a.keepsContact(s))).toBe(false);
  });

  it("⭐ is a probe of a private list: another person may not ask it; the system may (D93)", () => {
    const a = player('a');
    const c = player('c');
    a.addContact(entry('c', 'friends'));
    expect(() => TestHarnessApi.actAs(c, () => a.keepsContact(c, 'friends'))).toThrow(/denied keepsContact/);
    expect(() => a.keepsContact(c)).toThrow(/denied keepsContact/);
    expect(asSystem(() => a.keepsContact(c))).toBe(true);
    // The profile reads (a status, a list label) ask it.
    const profile = makeStuff(() => new ProfileLogic());
    expect(TestHarnessApi.actAs(c, () => ExecutionContextApi.run(null, profile, 'probe', undefined, () => a.keepsContact(c)))).toBe(
      true,
    );
    // Their own privacy read still asks it, as a self-call.
    TestHarnessApi.actAs(a, () => a.setSetting('privacy.history', 'contacts', a));
    expect(TestHarnessApi.actAs(c, () => a.showsTo('history'))).toBe(true);
  });
});

describe('choices are the person\'s own (D91)', () => {
  it('another person acting cannot list or make them — nor write the setting, whatever actor they pass', () => {
    const a = player('a');
    const s = player('s');
    expect(() => TestHarnessApi.actAs(s, () => a.privacyChoices())).toThrow(/only the person/);
    expect(() => TestHarnessApi.actAs(s, () => a.choosePrivacy('standing', 'public'))).toThrow(/only the person/);
    expect(() => TestHarnessApi.actAs(s, () => a.setSetting('privacy.standing', 'public', a))).toThrow(
      /only its host, acting/,
    );
    expect(() => TestHarnessApi.actAs(s, () => a.setSetting('privacy.showStatus', 'contacts+', a))).toThrow(
      /only its host, acting/,
    );
    expect(TestHarnessApi.actAs(s, () => a.showsTo('standing'))).toBe(false);
    expect(TestHarnessApi.actAs(a, () => a.choosePrivacy('standing', 'public'))).toMatchObject({ ok: true });
  });
});

describe("`privacy`'s listing row, as the requirements' transcript has it", () => {
  it('⭐ the footer reads exactly the set line — its angle brackets survive the markup (D86)', () => {
    const file = fileURLToPath(new URL('../../../../../../content/platform/documents/reasons/privacy/privacy-list.reason.yaml', import.meta.url));
    const data = parseYaml(readFileSync(file, 'utf8')) as Record<string, unknown>;
    const said = Mml.flatten(
      makeStuff(() => new ReasonCatalogue())
        .parse(data, '/platform/reasons/privacy/privacy-list')
        .say({ history: 'private', competence: 'public', standing: 'private', renown: 'public', status: 'anyone' })
        .toString(),
    );
    expect(said.split('\n').pop()).toBe('Set one with: privacy <kind> <public|contacts|private|list:<name>>');
  });
});
