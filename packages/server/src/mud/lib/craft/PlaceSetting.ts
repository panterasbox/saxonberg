/**
 * PlaceSetting — ⭐ **a pattern of pieces on a surface**: what makes a place at
 * a table, and what goes in the middle of it. A `place-setting` document
 * (food-and-drink D62), so a tea table, a shop window or an altar is a row.
 *
 * ⭐ It is a recipe that uses nothing up: pieces wanted, what will do for each,
 * what is about matched to them, and what it is short of.
 *
 * ⭐⭐ **It keeps no state, and neither does the table.** Laid is what stands on
 * it: {@link PlaceSetting.lay} counts the clean pieces already there, brings
 * what is still wanted from about the place, and says what it could not find.
 * Carry the forks off and the table is short of forks, with nothing to clear.
 *
 * ## Whose pieces
 *
 * What nobody owns, what the one laying it owns, and what belongs with the
 * table: a house's plates go on the house's table for anybody, and a friend's
 * cups on the friend's. Nothing else anybody has title to, nothing on a shop's
 * counter or in a check rack, nothing off another table of the same sort, and
 * nothing a person holds or wears, the one laying it included. A bag they carry is as good as a cupboard.
 *
 * ⭐ A piece somebody NAMES goes first, wherever the pattern has a use for it, and
 * what is in their own hand or on the next table may be named. It must still be
 * theirs to lay, and clean: one that is not is refused, never swapped for another.
 */

import type { ActRefusal } from './ActPlan';
import type { Containable } from '../spatial/Containable';
import type { Placing } from '../spatial/Placing';
import type { Stuff } from '../stuff/Stuff';
import { SOIL_BANDS } from '../cleanliness/Soilable';
import { NormSubject } from '../governance/NormSubject';
import { UNBOUNDED_CAPACITY } from '../slot/Slotted';
import { Postures } from '../slot/Postured';
import { ContainmentApi } from '../../api/containment';
import { GrammarApi } from '../../api/grammar';
import { MixinApi } from '../../api/mixin';
import { PerceptionApi } from '../../api/perception';
import type { MqlNamed } from '../../api/mql';

/** How much of a table's edge one person takes up, m. */
const PLACE_EDGE_M = 0.6;

/**
 * ⭐ What a house rule says of its tables: the word of the setting one is laid
 * to when nobody says (the lounge's article 1.4, *shared*). A word no setting
 * goes by is said where the rule's author reads it, and lays nothing.
 */
export const TABLE_SETTING = new NormSubject<string | null>('setting', {
  unstated: null,
  legal: 'is the word of a place setting',
  read: async (stated) => {
    if (typeof stated !== 'string') return undefined;
    // ⚠ Imported on use: the Api that serves the settings stands on this module.
    const { CraftingApi } = await import('../../api/crafting');
    return (await CraftingApi.placeSettings().byWord(stated)).length > 0 ? stated : undefined;
  },
});

/** One piece of a pattern. */
export interface SettingPiece {
  /** What a sentence calls one: *cup*. */
  readonly piece: string;
  /**
   * What will do for it, best first: a vessel kind (`mug`), a utensil kind
   * (`table-knife`), a tool's capability, or a thing's own row by path.
   */
  readonly kinds: readonly string[];
  /** The way it sits there (a `placement` by path): on it, unless the row says otherwise. */
  readonly where: string;
}

export interface PlaceSettingData {
  /** Where it stands in the list a person is told. */
  readonly order: number;
  /** What it is laid *for*, where that is a word people use: *tea*. */
  readonly occasion: string;
  readonly perPlace: readonly SettingPiece[];
  readonly shared: readonly SettingPiece[];
}

/** What came of laying one. */
export type LayAnswer =
  | { ok: true; places: number; occasion: string; short: readonly { piece: string; count: number }[] }
  | ActRefusal<'not-a-table', { what: string }>
  | ActRefusal<'table-too-small', { places: string }>
  | ActRefusal<'nothing-to-lay'>
  | NamedRefusal
  | ActRefusal<'already-laid', { table: string }>;

/** Why a piece somebody named will not be laid. */
type NamedRefusal =
  | ActRefusal<'none-in-reach', { what: string; are: string }>
  | ActRefusal<'not-taken', { dish: string; does: string; what: string }>
  | ActRefusal<'not-yours'>
  | ActRefusal<'piece-not-clean', { what: string }>;

type Piece = Stuff & Containable;
type Table = Stuff & Containable & Placing;

export class PlaceSetting {
  constructor(
    private readonly path: string,
    private readonly data: PlaceSettingData,
  ) {}

  getPath(): string {
    return this.path;
  }

  /** The word `arrange … as` takes. */
  word(): string {
    return this.path.slice(this.path.lastIndexOf('/') + 1);
  }

  getOrder(): number {
    return this.data.order;
  }

  /**
   * ⭐ Lay `table` for so many, or for as many as can sit down there. What is
   * wanted and not found is what it is short of; nothing found at all is a
   * refusal, and nothing has moved. What was `named` is laid before anything else.
   */
  lay(table: Stuff, by: Stuff, asked?: number, named: readonly MqlNamed[] = []): LayAnswer {
    const pieces = [...this.data.perPlace, ...this.data.shared];
    if (!this.isSurface(table, pieces)) {
      return { ok: false, reason: 'not-a-table', facts: { what: table.describeFor(by) } };
    }
    const room = this.roomAt(table);
    const places = asked === undefined ? Math.min(room, Math.max(1, this.seatsBy(table))) : Math.max(1, Math.floor(asked));
    if (places > room) return { ok: false, reason: 'table-too-small', facts: { places: GrammarApi.inWords(room) } };

    const chosen = this.namedPieces(named, table, by, pieces);
    if (!chosen.ok) return chosen;

    const taken = new Set<string>();
    const wanted = pieces.map((p) => {
      const each = this.data.perPlace.includes(p) ? places : 1;
      let there = 0;
      for (const x of table.getPlaced(p.where)) {
        if (there === each) break;
        if (taken.has(x.stuffId) || !this.answers(x, p) || !this.isClean(x)) continue;
        taken.add(x.stuffId);
        there += 1;
      }
      return { p, need: each - there };
    });
    if (wanted.every(({ need }) => need === 0)) {
      return { ok: false, reason: 'already-laid', facts: { table: this.nameOf(table) } };
    }

    const about = this.about(table, by).filter((x) => !taken.has(x.stuffId));
    const bring: { x: Piece; where: string }[] = [];
    const short: { piece: string; count: number }[] = [];
    for (const { p, need } of wanted) {
      let missing = need;
      for (const among of [chosen.pieces, about]) {
        for (const kind of p.kinds) {
          for (const x of among) {
            if (missing === 0) break;
            if (taken.has(x.stuffId) || !this.isOf(x, kind) || !table.canPlace(x, p.where).ok) continue;
            taken.add(x.stuffId);
            bring.push({ x, where: p.where });
            missing -= 1;
          }
        }
      }
      if (missing > 0) short.push({ piece: p.piece, count: missing });
    }
    if (bring.length === 0) return { ok: false, reason: 'nothing-to-lay' };
    for (const { x, where } of bring) ContainmentApi.move(x, table, where);
    if (this.data.perPlace.length > 0 && MixinApi.isDining(by)) by.hasLaid(table, places);
    return { ok: true, places, occasion: this.data.occasion, short };
  }

  /** What to call it after *the*: *table*, whatever sort of table it is. */
  nameOf(table: Stuff): string {
    return (MixinApi.isPerceptible(table) ? table.getPrimaryKeyword() : undefined) ?? table.presentationPhrase().bare();
  }

  /**
   * Something that stands somewhere, takes every piece the way the pattern
   * wants it, and is not itself a seat or a bed.
   */
  private isSurface(table: Stuff, pieces: readonly SettingPiece[]): table is Table {
    return (
      MixinApi.isPlacing(table) &&
      MixinApi.isContainable(table) &&
      table.getContainer() !== null &&
      this.seatsOn(table) === 0 &&
      pieces.every((p) => table.getPlacements().includes(p.where))
    );
  }

  /** How many can sit up to it: by its edge, where its size is known. */
  private roomAt(table: Table): number {
    const size = MixinApi.isShaped(table) && table.hasAuthoredSize() ? table.getDimensions() : null;
    if (size === null) return Infinity;
    const along = (side: number): number => 2 * Math.floor(side / PLACE_EDGE_M + 1e-9);
    return Math.max(1, along(size.width) + along(size.depth));
  }

  /** The seats about it: every place to sit that is somebody's and not a bed or the floor. */
  private seatsBy(table: Table): number {
    let seats = 0;
    for (const x of table.getContainer()?.getContents() ?? []) {
      if (!MixinApi.isPostured(x) || x.getSlotsAcceptingPosture(Postures.Lie).length > 0) continue;
      seats += this.seatsOn(x);
    }
    return seats;
  }

  /** How many bodies sit on it. The ground, which is everybody's, is no seat. */
  private seatsOn(x: Stuff): number {
    if (!MixinApi.isPostured(x)) return 0;
    let seats = 0;
    for (const slot of x.getSlotsAcceptingPosture(Postures.Sit)) {
      const holds = x.getSlotSpec(slot)?.capacity ?? 1;
      if (holds < UNBOUNDED_CAPACITY) seats += holds;
    }
    return seats;
  }

  /** ⭐ The pieces somebody named, in the order they named them, or why one of them will not do. */
  private namedPieces(
    named: readonly MqlNamed[],
    table: Table,
    by: Stuff,
    pieces: readonly SettingPiece[],
  ): { ok: true; pieces: Piece[] } | NamedRefusal {
    const out: Piece[] = [];
    for (const { word, stuff, quantity } of named) {
      const absent = { ok: false, reason: 'none-in-reach', facts: { what: word, are: /[^s]s$/i.test(word) ? 'are' : 'is' } } as const;
      if (stuff.length === 0) return absent;
      const fit = stuff.filter((x): x is Piece => MixinApi.isContainable(x) && pieces.some((p) => this.answers(x, p)));
      if (fit.length === 0) {
        const what = stuff[0]!.presentationPhrase().indefinite();
        return { ok: false, reason: 'not-taken', facts: { dish: `the ${this.nameOf(table)}`, does: "doesn't", what } };
      }
      const near = PerceptionApi.reachableAmong(by, fit) as Piece[];
      if (near.length === 0) return absent;
      const theirs = near.filter((x) => !this.isKeptByAnother(x, by) && this.isTheirsToLay(x, table, by));
      if (theirs.length === 0) return { ok: false, reason: 'not-yours' };
      const clean = theirs.filter((x) => this.isClean(x));
      if (clean.length === 0) {
        return { ok: false, reason: 'piece-not-clean', facts: { what: theirs[0]!.presentationPhrase().definite() } };
      }
      const count = quantity?.value.kind === 'count' ? quantity.value.n : Infinity;
      out.push(...clean.slice(0, count));
    }
    return { ok: true, pieces: out };
  }

  /** On a shop's counter, in a check rack, or on somebody else. */
  private isKeptByAnother(x: Piece, by: Stuff): boolean {
    return x
      .getContainerChain({ shortOf: by })
      .some((h) => MixinApi.isPricedOffer(h) || MixinApi.isHeldGoodsShelf(h) || (h.isAgent() && h.stuffId !== by.stuffId));
  }

  /** What `by` could lay: seen, in reach, clean, and theirs to lay (the header's rule). What is loose first, then what stands on something. */
  private about(table: Table, by: Stuff): Piece[] {
    const near = PerceptionApi.reachableAmong(by, PerceptionApi.reach(by).map((r) => r.stuff));
    const loose: Piece[] = [];
    const placed: Piece[] = [];
    for (const x of PerceptionApi.perceived(by, near)) {
      if (!MixinApi.isContainable(x) || x.isAgent() || x.isFixedInPlace() || !this.isClean(x)) continue;
      if (x.getContainer()?.isAgent() || this.isKeptByAnother(x, by)) continue;
      if (!this.isTheirsToLay(x, table, by)) continue;
      const on = x.getPlacement()?.host ?? null;
      // ⭐ One table is not laid by stripping its twin; a shelf is what a shelf is for.
      if (on !== null && on.stuffId !== table.stuffId && on.getTemplatePath() !== null && on.getTemplatePath() === table.getTemplatePath()) continue;
      (on === null ? loose : placed).push(x);
    }
    return [...loose, ...placed];
  }

  private isTheirsToLay(x: Stuff, table: Stuff, by: Stuff): boolean {
    const owner = MixinApi.isChattel(x) ? x.stampedOwner() : null;
    if (owner === null) return true;
    if (owner.kind === 'player' && owner.templatePath === by.getIdentityPath()) return true;
    const tables = MixinApi.isChattel(table) ? table.stampedOwner() : null;
    return JSON.stringify(tables) === JSON.stringify(owner);
  }

  /** Washed, empty, and no worse than fingermarked. */
  private isClean(x: Stuff): boolean {
    if (MixinApi.isServiceable(x) && !x.isClaimable()) return false;
    if (MixinApi.isBulkable(x) && x.hasInteriorBulk() && !x.isBulkEmpty('interior')) return false;
    return !MixinApi.isSoilable(x) || SOIL_BANDS.indexOf(x.soilBand()) <= SOIL_BANDS.indexOf('marked');
  }

  private answers(x: Stuff, p: SettingPiece): boolean {
    return p.kinds.some((k) => this.isOf(x, k));
  }

  private isOf(x: Stuff, kind: string): boolean {
    if (kind.startsWith('/')) return x.getTemplatePath() === kind;
    return (
      (MixinApi.isVesselKind(x) && x.getCategory() === kind) ||
      (MixinApi.isCutlery(x) && x.getUtensilKind() === kind) ||
      (MixinApi.isTool(x) && x.hasCapability(kind))
    );
  }
}
