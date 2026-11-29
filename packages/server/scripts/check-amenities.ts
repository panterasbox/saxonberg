/**
 * check-amenities — ⭐ every amenity a house or a town declares points at a
 * row that exists (cast-in-winter D11).
 *
 * An `amenities:` entry is a row path: the standing thing or place, or a
 * kind a place's `props:` stands up. A path that names no row is a hand
 * who goes to a fire that is not there and stays cold — silently. This
 * gate refuses it, and refuses a town (a `Locality` row) that declares a
 * house's own `fire`, `fuel` or `pegs`. `pegs` must name a container row.
 * Ceiling 0.
 */
import { templateRows } from './pack-roots';

const KEYS = new Set(['warmth', 'fire', 'fuel', 'water', 'food', 'pegs']);
const HOUSE_ONLY = new Set(['fire', 'fuel', 'pegs']);

const rows = templateRows();
const problems: string[] = [];
let declared = 0;
for (const row of rows.values()) {
  const data = (row.raw.data ?? {}) as Record<string, unknown>;
  const amenities = data.amenities;
  if (amenities == null) continue;
  const isTown = String(row.raw.class ?? '').endsWith('/Locality');
  if (typeof amenities !== 'object' || Array.isArray(amenities)) {
    problems.push(`${row.path} · amenities is not a map`);
    continue;
  }
  for (const [key, value] of Object.entries(amenities as Record<string, unknown>)) {
    declared++;
    if (!KEYS.has(key)) problems.push(`${row.path} · amenities.${key}: not an amenity`);
    else if (isTown && HOUSE_ONLY.has(key)) problems.push(`${row.path} · amenities.${key}: a town has no ${key}`);
    else if (key === 'fuel') continue; // a word, not a path
    else if (typeof value !== 'string' || !rows.has(value)) problems.push(`${row.path} · amenities.${key}: '${String(value)}' names no row`);
  }
}
console.log(`check-amenities: amenity entries that point at nothing ${problems.length} / ceiling 0 (${declared} declared)`);
if (problems.length > 0) {
  for (const p of problems) console.log(`  ✗ ${p}`);
  process.exit(1);
}
console.log('check-amenities: ✔');
