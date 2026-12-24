/**
 * AssembledMixin — a durable thing **made of parts that keep their
 * identity** (assembly D3, D7, D8).
 *
 * Crafting is transformation by default: a recipe consumes its inputs and
 * the output is one material and one mass, with no memory of what went in.
 * That is right for a knife from a bar and wrong for a pick, whose haft
 * splits while its head is still good — and for a cask, which is thirty
 * staves, two heads and six hoops, and is mended one stave at a time.
 *
 * Two records, on two different things:
 *
 * - **The BILL is on the KIND** (the row, `bill:`, authored): what parts a
 *   thing of this kind is made of, in what roles, held by which joints.
 *   A part whose own row has a bill is a sub-assembly — nesting is by row
 *   reference, so the depth of an assembly is bounded by what a player
 *   DECIDES about, never by how many pieces it has (the leaf rule).
 * - **The PARTS RECORD is on the INSTANCE** (`parts` + `joints`, runtime
 *   state): what actually went in — which material, what grade, who made
 *   it, how worn, how many members have failed — and the tension of every
 *   joint. Plain arrays of plain records (no Map, no class instance — the
 *   `imparts` precedent), so they persist with the host and need no
 *   marshaller, and they are NOT child objects: thirty staves are a line
 *   with `count: 30`, never thirty things to walk.
 *
 * ⭐ **Wear and failure are two things.** A line's `condition` is the set's
 * gradual wear; `failed` counts discrete member failures. *The haft is
 * split* is `failed 1` on a count-1 line; *one stave is sprung* is `failed
 * 1` on a count-30 line; *the hoops are slack* is a joint whose `tension`
 * fell with every line sound.
 *
 * ⭐⭐ **Composed on the FAMILIES, and a thing with no bill is ONE PIECE**
 * (repair D4, the owner's ruling). A pick and a whetstone are both `Tool`s;
 * the pick has a bill and lists its head and haft, the whetstone has none
 * and says *"It is one piece."* `isOnePiece()` is the mixin's own answer
 * and every method is total on it, so no caller asks "is this one really
 * an assembly?" — the guard that made the first cut's family composition
 * the wrong-host tell is unnecessary when nothing needs guarding. (The
 * assembly build's narrow twins — `AssembledTool`, `AssembledChair` and
 * seven more — were folded back into their families, 2026-10-17.)
 * `lint:bills` arm 7 holds the bill-to-class direction.
 *
 * A FOUND thing (spawned from a row with a bill, never crafted) reads its
 * derived properties off the bill at defaults and MATERIALIZES its record
 * on its first mutating act (`ensureParts`) — so a spawned cask yields
 * thirty generic oak staves to a salvager, and a spawned pick that takes a
 * jar gets a haft line at that moment.
 *
 * Requires {@link DurableMixin} beneath it — an assembly is a durable good
 * whose wear has somewhere to go.
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import { NameTakingMixin } from '../description/NameTaking';
import { Mixins } from '../mixin';
import type { AnyConstructor } from '../../api/mixin';
import { MixinApi } from '../../api/mixin';
import type { MarkupAugmenter } from '../../api/mml';
import type { CommandContributions } from '../../api/command';
import type { Stuff } from '../stuff/Stuff';
import type { Tangible } from '../material/Tangible';
import type { VetoResult } from '../errors';
import type { Durable, DecayCeiling, MendRecord } from '../material/Durable';
import { DecayMark, ScourTally, type BrushOffer, type DecayMarkRecord, type ScourAnswer } from '../material/DecayMark';
import type { DecayStay } from '../material/Degradation';
import type Material from '../material/Material';
import { Construction } from '../material/Construction';
import type { Channel } from '../material/Channel';
import { Grade, type GradeBand } from './Grade';
import { StuffApi } from '../../api/stuff';
import { MaterialApi } from '../../api/material';
import { GrammarApi } from '../../api/grammar';
import { AppApi } from '../../api/app';
import { AppSettingKeys } from '../config/AppSettings';
import { WorldClockApi } from '../../api/worldclock';
import { BiomeApi } from '../../api/biome';
import { SubscriptionApi } from '../../api/subscription';
import { type JointDescriptor } from './Joint';
import { CraftingApi } from '../../api/crafting';

// ---------------------------------------------------------------- the bill

/** What a part DOES in the whole — the four roles (assembly D3). */
export const PART_ROLES = ['structural', 'fastener', 'wear', 'facing'] as const;
export type PartRole = (typeof PART_ROLES)[number];

/** One line of a kind's bill: a part, the row it is, how many, its role. */
export interface BillPart {
  /** The part's name in this whole — `haft`, `stave`, `hoop`. A NOUN. */
  part: string;
  /** The row a fitted member is (or, for a found thing, would have been). */
  template: string;
  count: number;
  role: PartRole;
  /** The plural noun, when `part + 's'` is wrong (`stave` → `staves`). */
  plural?: string;
  /**
   * What a FOUND thing's part is made of — a material path. Absent, a
   * found thing's part is the whole's material (a cask's staves are oak).
   * A crafted thing never reads it: its record is what actually went in.
   */
  material?: string;
  /**
   * What SHAPE a found thing's part is (`bladed` on an axe's head) — the
   * edge a found tool has to be honed. A crafted thing's line reads the
   * consumed part's own form instead.
   */
  form?: string;
  /**
   * ⭐ The name a FOUND thing's part bears (repair D18, the heirloom): the
   * name lives in the part, so a re-hilted blade keeps it. Only a found
   * thing reads it — a crafted sword is nameless.
   */
  name?: string;
}

/** One joint of a kind's bill: which parts it holds, by which method. */
export interface BillJoint {
  /** The joint's name in this whole — `hafting`, `hooping`. */
  key: string;
  /** The `Joint` row's key — `wedged`, `hooped`. */
  method: string;
  /** The parts the joint holds together. A joint spans a SET (D16). */
  members: string[];
  /** The `role: fastener` part that makes the joint, if any (the hoop). */
  fastener?: string;
}

/** A kind's bill — authored on the row. */
export interface Bill {
  parts: BillPart[];
  joints?: BillJoint[];
  /**
   * ⭐ The coat the maker's RE-FIRE lays inside — a material path (the
   * cooper's char on a cask). `repair`'s re-fire rung reads it when the
   * inside wall has given everything (matter-model-overlaps D11); a kind
   * that names none is not re-fired.
   */
  refire?: string;
}

// ------------------------------------------------------- the parts record

/** What actually went in, per line (assembly D3). */
export interface PartLine {
  /** The bill's part name, or the recipe slot's when there is no bill. */
  part: string;
  /** The row that was consumed (or the bill's, for a found thing). */
  template: string;
  count: number;
  role: PartRole;
  /** The material path of what went in. */
  material: string;
  /** How it was SHAPED — a stock form (`riven`/`sawn`), a covering form. */
  form?: string;
  grade: GradeBand;
  /** 0..1 — the set's wear gauge. */
  condition: number;
  /** Members that have failed discretely (sprung, split, warped). */
  failed: number;
  /** Worked unseasoned (the seasoning axis, assembly D2). */
  green?: boolean;
  /** Game-seconds it was fitted green — the warp clock starts here. */
  greenAt?: number;
  /** It dried in place and moved: a member failed for that reason. */
  warped?: boolean;
  /**
   * ⭐ A SEAT never filled — a thrown jug's handle before anybody fits one
   * (ceramics drive). Its members count as failed (so `fit` takes them
   * first), but it is not worn through or broken: the look says the piece
   * WANTS it. Cleared the moment a member is fitted.
   */
  empty?: boolean;
  /**
   * A flat-sawn member that has dried — its face is hollow across the
   * width. Harmless in a pegged frame; a joint that needs its members
   * flat (glue) seats short of it.
   */
  cupped?: boolean;
  /**
   * ⭐ The room the line's members took as they went in, m³ — the whole
   * line, every member (size and carrying D2). An assembly's volume is the
   * sum of its lines'; a line with none recorded (a found thing's bill)
   * leaves the whole to answer by its own mass.
   */
  volumeM3?: number;
  /** Identity paths of everyone who made or fitted a member of this line. */
  makers: string[];
  /** The nested record, when the fitted part was itself an assembly. */
  parts?: PartLine[];
  joints?: JointState[];
  /** Its plural noun, carried from the bill. */
  plural?: string;
  /**
   * 0..1 — the edge of a part whose form cuts or pierces (repair D3). Absent
   * reads keen. It is the loose part's own `keenness`, carried in.
   */
  keenness?: number;
  /**
   * ⭐ The name this part bears (D18). A fitted part is not an object of
   * its own, so its `Named` name rides its line here; the whole answers
   * to it (`getName`), and a part drawn out carries it back onto the
   * loose part's own `Named` field.
   */
  name?: string;
  /** Every mend this part has had (repair D10), carried in and out. */
  mends?: MendRecord[];
  /** The recipe that made the member, when one did (repair D1). */
  recipe?: string;
  /** The trade of the mould the member set in, when it was cast (D1). */
  castDiscipline?: string;
  /**
   * ⭐ The line's decay marks (decomposition D2) — rust, rot, mold, frost.
   * Each is a ceiling on the line's condition while it stands; written once
   * at mint from the row's `decay:`, cleared only by what cures it (a part
   * fitted whole, a reforge).
   */
  decay?: DecayMarkRecord[];
  /** Metal the line's corrosion has cost, kg (D4) — back only with new metal. */
  lostKg?: number;
}

/** What a part carries into a line when it is fitted (repair D2). */
export interface FittedMember {
  material: string;
  grade: GradeBand;
  form?: string;
  green?: boolean;
  cupped?: boolean;
  maker: string;
  parts?: PartLine[];
  joints?: JointState[];
  /** The part's own wear. Absent, a fitted member is sound. */
  condition?: number;
  keenness?: number;
  name?: string;
  mends?: MendRecord[];
  recipe?: string;
  castDiscipline?: string;
}

/** One joint's live state. */
export interface JointState {
  /** The bill's joint key. */
  key: string;
  /** The Joint row's key. */
  method: string;
  /** The parts it holds. */
  members: string[];
  fastener?: string;
  /** 0..1 — slack below the `crafting.jointSlackThreshold` dial. */
  tension: number;
  /** Identity path of whoever made or last re-made it. */
  maker: string;
  /** ⭐ The glue the line was made with, a material path (paint D11). */
  glue?: string;
  /** 0..1 — how far the glue has set: the line is weak until it has. */
  setProgress?: number;
  /** Game-second the glue was last walked to. */
  glueStampS?: number;
}

/** A gauger's record of a vessel's measure (assembly D13). */
export interface GaugeRecord {
  litres: number;
  /** Identity path of the gauger of record. */
  by: string;
  /** Game-time seconds. */
  at: number;
  /** The standard measure it was gauged against. */
  standardL: number;
  /** The polity whose standard it was. */
  government: string;
}

export interface Assembled {
  /** True when this thing has a bill or a parts record — it IS made of parts. */
  getBill(): Bill | null;
  /** Set (or clear — `null`, a thing of one piece) the bill. */
  setBill(value: unknown): Promise<void> | undefined;
  /** The parts record (materialized from the bill first, for a found thing). */
  getParts(): PartLine[];
  getJoints(): JointState[];
  /** The line for a part name, or null. */
  getLine(part: string): PartLine | null;
  /**
   * Write the record the mint derived. The craft mint's ONE write — called
   * on an output the mint is stamping.
   */
  recordAssembly(parts: PartLine[], joints: JointState[]): void;
  /**
   * ⭐ Make every joint whose row TAKES glue with `glue` (paint D11): the
   * line starts wet — weak until it sets by the glue's own rule over the
   * air it stands in. Returns how many joints took it.
   */
  glueJoints(glue: string): number;
  /** Materialize the record from the bill if it has none (a found thing). */
  ensureParts(): void;
  /**
   * ⭐ What its joints let out, as the SHARE of what it holds an hour
   * (matter-model-overlaps D4): each slack joint ×
   * `crafting.joint.slackSharePerHour` plus each failed structural member
   * (a sprung stave) × `crafting.joint.failedSharePerHour`. `0` is tight.
   * A share, not litres, so a sprung stave is over the liquid-tight line on
   * a cask of any size. A thing of one piece has no joints, and answers 0.
   */
  jointLeakShare(): number;
  /**
   * @hook May `by` fit `count` members to `part` now? (water-supply D10)
   * The default says yes; a plumber's service run refuses its LAST length
   * where the main it names does not serve the premises. Asked after the
   * joints' gates, before anything is spent.
   */
  canTakeMembers(part: string, count: number, by: Stuff): Promise<VetoResult>;
  /**
   * @hook `by` has just fitted members (water-supply D10). A no-op by
   * default; a completed service run cites its main for the premises.
   */
  afterMembersFitted(by: Stuff): Promise<void>;
  /** The line a blow on `channel` lands on — the best resister. */
  partAnswering(channel: Channel): PartLine | null;
  /** Wear one line's set (and fail a member when it wears through). */
  wearLine(part: string, amount: number): void;
  /** Slacken one joint. */
  slackenJoint(key: string, amount: number): void;
  /** The slack joints, below the dial. */
  slackJoints(): JointState[];
  /** The lines with a failed member. */
  failedLines(): PartLine[];
  /** Re-make a joint at full tension under `maker`'s hand. */
  tightenJoint(key: string, maker: string): void;
  /**
   * Replace `k` failed (or, when none failed, worn) members of a line with
   * newly fitted ones. Re-makes every joint the line is a member of.
   */
  replaceMembers(part: string, k: number, fitted: FittedMember): void;
  /** Restore every line's wear (not its failures) and every joint. */
  restoreAll(maker: string): void;
  getGauge(): GaugeRecord | null;
  /** The name a hand is shown by: as the world names it now, else as it was when it did the work. */
  handName(path: string): string | null;
  setGauge(record: GaugeRecord | null): void;
  /**
   * ⭐ No bill and no record — a thing of ONE piece (repair D4). Every
   * method here is total on that: a monolith's wear, edge, name and mends
   * are its own fields.
   */
  isOnePiece(): boolean;
  /** The lines whose form cuts or pierces — the edges a whetstone reaches. */
  edgedLines(): PartLine[];
  /** One line's edge (1 when the line has none recorded). */
  lineKeenness(part: string): number;
  setLineKeenness(part: string, value: number): void;
  /** Hone one line's edge to keen. */
  honeLine(part: string): void;
  /** Dull one line's edge by `amount`. */
  dullLine(part: string, amount: number): void;
  /**
   * ⭐ The name it bears (`Named`'s, repair D18): the named part's, else
   * its own. On a host that does not compose `NamedMixin` it is always
   * `''` and naming it is a no-op — a pail bears no name.
   */
  getName(): string;
  /**
   * Name it: the part that bears the name, or the part a reforge took a
   * name from, else the thing itself (a one-piece thing's `Named` field).
   */
  setName(value: string): void;
  /**
   * May this hand name it? Derived, never stored: it bears no name now,
   * and the latest mend that took a name (`MendRecord.nameLost`) was
   * this hand's — Narsil's rule, the reforger names the re-made blade.
   */
  canBeNamedBy(handPath: string, by?: Stuff | null): boolean;
  /** Append a mend to one line's record. */
  recordLineMend(part: string, record: MendRecord): void;
  /**
   * ⭐ Mend one line (repair D8, D9) — the ONE write a mend makes to a
   * line: its wear up to the hand's ceiling (never down), its grade down by
   * what the hand loses, its joints slackened by an untrained hand, the
   * mend remembered (a reforger — and only a reforger — among its
   * makers). A `reforged` line is re-made: its failures cleared, and a
   * name it bore is TAKEN, the mend recording which (`nameLost`), so the
   * reforger may name it again (Narsil's rule).
   */
  mendLine(part: string, mend: LineMend): void;
}

/** What a mend does to one line — the terms the hand's band set. */
export interface LineMend {
  /** The condition the hand can bring it to. */
  ceiling: number;
  /** Grade bands lost to the hand. */
  gradeLoss: number;
  /** An unpractised hand leaves the joints it touched slack. */
  slackens: boolean;
  record: MendRecord;
  /** The line was failed and is re-made (a reforge). */
  reforged?: boolean;
}

/** Numeric AppSetting read, falling back to the seeded literal. */
function dial(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    if (raw === '' || raw == null) return fallback;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
}

/**
 * ⭐ How far through its species' seasoning a green part dries IN PLACE
 * before it moves enough to warp (assembly D2, AC 19). Grain: oak (365
 * days to season) warps a month after it was fitted green.
 */
const WARP_AFTER_SEASONING_FRACTION = 0.1;
/** How much of its shrinkage a warped member takes off its joints' tension. */
const WARP_SLACK_PER_SHRINKAGE = 6;
/**
 * How much of its shrinkage a CUPPED member takes off a joint that needs
 * its members flat — the same figure as a warp: both are the across-grain
 * shrinkage the board took as it dried, showing up as a gap.
 */
const CUP_SLACK_PER_SHRINKAGE = WARP_SLACK_PER_SHRINKAGE;

/** A whole this wet (wetness `0..1`) wets its glue lines through. */
const GLUE_WET_AT = 0.5;
/** Tension a glue that does not resist the damp at all loses per damp game day. */
const GLUE_DAMP_SLACK_PER_DAY = 0.5;

/**
 * The joint document at `method` (a path), synchronously — the wear route
 * and the look cannot wait. ⭐ Resident by construction (documents D7): the
 * bill's and the joints' setters loaded every joint this assembly cites, so
 * a miss is `DocumentNotResidentError` — never a read from the defaults.
 */
function jointRow(method: string): JointDescriptor {
  return CraftingApi.joints().need(method);
}

function materialAt(path: string): Material | null {
  if (!path) return null;
  return MaterialApi.materials().peek(path) ?? null;
}

/** A line's decay, read (decomposition D2). */
function lineMarks(line: PartLine): DecayMark[] {
  return (line.decay ?? []).map((r) => new DecayMark(r));
}

/** ⭐ The ONE read of a line's ceiling: what its marks let it be mended to. */
function lineCeiling(line: PartLine): number {
  const marks = lineMarks(line);
  return marks.length === 0 ? 1 : Math.min(...marks.map((m) => m.ceiling()));
}

function constructionOf(form: string | undefined): Construction | null {
  if (!form || !Construction.isForm(form)) return null;
  return Construction.of(form);
}

/**
 * ⭐ Whether a form has an EDGE — it delivers a cut or a point as its
 * primary channel (repair D3). An edge is a fact about shape, and shape is
 * the form word: a mace has none, a billhook has one.
 */
function formCuts(form: string | undefined): boolean {
  const c = constructionOf(form);
  if (!c || !c.isWeapon()) return false;
  const p = c.primaryChannel();
  return p === 'edge' || p === 'point';
}

/** Write an optional field, or delete it when the value is absent. */
function setOrDelete<K extends keyof PartLine>(
  line: PartLine,
  key: K,
  value: PartLine[K] | undefined,
): void {
  if (value === undefined) delete line[key];
  else line[key] = value;
}

function isBillPart(v: unknown): v is BillPart {
  if (!v || typeof v !== 'object') return false;
  const p = v as Record<string, unknown>;
  return (
    typeof p.part === 'string' &&
    typeof p.template === 'string' &&
    typeof p.count === 'number' &&
    (PART_ROLES as readonly string[]).includes(p.role as string)
  );
}

/** The plural noun of a line or bill part. */
function nounOf(line: { part: string; plural?: string }, n: number): string {
  if (n === 1) return line.part;
  return line.plural && line.plural.length > 0 ? line.plural : `${line.part}s`;
}

/** The look line: what it is made of, what has failed, what is slack. */
function assemblyAugmenter(text: string, host: Stuff, _viewer: Stuff): string {
  if (!MixinApi.isAssembled(host)) return text;
  // ⭐ A thing with no bill is ONE piece (repair D4) — and says NOTHING
  // about it: every knife and cup saying "It is one piece." was noise, and
  // the `fit` refusal explains itself (client-surface D10).
  if (host.isOnePiece()) return text;
  const lines = host.getParts();
  if (lines.length === 0) return text;
  const describe = (l: PartLine): string => {
    const mat = materialAt(l.material)?.getName();
    const noun = nounOf(l, l.count);
    const qty = l.count === 1 ? GrammarApi.articleFor(mat ?? noun) : GrammarApi.inWords(l.count);
    // The grain, when the part was wood shaped one way or another — the
    // difference between a haft that snaps and one that does not.
    const grain = l.form === 'riven' || l.form === 'sawn' || l.form === 'hewn' ? `${l.form} ` : '';
    const first = `${grain}${mat ?? noun}`;
    const q = l.count === 1 ? GrammarApi.articleFor(first) : qty;
    return mat ? `${q} ${grain}${mat} ${noun}` : `${q} ${grain}${noun}`;
  };
  const sentences: string[] = [];
  const present = lines.filter((l) => !l.empty);
  const wanted = lines.filter((l) => l.empty);
  const made = GrammarApi.joinList(present.map(describe));
  // A joint to a seat nobody has filled is not made yet.
  const joints = host.getJoints().filter((j) => !j.members.some((m) => wanted.some((w) => w.part === m)));
  const methods = [
    ...new Set(
      joints.map((j) => jointRow(j.method).label).filter((m) => m),
    ),
  ];
  // Nothing seated yet (a jug whose one line is the handle it wants) has no
  // "made of" to say — the line read "It is made of ." (ceramics, run 19).
  if (present.length > 0) {
    sentences.push(
      GrammarApi.cap(
        `It is made of ${made}${methods.length > 0 ? `, ${GrammarApi.joinList(methods)}` : ''}.`,
      ),
    );
  }
  for (const l of wanted) {
    sentences.push(GrammarApi.cap(`It wants ${GrammarApi.articleFor(l.part)} ${l.part}.`));
  }
  for (const l of host.failedLines()) {
    if (l.empty) continue;
    const word = failureWordFor(host, l);
    sentences.push(
      l.count === 1
        ? GrammarApi.cap(`The ${l.part} is ${word}.`)
        : GrammarApi.cap(
            `${GrammarApi.inWords(l.failed)} of the ${nounOf(l, l.count)} ${l.failed === 1 ? 'is' : 'are'} ${word}.`,
          ),
    );
  }
  // ⭐ A decayed part that still holds, in one sentence each (decomposition
  // D13): *The stock is pitted with rust.* A line failed whole is said above.
  for (const l of lines) {
    if (l.empty || l.failed >= l.count) continue;
    const marks = lineMarks(l);
    if (marks.length === 0) continue;
    const mat = materialAt(l.material);
    const product = mat && MixinApi.hasDegradation(mat) ? (mat.productOf('corrosion') ?? '') : '';
    sentences.push(
      GrammarApi.cap(`The ${l.part} ${GrammarApi.joinList(marks.map((m) => m.phrase(product)))}.`),
    );
  }
  for (const j of host.slackJoints()) {
    // ⭐ Say WHY when the cause is a cupped member under a flat joint —
    // the lesson is the quartered board, and the look is where it is read.
    const cupped = jointRow(j.method).needsFlat
      ? j.members
          .map((m) => lines.find((l) => l.part === m))
          .find((l) => l?.cupped)
      : undefined;
    sentences.push(
      cupped
        ? GrammarApi.cap(
            `The ${j.key} has never held: the ${cupped.part} has cupped as it dried, and will not lie flat under it.`,
          )
        : j.glue
          ? GrammarApi.cap(`The ${j.key} has let go: the glue line has failed.`)
          : GrammarApi.cap(`The ${j.key} has gone slack.`),
    );
  }
  // ⭐ Whose hands are in it (drive 18): everyone who made or fitted a
  // part, or made a joint — so a mended cask reads two names: as the world
  // names them now, else as they were named when they did the work.
  const hands: string[] = [];
  const name = (path: string): void => {
    const shown = host.handName(path);
    if (shown && !hands.includes(shown)) hands.push(shown);
  };
  for (const l of lines) for (const m of l.makers) name(m);
  for (const j of joints) name(j.maker);
  if (hands.length > 0) {
    sentences.push(`It is the work of ${GrammarApi.joinList(hands)}.`);
  }
  const line = sentences.join(' ');
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}

/** How a failed line's member is described — by the joint it sits in. */
function failureWordFor(host: Assembled, line: PartLine): string {
  // ⭐ A line whose mark IS failure is worded by the mark (decomposition
  // D13): *eaten through with rust*, *rotted through*. A line that failed
  // by USE keeps its joint's word.
  const failing = lineMarks(line).find((m) => m.isFailure());
  if (failing) {
    const mat = materialAt(line.material);
    const product = mat && MixinApi.hasDegradation(mat) ? (mat.productOf(failing.mechanism()) ?? '') : '';
    return failing.phrase(product);
  }
  if (line.warped) return 'warped';
  if (line.role === 'wear') return 'worn through';
  for (const j of host.getJoints()) {
    if (j.members.includes(line.part)) {
      const f = jointRow(j.method).failure;
      // `slack` is a JOINT word; a member that failed in a slack-prone
      // joint has sprung.
      return f === 'slack' ? 'sprung' : f === 'parted' ? 'broken' : f;
    }
  }
  return 'broken';
}

// mixin-order: outside CraftedMixin -- canBeNamedBy: this layer wraps the inner one's
// mixin-order: outside DurableMixin -- getMends, getCondition, setCondition, getDecayMarks, getLostMass, decayCeiling, seedDecay, scourDecay, decayFromHistory, isBroken, wear: this layer wraps the inner one's
// mixin-order: outside PlacingMixin -- __validateComposition__: when both rules fail, the assembly's is the one reported
// mixin-order: outside BulkableMixin -- getVolumeM3: this layer's answer stands over the inner one's
// mixin-order: outside MaturingMixin, MouldMixin -- __validateComposition__: the framework walks this layer first
// mixin-order: outside NamedMixin -- getName, setName: this layer wraps the inner one's
export function AssembledMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class AssembledMixin extends NameTakingMixin(Base) implements Assembled {
    static _mixinName: string = 'AssembledMixin';

    static markupAugmenters: MarkupAugmenter[] = [assemblyAugmenter];

    /**
     * ⭐ `fit` is afforded by WHAT IS BEING FITTED: every assembly in reach
     * makes `fit <part> to <it>` sayable, and every part in reach makes
     * the raise arm (`fit cask`) sayable beside it (assembly D5). A mixin
     * static UNIONS across a class's mixins — the shipped rule — so this
     * reaches every host without naming one.
     */
    static commandContributions: CommandContributions = {
      // ⭐ …and `repair` and `salvage` by the same argument: the rungs are
      // the assembly's (tighten a slack joint, refuse naming a failed part,
      // re-fire a spent cask; take it apart by its joints), and the refusal
      // is the lesson — so the verb must exist wherever the thing does. An
      // instrument-only affordance left a cooper with a driver and a cask
      // unable to say `repair cask` at all (the assembly drive).
      // ⚠ `environment` is how a HELD thing grants a verb to its holder
      // (`self` is the thing's own verbs, and grants nothing). It was
      // `self` until the browser walk: a pick in your hands could not be
      // repaired, a shield could not be salvaged — every drive checkpoint
      // had the assembly lying on the floor, which is `peers`.
      // ⭐ …and `name` (repair D18): a reforged blade's reforger may name
      // it, and the verb has to exist where the blade is or the right is
      // unreachable. Only `Bonded` afforded it, so `name sword …` was "I
      // don't understand 'name'" beside the very sword (the finalize drive
      // — the controller test had skipped the binder). Every other made
      // thing is refused in words, which is the lesson.
      environment: [
        'platform/cmd/crafting/fit.yaml',
        'platform/cmd/crafting/repair.yaml',
        'platform/cmd/crafting/salvage.yaml',
        'platform/cmd/social/people/name.yaml',
      ],
      peers: [
        'platform/cmd/crafting/fit.yaml',
        'platform/cmd/crafting/repair.yaml',
        'platform/cmd/crafting/salvage.yaml',
        'platform/cmd/social/people/name.yaml',
      ],
    };

    static fieldMeta: FieldMeta = {
      // ⭐ The KIND's declaration — authored on the row. Open knowledge: a
      // cooper would tell you a cask is staves and hoops.
      bill: { persistent: true, authorable: true },
      parts: { persistent: true, runtimeState: true },
      joints: { persistent: true, runtimeState: true },
      gauge: { persistent: true, runtimeState: true },
      hands: { persistent: true, runtimeState: true },
    };

    // ⚠ Below `fieldMeta`, never above it: the wiki-spoiler audit's owner
    // scan files a field under the nearest `const` before it, and a
    // `const name` here filed every field of this mixin under `name.*`.
    static __validateComposition__(ctor: AnyConstructor): void {
      const name = (ctor as { name?: string }).name ?? 'class';
      if (!MixinApi.hasMixin(ctor, Mixins.Durable)) {
        throw new Error(
          `${name} composes AssembledMixin without DurableMixin; an ` +
            `assembly's wear has to have somewhere to go (assembly D8).`,
        );
      }
    }

    public bill: Bill | null = null;
    public parts: PartLine[] = [];
    public joints: JointState[] = [];
    public gauge: GaugeRecord | null = null;
    /**
     * ⭐ The name each hand went by when it did its work, by identity path —
     * a maker's mark. Recorded while the maker is live (they are acting),
     * so the work still says whose it is when they are not in the world.
     */
    public hands: Record<string, string> = {};

    /** Remember the name a hand goes by, while it can be read. */
    private noteHand(path: string | undefined): void {
      if (!path || this.hands[path]) return;
      const who = StuffApi.findByTemplatePath<Stuff>(path);
      const shown = who ? who.getPresentation() : null;
      if (shown) this.hands = { ...this.hands, [path]: shown };
    }

    /** The name a hand is shown by: as it is now, else as it was. */
    handName(path: string): string | null {
      if (!path) return null;
      const who = StuffApi.findByTemplatePath<Stuff>(path);
      return (who ? who.getPresentation() : null) ?? this.hands[path] ?? null;
    }

    /**
     * Validating setter — the applier's phase 1 prefers `set<Field>`. A
     * malformed bill throws here; ⭐ the returned promise loads every joint
     * the bill names (by path) and the applier awaits it, so a kind is live
     * only when its joints are, and a path with no joint fails the clone.
     */
    setBill(value: unknown): Promise<void> | undefined {
      if (value === null || value === undefined) {
        this.bill = null;
        return undefined;
      }
      const v = value as { parts?: unknown; joints?: unknown; refire?: unknown };
      if (!Array.isArray(v.parts) || !v.parts.every(isBillPart)) {
        throw new Error(
          `AssembledMixin.setBill: a bill needs 'parts', each ` +
            `{part, template, count, role ∈ ${PART_ROLES.join('|')}}`,
        );
      }
      const joints = Array.isArray(v.joints)
        ? (v.joints as BillJoint[]).map((j) => ({
            key: String(j.key),
            method: String(j.method),
            members: Array.isArray(j.members) ? j.members.map(String) : [],
            ...(j.fastener ? { fastener: String(j.fastener) } : {}),
          }))
        : [];
      if (v.refire !== undefined && (typeof v.refire !== 'string' || v.refire === '')) {
        throw new Error("AssembledMixin.setBill: 'refire' names the material path a re-fire lays");
      }
      const refire = typeof v.refire === 'string' ? v.refire : undefined;
      this.bill = {
        parts: (v.parts as BillPart[]).map((p) => ({ ...p })),
        joints,
        ...(refire !== undefined ? { refire } : {}),
      };
      // The joints — and the re-fire's coat — load with the kind: the
      // applier awaits this.
      const loads: Promise<unknown>[] = joints.map((j) => CraftingApi.joints().ensure(j.method));
      if (refire !== undefined) loads.push(MaterialApi.materials().ensure(refire));
      return loads.length > 0 ? Promise.all(loads).then(() => undefined) : undefined;
    }

    /**
     * The restore door for the joints an assembly CARRIES (runtime state):
     * each joint's document loads with it, so a restored assembly reads its
     * wear and its look synchronously. Runtime writes go through
     * `recordAssembly`, inside an act that held the bill's joints.
     */
    async setJoints(value: JointState[]): Promise<void> {
      const joints = Array.isArray(value) ? value : [];
      for (const j of joints) await CraftingApi.joints().ensure(j.method);
      // …and the glue each line was made with (load-on-use W8).
      await MaterialApi.materials().ensureCitedIn(joints);
      this.joints = joints.map((j) => ({ ...j, members: [...j.members] }));
    }

    /**
     * The restore door for the parts an assembly CARRIES (runtime state),
     * the sibling of {@link setJoints}: each line's material, and a form that
     * names a fabric, loads with it. Then a restored assembly's parts read
     * their material synchronously: the look, the blow a part answers, its
     * warp clock, a repair, a salvage.
     *
     * ⚠ Before 2026-12-06 there was no such door (soak lane census). After a
     * restart a part's material was cold unless something else had loaded
     * it, and those reads fell back silently: no "oak" on the look, the
     * whole item's material answering a blow, green wood that never warped.
     */
    async setParts(value: PartLine[]): Promise<void> {
      const parts = Array.isArray(value) ? value : [];
      await MaterialApi.materials().ensureCitedIn(parts);
      for (const l of parts) {
        if (typeof l.form === 'string' && l.form.startsWith('/') && !MaterialApi.fabrics().has(l.form)) {
          await MaterialApi.fabrics().ensure(l.form);
        }
      }
      this.parts = parts.map((l) => ({ ...l }));
    }


    getBill(): Bill | null {
      if (!this.bill) return null;
      return {
        parts: this.bill.parts.map((p) => ({ ...p })),
        joints: (this.bill.joints ?? []).map((j) => ({ ...j, members: [...j.members] })),
        ...(this.bill.refire !== undefined ? { refire: this.bill.refire } : {}),
      };
    }

    /**
     * ⭐ An assembly takes the room its parts took (size and carrying D2):
     * Σ the parts record's line volumes, recorded as each line went in.
     * A thing with no record of its own (one piece, or found) — or any line
     * that never recorded one — answers by its own mass over its material.
     */
    getVolumeM3(): number | null {
      const self = this as unknown as Stuff & Tangible;
      const host0 = self as unknown as Stuff;
      const bulk = MixinApi.isBulkable(host0) ? (host0.getInteriorCapacity()?.rawValue() ?? 0) / 1000 : 0;
      const matter = MixinApi.isTangible(host0) ? self.getMatterVolumeM3() : null;
      const own = matter === null && bulk <= 0 ? null : (matter ?? 0) + bulk;
      if (this.parts.length === 0) return own;
      let sum = 0;
      for (const line of this.parts) {
        if (!(typeof line.volumeM3 === 'number' && line.volumeM3 > 0)) return own;
        sum += line.volumeM3;
      }
      if (!(sum > 0)) return own;
      // A coopered cask is its staves AND the room they close round.
      const host = self as unknown as Stuff;
      if (MixinApi.isBulkable(host)) sum += (host.getInteriorCapacity()?.rawValue() ?? 0) / 1000;
      return sum;
    }

    getParts(): PartLine[] {
      if (this.parts.length === 0) return this.billLines();
      this.reconcileWarp();
      return this.parts;
    }

    /**
     * ⭐ Green wood dries where it was fitted, shrinks, and MOVES: once a
     * green line has had a tenth of its species' seasoning in place, one of
     * its members has warped (it fails, and says so) and the joints it
     * sits in slacken by what the material shrinks. Reconcile-on-read, once
     * per line — the green flag clears when it has happened. This is the
     * stated reason green work fails (AC 19).
     */
    private reconcileWarp(): void {
      let nowS: number | null = null;
      for (const line of this.parts) {
        if (!line.green || !line.greenAt) continue;
        const m = materialAt(line.material);
        const days = m && MixinApi.hasShrinkage(m) ? m.getSeasoningDays() : 0;
        if (days <= 0) continue;
        nowS ??= WorldClockApi.getNow().rawValue();
        if (nowS - line.greenAt < days * WARP_AFTER_SEASONING_FRACTION * 86_400) continue;
        line.green = false;
        line.warped = true;
        if (line.failed < line.count) line.failed += 1;
        const slack = (m && MixinApi.hasShrinkage(m) ? m.getGreenShrinkage() : 0) * WARP_SLACK_PER_SHRINKAGE;
        for (const j of this.joints) {
          if (j.members.includes(line.part)) j.tension = Math.max(0, j.tension - slack);
        }
      }
    }

    getJoints(): JointState[] {
      if (this.parts.length > 0) {
        this.reconcileWarp();
        this.reconcileGlue();
        return this.joints;
      }
      return this.joints.length > 0 ? this.joints : this.billJoints();
    }

    glueJoints(glue: string): number {
      const now = WorldClockApi.getNow().rawValue();
      let n = 0;
      for (const j of this.joints) {
        if (jointRow(j.method).takes !== 'glue') continue;
        j.glue = glue;
        j.setProgress = 0;
        j.glueStampS = now;
        n += 1;
      }
      return n;
    }

    /**
     * ⭐⭐ A glue line over the air it stands in (paint D11), since the last
     * look: it SETS by its glue's rule (a hide glue dries, a rubber cement
     * loses its spirit); in the DAMP it slackens by what the glue does not
     * resist — a hide line lets go in a wet cellar, a casein one holds; and
     * past the glue's softening heat it lets go at once. The Vat's drying
     * staves are the precedent: a joint that reads its surroundings.
     */
    private reconcileGlue(): void {
      const glued = this.joints.filter((j) => j.glue);
      if (glued.length === 0) return;
      const self = this as unknown as Stuff;
      const now = WorldClockApi.getNow().rawValue();
      const room = MixinApi.isContainable(self) ? self.getContainer() : null;
      const wet = MixinApi.isWet(self) && self.getWetness() >= GLUE_WET_AT;
      const dampRh = dial(AppSettingKeys.craftingGlueDampRh, 0.85);
      for (const j of glued) {
        const from = j.glueStampS ?? now;
        j.glueStampS = now;
        if (!(now > from)) continue;
        const mat = materialAt(j.glue!);
        const adhesive = mat && MixinApi.hasCoating(mat) ? mat.getAdhesive() : null;
        const change = mat && MixinApi.hasKinetic(mat) ? (mat.getKinetics()?.airSet() ?? null) : null;
        const segs =
          room !== null
            ? BiomeApi.airSegmentsFor(room, from, now).map((sg) => ({
                s: sg.durationS,
                k: sg.air.tempK,
                rh: Math.min(1, Math.max(0, sg.air.humidityPct / 100)),
              }))
            : [{ s: now - from, k: 293, rh: 0.5 }];
        let progress = j.setProgress ?? 1;
        for (const sg of segs) {
          if (!(sg.s > 0)) continue;
          if (change !== null && progress < 1) {
            progress = change.advance(progress, (change.rateAt(sg.k) * Math.max(0, 1 - sg.rh) * sg.s) / 3_600);
          }
          if (adhesive === null) continue;
          if (adhesive.softensAtK !== undefined && sg.k >= adhesive.softensAtK) {
            j.tension = 0;
            continue;
          }
          if (wet || sg.rh >= dampRh) {
            const days = sg.s / 86_400;
            j.tension = Math.max(0, j.tension - (1 - adhesive.resistsDamp) * GLUE_DAMP_SLACK_PER_DAY * days);
          }
        }
        j.setProgress = progress;
      }
    }

    /** A joint's effective strength — its glue's, weak until it has set. */
    private jointStrength(j: JointState): number {
      if (j.glue) {
        const glueMat = materialAt(j.glue);
        const a = glueMat && MixinApi.hasCoating(glueMat) ? glueMat.getAdhesive() : null;
        if (a) return a.strength * Math.max(0.2, j.setProgress ?? 1);
      }
      return jointRow(j.method).strength;
    }

    getLine(part: string): PartLine | null {
      return this.getParts().find((l) => l.part === part) ?? null;
    }

    recordAssembly(parts: PartLine[], joints: JointState[]): void {
      this.parts = parts.map((l) => ({ ...l }));
      this.joints = joints.map((j) => ({ ...j, members: [...j.members] }));
      for (const l of this.parts) for (const m of l.makers) this.noteHand(m);
      for (const j of this.joints) this.noteHand(j.maker);
      this.seatFlatJoints();
    }

    /**
     * ⭐ A joint that needs its members FLAT (glue) seats short of a cupped
     * one, by what the member's species shrinks across the grain — and
     * no hand can close that gap, since the board is the wrong shape, not
     * the joint. Run whenever a joint is made or re-made; the remedy is a
     * flat member (a quartered board), fitted in its place.
     */
    private seatFlatJoints(): void {
      for (const j of this.joints) {
        if (!jointRow(j.method).needsFlat) continue;
        for (const name of j.members) {
          const line = this.parts.find((l) => l.part === name);
          if (!line?.cupped) continue;
          const lineMat = materialAt(line.material);
          const slack =
            (lineMat && MixinApi.hasShrinkage(lineMat) ? lineMat.getGreenShrinkage() : 0) *
            CUP_SLACK_PER_SHRINKAGE;
          j.tension = Math.min(j.tension, Math.max(0, 1 - slack));
        }
      }
    }

    ensureParts(): void {
      if (this.parts.length > 0 || !this.bill) return;
      this.parts = this.billLines();
      this.joints = this.billJoints();
    }

    /** The bill read as a record at defaults — a found thing. */
    private billLines(): PartLine[] {
      if (!this.bill) return [];
      const own = MixinApi.isTangible(this as unknown as Stuff)
        ? ((this as unknown as Stuff & { getMaterial(): Material | null })
            .getMaterial()
            ?.getTemplatePath() ?? '')
        : '';
      return this.bill.parts.map((p) => ({
        part: p.part,
        template: p.template,
        count: p.count,
        role: p.role,
        // ⚠ A found thing does not know what each part was made of beyond
        // what the kind declares: the bill's `material`, else the whole's
        // (the cask is oak, so its staves are oak).
        material: p.material ?? own,
        grade: 'fair' as GradeBand,
        condition: 1,
        failed: 0,
        makers: [],
        ...(p.plural ? { plural: p.plural } : {}),
        ...(p.form ? { form: p.form } : {}),
        ...(p.name ? { name: p.name } : {}),
      }));
    }

    private billJoints(): JointState[] {
      return (this.bill?.joints ?? []).map((j) => ({
        key: j.key,
        method: j.method,
        members: [...j.members],
        ...(j.fastener ? { fastener: j.fastener } : {}),
        tension: 1,
        maker: '',
      }));
    }

    async canTakeMembers(_part: string, _count: number, _by: Stuff): Promise<VetoResult> {
      return { ok: true };
    }

    async afterMembersFitted(_by: Stuff): Promise<void> {}

    jointLeakShare(): number {
      const failed = this.getParts().reduce((n, l) => n + (l.role === 'structural' ? Math.max(0, l.failed) : 0), 0);
      const slack = this.slackJoints().length;
      if (failed === 0 && slack === 0) return 0;
      return (
        slack * dial(AppSettingKeys.craftingJointSlackSharePerHour, 0.1) +
        failed * dial(AppSettingKeys.craftingJointFailedSharePerHour, 0.4)
      );
    }

    slackJoints(): JointState[] {
      const t = dial(AppSettingKeys.craftingJointSlackThreshold, 0.5);
      return this.getJoints().filter((j) => j.tension < t);
    }

    failedLines(): PartLine[] {
      return this.getParts().filter((l) => l.failed > 0);
    }

    partAnswering(channel: Channel): PartLine | null {
      const lines = this.getParts().filter((l) => l.failed < l.count);
      if (lines.length === 0) return null;
      const scores = MaterialApi.resistanceTo(
        channel,
        lines.map((l) => ({
          material: materialAt(l.material),
          construction: constructionOf(l.form),
        })),
      );
      let best = 0;
      for (let i = 1; i < scores.length; i++) {
        if ((scores[i] ?? 0) > (scores[best] ?? 0)) best = i;
      }
      return lines[best] ?? null;
    }

    /**
     * The line that gives FIRST on `channel` — the weakest resister among
     * the load-bearing lines (structural and wear; a fastener's failure is
     * a joint going slack, and a facing is answered by the fold).
     */
    private lineGivingFirst(channel: Channel): PartLine | null {
      const lines = this.parts.filter(
        (l) =>
          l.failed < l.count && (l.role === 'structural' || l.role === 'wear'),
      );
      if (lines.length === 0) return null;
      const scores = MaterialApi.resistanceTo(
        channel,
        lines.map((l) => ({
          material: materialAt(l.material),
          construction: constructionOf(l.form),
        })),
      );
      let worst = 0;
      for (let i = 1; i < scores.length; i++) {
        if ((scores[i] ?? 0) < (scores[worst] ?? 0)) worst = i;
      }
      return lines[worst] ?? null;
    }

    wearLine(part: string, amount: number): void {
      if (!Number.isFinite(amount) || amount <= 0) return;
      this.ensureParts();
      const line = this.parts.find((l) => l.part === part);
      if (!line) return;
      // ⭐ Green wood gives faster — what it was worked from is what it is.
      const rate = line.green ? dial(AppSettingKeys.craftingGreenWearFactor, 2) : 1;
      line.condition = Math.max(0, line.condition - amount * rate);
      const broken = dial(AppSettingKeys.craftingBrokenThreshold, 0.1);
      if (line.condition <= broken && line.failed < line.count) {
        // One member wears through — the worst of the set, which is the
        // one that failed. The rest are the set again, sound, until they
        // wear down to the next one (a count-1 line has no rest).
        line.failed += 1;
        line.condition = line.failed < line.count ? 1 : 0;
      }
    }

    slackenJoint(key: string, amount: number): void {
      if (!Number.isFinite(amount) || amount <= 0) return;
      this.ensureParts();
      const j = this.joints.find((x) => x.key === key);
      if (!j) return;
      j.tension = Math.max(0, j.tension - amount);
    }

    tightenJoint(key: string, maker: string): void {
      this.ensureParts();
      const j = this.joints.find((x) => x.key === key);
      if (!j) return;
      j.tension = 1;
      if (maker) j.maker = maker;
      this.noteHand(maker);
      this.seatFlatJoints();
    }

    replaceMembers(part: string, k: number, fitted: FittedMember): void {
      this.ensureParts();
      const line = this.parts.find((l) => l.part === part);
      if (!line || k <= 0) return;
      const n = line.count;
      const take = Math.min(k, n);
      // ⭐ A fitted member brings its OWN wear (repair D2): a worn haft
      // fitted is a worn haft in the whole. Absent, it is sound.
      const fittedCondition = Math.max(0, Math.min(1, fitted.condition ?? 1));
      // Failed members are replaced first; any remainder replaces the most
      // worn of the sound ones (the set's gauge is their average).
      const fromFailed = Math.min(take, line.failed);
      line.failed -= fromFailed;
      // A filled seat is no longer empty.
      if (take > 0) delete line.empty;
      line.condition = (line.condition * (n - take) + take * fittedCondition) / n;
      if (n === 1 || take === n) {
        // The whole line is the new member — it IS what was fitted now,
        // and carries what the part carried: its edge, its name, its mends.
        line.material = fitted.material;
        line.grade = fitted.grade;
        line.condition = fittedCondition;
        line.failed = 0;
        setOrDelete(line, 'keenness', fitted.keenness);
        setOrDelete(line, 'name', fitted.name || undefined);
        setOrDelete(
          line,
          'mends',
          fitted.mends && fitted.mends.length > 0 ? fitted.mends.map((m) => ({ ...m })) : undefined,
        );
        setOrDelete(line, 'recipe', fitted.recipe || undefined);
        setOrDelete(line, 'castDiscipline', fitted.castDiscipline || undefined);
        if (fitted.form) line.form = fitted.form;
        else delete line.form;
        if (fitted.green) {
          line.green = true;
          line.greenAt = WorldClockApi.getNow().rawValue();
        } else {
          delete line.green;
          delete line.greenAt;
        }
        delete line.warped;
        // ⭐ The whole line is new: its rot or rust went out with the old
        // member, and so did the metal it had lost (decomposition D4).
        delete line.decay;
        delete line.lostKg;
        if (fitted.cupped) line.cupped = true;
        else delete line.cupped;
        if (fitted.parts && fitted.parts.length > 0) {
          line.parts = fitted.parts.map((p) => ({ ...p }));
          line.joints = (fitted.joints ?? []).map((j) => ({ ...j }));
        } else {
          delete line.parts;
          delete line.joints;
        }
      } else {
        // A set takes the weakest link: the line's grade is the worse of
        // the two, and a green member makes the set green.
        line.grade = Grade.of(line.grade).min(Grade.of(fitted.grade)).getBand();
        if (fitted.green && !line.green) {
          line.green = true;
          line.greenAt = WorldClockApi.getNow().rawValue();
        }
        if (line.failed === 0) delete line.warped;
        if (fitted.cupped) line.cupped = true;
        // A set that keeps some decayed members keeps their ceiling.
        line.condition = Math.min(line.condition, lineCeiling(line));
      }
      if (fitted.maker && !line.makers.includes(fitted.maker)) {
        line.makers.push(fitted.maker);
      }
      this.noteHand(fitted.maker);
      // ⭐ Re-make every joint the new member sits in — under THIS hand.
      for (const j of this.joints) {
        if (j.members.includes(part) || j.fastener === part) {
          j.tension = 1;
          if (fitted.maker) j.maker = fitted.maker;
        }
      }
      this.seatFlatJoints();
    }

    restoreAll(maker: string): void {
      this.ensureParts();
      for (const l of this.parts) l.condition = lineCeiling(l);
      for (const j of this.joints) {
        j.tension = 1;
        if (maker) j.maker = maker;
      }
      this.noteHand(maker);
      this.seatFlatJoints();
    }

    getGauge(): GaugeRecord | null {
      return this.gauge ? { ...this.gauge } : null;
    }

    setGauge(record: GaugeRecord | null): void {
      this.gauge = record ? { ...record } : null;
    }

    // ------------------------------------------- one piece, edges, names

    isOnePiece(): boolean {
      return this.bill === null && this.parts.length === 0;
    }

    edgedLines(): PartLine[] {
      return this.getParts().filter((l) => formCuts(l.form));
    }

    lineKeenness(part: string): number {
      return this.getLine(part)?.keenness ?? 1;
    }

    setLineKeenness(part: string, value: number): void {
      this.ensureParts();
      const line = this.parts.find((l) => l.part === part);
      if (!line) return;
      line.keenness = Math.max(0, Math.min(1, value));
    }

    honeLine(part: string): void {
      this.setLineKeenness(part, 1);
    }

    dullLine(part: string, amount: number): void {
      if (!Number.isFinite(amount) || amount <= 0) return;
      this.setLineKeenness(part, this.lineKeenness(part) - amount);
    }

    // ------------------------------------------------- the name (Named's)
    //
    // ⭐ A proper name is `NamedMixin`'s and nobody else's (repair D18).
    // What an assembly adds is WHERE it lives: in the part that bears it,
    // so a drawn blade keeps it and a re-hilted sword answers to it. A
    // host composes `NamedMixin` BENEATH this mixin (Weapon, Tool) for
    // these to reach its own field; on a host without it (a pail) the
    // name is always empty and naming is a no-op.

    getName(): string {
      const seat = this.getParts().find((l) => l.name);
      if (seat?.name) return seat.name;
      const own = (Base.prototype as unknown as { getName?: () => string }).getName;
      return own ? own.call(this) : '';
    }

    setName(value: string): void {
      const own = (Base.prototype as unknown as { setName?: (v: string) => void })
        .setName;
      if (!own) return;
      // ⚠⚠ An EMPTY name only ever clears the host's own field. A part's
      // name is taken by a reforge (`mendLine`, Narsil's rule) and by
      // nothing else — because the Hydrator restores `Named.name` THROUGH
      // this setter, and a sword whose name lives in its blade saved its
      // own field as `''`: every restart wiped the blade's name (the
      // finalize drive's restart check; the record still held it).
      if (!value) {
        own.call(this, value);
        return;
      }
      this.ensureParts();
      const seat = this.parts.find((l) => l.name) ?? this.seatThatLostItsName();
      if (!seat) {
        own.call(this, value);
        return;
      }
      const before = seat.name ?? '';
      seat.name = value;
      // The live read (`Named.subscribableFields`) hears it as `name`.
      SubscriptionApi.fireFieldChange(this, 'name', before, value);
    }

    canBeNamedBy(handPath: string, by?: Stuff | null): boolean {
      // ⭐ Whatever a rule inside this one says (the maker's, ceramics W2) —
      // or the reforge rule: the hand whose mend took the name (repair D18).
      if (super.canBeNamedBy(handPath, by)) return true;
      if (!handPath || this.getName()) return false;
      return this.latestNameLoss()?.by === handPath;
    }

    /** The latest mend that took a name, part's or its own. */
    private latestNameLoss(): MendRecord | undefined {
      const mends = this.getMends();
      for (let i = mends.length - 1; i >= 0; i--) {
        if (mends[i]!.nameLost) return mends[i];
      }
      return undefined;
    }

    /** The line a reforge took a name from — where a new one goes. */
    private seatThatLostItsName(): PartLine | undefined {
      const lost = this.latestNameLoss();
      return lost?.part ? this.parts.find((l) => l.part === lost.part) : undefined;
    }

    recordLineMend(part: string, record: MendRecord): void {
      this.ensureParts();
      const line = this.parts.find((l) => l.part === part);
      if (!line) return;
      line.mends = [...(line.mends ?? []), { ...record }];
      // ⭐ Only a REFORGE puts the hand among the line's makers — it re-made
      // the member. A mend or a tightening is history (`mends`, read out as
      // "mended by …"), not authorship: the browser walk read "It is the
      // work of Berta" on a sword she had only mended.
      if (record.kind === 'reforged' && record.by && !line.makers.includes(record.by)) {
        line.makers.push(record.by);
      }
      this.noteHand(record.by);
    }

    mendLine(part: string, mend: LineMend): void {
      this.ensureParts();
      const line = this.parts.find((l) => l.part === part);
      if (!line) return;
      const ceiling = Math.max(0, Math.min(1, mend.ceiling));
      let record = mend.record;
      if (mend.reforged) {
        line.failed = 0;
        delete line.warped;
        // ⭐ Re-made from new stock: the decay and the lost metal go with
        // the old (decomposition D4).
        delete line.decay;
        delete line.lostKg;
        line.condition = ceiling;
        // ⭐ Narsil's rule (repair D9, AC 14): a named part re-made loses
        // its name — and the mend says which, so the hand that re-made it
        // may name it again (`canBeNamedBy`, derived from this record).
        if (line.name) {
          record = { ...record, nameLost: line.name };
          delete line.name;
        }
      } else {
        line.condition = Math.max(line.condition, ceiling);
      }
      // ⭐ No mend goes past what the line's decay lets it be (D2, D10).
      line.condition = Math.min(line.condition, lineCeiling(line));
      if (mend.gradeLoss > 0) {
        line.grade = Grade.fromOrdinal(
          Grade.of(line.grade).getOrdinal() - mend.gradeLoss,
        ).getBand();
      }
      if (mend.slackens) {
        // An unpractised hand leaves what it touched just short of tight.
        const slack = dial(AppSettingKeys.craftingJointSlackThreshold, 0.5) - 0.01;
        for (const j of this.joints) {
          if (j.members.includes(part) || j.fastener === part) {
            j.tension = Math.min(j.tension, slack);
          }
        }
      }
      this.recordLineMend(part, record);
    }

    // ---------------------------------------------- the Durable overrides

    /** Its own mends, and every part's (repair D10). */
    getMends(): MendRecord[] {
      const own = (Base.prototype as unknown as Durable).getMends.call(this);
      const lines = this.parts.flatMap((l) => (l.mends ?? []).map((m) => ({ ...m })));
      return [...own, ...lines].sort((a, b) => a.at - b.at);
    }

    /**
     * ⭐ An assembly is as sound as its worst line, and no sounder than a
     * structural member that has failed. A one-material thing reads its
     * own gauge exactly as before.
     */
    getCondition(): number {
      const own = (Base.prototype as unknown as Durable).getCondition.call(this);
      if (this.parts.length === 0) return own;
      let c = own;
      for (const l of this.parts) {
        if (l.role === 'structural' && l.failed > 0) return 0;
        c = Math.min(c, l.condition);
      }
      return c;
    }

    /**
     * Setting the whole's condition sets every line's wear with it (repair's
     * material-priced rung restores the set). Failures are not wear — a
     * split haft is not mended by setting a number.
     */
    setCondition(value: number): void {
      const own = (Base.prototype as unknown as Durable).getWearCondition.call(this);
      (Base.prototype as unknown as Durable).setCondition.call(this, value);
      // ⭐ The whole's own gauge written back unchanged moves no line
      // (sanitation W10): a restore replays the gauge AFTER the parts, and
      // setting every line with it mended each worn line at every restart —
      // a worn toilet flushed again.
      if ((Base.prototype as unknown as Durable).getWearCondition.call(this) === own) return;
      for (const l of this.parts) {
        l.condition = Math.min(Math.max(0, Math.min(1, value)), lineCeiling(l));
      }
    }

    // ------------------------------------------------- decay, per part

    /** The whole's marks (no `part`, or `'whole'`), else that line's. */
    getDecayMarks(part?: string): DecayMarkRecord[] {
      if (part === undefined || part === 'whole') {
        return (Base.prototype as unknown as Durable).getDecayMarks.call(this, part);
      }
      const line = this.parts.find((l) => l.part === part);
      return (line?.decay ?? []).map((m) => ({ ...m }));
    }

    /** The whole's lost metal and every line's (D4). */
    getLostMass(): number {
      const own = (Base.prototype as unknown as Durable).getLostMass.call(this);
      return this.parts.reduce((kg, l) => kg + (Number.isFinite(l.lostKg) && (l.lostKg ?? 0) > 0 ? l.lostKg! : 0), own);
    }

    /** A line's ceiling and cure — brush it, or fit a new one (D10). */
    decayCeiling(part?: string): DecayCeiling {
      if (part === undefined || part === 'whole') {
        return (Base.prototype as unknown as Durable).decayCeiling.call(this, part);
      }
      const line = this.parts.find((l) => l.part === part);
      const marks = line ? lineMarks(line) : [];
      if (!line || marks.length === 0) return { ceiling: 1, cure: null };
      const brushable = marks.some((m) => {
        const c = m.clearedBy();
        return c === 'scouring' || c === 'brushing';
      });
      return { ceiling: lineCeiling(line), cure: brushable ? 'brush' : 'fit' };
    }

    /**
     * ⭐ The authored state, by part name (decomposition D3) — written once,
     * at mint. The record is materialized first (a decayed found thing's
     * record is its own from birth); each named line's marks REPLACE what
     * it had, cap its condition (a failing band fails it), and cost a
     * corroded line its share of metal. `whole` goes to the whole's own
     * gauge. Every refusal names the row and the part.
     */
    async seedDecay(value: unknown): Promise<void> {
      const host = this as unknown as Stuff;
      const row = host.getTemplatePath() ?? host.constructor.name;
      if (value === null || typeof value !== 'object' || Array.isArray(value)) {
        throw new TypeError(`${row}: decay must be a map of part → { mechanism: band }`);
      }
      const table = value as Record<string, unknown>;
      if (this.bill?.parts.some((p) => p.part === 'whole')) {
        throw new RangeError(`${row}: its bill names a part 'whole', which decay: reserves for the thing itself`);
      }
      const keys = Object.keys(table).filter((k) => k !== 'whole');
      if (keys.length > 0) {
        this.ensureParts();
        const masses = await this.partMasses();
        for (const key of keys) {
          const line = this.parts.find((l) => l.part === key);
          if (!line) {
            const names = this.parts.map((l) => l.part);
            throw new RangeError(
              `${row}: decay.${key} — not a part of it (${names.length > 0 ? `its parts: ${names.join(', ')}` : 'it is one piece'}; or 'whole')`,
            );
          }
          if (!line.material) throw new RangeError(`${row}: decay.${key} — the ${key} has no material to decay`);
          const material = await MaterialApi.materials().ensure(line.material);
          if (!MixinApi.hasDegradation(material)) {
            throw new RangeError(`${row}: decay.${key} — ${material.getName() || 'its material'} does not break down`);
          }
          let records: DecayMarkRecord[];
          try {
            records = material.marksFrom(table[key]);
          } catch (err) {
            throw new RangeError(`${row}: decay.${key} — ${material.getName() || 'its material'}: ${(err as Error).message}`);
          }
          this.markLine(line, records, masses.get(key) ?? 0);
        }
      }
      if (table.whole !== undefined) {
        await (Base.prototype as unknown as Durable).seedDecay.call(this, { whole: table.whole });
      }
    }

    /**
     * ⭐ Brush the decay off every part and the whole (D9). A line's marks
     * go as the whole's do; its lost metal stays.
     */
    scourDecay(tool: BrushOffer, opts: { commit?: boolean } = {}): ScourAnswer {
      const tally = new ScourTally(tool);
      for (const line of this.getParts()) {
        if (!line.decay || line.decay.length === 0) continue;
        const mat = materialAt(line.material);
        const product = mat && MixinApi.hasDegradation(mat) ? (mat.productOf('corrosion') ?? '') : '';
        const kept = tally.take(line.part, line.decay, product);
        if (opts.commit !== false) {
          const real = this.parts.find((l) => l.part === line.part);
          if (real) setOrDelete(real, 'decay', kept.length > 0 ? kept : undefined);
        }
      }
      // The whole is Durable's own record; it answers for itself.
      tally.add((Base.prototype as unknown as Durable).scourDecay.call(this, tool, opts));
      return tally.answer();
    }

    /**
     * ⭐ Lay `records` on a line (D2, D4): they REPLACE what it had — an
     * explicit `decay:` beats what a history derived, in either seed order
     * — cap its condition (a failing band fails it), and cost a corroded
     * line its share of `lineKg`.
     */
    private markLine(line: PartLine, records: DecayMarkRecord[], lineKg: number): void {
      if (line.decay && line.decay.length > 0) {
        // At mint: the replaced set's cap and failure go with it.
        line.failed = 0;
        line.condition = 1;
      }
      const read = records.map((r) => new DecayMark(r));
      if (records.length > 0) line.decay = records;
      else delete line.decay;
      if (read.some((m) => m.isFailure())) {
        line.failed = line.count;
        line.condition = 0;
      } else {
        line.condition = Math.min(line.condition, lineCeiling(line));
      }
      const lost = lineKg * read.reduce((sum, m) => sum + m.lostShare(), 0);
      setOrDelete(line, 'lostKg', lost > 0 ? lost : undefined);
    }

    /**
     * ⭐ A history, part by part (D7): each line its own material's fold,
     * skipping a line an explicit `decay:` already marked. One piece folds
     * the whole, as `Durable` does.
     */
    protected async decayFromHistory(stays: readonly DecayStay[], row: string): Promise<void> {
      if (this.isOnePiece()) {
        await (Base.prototype as unknown as { decayFromHistory(s: readonly DecayStay[], r: string): Promise<void> })
          .decayFromHistory.call(this, stays, row);
        return;
      }
      this.ensureParts();
      const masses = await this.partMasses();
      for (const line of this.parts) {
        if (line.empty || !line.material || (line.decay && line.decay.length > 0)) continue;
        const material = await MaterialApi.materials().ensure(line.material);
        if (!MixinApi.hasDegradation(material)) continue;
        const records = material.decayOver(stays);
        if (records.length > 0) this.markLine(line, records, masses.get(line.part) ?? 0);
      }
    }

    /**
     * What each line weighs, kg — the repair read (`CraftingApi.unitMassOf`
     * × count), scaled so the lines sum to the whole's dry mass (D4).
     */
    private async partMasses(): Promise<Map<string, number>> {
      const host = this as unknown as Stuff;
      const wholeKg = MixinApi.isTangible(host) ? host.getDryMass().rawValue() + this.getLostMass() : 0;
      const fallback = wholeKg / Math.max(1, this.parts.length);
      const raw = await Promise.all(
        this.parts.map(async (l) => (await CraftingApi.unitMassOf(l.template, fallback)) * l.count),
      );
      const sum = raw.reduce((a, b) => a + b, 0);
      const scale = sum > 0 && wholeKg > 0 ? wholeKg / sum : 1;
      const out = new Map<string, number>();
      this.parts.forEach((l, i) => out.set(l.part, (raw[i] ?? 0) * scale));
      return out;
    }

    isBroken(): boolean {
      if (this.parts.length > 0) {
        if (this.parts.some((l) => l.role === 'structural' && l.failed > 0)) {
          return true;
        }
        const broken = dial(AppSettingKeys.craftingBrokenThreshold, 0.1);
        if (this.joints.some((j) => j.tension <= broken)) return true;
        return this.getCondition() <= broken;
      }
      return (Base.prototype as unknown as Durable).isBroken.call(this);
    }

    /**
     * ⭐⭐ **Wear routes to the part that answers it** (assembly D7). With a
     * channel, the line that gives first on it takes the wear — the haft
     * under the sledge's jar, never the head — and every joint that line
     * sits in slackens by the share its row does not absorb. Without one,
     * the declared `wear` part takes it (the share wears, the beam does
     * not), else it spreads across the structural lines. A thing with no
     * parts wears its own gauge exactly as before.
     */
    wear(amount?: number, channel?: Channel): void {
      const a = amount ?? 0.01;
      if (!Number.isFinite(a) || a < 0) return;
      this.ensureParts();
      // No parts recorded or billed (a test fixture): its own gauge.
      if (this.parts.length === 0) {
        (Base.prototype as unknown as Durable).wear.call(this, a);
        return;
      }
      if (channel) {
        const line = this.lineGivingFirst(channel);
        if (!line) {
          (Base.prototype as unknown as Durable).wear.call(this, a);
          return;
        }
        this.wearLine(line.part, a);
        for (const j of this.joints) {
          if (!j.members.includes(line.part)) continue;
          // ⭐ A glue line disturbed before it has set loses what it had not
          // yet gained (paint D11).
          const unset = j.glue ? 1 - (j.setProgress ?? 1) : 0;
          this.slackenJoint(j.key, a * (1 - this.jointStrength(j)) + a * unset);
        }
        return;
      }
      const wearing = this.parts.filter((l) => l.role === 'wear' && l.failed < l.count);
      if (wearing.length > 0) {
        for (const l of wearing) this.wearLine(l.part, a);
        return;
      }
      const structural = this.parts.filter(
        (l) => l.role === 'structural' && l.failed < l.count,
      );
      if (structural.length === 0) {
        (Base.prototype as unknown as Durable).wear.call(this, a);
        return;
      }
      for (const l of structural) this.wearLine(l.part, a / structural.length);
    }
  };
}
