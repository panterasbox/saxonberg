/**
 * Test fixture: remember every shipped operation row in the catalogue, as
 * a world's installer would — so a unit test that reaches an act's row
 * (`suture`, `set`, `dress`, …) reads the real document without a store.
 */
import { readFileSync } from 'fs';
import YAML from 'yaml';
import { shippedDocuments } from '@saxonberg/server/pack-roots';
import { ConditionApi } from '@saxonberg/server/mud/api/condition';

export function rememberOperationRows(): void {
  const ops = ConditionApi.operations();
  const shipped = shippedDocuments('operation').filter((d) => d.pack === 'trade-medicine');
  if (shipped.length === 0) throw new Error('trade-medicine ships no operation');
  for (const { file, path } of shipped) {
    ops.remember(path, ops.parse(YAML.parse(readFileSync(file, 'utf8')) as Record<string, unknown>, path));
  }
}
