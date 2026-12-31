/**
 * Subject — the value a `subject` document's data reads into (the floor
 * build, D18–D23), and `SubjectCatalogue.parse`, the one reader that makes
 * it (the installer and every save check a subject's meaning through it).
 *
 * Covers: the path is the identity (leaf, parent folder); surfaces in
 * vocabulary order and the board a word names (open first, the asked-for
 * organizer); the chat's anonymity; `children` and `closed`; every change
 * is a new value (`withSurface`, `withChildren`, `withClosed`) and
 * `toData` round-trips through `parse`; `parse` refuses a malformed one.
 */

import "../../../../test-bootstrap";
import { describe, it, expect } from 'vitest';
import Subject from '../Subject';
import SubjectCatalogue from '../../../platform/idea/catalogue/SubjectCatalogue';
import { makeStuff } from '../../security/__tests__/test-setup';

const parse = (data: Record<string, unknown>, path = '/home/wren/stargazers'): Subject =>
  makeStuff(() => new SubjectCatalogue()).parse(data, path);

describe('Subject — a place to talk, kept at a path', () => {
  it('is named by its path, its leaf and its folder', () => {
    const s = parse({ title: 'Stargazers', surfaces: {} });
    expect(s.getPath()).toBe('/home/wren/stargazers');
    expect(s.getLeaf()).toBe('stargazers');
    expect(s.getParentPath()).toBe('/home/wren');
    expect(s.getTitle()).toBe('Stargazers');
    expect(s.getDescription()).toBe('');
  });

  it('lists its lit surfaces in vocabulary order', () => {
    const s = parse({ title: 't', surfaces: { 'open-chat': {}, 'open-forum': {}, 'ordered-forum': {} } });
    expect(s.getSurfaces()).toEqual(['ordered-forum', 'open-forum', 'open-chat']);
    expect(s.hasChat()).toBe(true);
    expect(s.hasSurface('ordered-chat')).toBe(false);
  });

  it('names its board: the open forum first, else the ordered one, or the one asked for', () => {
    const both = parse({ title: 't', surfaces: { 'open-forum': {}, 'ordered-forum': {} } });
    expect(both.boardOrganizer()).toBe('open');
    expect(both.boardOrganizer('ordered')).toBe('ordered');
    const ordered = parse({ title: 't', surfaces: { 'ordered-forum': {} } });
    expect(ordered.boardOrganizer()).toBe('ordered');
    expect(ordered.boardOrganizer('open')).toBeNull();
    expect(parse({ title: 't', surfaces: { 'open-chat': {} } }).boardOrganizer()).toBeNull();
  });

  it("its chat permits anonymity unless its holder forbade it", () => {
    expect(parse({ title: 't', surfaces: { 'open-chat': {} } }).permitsAnonymity()).toBe(true);
    const forbidden = parse({ title: 't', surfaces: { 'open-chat': { anonymity: 'forbidden' } } });
    expect(forbidden.permitsAnonymity()).toBe(false);
    expect(forbidden.getAnonymity()).toBe('forbidden');
  });

  it("children are anyone's by default, closed only when closed, a bill's marked", () => {
    const s = parse({ title: 't', surfaces: {} });
    expect(s.getChildren()).toBe('anyone');
    expect(s.isClosed()).toBe(false);
    expect(s.continuesAt()).toBeNull();
    expect(s.isWipedWithAccounts()).toBe(false);
    const kept = parse({ title: 't', surfaces: {}, children: 'holder', closed: { continuesAt: '/test/x' }, wipedWithAccounts: true });
    expect(kept.getChildren()).toBe('holder');
    expect(kept.isClosed()).toBe(true);
    expect(kept.continuesAt()).toBe('/test/x');
    expect(kept.isWipedWithAccounts()).toBe(true);
  });

  it('every change is a new subject, and its data reads back the same', () => {
    const s = parse({ title: 't', surfaces: {} });
    const lit = s.withSurface('open-chat', { anonymity: 'forbidden' });
    expect(s.hasChat()).toBe(false);
    expect(lit.permitsAnonymity()).toBe(false);
    // Lighting it again keeps its settings.
    expect(lit.withSurface('open-chat').permitsAnonymity()).toBe(false);
    const changed = lit.withChildren('holder').withClosed('/test/next');
    const back = parse(changed.toData(), changed.getPath());
    expect(back.getChildren()).toBe('holder');
    expect(back.continuesAt()).toBe('/test/next');
    expect(back.getSurfaces()).toEqual(['open-chat']);
    expect(back.withChildren('anyone').toData().children).toBeUndefined();
    expect(s.withClosed(null).toData().closed).toEqual({});
  });
});

describe('SubjectCatalogue.parse refuses a malformed subject', () => {
  it.each([
    ['no title', { surfaces: {} }],
    ['surfaces not a map', { title: 't', surfaces: [] }],
    ['an unknown surface', { title: 't', surfaces: { 'free-chat': {} } }],
    ['a bad anonymity', { title: 't', surfaces: { 'open-chat': { anonymity: 'sometimes' } } }],
    ['children other than holder or grant', { title: 't', surfaces: {}, children: 'anyone' }],
    ['flairs not a list of words', { title: 't', surfaces: {}, flairs: ['ok', ''] }],
    ['closed not a map', { title: 't', surfaces: {}, closed: true }],
  ])('%s', (_why, data) => {
    expect(() => parse(data as Record<string, unknown>)).toThrow(/subject \/home\/wren\/stargazers/);
  });
});

describe('a commons and its flairs (forums W4)', () => {
  it('reads `children: grant` and a flair list, deduped, round-tripping', () => {
    const s = parse({ title: 'forum', surfaces: {}, children: 'grant', flairs: ['proposal', 'news', 'proposal'] });
    expect(s.getChildren()).toBe('grant');
    expect(s.flairs()).toEqual(['proposal', 'news']);
    expect(s.hasFlair('news')).toBe(true);
    expect(s.hasFlair('rumor')).toBe(false);
    const fewer = s.withFlairs(['proposal']);
    expect(parse(fewer.toData(), fewer.getPath()).flairs()).toEqual(['proposal']);
    expect(s.withFlairs([]).toData().flairs).toBeUndefined();
    expect(s.withChildren('anyone').getChildren()).toBe('anyone');
  });

  it('⭐ a chat only its holder posts on is read-only; any other, and a board beside it, is not', () => {
    const with_ = (posting?: 'open' | 'holder'): Subject =>
      new Subject('/x/feed', { title: 'feed', surfaces: { 'open-forum': {}, 'open-chat': posting ? { posting } : {} } });
    expect(with_('holder').isReadOnly()).toBe(true);
    expect(with_('open').isReadOnly()).toBe(false);
    expect(with_().isReadOnly()).toBe(false);
    // Its other settings leave it as it was.
    expect(with_('holder').withSurface('open-chat', { anonymity: 'forbidden' }).isReadOnly()).toBe(true);
  });
});
