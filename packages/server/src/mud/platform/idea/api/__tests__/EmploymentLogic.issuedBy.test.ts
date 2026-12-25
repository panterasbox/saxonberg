/**
 * The seat's issuers on hiring (alpha-places W11): `hireImpl` asks each
 * path in the seat's `issuedBy`, once per hire; a path that is not an
 * issuer, or an issuer that throws, is a content-error diagnostic and the
 * hire stands; the roster's `ensureRostered` never asks.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { BankingApi } from '../../../../api/banking';
import { EmploymentApi } from '../../../../api/employment';
import { DiagnosticApi } from '../../../../api/diagnostics';
import BusinessEntity from '../../Business';
import { EmployedMixin } from '../../../../lib/employment/Employed';
import { SeatIssuerMixin } from '../../../../lib/employment/SeatIssuer';
import type { Organization } from '../../../../lib/employment/Organization';
import { Idea } from '../../../../lib/stuff/Idea';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import { StuffApi } from '../../../../api/stuff';
import { PersistableApi } from '../../../../api/persistable';
import { PersistableMixin } from '../../../../lib/persistence/Persistable';
import { Mml } from '../../../../api/mml';
import { makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';

const GUILD = '/test/issued/idea/guild';
const ISSUER = '/test/issued/idea/issuer';
const THROWER = '/test/issued/idea/thrower';
const BARE = '/test/issued/idea/bare';
const NOT_AN_ISSUER = '/test/issued/idea/plain';
const KEEPER = '/test/issued/agent/keeper';
const TOLLA = '/test/issued/agent/tolla';
const KIT = '/test/issued/agent/kit';

class Worker extends EmployedMixin(Idea) {
  static _mixinName = 'Worker';
}

class KeptWorker extends PersistableMixin(EmployedMixin(Idea)) {
  static _mixinName = 'KeptWorker';
}

const calls: [string, string, string][] = [];

class TestIssuer extends SeatIssuerMixin(Idea) {
  public override async issueOnJoining(
    holder: Stuff,
    organization: Stuff & Organization,
    positionKey: string,
  ): Promise<Mml | null> {
    calls.push([holder.getTemplatePath() ?? '', organization.getTemplatePath() ?? '', positionKey]);
    return Mml.text('A ticket comes with your membership.');
  }
}

class BareIssuer extends SeatIssuerMixin(Idea) {}

class ThrowingIssuer extends SeatIssuerMixin(Idea) {
  public override async issueOnJoining(): Promise<Mml | null> {
    throw new Error('the printer is jammed');
  }
}

function seedGuild(issuedBy: string[]): BusinessEntity {
  const b = makeStuffAtPath(() => new BusinessEntity(), GUILD);
  b.proprietorPath = KEEPER;
  b.banksAt = BankingApi.defaultCustodianBank();
  b.positions = [{ key: 'member', label: 'member', wageRate: 0, issuedBy }];
  return b;
}

const seedWorker = (path: string): Worker => makeStuffAtPath(() => new Worker(), path);

describe('a seat asks its issuers on hiring', () => {
  beforeEach(() => {
    StuffApi.clearAll();
    calls.length = 0;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('asks the issuer exactly once per hire, with (holder, organization, seat)', async () => {
    makeStuffAtPath(() => new TestIssuer(), ISSUER);
    const guild = seedGuild([ISSUER]);
    const verdict = await guild.appoint(seedWorker(TOLLA), 'member');
    expect(verdict.ok).toBe(true);
    expect(calls).toEqual([[TOLLA, GUILD, 'member']]);

    await guild.appoint(seedWorker(KIT), 'member');
    expect(calls).toEqual([
      [TOLLA, GUILD, 'member'],
      [KIT, GUILD, 'member'],
    ]);
  });

  it('⭐ an absent holder finds the paper in hand: their body is captured with it in', async () => {
    const capture = vi.spyOn(PersistableApi, 'capture').mockResolvedValue(undefined);
    makeStuffAtPath(() => new TestIssuer(), ISSUER);
    const guild = seedGuild([ISSUER]);
    const tolla = makeStuffAtPath(() => new KeptWorker(), TOLLA);
    expect((await guild.appoint(tolla, 'member')).ok).toBe(true);
    expect(capture).toHaveBeenCalledWith(tolla, undefined);
  });

  it('a hire that issued nothing captures nothing', async () => {
    const capture = vi.spyOn(PersistableApi, 'capture').mockResolvedValue(undefined);
    const guild = seedGuild([]);
    expect((await guild.appoint(makeStuffAtPath(() => new KeptWorker(), TOLLA), 'member')).ok).toBe(true);
    expect(capture).not.toHaveBeenCalled();
  });

  it('a path that is not an issuer is a content error and is skipped — the hire stands', async () => {
    const record = vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined);
    makeStuffAtPath(() => new Idea(), NOT_AN_ISSUER);
    makeStuffAtPath(() => new TestIssuer(), ISSUER);
    const guild = seedGuild([NOT_AN_ISSUER, ISSUER]);
    const tolla = seedWorker(TOLLA);
    const verdict = await guild.appoint(tolla, 'member');
    expect(verdict.ok).toBe(true);
    expect(tolla.getEmployment(GUILD)?.status).toBe('employed');
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        path: GUILD,
        channel: 'content-error',
        message: expect.stringContaining('is not a seat issuer'),
      }),
    );
    // The next issuer is still asked.
    expect(calls).toEqual([[TOLLA, GUILD, 'member']]);
  });

  it('an issuer that throws is a content error — the hire stands', async () => {
    const record = vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined);
    makeStuffAtPath(() => new ThrowingIssuer(), THROWER);
    const guild = seedGuild([THROWER]);
    const tolla = seedWorker(TOLLA);
    const verdict = await guild.appoint(tolla, 'member');
    expect(verdict.ok).toBe(true);
    expect(tolla.getEmployment(GUILD)?.status).toBe('employed');
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ channel: 'content-error', message: expect.stringContaining('the printer is jammed') }),
    );
  });

  it('an issuer that does not override refuses loudly, and the diagnostic names the seat and the issuer — not the person', async () => {
    const record = vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined);
    makeStuffAtPath(() => new BareIssuer(), BARE);
    const guild = seedGuild([BARE]);
    const verdict = await guild.appoint(seedWorker(TOLLA), 'member');
    expect(verdict.ok).toBe(true);
    const message = String((record.mock.calls[0]?.[0] as { message?: string } | undefined)?.message ?? '');
    expect(message).toMatch(/seat 'member' issuedBy: '.*bare' failed to issue on a hire: .*issues nothing on joining/);
    expect(message).not.toContain(TOLLA);
  });

  it('the roster tick (`ensureRostered`) never asks — a rostered hand is not a joining', () => {
    makeStuffAtPath(() => new TestIssuer(), ISSUER);
    const guild = seedGuild([ISSUER]);
    guild.rosterSlots = [
      { positionKey: 'member', assignee: TOLLA, schedule: [{ days: [0, 1, 2, 3, 4, 5, 6], hours: [0, 24] }] },
    ];
    const tolla = seedWorker(TOLLA);
    EmploymentApi.tickRoster();
    expect(tolla.getEmployment(GUILD)?.positionKey).toBe('member');
    expect(calls).toEqual([]);
  });
});
