/**
 * Test-only: the shipped `joint` documents, kept in the joint cache as a
 * bill (or a rope) citing them would have loaded them — so a unit test that
 * has no store behind it reads the real joint figures by path.
 *
 * Lives under `__tests__/`, which the export-discipline lint exempts.
 */

import { readFileSync } from 'fs';
import YAML from 'yaml';
import { type JointDescriptor } from '../Joint';
import { CraftingApi } from '../../../api/crafting';
import { shippedDocuments } from '../../../../../scripts/pack-roots';

/** Remember every joint document any pack ships, by its path. Returns the paths. */
export function rememberShippedJoints(): string[] {
  const rows = shippedDocuments('joint');
  if (rows.length === 0) throw new Error('no pack ships a joint document');
  for (const { file, path } of rows) {
    const data = (YAML.parse(readFileSync(file, 'utf8')) ?? {}) as Record<string, unknown>;
    CraftingApi.joints().remember(path, CraftingApi.joints().parse(data, path));
  }
  return rows.map((d) => d.path);
}

/** Remember one joint built from `data` at `path` (a test's own joint). */
export function rememberJoint(path: string, data: Partial<JointDescriptor> & Record<string, unknown>): JointDescriptor {
  return CraftingApi.joints().remember(path, CraftingApi.joints().parse(data, path));
}
