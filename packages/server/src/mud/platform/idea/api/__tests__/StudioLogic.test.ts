/**
 * StudioLogic.describeClass — the gated composition read.
 *
 * Covers the three load-bearing properties:
 *   1. Multi-mixin join — every `authorable` field of the effective mixin
 *      set surfaces with a `typeShape`; a `runtimeState` persistent field
 *      (ReservedMixin.reserves) is absent.
 *   2. Resolution chain — a field whose effective value comes from the
 *      instance's zone `lookupField` reports `valueSource: 'resolution-chain'`.
 *   3. Anti-spoof — a null-actor context denies; there is no `actor`
 *      parameter to substitute.
 *
 * Classification comes from the source scan of the mixin declarations (the
 * `authorable`/`runtimeState` entries in `fieldMeta`), never a
 * caller-passed list;
 * the backing class is stubbed via `StuffApi.loadClassByPath`. No Mongo, no
 * live world.
 */

import "../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { SecurityError } from '../../../../lib/security/errors';
import { StudioApi, StudioError } from '../../../../api/studio';
import { StuffApi } from '../../../../api/stuff';
import { HelpApi } from '../../../../api/help';
import { AccessApi } from '../../../../api/access';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { ProvenanceApi } from '../../../../api/provenance';
import { DocumentApi } from '../../../../api/document';
import { SourceTreeApi } from '../../../../api/source-tree';
import { HotReloadApi } from '../../../../api/hot-reload';
import { TemplateApi, TemplateError } from '../../../../api/template';
import { Template } from '../../../../lib/stuff/Template';
import { Blueprint } from '../../../../lib/studio/Blueprint';
import type BlueprintCatalogue from '../../catalogue/BlueprintCatalogue';
import { Idea } from '../../../../lib/stuff/Idea';
import { NamedMixin } from '../../../../lib/description/Named';
import { VisibleMixin } from '../../../../lib/description/Visible';
import { DetailedMixin } from '../../../../lib/description/Detailed';
import { ReservedMixin } from '../../../../lib/reserve/Reserved';
import {
  makeStuffAtPath,
} from '../../../../lib/security/__tests__/test-setup';
import type { Stuff } from '../../../../lib/stuff/Stuff';

// A real multi-mixin composition: Named + Visible + Detailed (authorable
// fields) over Reserved (whose `reserves` field is runtimeState).
class StudioTestThing extends ReservedMixin(
  DetailedMixin(VisibleMixin(NamedMixin(Idea)))
) {}

const CLASS_PATH = '/obj/StudioTestThing';
const AUTHOR = {
  getTemplatePath: () => '/platform/agent/Avatar/alice',
  getIdentityPath: () => '/platform/agent/Avatar/alice',
} as unknown as Stuff;

function stubAuthorGateOpen(): void {
  vi.spyOn(ExecutionContextApi, 'getActingAuthor').mockReturnValue(AUTHOR);
  vi.spyOn(ExecutionContextApi, 'getActor').mockReturnValue(AUTHOR);
}

beforeEach(() => {
  StuffApi.clearAll();
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('StudioLogic.describeClass — multi-mixin join', () => {
  it('surfaces every authorable field with a typeShape and omits runtime state', async () => {
    stubAuthorGateOpen();
    vi.spyOn(StuffApi, 'loadClassByPath').mockResolvedValue(StudioTestThing);

    const instance = makeStuffAtPath(
      () => new StudioTestThing(),
      CLASS_PATH
    ) as unknown as Stuff & { setName: (v: string) => void; setShortDescription: (v: string) => void };
    instance.setName('Alice');
    instance.setShortDescription('a curious contraption');

    const desc = await StudioApi.describeClass(CLASS_PATH);

    expect(desc.classPath).toBe(CLASS_PATH);
    expect(desc.mixins).toEqual(
      expect.arrayContaining([
        'ReservedMixin',
        'DetailedMixin',
        'VisibleMixin',
        'NamedMixin',
      ])
    );

    const byName = new Map(desc.fields.map((f) => [f.name, f]));

    // Every authorable field is present, each with a non-empty typeShape.
    for (const field of [
      'name',
      'surname',
      'nameSuffix',
      'honorific',
      'alternateNames',
      'shortDescription',
      'longDescription',
      'details',
    ]) {
      const d = byName.get(field);
      expect(d, `expected authorable field ${field}`).toBeDefined();
      expect(typeof d!.typeShape).toBe('string');
      expect(d!.typeShape.length).toBeGreaterThan(0);
    }

    // The instruction field is classified as such; a property is not.
    expect(byName.get('details')!.kind).toBe('instruction');
    expect(byName.get('name')!.kind).toBe('property');

    // The runtimeState persistent field is ABSENT.
    expect(byName.has('reserves')).toBe(false);

    // Effective values read off the live instance.
    const name = byName.get('name')!;
    expect(name.typeShape).toBe('string');
    expect(name.defaultValue).toBe('Alice');
    expect(name.valueSource).toBe('instance');
    // Field attribution points at the declaring mixin.
    expect(name.mixin).toBe('NamedMixin');
    expect(byName.get('shortDescription')!.mixin).toBe('VisibleMixin');
  });
});

describe('StudioLogic.describeClass — resolution chain', () => {
  it("reports valueSource 'resolution-chain' for a zone-supplied default", async () => {
    stubAuthorGateOpen();
    vi.spyOn(StuffApi, 'loadClassByPath').mockResolvedValue(StudioTestThing);

    // A representative instance with no own longDescription, whose zone
    // supplies one via the engine's lookupField walk. Fake to control the
    // chain without a live world.
    const zone = {
      lookupField: async (f: string) =>
        f === 'longDescription' ? 'inherited from the parlor' : null,
    };
    const fakeInstance = {
      getZone: () => zone,
    } as unknown as Stuff;
    vi.spyOn(StuffApi, 'findByTemplatePath').mockReturnValue(fakeInstance);

    const desc = await StudioApi.describeClass(CLASS_PATH, '/world/parlor/thing');
    const byName = new Map(desc.fields.map((f) => [f.name, f]));

    const longDesc = byName.get('longDescription')!;
    expect(longDesc.valueSource).toBe('resolution-chain');
    expect(longDesc.defaultValue).toBe('inherited from the parlor');

    // A field the zone does NOT supply is not mis-attributed to the chain.
    expect(byName.get('name')!.valueSource).not.toBe('resolution-chain');
  });
});

describe('StudioLogic.describeClass — composition reads are everyone\'s', () => {
  it('a null-actor context still reads (everyone is an author — content-packs wave 3)', async () => {
    vi.spyOn(ExecutionContextApi, 'getActingAuthor').mockReturnValue(null);
    vi.spyOn(ExecutionContextApi, 'getActor').mockReturnValue(null);
    vi.spyOn(StuffApi, 'loadClassByPath').mockResolvedValue(StudioTestThing);
    await expect(StudioApi.describeClass(CLASS_PATH)).resolves.toBeDefined();
  });
});

// ---- publishBlueprint (catalog write) -----------------------------------

/**
 * A minimal in-memory catalogue standing in for the singleton.
 *
 * ⚠ Injected by spying on **`StuffApi.singleton`** — the call
 * `requireCatalogue` actually makes. It used to spy `findByTemplatePath`,
 * which worked only because the production code carried a redundant
 * resident pre-check in front of the singleton; when that pre-check was
 * swept (`lint:get-or-create`) the seam vanished and these cases fell
 * through to a real clone against a Mongo that is not there. ⭐ A test
 * that mocks an implementation detail pins it in place — mock the
 * dependency the code declares.
 */
function makeFakeCatalogue(): BlueprintCatalogue {
  const byId = new Map<string, Blueprint>();
  const bySig = new Map<string, string>();
  return {
    findBySignature: (sig: string) => {
      const id = bySig.get(sig);
      return id ? (byId.get(id) ?? null) : null;
    },
    getBlueprint: (id: string) => byId.get(id) ?? null,
    allBlueprints: () => [...byId.values()],
    upsert: (bp: Blueprint) => {
      byId.set(bp.getBlueprintId(), bp);
      if (bp.getSignature()) bySig.set(bp.getSignature(), bp.getBlueprintId());
    },
  } as unknown as BlueprintCatalogue;
}

describe('StudioLogic.publishBlueprint — signature dedup + durable id', () => {
  let docSave: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    // The curated layer is a `kind: 'blueprint'` document on /blueprints/;
    // DocumentApi.save records provenance itself (no synthetic path here).
    docSave = vi.spyOn(DocumentApi, 'save').mockResolvedValue('v') as never;
    vi.spyOn(ProvenanceApi, 'recordAuthoring').mockResolvedValue(undefined);
  });

  it('writes the curated document at /blueprints/<id> and never a second provenance row', async () => {
    stubAuthorGateOpen();
    const catalogue = makeFakeCatalogue();
    vi.spyOn(StuffApi, 'singleton').mockResolvedValue(catalogue as unknown as never);
    const r = await StudioApi.publishBlueprint({
      name: 'Coin',
      kind: 'concrete',
      baseClass: 'Thing',
      mixinNames: ['StackableMixin'],
    });
    expect(r.disposition).toBe('committed');
    expect(docSave).toHaveBeenCalledTimes(1);
    expect(docSave.mock.calls[0]![0]).toBe(`/blueprints/${r.blueprintId}`);
    expect(docSave.mock.calls[0]![1]).toBe('blueprint');
    expect(docSave.mock.calls[0]![2]).toMatchObject({ blueprintId: r.blueprintId, name: 'Coin', baseClass: 'Thing' });
    expect(ProvenanceApi.recordAuthoring).not.toHaveBeenCalled();
  });

  it('reuses the existing blueprintId on a signature collision (rename)', async () => {
    stubAuthorGateOpen();
    const catalogue = makeFakeCatalogue();
    vi.spyOn(StuffApi, 'singleton').mockResolvedValue(
      catalogue as unknown as never
    );

    const first = await StudioApi.publishBlueprint({
      name: 'Coin',
      kind: 'concrete',
      baseClass: 'Thing',
      mixinNames: ['StackableMixin'],
    });
    expect(first.disposition).toBe('committed');
    const id = first.blueprintId!;
    expect(id).toBeTruthy();

    // Same base + mixin set, DIFFERENT name → same durable id (dedup on sig).
    const second = await StudioApi.publishBlueprint({
      name: 'Renamed Coin',
      kind: 'concrete',
      baseClass: 'Thing',
      mixinNames: ['StackableMixin'],
    });
    expect(second.disposition).toBe('committed');
    expect(second.blueprintId).toBe(id);

    // The catalogue holds ONE blueprint; its name changed, id + signature did not.
    expect(catalogue.allBlueprints()).toHaveLength(1);
    const bp = catalogue.getBlueprint(id)!;
    expect(bp.getName()).toBe('Renamed Coin');
    expect(bp.getBlueprintId()).toBe(id);
    expect(bp.getSignature()).toBe(
      Blueprint.signatureFromParts('Thing', ['StackableMixin'])
    );
  });

  it('mixin-order-independent: the same set collides regardless of order', async () => {
    stubAuthorGateOpen();
    const catalogue = makeFakeCatalogue();
    vi.spyOn(StuffApi, 'singleton').mockResolvedValue(
      catalogue as unknown as never
    );

    const a = await StudioApi.publishBlueprint({
      name: 'A',
      kind: 'composition',
      baseClass: 'Idea',
      mixinNames: ['NamedMixin', 'VisibleMixin'],
    });
    const b = await StudioApi.publishBlueprint({
      name: 'B',
      kind: 'composition',
      baseClass: 'Idea',
      mixinNames: ['VisibleMixin', 'NamedMixin'],
    });
    expect(b.blueprintId).toBe(a.blueprintId);
    expect(catalogue.allBlueprints()).toHaveLength(1);
  });
});

describe('StudioLogic.publishBlueprint — trust + attribution', () => {
  it('denies through the DOCUMENT gate gracefully (disposition, not a throw)', async () => {
    // The curated blueprint lands under /blueprints (the platform's claim):
    // the document store's title gate refuses a non-holder.
    vi.spyOn(ExecutionContextApi, 'getActingAuthor').mockReturnValue(null);
    vi.spyOn(ExecutionContextApi, 'getActor').mockReturnValue(null);
    vi.spyOn(StuffApi, 'singleton').mockResolvedValue(
      makeFakeCatalogue() as unknown as never
    );
    vi.spyOn(DocumentApi, 'save').mockRejectedValue(new SecurityError('no title'));
    const record = vi
      .spyOn(ProvenanceApi, 'recordAuthoring')
      .mockResolvedValue(undefined);

    const out = await StudioApi.publishBlueprint({
      name: 'X',
      kind: 'composition',
      baseClass: 'Idea',
      mixinNames: [],
    });
    expect(out.disposition).toBe('denied');
    expect(out.blueprintId).toBeUndefined();
    // A denied publish records no authoring row.
    expect(record).not.toHaveBeenCalled();
  });

  it('attributes the naming act through the document store, keyed on the document path', async () => {
    stubAuthorGateOpen();
    const catalogue = makeFakeCatalogue();
    vi.spyOn(StuffApi, 'singleton').mockResolvedValue(
      catalogue as unknown as never
    );
    const record = vi
      .spyOn(ProvenanceApi, 'recordAuthoring')
      .mockResolvedValue(undefined);
    const docSave = vi.spyOn(DocumentApi, 'save').mockResolvedValue('v');

    const out = await StudioApi.publishBlueprint({
      name: 'Attributed',
      kind: 'composition',
      baseClass: 'Idea',
      mixinNames: ['NamedMixin'],
    });
    expect(out.disposition).toBe('committed');
    // ONE ledger row, written by DocumentApi.save keyed on the document path
    // — the former synthetic per-id path is gone.
    expect(docSave).toHaveBeenCalledWith(
      `/blueprints/${out.blueprintId}`,
      'blueprint',
      expect.objectContaining({ blueprintId: out.blueprintId }),
    );
    expect(record).not.toHaveBeenCalled();
    // There is no actor parameter — the anti-spoof contract (author derives
    // from context inside DocumentLogic, never a publishBlueprint arg).
  });
});

// ---- scaffoldClass (new-class scaffold, author-tier) --------------------

describe('StudioLogic.scaffoldClass', () => {
  it('composes a source module with resolved imports + the extends clause', async () => {
    stubAuthorGateOpen();
    // A wizard holding title over the target → the one write predicate
    // admits the `.ts` → no draft.
    vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(true);
    vi.spyOn(AccessApi, 'resolveSourceFolderZone').mockResolvedValue(null);
    vi.spyOn(AccessApi, 'can').mockResolvedValue(true);

    const out = await StudioApi.scaffoldClass({
      name: 'ScaffoldCoin',
      baseClass: 'Idea',
      mixinNames: ['StackableMixin'],
    });

    expect(out.targetPath).toBe('/platform/thing/ScaffoldCoin.ts');
    // Import resolution: the base + mixin are imported by name (path resolved
    // from the source scan; assert the identifier, not the exact file path).
    expect(out.source).toContain('import { Idea } from');
    expect(out.source).toContain('import { StackableMixin } from');
    // No `.js` extension in a generated import.
    expect(out.source).not.toMatch(/from '[^']*\.js'/);
    // The composition: `export class Name extends Mixin(Base) {}`.
    expect(out.source).toContain(
      'export class ScaffoldCoin extends StackableMixin(Idea) {}'
    );
    // A wizard gets no draft path (they can commit directly).
    expect(out.draftPath).toBeUndefined();
  });

  it('emits a DEFAULT import for a default-exported base class', async () => {
    stubAuthorGateOpen();
    vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(true);
    // `Thing` is `export default class Thing` — the scaffold must emit a
    // default import (`import Thing from ...`), not a named one.
    const out = await StudioApi.scaffoldClass({
      name: 'ThingSub',
      baseClass: 'Thing',
      mixinNames: [],
    });
    expect(out.source).toMatch(/import Thing from '[^']+';/);
    expect(out.source).not.toContain('import { Thing }');
    expect(out.source).toContain('export class ThingSub extends Thing {}');
  });

  it('resolves a concrete default-exported class as the base (Coin)', async () => {
    stubAuthorGateOpen();
    vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(true);
    // "Author a new kind from this →" on the Coin blueprint makes Coin the
    // SUPERCLASS: `class MyCoin extends Coin {}`. Coin is `export default
    // class Coin`, so a DEFAULT import must be emitted (not a named one).
    const out = await StudioApi.scaffoldClass({
      name: 'MyCoin',
      baseClass: 'Coin',
      mixinNames: [],
    });
    expect(out.source).toMatch(/import Coin from '[^']+';/);
    expect(out.source).not.toContain('import { Coin }');
    expect(out.source).not.toMatch(/from '[^']*\.js'/);
    expect(out.source).toContain('export class MyCoin extends Coin {}');
  });

  it('resolves a concrete class base + composes added mixins over it', async () => {
    stubAuthorGateOpen();
    vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(true);
    // PaymentCard is `export default class PaymentCard`; adding a mixin over it
    // composes `NamedMixin(PaymentCard)`.
    const out = await StudioApi.scaffoldClass({
      name: 'GoldCard',
      baseClass: 'PaymentCard',
      mixinNames: ['NamedMixin'],
    });
    expect(out.source).toMatch(/import PaymentCard from '[^']+';/);
    expect(out.source).toContain('import { NamedMixin } from');
    expect(out.source).toContain(
      'export class GoldCard extends NamedMixin(PaymentCard) {}'
    );
  });

  it('right-folds multiple mixins outermost-first', async () => {
    stubAuthorGateOpen();
    vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(true);
    const out = await StudioApi.scaffoldClass({
      name: 'MultiThing',
      baseClass: 'Idea',
      mixinNames: ['NamedMixin', 'VisibleMixin'],
    });
    expect(out.source).toContain(
      'export class MultiThing extends NamedMixin(VisibleMixin(Idea)) {}'
    );
  });

  it('⭐ hands a wizard WITHOUT title over the target the draft too — the axis confers no title', async () => {
    stubAuthorGateOpen();
    vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(true);
    vi.spyOn(AccessApi, 'resolveSourceFolderZone').mockResolvedValue(null);
    vi.spyOn(AccessApi, 'can').mockResolvedValue(false);
    const out = await StudioApi.scaffoldClass({
      name: 'DraftThing',
      baseClass: 'Idea',
      mixinNames: [],
    });
    expect(out.draftPath).toBe('/home/alice/drafts/DraftThing.ts');
  });

  it('hands a non-wizard the reserved /home/<self>/drafts path (not persisted)', async () => {
    stubAuthorGateOpen(); // AUTHOR templatePath = /platform/agent/Avatar/alice
    vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(false);
    const out = await StudioApi.scaffoldClass({
      name: 'DraftThing',
      baseClass: 'Idea',
      mixinNames: [],
    });
    expect(out.targetPath).toBe('/platform/thing/DraftThing.ts');
    expect(out.draftPath).toBe('/home/alice/drafts/DraftThing.ts');
    expect(out.source).toContain('export class DraftThing extends Idea {}');
  });

  it('rejects an invalid class name', async () => {
    stubAuthorGateOpen();
    await expect(
      StudioApi.scaffoldClass({
        name: 'not-pascal',
        baseClass: 'Idea',
        mixinNames: [],
      })
    ).rejects.toMatchObject({ code: 'invalid' });
  });

  it.skip('(retired with the author tier — scaffoldClass is wizard-gated by the source write, tested below)', async () => {
    vi.spyOn(ExecutionContextApi, 'getActingAuthor').mockReturnValue(null);
    vi.spyOn(ExecutionContextApi, 'getActor').mockReturnValue(null);
    await expect(
      StudioApi.scaffoldClass({
        name: 'Nope',
        baseClass: 'Idea',
        mixinNames: [],
      })
    ).rejects.toMatchObject({ code: 'denied' });
  });
});

// ---- commitClass (wizard-gated source commit) ---------------------------

/** Open the wizard source-write gate on the context-derived actor. */
function stubWizardGateOpen(): void {
  vi.spyOn(ExecutionContextApi, 'getActingAuthor').mockReturnValue(AUTHOR);
  vi.spyOn(ExecutionContextApi, 'getActor').mockReturnValue(AUTHOR);
  vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(true);
  vi.spyOn(AccessApi, 'can').mockResolvedValue(true);
  vi.spyOn(AccessApi, 'resolveSourceFolderZone').mockResolvedValue(null);
}

/**
 * A real, cleaned-up temp source path under the mudlib root (the CmsRoutes
 * source-write harness). Returns the CMS-relative path + the absolute file +
 * a cleanup fn.
 */
function tempSourceTarget(): {
  cmsPath: string;
  absFile: string;
  cleanup: () => void;
} {
  const sandbox = SourceTreeApi.getSandboxRoot();
  const relDir = 'studio-commit-test';
  const absDir = path.join(sandbox, 'server', 'src', 'mud', relDir);
  fs.mkdirSync(absDir, { recursive: true });
  const fileName = `Commit${Date.now()}.ts`;
  return {
    cmsPath: `/${relDir}/${fileName}`,
    absFile: path.join(absDir, fileName),
    cleanup: () => fs.rmSync(absDir, { recursive: true, force: true }),
  };
}

describe('StudioLogic.commitClass — dispositions + ordering', () => {
  it('non-wizard → denied, no file written, no authoring recorded', async () => {
    vi.spyOn(ExecutionContextApi, 'getActingAuthor').mockReturnValue(AUTHOR);
    vi.spyOn(ExecutionContextApi, 'getActor').mockReturnValue(AUTHOR);
    vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(false);
    const writeSpy = vi.spyOn(SourceTreeApi, 'write');
    const record = vi
      .spyOn(ProvenanceApi, 'recordAuthoring')
      .mockResolvedValue(undefined);

    const out = await StudioApi.commitClass({
      targetPath: '/obj/Denied.ts',
      source: 'export class Denied {}\n',
    });

    expect(out.disposition).toBe('denied');
    expect(out.classPath).toBeUndefined();
    expect(writeSpy).not.toHaveBeenCalled();
    expect(record).not.toHaveBeenCalled();
  });

  it('null-actor context → denied, records nothing (anti-spoof)', async () => {
    vi.spyOn(ExecutionContextApi, 'getActingAuthor').mockReturnValue(null);
    vi.spyOn(ExecutionContextApi, 'getActor').mockReturnValue(null);
    vi.spyOn(AccessApi, 'isWizard').mockImplementation(async (s) => s != null);
    const writeSpy = vi.spyOn(SourceTreeApi, 'write');
    const record = vi
      .spyOn(ProvenanceApi, 'recordAuthoring')
      .mockResolvedValue(undefined);

    const out = await StudioApi.commitClass({
      targetPath: '/obj/NullActor.ts',
      source: 'export class NullActor {}\n',
    });
    expect(out.disposition).toBe('denied');
    expect(writeSpy).not.toHaveBeenCalled();
    expect(record).not.toHaveBeenCalled();
    // No `actor` parameter exists to substitute a privileged principal: the
    // signature is `commitClass(input)`, and even a stray extra positional
    // arg is ignored — the gate still denied on the null context actor.
    const out2 = await (
      StudioApi.commitClass as unknown as (...a: unknown[]) => Promise<{
        disposition: string;
      }>
    )({ targetPath: '/obj/NullActor2.ts', source: 'x' }, AUTHOR);
    expect(out2.disposition).toBe('denied');
  });

  it('wizard → committed + reloaded:true, file written, authoring recorded', async () => {
    stubWizardGateOpen();
    const { cmsPath, absFile, cleanup } = tempSourceTarget();
    const reload = vi
      .spyOn(HotReloadApi, 'reload')
      .mockResolvedValue(undefined as never);
    const record = vi
      .spyOn(ProvenanceApi, 'recordAuthoring')
      .mockResolvedValue(undefined);
    const source = 'export class CommitOk {}\n';
    try {
      const out = await StudioApi.commitClass({ targetPath: cmsPath, source });
      expect(out.disposition).toBe('committed');
      expect(out.classPath).toBe(cmsPath);
      expect(out.reloaded).toBe(true); // the client's follow-on gate
      expect(fs.readFileSync(absFile, 'utf8')).toBe(source);
      expect(reload).toHaveBeenCalledWith(absFile);
      // Attribution by the source tree's one write (the MCP build), once,
      // against the sandbox display path; author from context (no param).
      expect(record).toHaveBeenCalledTimes(1);
      expect(record).toHaveBeenCalledWith({ path: `/server/src/mud${cmsPath}` });
    } finally {
      cleanup();
    }
  });

  it('compile failure → committed + reloaded:false (persisted-but-not-live)', async () => {
    stubWizardGateOpen();
    const { cmsPath, absFile, cleanup } = tempSourceTarget();
    vi.spyOn(HotReloadApi, 'reload').mockRejectedValue(
      new Error('TS2304: Cannot find name')
    );
    vi.spyOn(ProvenanceApi, 'recordAuthoring').mockResolvedValue(undefined);
    try {
      const out = await StudioApi.commitClass({
        targetPath: cmsPath,
        source: 'export class Broken extends Nope {}\n',
      });
      expect(out.disposition).toBe('committed'); // NOT a throw / 500
      expect(out.reloaded).toBe(false); // ordering gate stays closed
      expect(out.reloadDetail).toContain('TS2304');
      // The file is persisted even though it didn't go live.
      expect(fs.existsSync(absFile)).toBe(true);
    } finally {
      cleanup();
    }
  });
});

// ---- createTemplate (act #1 — instantiate a NEW content template) -------

describe('StudioLogic.createTemplate', () => {
  it('creates a template at a fresh path (committed) with the right class + data', async () => {
    stubAuthorGateOpen();
    vi.spyOn(Template, 'findByPath').mockResolvedValue(null); // fresh path
    const save = vi
      .spyOn(TemplateApi, 'writeTemplate')
      .mockResolvedValue({ ok: true, paths: ['/world/parlor/my-lantern'], version: 'v1' });

    const out = await StudioApi.createTemplate({
      path: '/world/parlor/my-lantern',
      classPath: '/stuff/thing/Lantern',
      data: { name: 'My Lantern', lit: true },
    });

    expect(out.disposition).toBe('committed');
    expect(out.path).toBe('/world/parlor/my-lantern');
    // ⭐ The `committed` message says WHAT THE ROW WILL DO (W7). It used
    // to be `undefined`, and the silence was the problem: the Studio's
    // create dropped the row's hydrator entirely, so it saved, reported
    // `committed`, and then applied none of the `data` the author had
    // just typed. The class here is unresolvable in this suite, so
    // `describeFill` honestly reports nothing rather than guessing.
    expect(out.message).toBe('fills nothing');
    // The class + data were passed straight to the writeTemplate chokepoint,
    // naming the version of nothing stored — CREATE-only (cms D7).
    expect(save).toHaveBeenCalledWith(
      '/world/parlor/my-lantern',
      { class: '/stuff/thing/Lantern', data: { name: 'My Lantern', lit: true } },
      'new',
    );
  });

  it('refuses an existing path (denied, CREATE-only) without writing', async () => {
    stubAuthorGateOpen();
    vi.spyOn(Template, 'findByPath').mockResolvedValue(
      {} as unknown as Template
    ); // already exists
    const save = vi.spyOn(TemplateApi, 'writeTemplate').mockResolvedValue({ ok: true, paths: [], version: 'v1' });

    const out = await StudioApi.createTemplate({
      path: '/world/parlor/existing',
      classPath: '/platform/thing/issued/Coin',
      data: {},
    });

    expect(out.disposition).toBe('denied');
    expect(out.message).toContain('already exists');
    expect(out.path).toBeUndefined();
    expect(save).not.toHaveBeenCalled();
  });

  it('⭐ ground the author holds no title to is denied, whatever is (not) there yet', async () => {
    stubAuthorGateOpen();
    vi.spyOn(Template, 'findByPath').mockResolvedValue(null);
    vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(false);
    const recorded = vi.spyOn(ProvenanceApi, 'recordAuthoring').mockResolvedValue(undefined);
    const out = await StudioApi.createTemplate({ path: '/world/elsewhere/thing', classPath: '/platform/thing/issued/Coin', data: {} });
    expect(out.disposition).toBe('denied');
    expect(recorded).not.toHaveBeenCalled();
  });

  it('surfaces a TemplateError as a graceful denied (not a 500)', async () => {
    stubAuthorGateOpen();
    vi.spyOn(Template, 'findByPath').mockResolvedValue(null);
    // A malformed row throws a TemplateError, surfaced as denied.
    vi.spyOn(TemplateApi, 'writeTemplate').mockRejectedValue(
      new TemplateError(
        'only a wizard may set executable code-naming field(s) [class] on a content template'
      )
    );

    const out = await StudioApi.createTemplate({
      path: '/world/parlor/gated',
      classPath: '/platform/thing/issued/Coin',
      data: {},
    });

    expect(out.disposition).toBe('denied');
    expect(out.message).toContain('wizard');
  });

  it('propagates a non-TemplateError (a real failure is a 500, not denied)', async () => {
    stubAuthorGateOpen();
    vi.spyOn(Template, 'findByPath').mockResolvedValue(null);
    vi.spyOn(TemplateApi, 'writeTemplate').mockRejectedValue(
      new Error('mongo is down')
    );
    await expect(
      StudioApi.createTemplate({
        path: '/world/parlor/boom',
        classPath: '/platform/thing/issued/Coin',
        data: {},
      })
    ).rejects.toThrow('mongo is down');
  });

  it('denies a null context actor (the content-write gate fails closed) and never writes', async () => {
    vi.spyOn(ExecutionContextApi, 'getActingAuthor').mockReturnValue(null);
    vi.spyOn(ExecutionContextApi, 'getActor').mockReturnValue(null);
    const save = vi.spyOn(TemplateApi, 'writeTemplate').mockResolvedValue({ ok: true, paths: [], version: 'v1' });
    await expect(
      StudioApi.createTemplate({
        path: '/world/parlor/nope',
        classPath: '/platform/thing/issued/Coin',
        data: {},
      })
    ).resolves.toMatchObject({ disposition: 'denied' });
    expect(save).not.toHaveBeenCalled();
  });
});

// ---- listMixins (palette + base implied-mixin sets) ---------------------

describe('StudioLogic.listMixins — bases with implied mixin sets', () => {
  it('returns bases with non-empty impliedMixins for a rich base (Character)', async () => {
    stubAuthorGateOpen();
    const palette = await StudioApi.listMixins();

    // The flat pickable list is unchanged: base entries + registry mixins.
    expect(Array.isArray(palette.mixins)).toBe(true);
    expect(palette.mixins.some((m) => m.name === 'Idea' && m.kind === 'base')).toBe(
      true
    );
    expect(palette.mixins.some((m) => m.kind === 'mixin')).toBe(true);

    // Every offered base is present in `bases`.
    const byName = new Map(palette.bases.map((b) => [b.name, b]));
    for (const base of ['Idea', 'Thing', 'Place', 'Character', 'Creature', 'Agent']) {
      expect(byName.has(base), `expected base ${base}`).toBe(true);
    }

    // Character is a rich composition → a non-empty implied mixin set, deduped.
    const character = byName.get('Character')!;
    expect(character.impliedMixins.length).toBeGreaterThan(0);
    expect(new Set(character.impliedMixins).size).toBe(
      character.impliedMixins.length
    );
    expect(character.classPath).toContain('/lib/character/Character');

    // Idea is the bare base → an empty implied set (no mixins on it).
    expect(byName.get('Idea')!.impliedMixins).toEqual([]);
  });

  it('enriches mixin entries with a one-line summary from the source scan', async () => {
    stubAuthorGateOpen();
    const palette = await StudioApi.listMixins();

    const byName = new Map(palette.mixins.map((m) => [m.name, m]));
    // A well-documented mixin surfaces its concept comment's first sentence.
    const stackable = byName.get('StackableMixin');
    expect(stackable?.kind).toBe('mixin');
    expect(stackable?.summary).toBeTruthy();
    expect(stackable!.summary!.toLowerCase()).toContain('fungible');
    // The summary is a single line — no gutter asterisks, no @tags leaked.
    expect(stackable!.summary).not.toContain('*');
    expect(stackable!.summary).not.toContain('@');

    // Base entries carry no summary (help is a mixin-palette concern).
    expect(byName.get('Idea')?.summary).toBeUndefined();

    // Most mixins are documented — the enrichment is broadly populated, and
    // degrades to `undefined` (never a throw) for any that aren't.
    const mixinEntries = palette.mixins.filter((m) => m.kind === 'mixin');
    const withSummary = mixinEntries.filter((m) => m.summary);
    expect(withSummary.length).toBeGreaterThan(mixinEntries.length / 2);
  });
});

// ---- verb protocols (controllers-are-io D8b) -----------------------------

describe('StudioLogic — verb protocols, presented as the verbs they serve', () => {
  it('offers a protocol mixin in the palette as kind `protocol`', async () => {
    stubAuthorGateOpen();
    const palette = await StudioApi.listMixins();
    const byName = new Map(palette.mixins.map((m) => [m.name, m]));
    // `_mixinKind = 'protocol'` beside the `_mixinName`, read by the scan.
    expect(byName.get('DipBathMixin')?.kind).toBe('protocol');
    expect(byName.get('PumpableMixin')?.kind).toBe('protocol');
    expect(Array.isArray(byName.get('DipBathMixin')?.verbs)).toBe(true);
    // A noun mixin is still a mixin, and carries no verbs.
    expect(byName.get('StackableMixin')?.kind).toBe('mixin');
    expect(byName.get('StackableMixin')?.verbs).toBeUndefined();
  });

  it('answers who composes a protocol, and leaves non-protocols out', () => {
    const out = StudioApi.answerersOf(['DipBathMixin', 'VisibleMixin']);
    expect(out.map((a) => a.mixin)).toEqual(['DipBathMixin']);
    // The kernel's glaze tub composes it directly.
    expect(out[0]!.composers).toContain('GlazeTub');
  });

  it('follows a protocol nested in another mixin and a same-file base binding', () => {
    // `BurnerMixin`'s factory nests `PumpableMixin`; `Lamp` composes
    // Burner inline and `Firebox` through `const FireboxBase = …`.
    const [pumpable] = StudioApi.answerersOf(['PumpableMixin']);
    expect(pumpable?.composers).toContain('Lamp');
    expect(pumpable?.composers).toContain('Firebox');
  });
});

// ---- describeMixin (mixin inspector card) -------------------------------

describe('StudioLogic.describeMixin', () => {
  it('returns the FULL multi-paragraph concept comment + contributed fields', async () => {
    stubAuthorGateOpen();
    // No help catalogue is warmed in this harness → the enrichment is absent.
    vi.spyOn(HelpApi, 'apiTopic').mockReturnValue(null);

    const detail = await StudioApi.describeMixin('StackableMixin');

    expect(detail.name).toBe('StackableMixin');

    // The description is the WHOLE concept comment, not the first sentence:
    // it spans multiple paragraphs and preserves the "Three guarantees" list.
    expect(detail.description).toContain('fungible-stack substrate');
    expect(detail.description).toContain('Three guarantees');
    // A numbered list item's text survives (list structure preserved).
    expect(detail.description).toContain('One Stuff, N units');
    // Multi-paragraph: a blank-line paragraph break is retained.
    expect(detail.description).toMatch(/\n\n/);
    // Longer than any one-line summary would be.
    expect(detail.description.length).toBeGreaterThan(200);
    // The gutter `*`, `{@link}` wrappers and `**bold**` markers are stripped.
    expect(detail.description).not.toContain('{@link');
    expect(detail.description).not.toContain('**');

    // The `docs/…` pointer named in the prose rides back as docRef.
    expect(detail.docRef).toBe('docs/subsystems/stacks.md');

    // The contributed authorable field `quantity` surfaces (with a shape).
    const byName = new Map(detail.authorableFields.map((f) => [f.name, f]));
    expect(byName.has('quantity')).toBe(true);
    expect(typeof byName.get('quantity')!.typeShape).toBe('string');
    expect(byName.get('quantity')!.typeShape.length).toBeGreaterThan(0);
    expect(byName.get('quantity')!.kind).toBe('property');
  });

  it('degrades gracefully when HelpApi has no topic (relations empty, no throw)', async () => {
    stubAuthorGateOpen();
    vi.spyOn(HelpApi, 'apiTopic').mockReturnValue(null);

    const detail = await StudioApi.describeMixin('StackableMixin');
    expect(detail.relations).toEqual([]);
    expect(detail.methods).toEqual([]);
    // The always-available source-scan halves are still populated.
    expect(detail.description.length).toBeGreaterThan(0);
    expect(detail.authorableFields.length).toBeGreaterThan(0);
  });

  it('never throws when HelpApi itself throws — enrichment just stays empty', async () => {
    stubAuthorGateOpen();
    vi.spyOn(HelpApi, 'apiTopic').mockImplementation(() => {
      throw new Error('catalogue not warm');
    });

    const detail = await StudioApi.describeMixin('StackableMixin');
    expect(detail.relations).toEqual([]);
    expect(detail.methods).toEqual([]);
    expect(detail.description).toContain('fungible-stack substrate');
  });

  it('surfaces HelpApi enrichment (relations + conferred methods) when present', async () => {
    stubAuthorGateOpen();
    vi.spyOn(HelpApi, 'apiTopic').mockReturnValue({
      id: 'mixin.Stackable',
      kind: 'mixin',
      title: 'Stackable',
      summary: 'fungible',
      keywords: [],
      body: '',
      spoiler: false,
      source: { subdivision: 'api', ref: 'Stackable' },
      relations: [
        { kind: 'confers', targetId: 'mixin.Stackable', targetTitle: 'getQuantity' },
        { kind: 'confers', targetId: 'mixin.Stackable', targetTitle: 'setQuantity' },
        { kind: 'consumed-by', targetId: 'api.StackableApi', targetTitle: 'StackableApi' },
      ],
    });

    const detail = await StudioApi.describeMixin('StackableMixin');
    // Conferred method names ride the `confers` edges.
    expect(detail.methods).toEqual(
      expect.arrayContaining(['getQuantity', 'setQuantity'])
    );
    // The non-confers relation is passed through verbatim.
    expect(
      detail.relations.some(
        (r) => r.kind === 'consumed-by' && r.targetTitle === 'StackableApi'
      )
    ).toBe(true);
  });

  it('reads for a null context actor (composition reads are everyone\'s) and rejects an empty name', async () => {
    vi.spyOn(ExecutionContextApi, 'getActingAuthor').mockReturnValue(null);
    vi.spyOn(ExecutionContextApi, 'getActor').mockReturnValue(null);
    await expect(StudioApi.describeMixin('StackableMixin')).resolves.toBeDefined();

    // An empty name is an invalid request.
    await expect(StudioApi.describeMixin('  ')).rejects.toMatchObject({
      code: 'invalid',
    });
  });
});
