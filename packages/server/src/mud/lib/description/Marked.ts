/**
 * MarkedMixin — a thing that **bears marks**: a scroll, a spellbook, a
 * label, a signpost, a gravestone.
 *
 * The decision this exists for (requirements D33):
 *
 * > **read = perceive(the marks) + decode(the script)**
 *
 * `read` is not a flavour of `look`. Looking is one sense channel
 * resolving; reading is perception **plus symbolic decoding**, and the
 * two come apart in *both* directions — a sighted illiterate perceives
 * and cannot decode; a reader of embossed text decodes fine through a
 * different channel.
 *
 * So a written thing carries a **modality**, and what falls out of it is
 * mechanical rather than gestural:
 *
 * - **An embossed text is readable in the dark.** A real advantage worth
 *   paying for on an expedition, not a courtesy.
 * - A character without functioning sight is not excluded from the
 *   spellbook economy, and the mechanic that includes them is the *same
 *   one* that makes dark-reading work.
 *
 * **The modality vocabulary is `SenseChannel`, reused, not re-declared.**
 * Inked text is `vision`; embossed text is `touch`; a thing can be both.
 * That is deliberate: light already gates visual perception per-viewer,
 * and `senses.md` already owns the vocabulary, so this composes with
 * shipped machinery rather than adding any.
 *
 * **Decode asks the reader** (culture-language D5): the marks cite a
 * `script` row by path (`''` = the common letters, which everyone reads),
 * and a person reads a script when a language they know names it
 * (`LinguistMixin.readsScript`). There is no literacy otherwise — knowing
 * is yes or no, never a skill.
 *
 * Lives in `lib/description/` because bearing marks is not magic — a
 * signpost bears marks, and so does a shipping label.
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import type { CommandContributions } from '../../api/command';
import type { SenseChannel } from './Perceiver';
import type { Stuff } from '../stuff/Stuff';
import { MixinApi } from '../../api/mixin';
import { Quantity } from '../quantity';
import { Paint } from '../material/Paint';
import { PerceptionApi } from '../../api/perception';
import type { MarkupAugmenter } from '../../api/mml';
import { RecipeKnowledge } from '../craft/RecipeKnowledge';
import type { EditionTeaching } from '../document/Edition';
import type { TextHand } from '../document/Text';
import { ReadableMixin, type Readable, type ReadAsk, type ReadDone, type ReadRefusal, type ScriptRefusal } from './Readable';
import { CultureApi } from '../../api/culture';

/** Litres of ink a written character takes (a dip pen's charge writes ~100). */
const INK_LITRES_PER_CHAR = 0.00001;

/** How wet inked paper must be before the ink runs (0..1). */
const INK_RUNS_AT = 0.5;

/**
 * The channels a written thing's marks can be taken in through. A
 * strict subset of `SenseChannel` — you cannot smell a spellbook's
 * contents, and pretending otherwise would make the vocabulary lie.
 */
export const MARK_MODALITIES: readonly SenseChannel[] = ['vision', 'touch'];

/** The authored shorthand an item seed writes, and what each means. */
export const MARK_FORMS = {
  /** Ink on a surface — needs light. */
  inked: ['vision'] as readonly SenseChannel[],
  /** Raised or incised — readable by hand, and therefore in the dark. */
  embossed: ['touch'] as readonly SenseChannel[],
  /** Both, and the expensive one to make. */
  both: ['vision', 'touch'] as readonly SenseChannel[],
} as const;

/** An authored mark form — one of the {@link MARK_FORMS} keys. */
export type MarkForm = keyof typeof MARK_FORMS;

/**
 * **The second axis: what symbol system the marks are in** — a `script`
 * row's path (`/platform/scripts/braille`,
 * `/culture/ninefold-hold/scripts/tally`), `''` for the common letters.
 *
 * `form` and `script` are independent, and collapsing them is the thing
 * this field exists to undo:
 *
 * | | how it is MADE (form) | what system it is IN (script) | gates |
 * |---|---|---|---|
 * | raised common lettering | embossed | `''` | perceive: touch **and** vision |
 * | braille | embossed | braille | perceive: touch · decode: braille |
 * | a ciphered dispatch | inked | cipher | perceive: vision · decode: cipher |
 * | the tally board | embossed | tally | perceive: touch · decode: tally |
 *
 * Braille and cipher are the same field pointed in opposite directions —
 * one includes a reader through a different channel, the other excludes
 * one through a different system. A script the reader cannot read is
 * *withheld*, never mangled (scrambled text in a text game is
 * indistinguishable from a bug): named when its row says how a non-reader
 * names it (`described`), else the shipped *"not in any script you know"*.
 */
export interface Marked extends Readable {
  /** The text the marks carry. Empty = blank. */
  getMarkText(): string;
  setMarkText(text: string): void;
  /** The authored form (`inked` · `embossed` · `both`). */
  getMarkForm(): MarkForm;
  setMarkForm(form: string): void;
  /**
   * The sense channels these marks can be perceived through — the
   * derived half of the form. `read` gates on this.
   */
  getMarkModalities(): readonly SenseChannel[];
  /**
   * **Does perceiving these marks need light?** True iff the marks are
   * vision-only. Embossed text bypasses the light gate entirely, which
   * is the whole mechanical payoff of the decomposition.
   */
  requiresLightToRead(): boolean;
  /** The `script` row the marks are in; `''` = the common letters. */
  getMarkScript(): string;
  /**
   * Cite the script by path, and load its row (the setter returns its load;
   * a path with no row throws — an authored citation). `''` = the common
   * letters.
   */
  setMarkScript(path: string): Promise<void>;
  /** The `language` row the words are in, by path; `''` = the common tongue. */
  getMarkLanguage(): string;
  /** Say what language the words are in, and load its row (as {@link setMarkScript}). */
  setMarkLanguage(path: string): Promise<void>;
  /**
   * ⭐ Decode: can `reader` read the script these marks are in, and the
   * language the words are? `null` when they can; else the refusal that words
   * it. `read` and `recite` both ask it.
   */
  scriptRefusalFor(reader: Stuff): Promise<ScriptRefusal | null>;
  /**
   * ⭐ How many more characters this surface takes (underwater review): 0
   * for a thing that takes no writing (a printed book, a carved stone).
   */
  getWritingRoom(): number;
  setWritingRoom(chars: number): void;
  /**
   * ⭐ `write <words> on <this>` — the world's verb for putting words on a
   * thing (underwater review; the diver's slate was its first surface).
   * Added after what is there; how it reads is this surface's own form
   * (ink needs light and runs when wet; a scratch does not). Refusals in
   * words. ⛔ There is no private writing: what is written here, anyone
   * who can read it reads — a note to yourself is writing on a thing of
   * your own.
   */
  writeOn(by: Stuff, words: string, medium?: Stuff): { ok: true; line: string } | { ok: false; reason: string; line: string };
  /**
   * ⭐ The `write` verb's act (controller-liquidity W8): {@link writeOn}, at
   * `page` when one is named. A page is a book's — a thing with none
   * refuses `not-a-book`; `Book` writes the page (the open one when none is
   * named).
   */
  inscribe(
    by: Stuff,
    words: string,
    opts?: { page?: number; medium?: Stuff },
  ): Promise<{ ok: true; line: string } | { ok: false; reason: string; line: string }>;
  /**
   * ⭐ WHOSE mark this bears — a DEVICE, not words: a potter's stamp on a
   * pot's base, a die's device on a struck token, the device cut in the
   * stamp or the die itself (ceramics review, 2026-10-28). An identity
   * path; `''` = none. One mark, wherever it was pressed: impressing copies
   * the tool's device onto the soft thing (`takeDeviceFrom`).
   *
   * ⭐ A device is pressed or cut, so it is always RELIEF — seen or felt
   * ({@link DEVICE_MODALITIES}), whatever form the thing's writing takes
   * (B106: stamping used to turn an inked label embossed).
   */
  getMarkDevice(): string;
  setMarkDevice(identityPath: string): void;
  /** Press `tool`'s device into this. The thing's own writing is untouched. */
  takeDeviceFrom(tool: Stuff & Marked): string;
  /**
   * ⭐ The device as `viewer` knows it (B106): *your own mark*, *Hester's
   * mark* when the viewer knows Hester (their recognition of her), else *a
   * maker's mark you do not know* — never a stranger's name for free.
   * `null` when it bears none. Whether the viewer can make it out at all
   * is the caller's question (`PerceptionApi.canMakeOutMarks` with
   * {@link DEVICE_MODALITIES}).
   */
  deviceFor(viewer: Stuff): string | null;
  /**
   * @hook ⭐ Bring the marks up to date before they are read (harbors B2):
   * a surface whose words are DERIVED from a record elsewhere —
   * a ship register's page, a printed sheet's edition, a ledger's papers —
   * reads the record here, so `getMarkText()` stays a sync read. Default:
   * nothing (authored marks are what they are).
   */
  refreshMarks(viewer: Stuff): Promise<void>;
  /**
   * @hook ⭐ What reading this writes into the reader (the
   * reading-writes-claims protocol): a chart's places into the map, a
   * printed recipe's *known-of* into the chronicle. Runs after the text has
   * landed. Returns a line to tell the reader, or `null` for nothing.
   * Default: teaches nothing.
   */
  teach(reader: Stuff): Promise<string | null>;
  /**
   * @hook ⭐ The marks as THIS reader reads them: handwriting
   * names its hands as the reader knows the writers. The stored text
   * (`getMarkText`) stays the words alone — it is stack identity. Default:
   * the stored text.
   */
  textFor(viewer: Stuff): string;

  // ---------- storage (public for the applier) ----------
  markText: string;
  markForm: string;
  markScript: string;
  markLanguage: string;
  writingRoom: number;
  markDevice: string;
}

/** ⭐ One passage of handwriting, and whose hand wrote it. */
export interface Passage {
  text: string;
  /** The writer's identity path; `''` when nobody is known to have written it. */
  hand: string;
}

/** ⭐ A device is relief — pressed or cut — so it is seen or felt. */
export const DEVICE_MODALITIES: readonly SenseChannel[] = MARK_FORMS.both;

/**
 * ⭐ The device a thing bears, in words a look gives it: whose mark, as the
 * viewer knows it. Relief, so it is felt as well as seen and reads in the
 * dark. A thing that bears none says nothing.
 */
const deviceAugmenter: MarkupAugmenter = (text, host, viewer, opts) => {
  if (opts?.filter) return text;
  if (!MixinApi.isMarked(host)) return text;
  const mark = host.deviceFor(viewer);
  if (mark === null || !PerceptionApi.canMakeOutMarks(viewer, host, DEVICE_MODALITIES)) return text;
  const line = `It bears ${mark}.`;
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
};

/** Litres of paint a lettered character takes (sign-writing, a brush's width). */
const LITRES_PER_LETTER = 0.002;
/** A lettered stroke's set film, m. */
const LETTER_FILM_M = 0.00003;

export function MarkedMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class MarkedMixin extends ReadableMixin(Base) implements Marked {
    static _mixinName = 'MarkedMixin';

    /**
     * **The capability declares the verb; the item never does**
     * (requirements D23). A scroll does not say *"I grant read"* — it
     * bears marks, and that is sufficient. Written once here, and every
     * member of the capability gets it free: scrolls, spellbooks,
     * labels, signposts.
     *
     * Surfacing stays contextual (the list reflects what is actionable
     * *here*), which costs nothing because the affordance machinery
     * already computes reachability. What it must NOT do is vary with
     * anything hidden: a spent scroll still affords `read` (D34), or
     * the affordance list becomes a free state readout.
     */
    static commandContributions: CommandContributions = {
      self: [],
      // ⭐ `write` beside `read`: a surface with no room says so in words.
      peers: ['platform/cmd/perception/read.yaml', 'platform/cmd/inventory/write.yaml'],
      environment: ['platform/cmd/perception/read.yaml', 'platform/cmd/inventory/write.yaml'],
    };

    static markupAugmenters: MarkupAugmenter[] = [deviceAugmenter];

    static fieldMeta: FieldMeta = {
      // A stamped brick and a bare one, or tokens off two dies, do not stack.
      markDevice: { persistent: true, authorable: true, stackIdentity: true },
      // ⭐ Two sheets with different words are different goods (paper): a
      // written sheet never merges into the blank ream it came off.
      markText: { persistent: true, authorable: true, stackIdentity: true },
      markForm: { persistent: true, authorable: true },
      markScript: { persistent: true, authorable: true },
      markLanguage: { persistent: true, authorable: true, stackIdentity: true },
      writingRoom: { persistent: true, authorable: true },
    };

    /** What the marks say. */
    public markText: string = '';

    /** Ink is the ordinary case, so it is the default. */
    public markForm: string = 'inked';

    /** The common letters are the ordinary case, so they are the default (`''`). */
    public markScript: string = '';

    /** The common tongue is the ordinary case, so it is the default (`''`). */
    public markLanguage: string = '';

    /** Characters this surface still takes; 0 takes no writing (the default). */
    public writingRoom: number = 0;
    /** Whose device this bears — an identity path; `''` = none. */
    public markDevice: string = '';

    public getMarkDevice(): string {
      return this.markDevice;
    }

    public setMarkDevice(identityPath: string): void {
      this.markDevice = typeof identityPath === 'string' ? identityPath.trim() : '';
    }

    public takeDeviceFrom(tool: Stuff & Marked): string {
      const device = tool.getMarkDevice();
      if (device === '') return '';
      this.markDevice = device;
      return device;
    }

    public deviceFor(viewer: Stuff): string | null {
      const device = this.getMarkDevice();
      if (device === '') return null;
      if (viewer.getIdentityPath() === device) return 'your own mark';
      const name = MixinApi.isBeliefStore(viewer) ? viewer.knownNameOf(device) : null;
      return name ? `${name}'s mark` : "a maker's mark you do not know";
    }

    /** @hook See {@link Marked.refreshMarks}. Authored marks need nothing. */
    public async refreshMarks(_viewer: Stuff): Promise<void> {}

    /** @hook See {@link Marked.teach}. Most marks teach nothing. */
    public async teach(_reader: Stuff): Promise<string | null> {
      return null;
    }

    /** @hook See {@link Marked.textFor}. Most marks read the same to everyone. */
    public textFor(_viewer: Stuff): string {
      return this.getMarkText();
    }

    /**
     * ⭐ `read` = perceive + decode (requirements D33), the thing's own
     * answer (controller-liquidity W8 — it was `ReadController`'s).
     *
     * **Perceive.** `canMakeOutMarks` owns the whole intersection — the
     * reader's channels against the marks' modalities, light gating only
     * the vision branch; a device is relief (B106), felt where the writing
     * cannot be read. **Decode.** {@link scriptRefusalFor} — the reader is
     * asked whether they read the script. Withheld, never mangled.
     * Then what reading writes into the reader (`teach`), after the text.
     *
     * A place is a book's; a sheet has none (`Book` overrides).
     */
    public async readFor(viewer: Stuff, ask?: ReadAsk): Promise<ReadDone | ReadRefusal> {
      if (ask !== undefined) return { ok: false, reason: 'not-a-book' };
      const self = this as unknown as Stuff & Marked;
      // Marks derived from a record are read now, so the text is a sync read.
      await this.refreshMarks(viewer);
      const device = PerceptionApi.canMakeOutMarks(viewer, self, DEVICE_MODALITIES)
        ? this.deviceFor(viewer)
        : null;
      if (!PerceptionApi.canMakeOutMarks(viewer, self)) {
        if (device !== null) {
          return { ok: true, facts: { kind: 'device', device, hasText: this.getMarkText().length > 0 } };
        }
        // The refusal names the reason the reader can actually observe.
        return this.requiresLightToRead()
          ? { ok: false, reason: 'too-dark-to-read' }
          : { ok: false, reason: 'no-channel-for-marks' };
      }
      const undecoded = await this.scriptRefusalFor(viewer);
      if (undecoded !== null) return undecoded;
      const text = this.textFor(viewer);
      const taught = await this.teach(viewer);
      return { ok: true, facts: { kind: 'marks', text, device, taught } };
    }

    /**
     * ⭐ A hand as THIS viewer knows its writer — the device
     * mark's rule: *your hand*, *Hester's hand*, *a hand you do not know*.
     */
    protected handFor(viewer: Stuff, hand: string): string {
      if (hand === '') return 'an unknown hand';
      if (viewer.getIdentityPath() === hand) return 'your hand';
      const name = MixinApi.isBeliefStore(viewer) ? viewer.knownNameOf(hand) : null;
      return name ? `${name}'s hand` : 'a hand you do not know';
    }

    /** Passages by the hand that wrote them, in order, each run of one hand named as this viewer knows it. */
    protected handsIn(viewer: Stuff, passages: readonly Passage[]): TextHand[] {
      const runs: Array<{ whose: string; passages: string[] }> = [];
      passages.forEach((p, i) => {
        if (passages[i - 1]?.hand === p.hand) runs.at(-1)!.passages.push(p.text);
        else runs.push({ whose: this.handFor(viewer, p.hand), passages: [p.text] });
      });
      return runs;
    }

    /** The same in one line of words. */
    protected passagesFor(viewer: Stuff, passages: readonly Passage[]): string {
      return this.handsIn(viewer, passages).map((h) => `(in ${h.whose}) ${h.passages.join(' / ')}`).join(' / ');
    }

    /**
     * ⭐ The ink to hand: the vessel named (`with <pot|pen>`),
     * else the first vessel the writer holds whose contents are ink. For a
     * surface that takes INK — paper; a slate scratches and needs none.
     */
    protected inkInHand(by: Stuff, medium?: Stuff): Stuff | null {
      const holdsInk = (v: Stuff): boolean => {
        if (!MixinApi.isBulkable(v) || !v.hasInteriorBulk()) return false;
        const m = v.getBulkMaterial('interior');
        return m !== null && m.hasTag('ink') && v.getBulkAmount('interior').rawValue() > 0;
      };
      if (medium !== undefined) return holdsInk(medium) ? medium : null;
      if (!MixinApi.isContainer(by)) return null;
      return by.getContents().find((c) => holdsInk(c)) ?? null;
    }

    /** Draw the ink `chars` written characters took. */
    protected spendInk(ink: Stuff, chars: number): void {
      if (!MixinApi.isBulkable(ink)) return;
      const have = ink.getBulkAmount('interior').rawValue();
      ink.setBulkAmount('interior', Quantity.of(Math.max(0, have - chars * INK_LITRES_PER_CHAR), 'L'));
    }

    /**
     * ⭐ Mint the *known-of* claims a page teaches, once each: reading ABOUT a
     * dish tells you it exists and lets you recognize it (the recipes slate
     * § 4). How a recipe is held and consulted is the recipes build's.
     * Returns the line to tell the reader, or `null` for nothing new.
     */
    protected async teachRecipes(reader: Stuff, teaches: readonly EditionTeaching[]): Promise<string | null> {
      if (teaches.length === 0 || !MixinApi.isPersona(reader)) return null;
      const learned: string[] = [];
      for (const t of teaches) {
        const key = RecipeKnowledge.knownKey(t.recipeId);
        if (await reader.hasClaimed(key)) continue;
        await reader.recordChronicleOnce(key, RecipeKnowledge.knownEntry(t.name));
        learned.push(t.name);
      }
      if (learned.length === 0) return null;
      return `You know of ${learned.join(' and ')} now.`;
    }

    /**
     * ⭐ What the marks say — unless they were inked on something you can
     * carry that has been soaked (underwater D29 seam 2): the ink has run.
     * Drying it does not bring the words back; the text is still stored,
     * the reading is what failed. Fixed things (a sign in the rain) and
     * marks that are not ink (chalk, a scratched slate) are unaffected.
     */
    public getMarkText(): string {
      const self = this as unknown as Stuff;
      // ⭐ Burnt to ash: the words went with the page. The same
      // shape as the ink rule below — the text is stored, the reading fails.
      if (
        this.markText !== '' &&
        MixinApi.isCombustible(self) &&
        MixinApi.isTangible(self) &&
        self.getCharMaterialPath() !== null &&
        self.getMaterial()?.getTemplatePath() === self.getCharMaterialPath()
      ) {
        return 'Nothing is left of it but ash.';
      }
      if (
        this.markForm === 'inked' &&
        this.markText !== '' &&
        MixinApi.isWet(self) &&
        self.getWetness() >= INK_RUNS_AT &&
        !(MixinApi.isContainable(self) && self.isFixedInPlace())
      ) {
        return 'The ink has run; nothing of it can be read.';
      }
      // ⭐ Words lettered in paint live in their coats (paint D10): they read
      // in any weather, and go when the weather takes the coat.
      if (MixinApi.isFaced(self)) self.reconcileWeather();
      const painted = MixinApi.isFaced(self)
        ? self.getCoats('outside').map((c) => c.marks).filter((m): m is string => typeof m === 'string' && m !== '')
        : [];
      if (painted.length === 0) return this.markText;
      return [this.markText, ...painted.reverse()].filter((t) => t.trim() !== '').join(' / ');
    }

    public setMarkText(text: string): void {
      this.markText = typeof text === 'string' ? text : '';
    }

    public getMarkForm(): MarkForm {
      return (this.markForm in MARK_FORMS ? this.markForm : 'inked') as MarkForm;
    }

    public setMarkForm(form: string): void {
      if (!(form in MARK_FORMS)) {
        throw new RangeError(
          `markForm: unknown form '${form}' (expected ${Object.keys(MARK_FORMS).join(' | ')})`,
        );
      }
      this.markForm = form;
    }

    public getMarkModalities(): readonly SenseChannel[] {
      return MARK_FORMS[this.getMarkForm()];
    }

    public requiresLightToRead(): boolean {
      return !this.getMarkModalities().includes('touch');
    }

    public getWritingRoom(): number {
      return Math.max(0, Math.floor(this.writingRoom || 0));
    }

    public setWritingRoom(chars: number): void {
      this.writingRoom = Number.isFinite(chars) && chars > 0 ? Math.floor(chars) : 0;
    }

    /** @hook See {@link Marked.inscribe}. A page is a book's. */
    public async inscribe(
      by: Stuff,
      words: string,
      opts?: { page?: number; medium?: Stuff },
    ): Promise<{ ok: true; line: string } | { ok: false; reason: string; line: string }> {
      if (opts?.page !== undefined) {
        const self = this as unknown as Stuff;
        return { ok: false, reason: 'not-a-book', line: `${self.getPresentation()} has no pages.` };
      }
      return this.writeOn(by, words, opts?.medium);
    }

    public writeOn(by: Stuff, words: string, medium?: Stuff): { ok: true; line: string } | { ok: false; reason: string; line: string } {
      const self = this as unknown as Stuff;
      const text = words.trim();
      if (text === '') return { ok: false, reason: 'nothing-to-write', line: 'Write what?' };
      if (this.getWritingRoom() <= 0) {
        return { ok: false, reason: 'no-room', line: `There is nowhere to write on ${self.getPresentation()}.` };
      }
      // A thing you can carry, you write on in your hands; a fixed one
      // (a wall, a board) where it stands.
      const held = MixinApi.isContainable(self) && self.getContainer() === by;
      const fixed = MixinApi.isContainable(self) && self.isFixedInPlace();
      if (!held && !fixed) {
        return { ok: false, reason: 'not-holding', line: `You need ${self.getPresentation()} in your hand to write on it.` };
      }
      // ⭐ In PAINT (paint D10): the words go on as a coat — the surface must
      // take one, the medium must lay one — and they last as the coat does.
      if (medium !== undefined) return this.letterInPaint(by, text, medium);
      const before = this.markText.trim();
      const next = before === '' ? text : `${before} / ${text}`;
      if (next.length - before.length > this.getWritingRoom()) {
        return { ok: false, reason: 'full', line: `There is no room left on ${self.getPresentation()} for that.` };
      }
      this.writingRoom = this.getWritingRoom() - (next.length - before.length);
      this.markText = next;
      const how = this.getMarkForm() === 'inked' ? 'write' : 'scratch';
      return { ok: true, line: `You ${how} "${text}" on ${self.getPresentation()}.` };
    }

    /** A litre letters about this many characters of sign-writing. */
    private letterInPaint(
      _by: Stuff,
      text: string,
      medium: Stuff,
    ): { ok: true; line: string } | { ok: false; reason: string; line: string } {
      const self = this as unknown as Stuff;
      if (!MixinApi.isFaced(self)) {
        return { ok: false, reason: 'not-faced', line: `Paint will not take on ${self.getPresentation()}.` };
      }
      const held = MixinApi.isBulkable(medium) && medium.hasInteriorBulk() ? medium.getBulkMaterial('interior') : null;
      if (held === null || !MixinApi.hasCoating(held) || !held.getLaysCoat() || !MixinApi.isBulkable(medium)) {
        return { ok: false, reason: 'not-paint', line: `What is in ${medium.getPresentation()} will not letter anything.` };
      }
      const litres = Math.max(0.01, text.length * LITRES_PER_LETTER);
      const have = medium.getBulkAmount('interior').rawValue();
      if (have + 1e-9 < litres) {
        return { ok: false, reason: 'source-too-low', line: `There is not enough left in ${medium.getPresentation()} to letter that.` };
      }
      medium.setBulkAmount('interior', Quantity.of(have - litres, 'L'));
      const makeup = medium.getBulk('interior').getPayload()?.paint;
      self.reconcileWeather();
      self.layCoat('outside', makeup?.binder || (held.getTemplatePath() ?? ''), LETTER_FILM_M, 0, makeup);
      const top = self.getCoats('outside')[0];
      if (top !== undefined) top.marks = text;
      const color = makeup ? ` in ${new Paint(makeup).colorTag()}` : '';
      return { ok: true, line: `You letter "${text}" on ${self.getPresentation()}${color}, the paint wet on the brush.` };
    }

    public getMarkScript(): string {
      return this.markScript;
    }

    public setMarkScript(path: string): Promise<void> {
      this.markScript = typeof path === 'string' ? path.trim() : '';
      if (this.markScript === '') return Promise.resolve();
      return CultureApi.scripts().ensure(this.markScript).then(() => undefined);
    }

    public getMarkLanguage(): string {
      return this.markLanguage;
    }

    public setMarkLanguage(path: string): Promise<void> {
      this.markLanguage = typeof path === 'string' ? path.trim() : '';
      if (this.markLanguage === '') return Promise.resolve();
      return CultureApi.languages().ensure(this.markLanguage).then(() => undefined);
    }

    /**
     * Why `reader` cannot decode these marks, or `null` when they can.
     *
     * @nothing the reader can read the script (the common letters, a common
     * script, or a script a language they know names) and knows the language:
     * no refusal, the read proceeds.
     */
    public async scriptRefusalFor(reader: Stuff): Promise<ScriptRefusal | null> {
      return (await this.lettersClosedTo(reader)) ?? (await this.wordsClosedTo(reader));
    }

    /**
     * The language's refusal, when the reader does not know it.
     *
     * @nothing the reader knows the language, or the words are in the common tongue.
     */
    private async wordsClosedTo(reader: Stuff): Promise<ScriptRefusal | null> {
      const language = await CultureApi.languages().closedTo(reader, this.getMarkLanguage());
      return language === null ? null : { ok: false, reason: 'language-closed', facts: { language: language.inWords() } };
    }

    /**
     * The script's refusal, when the reader does not read it.
     *
     * @nothing the reader reads these letters.
     */
    private async lettersClosedTo(reader: Stuff): Promise<ScriptRefusal | null> {
      const path = this.getMarkScript();
      if (path === '') return null;
      // Resident by construction (the setter returned the load); awaited
      // all the same, as an act awaits its row.
      const script = await CultureApi.scripts().ensure(path);
      if (script.common) return null;
      // A non-Linguist (an animal) reads only the common letters.
      if (MixinApi.isLinguist(reader) && reader.readsScript(path)) return null;
      const it = this as unknown as Stuff;
      return script.described !== null
        ? { ok: false, reason: 'script-named', facts: { it, described: script.described } }
        : { ok: false, reason: 'script-unknown', facts: { it, script: path } };
    }
  };
}
