/**
 * EmbodyController — the `embody` verb's step model. Drives execute()
 * through the steps and asserts draft mutations + the emitted
 * char-gen-state frames, with the heavy bits mocked: the species lookup
 * (no bootstrap), the culture and its name bank (the shipped Terminus rows,
 * read off disk and kept as the store would serve them), the scene emit (capture),
 * and the commit (wiring only). The real commit + spawn is an
 * integration concern.
 */

import "../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import EmbodyConfirmController from '../EmbodyConfirmController';
import EmbodyController, {
  FIELDS,
  FIELD_ORDER,
} from '../EmbodyController';
import Login from '../../../Login';
import Interactive from '../../../Interactive';
import Species from '../../../../../lib/species/Species';
import Person from '../../../species/Person';
import Material from '../../../../../lib/material/Material';
import { Quantity } from '../../../../../lib/quantity';
import { StuffApi } from '../../../../../api/stuff';
import { MessageApi } from '../../../../../api/message';
import { makeStuff } from '../../../../../lib/security/__tests__/test-setup';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import type {
  CharGenStatePayload,
  CharGenFieldState,
} from '@saxonberg/types';
import { TestHarnessApi } from '../../../../../api/test-harness';
import { CultureApi } from '../../../../../api/culture';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';

const SAPIENS_PATH =
  '/stuff/idea/species/animalia/chordata/mammalia/primates/hominidae/homo/sapiens';
const ELF_PATH =
  '/stuff/idea/species/animalia/chordata/mammalia/primates/hominidae/homo/longaevus';
const FLESH_PATH = '/stuff/idea/material/flesh';
const TERMINUS = '/culture/terminus/cultures/terminus';
const TERMINUS_BANK = '/culture/terminus/name-banks/terminus';
const CULTURES_PACK = fileURLToPath(new URL('../../../../../../../../content/cultures/content/', import.meta.url));
const shipped = (rel: string): Record<string, unknown> =>
  YAML.parse(readFileSync(CULTURES_PACK + rel, 'utf8')) as Record<string, unknown>;

/** Every name Terminus's shipped bank holds, by half. */
function terminusNames(part: 'given' | 'surname'): string[] {
  return CultureApi.nameBanks().need(TERMINUS_BANK).entries().filter((e) => e.part === part).map((e) => e.entry.name);
}

function fakeUser(): unknown {
  return { _id: 'u1', playerIds: [] as string[] };
}

describe('EmbodyController step model', () => {
  let login: Login;
  let ctrl: EmbodyController;
  let ctx: CommandContext;
  let frames: CharGenStatePayload[];

  beforeEach(() => {
    vi.restoreAllMocks();
    CultureApi.cultures().forget();
    CultureApi.nameBanks().forget();
    EmbodyController.resetConfigCache();
    // The upbringing's culture and its bank, as the store serves them.
    CultureApi.cultures().remember(TERMINUS, CultureApi.cultures().parse(shipped('terminus/cultures/terminus.yaml'), TERMINUS));
    CultureApi.nameBanks().remember(
      TERMINUS_BANK,
      CultureApi.nameBanks().parse(shipped('terminus/name-banks/terminus.yaml'), TERMINUS_BANK),
    );

    const interactive = makeStuff(
      () => new Interactive('s', 'sess', fakeUser() as never),
    );
    login = makeStuff(() => new Login(interactive));
    login.setCharacterDraft({ realName: 'Bobby' });
    ctrl = makeStuff(() => new EmbodyController());

    // A fake human species so the species lookup + sex applicability
    // resolve without a bootstrapped world / DB.
    const species = makeStuff(() => new Person());
    species.setBinomial('Homo sapiens');
    species.setSexDeterminationSystem('dioecious');
    species.setCommonNames(['human']);
    species.setLongDescription('an ordinary-looking person');
    // Real fields so the derived dossier is exercised.
    species.setLifespanMax(120);
    species.setSenses({
      vision: { scotopicMin: 'pitch-black', photopicMax: 'bright', bandShift: -1 },
    });
    // A real Material behind the species, so the dossier's Composition
    // section builds and the reveal levels it carries are exercised.
    const flesh = makeStuff(() => new Material());
    flesh.setName('flesh');
    flesh.setDensity(Quantity.of(1010, 'kg/m³'));
    // No setter for this one — it is a hydrator-populated field, so the
    // test writes it the way the applier would.
    species._defaultMaterialPath = FLESH_PATH;

    // A second people, so a suggestion is seen not to follow the species.
    const elf = makeStuff(() => new Person());
    elf.setBinomial('Homo longaevus');
    elf.setSexDeterminationSystem('dioecious');
    elf.setCommonNames(['elf']);
    vi.spyOn(StuffApi, 'singleton').mockImplementation(async (p: string) => {
      if (p === SAPIENS_PATH) return species as never;
      if (p === ELF_PATH) return elf as never;
      if (p === FLESH_PATH) return flesh as never;
      return undefined as never;
    });

    frames = [];
    vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
      const b: Record<string, unknown> = {};
      b.topic = () => b;
      b.toSelf = () => b;
      b.payload = (p: unknown) => {
        frames.push(p as CharGenStatePayload);
        return b;
      };
      b.send = () => {};
      return b as never;
    });
    ctx = {
      commandGiver: login as never,
      interactive,
      note: vi.fn(),
    } as unknown as CommandContext;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  /** `embody confirm` is its own controller (W7c); everything else edits. */
  function run(rest: string): Promise<void> {
    if (rest === 'confirm') {
      return TestHarnessApi.actAs(ctx.commandGiver, () => makeStuff(() => new EmbodyConfirmController()).execute({} as never, ctx));
    }
    return TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute({ rest } as EmbodyModelLike, ctx));
  }
  type EmbodyModelLike = CommandModel & { rest?: string };

  /**
   * One field off the latest frame. The payload is a projected LIST now,
   * not one option array per field, so a test names the field it means
   * exactly the way the client does.
   */
  function field(name: string): CharGenFieldState {
    const f = frames.at(-1)!.fields.find((x) => x.field === name);
    if (!f) throw new Error(`no '${name}' field on the frame`);
    return f;
  }

  it('species options carry a structured dossier derived from the model', async () => {
    await run(''); // bare embody → full draft state
    const human = field('species').options!.find((o) => o.value === 'human');
    const dossier = human?.dossier;
    expect(dossier?.binomial).toBe('Homo sapiens');
    // Classification ladder derived from the taxonomic template path.
    const classification = dossier?.sections.find(
      (s) => s.heading === 'Classification',
    );
    expect(classification?.rows).toContainEqual({
      label: 'Kingdom',
      value: 'Animalia',
    });
    expect(classification?.rows).toContainEqual({ label: 'Genus', value: 'Homo' });
    // Biology from real Species fields (lifespan + dark-adapted vision).
    const biology = dossier?.sections.find((s) => s.heading === 'Biology');
    expect(biology?.rows).toContainEqual({
      label: 'Lifespan',
      value: '~120 years',
    });
    expect(
      biology?.rows.find((r) => r.label === 'Vision')?.value,
    ).toMatch(/dark-adapted/);
  });

  /**
   * ⭐ The reveal level survives the char-gen boundary.
   *
   * `Material.fieldMeta` declares `density`/`edibility` at `spoiler: 1`
   * so the level follows the field wherever it surfaces. The dossier
   * used to drop it, which made char-gen render expanded what the wiki
   * renders collapsed — char-gen sitting BESIDE the reveal model rather
   * than inside it.
   *
   * ⚠ Level 1 is collapsed-by-default, NOT forbidden. This asserts the
   * level is carried, not that the row is withheld.
   */
  it('composition rows carry the reveal level declared on fieldMeta', async () => {
    await run('');
    const dossier = field('species').options!.find(
      (o) => o.value === 'human',
    )?.dossier;
    const comp = dossier?.sections.find((s) => s.heading === 'Composition');

    expect(comp?.rows.find((r) => r.label === 'Density')).toEqual({
      label: 'Density',
      value: '1010 kg/m³',
      spoiler: 1,
    });
    expect(comp?.rows.find((r) => r.label === 'Edible')?.spoiler).toBe(1);
    // Level 0 rows carry no marker at all — absent, not `spoiler: 0`, so
    // a renderer's truthiness check is the whole rule.
    expect(comp?.rows.find((r) => r.label === 'Tissue')).toEqual({
      label: 'Tissue',
      value: 'flesh',
    });
  });

  it('bare embody emits species options with everything still missing', async () => {
    await run('');
    expect(field('species').options!.map((o) => o.value)).toContain('human');
    // No species yet → sex is not applicable. ⭐ The field is still
    // EMITTED, carrying `applicable: false`, rather than being signalled
    // by an empty option array — the client needs to tell "no sexes for
    // this species" from "sexes not authored yet".
    expect(field('sex').applicable).toBe(false);
    expect(field('sex').options).toBeUndefined();
    expect(frames.at(-1)!.missing).toContain('species');
  });

  it('setting a field records it and surfaces the dependent options', async () => {
    await run('species human');
    const draft = login.getCharacterDraft()!;
    expect(draft.speciesKey).toBe('human');
    expect(draft.speciesPath).toBe(SAPIENS_PATH);
    // Species is set → no longer missing; sex now applies (xy-ish mock).
    expect(frames.at(-1)!.missing).not.toContain('species');
    expect(field('sex').applicable).toBe(true);
    expect(field('sex').options!.length).toBeGreaterThan(0);
    // The pick rides the field it belongs to; there is no separate
    // `picks` object to disagree with it.
    expect(field('species').value).toBe('human');
  });

  /**
   * ⭐⭐ The property that justifies the projected payload at all.
   *
   * Before this shape, a new char-gen concept was three edits — the
   * `FIELDS` table, the payload assembly, and the client's
   * `optionsFor(field)` switch. The claim now is that it is ONE: an
   * entry in the table. These tests are that claim, asserted rather
   * than asserted-about.
   */
  describe('the payload is projected from the FIELDS table', () => {
    const ADDED = 'favourite_colour';

    afterEach(() => {
      // The table is module state shared by every test in this file.
      delete (FIELDS as Record<string, unknown>)[ADDED];
      const at = FIELD_ORDER.indexOf(ADDED as never);
      if (at >= 0) FIELD_ORDER.splice(at, 1);
    });

    it('a field added to the table reaches the wire with no emitter edit', async () => {
      (FIELDS as Record<string, unknown>)[ADDED] = {
        kind: 'choose-one',
        label: 'favourite colour',
        applicable: () => true,
        isSet: () => false,
        display: () => undefined,
        options: () => [{ value: 'red', label: 'Red' }],
        validate: () => undefined,
        apply: () => {},
      };
      FIELD_ORDER.push(ADDED as never);

      await run('');

      // It is on the wire, carrying the table's OWN descriptors — the
      // projector hardcodes neither the key, the kind, nor the label.
      const added = field(ADDED);
      expect(added.kind).toBe('choose-one');
      expect(added.label).toBe('favourite colour');
      expect(added.options!.map((o) => o.value)).toEqual(['red']);
      // And it gates confirm, because `missing` reads the same table.
      expect(frames.at(-1)!.missing).toContain(ADDED);
    });

    it('emits every settable field in canonical order, each self-describing', async () => {
      await run('');
      const frame = frames.at(-1)!;
      expect(frame.fields.map((f) => f.field)).toEqual(FIELD_ORDER);
      for (const f of frame.fields) {
        expect(f.kind).toBeTruthy();
        expect(f.label).toBeTruthy();
      }
    });

    it('the name field carries its suggestion, which is the two-input signal', async () => {
      await run('species human');
      const name = field('name');
      expect(name.kind).toBe('text');
      // ⚠ The surname's PRESENCE is what tells a renderer to draw two
      // inputs. There is deliberately no second mechanism for it, so a
      // test that stops asserting this is how the duplication returns.
      expect(name.suggestion?.name).toBeTruthy();
      expect(frames.at(-1)!.suggestion).toEqual(name.suggestion);
    });
  });

  /**
   * ⭐⭐ A player may not choose `it/its` for themselves — but the
   * `Pronouns` ENUM keeps it, because that is the world's pronoun
   * vocabulary and the parser resolves "take it" against it. Removing
   * it there would break referring to a chair.
   *
   * ⚠ The roster and the validator read the SAME array, so this also
   * refuses the command-line path. A test that only checked the option
   * list would miss a bare-client player typing it directly.
   */
  it('offers he/she/they for a character and refuses it/its', async () => {
    await run('species human');
    const values = field('pronouns').options!.map((o) => o.value);
    expect(values).toEqual(['he', 'she', 'they']);

    await run('pronouns it');
    expect(login.getCharacterDraft()!.pronouns).toBeUndefined();
    expect(frames.at(-1)!.error?.field).toBe('pronouns');
  });

  it('re-picking the same species does NOT wipe downstream fields', async () => {
    await run('species human');
    await run('sex female');
    expect(login.getCharacterDraft()!.sex).toBe('female');
    // Live-fire re-set of the unchanged species must be idempotent.
    await run('species human');
    expect(login.getCharacterDraft()!.sex).toBe('female');
  });

  it('rejects an unknown species with a field-scoped error and no pick', async () => {
    await run('species wombat');
    expect(login.getCharacterDraft()!.speciesKey).toBeUndefined();
    expect(frames.at(-1)!.error?.field).toBe('species');
    expect(frames.at(-1)!.error?.message).toMatch(/unknown species/i);
    expect(ctx.note).toHaveBeenCalled();
  });

  it('a full draft reports nothing missing, and confirm commits', async () => {
    const commit = vi
      .spyOn(EmbodyController.prototype, 'commit')
      .mockResolvedValue(undefined);

    await run('species human');
    await run('sex female');
    const sug = login.getCharacterDraft()!.suggestion!;
    await run(`name ${[sug.name, sug.surname].filter(Boolean).join(' ')}`);
    await run('pronouns she');

    const draft = login.getCharacterDraft()!;
    expect(draft.sex).toBe('female');
    expect(draft.name?.[0]?.toLowerCase()).toBe('b'); // 'Bobby' → B-name
    expect(draft.pronouns).toBe('she');
    expect(frames.at(-1)!.missing).toEqual([]);

    await run('confirm');
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it('confirm with missing fields errors instead of committing', async () => {
    const commit = vi
      .spyOn(EmbodyController.prototype, 'commit')
      .mockResolvedValue(undefined);
    await run('species human');
    await run('confirm');
    expect(commit).not.toHaveBeenCalled();
    expect(frames.at(-1)!.error?.message).toMatch(/still to choose/i);
  });

  it('name reroll produces a fresh suggestion from the culture\'s bank', async () => {
    await run('species human');
    await run('name reroll');
    const after = login.getCharacterDraft()!.suggestion?.name;
    expect(terminusNames('given')).toContain(after);
  });

  /**
   * ⭐⭐ Drive step 1, by unit test: names follow culture, never species.
   * A suggestion is there before any species is picked, the hint names
   * Terminus word for word (ruling 31), and ten rerolls across two species
   * all land in Terminus's bank.
   */
  it("⭐ names come from Terminus's bank from the start, whatever the species", async () => {
    await run('');
    const name = field('name');
    expect(name.applicable).toBe(true);
    expect(name.hint).toBe("Suggested from your account name and Terminus's names.");
    expect(terminusNames('given')).toContain(name.suggestion?.name);

    const given = terminusNames('given');
    const surnames = terminusNames('surname');
    for (const species of ['human', 'elf']) {
      await run(`species ${species}`);
      for (let i = 0; i < 5; i++) {
        await run('name reroll');
        const sug = login.getCharacterDraft()!.suggestion!;
        expect(given).toContain(sug.name);
        expect(surnames).toContain(sug.surname);
        expect(field('name').hint).toBe("Suggested from your account name and Terminus's names.");
      }
    }
  });

  it('a species change keeps the name the player chose', async () => {
    await run('species human');
    await run('name Alden Reed');
    await run('species elf');
    expect(login.getCharacterDraft()!.name).toBe('Alden');
    expect(login.getCharacterDraft()!.surname).toBe('Reed');
  });

  it('rejects a typed name that fails validation', async () => {
    await run('species human');
    await run('name B0bby'); // digit
    expect(login.getCharacterDraft()!.name).toBeUndefined();
    expect(frames.at(-1)!.error?.field).toBe('name');
    expect(frames.at(-1)!.error?.message).toMatch(/letters/i);
  });
});

describe('EmbodyController.loadConfig — the starting kit (aether-devices D11)', () => {
  // ⚠ The loader copies its keys by name; `startingKit` was left out once
  // and every new player arrived with no phone (the drive's first run).
  it('carries the starting kit: a bound Hollis Pal, into a pocket', async () => {
    const { default: EmbodyController } = await import('../EmbodyController');
    const kit = EmbodyController.loadConfig().startingKit ?? [];
    expect(kit).toContainEqual({ item: '/stuff/thing/gear/hollis-pal', bound: true, into: 'pocket' });
  });
});
