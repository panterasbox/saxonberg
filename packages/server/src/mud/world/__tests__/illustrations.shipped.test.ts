/**
 * The shipped images (images plan W1): every `illustration` document a pack
 * ships parses — the installer's meaning check — and, read together, hangs
 * one image on each subject it depicts. A test of shipped content, so it
 * lives with the world's tests (lint:test-content).
 */

import '../../../test-bootstrap';
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { parse } from 'yaml';
import IllustrationCatalogue from '../../platform/idea/catalogue/IllustrationCatalogue';
import { StuffApi } from '../../api/stuff';
import { IllustrationApi } from '../../api/illustration';

const CONTENT = fileURLToPath(new URL('../../../../../content/', import.meta.url));

const images = (): IllustrationCatalogue =>
  StuffApi.singletonSync('/platform/idea/catalogue/IllustrationCatalogue', () => new IllustrationCatalogue());

/** Every file under a directory named `illustrations` in any pack's content, with the path it lands at. */
function shipped(): Array<{ file: string; path: string }> {
  const out: Array<{ file: string; path: string }> = [];
  const walk = (dir: string, inTree: boolean, root: string): void => {
    for (const name of readdirSync(dir)) {
      if (name === 'node_modules') continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full, inTree || name === 'illustrations', root);
      else if (inTree && name.endsWith('.yaml')) out.push({ file: full, path: '/' + full.slice(root.length).replace(/\.yaml$/, '') });
    }
  };
  for (const pack of readdirSync(CONTENT)) {
    const root = join(CONTENT, pack, 'content/');
    try {
      walk(root, false, root);
    } catch {
      // @quiet not silent: a pack directory with no content/ ships nothing.
    }
  }
  return out;
}

afterEach(() => images().forget());

describe('the shipped images', () => {
  it('every one parses, and each depicted subject has one image hung', () => {
    const files = shipped();
    expect(files.length).toBe(18);
    for (const { file, path } of files) {
      images().remember(path, images().parse(parse(readFileSync(file, 'utf8')) as Record<string, unknown>, path));
    }
    expect(IllustrationApi.hungKey('/world/lounge/place/bar')).toBe('location/bar.png');
    expect(IllustrationApi.hungKey('/stuff/idea/species/lambret')).toBe('species/lambret.png');
    expect(IllustrationApi.lineOf('species/sapiens.png')?.line).toBe('school of Art Deco · gpt-image-2.6, 2026');
    expect(IllustrationApi.lineOf('location/duncan-hall-lobby.png')?.line).toBe("school of children's storybook watercolor · gpt-image-1, 2026");
  });
});
