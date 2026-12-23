/**
 * ⭐ `lint:roster-stations` — **a rostered seat that fulfills names its
 * station** (#280).
 *
 * ## The defect
 *
 * The Terminus clerk's roster slot had no `station`. The roster tick fetches
 * a hand who is not loaded only when their on-shift slot names a station
 * (`EmploymentLogic.tickBusiness`, the `due?.station` branch), so once Tootie
 * was parked off shift and evicted, nothing brought her back to the ticket
 * office, and the window said *Nobody's selling tickets right now.* through
 * her whole shift. The suite and the wire drive both missed it; the browser
 * walk at /finalize caught it.
 *
 * ## What it counts
 *
 * Over every template row (through `extends:` — `effectiveRows`) whose data
 * carries `rosterSlots` and `positions`: each slot whose position (by
 * `positionKey`) has a non-empty `fulfills` and which states no `station`.
 * A seat that fulfills nothing (a bookkeeper, a head-bartender's paperwork)
 * is never fetched to a counter, so its slot is not counted.
 *
 * ⭐ Census, then ratchet (docs/lint-family.md): today's count is the ceiling.
 */

import { resolve } from "path";
import { pathToFileURL } from "url";
import { effectiveRows, inheritanceIndex, ratchet } from "./pack-roots";

/** The ratchet. Lower it when the census falls; never raise it. */
export const UNSTATIONED_SLOTS_CEILING = 11;

export interface UnstationedSlot {
  row: string;
  positionKey: string;
  assignee: string;
}

type Data = Record<string, unknown>;

/** Every fulfilling slot with no station on one row's (effective) data. */
export function unstationedSlots(rowPath: string, data: Data): UnstationedSlot[] {
  const slots = data.rosterSlots;
  const positions = data.positions;
  if (!Array.isArray(slots) || !Array.isArray(positions)) return [];
  const fulfilling = new Set<string>();
  for (const p of positions) {
    if (!p || typeof p !== "object") continue;
    const { key, fulfills } = p as Data;
    if (typeof key === "string" && Array.isArray(fulfills) && fulfills.length > 0) fulfilling.add(key);
  }
  const out: UnstationedSlot[] = [];
  for (const s of slots) {
    if (!s || typeof s !== "object") continue;
    const { positionKey, station, assignee } = s as Data;
    if (typeof positionKey !== "string" || !fulfilling.has(positionKey)) continue;
    if (typeof station === "string" && station.trim() !== "") continue;
    out.push({ row: rowPath, positionKey, assignee: typeof assignee === "string" ? assignee : "?" });
  }
  return out;
}

/** The live census over every shipped row. */
export function collectLiveFindings(): UnstationedSlot[] {
  const out: UnstationedSlot[] = [];
  for (const row of effectiveRows(inheritanceIndex())) {
    out.push(...unstationedSlots(row.path, (row.data ?? {}) as Data));
  }
  return out;
}

function main(): void {
  const all = collectLiveFindings();
  const ok = ratchet(
    "check-roster-stations",
    "rostered slots whose seat fulfills and which name no station",
    all.length,
    UNSTATIONED_SLOTS_CEILING,
    all.map((f) => `${f.row}: ${f.positionKey} (${f.assignee})`),
    "A seat that fulfills is served from somewhere: name the slot's `station`, or the roster tick\n" +
      "never fetches its hand back once they are evicted off shift, and the counter is unstaffed\n" +
      "through the whole shift (#280).",
  );
  if (!ok) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}
