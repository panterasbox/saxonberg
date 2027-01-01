/**
 * The shipped images (images plan W1): every `illustration` document a pack
 * ships parses — the installer's meaning check — and, read together, hangs
 * one image on each subject it depicts. A test of shipped content, so it
 * lives with the world's tests (lint:test-content).
 */

import '../../../test-bootstrap';
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { parse } from 'yaml';
import IllustrationCatalogue from '../../platform/idea/catalogue/IllustrationCatalogue';
import { StuffApi } from '../../api/stuff';
import { IllustrationApi } from '../../api/illustration';
import { shippedDocuments } from '../../../../scripts/pack-roots';

const images = (): IllustrationCatalogue =>
  StuffApi.singletonSync('/platform/idea/catalogue/IllustrationCatalogue', () => new IllustrationCatalogue());

afterEach(() => images().forget());

describe('the shipped images', () => {
  it('every one parses, and each depicted subject has one image hung', () => {
    const files = shippedDocuments('illustration');
    expect(files.length).toBe(17);
    for (const { file, path } of files) {
      images().remember(path, images().parse(parse(readFileSync(file, 'utf8')) as Record<string, unknown>, path));
    }
    expect(IllustrationApi.hungKey('/world/lounge/place/bar')).toBe('location/bar.png');
    expect(IllustrationApi.hungKey('/nature/idea/species/lambret')).toBe('species/lambret.png');
    expect(IllustrationApi.lineOf('species/sapiens.png')?.line).toBe('school of Art Deco · gpt-image-2.6, 2026');
  });
});
