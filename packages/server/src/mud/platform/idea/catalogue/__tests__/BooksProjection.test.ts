/**
 * BooksProjection — Fund's month rule (front-page D24), read through
 * `AppApi.books`: the last complete calendar month (UTC); booked → its
 * booked expenses; else the estimate, marked `estimated`; else null. And
 * the read's edges: no export → null and one diagnostic; read once.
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
  it('⭐ in January, December is the last complete month: unbooked → its estimate, marked estimated, with that month\'s support', () => {
    vi.spyOn(SourceTreeApi, 'readJsonResource').mockReturnValue(EXPORT as never);
    expect(AppApi.books(at('2027-01-15T12:00:00Z'))).toEqual({
      month: '2026-12', costsCents: 24400, supportCents: 500, estimated: true,
    });
  });

  it('booked → the booked expenses, and `estimated` goes', () => {
    vi.spyOn(SourceTreeApi, 'readJsonResource').mockReturnValue(EXPORT as never);
    expect(AppApi.books(at('2027-02-01T00:00:00Z'))).toEqual({
      month: '2027-01', costsCents: 23100, supportCents: 1500, estimated: false,
    });
  });

  it('the month turns at UTC midnight: the last instant of January still reads December', () => {
    vi.spyOn(SourceTreeApi, 'readJsonResource').mockReturnValue(EXPORT as never);
    expect(AppApi.books(at('2027-01-31T23:59:59.999Z'))?.month).toBe('2026-12');
    expect(AppApi.books(at('2027-02-01T00:00:00.000Z'))?.month).toBe('2027-01');
  });

  it('neither an estimate nor a booking for the last month → null (the row is absent), not the month\'s loose costs', () => {
    vi.spyOn(SourceTreeApi, 'readJsonResource').mockReturnValue(EXPORT as never);
    expect(AppApi.books(at('2026-12-10T00:00:00Z'))).toBeNull(); // November: costs, no estimate, unbooked
    expect(AppApi.books(at('2026-10-10T00:00:00Z'))).toBeNull(); // September: not in the books
    expect(AppApi.books(at('2027-03-10T00:00:00Z'))).toBeNull(); // February: not yet in the books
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
    expect(AppApi.books(at('2027-01-15T00:00:00Z'))).toBeNull();
    expect(AppApi.books(at('2027-02-15T00:00:00Z'))?.estimated).toBe(false);
    await vi.waitFor(() => expect(said).toHaveBeenCalledTimes(1));
  });

  it('the shipped export answers December 2026 as estimated', () => {
    expect(AppApi.books(at('2027-01-05T00:00:00Z'))).toEqual({
      month: '2026-12', costsCents: 24400, supportCents: 0, estimated: true,
    });
  });
});
