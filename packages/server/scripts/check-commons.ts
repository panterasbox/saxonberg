/**
 * check-commons — ⭐ every place and fixture a town lists as public names a
 * row that exists (cast-in-winter D11).
 *
 * A town's `commons:` is the one declaration of what a hand may use there
 * without working or living in it (a house's premises and a home answer
 * by what stands in them; nothing is declared for those). A path that names
 * no row is a hand who goes to a pump that is not there and stays thirsty —
 * silently. And every seat's `pegs:` names a row. Ceiling 0.
 */
import { effectiveRow, inheritanceIndex, templateRows } from './pack-roots';

const rows = templateRows();
const idx = inheritanceIndex();
const problems: string[] = [];
let declared = 0;
for (const row of rows.values()) {
  const data = (row.raw.data ?? {}) as Record<string, unknown>;
  if (data.commons != null) {
    // The EFFECTIVE class: a town may extend a kind (alpha-places' grid-lit locality).
    if (!String(effectiveRow(row.path, idx.rows).class ?? '').endsWith('/Locality')) problems.push(`${row.path} · commons: only a town (Locality) says what is public`);
    if (!Array.isArray(data.commons)) problems.push(`${row.path} · commons is not a list`);
    else
      for (const p of data.commons) {
        declared++;
        if (typeof p !== 'string' || !rows.has(p)) problems.push(`${row.path} · commons: '${String(p)}' names no row`);
      }
  }
  for (const pos of Array.isArray(data.positions) ? (data.positions as Array<Record<string, unknown>>) : []) {
    if (pos?.pegs == null) continue;
    declared++;
    if (typeof pos.pegs !== 'string' || !rows.has(pos.pegs)) problems.push(`${row.path} · positions.${String(pos.key)}.pegs: '${String(pos.pegs)}' names no row`);
  }
}
console.log(`check-commons: public places and seat pegs that point at nothing ${problems.length} / ceiling 0 (${declared} declared)`);
if (problems.length > 0) {
  for (const p of problems) console.log(`  ✗ ${p}`);
  process.exit(1);
}
console.log('check-commons: ✔');
