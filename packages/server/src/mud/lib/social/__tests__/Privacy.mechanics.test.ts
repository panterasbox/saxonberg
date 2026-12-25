/**
 * A private competence breaks no mechanic (privacy-holes W5, Risk 1): the
 * reads a mechanic takes of ANOTHER body's band are the world's
 * (`EmploymentApi.workingBand`, `CombatLogic`'s contest snapshot), so a
 * player who keeps their competence private is still hired on it — while
 * anyone else asking directly is refused.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, afterEach, vi } from 'vitest';
import { PrivacyMixin } from '../Privacy';
import { ContactsMixin } from '../Contacts';
import { EnvironmentMixin } from '../../shell/Environment';
import { PersonaMixin } from '../../character/Persona';
import { AdvancementMixin } from '../../advancement/Advancement';
import { EmployedMixin } from '../../employment/Employed';
import { Idea } from '../../stuff/Idea';
import { SensorMixin } from '../../message/Sensor';
import type { PositionData } from '../../employment/Position';
import OrganizationRow from '../../../platform/idea/Organization';
import { StuffApi } from '../../../api/stuff';
import { EmploymentApi } from '../../../api/employment';
import { DocumentApi } from '../../../api/document';
import { TestHarnessApi } from '../../../api/test-harness';
import { asSystem, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { StoredDocument } from '../../document/StoredDocument';
import Tariff from '../../../platform/thing/Tariff';
import { ExecutionContextApi } from '../../../api/execution-context';
import { rememberDisciplines } from '../../advancement/__tests__/discipline-fixtures';

class Person extends PrivacyMixin(
  ContactsMixin(EnvironmentMixin(EmployedMixin(AdvancementMixin(PersonaMixin(SensorMixin(Idea)))))),
) {
  static _mixinName = 'PrivacyMechanicsPerson';
}

function player(key: string): Person {
  const p = makeStuffAtPath(() => new Person(), `/test/agent/person-${key}`, `/platform/agent/Avatar/${key}`);
  vi.spyOn(p, 'getPlayerId').mockReturnValue(key as never);
  return p;
}

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('a hiring decision against a player whose competence is private', () => {
  it('the employer reads the band; a stranger asking directly is refused', async () => {
    await rememberDisciplines([{ key: 'mixology', name: 'mixology' }]);
    const applicant = player('a');
    const stranger = player('s');
    TestHarnessApi.actAs(applicant, () => applicant.setSetting('privacy.competence', 'private', applicant));
    const shop = makeStuffAtPath(() => new OrganizationRow(), '/stuff/idea/Business/privacy-shop');
    shop.positions = [
      { key: 'hand', label: 'mixing', wageRate: 0, requires: { discipline: 'mixology', band: 'competent' } },
    ] as unknown as PositionData[];

    // ⭐ Asked by the applicant (they apply), the shop's proprietor
    // (appointing) or the world: the decision runs on the band (the floor
    // here — no transcript), never a refusal of the read.
    await expect(
      TestHarnessApi.actAs(applicant, () => shop.requirementRefusal(applicant, 'hand')),
    ).resolves.toMatchObject({ ok: false, kind: 'band' });
    await expect(asSystem(() => shop.requirementRefusal(applicant, 'hand'))).resolves.toMatchObject({
      ok: false,
      kind: 'band',
    });
    await expect(
      TestHarnessApi.actAs(stranger, () => applicant.competenceBandFor('mixology')),
    ).rejects.toMatchObject({ reason: 'competence-kept-private' });
  });

  it("⭐ an organization reads only the band of someone it is deciding on — never a stranger's (D95)", async () => {
    await rememberDisciplines([{ key: 'mixology', name: 'mixology' }]);
    const applicant = player('a');
    const stranger = player('s');
    const owner = player('o');
    const shop = makeStuffAtPath(() => new OrganizationRow(), '/stuff/idea/Business/privacy-shop');
    shop.positions = [
      { key: 'hand', label: 'mixing', wageRate: 0, requires: { discipline: 'mixology', band: 'competent' } },
    ] as unknown as PositionData[];
    // finalize #18: the gate asks the keeper (the kept transport), never the store raw.
    const find = vi.spyOn(DocumentApi, 'findKept').mockResolvedValue([] as never);
    const raw = vi.spyOn(StoredDocument, 'find');
    // A stranger's act cannot make the shop read an applicant it has no tie to.
    await expect(TestHarnessApi.actAs(stranger, () => shop.requirementRefusal(applicant, 'hand'))).rejects.toThrow(
      /denied EmploymentApi\.workingBand/,
    );
    // The proprietor appointing reads it.
    vi.spyOn(shop, 'hasProprietor').mockImplementation(async (s) => s === owner);
    await expect(TestHarnessApi.actAs(owner, () => shop.requirementRefusal(applicant, 'hand'))).resolves.toMatchObject({
      kind: 'band',
    });
    // An application waiting here is a tie too (paths D7: a hire under the
    // organization's path with a seat still waiting).
    // One waiting ELSEWHERE is no tie here.
    const hire = (org: string) => ({
      getPath: () => `${org}/hires/1`,
      getKind: () => 'hire',
      getData: () => ({ n: 1, seats: [], filedAt: 0, answers: [], awaiting: ['committee:/test'] }),
    });
    find.mockResolvedValue([hire('/stuff/idea/Business/elsewhere')] as never);
    await expect(TestHarnessApi.actAs(stranger, () => shop.requirementRefusal(applicant, 'hand'))).rejects.toThrow(
      /denied EmploymentApi\.workingBand/,
    );
    find.mockResolvedValue([hire(shop.getOrganizationPath())] as never);
    await expect(TestHarnessApi.actAs(stranger, () => shop.requirementRefusal(applicant, 'hand'))).resolves.toMatchObject({
      kind: 'band',
    });
    expect(find).toHaveBeenCalledWith('hire', 'applicant', { eq: '/platform/agent/Avatar/a' });
    expect(raw).not.toHaveBeenCalledWith(expect.objectContaining({ kind: 'hire' }));
  });

  it("⭐ a tariff reads only its own house's hand (D95)", async () => {
    await rememberDisciplines([{ key: 'textiles', name: 'textiles' }]);
    const hand = player('h');
    const stranger = player('s');
    const tariff = makeStuffAtPath(() => new Tariff(), '/platform/thing/Tariff/privacy-laundry');
    vi.spyOn(tariff, 'house').mockResolvedValue({ getOrganizationPath: () => '/stuff/idea/Business/laundry' } as never);
    vi.spyOn(hand, 'getActiveEmployments').mockReturnValue([{ organizationPath: '/stuff/idea/Business/laundry' }] as never);
    const asTariff = <T>(fn: () => T): T => ExecutionContextApi.run(null, tariff, 'probe', undefined, fn);
    await expect(asTariff(() => EmploymentApi.workingBand(hand, 'textiles'))).resolves.toBe('untrained');
    await expect(asTariff(() => EmploymentApi.workingBand(stranger, 'textiles'))).rejects.toThrow(
      /denied EmploymentApi\.workingBand/,
    );
  });

  it('the working band answers only the tariff and an organization', async () => {
    const applicant = player('a');
    await expect((async () => EmploymentApi.workingBand(applicant, 'mixology'))()).rejects.toThrow(
      /denied EmploymentApi\.workingBand/,
    );
  });
});
