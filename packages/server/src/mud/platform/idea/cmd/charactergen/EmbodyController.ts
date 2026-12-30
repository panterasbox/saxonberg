/**
 * EmbodyController — the char-gen verb (`embody`), the real command
 * handler for character creation.
 *
 * Char-gen is a DRAFT STATE MACHINE, not a step flow. Each
 * `embody <field> <value>` (species / sex / name / pronouns)
 * validates + sets that field on the Login's `CharacterDraft` and
 * re-emits the FULL state (`session.identity`) — every field's
 * options + the current picks + what's missing. There is no server-side
 * "current step"; layout/flow is entirely the client's (so single-page
 * vs multi-step is a pure client change). `embody confirm` is its own
 * controller (`EmbodyConfirmController`, controller-liquidity W7c — the
 * commit is a different act from editing the draft): it gates on
 * nothing-missing, then runs the atomic commit here ({@link commit}):
 * clone + dress the Avatar, register ownership, hand off.
 *
 * The rosters (species / pronouns) and the one plain outfit are CONTENT
 * (`config/char-gen.yaml`), loaded + cached here — not a switch. The
 * name is suggested from the bank of the culture the config raises every
 * new player in (`upbringing.culture` → its `naming.bank`, a `NameBank`
 * document) — names follow culture, never species.
 * No new Api: this is a controller calling the security-threaded Apis.
 */

import { SEXES_BY_SYSTEM } from "../../../../lib/species/SexDetermination";
import { SecurityApi } from "../../../../api/security";
import { TemplatePaths } from "../../../../lib/paths";
import { CommandController } from "../../../../lib/command/CommandController";
import type { CommandContext, CommandModel } from "../../../../api/command";
import { MessageApi } from "../../../../api/message";
import { Mml } from "../../../../api/mml";
import { StuffApi } from "../../../../api/stuff";
import { AppApi } from "../../../../api/app";
import { ModerationApi } from "../../../../api/moderation";
import { Currency, BankingApi, Money } from "../../../../api/banking";
import { ConnectionApi } from "../../../../api/connection";
import { MixinApi } from "../../../../api/mixin";
import { ContractApi } from "../../../../api/contract";
import { AppSettingKeys } from "../../../../lib/config/AppSettings";
import { Template } from "../../../../lib/stuff/Template";
import Avatar from "../../../../lib/character/Avatar";
import type { ArrivalWatching } from "../../../../lib/connection/Player";
import type PrimaryAvatar from "../../../agent/PrimaryAvatar";
import type { StartingKitEntry } from "../../../agent/PrimaryAvatar";
import Login from "../../Login";
import type { CharacterDraft } from "../../Login";
import type Species from "../../../../lib/species/Species";
import type {
  CharGenOption,
  CharGenFieldKind,
  CharGenFieldState,
  CharGenStatePayload,
  SpeciesDossier,
} from "@saxonberg/types";
import { Pronouns, PRONOUN_LABELS } from "@saxonberg/types";

/**
 * The settable char-gen field keys.
 *
 * ⭐ **Server-internal, deliberately.** This used to be an exported
 * closed union on the wire, which meant the payload named every field
 * twice — once here and again as a `<field>Options` array — and made a
 * new concept a `types` change plus a client change. The wire now
 * carries `CharGenFieldState[]` with a plain-string key, so this union
 * is only the local `FIELDS` table's index type and widening it costs
 * nobody outside this file.
 */
type CharGenField = "species" | "sex" | "name" | "pronouns";
import { SpeciesApi } from "../../../../api/species";
import { CultureApi } from "../../../../api/culture";
import { SourceTreeApi } from "../../../../api/source-tree";
import { WorldClockApi } from "../../../../api/worldclock";

/**
 * Pronoun options for a PLAYER CHARACTER.
 *
 * Derived from the `Pronouns` enum (the single source of truth for the
 * values); the display labels are colocated with the enum.
 *
 * ⚠⚠ **`it/its` is excluded here and MUST stay in the enum.** The two
 * are different questions. The enum is the world's pronoun vocabulary —
 * the command parser resolves "take it", and objects, animals and
 * constructs are referred to that way all the time. Removing it there
 * would break referring to a chair.
 *
 * What this list governs is narrower: what a person may choose for
 * *themselves* at intake. ⭐ Because `pronouns.validate` checks against
 * this same array, the roster and the gate cannot drift — dropping an
 * option here also refuses `embody pronouns it` from the command line,
 * with no second list to keep in step.
 */
const PLAYER_PRONOUNS: readonly Pronouns[] = [
  Pronouns.He,
  Pronouns.She,
  Pronouns.They,
];

const PRONOUN_OPTIONS: CharGenOption[] = PLAYER_PRONOUNS.map((v) => ({
  value: v,
  label: PRONOUN_LABELS[v] ?? v,
}));

export interface EmbodyModel extends CommandModel {
  /** The raw `<field> <value...>` tail; split inside execute. */
  rest?: string;
  /** `embody confirm --watch <program> --<carrier>` (stream arrival D4). */
  watch?: string;
  twitch?: boolean;
  youtube?: boolean;
  kick?: boolean;
}

// ---- Content config (rosters) -------------------------------------

interface SpeciesRosterEntry {
  key: string;
  path: string;
  label: string;
  description: string;
  /** Optional illustration URL; absent until image assets ship. */
  image?: string;
}
/** Where every new player is raised (culture-language ruling 31): Terminus. */
interface CharGenUpbringing {
  /** The culture row — its name bank suggests the name. */
  culture: string;
  /** The locality the upbringing records. */
  locality: string;
}
interface CharGenConfig {
  species: SpeciesRosterEntry[];
  /** The upbringing every new player is given (no choice at alpha). */
  upbringing?: CharGenUpbringing;
  /** What every new character (and every guest) wears — garment paths. */
  startingOutfit?: string[];
  /** What every new character is handed after dressing (aether-devices D11). */
  startingKit?: StartingKitEntry[];
}

// ---- Name validation ----------------------------------------------
// Two guards, two jobs (moderation-go-live C2): the reserved words below
// keep a character from impersonating the server; the host's filter
// (`ModerationApi.hostFilterRefusal`) keeps the host's words out of a name.

const NAME_DENYLIST = ["admin", "system", "moderator", "null", "root"];
const NAME_RE = /^\p{L}+(?:[-'\p{L}]*\p{L})?$/u;

/**
 * Reserved against a real character. The denylist plus the guest
 * reserved word — referenced from `Login` (the guest-mint site) so the
 * impersonation guard stays in lock-step with the guest name generator
 * (no drift). Exact word only; fuzzy/homoglyph near-misses are out of
 * scope.
 */
function isReservedName(lower: string): boolean {
  return (
    NAME_DENYLIST.includes(lower) ||
    lower === Login.GUEST_RESERVED_WORD.toLowerCase()
  );
}

/** Inclusive name-length bounds — operator-tunable via app-settings, with
 * a fallback to the historical 2–24 when read before the cache is warmed. */
function nameLengthBounds(): { min: number; max: number } {
  const read = (key: string, fallback: number): number => {
    try {
      const n = Number(AppApi.setting(key));
      return Number.isFinite(n) && n > 0 ? n : fallback;
    } catch {
      return fallback;
    }
  };
  return {
    min: read(AppSettingKeys.chargenNameMinLength, 2),
    max: read(AppSettingKeys.chargenNameMaxLength, 24),
  };
}

function validateNameToken(token: string, label: string): string | undefined {
  const t = token.trim();
  const { min, max } = nameLengthBounds();
  if (t.length < min || t.length > max) {
    return `${label} must be ${min}–${max} characters.`;
  }
  if (!NAME_RE.test(t)) {
    return `${label} may use letters with a single internal hyphen or apostrophe only.`;
  }
  if (isReservedName(t.toLowerCase())) {
    return `'${t}' isn't allowed as a ${label.toLowerCase()}.`;
  }
  return undefined;
}

// ---- Field handlers (a set, not an ordered flow) ------------------

/**
 * ⭐⭐ **This table is the single definition of a char-gen field**, and
 * the wire payload is projected from it by {@link projectFields}.
 *
 * It used to be the single definition of a field's *behaviour* while
 * `emitState` separately hand-assembled the field's *description* — so
 * every new concept was a table entry plus a payload edit plus a client
 * edit, and the client grew an `optionsFor(field)` switch to adapt the
 * mismatch. Adding `kind`/`label` here and projecting closed that gap:
 * **a new field is now one entry in this table and nothing else.**
 *
 * `embody-projection.test.ts` asserts exactly that, by adding a field
 * and checking it reaches the wire with no other edit.
 */
interface FieldHandler {
  /** Which client renderer this field dispatches to. */
  kind: CharGenFieldKind;
  /** Human-facing heading, server-owned so the client holds no copy. */
  label: string;
  /** Whether this field currently applies (e.g. sex only for sexed species). */
  applicable(draft: CharacterDraft, cfg: CharGenConfig): boolean;
  /** Whether the draft has a value for this field. */
  isSet(draft: CharacterDraft): boolean;
  options(draft: CharacterDraft, cfg: CharGenConfig): CharGenOption[];
  /** The current value as a display string, when set. */
  display(draft: CharacterDraft): string | undefined;
  /** Optional one-line note rendered under the field. */
  hint?(draft: CharacterDraft, cfg: CharGenConfig): string | undefined;
  validate(
    value: string,
    draft: CharacterDraft,
    cfg: CharGenConfig,
  ): Promise<string | undefined> | string | undefined;
  apply(
    value: string,
    draft: CharacterDraft,
    cfg: CharGenConfig,
    ctrl: EmbodyController,
  ): Promise<void> | void;
}

/**
 * @internal Exported as a **white-box test seam only**, so
 * `EmbodyController.test.ts` can add a field and prove it reaches the
 * wire with no edit to {@link projectFields}. That property is the
 * entire justification for the projected payload, and a test that
 * cannot add a field cannot assert it.
 *
 * ⚠ No production consumer outside this module. A caller that reads
 * this table instead of the emitted payload is reintroducing the
 * duplication the projection removed.
 *
 * ⚠ The key type stays the narrow union rather than `string`: under
 * `noUncheckedIndexedAccess` a `Record<string, …>` makes every lookup
 * in `projectFields` and `computeMissing` possibly-undefined, which
 * would cost production code seven null-guards to buy a test one cast.
 * The test casts.
 */
export const FIELDS: Record<CharGenField, FieldHandler> = {
  species: {
    kind: "choose-one",
    label: "species",
    applicable: () => true,
    isSet: (d) => !!d.speciesPath,
    display: (d) => d.speciesCommonName ?? d.speciesKey,
    options: (_d, cfg) =>
      cfg.species.map((s) => {
        // The dossier for this species, warmed by ensureSpeciesCards (built
        // by SpeciesApi). `image` is the bucket-relative key hanging on the
        // Species NOW (Visible.getIllustration — a sync lookup, read at
        // render so an approval shows), the config roster as fallback; the
        // client prepends MEDIA_BASE_URL.
        const card = EmbodyController.getSpeciesCard(s.path);
        const species = StuffApi.findByTemplatePath<Species>(s.path);
        return {
          value: s.key,
          label: s.label,
          description: s.description,
          image: species?.getIllustration() ?? s.image ?? null,
          dossier: card?.dossier,
        };
      }),
    validate: (v, _d, cfg) =>
      cfg.species.some((s) => s.key === v.toLowerCase())
        ? undefined
        : `Unknown species '${v}'. Pick one of the offered options.`,
    apply: async (v, d, cfg) => {
      const entry = cfg.species.find((s) => s.key === v.toLowerCase())!;
      // Idempotent: re-submitting the same species must NOT wipe the
      // downstream picks (only a genuine change cascades).
      const changed = entry.path !== d.speciesPath;
      d.speciesKey = entry.key;
      d.speciesPath = entry.path;
      // Materialize the Species singleton (not a sync registry lookup —
      // the instance may not be cloned yet). Cache the common name + sex
      // system so the sync option builders don't re-resolve.
      const species = await StuffApi.singleton<Species>(entry.path);
      d.speciesCommonName =
        species.getCommonNames()[0] ?? entry.label.toLowerCase();
      d.sexSystem = species.getSexDeterminationSystem();
      // New species → its sex set differs; clear the sex. (Unchanged → keep
      // what the player already chose.) The name stays: it is the culture's.
      if (changed) d.sex = undefined;
    },
  },
  sex: {
    kind: "choose-one",
    label: "sex",
    // Reads the cached sex-determination system the species pick
    // resolved — reliable + sync (no re-materialization here).
    applicable: (d) =>
      !!d.speciesPath && !!d.sexSystem && d.sexSystem !== "none",
    hint: (d) =>
      !d.speciesPath
        ? "Pick a species first."
        : d.sexSystem === "none"
          ? "This species has no sexes."
          : undefined,
    isSet: (d) => !!d.sex,
    display: (d) => (d.sex ? cap(d.sex) : undefined),
    options: (d) =>
      (SEXES_BY_SYSTEM[d.sexSystem ?? ""] ?? []).map((s) => ({ value: s, label: cap(s) })),
    validate: (v, d) => {
      const set = (SEXES_BY_SYSTEM[d.sexSystem ?? ""] ?? []);
      return set.includes(v.toLowerCase())
        ? undefined
        : `Pick one of: ${set.join(", ")}.`;
    },
    apply: (v, d) => {
      d.sex = v.toLowerCase();
    },
  },
  name: {
    kind: "text",
    label: "name",
    /**
     * ⭐ Always open: a name is suggested from the start, from the
     * upbringing's culture — no species needed (names follow culture).
     */
    applicable: () => true,
    isSet: (d) => !!d.name,
    // The joined display name. ⚠ The client does NOT parse this back
    // apart — it composes `embody name <given> <surname>` from its own
    // two inputs, which the `suggestion` shape tells it to show.
    display: (d) =>
      [d.name, d.surname].filter(Boolean).join(" ") || undefined,
    /**
     * Where the suggestion came from, in the server's words (the client
     * never composes one): the account name and the culture's names —
     * *Suggested from your account name and Terminus's names.*
     */
    hint: (d, cfg) => {
      const culture = cfg.upbringing ? CultureApi.cultures().peek(cfg.upbringing.culture) : null;
      return d.suggestion && culture
        ? `Suggested from your account name and ${culture.name}'s names.`
        : undefined;
    },
    // No card options — the client renders editable given/surname fields
    // + a reroll button. `reroll` regenerates the suggestion; any other
    // value is the typed `<given> [surname]`.
    options: () => [],
    validate: (v, _d) => {
      const trimmed = v.trim();
      if (trimmed === "" || trimmed.toLowerCase() === "reroll")
        return undefined;
      // The host's filter reads the whole name, so a word spaced across
      // given name and surname is read as the word it spells.
      if (ModerationApi.hostFilterRefusal(trimmed) !== null) {
        return "That word isn't allowed in shared spaces on this server.";
      }
      const parts = trimmed.split(/\s+/);
      const givenErr = validateNameToken(parts[0]!, "Given name");
      if (givenErr) return givenErr;
      if (parts.length > 1) {
        const surErr = validateNameToken(parts.slice(1).join(" "), "Surname");
        if (surErr) return surErr;
      }
      return undefined;
    },
    apply: async (v, d, cfg, ctrl) => {
      const trimmed = v.trim();
      if (trimmed.toLowerCase() === "reroll") {
        // Regenerate the suggestion and drop the prior pick, so the
        // client refills the boxes from the fresh suggestion.
        await ctrl.refreshSuggestion(d, cfg, true);
        d.name = undefined;
        d.surname = undefined;
        return;
      }
      if (!trimmed) return; // empty submit — ignored.
      const parts = trimmed.split(/\s+/);
      d.name = parts[0];
      d.surname = parts.length > 1 ? parts.slice(1).join(" ") : undefined;
    },
  },
  pronouns: {
    kind: "choose-one",
    label: "pronouns",
    applicable: () => true,
    isSet: (d) => !!d.pronouns,
    display: (d) =>
      PRONOUN_OPTIONS.find((p) => p.value === d.pronouns)?.label ?? d.pronouns,
    options: () => PRONOUN_OPTIONS,
    validate: (v) =>
      PRONOUN_OPTIONS.some((p) => p.value === v.toLowerCase())
        ? undefined
        : `Pick one of: ${PRONOUN_OPTIONS.map((p) => p.value).join(", ")}.`,
    apply: (v, d) => {
      d.pronouns = v.toLowerCase();
    },
  },
};

/**
 * Settable fields in canonical order (drives `missing` + iteration).
 *
 * @internal Exported alongside {@link FIELDS} as the same test seam.
 */
export const FIELD_ORDER: CharGenField[] = [
  "species",
  "sex",
  // ⭐ Pronouns sit WITH sex, not after the name. They answer the same
  // question — how this body is referred to — and separating them put
  // an unrelated text field between two halves of one thought.
  "pronouns",
  "name",
];

/** Required fields still unset for the current draft (sex only if applicable). */
function computeMissing(
  draft: CharacterDraft,
  cfg: CharGenConfig,
): CharGenField[] {
  return FIELD_ORDER.filter(
    (f) => FIELDS[f].applicable(draft, cfg) && !FIELDS[f].isSet(draft),
  );
}

/**
 * Project the {@link FIELDS} table onto the wire.
 *
 * ⭐ The whole point of the generalized payload: this is the ONLY place
 * a field's description is built, and it reads the same handler that
 * owns the field's behaviour. Adding a field to `FIELDS` + `FIELD_ORDER`
 * puts it on the wire with no edit here — which is what
 * `embody-projection.test.ts` asserts.
 *
 * ⚠ Inapplicable fields are still emitted, carrying `applicable: false`.
 * The predecessor signalled inapplicability by sending an EMPTY option
 * array, which conflated *this species has no sexes* with *this species
 * has no sexes authored yet* — a distinction the client needs and could
 * not make. Emitting the field lets the client say why it is absent.
 */
function projectFields(
  draft: CharacterDraft,
  cfg: CharGenConfig,
): CharGenFieldState[] {
  return FIELD_ORDER.map((key) => {
    const h = FIELDS[key];
    const applicable = h.applicable(draft, cfg);
    const state: CharGenFieldState = {
      field: key,
      kind: h.kind,
      label: h.label,
      applicable,
    };
    // Options only when the field applies — a non-sexed species has no
    // sexes to offer, and shipping a stale set would invite a click that
    // the validator would then reject.
    if (applicable) {
      const options = h.options(draft, cfg);
      if (options.length) state.options = options;
    }
    const value = h.display(draft);
    if (value) state.value = value;
    const hint = h.hint?.(draft, cfg);
    if (hint) state.hint = hint;
    // The name field's suggestion rides the field it belongs to as well
    // as the payload root, so a renderer never has to reach outward for
    // the thing that tells it how many inputs to draw.
    if (h.kind === "text" && draft.suggestion) {
      state.suggestion = draft.suggestion;
    }
    return state;
  });
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export default class EmbodyController extends CommandController<EmbodyModel> {
  static #config: CharGenConfig | null = null;
  /**
   * Per-species dossier, keyed by template path. Pre-warmed once because
   * the sync `options()` can't await the async Species resolution / dossier
   * build (which also stands the Species, so `options()` finds it). The
   * dossier itself is built by `SpeciesApi.buildDossier`; this map is just
   * the controller holding the results it needs to assemble its own sync
   * payload. ⚠ Never the image: what hangs on a species changes when the
   * PM's seat approves a draft, so `options()` reads it at render.
   */
  static #speciesCards: Map<string, { dossier?: SpeciesDossier }> | null = null;

  /** The active CommandContext for the in-flight execute (commit needs it). */
  private ctx!: CommandContext;

  async execute(model: EmbodyModel, context: CommandContext): Promise<void> {
    const { login, draft, cfg } = await this.prepare(context);
    // ⭐ An account held at the door by a ban makes no new character (D8).
    const barred = await login.entryRefusal(null);
    if (barred) return this.refuse(context, barred);

    // Split the raw tail into `<field> <value...>`.
    const rest = (model.rest ?? "").trim();
    const sp = rest.indexOf(" ");
    const field = (sp === -1 ? rest : rest.slice(0, sp)).trim().toLowerCase();
    const value = (sp === -1 ? "" : rest.slice(sp + 1)).trim();

    if (!field) {
      // Bare `embody` → emit the current draft state.
      this.emitState(login, draft, cfg);
      return;
    }

    const handler = (FIELDS as Record<string, FieldHandler | undefined>)[field];
    if (!handler) {
      this.emitState(login, draft, cfg);
      context.note({
        kind: "controller-rejected",
        reason: "unknown-embody-field",
        detail: field,
      });
      return;
    }

    if (!handler.applicable(draft, cfg)) {
      // Field doesn't apply (e.g. sex on a sexless species) — ignore.
      this.emitState(login, draft, cfg);
      return;
    }

    const err = await handler.validate(value, draft, cfg);
    if (err) {
      this.emitState(login, draft, cfg, {
        field: field as CharGenField,
        message: err,
      });
      context.note({
        kind: "controller-rejected",
        reason: "embody-validation-failed",
        detail: err,
      });
      return;
    }

    // Live-fire: set the field and re-emit the full state. Advancing /
    // committing is the client's call (a later `embody confirm`).
    await handler.apply(value, draft, cfg, this);
    this.emitState(login, draft, cfg);
  }

  /**
   * The login, its draft (made on first use) and the char-gen config, with
   * the species presentation pre-warmed — what every `embody` form starts
   * from (the edit here, the commit in {@link EmbodyConfirmController}).
   */
  protected async prepare(
    context: CommandContext,
  ): Promise<{ login: Login; draft: CharacterDraft; cfg: CharGenConfig }> {
    this.ctx = context;
    const login = context.commandGiver as unknown as Login;
    let draft = login.getCharacterDraft();
    if (!draft) {
      draft = {};
      login.setCharacterDraft(draft);
    }
    const cfg = EmbodyController.loadConfig();
    // Pre-warm the species presentation cache so the sync `options()`
    // builder can read it. Cheap after the first call.
    await EmbodyController.ensureSpeciesCards(cfg);
    // A name is suggested from the start (names follow culture, not species).
    if (!draft.suggestion) await this.refreshSuggestion(draft, cfg);
    return { login, draft, cfg };
  }

  /** What is still to choose before the draft can be committed. */
  protected missingOf(draft: CharacterDraft, cfg: CharGenConfig): CharGenField[] {
    return computeMissing(draft, cfg);
  }

  /**
   * (Re)generate the name suggestion onto the draft: from the bank of the
   * culture the config raises every new player in (`upbringing.culture` →
   * its `naming.bank`), whatever the species. A config with no upbringing,
   * or a culture with no bank, suggests nothing.
   */
  public async refreshSuggestion(
    draft: CharacterDraft,
    cfg: CharGenConfig,
    reroll = false,
  ): Promise<void> {
    if (!cfg.upbringing) return;
    const culture = await CultureApi.cultures().ensure(cfg.upbringing.culture);
    if (culture.nameBank === null) return;
    const bank = await CultureApi.nameBanks().ensure(culture.nameBank);
    draft.suggestion = reroll ? bank.reroll() : bank.suggest(draft.realName);
  }

  /** Emit the full char-gen draft state (the whole picture, every time). */
  protected emitState(
    login: Login,
    draft: CharacterDraft,
    cfg: CharGenConfig,
    error?: { field: CharGenField; message: string },
  ): void {
    const payload: CharGenStatePayload = {
      fields: projectFields(draft, cfg),
      missing: computeMissing(draft, cfg),
    };
    if (draft.suggestion) payload.suggestion = draft.suggestion;
    if (draft.accountName) payload.accountName = draft.accountName;
    if (error) payload.error = error;

    // No prose — the structured payload drives the UI, and the command
    // echo (`> embody species dwarf`) already gives terminal feedback.
    MessageApi.scene(login)
      .topic("session.identity")
      .toSelf(Mml.compose``)
      .payload(payload)
      .send();
  }

  /**
   * Atomic commit: fork the per-character template, register ownership
   * (the boundary), clone + dress the Avatar, hand off, destruct Login.
   */
  public async commit(
    draft: CharacterDraft,
    cfg: CharGenConfig,
    opts: { watching?: ArrivalWatching | null } = {},
  ): Promise<void> {
    const context = this.ctx;
    const login = context.commandGiver as unknown as Login;
    const interactive = context.interactive!;
    const user = interactive.getUser();
    const species = draft.speciesPath
      ? await StuffApi.singleton<Species>(draft.speciesPath)
      : null;

    // 1. Build the per-character overlay (picks over the shared seed).
    //    NO per-player template row is forked (the identity doctrine —
    //    ref-shapes.md: a `domain` row is a hydration source for
    //    authored content only; a character's durable state is its
    //    persistence-spine snapshot, captured in `onCreate` right
    //    after this clone).
    const seed = await Template.findByPath(TemplatePaths.primaryAvatar);
    if (!seed) {
      throw new Error(`EmbodyController.commit: no Avatar seed template.`);
    }
    const playerId = SecurityApi.uuid();
    const path = Avatar.getTemplatePath(playerId);
    const overlay: Record<string, unknown> = {
      // Initial spawn/recall home — sourced from app config (no longer a
      // seed-YAML literal), so an operator can move the new-player spawn
      // in-game without a deploy.
      startLocation: AppApi.setting(AppSettingKeys.defaultStartLocation),
      name: draft.name,
      _speciesPath: draft.speciesPath,
      pronouns: draft.pronouns,
      bio: "",
      // The species' generic appearance is the avatar's look — its
      // `longDescription` (what another player sees on `look`). Species
      // now speaks the standard Visible interface, so this is a plain
      // `getLongDescription()` rather than the old bespoke accessor.
      longDescription:
        species?.getLongDescription() ||
        (seed.data as Record<string, unknown>).longDescription,
    };
    if (draft.surname) overlay.surname = draft.surname;

    // ⭐⭐ **The birthday.** A character is dated the moment they arrive,
    // and everything about their age is arithmetic on this from then on
    // — `now − bornAt`, derived, stored nowhere.
    //
    // ⚠ It confers NOTHING and must not: `getLifeStage()` returns `null`
    // for a played body on purpose, so a player's age is seniority and a
    // thing to say out loud, never an input to a capability. That is what
    // makes parking a character worth exactly nothing, and it is why the
    // number can be honest wall-clock time rather than something that
    // has to be defended against being farmed.
    overlay.bornAt = WorldClockApi.getNow().rawValue();

    // 2. Clone the runtime Avatar from the SHARED seed, overlaying the
    //    picks and minting the identity path (onCreate stamps +
    //    installs the default apps + captures the first snapshot; the phone comes at step 5a).
    const avatar = await StuffApi.clone<PrimaryAvatar>(
      TemplatePaths.primaryAvatar,
      { user, playerId },
      // identity-keyed-by: own-record — this is where a person's
      // identity begins. Every identity-keyed ledger (bank_ledger,
      // chronicle, transcript, grants, the snapshot owner) names it, and
      // it is re-derivable from the playerId. The CONTINUITY family's
      // namespace, asserted at the mint by `identityNamespace`.
      { dataOverlay: overlay, asIdentityPath: path },
    );

    // 3. Register ownership — THE atomicity boundary, and it comes AFTER
    //    the body exists (controller-liquidity D10, C35): a clone that
    //    throws leaves the roster untouched, where the old order left a
    //    character listed in the select screen with no body to load. A
    //    roster write that fails takes the fresh body back down.
    user.playerIds.push(playerId);
    try {
      await user.save();
    } catch (err) {
      user.playerIds = user.playerIds.filter((id) => id !== playerId);
      try {
        StuffApi.destruct(avatar);
      } catch {
        /* the roster error is the one worth reporting */
      }
      throw err;
    }

    // 4. Sex is species-constrained, so set it on the live avatar after
    //    species is in place (avoids hydration-order coupling).
    // ⚠ A body that will not take it is SAID (C35), never swallowed: the
    //    commit goes on (the roster is written), the sex stays unset, and
    //    the player is told once they are in the world.
    let sexRefused: string | null = null;
    if (draft.sex) {
      try {
        avatar.setSex(draft.sex);
      } catch (err) {
        sexRefused = draft.sex;
        console.warn(`EmbodyController.commit: the body refused sex '${draft.sex}':`, err);
      }
    }

    // 5. Dress in the one plain outfit — the body's own recipe
    //    (`Character.wearGarments`: by claim, else placed; a garment that
    //    will not go on costs that garment, not the character).
    if (species) await avatar.wearGarments(cfg.startingOutfit ?? []);
    // 5a. The starting kit — a bound phone in a pocket (aether-devices D11).
    await avatar.receiveStartingKit(cfg.startingKit ?? []);

    // 5b. The founding deed. The avatar is cloned + registered (step 3),
    //     so `getTemplatePath()` resolves. Event-singular by trigger
    //     (embody fires once per character by construction), so it needs
    //     no dedup `key`. No prologue claims: who you were before you came
    //     is the lineage slate's.
    await avatar.recordDeed({
      template: "Embodied as {{ name }}.",
      vars: { name: draft.name },
      tags: ["founding", "embody"],
    });
    // 5b'. ⭐ The people's temperament (species D10) — a light seed, written
    //      once beside the founding deed; it fades as the person acts.
    await avatar.seedSpeciesTemperament();
    // 5b''. ⭐ The upbringing (culture-language D3): every new player is
    //       raised where the config says (Terminus at alpha, no choice) —
    //       the native language, *"Raised in Terminus."* and the culture's
    //       seed, beside the species seed.
    if (cfg.upbringing) {
      await avatar.raiseIn(cfg.upbringing.culture, cfg.upbringing.locality);
    }

    // 5c. ⭐ The Arrival Note (economic bootstrap D10). A committed
    //     non-guest ISSUES a note to the Treasury and receives the
    //     principal as coin in hand — a withdrawal from the treasury's
    //     account, never a mint: money entered the world against a
    //     promise. Written by the machine, filed in the member's own
    //     papers; no character in the fiction hands it over. Guests are
    //     minted via `Login.mintRandomGuestAvatar` and never reach commit.
    //     The frame that tells them rides `enter` (below).
    let note: { principal: number; paperPath: string } | null = null;
    if (!avatar.getIsGuest()) {
      const issued = await ContractApi.issueNote(avatar.getIdentityPath() ?? "");
      if (issued.ok) {
        note = { principal: issued.principal, paperPath: issued.paperPath };
        await avatar.recordChronicleOnce("economy:note:signed", {
          template: "Signed the Arrival Note: {{ principal }} from the Treasury, against a promise.",
          vars: { principal: Money.of(issued.principal, BankingApi.compactCurrency()).render() },
        });
        if (MixinApi.isAdvancing(avatar)) {
          void avatar.creditDeed({ discipline: "finance", difficulty: "easy", outcome: "success" });
        }
      }
    }

    // 6. Hand off to the avatar's session, then destruct Login.
    interactive.transferTo(avatar);
    await avatar.enter(interactive, { firstArrival: true, watching: opts.watching ?? null });
    if (sexRefused !== null) {
      MessageApi.scene(avatar)
        .topic("act.deed")
        .toSelf(Mml.compose`Your body would not take the sex you chose (${sexRefused}); it is left unset.`)
        .send();
    }
    if (note) {
      MessageApi.scene(avatar)
        .topic("act.deed")
        .toSelf(
          Mml.compose`The Treasury has advanced you ${Money.of(note.principal, BankingApi.compactCurrency()).render()} against your Arrival Note — at no interest, forgiven on your first wage, secured by nothing but the balance itself. It is filed in your papers at ${note.paperPath}; \`wallet\` lists it.`,
        )
        .send();
    }
    StuffApi.destruct(login);
  }

  /**
   * @internal — the enroll config, read by the login, the soak's hooks and the illustrations. ⚠
   * A controller is not a library: owed to sweep-5, which gives the config an owner.
   */
  static loadConfig(): CharGenConfig {
    if (EmbodyController.#config) return EmbodyController.#config;
    const parsed = SourceTreeApi.readYamlResource<CharGenConfig>(
      import.meta.url,
      "../../../../config/char-gen.yaml"
    );
    EmbodyController.#config = {
      species: parsed.species ?? [],
      ...(parsed.upbringing ? { upbringing: parsed.upbringing } : {}),
      startingOutfit: parsed.startingOutfit ?? [],
      // ⚠ Copied by name like the rosters: a key left out here is dropped
      // silently (the drive's first run — every new player arrived with
      // no phone).
      startingKit: parsed.startingKit ?? [],
    };
    return EmbodyController.#config;
  }

  /** Test seam: drop the cached config + derived dossier cache. */
  /**
   * Pre-warm the per-species cards (dossier via `SpeciesApi`). Idempotent.
   * Tolerant — an unresolved species just gets no card.
   */
  private static async ensureSpeciesCards(cfg: CharGenConfig): Promise<void> {
    if (EmbodyController.#speciesCards) return;
    const cards = new Map<string, { dossier?: SpeciesDossier }>();
    for (const s of cfg.species) {
      try {
        const species = await StuffApi.singleton<Species>(s.path);
        if (!species) continue;
        cards.set(s.path, {
          dossier: await SpeciesApi.buildDossier(species, s.path),
        });
      } catch {
        /* unresolved species → no card (graceful) */
      }
    }
    EmbodyController.#speciesCards = cards;
  }

  /** The cached card (the dossier) for a species path. */
  static getSpeciesCard(
    path: string,
  ): { dossier?: SpeciesDossier } | undefined {
    return EmbodyController.#speciesCards?.get(path);
  }

  /**
   * @internal — a test seam: the next read loads the config again.
   */
  static resetConfigCache(): void {
    EmbodyController.#config = null;
    EmbodyController.#speciesCards = null;
  }
}
