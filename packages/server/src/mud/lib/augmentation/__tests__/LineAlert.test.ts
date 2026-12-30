/**
 * How a person is told what their line has come to: by a phone as they have
 * set it, by a watch at the wrist it is on, by one carrier and the one that
 * troubles fewest; and not at all when it could not be taken in.
 */

import '../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HasLineMixin } from '../HasLine';
import { AetherHostMixin } from '../AetherHost';
import { CredentialWalletMixin } from '../../credential/CredentialWallet';
import { AetherMixin } from '../../message/Aether';
import { CommandGiverMixin } from '../../command/CommandGiver';
import { EnvironmentMixin } from '../../shell/Environment';
import { Body } from '../../slot/__tests__/carrying-fixture';
import { LineReach } from '../LineReach';
import Phone from '../../../platform/thing/Phone';
import Smartwatch from '../../../platform/thing/Smartwatch';
import { MessageApi } from '../../../api/message';
import { StuffApi } from '../../../api/stuff';
import { makeStuff } from '../../security/__tests__/test-setup';
import type { Mml } from '../../../api/mml';
import type { SleepStimulus } from '../../sleep/SleepHabit';

class Person extends EnvironmentMixin(
  HasLineMixin(AetherHostMixin(CredentialWalletMixin(AetherMixin(CommandGiverMixin(Body))))),
) {}

let me: Person;
let phone: Phone;
let said: string[];
let roused: SleepStimulus[];
let state: 'conscious' | 'asleep' | 'unconscious';

beforeEach(() => {
  said = [];
  roused = [];
  state = 'conscious';
  me = makeStuff(() => new Person());
  vi.spyOn(me, 'getConsciousness').mockImplementation(() => state);
  vi.spyOn(me, 'rouse').mockImplementation((s) => (roused.push(s), true));
  phone = makeStuff(() => new Phone());
  phone.setManifestsAs('read');
  phone.setKeywords(['phone', 'pal']);
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    let db = 0;
    const b: Record<string, unknown> = {};
    b.topic = b.modality = () => b;
    b.meta = (m: { acousticDb: number }) => ((db = m.acousticDb), b);
    b.toSelf = (line: Mml) => (said.push(`you: ${line.toString()}`), b);
    b.toAudible = (line: Mml) => (said.push(`${db} dB: ${line.toString()}`), b);
    b.send = () => {};
    return b as never;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

const alarm = { kind: 'alarm', about: '07:00' } as const;
const tea = { kind: 'timer', about: 'tea' } as const;

describe('a phone, by `phone.alerts`', () => {
  it('aloud, unless they say otherwise: an alarm rings and the room hears it; a timer chimes for them', () => {
    expect(phone.alert(me, alarm)).toBe(true);
    expect(said).toEqual(['you: Your phone rings: 07:00.', '90 dB: A phone rings.']);
    said = [];
    phone.alert(me, tea);
    expect(said).toEqual(['you: Your phone chimes: tea.']);
    expect(roused, 'awake already').toEqual([]);
    state = 'asleep';
    phone.alert(me, alarm);
    expect(roused).toEqual([{ db: 90 }]);
  });

  it('vibrate: felt by whoever carries it, asleep or not, and heard by nobody', () => {
    me.setSetting('phone.alerts', 'vibrate', me);
    state = 'asleep';
    expect(phone.alert(me, alarm)).toBe(true);
    expect(phone.alert(me, tea)).toBe(true);
    expect(said).toEqual(['you: Your phone buzzes against you: 07:00.', 'you: Your phone buzzes against you: tea.']);
    expect(roused).toEqual([{ felt: true }, { felt: true }]);
  });

  it('silent: on the screen, which wakes nobody and is still there when they do', () => {
    me.setSetting('phone.alerts', 'silent', me);
    state = 'asleep';
    expect(phone.alert(me, alarm)).toBe(false);
    expect([said, roused]).toEqual([[], []]);
    state = 'conscious';
    expect(phone.alert(me, alarm)).toBe(true);
    expect(said).toEqual(['you: Your clock: 07:00.']);
  });
});

describe('a watch, and which of them tells', () => {
  const watch = (): Smartwatch => {
    const w = makeStuff(() => new Smartwatch());
    w.setKeywords(['watch']);
    // On her: it is the body that says where it wears a thing.
    vi.spyOn(w, 'sideWorn').mockReturnValue({ part: 'wrist', side: 'left' });
    vi.spyOn(me, 'wears').mockImplementation((item) => item.stuffId === w.stuffId);
    return w;
  };
  const reach = (...through: (Phone | Smartwatch)[]): void => {
    vi.spyOn(me, 'lineReach').mockReturnValue(new LineReach(through, false, []));
  };

  it('taps at the wrist, before a phone rings: one of them, once', () => {
    reach(phone, watch());
    state = 'asleep';
    expect(me.alert(alarm)).toBe(true);
    expect(said).toEqual(['you: Your watch taps at your wrist: 07:00.']);
    expect(roused).toEqual([{ felt: true }]);
  });

  it('nothing that shows the line, or nobody awake enough ever to know: it is still owed', () => {
    reach();
    expect(me.alert(alarm)).toBe(false);
    reach(phone);
    state = 'unconscious';
    expect(me.alert(alarm)).toBe(false);
    expect(said).toEqual([]);
  });
});
