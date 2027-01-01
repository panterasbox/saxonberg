/**
 * Profile and schedule fixtures — a maturation profile and a fraction
 * schedule are DOCUMENTS (load-on-use W4), so a suite that wants one
 * remembers the value in its catalogue at the path a vessel will cite. The
 * signature mirrors `makeStuffAtPath(factory, path)`, which is what these
 * fixtures used when the two were Ideas.
 */

import { readFileSync } from 'fs';
import YAML from 'yaml';
import { BulkableApi } from '../../../api/bulk';
import type MaturationProfile from '../MaturationProfile';
import type FractionSchedule from '../../fractionation/FractionSchedule';
import { documentFile } from '../../../../../scripts/pack-roots';

/** Remember the profile `factory` builds, at `path`; returns it. */
export function rememberProfile(factory: () => MaturationProfile, path: string): MaturationProfile {
  const p = factory();
  p.setPath(path);
  return BulkableApi.maturationProfiles().remember(path, p);
}

/** Remember the schedule `factory` builds, at `path`; returns it. */
export function rememberSchedule(factory: () => FractionSchedule, path: string): FractionSchedule {
  const s = factory();
  s.setPath(path);
  return BulkableApi.fractionSchedules().remember(path, s);
}

/** Forget every profile and schedule — a suite's clean slate. */
export function forgetProfiles(): void {
  BulkableApi.maturationProfiles().forget();
  BulkableApi.fractionSchedules().forget();
}

/**
 * ⭐ Remember a SHIPPED profile or schedule, read from its document file on
 * disk and parsed through its catalogue — so a suite proves the shipped
 * document, not a hand-written copy. `path` is the document's path
 * (`/trade/winemaking/maturation-profiles/mead`).
 */
export function rememberShipped<T extends MaturationProfile | FractionSchedule>(path: string): T {
  const data = (YAML.parse(readFileSync(documentFile(path), 'utf8')) ?? {}) as Record<string, unknown>;
  const cat = path.includes('/fraction-schedules/')
    ? BulkableApi.fractionSchedules()
    : BulkableApi.maturationProfiles();
  return (cat as unknown as { remember(p: string, v: T): T; parse(d: Record<string, unknown>, p: string): T })
    .remember(path, (cat as unknown as { parse(d: Record<string, unknown>, p: string): T }).parse(data, path));
}
