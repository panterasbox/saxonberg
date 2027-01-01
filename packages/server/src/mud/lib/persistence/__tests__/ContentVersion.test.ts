/**
 * ContentVersion (cms D6) — a stored thing's fingerprint: twelve hex digits
 * of a sha256, key order ignored, nothing stored is `new`, and the stale
 * refusal carries the version now stored with the transcript's words.
 */

import '../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { CMS_ABSENT_VERSION } from '@saxonberg/types';
import { ContentVersion } from '../ContentVersion';

describe('ContentVersion', () => {
  it('is twelve hex digits of the sha256 of the bytes', () => {
    const v = new ContentVersion({ bytes: 'hello' }).toString();
    expect(v).toBe(createHash('sha256').update('hello').digest('hex').slice(0, 12));
  });

  it('a value is taken with its keys sorted, so key order does not move it', () => {
    const a = new ContentVersion({ value: { kind: 'msh', data: { b: 1, a: [{ y: 2, x: 1 }] } } }).toString();
    const b = new ContentVersion({ value: { data: { a: [{ x: 1, y: 2 }], b: 1 }, kind: 'msh' } }).toString();
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{12}$/);
    expect(new ContentVersion({ value: { kind: 'msh', data: { b: 2 } } }).toString()).not.toBe(a);
  });

  it('nothing stored is the absent version — the wire type\'s `new`', () => {
    expect(new ContentVersion(null).toString()).toBe(CMS_ABSENT_VERSION);
    expect(ContentVersion.ABSENT).toBe('new');
  });

  it('a writer who named this version, or none, is not stale', () => {
    const v = new ContentVersion({ bytes: 'x' });
    expect(v.staleFor(v.toString())).toBeNull();
    expect(v.staleFor(undefined)).toBeNull();
  });

  it('a writer who named another is refused stale-version, carrying the version now stored', () => {
    const v = new ContentVersion({ bytes: 'x' });
    const refused = v.staleFor('abcdefabcdef');
    expect(refused?.reason).toBe('stale-version');
    expect(refused?.facts).toEqual({ version: v.toString() });
    expect(refused?.message).toBe(`Not saved: changed since you read it (now version ${v}). Read it again.`);
    expect(new ContentVersion(null).staleFor('abcdefabcdef')?.facts).toEqual({ version: 'new' });
  });

  it('the refusal\'s own words are the stale-version row\'s line (the REST 409 says them unread)', () => {
    const row = parseYaml(
      readFileSync(fileURLToPath(new URL('../../../../../../content/platform/documents/reasons/cms/stale-version.reason.yaml', import.meta.url)), 'utf8'),
    ) as { says: string };
    const v = new ContentVersion({ bytes: 'x' });
    expect(v.staleFor('abcdefabcdef')?.message).toBe(row.says.replace('{{ version }}', v.toString()));
  });
});
