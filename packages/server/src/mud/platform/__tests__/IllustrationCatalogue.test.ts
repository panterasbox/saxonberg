/**
 * The image record (images plan W1, D1–D5): an image is an `illustration`
 * document; what hangs on a node is the latest hanging among the documents
 * that depict it; a subject numbers each draft once and a key is one image;
 * the label reads the eight parts; a document filed after the catalogue
 * warmed is seen once the go-live forgets it (R2).
 */

import '../../../test-bootstrap';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import IllustrationCatalogue from '../idea/catalogue/IllustrationCatalogue';
import PenCatalogue from '../idea/catalogue/PenCatalogue';
import { StuffApi } from '../../api/stuff';
import { DocumentApi } from '../../api/document';
import { IllustrationApi } from '../../api/illustration';
import { TemplateApi } from '../../api/template';
import { AccessApi } from '../../api/access';
import { ExecutionContextApi } from '../../api/execution-context';
import { GrammarApi } from '../../api/grammar';
import { Template } from '../../lib/stuff/Template';
import { Idea } from '../../lib/stuff/Idea';
import { SecurityError } from '../../lib/security/errors';
import { PersistenceManager } from '../../../backend/PersistenceManager';
import { spySaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { findDocuments } from '../../lib/document/__tests__/document-query';
import { makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import { WikiApi } from '../../api/wiki';
import { Refusal } from '../../lib/errors';
import EmbodyController from '../idea/cmd/charactergen/EmbodyController';

const images = (): IllustrationCatalogue =>
  StuffApi.singletonSync('/platform/idea/catalogue/IllustrationCatalogue', () => new IllustrationCatalogue());
const pens = (): PenCatalogue =>
  StuffApi.singletonSync('/platform/idea/catalogue/PenCatalogue', () => new PenCatalogue());

const DAY = 86_400_000;
const AT = Date.UTC(2026, 11, 12, 12);
const BAR = '/test/place/bar';
const COMMISSIONER = { name: 'Bobalu Smallberries', office: 'Prime Minister' };

const DOC = {
  title: "Dave's Bar",
  key: 'location/bar.png',
  depicts: BAR,
  draft: 1,
  status: 'ready',
  pen: 'engraving',
  grade: 'school of',
  author: 'Art Deco',
  model: 'gpt-image-2.6-sunburst',
  size: '1536x1024',
  commissioner: COMMISSIONER,
  at: AT,
  hangings: [{ at: AT, name: 'Bobalu Smallberries' }],
};

const ENGRAVING = {
  name: 'Art Deco (engraving)',
  grade: 'school of',
  author: 'Art Deco',
  style: 'Fine engraved line.',
  model: 'gpt-image-2.6-sunburst',
  sizes: { wide: '1536x1024', tall: '1024x1536', square: '1024x1024' },
  quality: 'high',
  statement: 'The bar is engraved.',
  draws: "the lounge and Dave's Bar: places",
  defaultFor: [{ under: '/test', kind: 'location' }],
};

/** Parse and keep an image at `path`, as the catalogue's read does. */
function keep(path: string, data: Record<string, unknown>): void {
  images().remember(path, images().parse(data, path));
}

afterEach(() => {
  images().forget();
  pens().forget();
  vi.restoreAllMocks();
});

describe('an illustration document', () => {
  it('parses into an Illustration with its line and medium', () => {
    const image = images().parse(DOC, '/test/illustrations/bar');
    expect(image.getKey()).toBe('location/bar.png');
    expect(image.attribution()).toBe('school of Art Deco');
    expect(image.attributionWith('Art Deco (engraving)')).toBe('school of Art Deco (engraving)');
    expect(image.attributionWith('the Deco portrait set')).toBe('school of Art Deco');
    expect(image.modelPlainly()).toBe('gpt-image-2.6');
    expect(image.medium()).toBe('gpt-image-2.6, 2026');
    expect(image.line()).toBe('school of Art Deco · gpt-image-2.6, 2026');
    expect(image.commissionedBy()).toBe('Bobalu Smallberries, Prime Minister');
    expect(images().parse({ ...DOC, model: 'gpt-image-1' }, '/x/illustrations/a').modelPlainly()).toBe('gpt-image-1');
  });

  it('⚠ refuses a malformed one at parse — the installer\'s check', () => {
    const at = '/x/illustrations/bad';
    expect(() => images().parse({ ...DOC, status: 'hung' }, at)).toThrow(/status/);
    expect(() => images().parse({ ...DOC, grade: 'in the manner of' }, at)).toThrow(/grade/);
    expect(() => images().parse({ ...DOC, draft: 0 }, at)).toThrow(/draft/);
    expect(() => images().parse({ ...DOC, key: 'https://elsewhere/x.png' }, at)).toThrow(/media key/);
    expect(() => images().parse({ ...DOC, depicts: 'bar' }, at)).toThrow(/absolute/);
    expect(() => images().parse({ ...DOC, commissioner: { office: 'Prime Minister' } }, at)).toThrow(/name/);
    expect(() => images().parse({ ...DOC, recipe: { style: 'deco' } }, at)).toThrow(/unknown part/);
    expect(() => images().parse({ ...DOC, grade: 'original' }, at)).toThrow(/names no author/);
  });
});

describe('what hangs on a node (D2, D5)', () => {
  it('is the latest hanging among the documents that depict it', () => {
    keep('/x/illustrations/one', DOC);
    keep('/x/illustrations/two', { ...DOC, key: 'illustration/two.png', draft: 2, hangings: [{ at: AT + DAY, name: 'B' }] });
    expect(IllustrationApi.hungKey(BAR)).toBe('illustration/two.png');
    keep('/x/illustrations/one', { ...DOC, hangings: [{ at: AT, name: 'B' }, { at: AT + 2 * DAY, name: 'B' }] });
    expect(IllustrationApi.hungKey(BAR)).toBe('location/bar.png');
    expect(IllustrationApi.hungKey('/test/place/lounge')).toBeNull();
    expect(images().depicting(BAR).map((i) => i.getDraft())).toEqual([1, 2]);
  });

  it('never hangs a draft that is not ready', () => {
    keep('/x/illustrations/p', { ...DOC, status: 'pending' });
    expect(IllustrationApi.hungKey(BAR)).toBeNull();
  });

  it('⚠ refuses a second document claiming a draft number on the subject, or a key', () => {
    keep('/x/illustrations/one', DOC);
    expect(() => keep('/x/illustrations/dup', { ...DOC, key: 'illustration/other.png' })).toThrow(/already has a draft 1/);
    expect(() => keep('/x/illustrations/dup', { ...DOC, draft: 2 })).toThrow(/already the image/);
  });

  it('answers the line by key, and nothing for a key with no record', () => {
    keep('/x/illustrations/one', DOC);
    expect(IllustrationApi.lineOf('location/bar.png')?.line).toBe('school of Art Deco · gpt-image-2.6, 2026');
    expect(IllustrationApi.lineOf('location/nowhere.png')).toBeNull();
  });
});

describe('the label (slate § 3)', () => {
  beforeEach(() => {
    vi.spyOn(TemplateApi, 'presentationOf').mockImplementation(async (p: string) =>
      p === BAR ? GrammarApi.properPhrase("Dave's Bar") : null,
    );
    vi.spyOn(Template, 'findByPath').mockResolvedValue(null);
  });

  it('prints the eight parts for a subject with an image hung, the history newest first', async () => {
    pens().remember('/test/pens/engraving', pens().parse(ENGRAVING, '/test/pens/engraving'));
    keep('/x/illustrations/one', DOC);
    keep('/x/illustrations/two', { ...DOC, key: 'illustration/two.png', draft: 2, hangings: [{ at: AT + DAY, name: 'B' }] });
    keep('/x/illustrations/three', { ...DOC, key: 'illustration/three.png', draft: 3, hangings: [] });
    const label = await IllustrationApi.labelOf(BAR);
    expect(label.key).toBe('illustration/two.png');
    expect(label.lines).toEqual([
      "Dave's Bar",
      '  school of Art Deco (engraving)',
      '  Medium: gpt-image-2.6, 2026',
      '  Commissioned by: Bobalu Smallberries, Prime Minister',
      '  "The bar is engraved."',
      "  Recipe: Dave's Bar — pen: Art Deco (engraving)",
      '  History: draft 2 hung 2026-12-13; draft 1 hung 2026-12-12 (draft 3 not chosen).',
      "  Exhibited at: Dave's Bar's card.",
    ]);
  });

  it('⭐ a plate made before the engine says so, and hangs on its wiki page and in the picker (owner, 12-18)', async () => {
    const LAMBRET = '/test/species/lambret';
    vi.spyOn(TemplateApi, 'presentationOf').mockImplementation(async (p: string) =>
      p === LAMBRET ? GrammarApi.phrase('lambret', 'definite') : null,
    );
    vi.spyOn(WikiApi, 'pageAbout').mockImplementation((p: string) => (p === LAMBRET ? 'lambret' : null));
    vi.spyOn(EmbodyController, 'loadConfig').mockReturnValue({
      species: [{ key: 'lambret', path: LAMBRET, label: 'Lambret' }],
      startingOutfit: [],
      startingKit: [],
    } as unknown as ReturnType<typeof EmbodyController.loadConfig>);
    keep('/x/illustrations/lambret', {
      ...DOC,
      title: 'lambret',
      key: 'species/lambret.png',
      depicts: LAMBRET,
      pen: 'audubon',
      grade: 'after',
      author: 'John James Audubon',
      madeOutsideBefore: '2026-12-17',
    });
    const label = await IllustrationApi.labelOf(LAMBRET);
    expect(label.madeOutside).toBe('Made outside the engine, before 2026-12-17.');
    expect(label.lines[2]).toBe('  Medium: gpt-image-2.6, 2026');
    expect(label.lines[3]).toBe('  Made outside the engine, before 2026-12-17.');
    expect(label.lines).toContain("  Exhibited at: the lambret's card; its wiki page; the char-gen picker.");
    expect(label.exhibited.map((e) => e.where)).toEqual(['card', 'wiki', 'picker']);
  });

  it('an image the engine drew prints no made-outside line, and a species not in the picker lists no picker', async () => {
    keep('/x/illustrations/one', DOC);
    vi.spyOn(WikiApi, 'pageAbout').mockReturnValue(null);
    const label = await IllustrationApi.labelOf(BAR);
    expect(label.madeOutside).toBeNull();
    expect(label.lines.some((l) => l.includes('Made outside'))).toBe(false);
    expect(label.exhibitedAt).toEqual(["Dave's Bar's card"]);
  });

  it('refuses a madeOutsideBefore that is not a day', () => {
    expect(() => images().parse({ ...DOC, madeOutsideBefore: 'last week' }, '/x/illustrations/bad')).toThrow(/a day/);
  });

  it('⭐ a word that names nothing here and is not a path: "You don\'t see any kinkade here." (owner, 12-18)', async () => {
    const refused = await IllustrationApi.labelOf('kinkade').then(
      () => null,
      (e: unknown) => e,
    );
    expect(refused).toBeInstanceOf(Refusal);
    expect((refused as Refusal).reason).toBe('not-here');
    expect((refused as Refusal).facts).toEqual({ name: 'kinkade' });
  });

  it('says a subject with none, and nothing it comes from with one, has none', async () => {
    const label = await IllustrationApi.labelOf('/test/thing/barstool');
    expect(label.lines).toEqual(['Barstool has no image, and nothing it comes from has one.']);
  });

  it('names what a subject with none of its own is shown as — a row it extends', async () => {
    keep('/x/illustrations/one', DOC);
    vi.spyOn(Template, 'findByPath').mockResolvedValue({ chain: [BAR] } as unknown as Template);
    const label = await IllustrationApi.labelOf('/test/elsewhere/a-bar');
    expect(label.shownAs?.node).toBe(BAR);
    expect(label.lines[0]).toBe("A-bar has no image of its own; shown as: Dave's Bar (school of Art Deco).");
  });
});

/** The store the documents are read from — empty unless a test files one. */
let store: Map<string, Record<string, unknown>>;

beforeEach(() => {
  store = new Map();
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(async (col: string, query: Record<string, unknown>) =>
    (col === 'documents' ? findDocuments(store.values(), query) : []) as never,
  );
});

describe('⭐ the record is a filed document (R2)', () => {
  beforeEach(() => {
    StuffApi.clearAll();
    const pm = PersistenceManager.get();
    vi.spyOn(pm, 'isConnected').mockReturnValue(true);
    vi.spyOn(pm, 'find').mockImplementation(async (col: string, query: Record<string, unknown>) =>
      (col === 'documents' ? findDocuments(store.values(), query) : []) as never,
    );
    vi.spyOn(pm, 'save').mockImplementation(async (_col: string, doc: Record<string, unknown>) => {
      const id = (doc._id as string | undefined) ?? `id-${store.size}`;
      store.set(id, { ...doc, _id: id });
      return id;
    });
    spySaveMany(pm);
    vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
  });

  it('⚠⚠ the transport throws on a direct call from outside IllustrationLogic, writing nothing', () => {
    expect(() => DocumentApi.fileIllustration('abc', DOC)).toThrow(SecurityError);
    expect(store.size).toBe(0);
  });

  it('the plain save refuses an image, naming the transport — no titleholder hangs a picture', async () => {
    const actor = makeStuffAtPath(() => new Idea(), '/platform/agent/Avatar/ann');
    const refused = await ExecutionContextApi.runRoot(null, 'test', () => {
      ExecutionContextApi.tagActingAuthor(actor);
      return DocumentApi.save('/platform/illustrations/abc', 'illustration', DOC);
    }, { acting: { boundary: 'test' } }).then(
      () => null,
      (e: unknown) => e as { reason?: string; facts?: Record<string, unknown> },
    );
    expect(refused?.reason).toBe('document-filed');
    expect(store.size).toBe(0);
  });

  it('a document written after the catalogue warmed is seen once the go-live forgets it', async () => {
    await images().ensureAll();
    expect(IllustrationApi.hungKey(BAR)).toBeNull();
    // What the funnel and the installer do: the row lands, the service forgets the path.
    store.set('r1', { _id: 'r1', path: '/platform/illustrations/abc', kind: 'illustration', owner: '/platform/illustrations', data: DOC });
    images().forget(['/platform/illustrations/abc']);
    await images().ensureAll();
    expect(IllustrationApi.hungKey(BAR)).toBe('location/bar.png');
  });
});
