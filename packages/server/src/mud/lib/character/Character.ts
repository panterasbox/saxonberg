/**
 * Character - Abstract base class for all sentient beings (PCs and NPCs)
 *
 * The **agency** layer on top of `Creature` (the body layer). A
 * Character is a Creature that can act: execute commands, perceive,
 * speak, move, engage, and carry a narrative/social identity. The
 * body itself — identity, species/lifecycle, sex, anatomy slots,
 * posture, description, containment, vitals, reserves — lives on
 * `Creature` (`lib/creature/Creature.ts`).
 *
 * Composition (agency, inner→outer on `Creature`):
 *   Employed + BeliefStore + Persona + Gendered + Sensor + Perceiver +
 *   Perception + Vocal + Soul + Engaged + Hauler + Mobile + CommandGiver
 *
 * Commands are inherited from mixins and subclasses:
 * - ContainerMixin (on Creature) provides: inventory, get, drop
 * - PerceiverMixin provides: look / scry
 * - Avatar provides: ping, help, player (diagnostic commands)
 *
 * Key Design Points:
 * - NO stat fields in Character itself (xp, level are PC-specific, deferred)
 * - ⚠ NO name surface. `NamedMixin` is NOT on Creature (since
 *   2026-09-10): a body is not a somebody. A character that IS somebody
 *   composes it — `CastMixin` does, and so does `Avatar`.
 * - pronouns come from GenderedMixin (social presentation — Character-tier)
 * - shortDescription/longDescription come from VisibleMixin (Creature)
 * - inventory management from ContainerMixin (Creature)
 * - Message capabilities from Sensor/Vocal mixins
 * - Movement capability from MobileMixin (traverse(), teleport())
 * - Container placement from ContainableMixin (Creature)
 * - Command execution from CommandGiverMixin (executeCommand, getAvailableCommands)
 *
 * Runtime-only class (no MongoDB collection).
 */

import { Actor } from '../creature/Actor';
// ⚠ Still imported as a VALUE: `bodyAugmenter` below narrows with
// `instanceof Creature`, which is the right test there — the body line
// reads a reserve every body has, not a person's.
import { Creature } from '../creature/Creature';
import { GenderedMixin } from './Gendered';
import { PersonaMixin } from './Persona';
import { DispositionedMixin } from '../trait/Dispositioned';
import { CarryingMixin } from '../slot/Carrying';
import { HaulerMixin } from '../slot/Hauler';
import { PerceiverMixin } from '../description/Perceiver';
import { VocalMixin } from '../message/Vocal';
import { SoulMixin } from '../social/Soul';
import { CommandGiverMixin } from '../command/CommandGiver';
import { AdvancementMixin } from '../advancement/Advancement';
import { CasterMixin } from '../magic/Caster';
import { MemorizedMixin } from '../magic/Memorized';
import { BeliefStoreMixin } from '../belief/BeliefStore';
import { StatusMixin } from '../status/Status';
import { EmployedMixin } from '../employment/Employed';
import { HidingMixin } from '../concealment/Hiding';
import type { FieldMeta } from '../mixin';
import type { CombatHookContext } from '../combat/CombatHookContext';
import type { Stuff } from '../stuff/Stuff';
import { MixinApi } from '../../api/mixin';
import type { MarkupAugmenter } from '../../api/mml';

// Compose the PERSON mixins on top of the `Actor` rung.
//
// ⭐⭐ **Five mixins moved DOWN to `lib/creature/Actor` in the
// base-class narrowing (2026-09-30): `Sensor`, `Engaged`, `Mobile`,
// `Perception`, `Combatant`.** They are true of anything that acts, and
// composing them here made every animate body in the game reach for the
// PERSON rung to get them — which is how a pit pony came to carry
// `CasterMixin`, `EmployedMixin` and `PersonaMixin`. See `Actor.ts`
// for the three readers that were already asking the narrower question.
// ⚠ This is behaviour-identical for every person by construction: the
// same twenty mixins, five of them one rung lower.
//
// Order, for what remains:
// - PerceiverMixin owns the perception VERB surface as a separate role
//   from Sensor's "I receive scene output"; it requires Sensor in its
//   base, which `Actor` supplies. It stays here because looking,
//   scrying and locating are things a person does.
// - HaulerMixin stays on Character, and is composed a second time on
//   `platform/agent/DraftAnimal`. Position is free (it only holds the
//   hitched-cart live ref). ⚠⚠ It is deliberately NOT on `Actor`:
//   `hitch.yaml:35` gates on it, so putting it on the rung would make
//   the binder accept `hitch cart to canary` and move the refusal from
//   an honest arg gate to breakaway physics. Every person self-hauls;
//   a draft animal hauls; a wolf does not.
//   LoadBearing (on Creature) reads its draft term dynamically via
//   MixinApi.isHauling, so stack position doesn't matter.
// - PersonaMixin + GenderedMixin (narrative + social identity) sit
//   innermost on the person stack, above the Actor rung.
// - BeliefStoreMixin (per-viewer identity memory) sits innermost of
//   all — it reads nothing from the other mixins, so position is free;
//   placing it at the base of the person stack keeps every PC and NPC
//   (the viewer types) carrying it.
// - EmployedMixin carries "who answers for you" (`institutionPath`) as
//   well as the employment records — the harm ledger's `killerFor` /
//   `victimFor`. On Character rather than on NPC deliberately: "every
//   attribution has a person and a party" is true of a player too, and
//   an Avatar is neither Cast nor Extra.
// - AdvancementMixin sits OUTERMOST, above CommandGiverMixin: it pushes
//   competence-conferred verbs onto the giver's affordance stack, so it
//   needs CommandGiver's surface (pushCommandSource/popCommandSource) in
//   its base.
// - CarryingMixin (size and carrying W8) sits innermost, on the body: a
//   person carries — hands, pockets, a pack — and places what is moved
//   onto them (`arrivalFor`). It composes only on the classes that carry.
const CharacterBase = AdvancementMixin(
  CommandGiverMixin(
  HaulerMixin(
    CasterMixin(
    MemorizedMixin(
    SoulMixin(
      VocalMixin(
        PerceiverMixin(
          GenderedMixin(
            DispositionedMixin(
            PersonaMixin(
              StatusMixin(
              BeliefStoreMixin(HidingMixin(EmployedMixin(CarryingMixin(Actor))))
              )
            )
            )
          )
        )
      )
    )
    )
    )
  )
  )
);

/**
 * ⭐⭐ **The mirror** — the body line `look <person>` prints.
 *
 * `Creature.bodyBuildPhrase()` is flesh × lean in the person register
 * (*wiry*, *in good flesh*, *running to fat*); this appends it as one
 * sentence about a body, naming nobody. It is a static on the
 * `Character` CLASS, not on a Creature-level mixin, because
 * `getAllMarkupAugmenters` walks constructors with `hasOwnProperty` —
 * so it reaches every person (PC and NPC) and **no animal**
 * (`Livestock`, `KeptAnimal` extend `Creature`), which is exactly the
 * host set: the stockman's read on an animal is byte-identical to what
 * it was. No guard re-narrows anything.
 *
 * ⚠ One culture's vocabulary today. The cosmetics slate's *Beauty*
 * section names this as the attach point a per-culture canon replaces;
 * the shape (facts in, a described line out) does not change.
 */
function bodyAugmenter(text: string, host: Stuff, _viewer: Stuff): string {
  if (!(host instanceof Creature)) return text;
  if (host.isDestroyed()) return text;
  if (!host.hasReserve('flesh')) return text;
  const phrase = host.bodyBuildPhrase();
  const line = `${phrase.charAt(0).toUpperCase()}${phrase.slice(1)}.`;
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}

/**
 * Character abstract class - base for all sentient beings.
 *
 * Type checking should use TypeScript's type system:
 * - `avatar instanceof Avatar` - check if player character
 * - `avatar instanceof Creature` - check if it has a body
 * - `npc instanceof NPC` - check if NPC (when we implement NPCs)
 */
export abstract class Character extends CharacterBase {
  /** The body line on `look` — see {@link bodyAugmenter}. People only. */
  static markupAugmenters: MarkupAugmenter[] = [bodyAugmenter];

  /**
   * Domicile — the address-namespace string (an identity ref) of this
   * character's home, or `null` when none was ever established. The
   * civics residency read (`GovernmentApi.residentOf`) derives the
   * character's government chain from it.
   *
   * **Persists-until-replaced is structural**: nothing ever clears this
   * field — a new home overwrites it, losing a dwelling leaves it
   * standing (homelessness is no dwelling, not no civic identity).
   * Writers are residence content (the dorm lease grant stamps it);
   * see docs/subsystems/civics.md § the domicile seam.
   */
  protected _domicileAddress: string | null = null;

  static fieldMeta: FieldMeta = {
    _domicileAddress: { persistent: true },
  };

  /**
   * ⭐⭐ **Put these garments on.** Clone each template path, move it
   * onto this body, and occupy the slots its own `slotClaim` names for
   * this body plan.
   *
   * Lives on `Character` because both rungs of person need it and
   * nothing below does — an animal is not dressed. The **field** that
   * says what an authored person wears is `NPC.wears`, because a player
   * dresses at enroll rather than by a row.
   *
   * ⚠ Why this exists at all: a naked body pays the cold branch, and
   * **no `cast:` row could author clothing** — there was no `wears:`,
   * no `worn:`, no `outfit:` on any NPC class or archetype in the tree,
   * and `props:` places onto a `Placing` host, not onto a person. So
   * every authored person in the realm was naked, and the only reason
   * it never showed is that every interior was 21 °C by decree. The
   * envelope build removes the decree.
   *
   * ⭐ It is also the recipe `TestHooks` was carrying privately to keep
   * wire characters from collapsing of cold at the seventh game hour.
   * One recipe now, in the mudlib, called by both.
   *
   * A missing or unwearable garment is SKIPPED WITH A DIAGNOSTIC on the
   * garment row's own channel: a bad path costs that garment, not the
   * character, and its author is told (P3 — never silent).
   *
   * A garment whose slots are already occupied by something this body is
   * wearing will not seat, so a second call does not stack two shirts on
   * one chest — the second shirt is destructed and reported like any
   * other garment that would not go on (callers call it once; `costume`
   * holds a once-flag for exactly this).
   */
  public async wearGarments(paths: readonly string[]): Promise<Stuff[]> {
    // ⭐ Returns what it PUT ON (agent-taxonomy N13) — a seat's kit is
    // recorded by the garments it seated, not by a second lookup.
    const worn: Stuff[] = [];
    if (paths.length === 0) return worn;
    const { StuffApi } = await import('../../api/stuff');
    const { ContainmentApi } = await import('../../api/containment');
    const self = this as unknown as Stuff;
    const bodyPlanPath = MixinApi.isOrganism(self)
      ? (self.getSpecies()?.getBodyPlanPath() ?? null)
      : null;
    for (const path of paths) {
      // ⭐ SKIP WITH A DIAGNOSTIC (P3): a garment that cannot be minted or
      // put on costs that garment — the person still enrolls or spawns —
      // and the author of the row hears about it on the row's own channel.
      // A garment that was minted but could not be put on is destructed,
      // never left in null.
      let garment: Stuff | null = null;
      try {
        garment = await StuffApi.clone(path);
        if (!MixinApi.isContainable(garment)) {
          throw new TypeError(`${path} is not containable, so it cannot be worn or carried`);
        }
        // ⭐ Put on by its claim — a seating, said exactly (size and
        // carrying W8); what claims nothing on this body (a pouch) the body
        // places (`move`: it hangs from the belt put on before it).
        const slots = bodyPlanPath && MixinApi.isWearable(garment) ? garment.getSlotClaim(bodyPlanPath) : [];
        if (slots.length > 0 && MixinApi.isSlottable(garment)) this.seatInSlots(garment, slots);
        else ContainmentApi.move(garment, self as never);
        worn.push(garment);
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        if (garment) StuffApi.destruct(garment);
        const { DiagnosticApi } = await import('../../api/diagnostics');
        void DiagnosticApi.record({
          path,
          severity: 'warning',
          message: `could not put this garment on ${self.getIdentityPath()}: ${reason}`,
        }).catch(() => {
          // A diagnostic that cannot be written must not take down the
          // person it describes (the TemplateApplier precedent).
        });
      }
    }
    return worn;
  }

  public getDomicileAddress(): string | null {
    return this._domicileAddress;
  }
  public setDomicileAddress(value: string | null): void {
    if (value !== null && typeof value !== 'string') {
      throw new TypeError(
        'Character._domicileAddress must be a string or null',
      );
    }
    const trimmed = value?.trim() ?? '';
    if (trimmed.length === 0) return; // never clears — persists-until-replaced
    this._domicileAddress = trimmed;
  }

  /**
   * ⭐ A combat exchange is work. The override lives HERE, not on a
   * Creature-level mixin: `CombatantMixin` is composed outer of the
   * whole `Creature` body, so an override below it would lose to the
   * mixin's own no-op terminal. The mixin owns the dials.
   */
  override onExchangeResolved(ctx: CombatHookContext): void {
    super.onExchangeResolved(ctx);
    if (MixinApi.isExerting(this)) this.exertExchange();
  }

  /**
   * Constructor.
   * Subclasses should call super() and then initialize.
   */
  constructor() {
    super();
  }
}
