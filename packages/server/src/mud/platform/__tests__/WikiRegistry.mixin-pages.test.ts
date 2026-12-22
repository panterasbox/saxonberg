/**
 * ⭐ Every mixin has a page (cms D13): the page written about it, found by
 * SUBJECT, else its stub — an unsaved value that invites the reader to write
 * it, and that holds no name, so `wiki edit container` can.
 *
 * The store is the working in-memory fake (`wiki-test-db.ts`); the registry
 * is driven through its raw target, as `WikiRegistry.test.ts` does.
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import WikiRegistry from '../idea/registry/WikiRegistry';
import WikiNamespaceZone from '../idea/zone/WikiNamespaceZone';
import { Idea } from '../../lib/stuff/Idea';
import { AccessApi } from '../../api/access';
import { ParcelApi } from '../../api/parcel';
import { PlayerApi } from '../../api/player';
import { StuffApi } from '../../api/stuff';
import { ExecutionContextApi } from '../../api/execution-context';
import { ProxyApi } from '../../api/proxy';
import { SecurityError } from '../../lib/security/errors';
import type { Stuff } from '../../lib/stuff/Stuff';
import { Mixins } from '../../lib/mixin';
import { installWikiTestDb, type WikiTestDb } from '../../lib/wiki/__tests__/wiki-test-db';
import { makeStuff } from '../../lib/security/__tests__/test-setup';

class Principal extends Idea {}
class GuestPrincipal extends Idea {
  getIsGuest(): boolean {
    return true;
  }
}

let db: WikiTestDb;
let registry: WikiRegistry;
let actor: Stuff;
let guest: Stuff;

function raw(): WikiRegistry {
  return ProxyApi.unwrap(registry as unknown as Stuff) as unknown as WikiRegistry;
}

async function as<T>(who: Stuff, fn: () => Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(null, 'wiki.test', async () => {
    ExecutionContextApi.tagActingAuthor(who);
    return fn();
  }, { acting: { boundary: 'test' } });
}

/** The concept a mixin constant names — `ContainerMixin` → `Container`. */
const CONTAINER = Mixins.Container.replace(/Mixin$/, '');
const SLUG = CONTAINER.toLowerCase();

beforeEach(() => {
  vi.restoreAllMocks();
  db = installWikiTestDb();
  db.reset();
  registry = makeStuff(() => new WikiRegistry());
  actor = makeStuff(() => new Principal()) as unknown as Stuff;
  guest = makeStuff(() => new GuestPrincipal()) as unknown as Stuff;
  const zone = makeStuff(() => new WikiNamespaceZone());
  vi.spyOn(StuffApi, 'singleton').mockResolvedValue(zone as unknown as Stuff & object);
  vi.spyOn(zone, 'lookupField').mockResolvedValue(null);
  vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(false);
  vi.spyOn(PlayerApi, 'isAvatarStuff').mockReturnValue(true);
  vi.spyOn(AccessApi, 'can').mockResolvedValue(false);
  vi.spyOn(AccessApi, 'canMutateZone').mockResolvedValue(false);
  vi.spyOn(ParcelApi, 'ownerOf').mockResolvedValue(null);
});

afterEach(() => vi.restoreAllMocks());

describe('a mixin with no page has a stub', () => {
  it('⭐ a player reads the two sentences — the invitation names the command', async () => {
    const hit = await as(actor, () => raw().resolve(SLUG, { mixins: true }));
    expect(hit?.page.isStub()).toBe(true);
    expect(hit?.page.getTitle()).toBe(CONTAINER);
    expect(hit?.page.getBody()).toBe(
      `Nobody has written about ${CONTAINER} yet.  Write it: wiki edit ${SLUG}`,
    );
    expect(hit?.page.getSubject()).toEqual({ kind: 'mixin', ref: Mixins.Container });
  });

  it('⭐ a guest reads the first sentence alone', async () => {
    const hit = await as(guest, () => raw().resolve(SLUG, { mixins: true }));
    expect(hit?.page.getBody()).toBe(`Nobody has written about ${CONTAINER} yet.`);
  });

  it('a stub holds no name — the plain read misses, so the name stays free to write', async () => {
    expect(await as(actor, () => raw().resolve(SLUG))).toBeNull();
    expect(await as(actor, () => raw().mixinStub(SLUG))).not.toBeNull();
  });

  it('a name that is no mixin\'s has no stub', async () => {
    expect(await as(actor, () => raw().resolve('no-such-capability', { mixins: true }))).toBeNull();
    expect(await as(actor, () => raw().mixinStub('no-such-capability'))).toBeNull();
    expect(raw().mixinPageRef('NoSuchCapability')).toBeNull();
  });

  it('only the default namespace answers by mixin', async () => {
    expect(await as(actor, () => raw().resolve(`guide:${SLUG}`, { mixins: true }))).toBeNull();
  });
});

describe('⭐ writing the stub makes the page, and the stub is gone', () => {
  it('a save from the stub creates a page whose subject is the mixin', async () => {
    const stub = await as(actor, () => raw().mixinStub(SLUG));
    expect(stub).not.toBeNull();
    const page = await as(actor, () =>
      raw().createPage({
        namespace: stub!.getNamespace(),
        slug: stub!.getSlug(),
        title: stub!.getTitle(),
        body: 'Holds things.',
        subject: stub!.getSubject(),
      }),
    );
    expect(page.getSubject()).toEqual({ kind: 'mixin', ref: Mixins.Container });
    expect(await as(actor, () => raw().mixinStub(SLUG))).toBeNull();
    const hit = await as(actor, () => raw().resolve(SLUG, { mixins: true }));
    expect(hit?.page.isStub()).toBe(false);
    expect(hit?.page.getBody()).toBe('Holds things.');
  });

  it('a page ABOUT the mixin under another name is its page — by subject', async () => {
    await as(actor, () =>
      raw().createPage({ slug: 'boxes-and-jars', body: 'About holding.', subject: { kind: 'mixin', ref: Mixins.Container } }),
    );
    const hit = await as(actor, () => raw().resolve(SLUG, { mixins: true }));
    expect(hit?.page.getSlug()).toBe('boxes-and-jars');
    expect(raw().mixinPageRef(CONTAINER)).toBe('boxes-and-jars');
    expect(raw().mixinPageRef(Mixins.Container)).toBe('boxes-and-jars');
  });
});

describe('pageForMixin — the ref the About chip and the hand-off send', () => {
  it('names the stub by its slug when nobody has written the page', () => {
    expect(raw().mixinPageRef(CONTAINER)).toBe(SLUG);
  });

  it('is gated to WikiApi through the proxy', () => {
    expect(() => registry.mixinPageRef(CONTAINER)).toThrow(SecurityError);
  });
});

describe('the stub value', () => {
  it('is never stored — it has no id and no revision, and nothing is written', async () => {
    const stub = (await as(actor, () => raw().mixinStub(SLUG)))!;
    expect(stub._id).toBeUndefined();
    expect(stub.getRev()).toBe(0);
    expect(stub.isStub()).toBe(true);
    expect(db.all('wiki')).toEqual([]);
  });
});
