/**
 * check-acidity — ⭐ **a material tagged `acid` must author a pH below 7.**
 *
 * The tag is a word; `ph` is the number the world reads. A glazed face
 * leaches by the contents' acid attack, from their pH (ceramics M7; B109),
 * so an acid whose row authors none reads neutral (7), and a lead glaze
 * leaches nothing into it. Nothing says so anywhere. That is how vitriol
 * shipped (review R2-B4).
 *
 * The converse is NOT a rule: lemon juice and wine are acidic without being
 * "an acid", so a pH below 7 without the tag is legitimate.
 */

import { relative, resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { effectiveRows, inheritanceIndex } from './pack-roots';

const SERVER_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO_ROOT = resolve(SERVER_ROOT, '../..');

function main(): void {
  const failures: string[] = [];
  let acids = 0;
  // ⭐ Through the one reader (#213): a material that extends a kind
  // inherits the kind's tags and pH, so the raw file is not the row.
  for (const r of effectiveRows(inheritanceIndex(), {})) {
    if (r.pack === 'kernel' || !r.path.includes('/idea/material/')) continue;
    const data = r.data;
    if (!Array.isArray(data.tags) || !data.tags.includes('acid')) continue;
    acids += 1;
    const ph = data.ph;
    if (typeof ph !== 'number' || !(ph < 7)) {
      failures.push(
        `${relative(REPO_ROOT, r.file)}: tagged 'acid' but 'ph' is ` +
          `${JSON.stringify(ph)} — author its pH, below 7. Without it it ` +
          `reads neutral and a glazed face leaches nothing into it.`,
      );
    }
  }
  if (failures.length > 0) {
    console.error(`\ncheck-acidity: ${failures.length} problem(s)\n`);
    for (const f of failures) console.error(`  ✗ ${f}`);
    console.error('');
    process.exit(1);
  }
  console.log(`check-acidity: ${acids} acid row(s), each authoring a pH below 7`);
}

main();
