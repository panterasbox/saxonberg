/**
 * ⭐ Stand every SHIPPED body-module document in the catalogue's memory
 * (organism-biology W1) — for a test that hydrates a real body plan from
 * disk (a plan is a list of modules; without them it cannot build its
 * body). The documents are read straight from the packs, at the paths a
 * pack installs them under.
 */
import { readFileSync } from 'fs';
import YAML from 'yaml';
import { BodyModule } from '../BodyModule';
import { SpeciesApi } from '../../../api/species';
import { shippedDocuments } from '../../../../../scripts/pack-roots';

export function standShippedModules(): void {
  const rows = shippedDocuments('body-module');
  if (rows.length === 0) throw new Error('no pack ships a body module');
  for (const { file, path } of rows) {
    SpeciesApi.modules().remember(path, new BodyModule(path, YAML.parse(readFileSync(file, 'utf8')) ?? {}));
  }
}
