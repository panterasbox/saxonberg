/**
 * BooksProjection — Fund's month rule (front-page D24, the owner's ruling of
 * 2026-12-24), read through `AppApi.books`: until any month is booked, the
 * CURRENT month's estimate, marked `estimated`; once one is, the latest
 * booked month up to now, its booked expenses; else null. And the read's
 * edges: no export → null and one diagnostic; read once.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { AppApi } from '../../../../api/app';
import { StuffApi } from '../../../../api/stuff';
import { SourceTreeApi } from '../../../../api/source-tree';
import { DiagnosticApi } from '../../../../api/diagnostics';

const at = (iso: string): number => Date.parse(iso);

const EXPORT = {
  _generated: 'GENERATED FILE — DO NOT EDIT.',
  months: {
    '2026-11': { costsCents: 1200, supportCents: 0, estimateCents: null, booked: false },
    '2026-12': { costsCents: 2310, supportCents: 500, estimateCents: 24400, booked: false },
    '2027-01': { costsCents: 23100, supportCents: 1500, estimateCents: 24400, booked: true },
  },
};

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('AppApi.books — the month rule (D24)', () => {
  const UNBOOKED = {
    months: {
      '2026-11': { costsCents: 1200, supportCents: 0, estimateCents: null, booked: false },
      '2026-12': { costsCents: 2310, supportCents: 500, estimateCents: 24400, booked: false },
    },
  };

  it('⭐ nothing booked: the CURRENT month\'s estimate, marked estimated, with that month\'s support', () => {
    vi.spyOn(SourceTreeApi, 'readJsonResource').mockReturnValue(UNBOOKED as never);
    expect(AppApi.books(at('2026-12-24T12:00:00Z'))).toEqual({
      month: '2026-12', costsCents: 24400, supportCents: 500, estimated: true,
    });
  });

  it('⭐ once a month is booked, the latest booked month — not the current month\'s estimate', () => {
    vi.spyOn(SourceTreeApi, 'readJsonResource').mockReturnValue(EXPORT as never);
    // January is booked; in February (estimate or not) Fund still shows January.
    expect(AppApi.books(at('2027-02-10T00:00:00Z'))).toEqual({
      month: '2027-01', costsCents: 23100, supportCents: 1500, estimated: false,
    });
    // In January itself the booked January shows, not December's estimate.
    expect(AppApi.books(at('2027-01-31T12:00:00Z'))?.month).toBe('2027-01');
  });

  it('a booked month after now is not read: before January, December\'s estimate shows', () => {
    vi.spyOn(SourceTreeApi, 'readJsonResource').mockReturnValue(EXPORT as never);
    expect(AppApi.books(at('2026-12-31T23:59:59.999Z'))).toEqual({
      month: '2026-12', costsCents: 24400, supportCents: 500, estimated: true,
    });
    expect(AppApi.books(at('2027-01-01T00:00:00.000Z'))?.month).toBe('2027-01');
  });

  it('nothing booked and no estimate for the current month → null (the row is absent), not the month\'s loose costs', () => {
    vi.spyOn(SourceTreeApi, 'readJsonResource').mockReturnValue(UNBOOKED as never);
    expect(AppApi.books(at('2026-11-10T00:00:00Z'))).toBeNull(); // November: costs, no estimate, unbooked
    expect(AppApi.books(at('2026-10-10T00:00:00Z'))).toBeNull(); // October: not in the books
    expect(AppApi.books(at('2027-01-10T00:00:00Z'))).toBeNull(); // January: not yet in the books
  });

  it('⚠ no export: null, and one diagnostic where an author reads; the file is read once', async () => {
    const read = vi.spyOn(SourceTreeApi, 'readJsonResource').mockImplementation(() => {
      throw new Error('ENOENT');
    });
    const said = vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined);
    expect(AppApi.books(at('2027-01-15T00:00:00Z'))).toBeNull();
    expect(AppApi.books(at('2027-02-15T00:00:00Z'))).toBeNull();
    expect(read).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(said).toHaveBeenCalledTimes(1));
    expect(said.mock.calls[0]![0]).toMatchObject({ path: '/platform/idea/catalogue/BooksProjection', severity: 'warning' });
  });

  it('a malformed month is not read and is told; the others still answer', async () => {
    vi.spyOn(SourceTreeApi, 'readJsonResource').mockReturnValue({
      months: { ...EXPORT.months, '2026-12': { costsCents: '24400', supportCents: 0, estimateCents: null, booked: false } },
    } as never);
    const said = vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined);
    expect(AppApi.books(at('2026-12-15T00:00:00Z'))).toBeNull();
    expect(AppApi.books(at('2027-02-15T00:00:00Z'))?.estimated).toBe(false);
    await vi.waitFor(() => expect(said).toHaveBeenCalledTimes(1));
  });

  it('the shipped export answers December 2026 as estimated, in December', () => {
    expect(AppApi.books(at('2026-12-24T00:00:00Z'))).toEqual({
      month: '2026-12', costsCents: 24400, supportCents: 0, estimated: true,
    });
  });
});
