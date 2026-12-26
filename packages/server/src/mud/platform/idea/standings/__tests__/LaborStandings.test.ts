/**
 * The standing engine's two session subscriptions are held by this singleton,
 * not by the Api (sweep-2 W7, G8): a login re-answers its account's holders and
 * a sign-out keeps its bucket — through the Api's gate, once each, and still
 * after either logic is reloaded.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EventApi } from '../../../../api/event';
import { StandingApi } from '../../../../api/standing';
import { StuffApi } from '../../../../api/stuff';
import { Events } from '../../../../lib/events';
import { Stuff } from '../../../../lib/stuff/Stuff';
import { SecurityError } from '../../../../lib/security/errors';
import EventRegistry from '../../registry/EventRegistry';
import { LaborLogic } from '../../api/LaborLogic';
import { StandingLogic } from '../../api/StandingLogic';
import LaborStandings from '../LaborStandings';
import { makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';

const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 20));
let heard: string[];

beforeEach(async () => {
  StuffApi.clearAll();
  EventApi._clearAllForTesting();
  const reg = await StuffApi.create(() => {
    const r = new EventRegistry();
    Stuff._stampTemplatePath(r, '/platform/idea/registry/EventRegistry');
    return r;
  });
  StuffApi.unregister(reg);
  StuffApi.register(reg);
  EventApi._setRegistryForTesting(reg);
  heard = [];
  vi.spyOn(LaborLogic.prototype, 'lockDispatchEvent').mockImplementation(() => {});
  vi.spyOn(StandingLogic.prototype, 'answerLogin').mockImplementation(async (p) => void heard.push(`in ${p.userId}`));
  vi.spyOn(LaborLogic.prototype, 'signedOut').mockImplementation(async (identity) => void heard.push(`out ${identity}`));
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('LaborStandings', () => {
  it('⭐ tells the ledger of a login and the play log of a sign-out, once each — and after a reload', async () => {
    const it = makeStuffAtPath(() => new LaborStandings(), '/platform/idea/standings/LaborStandings');
    await it.warm();
    await it.warm();
    EventApi.emit(Events.PlayerLoggedIn, { playerId: 'p1', userId: 'u1' });
    EventApi.emit(Events.PlayerLoggedOut, { playerId: 'p1' });
    await settle();
    expect(heard.sort()).toEqual(['in u1', 'out /platform/agent/Avatar/p1']);
    for (const path of ['/platform/idea/api/standing', '/platform/idea/api/labor']) {
      StuffApi.destruct(StuffApi.findByTemplatePath(path)!);
    }
    EventApi.emit(Events.PlayerLoggedIn, { playerId: 'p2', userId: 'u2' });
    await settle();
    expect(heard).toHaveLength(3);
    expect(heard).toContain('in u2');
  });

  it('⛔ nobody else says who signed in', () => {
    expect(() => StandingApi.signedIn({ playerId: 'p1', userId: 'u1' })).toThrow(SecurityError);
    expect(() => StandingApi.signedOut('p1')).toThrow(SecurityError);
  });
});
