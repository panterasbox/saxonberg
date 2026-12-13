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
import { makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';

const GUILD = '/test/issued/idea/guild';
const ISSUER = '/test/issued/idea/issuer';
const THROWER = '/test/issued/idea/thrower';
const NOT_AN_ISSUER = '/test/issued/idea/plain';
const KEEPER = '/test/issued/agent/keeper';
const MARA = '/test/issued/agent/mara';
const KIT = '/test/issued/agent/kit';

class Worker extends EmployedMixin(Idea) {
  static _mixinName = 'Worker';
}

const calls: [string, string, string][] = [];

class TestIssuer extends SeatIssuerMixin(Idea) {
  public override async issueOnJoining(
    holder: Stuff,
    organization: Stuff & Organization,
    positionKey: string,
  ): Promise<void> {
    calls.push([holder.getTemplatePath() ?? '', organization.getTemplatePath() ?? '', positionKey]);
  }
}

class ThrowingIssuer extends SeatIssuerMixin(Idea) {
  public override async issueOnJoining(): Promise<void> {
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
    const verdict = await guild.appoint(seedWorker(MARA), 'member');
    expect(verdict.ok).toBe(true);
    expect(calls).toEqual([[MARA, GUILD, 'member']]);

    await guild.appoint(seedWorker(KIT), 'member');
    expect(calls).toEqual([
      [MARA, GUILD, 'member'],
      [KIT, GUILD, 'member'],
    ]);
  });

  it('a path that is not an issuer is a content error and is skipped — the hire stands', async () => {
    const record = vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined);
    makeStuffAtPath(() => new Idea(), NOT_AN_ISSUER);
    makeStuffAtPath(() => new TestIssuer(), ISSUER);
    const guild = seedGuild([NOT_AN_ISSUER, ISSUER]);
    const mara = seedWorker(MARA);
    const verdict = await guild.appoint(mara, 'member');
    expect(verdict.ok).toBe(true);
    expect(mara.getEmployment(GUILD)?.status).toBe('employed');
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        path: GUILD,
        channel: 'content-error',
        message: expect.stringContaining('is not a seat issuer'),
      }),
    );
    // The next issuer is still asked.
    expect(calls).toEqual([[MARA, GUILD, 'member']]);
  });

  it('an issuer that throws is a content error — the hire stands', async () => {
    const record = vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined);
    makeStuffAtPath(() => new ThrowingIssuer(), THROWER);
    const guild = seedGuild([THROWER]);
    const mara = seedWorker(MARA);
    const verdict = await guild.appoint(mara, 'member');
    expect(verdict.ok).toBe(true);
    expect(mara.getEmployment(GUILD)?.status).toBe('employed');
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ channel: 'content-error', message: expect.stringContaining('the printer is jammed') }),
    );
  });

  it('the roster tick (`ensureRostered`) never asks — a rostered hand is not a joining', () => {
    makeStuffAtPath(() => new TestIssuer(), ISSUER);
    const guild = seedGuild([ISSUER]);
    guild.rosterSlots = [
      { positionKey: 'member', assignee: MARA, schedule: [{ days: [0, 1, 2, 3, 4, 5, 6], hours: [0, 24] }] },
    ];
    const mara = seedWorker(MARA);
    EmploymentApi.tickRoster();
    expect(mara.getEmployment(GUILD)?.positionKey).toBe('member');
    expect(calls).toEqual([]);
  });
});
