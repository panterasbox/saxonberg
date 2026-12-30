// IllustrationLogic — the hot-reloadable logic singleton behind IllustrationApi.
// (Doc comment on the class so @internal lands on the reflection.)

import { randomUUID } from 'node:crypto';
import type {
  IllustrationDraft,
  IllustrationLabel,
  IllustrationLink,
  IllustrationSet,
  IllustrationSetEntry,
  IllustrationSpend,
} from '@saxonberg/types';
import type { ImageClient } from '../../../../backend/ImageClient';
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { StuffApi } from '../../../api/stuff';
import { SecurityApi } from '../../../api/security';
import { MixinApi, type AnyConstructor } from '../../../api/mixin';
import { TemplateApi } from '../../../api/template';
import { Mixins } from '../../../lib/mixin';
import { TemplatePathPrefixes } from '../../../lib/paths';
import { Template } from '../../../lib/stuff/Template';
import { LeafTemplate } from '../../../lib/stuff/LeafTemplate';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { NounPhrase } from '../../../lib/description/NounPhrase';
import PenCatalogue from '../catalogue/PenCatalogue';
import IllustrationCatalogue from '../catalogue/IllustrationCatalogue';
import type { Pen, PenGrade } from '../../../lib/media/Pen';
import type { Illustration } from '../../../lib/media/Illustration';
import { ImageRecipe, type ImageRecipeData } from '../../../lib/media/ImageRecipe';
import type { AnyActRefusal } from '../../../lib/craft/ActPlan';
import { Refusal } from '../../../lib/errors';
import { ExecutionContextApi, OMNI_SCOPE } from '../../../api/execution-context';
import { GrammarApi } from '../../../api/grammar';
import { Mml } from '../../../api/mml';
import type { ApproveAnswer, CommissionAnswer, CommissionOptions, SpendAnswer } from '../../../api/illustration';

const IllustrationApiCallers = SecurityPolicies.FromModule('/api/illustration#IllustrationApi');

/** How far a shown-as walk climbs before it gives up — a tree is shallower. */
const MAX_WALK = 32;

/** The seat that commissions and approves until beta (requirements § Costs and who may). */
const PRIME_MINISTER = 'prime-minister';

/** The most drafts one commission draws — a variant grid (owner). */
const MAX_DRAFTS = 4;

/**
 * The most rows one set reads (#365): a set is a family judged at once —
 * the species, a locality's things — never the world. A path with more
 * rows under it is refused before any of them is loaded.
 */
const MAX_SET_ROWS = 500;

/** A thing a commission or an approval reads its facts and words from, and lets go of after (D12). */
interface Specimen {
  ok: true;
  stuff: Stuff;
  release(): Promise<void>;
}

/** One draft being drawn: its document's id and path, and what it was filed with. */
interface Drawing {
  id: string;
  draft: number;
  data: Record<string, unknown>;
}

/**
 * The hot-reloadable logic singleton behind {@link IllustrationApi}: the
 * pens; what hangs on a subject, its line and its label; the set under a
 * path; the commission, the approval and the spend line.
 *
 * ⭐ A subject is named by a path: a person or a minted body by its
 * IDENTITY path (`getIdentityPath()` — per player for a character), a
 * row's content by its row path (the same string). The live subject is
 * found by identity first ({@link liveAt}).
 *
 * @internal every method is gated to the facade.
 */
export class IllustrationLogic extends ApiLogic {
  /** The pen catalogue — rowless, reached by its path. */
  private catalogue(): PenCatalogue {
    return StuffApi.singletonSync('/platform/idea/catalogue/PenCatalogue', () => new PenCatalogue());
  }

  /** The image catalogue — rowless, reached by its path. */
  private images(): IllustrationCatalogue {
    return StuffApi.singletonSync('/platform/idea/catalogue/IllustrationCatalogue', () => new IllustrationCatalogue());
  }

  /** See {@link IllustrationApi.pens}. */
  @CallSecurity(IllustrationApiCallers)
  public pens(): readonly Pen[] {
    return this.catalogue().pens();
  }

  /**
   * See {@link IllustrationApi.penListing}: one line per pen — its name,
   * its attribution and what it draws, in columns; the longest attribution
   * keeps two spaces before what it draws.
   */
  @CallSecurity(IllustrationApiCallers)
  public penListing(): string[] {
    const rows = this.catalogue()
      .pens()
      .map((p) => [p.getName(), p.attribution(), p.getDraws()] as const);
    const nameWidth = Math.max(0, ...rows.map(([name]) => name.length)) + 3;
    const attrWidth = Math.max(0, ...rows.map(([, attr]) => attr.length));
    return rows.map(
      ([name, attr, draws]) =>
        `  ${name.padEnd(nameWidth)}${attr}${' '.repeat(Math.max(2, attrWidth - attr.length))}${draws}`,
    );
  }

  /** See {@link IllustrationApi.hungKey}. */
  @CallSecurity(IllustrationApiCallers)
  public hungKey(path: string): string | null {
    return this.images().hungOn(path)?.getKey() ?? null;
  }

  /** See {@link IllustrationApi.lineOf}. */
  @CallSecurity(IllustrationApiCallers)
  public lineOf(key: string): { line: string; depicts: string } | null {
    const image = this.images().byKey(key);
    return image ? { line: image.line(), depicts: image.getDepicts() } : null;
  }

  /** See {@link IllustrationApi.labelOf}. */
  @CallSecurity(IllustrationApiCallers)
  public async labelOf(path: string): Promise<IllustrationLabel> {
    // ⭐ A word that named nothing in reach and is not a path
    // (`illustrate kinkade`): nothing here by that name (owner, 12-18).
    if (!path.startsWith('/')) throw new Refusal('not-here', { name: path.trim() });
    const live = this.liveAt(path);
    const images = this.images();
    const hung = images.hungOn(path);
    const drafts = images.depicting(path);
    // ⚠ A disguised body's row and kind are not the label's to tell: it is
    // named as it presents (its disguise).
    const masked = this.disguised(live);
    const phrase = masked ? null : await this.phraseOf(path);
    const called = masked ? null : await this.commonNameOf(path, live);
    const proper = await this.properNameOf(path, live);
    // A subject named by its identity has no row to read (a character):
    // what it presents as — its disguise when it wears one — before its leaf.
    const title =
      hung?.getTitle() ?? drafts[0]?.getTitle() ?? proper ?? called ?? phrase?.bare() ?? live?.getPresentation() ?? leafOf(path);
    const label: IllustrationLabel = {
      subject: path,
      title,
      key: hung?.getKey() ?? null,
      shownAs: null,
      attribution: null,
      medium: null,
      commissionedBy: null,
      statement: null,
      recipe: null,
      drafts: drafts.map((d) => this.draftOf(d, hung)),
      history: null,
      exhibitedAt: [],
      exhibited: [],
      madeOutside: null,
      lineage: [],
      later: [],
      kind: live ? live.stuffKind() : null,
      shape: live && MixinApi.isVisible(live) ? live.getIllustrationShape() : null,
      commission: await this.commissionHint(path, live),
      lines: [],
    };
    if (hung) {
      const pen = this.catalogue().byKey(hung.getPen());
      label.attribution = hung.attributionWith(pen?.getName() ?? null) + this.fromPlate(hung);
      label.medium = hung.medium();
      label.commissionedBy = hung.commissionedBy();
      label.statement = hung.getStatement() ?? this.penStatement(pen, path, live);
      label.recipe = this.recipeOf(hung, title, pen);
      label.history = this.historyOf(drafts);
      label.exhibited = await this.exhibitedAt(path, live, phrase, title);
      label.exhibitedAt = label.exhibited.map((e) => e.name);
      label.madeOutside = hung.madeOutside();
      label.lineage = this.lineageOf(hung);
      label.later = this.images()
        .drawnFrom(hung.getKey())
        .map((i) => this.linkOf(i));
      label.lines = [
        title,
        `  ${label.attribution}`,
        `  Medium: ${label.medium}`,
        ...(label.madeOutside ? [`  ${label.madeOutside}`] : []),
        `  Commissioned by: ${label.commissionedBy}`,
        ...(label.statement ? [`  "${label.statement}"`] : []),
        `  Recipe: ${label.recipe.chain.join(' ▸ ')} — ${label.recipe.text}`,
        `  History: ${label.history}`,
        `  Exhibited at: ${label.exhibitedAt.join('; ')}.`,
      ];
      return label;
    }
    const named = sentenceStart(proper ?? (called ? `the ${called}` : phrase ? definiteOf(phrase) : title));
    const shown = await this.shownAs(path, live);
    if (shown) {
      label.shownAs = { node: shown.getDepicts(), title: shown.getTitle(), key: shown.getKey(), attribution: shown.attribution() };
      label.lineage = [...this.lineageOf(shown), this.linkOf(shown)];
      // ⭐ Two heads (requirements § The transcript): a subject that may have
      // an image of its own and has none YET (*Pilot — no image of his own
      // yet*), and one that never will — a role (*The porter has no image of
      // its own*). The subject says which, as a commission asks it.
      const answer = live && MixinApi.isVisible(live) ? live.illustrationSubject() : null;
      const shownAs = `shown as: ${shown.getTitle()} (${shown.attribution()}).`;
      label.lines.push(
        answer?.ok
          ? `${named} — no image of ${this.possessiveOf(live!)} own yet; ${shownAs}`
          : `${named} has no image of its own; ${shownAs}`,
      );
    } else {
      label.lines.push(`${named} has no image, and nothing it comes from has one.`);
    }
    if (drafts.length > 0) {
      // ⭐ Where a draft would hang, for the card's *In context* (requirements
      // § The screen: *[as his card] [in the bar]* beside Pilot's drafts) —
      // not *Exhibited at*, which is what hangs now.
      label.exhibited = await this.exhibitedAt(path, live, phrase, title);
      label.lines.push('Drafts:', ...label.drafts.map((d) => `  ${d.draft}  ${d.line}`));
      // ⭐ What the drafts were drawn from (drive step 6): the latest one's
      // chain and the parts it states — its marks, its pen — not the prompt.
      const latest = drafts[drafts.length - 1]!;
      label.recipe = this.recipeOf(latest, title, this.catalogue().byKey(latest.getPen()), false);
      if (!shown) label.lineage = this.lineageOf(latest);
      label.lines.push(`Recipe: ${label.recipe.chain.join(' ▸ ')} — ${label.recipe.text}`);
    }
    return label;
  }

  /** See {@link IllustrationApi.setUnder}. */
  @CallSecurity(IllustrationApiCallers)
  public async setUnder(path: string): Promise<IllustrationSet> {
    const base = path.length > 1 ? path.replace(/\/+$/, '') : path;
    // ⭐ The floor (#365): read one row past the most, and refuse before
    // loading any class — `--set /` never walks the world.
    const rows = await Template.findDescendants(base, { limit: MAX_SET_ROWS + 1 });
    if (rows.length > MAX_SET_ROWS) throw new Refusal('set-too-large', { path: base, most: MAX_SET_ROWS });
    const images = this.images();
    const subjects = new Set<string>(images.subjectsUnder(base));
    for (const row of rows) {
      if (!(row instanceof LeafTemplate) || row.isAbstract() || !row.class) continue;
      if (await this.drawsVisible(row.class)) subjects.add(row.path);
    }
    const entries: IllustrationSetEntry[] = [];
    for (const subject of [...subjects].sort()) {
      const hung = images.hungOn(subject);
      const title =
        hung?.getTitle() ??
        images.depicting(subject)[0]?.getTitle() ??
        (await this.properNameOf(subject)) ??
        (await this.commonNameOf(subject)) ??
        (await this.phraseOf(subject))?.bare() ??
        leafOf(subject);
      entries.push({
        path: subject,
        title,
        key: hung?.getKey() ?? null,
        caption: hung ? `${hung.attribution()} · ${hung.day()}` : null,
      });
    }
    const own = entries.filter((e) => e.key !== null).length;
    const width = Math.max(0, ...entries.map((e) => e.title.length)) + 3;
    const lines = [
      `The set: ${base} — ${entries.length} subject${entries.length === 1 ? '' : 's'}, ${own} with an image of their own.`,
      ...entries.map((e) => `  ${e.title.padEnd(width)}${e.caption ?? 'no image of its own'}`),
    ];
    return { path: base, entries, lines };
  }

  /**
   * The doors the commission works through, loaded on use: `Visible`
   * imports this logic's Api, so a static import of these would close a
   * load cycle through every described thing (the archive's precedent).
   */
  private async doors() {
    const [{ CompactApi }, { DocumentApi }, { ScheduleApi }, { MessageApi }, { ImageClient }] = await Promise.all([
      import('../../../api/compact'),
      import('../../../api/document'),
      import('../../../api/schedule'),
      import('../../../api/message'),
      import('../../../../backend/ImageClient'),
    ]);
    return { CompactApi, DocumentApi, ScheduleApi, MessageApi, client: ImageClient.current() };
  }

  /** One commission or approval at a time per subject — draft numbers are allocated in it (D5). */
  private readonly serial = new Map<string, Promise<unknown>>();

  /**
   * See {@link IllustrationApi.commission} — who may is asked here, at the
   * act, every time (D16): never in the controller.
   */
  @CallSecurity(IllustrationApiCallers)
  public async commission(path: string, opts: CommissionOptions): Promise<CommissionAnswer> {
    const refused = await this.mayNot(path);
    if (refused) return refused;
    const count = opts.count ?? 1;
    if (count > MAX_DRAFTS) return { ok: false, reason: 'too-many-drafts' };
    if (!Number.isInteger(count) || count < 1) return { ok: false, reason: 'too-few-drafts' };
    return this.inTurn(path, () => this.commissionNow(path, count, opts));
  }

  /** See {@link IllustrationApi.approve}. */
  @CallSecurity(IllustrationApiCallers)
  public async approve(path: string, draft: number): Promise<ApproveAnswer> {
    const refused = await this.mayNot(path);
    if (refused) return refused;
    return this.inTurn(path, () => this.approveNow(path, draft));
  }

  /** See {@link IllustrationApi.spend}. */
  @CallSecurity(IllustrationApiCallers)
  public spend(since?: string): SpendAnswer {
    let from: number | null = null;
    if (since !== undefined) {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(since.trim());
      const at = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
      if (!m || Number.isNaN(at) || new Date(at).toISOString().slice(0, 10) !== since.trim()) {
        return { ok: false, reason: 'bad-date', facts: { value: since } };
      }
      from = at;
    }
    const now = new Date();
    const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
    // Only what the engine drew was spent: a shipped image has no cost on
    // its record, and a failed draft was not charged.
    const spent = this.images()
      .resident()
      .filter((i) => i.getCostUsd() !== null && i.getStatus() === 'ready');
    const counted = from === null ? spent : spent.filter((i) => i.getAt() >= from!);
    const sum = (list: readonly Illustration[]): number => list.reduce((n, i) => n + (i.getCostUsd() ?? 0), 0);
    const month = spent.filter((i) => i.getAt() >= monthStart);
    const byPen = new Map<string, number>();
    for (const i of counted) byPen.set(i.getPen(), (byPen.get(i.getPen()) ?? 0) + (i.getCostUsd() ?? 0));
    const pens = [...byPen.entries()]
      .map(([pen, usd]) => ({ pen, name: this.catalogue().byKey(pen)?.getName() ?? pen, usd }))
      .sort((a, b) => b.usd - a.usd || a.name.localeCompare(b.name));
    const usd = (n: number): string => `$${n.toFixed(2)}`;
    const images = (n: number): string => `${n} image${n === 1 ? '' : 's'}`;
    const lines = [`Images — the state's budget line${from === null ? '' : `, since ${since!.trim()}`}`];
    if (spent.length === 0 && from === null) {
      lines.push('  Nothing commissioned yet.');
    } else {
      lines.push(
        from === null
          ? `  This month: ${usd(sum(month))} (${images(month.length)})   All time: ${usd(sum(spent))}`
          : `  ${usd(sum(counted))} (${images(counted.length)})`,
      );
      if (pens.length > 0) lines.push(`  By pen: ${pens.map((p) => `${p.name} ${usd(p.usd)}`).join(', ')}`);
    }
    const spend: IllustrationSpend = {
      since: from === null ? null : since!.trim(),
      totalUsd: sum(counted),
      count: counted.length,
      monthUsd: sum(month),
      monthCount: month.length,
      byPen: pens,
      lines,
    };
    return { ok: true, spend };
  }

  /**
   * Whoever is acting may not commission or approve: inside a sandbox
   * circle (R6 — documents are not overlaid, so a draft filed there would
   * be the field's, and the provider would be paid), or not in the Prime
   * Minister's seat. Asked at the act (D16). Through an access token the
   * token is asked FIRST (images D15): without the `illustrate` scope, or
   * with `path` outside its extent, it is refused the same way by REST and
   * by `run` — and a token whose holder left the seat meets the seat check.
   *
   * @nothing `null` is no refusal: the act may proceed.
   */
  private async mayNot(path: string): Promise<AnyActRefusal | null> {
    const { AccessApi } = await import('../../../api/access');
    const agentRefused = AccessApi.agentRefusal('illustrate', path);
    if (agentRefused !== null) return { ok: false, reason: agentRefused.reason, facts: agentRefused.facts };
    const { CompactApi } = await this.doors();
    const scope = ExecutionContextApi.getCircleScope();
    if (scope !== null && scope !== OMNI_SCOPE) return { ok: false, reason: 'illustrate-in-circle' };
    const actor = this.actor();
    if (!actor || !(await CompactApi.holdsOffice(actor, PRIME_MINISTER))) return { ok: false, reason: 'not-prime-minister' };
    return null;
  }

  /** Whoever is acting — the command's giver, or the session a REST boundary named; never an argument. */
  private actor(): Stuff | null {
    return (ExecutionContextApi.getActingAuthor() as Stuff | null) ?? null;
  }

  /** Run `fn` after whatever this subject is already doing (D5). */
  private inTurn<T>(path: string, fn: () => Promise<T>): Promise<T> {
    const before = this.serial.get(path) ?? Promise.resolve();
    const run = before.then(fn, fn);
    // Settles either way, and lets go of the queue when nothing came after it.
    const settled: Promise<void> = run.then(
      () => this.release(path, settled),
      () => this.release(path, settled),
    );
    this.serial.set(path, settled);
    return run;
  }

  /** Forget a subject's queue once `last` was the last thing in it. */
  private release(path: string, last: Promise<void>): void {
    if (this.serial.get(path) === last) this.serial.delete(path);
  }

  /**
   * ⭐ D12 — the thing at `path` to read facts and words from: a live one;
   * else a place or an idea loaded as the world loads it (`singleton`); else
   * a throwaway made into nowhere and let go of after. Null with no row.
   *
   * ⚠ Never a character: a player's identity with no body loaded, or a row
   * whose class is a player's body (`PrimaryAvatar`, by REST), answers the
   * portrait-of-a-player refusal — the one a live character answers —
   * WITHOUT minting a throwaway body.
   *
   * @nothing `null` is no row at `path` — nothing to draw, not a refusal.
   */
  private async specimen(path: string): Promise<Specimen | AnyActRefusal | null> {
    const keep = async (): Promise<void> => undefined;
    const live = this.liveAt(path);
    if (live) return { ok: true, stuff: live, release: keep };
    if (!path.startsWith('/')) return null;
    if (path.startsWith(TemplatePathPrefixes.avatar)) return { ok: false, reason: 'portrait-of-a-player' };
    const row = await Template.findByPath(path);
    if (!(row instanceof LeafTemplate) || row.isAbstract() || !row.class) return null;
    const ctor = (await StuffApi.loadClassByPath(row.class)) as AnyConstructor;
    const { default: Avatar } = await import('../../../lib/character/Avatar');
    if (ctor === Avatar || ctor.prototype instanceof Avatar) return { ok: false, reason: 'portrait-of-a-player' };
    const kind = (ctor.prototype as Stuff).stuffKind();
    if (kind === 'location' || kind === 'idea') return { ok: true, stuff: await StuffApi.singleton<Stuff>(path), release: keep };
    const made = await StuffApi.clone<Stuff>(path);
    return {
      ok: true,
      stuff: made,
      release: async () => {
        if (!made.isDestroyed()) await StuffApi.destruct(made);
      },
    };
  }

  /** The commission, in the subject's turn. */
  private async commissionNow(path: string, count: number, opts: CommissionOptions): Promise<CommissionAnswer> {
    const { DocumentApi, ScheduleApi, client } = await this.doors();
    const specimen = await this.specimen(path);
    if (!specimen) return { ok: false, reason: 'bind-failed' };
    if (!specimen.ok) return specimen;
    try {
      const self = specimen.stuff;
      if (!MixinApi.isVisible(self)) return { ok: false, reason: 'bind-failed' };
      const subject = self.illustrationSubject();
      if (!subject.ok) return subject;
      let pen: Pen | null;
      const statement: string | null = opts.statement?.trim() || null;
      if (opts.pen !== undefined) {
        pen = this.catalogue().byKey(opts.pen.trim().toLowerCase());
        if (!pen) return { ok: false, reason: 'no-such-pen', facts: { name: opts.pen.trim() } };
      } else {
        const chosen = this.catalogue().defaultFor(path, self.stuffKind());
        if (!chosen) return { ok: false, reason: 'no-such-pen', facts: { name: 'plain' } };
        pen = chosen.pen;
      }
      await this.images().ensureAll();
      const plate = this.plateOf(subject.kind);
      const own = subject.own ? this.images().byKey(subject.own) : null;
      const references = [...new Set([plate?.getKey(), own?.getKey()].filter((k): k is string => !!k))];
      const size = pen.sizeFor(self.getIllustrationShape());
      const recipe: ImageRecipeData = {
        ...(Object.keys(subject.facts).length > 0 ? { subjectFacts: { ...subject.facts } } : {}),
        ...(subject.marks.length > 0 ? { marks: [...subject.marks] } : {}),
        pen: pen.getKey(),
        ...(references.length > 0 ? { references } : {}),
        model: pen.getModel(),
        size,
        quality: pen.getQuality(),
      };
      const parent = plate ?? own;
      const resolved = new ImageRecipe(recipe).resolve(this.chainFrom(parent?.getKey() ?? null));
      const commissioner = await this.commissioner();
      const first = Math.max(0, ...this.images().depicting(path).map((i) => i.getDraft())) + 1;
      const at = Date.now();
      const drawings: Drawing[] = [];
      for (let n = 0; n < count; n++) {
        const id = randomUUID();
        const data: Record<string, unknown> = {
          title: subject.title,
          key: client.keyFor(id),
          depicts: path,
          draft: first + n,
          status: 'pending',
          pen: pen.getKey(),
          grade: pen.getGrade(),
          ...(pen.getAuthor() !== null ? { author: pen.getAuthor() } : {}),
          model: pen.getModel(),
          size,
          quality: pen.getQuality(),
          commissioner,
          ...(statement !== null ? { statement } : {}),
          recipe,
          ...(parent ? { recipeParent: parent.getKey() } : {}),
          prompt: resolved.compose(pen, { describeAuthor: false }),
          at,
          hangings: [],
        };
        await DocumentApi.fileIllustration(id, data);
        drawings.push({ id, draft: first + n, data });
      }
      await this.refresh(drawings.map((d) => d.id));
      const drawnIn: Pen = pen;
      const handle = subject.title.toLowerCase();
      const drawn = { title: subject.title, handle, identity: this.actor()!.getIdentityPath() ?? null };
      ScheduleApi.schedule(0, () => {
        void this.drawAll(drawings, drawnIn, resolved, references, drawn).catch((err: unknown) => {
          console.error(`IllustrationLogic: drawing ${path} failed`, err);
        });
      });
      const from = plate ? `, from the ${plate.getTitle()} plate (${this.handOf(plate)})` : '';
      const drafts = drawings.map((d) => d.draft);
      return {
        ok: true,
        drafts,
        lines: [
          `Commissioned ${count} draft${count === 1 ? '' : 's'} of ${subject.title} — ${this.penPhrase(pen)}${from}. About a minute.`,
        ],
      };
    } finally {
      await specimen.release();
    }
  }

  /**
   * The job (D6): draw each draft, re-draw a refused name once from the
   * pen's words (D9), file what came of it, and tell the commissioner.
   */
  private async drawAll(
    drawings: readonly Drawing[],
    pen: Pen,
    resolved: ImageRecipe,
    references: readonly string[],
    subject: { title: string; handle: string; identity: string | null },
  ): Promise<void> {
    const { DocumentApi, MessageApi, client } = await this.doors();
    const results = await Promise.all(
      drawings.map(async (d) => {
        let grade: PenGrade = pen.getGrade();
        let prompt = d.data.prompt as string;
        const ask = (words: string): ReturnType<ImageClient['generate']> =>
          client.generate({
            id: d.id,
            prompt: words,
            model: pen.getModel(),
            size: d.data.size as string,
            quality: pen.getQuality(),
            references,
          });
        let answer = await ask(prompt);
        if (!answer.ok && answer.refused && pen.getGrade() === 'after' && pen.getAuthor() !== null) {
          grade = 'derived';
          prompt = resolved.compose(pen, { describeAuthor: true });
          answer = await ask(prompt);
        }
        const data: Record<string, unknown> = { ...d.data, grade, prompt, at: Date.now() };
        if (answer.ok) Object.assign(data, { status: 'ready', key: answer.key, model: answer.model, costUsd: answer.costUsd });
        else Object.assign(data, { status: 'failed', failure: answer.failure });
        await DocumentApi.fileIllustration(d.id, data);
        return { draft: d.draft, ok: answer.ok, failure: answer.ok ? null : answer.failure };
      }),
    );
    await this.refresh(drawings.map((d) => d.id));
    const body = subject.identity ? StuffApi.findByIdentityPath<Stuff>(subject.identity)[0] : undefined;
    if (!body) return;
    const ready = results.filter((r) => r.ok).map((r) => r.draft);
    const lines: string[] = [];
    if (ready.length > 0) {
      lines.push(
        ready.length === 1
          ? `Draft ${ready[0]} of ${subject.title} is ready. illustrate ${subject.handle} to see it.`
          : `Drafts ${listed(ready.map(String))} of ${subject.title} are ready. illustrate ${subject.handle} to see them.`,
      );
    }
    for (const r of results) {
      if (r.ok) continue;
      lines.push(
        `Draft ${r.draft} of ${subject.title} failed: ${r.failure} (no charge). illustrate commission ${subject.handle} to try again.`,
      );
    }
    const text = lines.slice(1).reduce((all, line) => Mml.compose`${all}\n${Mml.text(line)}`, Mml.text(lines[0] ?? ''));
    MessageApi.scene(body).topic('shell.result').toSelf(text).send();
  }

  /** The approval, in the subject's turn. */
  private async approveNow(path: string, number: number): Promise<ApproveAnswer> {
    const { DocumentApi } = await this.doors();
    await this.images().ensureAll();
    const drafts = this.images().depicting(path);
    const live = this.liveAt(path);
    const title =
      drafts[0]?.getTitle() ??
      (await this.properNameOf(path, live)) ??
      (await this.commonNameOf(path, live)) ??
      (await this.phraseOf(path))?.bare() ??
      leafOf(path);
    const chosen = drafts.find((d) => d.getDraft() === number);
    if (!chosen) {
      const numbers = drafts.map((d) => d.getDraft());
      const range =
        numbers.length === 0 ? '' : numbers.length === 1 ? String(numbers[0]) : `${numbers[0]}–${numbers[numbers.length - 1]}`;
      return { ok: false, reason: 'no-such-draft', facts: { name: title, draft: number, drafts: range } };
    }
    const status = chosen.statusAt(Date.now());
    if (status === 'pending') return { ok: false, reason: 'draft-drawing', facts: { name: title, draft: number } };
    if (status === 'failed') return { ok: false, reason: 'draft-failed', facts: { name: title, draft: number } };
    const before = this.images().hungOn(path);
    const data = chosen.toData();
    data.hangings = [...chosen.getHangings().map((h) => ({ ...h })), { at: Date.now() }];
    await DocumentApi.fileIllustration(this.filedIdOf(chosen), data);
    await this.refresh([this.filedIdOf(chosen)]);
    return this.hung(path, title, number, before);
  }

  /**
   * Where an image's record is filed when it is hung: its own id under the
   * engine's branch — or, for an image a pack shipped (D5: a shipped plate
   * is draft 1 of its subject, and a replaced one can be hung again by
   * number), the engine's copy of its record, beside it: the pack's
   * document is its pack's and is never written (D18).
   */
  private filedIdOf(image: Illustration): string {
    const path = image.getPath();
    if (path.startsWith('/platform/illustrations/')) return path.slice('/platform/illustrations/'.length);
    return `pack-${path.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase()}`;
  }

  /** Wake whoever sees the subject, and say what hangs now. */
  private async hung(path: string, title: string, number: number, before: Illustration | null): Promise<ApproveAnswer> {
    const previous = before?.getKey() ?? null;
    const instances = new Set<Stuff>([...StuffApi.findByIdentityPath<Stuff>(path), ...StuffApi.findAllByTemplatePath<Stuff>(path)]);
    for (const instance of instances) {
      if (MixinApi.isVisible(instance)) instance.illustrationHung(previous);
    }
    const phrase = await this.phraseOf(path);
    const whose = phrase ? phrase.withRegister(phrase.register === 'proper' ? 'proper' : 'definite').possessive() : `${title}'s`;
    const lines = [`${sentenceStart(whose)} image is now draft ${number}.`];
    if (before && before.getDraft() !== number) {
      // The pronoun is a live subject's — never a body minted to ask it.
      const live = this.liveAt(path);
      const their = live ? this.possessiveOf(live) : 'its';
      lines[0] += ` Draft ${before.getDraft()} is kept in ${their} history.`;
    }
    return { ok: true, lines };
  }

  /** The images just filed go live: the paths forgotten, the kind read again (R2). */
  private async refresh(ids: readonly string[]): Promise<void> {
    this.images().forget(ids.map((id) => `/platform/illustrations/${id}`));
    await this.images().ensureAll();
  }

  /** The commissioner as the label prints them: the name and the seat's name — words only (P6). */
  private async commissioner(): Promise<{ name: string; office?: string }> {
    const { CompactApi } = await this.doors();
    const actor = this.actor()!;
    const face = await CompactApi.publicFaceOfOffice(PRIME_MINISTER);
    return {
      name: await this.nameOf(actor),
      ...(face?.seat ? { office: face.seat } : {}),
    };
  }

  /**
   * Whoever is acting as the record names them: the seat's public face —
   * the holder's character name (*Bobalu Smallberries*) — else their own
   * name while the seat is vacant and they exercise it.
   */
  private async nameOf(actor: Stuff): Promise<string> {
    const { CompactApi } = await this.doors();
    const face = await CompactApi.publicFaceOfOffice(PRIME_MINISTER);
    if (face) return face.name;
    return MixinApi.isNamed(actor) ? actor.getFullName() : actor.getPresentation();
  }

  /** ⭐ D11 — the plate a kind's member is drawn from: the image hung on the kind, else the nearest node above it with one. */
  private plateOf(kind: string | null): Illustration | null {
    const seen = new Set<string>();
    for (let node = kind; node && !seen.has(node) && seen.size < MAX_WALK; ) {
      seen.add(node);
      const found = this.images().hungOn(node);
      if (found) return found;
      const stuff: Stuff | undefined = StuffApi.findByTemplatePath<Stuff>(node);
      node = stuff && MixinApi.isFieldMarked(stuff) ? stuff.treeNode().parentPath : null;
    }
    return null;
  }

  /** The recipes a draft extends, nearest first: its parent's, then its parent's parent's … */
  private chainFrom(key: string | null): ImageRecipe[] {
    const chain: ImageRecipe[] = [];
    const seen = new Set<string>();
    for (let k = key; k && !seen.has(k) && seen.size < MAX_WALK; ) {
      seen.add(k);
      const image = this.images().byKey(k);
      if (!image) break;
      const recipe = image.getRecipe();
      if (recipe) chain.push(recipe);
      k = image.getRecipeParent();
    }
    return chain;
  }

  /** *school of Art Deco (poster)*, *after Audubon*, *plain* — a pen as a commission names it. */
  private penPhrase(pen: Pen): string {
    return pen.getGrade() === 'original' ? pen.getName() : `${pen.getGrade()} ${pen.getName()}`;
  }

  /** A plate's hand as a commission names it — its pen's phrase, else its attribution. */
  private handOf(image: Illustration): string {
    const pen = this.catalogue().byKey(image.getPen());
    return pen ? this.penPhrase(pen) : image.attribution();
  }

  /** Whether a row's class composes `VisibleMixin` — a class that will not load is no subject. */
  private async drawsVisible(classPath: string): Promise<boolean> {
    try {
      const ctor = await StuffApi.loadClassByPath(classPath);
      return typeof ctor === 'function' && MixinApi.hasMixin(ctor as AnyConstructor, Mixins.Visible);
    } catch {
      // @quiet not silent: a row whose class will not load is not in the set; lint:instanceable names it.
      return false;
    }
  }

  /** What the subject at `path` is called, read off its row (`extends:` resolved); null with no row. */
  private async phraseOf(path: string): Promise<NounPhrase | null> {
    return path.startsWith('/') ? TemplateApi.presentationOf(path) : null;
  }

  /**
   * ⭐ What a kind is called — its first common name (*wolf*, *bee*), never
   * its Latin leaf or a hidden-kind phrase (*something*): a species is
   * shown and drawn under the name people call it (the set: *troll · no
   * image of its own*). Asked of the loaded species when there is one, else
   * read off its row. Null for a kind with none.
   */
  private async commonNameOf(path: string, live: Stuff | null = null): Promise<string | null> {
    const { default: Species } = await import('../../../lib/species/Species');
    if (live instanceof Species) return this.wordsOr(live.getCommonNames()[0]);
    const names = await this.rowField(path, 'commonNames');
    return Array.isArray(names) ? this.wordsOr(names[0]) : null;
  }

  /**
   * A named individual's own name (*Pilot*, *Hobb*) — what its label and
   * card are titled, as its commission is (never its path's leaf, *pilot*).
   * Asked of the live subject when it is named, else read off its row; a
   * disguised subject's name is not the label's to tell. Null for a
   * subject that names nobody.
   */
  private async properNameOf(path: string, live: Stuff | null = null): Promise<string | null> {
    if (this.disguised(live)) return null;
    if (live && MixinApi.isNamed(live)) {
      const own = this.wordsOr(SecurityApi.projectAcross(live, undefined, () => live.getName()));
      if (own !== null) return own;
    }
    return this.wordsOr(await this.rowField(path, 'name'));
  }

  /**
   * What the row at `path` states for one of the two naming fields — the
   * effective data, `extends:` resolved — for a subject with nothing
   * loaded to ask. Undefined with no row.
   */
  private async rowField(path: string, field: 'name' | 'commonNames'): Promise<unknown> {
    if (!path.startsWith('/')) return undefined;
    return (await Template.findByPath(path))?.data[field];
  }

  /**
   * The live subject at `path` — the body its IDENTITY names (a
   * character, a minted body), else an instance of the row — or null.
   */
  private liveAt(path: string): Stuff | null {
    return StuffApi.findByIdentityPath<Stuff>(path)[0] ?? StuffApi.findAllByTemplatePath<Stuff>(path)[0] ?? null;
  }

  /** Trimmed words, or null for anything that is not words. */
  private wordsOr(value: unknown): string | null {
    return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
  }

  /** Whether a live subject wears a disguise — what it truly is, is not the label's to tell. */
  private disguised(live: Stuff | null): boolean {
    if (live === null || !MixinApi.isDisguisable(live)) return false;
    return SecurityApi.projectAcross(live, undefined, () => !!live.getDisguise()?.appearsAs);
  }

  /**
   * *his* / *her* / *its* — a gendered body's own pronoun, else an
   * organism's sex (Pilot, a male lambret: *kept in his history*) — the
   * rule `RecognitionLogic` tells a creature by; `GrammarApi.possessive`
   * reads only the first.
   */
  private possessiveOf(stuff: Stuff): string {
    if (MixinApi.isGendered(stuff) || !MixinApi.isOrganism(stuff)) return GrammarApi.possessive(stuff);
    const sex = stuff.getSex();
    return sex === 'male' ? 'his' : sex === 'female' ? 'her' : GrammarApi.possessive(stuff);
  }

  /** One draft as the label lists it. */
  private draftOf(d: Illustration, hung: Illustration | null): IllustrationDraft {
    let line: string;
    const now = Date.now();
    const status = d.statusAt(now);
    if (status === 'failed') line = `failed — ${d.failureAt(now) ?? 'not drawn'}`;
    else if (status === 'pending') line = `drawing… (commissioned ${new Date(d.getAt()).toISOString().slice(11, 16)})`;
    else {
      const cost = d.getCostUsd();
      line = [d.attribution(), d.modelPlainly(), d.day(), ...(cost !== null ? [`$${cost.toFixed(2)}`] : [])].join(' · ');
    }
    return { draft: d.getDraft(), key: d.getKey(), status, hung: d === hung, line };
  }

  /** *, from the lambret plate (after John James Audubon)* — the plate an image was drawn from, if any. */
  private fromPlate(image: Illustration): string {
    const parentKey = image.getRecipeParent();
    const parent = parentKey ? this.images().byKey(parentKey) : null;
    return parent ? `, from the ${parent.getTitle()} plate (${parent.attribution()})` : '';
  }

  /** The pen's statement for this subject — the matching default's, else the pen's own. */
  private penStatement(pen: Pen | null, path: string, live: Stuff | null): string | null {
    if (!pen) return null;
    return pen.matchFor(path, live ? live.stuffKind() : null)?.statement ?? pen.getStatement();
  }

  /**
   * The recipe as the label shows it: the chain from the farthest plate to
   * the subject, and the prompt as sent — else the parts it states.
   */
  private recipeOf(
    image: Illustration,
    title: string,
    pen: Pen | null,
    asSent = true,
  ): { chain: string[]; text: string } {
    const chain = [title];
    const seen = new Set<string>([image.getKey()]);
    for (let key = image.getRecipeParent(); key && !seen.has(key) && seen.size < MAX_WALK; ) {
      seen.add(key);
      const parent = this.images().byKey(key);
      if (!parent) break;
      chain.unshift(`the ${parent.getTitle()} plate`);
      key = parent.getRecipeParent();
    }
    const prompt = image.getPrompt();
    if (prompt && asSent) return { chain, text: prompt };
    const recipe = image.getRecipe();
    const parts = [
      ...(recipe?.marks?.length ? [`marks: ${recipe.marks.join('; ')}`] : []),
      `pen: ${pen?.getName() ?? image.getPen()}`,
      ...Object.entries(recipe?.subjectFacts ?? {}).map(([k, v]) => `${k}: ${v}`),
    ];
    return { chain, text: parts.join('; ') };
  }

  /** *draft 2 hung 2026-12-20 (draft 1 not chosen)* — every hanging, newest first. */
  private historyOf(drafts: readonly Illustration[]): string {
    const hangings = drafts
      .flatMap((d) => d.getHangings().map((h) => ({ draft: d.getDraft(), at: h.at })))
      .sort((a, b) => b.at - a.at || b.draft - a.draft);
    const hung = hangings.map((h) => `draft ${h.draft} hung ${new Date(h.at).toISOString().slice(0, 10)}`).join('; ');
    const unchosen = drafts.filter((d) => d.getStatus() === 'ready' && d.getHangings().length === 0).map((d) => d.getDraft());
    const not =
      unchosen.length === 0
        ? ''
        : ` (draft${unchosen.length === 1 ? '' : 's'} ${listed(unchosen.map(String))} not chosen)`;
    return `${hung}${not}.`;
  }

  /**
   * ⭐ Exhibited at (D17), derived on read: the subject's own card; a
   * subject with a wiki page of its own, that page; a people (a species
   * the char-gen picker offers), the picker; then a place — only where a
   * live instance stands in the place whose ROW casts or props it
   * (authored placement: public by being authored). Where somebody is now
   * is never told — a hidden person, a private room — and no row is
   * searched for who cites it.
   */
  private async exhibitedAt(
    path: string,
    live: Stuff | null,
    phrase: NounPhrase | null,
    title: string,
  ): Promise<IllustrationLabel['exhibited']> {
    const out: IllustrationLabel['exhibited'] = [
      { where: 'card', name: `${phrase ? possessiveOf(phrase) : `${title}'s`} card` },
    ];
    const [{ WikiApi }, { default: EmbodyController }] = await Promise.all([
      import('../../../api/wiki'),
      import('../cmd/charactergen/EmbodyController'),
    ]);
    if (WikiApi.pageAbout(path)) out.push({ where: 'wiki', name: 'its wiki page' });
    if (EmbodyController.loadConfig().species.some((s) => s.path === path)) {
      out.push({ where: 'picker', name: 'the char-gen picker' });
    }
    const places = new Set<string>();
    const instances = new Set<Stuff>(StuffApi.findAllByTemplatePath<Stuff>(path));
    if (live) instances.add(live);
    for (const instance of instances) {
      if (!MixinApi.isContainable(instance)) continue;
      const place = instance.getEnclosingPlace();
      if (!place || (place as Stuff) === (instance as Stuff)) continue;
      if (await this.stagedBy(place as Stuff, instance.getTemplatePath())) places.add(place.getPresentation());
    }
    for (const name of [...places].sort()) out.push({ where: 'place', name });
    return out;
  }

  /** Whether the row of `place` casts or props the row `rowPath` — its authored placement. */
  private async stagedBy(place: Stuff, rowPath: string | null): Promise<boolean> {
    const placePath = place.getTemplatePath();
    if (!placePath || !rowPath) return false;
    const row = await Template.findByPath(placePath);
    if (!row) return false;
    for (const field of ['cast', 'props'] as const) {
      const entries = row.data[field];
      if (Array.isArray(entries) && entries.some((e) => Template._entryTemplate(e) === rowPath)) return true;
    }
    return false;
  }

  /** One image as a lineage strip links to it. */
  private linkOf(image: Illustration): IllustrationLink {
    return { title: image.getTitle(), key: image.getKey(), depicts: image.getDepicts() };
  }

  /** The plates `image` was drawn from, farthest first (its recipe's parents). */
  private lineageOf(image: Illustration): IllustrationLink[] {
    const out: IllustrationLink[] = [];
    const seen = new Set<string>([image.getKey()]);
    for (let key = image.getRecipeParent(); key && !seen.has(key) && seen.size < MAX_WALK; ) {
      seen.add(key);
      const parent = this.images().byKey(key);
      if (!parent) break;
      out.unshift(this.linkOf(parent));
      key = parent.getRecipeParent();
    }
    return out;
  }

  /**
   * ⭐ The card's commission form, as a HINT (D14): the pens in use and the
   * subject's default, only for a reader in the seat that commissions.
   * Who may is still asked at the act — the form's buttons send commands.
   */
  private async commissionHint(path: string, live: Stuff | null): Promise<IllustrationLabel['commission']> {
    const actor = this.actor();
    if (!actor) return null;
    const { CompactApi } = await this.doors();
    if (!(await CompactApi.holdsOffice(actor, PRIME_MINISTER))) return null;
    const pens = this.catalogue()
      .pens()
      .map((p) => ({ key: p.getKey(), name: p.getName() }));
    const chosen = this.catalogue().defaultFor(path, live ? live.stuffKind() : null);
    return { pens, pen: chosen?.pen.getKey() ?? null };
  }

  /**
   * The nearest node a subject with no image of its own comes from that
   * has one: a body's kind and the kinds above it, a kind's parents, then
   * the rows its row extends.
   */
  private async shownAs(path: string, live: Stuff | null): Promise<Illustration | null> {
    const images = this.images();
    const seen = new Set<string>([path]);
    const tree = (start: string | null): Illustration | null => {
      for (let node = start; node && !seen.has(node) && seen.size < MAX_WALK; ) {
        seen.add(node);
        const found = images.hungOn(node);
        if (found) return found;
        const stuff: Stuff | undefined = StuffApi.findByTemplatePath<Stuff>(node);
        node = MixinApi.isFieldMarked(stuff) ? stuff.treeNode().parentPath : null;
      }
      return null;
    };
    // ⚠ A disguised body is never shown as its true kind — the label would
    // tell what the disguise hides.
    if (this.disguised(live)) return null;
    if (live && MixinApi.isOrganism(live)) {
      const found = tree(live.getSpeciesPath());
      if (found) return found;
    }
    const self: Stuff | null = live ?? this.liveAt(path);
    if (MixinApi.isFieldMarked(self)) {
      const found = tree(self.treeNode().parentPath);
      if (found) return found;
    }
    const row = path.startsWith('/') ? await Template.findByPath(path) : null;
    for (const parent of row?.chain ?? []) {
      const found = images.hungOn(parent);
      if (found) return found;
    }
    return null;
  }
}

/** A path's last segment. */
function leafOf(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1) || path;
}

/** *the elf*, *Dave's Bar* — a phrase as the subject of a sentence names it. */
function definiteOf(phrase: NounPhrase): string {
  return phrase.definite();
}

/** *the elf's*, *Dave's Bar's*. */
function possessiveOf(phrase: NounPhrase): string {
  return phrase.withRegister(phrase.register === 'proper' ? 'proper' : 'definite').possessive();
}

/** The first letter capitalized, for the head of a sentence. */
function sentenceStart(words: string): string {
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** *1*, *1 and 3*, *1, 3 and 4*. */
function listed(items: readonly string[]): string {
  return items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}
