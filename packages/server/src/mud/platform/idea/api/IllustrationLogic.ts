// IllustrationLogic — the hot-reloadable logic singleton behind IllustrationApi.
// (Doc comment on the class so @internal lands on the reflection.)

import type {
  IllustrationDraft,
  IllustrationLabel,
  IllustrationSet,
  IllustrationSetEntry,
} from '@saxonberg/types';
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { StuffApi } from '../../../api/stuff';
import { MixinApi, type AnyConstructor } from '../../../api/mixin';
import { TemplateApi } from '../../../api/template';
import { Mixins } from '../../../lib/mixin';
import { Template } from '../../../lib/stuff/Template';
import { LeafTemplate } from '../../../lib/stuff/LeafTemplate';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { NounPhrase } from '../../../lib/description/NounPhrase';
import PenCatalogue from '../catalogue/PenCatalogue';
import IllustrationCatalogue from '../catalogue/IllustrationCatalogue';
import type { Pen } from '../../../lib/media/Pen';
import type { Illustration } from '../../../lib/media/Illustration';

const IllustrationApiCallers = SecurityPolicies.FromModule('/api/illustration#IllustrationApi');

/** How far a shown-as walk climbs before it gives up — a tree is shallower. */
const MAX_WALK = 32;

/**
 * The hot-reloadable logic singleton behind {@link IllustrationApi}: the
 * pens; what hangs on a subject, its line and its label; the set under a
 * path. The commission and the spend line join it as the images build
 * lands them.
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

  /** See {@link IllustrationApi.needs}: read every pen, once. */
  @CallSecurity(IllustrationApiCallers)
  public standPens(): Promise<void> {
    return this.catalogue().ensureAll();
  }

  /** See {@link IllustrationApi.needs}: read every image, once. */
  @CallSecurity(IllustrationApiCallers)
  public standImages(): Promise<void> {
    return this.images().ensureAll();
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
  public lineOf(key: string): string | null {
    return this.images().byKey(key)?.line() ?? null;
  }

  /** See {@link IllustrationApi.labelOf}. */
  @CallSecurity(IllustrationApiCallers)
  public async labelOf(path: string): Promise<IllustrationLabel> {
    const live: Stuff | null = StuffApi.findByTemplatePath<Stuff>(path) ?? null;
    const images = this.images();
    const hung = images.hungOn(path);
    const drafts = images.depicting(path);
    const phrase = await this.phraseOf(path);
    const title = hung?.getTitle() ?? drafts[0]?.getTitle() ?? phrase?.bare() ?? leafOf(path);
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
      label.exhibitedAt = this.exhibitedAt(path, live, phrase, title);
      label.lines = [
        title,
        `  ${label.attribution}`,
        `  Medium: ${label.medium}`,
        `  Commissioned by: ${label.commissionedBy}`,
        ...(label.statement ? [`  "${label.statement}"`] : []),
        `  Recipe: ${label.recipe.chain.join(' ▸ ')} — ${label.recipe.text}`,
        `  History: ${label.history}`,
        `  Exhibited at: ${label.exhibitedAt.join('; ')}.`,
      ];
      return label;
    }
    const named = sentenceStart(phrase ? definiteOf(phrase) : title);
    const shown = await this.shownAs(path, live);
    if (shown) {
      label.shownAs = { node: shown.getDepicts(), title: shown.getTitle(), key: shown.getKey(), attribution: shown.attribution() };
      label.lines.push(`${named} has no image of its own; shown as: ${shown.getTitle()} (${shown.attribution()}).`);
    } else {
      label.lines.push(`${named} has no image, and nothing it comes from has one.`);
    }
    if (drafts.length > 0) {
      label.lines.push('Drafts:', ...label.drafts.map((d) => `  ${d.draft}  ${d.line}`));
    }
    return label;
  }

  /** See {@link IllustrationApi.setUnder}. */
  @CallSecurity(IllustrationApiCallers)
  public async setUnder(path: string): Promise<IllustrationSet> {
    const base = path.length > 1 ? path.replace(/\/+$/, '') : path;
    const images = this.images();
    const subjects = new Set<string>(images.subjectsUnder(base));
    for (const row of await Template.findDescendants(base)) {
      if (!(row instanceof LeafTemplate) || row.isAbstract() || !row.class) continue;
      if (await this.drawsVisible(row.class)) subjects.add(row.path);
    }
    const entries: IllustrationSetEntry[] = [];
    for (const subject of [...subjects].sort()) {
      const hung = images.hungOn(subject);
      const title =
        hung?.getTitle() ?? images.depicting(subject)[0]?.getTitle() ?? (await this.phraseOf(subject))?.bare() ?? leafOf(subject);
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

  /** One draft as the label lists it. */
  private draftOf(d: Illustration, hung: Illustration | null): IllustrationDraft {
    let line: string;
    if (d.getStatus() === 'failed') line = `failed — ${d.getFailure() ?? 'not drawn'}`;
    else if (d.getStatus() === 'pending') line = `drawing… (commissioned ${new Date(d.getAt()).toISOString().slice(11, 16)})`;
    else {
      const cost = d.getCostUsd();
      line = [d.attribution(), d.modelPlainly(), d.day(), ...(cost !== null ? [`$${cost.toFixed(2)}`] : [])].join(' · ');
    }
    return { draft: d.getDraft(), key: d.getKey(), status: d.getStatus(), hung: d === hung, line };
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
  private recipeOf(image: Illustration, title: string, pen: Pen | null): { chain: string[]; text: string } {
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
    if (prompt) return { chain, text: prompt };
    const recipe = image.getRecipe();
    const parts = [
      ...Object.entries(recipe?.subjectFacts ?? {}).map(([k, v]) => `${k}: ${v}`),
      ...(recipe?.marks?.length ? [`marks: ${recipe.marks.join('; ')}`] : []),
      `pen: ${pen?.getName() ?? image.getPen()}`,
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
   * ⭐ Exhibited at (D17), derived on read: the subject's own card, then
   * the place each live instance stands in. No row is searched for who
   * cites it.
   */
  private exhibitedAt(path: string, live: Stuff | null, phrase: NounPhrase | null, title: string): string[] {
    const card = `${phrase ? possessiveOf(phrase) : `${title}'s`} card`;
    const places = new Set<string>();
    const instances = new Set<Stuff>(StuffApi.findAllByTemplatePath<Stuff>(path));
    if (live) instances.add(live);
    for (const instance of instances) {
      if (!MixinApi.isContainable(instance)) continue;
      const place = instance.getEnclosingPlace();
      if (place && (place as Stuff) !== (instance as Stuff)) places.add(place.getPresentation());
    }
    return [card, ...[...places].sort()];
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
    if (live && MixinApi.isOrganism(live)) {
      const found = tree(live.getSpeciesPath());
      if (found) return found;
    }
    const self: Stuff | null = live ?? StuffApi.findByTemplatePath<Stuff>(path) ?? null;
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
