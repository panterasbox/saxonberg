/**
 * `<composition>` — the live architecture panel.
 *
 * Gates acceptance criteria **12** (⭐ renders a subject's live mixin
 * architecture, and CHANGES when the subject's composition changes,
 * with no edit to the page), **27** (⭐ a `spoiler`-declared field is
 * gated in a derived panel exactly as tagged prose is — asserted on a
 * REAL render, not on a tag scan) and **65** (a dangling subject
 * renders a note, and the page still renders).
 *
 * Criterion 28's enumerating audit is its own file
 * (`wiki-spoiler-fields.snapshot.test.ts`) — a snapshot belongs apart
 * from behavioral assertions, because its failures mean something
 * completely different: "review this diff", not "this broke".
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { component as composition } from '../components/composition';
import WikiRenderer from '../../../platform/idea/WikiRenderer';
import { WikiApi } from '../../../api/wiki';
import { EventApi } from '../../../api/event';
import { Idea } from '../../stuff/Idea';
import { Template } from '../../stuff/Template';
import { AccessApi } from '../../../api/access';
import { AppApi } from '../../../api/app';
import { CommandApi } from '../../../api/command';
import { MixinApi } from '../../../api/mixin';
import { ShellApi } from '../../../api/shell';
import { StuffApi } from '../../../api/stuff';
import { IllustrationApi } from '../../../api/illustration';
import { ExecutionContextApi } from '../../../api/execution-context';
import { ZoneApi } from '../../../api/zone';
import { ParcelApi } from '../../../api/parcel';
import { ProxyApi } from '../../../api/proxy';
import { asModule, makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import WikiRegistry from '../../../platform/idea/registry/WikiRegistry';
import { TemplatePaths } from '../../paths';
import { RenderBudget } from '../RenderBudget';
import { SpoilerLevels, type ComponentContext } from '../render';
import type { FieldMeta } from '../../mixin';
import type { MmlNode } from '../../../api/mml';
import type { Stuff } from '../../stuff/Stuff';

class Principal extends Idea {}

/**
 * A subject with an ordinary field and a **spoilery** one.
 *
 * `fireVulnerability` is exactly the case D9 was written for: a
 * creature's weakness, which is a spoiler wherever it surfaces —
 * whereas its mass is not.
 */
class Mimic extends Idea {
  static fieldMeta: FieldMeta = {
    mass: { persistent: true },
    fireVulnerability: { persistent: true, spoiler: 3 },
  };
  mass = 40;
  fireVulnerability = 'catastrophic';
}

/** The same shape with nothing declared spoilery. */
class Oak extends Idea {
  static fieldMeta: FieldMeta = {
    density: { persistent: true, marshaller: '/platform/idea/persistence/QuantityMarshaller/compound/kg-per-m3' },
    hardness: { persistent: true },
    edible: { persistent: true },
    meltingPoint: { persistent: true },
  };
  density = 750;
  hardness = 1360;
}

/**
 * A subject whose measurement is content but whose SCHEMA is not: the
 * existence of a `density` is what `help` publishes anyway, the number
 * is the part worth working for.
 */
class Timber extends Idea {
  static fieldMeta: FieldMeta = {
    density: { persistent: true, spoiler: 1, spoilerName: 0 },
    // The unsplit case, for contrast: the name hides with the value.
    weakness: { persistent: true, spoiler: 1 },
    // ⚠ Incoherent as declared — a name more secret than its value.
    inverted: { persistent: true, spoiler: 1, spoilerName: 3 },
  };
}

const TIMBER_DATA = { density: 750, weakness: 'fire', inverted: 'x' };

/** What the oak TEMPLATE declares — `meltingPoint` deliberately unset. */
const OAK_DATA = { density: 750, hardness: 1360, edible: false };

const ctx: ComponentContext = { budget: new RenderBudget() };

/** Render the component directly and flatten to a searchable string. */
async function panel(props: Record<string, string>): Promise<string> {
  // A component runs inside the renderer's frame — the caller its gated
  // reads admit (cms /finalize).
  const nodes = await asModule('/platform/idea/WikiRenderer', () => composition.render(props, [], ctx));
  return JSON.stringify(nodes);
}

/**
 * A fake Template row.
 *
 * ⚠ `data` is not optional dressing: the panel renders the values a
 * template DECLARES, so a row with no data renders no fields. A
 * fixture without it would make every assertion below vacuous.
 */
function template(
  path: string,
  classPath: string,
  data: Record<string, unknown> = {},
): Template {
  return { path, class: classPath, data, own: { data } } as unknown as Template;
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(AppApi, 'setting').mockReturnValue('');
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('⭐ the template panel — what is this thing made of (12)', () => {
  beforeEach(() => {
    vi.spyOn(Template, 'findByPath').mockResolvedValue(
      template('/nature/idea/material/oak', '/nature/idea/material/Oak', OAK_DATA),
    );
    vi.spyOn(StuffApi, 'loadClassByPath').mockResolvedValue(Oak as never);
  });

  it('names the class and the composed mixins', async () => {
    const out = await panel({ kind: 'template', of: '/nature/idea/material/oak' });
    expect(out).toContain('/nature/idea/material/Oak');
    expect(out).toContain('composes');
  });

  it('⭐ reports each field\'s VALUE — this is a game reference', async () => {
    // It shipped printing each field's storage class instead, which on
    // a material meant a column reading `persistent` twenty-six times.
    // The schema view is what `help` and the generated API docs are
    // for; a reader of an oak article wants oak's density.
    const out = await panel({ kind: 'template', of: '/nature/idea/material/oak' });
    expect(out).toContain('density');
    expect(out).toContain('750');
    expect(out).toContain('1360');
    expect(out).not.toContain('persistent');
  });

  it('renders a boolean as an answer, not a literal', async () => {
    const out = await panel({ kind: 'template', of: '/nature/idea/material/oak' });
    expect(out).toContain('edible');
    expect(out).toContain('no');
  });

  it('⚠ omits a declared field the template never set', async () => {
    // Oak has no melting point — wood chars rather than melts. A blank
    // row states that no better than its absence does, and twenty of
    // them bury the fields that do have values.
    const out = await panel({ kind: 'template', of: '/nature/idea/material/oak' });
    expect(out).not.toContain('meltingPoint');
  });

  it('⭐ CHANGES when the subject changes, with no edit to the page', async () => {
    // Criterion 12. The panel is derived at read time, so it cannot go
    // stale — which is the whole reason the wiki carries one at all.
    const before = await panel({ kind: 'template', of: '/nature/idea/material/oak' });
    expect(before).not.toContain('flammable');

    class OakV2 extends Idea {
      static fieldMeta: FieldMeta = {
        density: { persistent: true },
        hardness: { persistent: true },
        flammable: { persistent: true },
      };
    }
    vi.spyOn(StuffApi, 'loadClassByPath').mockResolvedValue(OakV2 as never);
    vi.spyOn(Template, 'findByPath').mockResolvedValue(
      template('/nature/idea/material/oak', '/nature/idea/material/Oak', { ...OAK_DATA, flammable: true }),
    );

    const after = await panel({ kind: 'template', of: '/nature/idea/material/oak' });
    expect(after).toContain('flammable');
  });

  it('infers the kind from a `/`-rooted reference', async () => {
    const out = await panel({ of: '/nature/idea/material/oak' });
    expect(out).toContain('density');
  });
});

describe('⭐ the subject\'s own picture and what it is (species D18)', () => {
  beforeEach(() => {
    vi.spyOn(StuffApi, 'loadClassByPath').mockResolvedValue(Oak as never);
  });

  it('renders the image hung on the subject\'s OWN node (images D2)', async () => {
    vi.spyOn(Template, 'findByPath').mockResolvedValue(
      template('/nature/idea/species/troll', '/platform/idea/species/Person', {}),
    );
    vi.spyOn(IllustrationApi, 'hungKey').mockImplementation((p) =>
      p === '/nature/idea/species/troll' ? 'species/trollius.png' : null,
    );
    const nodes = await composition.render({ kind: 'template', of: '/nature/idea/species/troll' }, [], ctx);
    expect(nodes[0]).toEqual({ kind: 'tag', tag: 'image', attrs: { key: 'species/trollius.png' }, children: [] });
  });

  it('⛔ never one hung on a row it `extends:` — an inherited image is not its own', async () => {
    const inherited = {
      path: '/nature/idea/species/pilot',
      class: '/platform/idea/species/Domesticate',
      chain: ['/nature/idea/species/lambret'],
      data: {},
      own: { data: {} },
    } as unknown as Template;
    vi.spyOn(Template, 'findByPath').mockResolvedValue(inherited);
    vi.spyOn(IllustrationApi, 'hungKey').mockImplementation((p) =>
      p === '/nature/idea/species/lambret' ? 'species/lambret.png' : null,
    );
    const out = await panel({ kind: 'template', of: '/nature/idea/species/pilot' });
    expect(out).not.toContain('"tag":"image"');
  });

  it('says what the subject is — only the lines true of it', async () => {
    vi.spyOn(Template, 'findByPath').mockResolvedValue(
      template('/nature/idea/species/lambret', '/platform/idea/species/Domesticate'),
    );
    const real = MixinApi.hasMixin.bind(MixinApi);
    vi.spyOn(MixinApi, 'hasMixin').mockImplementation(((c: never, name: string) =>
      name === 'MindMixin' || name === 'SentienceMixin' ? true : real(c, name as never)) as never);
    const out = await panel({ kind: 'template', of: '/nature/idea/species/lambret' });
    expect(out).toContain('has a mind · can suffer');
    expect(out).not.toContain('a person');
  });

  it('a thing that is none of the three says none of them', async () => {
    vi.spyOn(Template, 'findByPath').mockResolvedValue(
      template('/nature/idea/material/oak', '/nature/idea/material/Oak', OAK_DATA),
    );
    const out = await panel({ kind: 'template', of: '/nature/idea/material/oak' });
    expect(out).not.toContain('has a mind');
    expect(out).not.toContain('"tag":"image"');
  });
});

describe('a dangling subject still renders (65)', () => {
  it('a missing template is a NOTE, not a failure', async () => {
    vi.spyOn(Template, 'findByPath').mockResolvedValue(null);
    const out = await panel({ kind: 'template', of: '/nature/idea/material/gone' });
    expect(out).toContain('no template');
    expect(out).toContain('renamed or removed');
  });

  it('a template with no class is a note', async () => {
    vi.spyOn(Template, 'findByPath').mockResolvedValue(
      template('/stuff/idea/x', ''),
    );
    expect(await panel({ of: '/stuff/idea/x' })).toContain('declares no class');
  });

  it('a class that will not load is a note, not a throw', async () => {
    vi.spyOn(Template, 'findByPath').mockResolvedValue(
      template('/stuff/idea/x', '/stuff/idea/Missing'),
    );
    vi.spyOn(StuffApi, 'loadClassByPath').mockRejectedValue(
      new Error('not found'),
    );
    expect(await panel({ of: '/stuff/idea/x' })).toContain('will not load');
  });

  it('refuses an unknown kind, naming the three', async () => {
    const out = await panel({ kind: 'nonsense', of: 'x' });
    expect(out).toContain('template');
    expect(out).toContain('mixin');
    expect(out).toContain('command');
  });

  it('refuses an empty subject', async () => {
    expect(await panel({ kind: 'template', of: '' })).toContain('needs an');
  });
});

describe('⭐ the mixin panel and its INVERSE', () => {
  class Torch extends Idea {}
  class Log extends Idea {}
  class Rock extends Idea {}

  beforeEach(() => {
    // The composers index lives on the wiki's registry (cms W5) — a fresh
    // one per test, at its template path, so each test builds its own.
    const registry = makeStuffAtPath(() => new WikiRegistry(), TemplatePaths.wikiRegistry);
    // Its code-reload watch needs a booted bus; none here.
    vi.spyOn(EventApi, 'on').mockReturnValue({ unsubscribe: () => undefined } as never);
    const singleton = StuffApi.singleton;
    vi.spyOn(StuffApi, 'singleton').mockImplementation((async (path: string) =>
      path === TemplatePaths.wikiRegistry ? registry : singleton(path)) as never);
    // The content read rule's open floor (cms /finalize): the commons and
    // the trades read for anyone; a home does not.
    vi.spyOn(ZoneApi, 'resolveEnclosingZoneForPath').mockImplementation((async (p: string) =>
      /^\/(stuff|trade)\//.test(p)
        ? { lookupField: async () => 'anyone' }
        : null) as never);
    vi.spyOn(Template, 'findDescendants').mockResolvedValue([
      template('/stuff/thing/Torch', '/stuff/thing/Torch'),
      template('/stuff/thing/Log', '/stuff/thing/Log'),
      template('/stuff/thing/Rock', '/stuff/thing/Rock'),
    ]);
    vi.spyOn(StuffApi, 'loadClassByPath').mockImplementation(
      async (p: string) =>
        (p === '/stuff/thing/Torch' ? Torch : p === '/stuff/thing/Log' ? Log : Rock) as never,
    );
    vi.spyOn(MixinApi, 'queryMixins').mockImplementation((ctor) =>
      ctor === Torch || ctor === Log
        ? ([{ _mixinName: 'CombustibleMixin' }] as never)
        : [],
    );
  });

  it('⭐ answers "what in this world can burn" — the question no template can', async () => {
    // A template page asks what oak composes; a mixin page asks what
    // composes Combustible. The inverse is the labor-facing view, and
    // it is a thing the wiki can do that a help page cannot.
    const out = await panel({ kind: 'mixin', of: 'CombustibleMixin' });
    expect(out).toContain('/stuff/thing/Torch');
    expect(out).toContain('/stuff/thing/Log');
    expect(out).not.toContain('/stuff/thing/Rock');
  });

  it('⭐ says so when nothing composes it — by the capability\'s name (cms W4)', async () => {
    const out = await panel({ kind: 'mixin', of: 'NobodyHasThisMixin' });
    expect(out).toContain('Nothing here composes NobodyHasThis yet.');
  });

  it('⭐ leads with how many things here compose it (cms W4)', async () => {
    const out = await panel({ kind: 'mixin', of: 'CombustibleMixin' });
    expect(out).toContain('Composed here by 2 things');
    expect(out.indexOf('Composed here by 2 things')).toBeLessThan(out.indexOf('/stuff/thing/Torch'));
  });

  describe('a composition — what has ALL of them', () => {
    beforeEach(() => {
      vi.spyOn(MixinApi, 'queryMixins').mockImplementation((ctor) =>
        ctor === Torch
          ? ([{ _mixinName: 'CombustibleMixin' }, { _mixinName: 'SealableMixin' }] as never)
          : ctor === Log
            ? ([{ _mixinName: 'CombustibleMixin' }] as never)
            : ([{ _mixinName: 'SealableMixin' }] as never),
      );
    });

    it('counts only the things that compose every member', async () => {
      const out = await panel({ kind: 'mixin', of: 'CombustibleMixin,SealableMixin' });
      expect(out).toContain('Composed together here by 1 thing');
      expect(out).toContain('/stuff/thing/Torch');
      expect(out).not.toContain('/stuff/thing/Log');
      expect(out).not.toContain('/stuff/thing/Rock');
    });

    it('says when nothing has all of them', async () => {
      const out = await panel({ kind: 'mixin', of: 'CombustibleMixin,NobodyHasThisMixin' });
      expect(out).toContain('Nothing here composes all of these yet.');
    });
  });

  it('infers the kind from a `*Mixin` name', async () => {
    const out = await panel({ of: 'CombustibleMixin' });
    expect(out).toContain('/stuff/thing/Torch');
  });

  it('scans the WORLD, not the source tree', async () => {
    // The question is what in this world can burn, not what classes
    // exist. A class nothing instantiates is not part of the answer.
    const spy = vi.mocked(Template.findDescendants);
    await panel({ kind: 'mixin', of: 'CombustibleMixin' });
    // ⚠⚠ `'/'` — the WHOLE tree. This asserted `'/obj'` for as long as
    // the component read it, and `/obj` has never held a row: the
    // inverse answered "(nothing yet)" for every mixin in the game and
    // this test passed. A root assertion is only as good as the root.
    expect(spy).toHaveBeenCalledWith('/');
  });

  it('⭐ finds a row under a TRADE root — the case the dead root missed', async () => {
    // The scan root was `/obj` for the component's whole life, so the
    // inverse never saw `/stuff`, `/trade`, `/system` or `/world` —
    // which is every row there is.
    vi.spyOn(Template, 'findDescendants').mockResolvedValue([
      template('/trade/ranching/agent/livestock', '/stuff/thing/Torch'),
    ]);
    const out = await panel({ kind: 'mixin', of: 'CombustibleMixin' });
    expect(out).toContain('/trade/ranching/agent/livestock');
  });

  it('⭐ counts EXACTLY, past any number of classes (cms W5)', async () => {
    // "These twelve things" when it means "the first twelve I looked
    // at" is worse than refusing — so there is no scan cap to bite: the
    // count is the index's, and the index holds every class a row names.
    const many = Array.from({ length: 1200 }, (_, i) =>
      template(`/stuff/thing/T${i}`, `/stuff/thing/T${i}`),
    );
    vi.spyOn(Template, 'findDescendants').mockResolvedValue(many);
    vi.spyOn(StuffApi, 'loadClassByPath').mockResolvedValue(Torch as never);
    const out = await panel({ kind: 'mixin', of: 'CombustibleMixin' });
    expect(out).toContain('Composed here by 1200 things');
    expect(out).not.toContain('truncated');
  });

  it('⭐ reads the rows ONCE, until a row write marks the index stale (cms W5)', async () => {
    const spy = vi.mocked(Template.findDescendants);
    await panel({ kind: 'mixin', of: 'CombustibleMixin' });
    await panel({ kind: 'mixin', of: 'CombustibleMixin' });
    expect(spy).toHaveBeenCalledTimes(1);
    // A new row composing it is not counted until the content chokepoint
    // says a row was written — then it is, once the rebuild is due.
    spy.mockResolvedValue([
      template('/stuff/thing/Torch', '/stuff/thing/Torch'),
      template('/stuff/thing/Log', '/stuff/thing/Log'),
      template('/stuff/thing/Log2', '/stuff/thing/Log'),
    ]);
    expect(await panel({ kind: 'mixin', of: 'CombustibleMixin' })).toContain('Composed here by 2 things');
    const now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now + 61_000);
    // The content chokepoint's own door (DomainHook), asked as that module.
    asModule('/platform/idea/hooks/DomainHook', () => WikiApi.forgetComposers());
    // The panel that finds it stale starts the rebuild and is served the
    // standing index; the next is served the new one.
    expect(await panel({ kind: 'mixin', of: 'CombustibleMixin' })).toContain('Composed here by 2 things');
    await vi.waitFor(async () =>
      expect(await panel({ kind: 'mixin', of: 'CombustibleMixin' })).toContain('Composed here by 3 things'),
    );
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('⭐ a burst of row writes rebuilds at most once a minute, one build in flight (cms /finalize)', async () => {
    const spy = vi.mocked(Template.findDescendants);
    const start = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(start);
    await panel({ kind: 'mixin', of: 'CombustibleMixin' });
    expect(spy).toHaveBeenCalledTimes(1);
    // Thirty seconds on, a write: not due yet — the standing index answers.
    clock.mockReturnValue(start + 30_000);
    asModule('/platform/idea/hooks/DomainHook', () => WikiApi.forgetComposers());
    await panel({ kind: 'mixin', of: 'CombustibleMixin' });
    await panel({ kind: 'mixin', of: 'CombustibleMixin' });
    expect(spy).toHaveBeenCalledTimes(1);
    // A minute after the last build: ONE rebuild, however many panels ask
    // and however many more writes land while it runs.
    clock.mockReturnValue(start + 60_000);
    await Promise.all([
      panel({ kind: 'mixin', of: 'CombustibleMixin' }),
      panel({ kind: 'mixin', of: 'CombustibleMixin' }),
    ]);
    asModule('/platform/idea/hooks/DomainHook', () => WikiApi.forgetComposers());
    await panel({ kind: 'mixin', of: 'CombustibleMixin' });
    expect(spy).toHaveBeenCalledTimes(2);
  });

  describe('⭐ a listed row is one its reader may open (cms /finalize)', () => {
    const HOME_ROW = '/home/alice/thing/lantern';
    const alice = { getIdentityPath: () => '/platform/agent/Avatar/alice' } as unknown as Stuff;
    const bob = { getIdentityPath: () => '/platform/agent/Avatar/bob' } as unknown as Stuff;

    beforeEach(() => {
      vi.mocked(Template.findDescendants).mockResolvedValue([
        template('/stuff/thing/Torch', '/stuff/thing/Torch'),
        template(HOME_ROW, '/stuff/thing/Log'),
      ]);
      vi.spyOn(ParcelApi, 'homePathFor').mockImplementation((key: string | null | undefined) =>
        key === '/platform/agent/Avatar/alice' ? '/home/alice' : key === '/platform/agent/Avatar/bob' ? '/home/bob' : null,
      );
      vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(false);
    });

    const as = (reader: Stuff | null): void => {
      vi.spyOn(ExecutionContextApi, 'getActingAuthor').mockReturnValue(reader);
    };

    it('nobody (the public page) and another player see the count, never the home row', async () => {
      for (const reader of [null, bob]) {
        as(reader);
        const out = await panel({ kind: 'mixin', of: 'CombustibleMixin' });
        expect(out).toContain('Composed here by 2 things');
        expect(out).toContain('/stuff/thing/Torch');
        expect(out).not.toContain('/home/alice');
      }
    });

    it('its owner sees it', async () => {
      as(alice);
      const out = await panel({ kind: 'mixin', of: 'CombustibleMixin' });
      expect(out).toContain(HOME_ROW);
    });

    describe('⭐ a class written under a home is named to its owner alone', () => {
      const HOME_CLASS = '/home/alice/thing/Lantern';
      beforeEach(() => {
        vi.mocked(Template.findDescendants).mockResolvedValue([
          template('/stuff/thing/Torch', '/stuff/thing/Torch'),
          template(HOME_ROW, HOME_CLASS),
        ]);
        vi.mocked(StuffApi.loadClassByPath).mockImplementation(
          async (p: string) => (p === '/stuff/thing/Torch' ? Torch : p === HOME_CLASS ? Log : Rock) as never,
        );
      });

      it('nobody and another player see the count, never the class', async () => {
        for (const reader of [null, bob]) {
          as(reader);
          const out = await panel({ kind: 'mixin', of: 'CombustibleMixin' });
          expect(out).toContain('Composed here by 2 things');
          expect(out).toContain('/stuff/thing/Torch');
          expect(out).not.toContain('/home/alice');
        }
      });

      it('its owner sees it', async () => {
        as(alice);
        const out = await panel({ kind: 'mixin', of: 'CombustibleMixin' });
        expect(out).toContain(HOME_CLASS);
      });
    });

    it('the composers answer is the component\'s alone — no script asks it', async () => {
      await expect((async () => WikiApi.composersOf(['CombustibleMixin'], 40))()).rejects.toThrow(/denied _?WikiApi\.composersOf/);
    });
  });
});

describe('the command panel — what can I type, and what gates it', () => {
  it('names the verbs, subcommands and validators', async () => {
    vi.spyOn(CommandApi, 'getCommand').mockReturnValue({
      verbs: ['plant'],
      description: 'Put a seed in the ground',
      subcommands: { here: {} },
      validators: ['/lib/command/validators/requiresAnimate'],
    } as never);
    const out = await panel({ kind: 'command', of: 'platform/cmd/inventory/planting/plant.yaml' });
    expect(out).toContain('plant');
    expect(out).toContain('Put a seed in the ground');
    expect(out).toContain('here');
    expect(out).toContain('requiresAnimate');
  });

  it('says "nothing" when a verb is ungated', async () => {
    vi.spyOn(CommandApi, 'getCommand').mockReturnValue({
      verbs: ['look'],
      description: '',
    } as never);
    expect(await panel({ kind: 'command', of: 'platform/cmd/perception/look.yaml' })).toContain(
      '(nothing)',
    );
  });

  it('a renamed spec is a note, not a failure', async () => {
    vi.spyOn(CommandApi, 'getCommand').mockReturnValue(null);
    expect(await panel({ kind: 'command', of: 'gone.yaml' })).toContain(
      'no command spec',
    );
  });

  it('infers the kind from a `.yaml` reference', async () => {
    vi.spyOn(CommandApi, 'getCommand').mockReturnValue({
      verbs: ['x'],
    } as never);
    expect(await panel({ of: 'a/b.yaml' })).toContain('x');
  });
});

describe('⭐ a spoiler-declared field is gated ON A REAL RENDER (27)', () => {
  let renderer: WikiRenderer;
  let reader: Stuff;

  /** Drive the whole pipeline, component included. */
  async function render(body: string): Promise<string> {
    const raw = ProxyApi.unwrap(
      renderer as unknown as Stuff,
    ) as unknown as WikiRenderer;
    return ExecutionContextApi.runRoot(null, 'wiki.read', async () => {
      ExecutionContextApi.tagActingAuthor(reader);
      return (await raw.render(body)).body;
    }, { acting: { boundary: 'test' } });
  }

  beforeEach(() => {
    renderer = makeStuff(() => new WikiRenderer());
    reader = makeStuff(() => new Principal()) as unknown as Stuff;
    vi.spyOn(Template, 'findByPath').mockResolvedValue(
      template('/stuff/agent/mimic', '/platform/agent/Mimic', {
        mass: 40,
        fireVulnerability: 'catastrophic',
      }),
    );
    vi.spyOn(StuffApi, 'loadClassByPath').mockResolvedValue(Mimic as never);
    // Resolve the real component module by path.
    vi.spyOn(StuffApi, 'resolveExport').mockImplementation(
      async (path: string, name: string) =>
        path === '/lib/wiki/components/composition' && name === 'component'
          ? (composition as never)
          : null,
    );
  });

  it('OMITS the spoilery field for a reader below its level', async () => {
    // Asserted on the emitted STRING of a real render — not on a tag
    // scan, and not on the component's own output. What matters is
    // what crosses the wire.
    vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(false);
    vi.spyOn(AccessApi, 'canMutateZone').mockResolvedValue(false);
    vi.spyOn(AccessApi, 'can').mockResolvedValue(false);
    vi.spyOn(ShellApi, 'resolveSetting').mockReturnValue(3 as unknown as never);

    const out = await render('<composition of="/stuff/agent/mimic"/>');
    expect(out).toContain('mass');
    expect(out).not.toContain('fireVulnerability');
    // ⭐ And the VALUE, which is the thing worth hiding. The panel now
    // carries real values, so this is the assertion the per-field
    // level was written for — it used to be guarding the word
    // "persistent".
    expect(out).not.toContain('catastrophic');
  });

  it('TAGS it for a reader who may see it but did not ask to', async () => {
    // Ceiling 3 = the owner role on the /wiki root (wizard-axis D6).
    vi.spyOn(StuffApi, 'singleton').mockResolvedValue(reader as never);
    vi.spyOn(AccessApi, 'canMutateZone').mockResolvedValue(true);
    vi.spyOn(ShellApi, 'resolveSetting').mockReturnValue(0 as unknown as never);

    const out = await render('<composition of="/stuff/agent/mimic"/>');
    expect(out).toContain('fireVulnerability');
    expect(out).toContain('catastrophic');
    expect(out).toContain('<spoiler level="3">');
  });

  it('shows it plainly to a reader who asked for everything', async () => {
    vi.spyOn(StuffApi, 'singleton').mockResolvedValue(reader as never);
    vi.spyOn(AccessApi, 'canMutateZone').mockResolvedValue(true);
    vi.spyOn(ShellApi, 'resolveSetting').mockReturnValue(3 as unknown as never);

    const out = await render('<composition of="/stuff/agent/mimic"/>');
    expect(out).toContain('fireVulnerability');
    expect(out).toContain('catastrophic');
    expect(out).not.toContain('<spoiler');
  });

  it('⚠ hides the field NAME too, not just its value', async () => {
    // On a creature whose fireVulnerability is a spoiler, the
    // EXISTENCE of that field is the reveal as much as its value.
    vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(false);
    vi.spyOn(AccessApi, 'canMutateZone').mockResolvedValue(false);
    vi.spyOn(AccessApi, 'can').mockResolvedValue(false);
    vi.spyOn(ShellApi, 'resolveSetting').mockReturnValue(3 as unknown as never);
    const out = await render('<composition of="/stuff/agent/mimic"/>');
    expect(out.toLowerCase()).not.toContain('vulnerab');
  });

  it('⭐ the component itself never learns who is reading', async () => {
    // C1 in practice. The gating above happened entirely in the
    // pipeline; this file contains no capability check at all.
    const source = composition.render.toString();
    expect(source).not.toMatch(/isWizard|canMutateZone|getActingAuthor|ceiling/);
  });
});

describe('SpoilerLevels.ofField — the one seam', () => {
  it('reads a declared level', () => {
    expect(SpoilerLevels.ofField(Mimic, 'fireVulnerability')).toBe(3);
  });

  it('⚠ an UNDECLARED field is level 0 — open, deliberately', () => {
    // A reveal system defaulting to reveal. Default-spoiler would
    // empty every panel until several hundred mundane fields were
    // tagged, and would train authors to tag reflexively.
    expect(SpoilerLevels.ofField(Mimic, 'mass')).toBe(0);
    expect(SpoilerLevels.ofField(Oak, 'density')).toBe(0);
  });

  it('an unknown field is 0, not a throw', () => {
    expect(SpoilerLevels.ofField(Mimic, 'nosuchfield')).toBe(0);
  });

  it('a non-class is 0', () => {
    expect(SpoilerLevels.ofField(null, 'x')).toBe(0);
    expect(SpoilerLevels.ofField({}, 'x')).toBe(0);
  });

  it('⭐ property-level merge: a subclass adds `spoiler` and keeps `persistent`', () => {
    // Why `spoiler` needed no new mechanism — `getAllFieldMeta` already
    // merges per property, so a subclass tagging a field its base
    // declares persistent gets both.
    class Base extends Idea {
      static fieldMeta: FieldMeta = { weakness: { persistent: true } };
    }
    class Derived extends Base {
      static fieldMeta: FieldMeta = { weakness: { spoiler: 2 } };
    }
    const merged = MixinApi.getAllFieldMeta(Derived);
    expect(merged.weakness?.persistent).toBe(true);
    expect(merged.weakness?.spoiler).toBe(2);
    expect(SpoilerLevels.ofField(Derived, 'weakness')).toBe(2);
  });
});

describe('the node shape', () => {
  it('returns MML nodes, never a string', async () => {
    vi.spyOn(Template, 'findByPath').mockResolvedValue(
      template('/stuff/idea/x', '/nature/idea/material/Oak'),
    );
    vi.spyOn(StuffApi, 'loadClassByPath').mockResolvedValue(Oak as never);
    const nodes = await composition.render({ of: '/stuff/idea/x' }, [], ctx);
    expect(Array.isArray(nodes)).toBe(true);
    for (const n of nodes as MmlNode[]) {
      expect(['text', 'tag']).toContain(n.kind);
    }
  });

  it('reads the budget without spending it (D-5)', async () => {
    vi.spyOn(Template, 'findDescendants').mockResolvedValue([]);
    const budget = new RenderBudget();
    await composition.render({ kind: 'mixin', of: 'XMixin' }, [], { budget });
    expect(budget.getComponentCount()).toBe(0);
  });
});

/**
 * ⭐ **Name and value can carry different levels.**
 *
 * The distinction: a field's EXISTENCE is schema and its VALUE is
 * content. "This material has a density" is what `help` and the
 * generated API docs publish anyway; `750 kg/m³` is the part worth
 * working for. Split, a reader gets the property list with the numbers
 * collapsed instead of a table of blanks that says nothing about what
 * is there to find.
 */
describe('per-cell reveal levels', () => {
  beforeEach(() => {
    vi.spyOn(Template, 'findByPath').mockResolvedValue(
      template('/nature/idea/material/timber', '/nature/idea/material/Timber', TIMBER_DATA),
    );
    vi.spyOn(StuffApi, 'loadClassByPath').mockResolvedValue(Timber as never);
  });

  /** The row whose first text anywhere inside it is `label`. */
  async function rowFor(label: string): Promise<MmlNode> {
    const nodes = await composition.render(
      { kind: 'template', of: '/nature/idea/material/timber' },
      [],
      ctx,
    );
    const rows: MmlNode[] = [];
    const walk = (ns: readonly MmlNode[]): void => {
      for (const n of ns) {
        if (n.kind !== 'tag') continue;
        if (n.tag === 'tr') rows.push(n);
        walk(n.children);
      }
    };
    walk(nodes);
    const hit = rows.find((r) => JSON.stringify(r).includes(`"${label}"`));
    expect(hit, `no row for ${label}`).toBeDefined();
    return hit!;
  }

  /** `[tag, …]` of a node's direct children. */
  function childTags(node: MmlNode): string[] {
    if (node.kind !== 'tag') return [];
    return node.children.map((c) => (c.kind === 'tag' ? c.tag : 'text'));
  }

  it('wraps only the VALUE cell when the name is declared lower', async () => {
    const tr = await rowFor('density');
    // Structural, not a substring match: the row's own children are
    // the bare label cell and a WRAPPED value cell.
    expect(childTags(tr)).toEqual(['td', 'spoiler']);
    const [label, wrapped] = (tr as Extract<MmlNode, { kind: 'tag' }>).children;
    expect(JSON.stringify(label)).toContain('density');
    expect(JSON.stringify(wrapped)).toContain('750');
    expect(childTags(wrapped!)).toEqual(['td']);
  });

  it('⭐ an unsplit field still hides NAME AND VALUE together', async () => {
    // The conservative default, and the reason it is the default: on a
    // creature whose `fireVulnerability` is a spoiler, knowing it HAS
    // one is most of the information. So the `tr` sits INSIDE the
    // spoiler rather than containing one.
    const tr = await rowFor('weakness');
    expect(childTags(tr)).toEqual(['td', 'td']);
    const nodes = await composition.render(
      { kind: 'template', of: '/nature/idea/material/timber' },
      [],
      ctx,
    );
    const flat = JSON.stringify(nodes);
    // The label is inside the spoiler's subtree, which is what the
    // split case is NOT.
    expect(flat).toMatch(/"tag":"spoiler"[\s\S]*?weakness/);
  });

  it('⚠ clamps a name level declared ABOVE its value', async () => {
    // A name more secret than the thing it names would render as a
    // value in a row with no label. `ofFieldName` refuses it rather
    // than trusting the declaration.
    expect(SpoilerLevels.ofFieldName(Timber, 'inverted')).toBe(1);
    expect(SpoilerLevels.ofField(Timber, 'inverted')).toBe(1);
  });

  it('an undeclared name level follows its value', async () => {
    expect(SpoilerLevels.ofFieldName(Timber, 'weakness')).toBe(1);
    expect(SpoilerLevels.ofFieldName(Timber, 'density')).toBe(0);
  });
});

/**
 * ⚠ Nested authored values, found on a live page: a bullfrog's
 * `vitalProfile` rendered `coreTemperature: [object Object],
 * heartRate: [object Object]` — the one field on the page actually
 * worth reading, and the panel could say nothing about it.
 */
describe('nested values are spelled out, to a floor', () => {
  class Frog extends Idea {
    static fieldMeta: FieldMeta = {
      vitals: { persistent: true },
      deep: { persistent: true },
      empty: { persistent: true },
    };
  }

  async function frogPanel(data: Record<string, unknown>): Promise<string> {
    vi.spyOn(Template, 'findByPath').mockResolvedValue(
      template('/nature/idea/species/frog', '/platform/agent/Frog', data),
    );
    vi.spyOn(StuffApi, 'loadClassByPath').mockResolvedValue(Frog as never);
    return panel({ kind: 'template', of: '/nature/idea/species/frog' });
  }

  it('renders one level of nesting rather than [object Object]', async () => {
    const out = await frogPanel({
      vitals: { heartRate: { baseline: 50, survivableMax: 120 } },
    });
    expect(out).not.toContain('object Object');
    expect(out).toContain('heartRate');
    expect(out).toContain('baseline 50');
    expect(out).toContain('survivableMax 120');
  });

  it('⚠ elides past the depth floor — a row is not a data dump', async () => {
    const out = await frogPanel({ deep: { a: { b: { c: { d: 1 } } } } });
    expect(out).toContain('…');
    expect(out).not.toContain('object Object');
  });

  it('omits a field whose nested value is entirely empty', async () => {
    const out = await frogPanel({ empty: { a: null, b: '' } });
    expect(out).not.toContain('empty');
  });
});
