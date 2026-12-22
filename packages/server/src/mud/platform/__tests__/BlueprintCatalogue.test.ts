/**
 * BlueprintCatalogue — the runtime blueprint index singleton over two
 * layers (content-packs wave 2, D10), both in memory (paths W1 — the
 * `blueprints` cache collection retired): `warm()` derives the skeleton
 * (one concrete blueprint per distinct backing class, deduped on
 * signature, an unresolvable class logged with its `deleteMany` line once)
 * and lays the curated `documents {kind: blueprint}` overlay over it —
 * blessing a derived blueprint by signature, or holding a pure-composition
 * curated blueprint beside them. Nothing is stored. Plus the id /
 * signature resolves and `upsert`.
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import BlueprintCatalogue from '../idea/catalogue/BlueprintCatalogue';
import { Blueprint } from '../../lib/studio/Blueprint';
import { DocumentApi } from '../../api/document';
import { TemplateApi } from '../../api/template';
import { StuffApi } from '../../api/stuff';
import { StoredDocument } from '../../lib/document/StoredDocument';
import { Idea } from '../../lib/stuff/Idea';
import { NamedMixin } from '../../lib/description/Named';
import { VisibleMixin } from '../../lib/description/Visible';

// Alpha and Beta share a base + mixin set (collide to one signature);
// Gamma and Delta each have a distinct signature.
class Alpha extends NamedMixin(Idea) {}
class Beta extends NamedMixin(Idea) {}
class Gamma extends VisibleMixin(NamedMixin(Idea)) {}
class Delta extends VisibleMixin(Idea) {}

function makeBlueprint(blueprintId: string, signature: string, name: string): Blueprint {
  const bp = new Blueprint();
  bp.blueprintId = blueprintId;
  bp.signature = signature;
  bp.name = name;
  bp.baseClass = 'Idea';
  bp.mixinNames = signature.split('|')[1]?.split(',').filter(Boolean) ?? [];
  return bp;
}

function curated(data: Record<string, unknown>): StoredDocument {
  const d = new StoredDocument();
  d.path = `/platform/blueprints/${String(data.blueprintId)}`;
  d.kind = 'blueprint';
  d.data = data;
  return d;
}

function stubClasses(ctors: Record<string, unknown>): void {
  vi.spyOn(TemplateApi, 'distinctClasses').mockResolvedValue(Object.keys(ctors));
  vi.spyOn(StuffApi, 'loadClassByPath').mockImplementation(async (p: string) => {
    const ctor = ctors[p];
    if (!ctor) throw new Error(`no stub class at ${p}`);
    return ctor as never;
  });
}

let catalogue: BlueprintCatalogue;

beforeEach(() => {
  catalogue = Object.create(BlueprintCatalogue.prototype) as BlueprintCatalogue;
  vi.spyOn(DocumentApi, 'listOfKind').mockResolvedValue([]);
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('BlueprintCatalogue.warm — the derived skeleton, in memory', () => {
  it('derives one concrete blueprint per distinct backing class, deduped on signature', async () => {
    stubClasses({ '/x/Alpha': Alpha, '/x/Beta': Beta, '/x/Gamma': Gamma, '/x/Delta': Delta });
    await catalogue.warm();
    const all = catalogue.allBlueprints();
    expect(all).toHaveLength(3);
    expect(new Set(all.map((b) => b.getSignature())).size).toBe(3);
    for (const b of all) {
      expect(b.getKind()).toBe('concrete');
      expect(b.isBlessed()).toBe(false);
    }
    // The first class listed keeps a shared signature.
    expect(catalogue.getBlueprint('bp-x-alpha')?.getClassPath()).toBe('/x/Alpha');
    expect(catalogue.knows('bp-x-beta')).toBe(false);
    // A second warm derives the same set (nothing accumulates).
    await catalogue.warm();
    expect(catalogue.allBlueprints().map((b) => b.getBlueprintId()).sort()).toEqual(
      all.map((b) => b.getBlueprintId()).sort(),
    );
  });

  it('⭐ persists nothing — a blueprint is not a stored record', () => {
    expect(Object.getPrototypeOf(Blueprint)).toBe(Function.prototype);
    expect('collectionName' in Blueprint).toBe(false);
  });

  it('an unresolvable class gets no blueprint, and the deleteMany line is logged once', async () => {
    vi.spyOn(TemplateApi, 'distinctClasses').mockResolvedValue(['/x/Gone', '/x/Gamma']);
    vi.spyOn(StuffApi, 'loadClassByPath').mockImplementation(async (p: string) => {
      if (p === '/x/Gamma') return Gamma as never;
      throw new Error(`no stub class at ${p}`);
    });
    await catalogue.warm();
    expect(catalogue.allBlueprints().map((b) => b.getClassPath())).toEqual(['/x/Gamma']);
    const lines = (console.info as unknown as { mock: { calls: unknown[][] } }).mock.calls
      .map((c) => String(c[0]))
      .filter((l) => l.includes('deleteMany'));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('/x/Gone');
  });
});

describe('BlueprintCatalogue.warm — the curated overlay', () => {
  it('blesses the derived blueprint from a curated document by classPath signature', async () => {
    stubClasses({ '/x/Gamma': Gamma });
    vi.spyOn(DocumentApi, 'listOfKind').mockResolvedValue([
      curated({ blueprintId: 'gamma', name: 'The Gamma', kind: 'concrete', baseClass: 'Idea', classPath: '/x/Gamma', parent: 'things', description: 'x' }),
    ]);
    await catalogue.warm();
    const bp = catalogue.findBySignature(Blueprint.signatureOf(Gamma))!;
    expect(bp.getBlueprintId()).toBe('bp-x-gamma');
    expect(bp.getName()).toBe('The Gamma');
    expect(bp.isBlessed()).toBe(true);
    expect(bp.getParent()).toBe('things');
    // The curated id is not a second entry: the derived blueprint keeps its id.
    expect(catalogue.getBlueprint('gamma')).toBeNull();
    expect(catalogue.allBlueprints()).toHaveLength(1);
  });

  it('a pure-composition curated document resolves by id and signature', async () => {
    stubClasses({});
    vi.spyOn(DocumentApi, 'listOfKind').mockResolvedValue([
      curated({ blueprintId: 'lit', name: 'Lit Thing', kind: 'composition', baseClass: 'Thing', mixinNames: ['VisibleMixin', 'NamedMixin'] }),
    ]);
    await catalogue.warm();
    const bp = catalogue.getBlueprint('lit')!;
    expect(bp.getSignature()).toBe(Blueprint.signatureFromParts('Thing', ['NamedMixin', 'VisibleMixin']));
    expect(catalogue.findBySignature(bp.getSignature())).toBe(bp);
    expect(bp.isBlessed()).toBe(true);
  });

  it('⭐ the signature is verb-aware: same composition, different own views (D25)', () => {
    class Hone extends NamedMixin(Idea) {
      static commandContributions = { environment: ['x/cmd/sharpen.yaml'] };
    }
    class Stitch extends NamedMixin(Idea) {
      static commandContributions = { environment: ['x/cmd/suture.yaml'] };
    }
    // Two different workings of one composition are two kinds…
    expect(Blueprint.signatureOf(Hone)).not.toBe(Blueprint.signatureOf(Stitch));
    expect(Blueprint.signatureOf(Hone)).toContain('x/cmd/sharpen.yaml');
    // …a class adding no view lands on the pure composition's key, which a
    // mixin's own contributions (implied by its name) do not disturb…
    expect(Blueprint.signatureOf(Alpha)).toBe(
      Blueprint.signatureFromParts('Idea', Blueprint.mixinNamesOf(Alpha))
    );
    // …and a subclass inherits what its class declared.
    class FineHone extends Hone {}
    expect(Blueprint.signatureOf(FineHone)).toContain('x/cmd/sharpen.yaml');
  });

  it('returns null for unknown id / signature before warm', () => {
    expect(catalogue.getBlueprint('nope')).toBeNull();
    expect(catalogue.findBySignature('nope')).toBeNull();
  });

  it('upsert folds a fresh blueprint into both indexes', async () => {
    stubClasses({});
    await catalogue.warm();
    const bp = makeBlueprint('bp-new', 'Idea|VisibleMixin', 'New');
    catalogue.upsert(bp);
    expect(catalogue.getBlueprint('bp-new')).toBe(bp);
    expect(catalogue.findBySignature('Idea|VisibleMixin')).toBe(bp);
  });
});

describe('BlueprintCatalogue lifecycle refusals', () => {
  it('refuses eviction and destruction (system singleton)', () => {
    expect(catalogue.canEvict({} as never).ok).toBe(false);
    expect(catalogue.canDestruct().ok).toBe(false);
  });
});
