/** Stand the SHIPPED sensation rows up where a mouth reads them, with no document store behind them. */

import { readdirSync, readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { PerceptionApi } from '../../../api/perception';

const DIR = fileURLToPath(new URL('../../../../../../content/base-library/content/sensations/', import.meta.url));

export function sensationPath(word: string): string {
  return `/base-library/sensations/${word}`;
}

/** A shipped row's data, by its word. */
export function shippedSensation(word: string): Record<string, unknown> {
  return YAML.parse(readFileSync(`${DIR}${word}.yaml`, 'utf8')) as Record<string, unknown>;
}

export function installSensations(): void {
  const catalogue = PerceptionApi.sensations();
  for (const file of readdirSync(DIR)) {
    const word = file.replace(/\.yaml$/, '');
    catalogue.remember(sensationPath(word), catalogue.parse(shippedSensation(word), sensationPath(word)));
  }
}
