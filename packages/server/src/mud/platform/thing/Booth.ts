/**
 * Booth — ⭐⭐ **a one-person enclosure** (sanitation N7, D12; requirements
 * pattern 3): a small shut space you `go <it>` into and `out` of, which
 * holds one body at a time and never holds one nobody is in.
 *
 * The TPA booth is its first consumer (moved here from the tpa pack, whose
 * chassis it was); the stall is its second (generic-objects' `Stall`, which
 * adds the latch). A fitting room, a shower stall, a phone booth, a voting
 * booth, a confessional are rows on it, or one more subclass for what is
 * genuinely theirs.
 *
 * What it is:
 *   - **one at a time** — `canEnter` refuses a second body, worded by the
 *     reason row the row names (`occupiedReason`);
 *   - **shut** — its door is its seal (`SealableMixin`), standing shut: a
 *     shut booth is still walked into and out of (traverse reads the exit,
 *     not the seal), and it hides who is inside; the place outside hears
 *     what the booth lets out ({@link Booth.overheard}) and nothing else;
 *   - **it sees its occupant out** — {@link Booth.showOut} (the `Vacating`
 *     protocol) walks a body out by the booth's own way `out`, and only a
 *     way that refuses them (asleep, seated) falls back to the gate. A
 *     dropped connection asks it (`Avatar.onLinkdead`), so a booth never
 *     holds a frozen body; the TPA booth's show-out is the same call;
 *   - **its words are the row's** — the street's from `doorWords` (who steps
 *     in, who steps out), and the one line the occupant reads stepping in,
 *     `enteredWords`, when the row states one (a stall does; the TPA booth,
 *     whose rider reads no line saying they moved, does not).
 *
 * `Vacating(Fixture(Sealable(ExitableVessel)))`, `fixedInPlace`: placed by
 * its place's `props:` or seated by `seatIn`, fixed (a vessel's on-move
 * weather reset never fires).
 */

import ExitableVessel from '../../lib/boundary/ExitableVessel';
import type Exit from '../../lib/boundary/Exit';
import { SealableMixin } from '../../lib/spatial/Sealable';
import { FixtureMixin } from '../../lib/stuff/Fixture';
import { VacatingMixin } from '../../lib/boundary/Vacating';
import { Refusal } from '../../lib/errors';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { MixinConstructor, FieldMeta } from '../../lib/mixin';
import type { Container } from '../../lib/spatial/Container';
import type { Containable } from '../../lib/spatial/Containable';
import type { Mobile } from '../../lib/spatial/Mobile';
import type { Sealable } from '../../lib/spatial/Sealable';
import type { Exitable, EntryVeto } from '../../lib/boundary/Exitable';
import type { Fixture } from '../../lib/stuff/Fixture';
import type { Vacating } from '../../lib/boundary/Vacating';
import type { MoveWords } from '../../lib/locomotion/Move';
import { LocomotionApi } from '../../api/locomotion';
import { ContainmentApi } from '../../api/containment';
import { MessageApi } from '../../api/message';
import { MixinApi } from '../../api/mixin';
import { Mml } from '../../api/mml';
import Location from '../../lib/place/Location';
import type { Soilable } from '../../lib/cleanliness/Soilable';

/**
 * The cast restores what the runtime knows — the `Coach` precedent:
 * TypeScript loses `ExitableVessel`'s mixin members through the nested
 * factories, so the base is re-typed once here — to a CONCRETE
 * constructor: `MixinConstructor` is a union with `abstract new`, and
 * `class extends <union>` loses the instance type altogether.
 */
type BoothBaseShape = ExitableVessel &
  Stuff &
  Sealable &
  Container &
  Containable &
  Exitable &
  Fixture &
  Vacating & {
    // `Atmospheric`'s witness, which every vessel composes: a subclass chains it.
    onContainableRemoved(thing: Stuff & Containable, to?: Stuff | null): void;
  };

const BoothBase = VacatingMixin(
  FixtureMixin(SealableMixin(ExitableVessel) as unknown as MixinConstructor<Stuff & Containable>),
) as unknown as new (...args: unknown[]) => BoothBaseShape;

export default class Booth extends BoothBase {
  /**
   * ⭐ The reason row that words *somebody is in here* — the row's (a
   * stall's *That stall is occupied.*, the TPA booth's *Someone is in the
   * booth.*). A subclass states its own as its default.
   */
  public occupiedReason: string | null = null;

  /**
   * The one line the occupant reads stepping in (*You step into the stall
   * and close the door.*), or `null` for none — the row's.
   */
  public enteredWords: string | null = null;

  static fieldMeta: FieldMeta = {
    occupiedReason: { persistent: true, authorable: true },
    enteredWords: { persistent: true, authorable: true },
  };

  constructor() {
    super();
    this.setFixedInPlace(true);
    // Its door stands shut: it hides who is inside.
    this.setOpen(false);
  }

  public setOccupiedReason(v: string | null): void {
    this.occupiedReason = this.rowWords(v, 'occupiedReason');
  }
  public setEnteredWords(v: string | null): void {
    this.enteredWords = this.rowWords(v, 'enteredWords');
  }

  /** The bodies inside — a hitched cart, a dropped bag are not occupants. */
  public occupants(): Stuff[] {
    return this.getContents().filter((s) => s.isAgent());
  }

  /**
   * ⭐ **Into a free one** (sanitation W8, D92; the sheet's `go stall`): a
   * taken booth shows `mover` to a free booth of its own kind standing in
   * the same place — the first, in the place's order — and only when every
   * one is taken does it answer its own door, whose `canEnter` words
   * *occupied*. A booth the mover is already in is its own way in.
   */
  public override entryFor(mover: Stuff): Exit | undefined {
    if (!this.isTakenFor(mover)) return this.getEntryExit();
    const place = this.getContainer();
    const kind = this.getTemplatePath();
    if (place !== null && MixinApi.isContainer(place) && kind !== null) {
      for (const other of place.getContents() as Stuff[]) {
        if (other === (this as unknown as Stuff) || !(other instanceof Booth)) continue;
        if (other.getTemplatePath() !== kind || other.isTakenFor(mover)) continue;
        return other.getEntryExit();
      }
    }
    return this.getEntryExit();
  }

  /** Is somebody other than `mover` inside? */
  public isTakenFor(mover: Stuff): boolean {
    return this.occupants().some((s) => s !== mover);
  }

  /** ⭐ One at a time: a second body is refused at the door, in the row's words. */
  public canEnter(mover: Stuff & Mobile & Containable, _via: Exit): EntryVeto {
    if (!this.isTakenFor(mover)) return { ok: true };
    if (this.occupiedReason === null) {
      throw new TypeError(`Booth '${this.getTemplatePath() ?? '?'}' names no occupiedReason`);
    }
    return { ok: false, refusal: new Refusal(this.occupiedReason) };
  }

  /**
   * The occupant's one line stepping in, when the row states one — and ⭐
   * what they find in here (sanitation D17): each soilable thing in the
   * booth (a stall's toilet) is asked whether somebody else's dirt on it is
   * past what the booth's place expects.
   */
  public onEntered(mover: Stuff & Mobile & Containable, _via: Exit): void {
    if (this.enteredWords !== null && MixinApi.isSensor(mover)) {
      MessageApi.scene(mover).topic('act.move').toSelf(Mml.text(this.enteredWords)).send();
    }
    const place = this.getContainer();
    if (!(place instanceof Location)) return;
    const things: (Stuff & Soilable)[] = [];
    for (const c of this.getContents() as Stuff[]) {
      if (!c.isAgent() && MixinApi.isSoilable(c) && c.hasLeftBy()) things.push(c);
    }
    if (things.length === 0) return;
    void place
      .normFor('upkeep')
      .then((norm) => {
        if (norm === null) return;
        for (const t of things) t.noteFoundBy(mover, norm, place);
      })
      .catch((err: unknown) => console.error('commons: an arrival was not read', err));
  }

  /**
   * ⭐ What the place outside hears from in here — the shut door hides who,
   * not the sound (*The toilet flushes.*): a scene from the booth to its
   * place.
   */
  public overheard(body: Mml): void {
    if (this.getContainer() === null) return;
    MessageApi.scene(this).topic('act.deed').toPeers(body).send();
  }

  /**
   * ⭐ See `occupant` out by their own feet (the `Vacating` protocol; the
   * TPA booth's show-out, moved): the booth's way `out`, which says the
   * street's words. A way that refuses them (asleep, seated) cannot keep
   * the booth: the gate puts them out, in {@link showOutCause}'s words.
   */
  public override async showOut(occupant: Stuff): Promise<void> {
    if (!MixinApi.isContainable(occupant) || occupant.getContainer() !== (this as unknown as Stuff)) return;
    const out = this.getExit('out');
    const place = this.getContainer();
    if (!MixinApi.isMobile(occupant)) {
      // Not a body: a thing with no feet is set down where the booth stands.
      if (place) ContainmentApi.move(occupant, place);
      return;
    }
    if (out) {
      const went = await LocomotionApi.traverseWithDefault(occupant, out);
      if (went.ok) return;
    }
    if (place) {
      const cause = this.showOutCause();
      occupant.teleport(place, cause !== null ? { cause } : {});
    }
  }

  /**
   * @hook The words the place reads when the gate puts an occupant out
   * (the way refused them), or `null` for the derived line. The TPA booth
   * states its own.
   */
  protected showOutCause(): MoveWords | null {
    return null;
  }

  /** A line of the row's words, or null for none; anything else is an authoring error. */
  protected rowWords(v: unknown, field: string): string | null {
    if (v === null || typeof v === 'string') return v;
    throw new TypeError(`${this.constructor.name}.${field} must be a string, got ${typeof v}`);
  }
}
