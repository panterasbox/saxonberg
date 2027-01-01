// @vitest-environment node
/**
 * The sounds' manifest (broadcast D12): every shipped sound is a media asset
 * with its license and source recorded, and none is film audio. Every file
 * in `public/media/sound/` is listed in `SOURCES.yaml`, every listed file
 * exists, every hash matches the bytes, and every license is CC0 — a
 * third-party CC0 asset, or an original made in this repo.
 */

import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const DIR = fileURLToPath(new URL('../../public/media/sound/', import.meta.url));
const LICENSES = ['CC0-1.0', 'CC0-1.0 (original, this repo)'];

interface Entry {
  license?: string;
  author?: string;
  source?: string;
  sha256?: string;
}

/**
 * The manifest's one shape, read line by line (Rodney carries no YAML
 * parser): `files:`, then a two-space key per file, four-space scalar
 * fields, and `source:` possibly a `|` block.
 */
function readManifest(text: string): Map<string, Entry> {
  const files = new Map<string, Entry>();
  let current: Entry | null = null;
  let inBlock = false;
  for (const line of text.split('\n')) {
    const file = /^ {2}([A-Za-z0-9._-]+):\s*$/.exec(line);
    if (file) {
      current = {};
      files.set(file[1]!, current);
      inBlock = false;
      continue;
    }
    const field = /^ {4}([a-z0-9]+):\s?(.*)$/.exec(line);
    if (field && current) {
      const [, key, raw] = field;
      const value = raw!.replace(/\s+#.*$/, '').trim();
      inBlock = value === '|';
      (current as Record<string, string>)[key!] = inBlock ? '' : value.replace(/^["']|["']$/g, '');
      continue;
    }
    if (inBlock && current && /^ {6}/.test(line)) current.source = `${current.source ?? ''}${line.trim()}\n`;
  }
  return files;
}

describe('the sounds manifest', () => {
  const manifest = readManifest(readFileSync(join(DIR, 'SOURCES.yaml'), 'utf8'));
  const oggs = readdirSync(DIR).filter((f) => f.endsWith('.ogg')).sort();

  it('lists every shipped sound, and every listed sound ships', () => {
    expect(oggs.length).toBeGreaterThan(0);
    expect([...manifest.keys()].sort()).toEqual(oggs);
  });

  it.each(oggs)('%s — its hash matches, its license is CC0, its source and author are recorded', (file) => {
    const entry = manifest.get(file)!;
    const hash = createHash('sha256').update(readFileSync(join(DIR, file))).digest('hex');
    expect(entry.sha256).toBe(hash);
    expect(LICENSES).toContain(entry.license);
    expect(entry.source?.trim().length ?? 0).toBeGreaterThan(0);
    expect(entry.author?.trim().length ?? 0).toBeGreaterThan(0);
  });

  it('every sound an alert preset names ships', () => {
    const presets = fileURLToPath(new URL('../../../content/platform/documents/alert-presets/', import.meta.url));
    const rows = readdirSync(presets).filter((f) => f.endsWith('.alert-preset.yaml'));
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      for (const m of readFileSync(join(presets, row), 'utf8').matchAll(/^\s+(?:sound|each):\s*(\S+)/gm)) {
        expect(oggs, `${row} names ${m[1]}`).toContain(m[1]!.replace(/^sound\//, ''));
      }
    }
  });
});
