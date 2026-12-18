/**
 * The office rows (archive plan D50): an office is a row that cites the law
 * creating it; a malformed row is refused at parse — the installer's check —
 * and a key that is not a slug never becomes a path.
 */

import '../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import OfficeCatalogue from '../idea/catalogue/OfficeCatalogue';
import { StuffApi } from '../../api/stuff';

const catalogue = (): OfficeCatalogue =>
  StuffApi.singletonSync('/platform/idea/catalogue/OfficeCatalogue', () => new OfficeCatalogue());

const ROW = { name: 'Archivist', branch: 'executive', origin: 'statute', appointedBy: 'prime-minister', createdBy: 'constitution/VI.5' };

describe('an office row', () => {
  it('parses into an Office keyed by its leaf, citing its law', () => {
    const o = catalogue().parse(ROW, '/compact/offices/archivist');
    expect(o.getKey()).toBe('archivist');
    expect(o.getAppointedBy()).toEqual(['prime-minister']);
    expect(o.getCreatedBy()).toBe('constitution/VI.5');
    expect(catalogue().parse({ ...ROW, appointedBy: undefined }, '/compact/offices/x').isElected()).toBe(true);
    // A list: any one of them seats it (the Sergeant at Arms — standing R-G1).
    const both = catalogue().parse({ ...ROW, appointedBy: ['speaker-labor-house', 'speaker-capital-house'] }, '/compact/offices/x');
    expect(both.getAppointedBy()).toEqual(['speaker-labor-house', 'speaker-capital-house']);
    expect(both.isElected()).toBe(false);
  });

  it('refuses a malformed row', () => {
    const at = '/compact/offices/bad';
    expect(() => catalogue().parse({ ...ROW, branch: 'judiciary' }, at)).toThrow(/branch 'judiciary'/);
    expect(() => catalogue().parse({ ...ROW, origin: 'decree' }, at)).toThrow(/origin 'decree'/);
    expect(() => catalogue().parse({ ...ROW, appointedBy: '' }, at)).toThrow(/appointedBy/);
    expect(() => catalogue().parse({ ...ROW, appointedBy: [] }, at)).toThrow(/appointedBy/);
    expect(() => catalogue().parse({ ...ROW, appointedBy: ['prime-minister', 'Not A Key'] }, at)).toThrow(/appointedBy/);
    expect(() => catalogue().parse({ ...ROW, createdBy: 'the founder' }, at)).toThrow(/createdBy must cite/);
    expect(() => catalogue().parse({ ...ROW, name: ' ' }, at)).toThrow(/no name/);
  });

  it('a key that is not a slug is no office, never a path', () => {
    expect(OfficeCatalogue.pathOf('../law/constitution')).toBeNull();
    expect(OfficeCatalogue.pathOf('archivist')).toBe('/compact/offices/archivist');
  });
});
