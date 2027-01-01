/** Stand the SHIPPED sensation rows up where a mouth reads them, with no document store behind them. */

import { readFileSync } from 'fs';
import YAML from 'yaml';
import { PerceptionApi } from '../../../api/perception';
import { documentFile, shippedDocuments } from '../../../../../scripts/pack-roots';

export function sensationPath(word: string): string {
  return `/base-library/sensations/${word}`;
}

/** A shipped row's data, by its word. */
export function shippedSensation(word: string): Record<string, unknown> {
  return YAML.parse(readFileSync(documentFile(sensationPath(word)), 'utf8')) as Record<string, unknown>;
}

export function installSensations(): void {
  const catalogue = PerceptionApi.sensations();
  for (const { path } of shippedDocuments('sensation')) {
    catalogue.remember(path, catalogue.parse(shippedSensation(path.split('/').pop()!), path));
  }
}
