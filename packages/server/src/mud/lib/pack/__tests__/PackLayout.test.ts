import { describe, it, expect } from 'vitest';
import { PackLayout, type PackTree } from '../PackLayout';

const KINDS = new Set(['recipe', 'reason', 'msh', 'command-view', 'topic', 'emote', 'kind', 'wiki', 'settings', 'body', 'subject']);
const pack = new PackLayout('/trade/hospitality');

describe('PackLayout: a file to its address, and back', () => {
  const cases: Array<[string, PackTree, string, string?]> = [
    ['content/thing/back-bar.yaml', 'content', '/trade/hospitality/thing/back-bar'],
    ['content.yaml', 'content', '/trade/hospitality'],
    ['elsewhere/stuff/content/idea/species/carp.yaml', 'content', '/stuff/idea/species/carp'],
    ['elsewhere/home/content.yaml', 'content', '/home'],
    ['elsewhere/trade/content.yaml', 'content', '/trade'],
    ['elsewhere/trade/content/glass/thing/cup.yaml', 'content', '/trade/glass/thing/cup'],
    ['documents/recipes/martini.recipe.yaml', 'documents', '/trade/hospitality/recipes/martini', 'recipe'],
    ['documents/desserts/summer/tart.recipe.yaml', 'documents', '/trade/hospitality/desserts/summer/tart', 'recipe'],
    ['documents/tart.recipe.yaml', 'documents', '/trade/hospitality/tart', 'recipe'],
    ['documents/msh/last-call.msh.yaml', 'documents', '/trade/hospitality/msh/last-call', 'msh'],
    ['documents/cmd/crafting/mix.command-view.yaml', 'documents', '/trade/hospitality/cmd/crafting/mix', 'command-view'],
    // A name with dots is whole, even when a part of it is some other kind's word.
    ['documents/topics/act/act.emote.topic.yaml', 'documents', '/trade/hospitality/topics/act/act.emote', 'topic'],
    ['elsewhere/wiki/documents/guide/scrolls.wiki.yaml', 'documents', '/wiki/guide/scrolls', 'wiki'],
    ['elsewhere/compact/documents/legislature.body.yaml', 'documents', '/compact/legislature', 'body'],
    ['elsewhere/forum/documents.subject.yaml', 'documents', '/forum', 'subject'],
    ['documents.subject.yaml', 'documents', '/trade/hospitality', 'subject'],
    ['source/idea/cmd/crafting/MixController.ts', 'source', '/trade/hospitality/idea/cmd/crafting/MixController'],
  ];
  it.each(cases)('%s', (file, tree, address, kind) => {
    const place = pack.read(file, KINDS)!;
    expect([place.tree, place.address, place.kind]).toEqual([tree, address, kind]);
    expect(place.offGround).toBe(file.startsWith('elsewhere/'));
    expect(pack.fileOf(tree, address, kind)).toBe(file);
  });

  it('a dotted row name is whole when no part of it is a kind', () => {
    expect(pack.read('content/thing/no.2.yaml', KINDS)!.address).toBe('/trade/hospitality/thing/no.2');
  });

  it('what sits beside the trees is no address', () => {
    for (const f of ['pack.yaml', 'README.md', 'quantity-tags.yaml', 'readme/terminus.md', '__tests__/a.test.ts', 'wire/a.ts']) {
      expect(pack.read(f, KINDS), f).toBeNull();
    }
  });
});

describe('PackLayout: the other ground a manifest names', () => {
  const stands = new PackLayout('/world/saxonberg', { wiki: '/wiki', address: '/address/saxonberg', forum: '/forum', laws: '/wiki/laws' });
  const cases: Array<[string, PackTree, string, string?]> = [
    ['documents/wiki/guide/scrolls.wiki.yaml', 'documents', '/wiki/guide/scrolls', 'wiki'],
    ['content/address.yaml', 'content', '/address/saxonberg'],
    ['content/address/b-street.yaml', 'content', '/address/saxonberg/b-street'],
    ['documents/forum.subject.yaml', 'documents', '/forum', 'subject'],
    ['documents/laws/x.wiki.yaml', 'documents', '/wiki/laws/x', 'wiki'], // the nearest ground
    ['content/thing/address.yaml', 'content', '/world/saxonberg/thing/address'], // only the first folder
    ['elsewhere/address/content/market-street.yaml', 'content', '/address/market-street'],
  ];
  it.each(cases)('%s', (file, tree, address, kind) => {
    const place = stands.read(file, KINDS)!;
    expect([place.tree, place.address, place.kind]).toEqual([tree, address, kind]);
    expect(stands.fileOf(tree, address, kind)).toBe(file);
  });

  it('code is on the pack\'s own ground whatever its folder is called', () => {
    expect(stands.read('source/wiki/Page.ts', KINDS)!.address).toBe('/world/saxonberg/wiki/Page');
  });

  it('what is on stated ground is not elsewhere, and a stated name cannot mean two things', () => {
    expect(() => stands.read('elsewhere/wiki/documents/guide/scrolls.wiki.yaml', KINDS)).toThrow('It goes in documents/wiki/guide/scrolls.wiki.yaml.');
    expect(() => stands.fileOf('content', '/world/saxonberg/wiki/x')).toThrow(`a folder 'wiki' means /wiki`);
  });

  it.each([
    [{ wiki: 'wiki' }, 'is an absolute path'],
    [{ 'a/b': '/wiki' }, `is not a folder's name`],
    [{ own: '/world/saxonberg/thing' }, `is on the pack's own ground`],
    [{ a: '/wiki', b: '/wiki' }, 'two folders name one address'],
  ])('%j is refused', (grounds, says) => {
    expect(() => new PackLayout('/world/saxonberg', grounds as Record<string, string>)).toThrow(says);
  });
});

describe('PackLayout: what is wrong is refused, by name', () => {
  it.each([
    ['src/thing/BackBar.ts', `'src/' is not one of content/, documents/, source/ or elsewhere/.`],
    ['documents/recipes/martini.yaml', 'documents/recipes/martini.yaml does not say its kind. Name it martini.<kind>.yaml.'],
    ['documents/thing/back-bar.widget.yaml', `documents/thing/back-bar.widget.yaml says it is a 'widget', and no pack declares that kind.`],
    ['documents/msh/last-call.msh', 'documents/msh/last-call.msh is not a document. Name it <name>.<kind>.yaml.'],
    ['content/recipes/martini.recipe.yaml', 'content/recipes/martini.recipe.yaml is a recipe document. Documents go in documents/.'],
    ['content/notes.md', 'content/notes.md is not a row. Only .yaml files go in content/.'],
    ['content/thing/cup.yml', 'content/thing/cup.yml is not a row. Only .yaml files go in content/.'],
    ['source/thing/back-bar.yaml', 'source/thing/back-bar.yaml is not code. Rows go in content/.'],
    [
      'elsewhere/trade/content/hospitality/thing/x.yaml',
      `elsewhere/trade/content/hospitality/thing/x.yaml is on this pack's own ground. It goes in content/thing/x.yaml.`,
    ],
    ['elsewhere/stuff/source/thing/X.ts', `elsewhere/stuff/source/ — a pack's code is on its own ground.`],
    ['elsewhere/stuff/idea/carp.yaml', 'elsewhere/stuff/idea/carp.yaml is in no tree. Under elsewhere/<ground>/ comes content/ or documents/.'],
    ['martini.recipe.yaml', 'martini.recipe.yaml is in no tree. A row goes in content/, a document in documents/.'],
    ['back-bar.yaml', 'back-bar.yaml is in no tree. A row goes in content/, a document in documents/.'],
    ['source/recipes/martini.recipe.yaml', 'source/recipes/martini.recipe.yaml is a recipe document. Documents go in documents/.'],
    ['elsewhere/stuff/documents', 'elsewhere/stuff/documents is in no tree. Under elsewhere/<ground>/ comes content/ or documents/.'],
  ])('%s', (file, says) => {
    expect(() => pack.read(file, KINDS)).toThrow(says);
  });

  it('data may lie beside code, unless its name or its text says it is something else', () => {
    const read = (file: string, value: unknown) => () => pack.read(file, KINDS, () => value);
    expect(read('source/idea/themes.yaml', { themes: {} })()).toBeNull();
    expect(read('source/idea/empty.json', null)()).toBeNull();
    for (const row of [{ class: '/x' }, { extends: '/x' }]) expect(read('source/idea/themes.yaml', row)).toThrow('Rows go in content/');
    expect(read('source/idea/tart.recipe.yaml', {})).toThrow('Documents go in documents/');
    expect(read('source/idea/notes.md', {})).toThrow('is not code');
    expect(read('content/idea/themes.yaml', { themes: {} })()!.address).toBe('/trade/hospitality/idea/themes');
  });

  it('a root is an absolute path', () => {
    for (const root of ['trade', '/', '/trade/', '']) expect(() => new PackLayout(root), root).toThrow('absolute path');
  });

  it('code has no file off its own ground, and a document no file without a kind', () => {
    expect(() => pack.fileOf('source', '/stuff/thing/X')).toThrow('own ground');
    expect(() => pack.fileOf('documents', '/trade/hospitality/x')).toThrow('says its kind');
  });
});
