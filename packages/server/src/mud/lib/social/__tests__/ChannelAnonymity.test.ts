/**
 * Chat anonymity — a subject's chat setting, and the four rows of its table.
 *
 * ⭐⭐ **Disguise is perceptual; anonymity is declarative.** A disguise works
 * because somebody is **looking at you**. A channel is not looking — it is
 * reading what you typed. So:
 *
 * | channel | post | shows |
 * |---|---|---|
 * | `forbidden` | plain | the NAME, for everyone, hood or no hood |
 * | `forbidden` | `--anon` | named, and told so |
 * | `permitted` | plain | today's concise identity, byte-identical |
 * | `permitted` | `--anon` | a short handle, no `stuff-id`, no speaker ref |
 *
 * ⭐ A channel is a subject with its chat lit (the floor build, D21), so the
 * setting is the subject's `open-chat` surface's `anonymity`. The default is
 * `permitted`, because that is what every channel did before the field
 * existed.
 */

import '../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import Subject from '../../forum/Subject';
import SubjectCatalogue from '../../../platform/idea/catalogue/SubjectCatalogue';
import { makeStuff } from '../../security/__tests__/test-setup';

const catalogue = (): SubjectCatalogue => makeStuff(() => new SubjectCatalogue());

const PATH = '/home/p1/gossip';

describe('the default reproduces today exactly', () => {
  it('a freshly lit chat permits anonymity', () => {
    const s = new Subject(PATH, { title: 'gossip', surfaces: { 'open-chat': {} } });
    expect(s.getAnonymity()).toBe('permitted');
    expect(s.permitsAnonymity()).toBe(true);
  });

  it('⚠ a document without the setting reads the default', () => {
    const s = catalogue().parse({ title: 'gossip', surfaces: { 'open-chat': {} } }, PATH);
    expect(s.permitsAnonymity()).toBe(true);
  });
});

describe('forbidding it', () => {
  it('refuses anonymity', () => {
    const s = new Subject(PATH, { title: 'gossip', surfaces: { 'open-chat': {} } }).withSurface('open-chat', {
      anonymity: 'forbidden',
    });
    expect(s.permitsAnonymity()).toBe(false);
  });

  it('is the document’s data, so it survives a reload', () => {
    const forbidden = new Subject(PATH, { title: 'gossip', surfaces: { 'open-chat': { anonymity: 'forbidden' } } });
    const reread = catalogue().parse(forbidden.toData(), PATH);
    expect(reread.permitsAnonymity()).toBe(false);
  });

  it('refuses a setting that is neither', () => {
    expect(() =>
      catalogue().parse({ title: 'gossip', surfaces: { 'open-chat': { anonymity: 'maybe' } } }, PATH),
    ).toThrow(/permitted or forbidden/);
  });
});
