/**
 * WikiRegistry — the wiki's state and mutations, behind one gate.
 *
 * A singleton `Idea` at `/platform/idea/registry/WikiRegistry`, the shipped
 * `AccessRegistry` shape: state has one home (this Stuff), one calling
 * surface (the `wiki` controllers, over `WikiControllerBase`), and one structurally-enforced path
 * between them. Every mutator carries
 * `@CallSecurity(WikiControllerOnly)`, so code that grabs the instance
 * via `StuffApi.findByTemplatePath` gets a reference and a
 * `SecurityError` on the first call (criterion 20).
 *
 * **Not `obj/api/WikiLogic.ts`** — that category is defined as "a
 * *convertible Api's* logic", and the wiki adds no Api by constraint.
 * `obj/<Name>Registry.ts` is the shipped shape for a gated,
 * state-owning singleton that has no Api face.
 *
 * **Not methods on `WikiPage`** — `@CallSecurity` is inert on a
 * `Document` (never proxied), so the gate would silently do nothing.
 *
 * ## Reads are ungated; writes are not
 *
 * The renderer resolves link targets and snippet bodies during a
 * render, and it is not the controller. Making reads gate-free is the
 * same split as `BlueprintCatalogue` being ungated reference data
 * behind a gated `StudioApi` — the *authorization* question is about
 * mutation and about which fragments reach which reader, and the
 * second of those is `WikiRenderer`'s single gate, not this one's.
 *
 * ## The authorization ladder
 *
 * `protection` on the namespace zone, resolved by the shipped
 * `Zone.lookupField` walk (see `WikiNamespaceZone`), with a per-page
 * value taking the **stricter** of the two so a page can be tightened
 * and never loosened.
 *
 * The platform pack requires exactly **one** group,
 * `/platform/groups/wiki-editors`, which holds `/wiki`: its members are the
 * editors, and the moderators are whoever holds the pen at the GROUP's own
 * path (paths D5 — the owner role is retired; title decides,
 * `AccessApi.canMutateZone`).
 */

import { Idea } from '../../../lib/stuff/Idea';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { AccessApi } from '../../../api/access';
import { ParcelApi } from '../../../api/parcel';
import { GroupApi } from '../../../api/group';
import { StuffApi } from '../../../api/stuff';
import { PlayerApi } from '../../../api/player';
import { ExecutionContextApi } from '../../../api/execution-context';
import { MixinApi, type AnyConstructor } from '../../../api/mixin';
import { GrammarApi } from '../../../api/grammar';
import { EventApi, type Subscription } from '../../../api/event';
import { Events } from '../../../lib/events';
import { Template } from '../../../lib/stuff/Template';
import { TemplatePaths } from '../../../lib/paths';
import { Mixins } from '../../../lib/mixin';
import { HelpApi } from '../../../api/help';
import { CommandApi } from '../../../api/command';
import { Mml, type MmlNode } from '../../../api/mml';
import type { Stuff } from '../../../lib/stuff/Stuff';
import WikiNamespaceZone from '../zone/WikiNamespaceZone';
import {
  WikiPage,
  type Protection,
  type WikiSubject,
} from '../../../lib/wiki/WikiPage';
import { WikiRevision, type RevisionKind } from '../../../lib/wiki/WikiRevision';
import { Sections } from '../../../lib/wiki/Section';
import { SourceDiff } from '../../../lib/wiki/SourceDiff';
import type WikiRenderer from '../WikiRenderer';
import type {
  MentionCandidate,
  ReferenceCandidate,
  TooltipDoc,
  WikiPageFrame,
} from '@saxonberg/types';
import {
  type EmbedKind,
  type RenderResult,
  type SpoilerLevel,
  type MentionLookup,
  type MentionPick,
  type ReferenceLookup,
  type StampAnswer,
  type StampOptions,
  type StampedRenderOptions,
} from '../../../lib/wiki/render';
import { Reference } from '../../../lib/wiki/Reference';
import { SubjectApi } from '../../../api/subject';
import { FloorApi } from '../../../api/floor';
import { VoteApi } from '../../../api/vote';
import { DocumentApi } from '../../../api/document';
import { ForumsApi } from '../../../api/forums';
import type Subject from '../../../lib/forum/Subject';
import { Refusal } from '../../../lib/errors';
import { ModerationNode } from '../../../lib/moderation/ModerationNode';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';

/**
 * One revision as a reader may see it ({@link WikiRegistry.historyFor}):
 * the body already filtered to the reader's ceiling, never the row.
 */
export interface RevisionView {
  rev: number;
  kind: RevisionKind;
  published: boolean;
  author: string;
  at: number;
  summary: string;
  /** The source, redacted to the reader's ceiling. */
  body: string;
  /** False when the only change from the previous revision is above the ceiling. */
  visibleChange: boolean;
}

const WikiRegistryBase = Idea;

/**
 * The one legitimate caller: the `wiki` verb — one controller per
 * subcommand, every one a `WikiControllerBase` (controllers-are-io W7),
 * so the gate admits the base's subclasses. String form (matching
 * `AccessApi.setWizardMembership`) because `pnpm lint:gates` validates
 * concrete `FromModule` strings against a real module + export — the
 * class form is invisible to that lint, so it would be an unchecked
 * gate.
 */
const WikiControllerOnly = SecurityPolicies.FromModule(
  '/platform/idea/cmd/system/wiki/WikiControllerBase#WikiControllerBase',
  { includeSubclasses: true },
);

/**
 * ⭐ Who reads a page into the reading card (cms D13, D16): the `wiki` verb,
 * and the `help` verb, which reads a mixin's topic as that mixin's page.
 */
const WikiReaders = SecurityPolicies.AnyOf(
  WikiControllerOnly,
  SecurityPolicies.FromModule(
    '/platform/idea/cmd/system/help/HelpControllerBase#HelpControllerBase',
    { includeSubclasses: true },
  ),
);

/**
 * The two callers of `createPage` / `editPage`: the verb, and the
 * content installer — which submits a pack's `wiki` kind AS the pack
 * (`asInstaller: <packId>`; the pack is the author of what it ships).
 * The installer option is reachable only through this gate, and
 * the `wiki` verb never sets it.
 */
const WikiWriters = SecurityPolicies.AnyOf(
  WikiControllerOnly,
  SecurityPolicies.FromModule('/platform/idea/api/PackLogic#PackLogic'),
);

/** The author key an installer-submitted revision carries. */
function installerAuthor(packId: string): string {
  return `pack:${packId}`;
}

/** The default namespace a bare `[[Oak]]` or `wiki oak` resolves in. */
export const DEFAULT_NAMESPACE = 'main';

/** The `[[kind:…]]` prefixes that pin a reference's kind (ruling G1). */
/** The word after `@` the stamp reads as a name. */
const MENTION_WORD = /^[A-Za-z][A-Za-z0-9'-]*$/;

/** How many candidates one `@` or `[[` list shows. */
const CHOICES_SHOWN = 8;

/** A reference's kind in the stamp's own words (its ask-which line). */
const REFERENCE_WORDS: Readonly<Partial<Record<string, string>>> = {
  wiki: 'the wiki page',
  law: 'the law',
  board: 'the board',
  help: 'the help topic',
};

const REFERENCE_PREFIXES: ReadonlySet<string> = new Set(['wiki', 'law', 'board', 'help', 'bill', 'thread', 'post']);

/**
 * A law's subject: directly under a legislature's floor, and not a bill's
 * (the Govern screen's own rule, `isLawSubject` in the client).
 */
function isLawSubject(s: Subject): boolean {
  const parent = s.getParentPath();
  return parent.endsWith('/floor') && !/^bill-\d+$/.test(s.getLeaf());
}

/** A name's words for the one rule: lower-case, punctuation a space (`votes-act` is `votes act`). */
function nameWords(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/**
 * The subjects `word` names — its last path part or its title, as a whole
 * name (the one rule's phrase tier: `[[votes]]` is not the Votes Act); a
 * leading *the*, case and punctuation do not matter.
 */
function subjectsNamed(word: string, subjects: readonly Subject[]): Subject[] {
  const words = nameWords(GrammarApi.withoutArticle(word)).split(' ').filter((w) => w !== '');
  const entries = subjects.map((s) => ({ value: s, keywords: [nameWords(s.getLeaf()), nameWords(s.getTitle())] }));
  return GrammarApi.rank(entries, words)
    .filter((r) => r.score >= GrammarApi.TIER_PHRASE)
    .map((r) => r.value);
}

/** A board's (or a law's) reference — it opens with `forum read <path>`. */
function boardReference(s: Subject, label: string): Reference {
  return new Reference(isLawSubject(s) ? 'law' : 'board', s.getPath(), label);
}

/**
 * A bill of the Compact's legislature by its number, when `bill <n>` shows
 * it to the writer (the docket is public — every reader may open it); null
 * otherwise. Labelled by its title.
 */
async function billReference(n: string, label: string | null): Promise<Reference | null> {
  if (!/^\d+$/.test(n)) return null;
  const bill = await FloorApi.bill(n);
  if (bill instanceof Refusal) return null;
  return new Reference('bill', String(bill.n), label ?? bill.title);
}

/**
 * ⭐ A thread (a root) or a post (any entry) by its id — only when it stands
 * on a board the writer reads AND everyone reads: the stamped body goes to
 * readers the writer does not choose. Labelled, when its author gave no
 * label, by its THREAD's title — never by a post's own words, which its
 * author may later retract while the label, frozen here, would keep them.
 * Null otherwise — a sealed entry is no reference.
 */
async function entryReference(kind: 'thread' | 'post', id: string, label: string | null): Promise<Reference | null> {
  // A full id or a unique prefix of 4+ among the entries the writer reads
  // (forums, after W4); a prefix two entries share stays as typed.
  const found = await ForumsApi.findEntry(id);
  const entry = found.ok ? found.entry : null;
  if (entry === null || entry.isSealed() || (kind === 'thread' && !entry.isRoot())) return null;
  const board = entry.getSubject();
  if (!(await AccessApi.mayRead(board)) || (await SubjectApi.readersWord(board)) !== 'public') return null;
  if (label !== null) return new Reference(kind, entry._id ?? id, label);
  const root = entry.isRoot() ? entry : await ForumsApi.getEntry(entry.getThread());
  return new Reference(kind, entry._id ?? id, root?.getTitle() || entry._id || id);
}

/** The Compact's laws root, where a bare law leaf (`votes-act`) is looked up. */
const COMPACT_LAWS = '/compact/law';

/**
 * ⭐ The tag one `{{kind:target}}` line places (owner, after W8/W9), for the
 * acting writer — or null, and the line stays as typed:
 * - `law:<law>/<provision>` — a provision of a `law` document the writer may
 *   read: a leaf under the Compact's laws (`votes-act/4.2`) or a law's path
 *   (`/guild/x/rules/charter/1.1`). Stamped `<law path provision>`.
 * - `help:<word>` — a help topic, by what `help <word>` would open (a verb,
 *   a concept, a collection, the engine surface, a law). Stamped
 *   `<help id>` (D25).
 * - `poll:<path>` — a poll the writer may read, stamped `<poll path>`.
 * Each is resolved again for every reader at read; this only decides that
 * the writer named something.
 */
async function embedFor(kind: EmbedKind, target: string): Promise<MmlNode | null> {
  const tag = (name: string, attrs: Record<string, string>): MmlNode => ({ kind: 'tag', tag: name, attrs, children: [] });
  if (kind === 'help') {
    const topic = HelpApi.resolveTopic(target);
    return topic === null ? null : tag('help', { id: topic.id });
  }
  if (kind === 'poll') {
    const path = target.replace(/\/+$/, '');
    return path.startsWith('/') && (await VoteApi.embed(path)) !== null ? tag('poll', { path }) : null;
  }
  const cut = target.lastIndexOf('/');
  if (cut <= 0 || cut === target.length - 1) return null;
  const law = target.slice(0, cut);
  const provision = target.slice(cut + 1);
  let path: string | null = law.startsWith('/') ? law : null;
  try {
    if (path === null) {
      if (law.includes('/')) return null;
      // A law's leaf is unique across the Compact's laws, however deep it sits.
      path = (await DocumentApi.list(COMPACT_LAWS)).find((d) => d.getKind() === 'law' && d.getPath().endsWith(`/${law}`))?.getPath() ?? null;
      if (path === null) return null;
    }
    const doc = await DocumentApi.read(path);
    if (doc === null || doc.getKind() !== 'law' || !hasProvision(doc.getData(), provision)) return null;
  } catch (err) {
    // @quiet a law the writer may not read names nothing — the line stays as typed
    if (err instanceof Refusal) return null;
    throw err;
  }
  return tag('law', { path, provision });
}

/** Whether a law document's articles carry a provision with this id. */
function hasProvision(data: Record<string, unknown>, id: string): boolean {
  const articles = Array.isArray(data.articles) ? (data.articles as unknown[]) : [];
  return articles.some((a) => {
    const provisions = (a as { provisions?: unknown } | null)?.provisions;
    return Array.isArray(provisions) && provisions.some((p) => String((p as { id?: unknown } | null)?.id ?? '') === id);
  });
}

/** A help topic's reference, by what `help <word>` would open; null when no topic answers. */
function helpReference(word: string, label: string | null): Reference | null {
  const topic = HelpApi.resolveTopic(word);
  return topic === null ? null : new Reference('help', topic.id, label ?? topic.title);
}

/** The namespace reusable markup fragments live in (S1). */
export const SNIPPET_NAMESPACE = 'snippet';


/**
 * What a guest is told. Names the axis (identity, not permission) and
 * the way out, so it does not read as an arbitrary lockout — "you may
 * not" without "here is how you may" is how a would-be author leaves.
 */
const GUEST_REFUSAL =
  'The wiki is read-only for guests — an edit has to be attributable to ' +
  'somebody who is still here tomorrow. Make a character and it is yours ' +
  'to write.';

/**
 * What composes a set of mixins (cms W5) — the composers panel's answer:
 * every row whose class composes them all, how many rows each class
 * stands for, and (for one mixin) the fields the mixin itself declares.
 */
export interface Composers {
  /**
   * How many rows compose them — ALL of them, whoever reads: a count
   * names nobody.
   */
  count: number;
  /**
   * The rows themselves, only those the reader may read by the content
   * read rule (cms /finalize) — and only when `count` is at most the
   * caller's `listUpTo` (empty otherwise: nothing is listed, nothing is
   * asked).
   */
  paths: string[];
  /**
   * The classes, each with how many rows it stands for — only those the
   * reader may be told of: a class under a character's home is named to
   * them alone (cms /finalize).
   */
  byClass: Map<string, number>;
  fields: string[];
}

/**
 * ⭐ The least time between two rebuilds of the composers index (cms
 * /finalize): a burst of row writes costs one rebuild a minute.
 */
const COMPOSERS_REBUILD_MS = 60_000;

/** The composers index: rows by class, mixins by class, a mixin's own fields. */
interface ComposersIndex {
  rowsOf: Map<string, string[]>;
  mixinsOf: Map<string, Set<string>>;
  fieldsOf: Map<string, string[]>;
}

/**
 * ⭐ A page as the public site shows it (cms D17): rendered for nobody —
 * the guest floor, every fragment above level 0 already deleted — with its
 * links rewritten for a reader outside the game.
 */
export interface PublicWikiPage {
  /** The page's title (a stub's: its concept). */
  title: string;
  /** Where the page answers (`/wiki/main/lambret`). */
  path: string;
  /** The body as MML, ready for `Mml.toHtml`. */
  bodyMml: string;
  /** The rendered text's first sentence — a link preview's description. */
  lead: string;
  /** What a guest is told in place of an edit control, as MML (the `wiki-guest` row). */
  guestLine: string | null;
}

/** What a name lookup resolved to, and how. */
export interface PageLookup {
  page: WikiPage;
  /** True when the name matched an alias rather than the current slug. */
  viaAlias: boolean;
}

/**
 * Thrown when a submitted `rev` does not match the page's (A3).
 *
 * Carries both revs and the section (when the edit was section-scoped)
 * so the controller can build the three-way `wiki-edit-conflict` note
 * without re-deriving anything. **No auto-merge**: a wiki edit is
 * prose, and a machine-merged paragraph is worse than an honest
 * conflict.
 */
export class WikiConflict extends Error {
  public readonly baseRev: number;
  public readonly currentRev: number;
  public readonly section: string | undefined;
  constructor(baseRev: number, currentRev: number, section?: string) {
    super(`edit conflict: based on rev ${baseRev}, page is at ${currentRev}`);
    this.name = 'WikiConflict';
    this.baseRev = baseRev;
    this.currentRev = currentRev;
    this.section = section;
  }
}

export default class WikiRegistry extends WikiRegistryBase {
  /** The wiki's service. An edit made in a circle is a real edit by policy (`wiki` is `pass`: sandbox.md); the memory here is an index of the saved pages. */
  static boundaryRole: BoundaryRole = 'infrastructure';

  /** Cached namespace-zone singletons, keyed by namespace. */
  private zoneCache = new Map<string, WikiNamespaceZone | null>();

  /**
   * ⭐ The template-subject index (species D18, G14): a template path →
   * the reference `wiki <ref>` opens its canonical article by, and the
   * page's id. `null` until warmed. Kept current by every write below
   * that can move a page's subject, slug or liveness, so the synchronous
   * reader ({@link templatePageRef}) never queries.
   */
  private subjectIndex: Map<string, { id: string; ref: string }> | null = null;
  private subjectIndexLoading: Promise<void> | null = null;

  /**
   * ⭐ The composers index (cms W5): every class a row names, the rows that
   * name it, and the mixins it composes — so *what in this world composes
   * Chattel* is an exact count, never a scan that stops at a cap. Built on
   * the first panel that asks; marked STALE by every row write
   * ({@link forgetComposers}, from the content chokepoint) and by every code
   * reload, and then rebuilt from what is true — at most once per
   * {@link COMPOSERS_REBUILD_MS}, the stale index served meanwhile, so a
   * burst of writes costs one rebuild, not one each (cms /finalize).
   */
  private composersBuilt: ComposersIndex | null = null;
  /** The build in flight, if any — never more than one. */
  private composersBuilding: Promise<ComposersIndex> | null = null;
  /** When the last build was started (epoch ms). */
  private composersBuiltAt = 0;
  /** A row or the code changed since the last build was started. */
  private composersStale = false;
  /** The code-reload watches that mark {@link composersBuilt} stale; set once. */
  private composersWatch: Subscription[] = [];

  public override async onCreate(_context?: unknown): Promise<void> {
    await this.warmSubjectIndex().catch(reportColdIndex);
  }

  public override onDestruct(): void {
    for (const watch of this.composersWatch) watch.unsubscribe();
    this.composersWatch = [];
    super.onDestruct();
  }

  /**
   * ⭐ What composes every one of `mixinNames` (cms W5): each row whose class
   * composes them all, how many rows each class stands for, and — for one
   * mixin — the fields the mixin itself declares. Exact: the index holds
   * every class a row names.
   */
  @CallSecurity(SecurityPolicies.FromModule('/api/wiki#WikiApi'))
  public async composersOf(mixinNames: readonly string[], listUpTo: number): Promise<Composers> {
    const index = await this.composersIndex();
    const classes = [...index.rowsOf.keys()].filter((cls) => {
      const has = index.mixinsOf.get(cls);
      return has !== undefined && mixinNames.every((n) => has.has(n));
    });
    const rows: { path: string; class: string }[] = [];
    for (const cls of classes) {
      for (const path of index.rowsOf.get(cls) ?? []) rows.push({ path, class: cls });
    }
    // ⭐ The classes NAMED are the ones the reader may be told of (cms
    // /finalize): a class under a character's home is named to them alone.
    // The count above stays total — a count names nobody.
    const byClass = new Map<string, number>();
    for (const cls of await this.readableClassesOf(classes)) {
      byClass.set(cls, index.rowsOf.get(cls)?.length ?? 0);
    }
    const only = mixinNames.length === 1 ? mixinNames[0]! : null;
    return {
      count: rows.length,
      paths: rows.length <= listUpTo ? (await this.readableOf(rows)).sort() : [],
      byClass,
      fields: only !== null && classes.length > 0 ? (index.fieldsOf.get(only) ?? []) : [],
    };
  }

  /**
   * ⭐ The rows the reader may read (cms /finalize): a panel lists a row
   * only if its reader could open it — a private `/home/<id>/…` row is
   * named to its owner and nobody else, and to nobody on the public page.
   * The content read rule is the CMS's; the reader is derived there.
   */
  private async readableOf(rows: readonly { path: string; class: string }[]): Promise<string[]> {
    if (rows.length === 0) return [];
    // Lazy: the CMS logic reaches the wiki; a static import is a cycle risk.
    const { CmsApi } = await import('../../../api/cms');
    return CmsApi.readableRows(rows);
  }

  /** The classes the reader may be told of (cms /finalize); the rule is the CMS's. */
  private async readableClassesOf(classes: readonly string[]): Promise<string[]> {
    if (classes.length === 0) return [];
    const { CmsApi } = await import('../../../api/cms');
    return CmsApi.readableClasses(classes);
  }

  /** Mark the composers index stale; a later panel rebuilds it (cms W5). */
  @CallSecurity(SecurityPolicies.FromModule('/api/wiki#WikiApi'))
  public forgetComposers(): void {
    this.composersStale = true;
  }

  /**
   * The composers index: the first build is waited for; after that a stale
   * index is rebuilt at most once per {@link COMPOSERS_REBUILD_MS}, one
   * build in flight, and the last finished index answers meanwhile.
   */
  private composersIndex(): Promise<ComposersIndex> {
    if (this.composersWatch.length === 0) {
      const stale = (): void => {
        this.composersStale = true;
      };
      this.composersWatch = [
        EventApi.on(Events.ModuleReloaded, stale),
        EventApi.on(Events.ModuleRolledBack, stale),
        EventApi.on(Events.ModuleUnloaded, stale),
      ];
    }
    const due = this.composersStale && Date.now() - this.composersBuiltAt >= COMPOSERS_REBUILD_MS;
    if (this.composersBuilding === null && (this.composersBuilt === null || due)) {
      this.composersStale = false;
      this.composersBuiltAt = Date.now();
      const building = this.buildComposers();
      this.composersBuilding = building;
      building
        .then(
          (index) => {
            this.composersBuilt = index;
          },
          () => {
            // A failed build is not kept: the next panel asks again.
            this.composersStale = true;
            this.composersBuiltAt = 0;
          },
        )
        .finally(() => {
          if (this.composersBuilding === building) this.composersBuilding = null;
        });
    }
    // The standing index answers while a rebuild runs; the first build is
    // waited for.
    if (this.composersBuilt !== null) return Promise.resolve(this.composersBuilt);
    return this.composersBuilding!;
  }

  /**
   * Read every row once and every class it names once. The corpus is the
   * ROWS, not the source tree: the question is what in this WORLD composes
   * a capability, and a class nothing instantiates is not part of it.
   */
  private async buildComposers(): Promise<ComposersIndex> {
    const rowsOf = new Map<string, string[]>();
    for (const tpl of await Template.findDescendants('/')) {
      if (!tpl.class) continue;
      const rows = rowsOf.get(tpl.class);
      if (rows) rows.push(tpl.path);
      else rowsOf.set(tpl.class, [tpl.path]);
    }
    const mixinsOf = new Map<string, Set<string>>();
    const fieldsOf = new Map<string, string[]>();
    await Promise.all(
      [...rowsOf.keys()].map(async (cls) => {
        const ctor = await StuffApi.loadClassByPath(cls).catch(() => null);
        if (typeof ctor !== 'function') return;
        const names = new Set<string>();
        for (const layer of MixinApi.queryMixins(ctor as AnyConstructor)) {
          const name = layer._mixinName;
          if (typeof name !== 'string' || name === '') continue;
          names.add(name);
          // ⚠ The MIXIN's own `fieldMeta`, never the composed class's.
          if (!fieldsOf.has(name)) {
            const own = (layer as { fieldMeta?: Record<string, unknown> }).fieldMeta;
            fieldsOf.set(name, Object.keys(own ?? {}).sort());
          }
        }
        mixinsOf.set(cls, names);
      }),
    );
    return { rowsOf, mixinsOf, fieldsOf };
  }

  // ── Reads (ungated: the renderer resolves links + snippets) ──

  /**
   * Resolve a page by `namespace:name`, matching the current slug
   * first and then aliases — so a rename never breaks a link or a
   * course citation (criteria 2, 3, 22, 64).
   *
   * Soft-deleted pages are excluded unless `includeDeleted`, which is
   * the moderator read: a deleted page stops resolving for readers and
   * stays visible to the people who can undelete it (criterion 61).
   */
  public async resolve(
    ref: string,
    opts: { includeDeleted?: boolean; mixins?: boolean } = {},
  ): Promise<PageLookup | null> {
    const { namespace, name } = WikiPage.parseRef(ref, DEFAULT_NAMESPACE);
    if (!name) return null;
    const bySlug = await WikiPage.find<WikiPage>({ namespace, slug: name });
    for (const page of bySlug) {
      if (page.isDeleted() && !opts.includeDeleted) continue;
      return { page, viaAlias: false };
    }
    const byAlias = await WikiPage.find<WikiPage>({ namespace, aliases: name });
    for (const page of byAlias) {
      if (page.isDeleted() && !opts.includeDeleted) continue;
      return { page, viaAlias: true };
    }
    // ⭐ The last rung (cms D13): a name that is a mixin's is that mixin's
    // page — the one written about it, else its stub. READS ask for it
    // (`mixins`); a name check never does, so a stub holds no name and
    // `wiki edit container` can write the page.
    if (opts.mixins && namespace === DEFAULT_NAMESPACE) {
      const mixin = this.mixinNamed(name);
      if (mixin !== null) {
        const written = await this.writtenAbout(mixin);
        if (written) return { page: written, viaAlias: false };
        return { page: await this.stubOf(mixin), viaAlias: false };
      }
    }
    return null;
  }

  /**
   * ⭐ The stub `ref` names — a mixin's page nobody has written yet, as an
   * unsaved value — or null: when the name is no mixin's, when a page about
   * that mixin is written, or when a page already holds the name. What
   * `wiki edit <stub>` writes (cms D13): nothing is stored until it saves.
   */
  public async mixinStub(ref: string): Promise<WikiPage | null> {
    if (await this.resolve(ref, { includeDeleted: true })) return null;
    const { namespace, name } = WikiPage.parseRef(ref, DEFAULT_NAMESPACE);
    if (namespace !== DEFAULT_NAMESPACE) return null;
    const mixin = this.mixinNamed(name);
    if (mixin === null || (await this.writtenAbout(mixin))) return null;
    return this.stubOf(mixin);
  }

  /** The live page written about `mixin` (by the subject index), or null. */
  private async writtenAbout(mixin: string): Promise<WikiPage | null> {
    if (this.subjectIndex === null) await this.warmSubjectIndex().catch(reportColdIndex);
    const id = this.subjectIndex?.get(mixinKey(mixin))?.id;
    if (!id) return null;
    const page = await this.byId(id);
    return page && !page.isDeleted() ? page : null;
  }

  /**
   * ⭐ The page a mixin has before anybody writes one (cms D13) — a value,
   * never saved: its title is the capability's name, its body the
   * invitation (only when the reader may write the page), and its subject
   * the mixin, so its tail is the reference block and the panel.
   */
  private async stubOf(mixin: string): Promise<WikiPage> {
    const invite = (await this.refusalToCreate(DEFAULT_NAMESPACE)) === null;
    const concept = mixin.replace(/Mixin$/, '');
    const page = new WikiPage();
    page.namespace = DEFAULT_NAMESPACE;
    page.slug = WikiPage.normalizeName(concept);
    page.title = concept;
    page.body = invite
      ? `Nobody has written about ${concept} yet.  Write it: wiki edit ${page.slug}`
      : `Nobody has written about ${concept} yet.`;
    page.subject = { kind: 'mixin', ref: mixin };
    return page;
  }

  /**
   * ⭐ The reference `wiki <ref>` opens a mixin's page by (cms D13) — the
   * page written about it, else its stub's name — or null when `name` is no
   * mixin's. Synchronous, from the subject index and the roster.
   */
  @CallSecurity(SecurityPolicies.FromModule('/api/wiki#WikiApi'))
  public mixinPageRef(name: string): string | null {
    return this.mixinRefOf(name);
  }

  /** {@link mixinPageRef}'s answer, for this registry's own callers. */
  private mixinRefOf(name: string): string | null {
    const mixin = this.mixinNamed(WikiPage.normalizeName(name.replace(/Mixin$/, '')));
    if (mixin === null) return null;
    if (this.subjectIndex === null) void this.warmSubjectIndex().catch(reportColdIndex);
    const written = this.subjectIndex?.get(mixinKey(mixin))?.ref;
    return written ?? WikiPage.normalizeName(mixin.replace(/Mixin$/, ''));
  }

  /**
   * The registry name of the mixin whose concept is `name` (case and
   * spelling as a slug), or null — over the roster the help catalogue
   * reads (cms D15): the kernel's {@link Mixins} and every pack's declared
   * mixin.
   */
  private mixinNamed(name: string): string | null {
    const want = WikiPage.normalizeName(name);
    if (!want) return null;
    for (const mixin of [...Object.values(Mixins), ...MixinApi.declaredPackMixins().keys()]) {
      if (WikiPage.normalizeName(mixin.replace(/Mixin$/, '')) === want) {
        return mixin.endsWith('Mixin') ? mixin : `${mixin}Mixin`;
      }
    }
    return null;
  }

  /** Resolve by durable id — what a citation actually names (D2). */
  public async byId(id: string): Promise<WikiPage | null> {
    return WikiPage.findById<WikiPage>(id);
  }

  /**
   * The reverse lookup: the canonical article for a subject, or null.
   * **Total** — every template path has an answer (criterion 6). At
   * most one canonical article per subject; a second take is an
   * ordinary page that links.
   */
  public async articleFor(subject: WikiSubject): Promise<WikiPage | null> {
    const rows = await WikiPage.find<WikiPage>({
      'subject.kind': subject.kind,
      ...(subject.kind === 'composition'
        ? { 'subject.refs': subject.refs }
        : { 'subject.ref': subject.ref }),
    } as Record<string, unknown>);
    return rows.find((p) => !p.isDeleted()) ?? null;
  }

  /**
   * ⭐ The reference `wiki <ref>` opens the canonical article about the
   * template at `path` by — the bare slug in the default namespace,
   * `<namespace>:<slug>` elsewhere — or `null` when no live page is about
   * it. **Synchronous**, for a projection (the creature card's chip, G14):
   * it reads the index this registry keeps, and a cold index answers
   * `null` while it warms (it is warmed when the registry is stood).
   */
  public templatePageRef(path: string): string | null {
    if (this.subjectIndex === null) {
      void this.warmSubjectIndex().catch(reportColdIndex);
      return null;
    }
    return this.subjectIndex.get(path)?.ref ?? null;
  }

  /** Load the template-subject index, once; a failed read leaves it cold and rejects. */
  private warmSubjectIndex(): Promise<void> {
    this.subjectIndexLoading ??= (async () => {
      try {
        // Template pages by path, mixin pages by `mixin:<Name>` (cms D13).
        const rows = [
          ...(await WikiPage.find<WikiPage>({ 'subject.kind': 'template' } as Record<string, unknown>)),
          ...(await WikiPage.find<WikiPage>({ 'subject.kind': 'mixin' } as Record<string, unknown>)),
        ];
        const index = new Map<string, { id: string; ref: string }>();
        for (const page of rows) {
          const entry = indexEntryOf(page);
          if (entry && !index.has(entry.path)) index.set(entry.path, entry.value);
        }
        this.subjectIndex = index;
      } finally {
        this.subjectIndexLoading = null;
      }
    })();
    return this.subjectIndexLoading;
  }

  /** Re-index one page after a write (`gone` — it was purged). */
  private reindexSubject(page: WikiPage, gone = false): void {
    const index = this.subjectIndex;
    if (index === null) return;
    const id = page._id ?? '';
    for (const [path, value] of index) if (value.id === id) index.delete(path);
    const entry = gone ? null : indexEntryOf(page);
    if (entry && !index.has(entry.path)) index.set(entry.path, entry.value);
  }

  /**
   * Every live page — the **whole corpus**, and private on purpose.
   *
   * The four maintenance reports (backlinks, wanted, orphans, dangling)
   * genuinely are questions about every page and every body, so this is
   * their honest input. Nothing outside this class gets it: a listing
   * narrowed at the call site is the shape that made a growing corpus
   * everybody's problem, and `pagesIn` is the keyed read instead.
   */
  private async pages(includeDeleted = false): Promise<WikiPage[]> {
    const rows = await WikiPage.find<WikiPage>({});
    return includeDeleted ? rows : rows.filter((p) => !p.isDeleted());
  }

  /**
   * Every live page in one namespace, or — with no namespace — the whole
   * corpus, which is what `wiki list` unqualified means and is the one
   * place a person deliberately asks for all of it.
   */
  public async pagesIn(namespace: string): Promise<WikiPage[]> {
    if (!namespace) return this.pages();
    const rows = await WikiPage.findByNamespace(namespace);
    return rows.filter((p) => !p.isDeleted());
  }

  /**
   * A page's revisions, newest first (criterion 9), **as `reader` may see
   * them** (criteria 67, 68; controller-liquidity D9). Each body is the
   * source filtered to the reader's ceiling (`WikiRenderer.redactSource`),
   * and `visibleChange` is false for a revision whose ONLY change was
   * above it — a caller lists only the visible ones, because listing the
   * rest would tell the reader THAT something they cannot see changed.
   * The rows themselves never leave: the unredacted body is not on the
   * view.
   */
  public async historyFor(
    reader: Stuff | null,
    pageId: string,
  ): Promise<RevisionView[]> {
    AccessApi.requireActor(reader);
    const renderer = await this.renderer();
    const rows = await WikiRevision.findForPage(pageId);
    const oldestFirst = [...rows].reverse();
    const out: RevisionView[] = [];
    let previous: string | null = null;
    for (const row of oldestFirst) {
      const body = await renderer.redactSource(row.getBody(), reader);
      const visibleChange =
        previous === null || SourceDiff.changed(previous, body);
      previous = body;
      out.push({
        rev: row.getRev(),
        kind: row.getKind(),
        published: row.isPublished(),
        author: row.getAuthor(),
        at: row.getAt(),
        summary: row.getSummary(),
        body,
        visibleChange,
      });
    }
    return out.reverse();
  }

  /**
   * The page's source at `rev` as `reader` may see it — the revision
   * row's, or the page's own when `rev` is the current one and no row
   * carries it; `null` when there is no such revision. The diff and
   * conflict input (controller-liquidity D9).
   */
  public async revisionAtFor(
    reader: Stuff | null,
    page: WikiPage,
    rev: number,
  ): Promise<string | null> {
    AccessApi.requireActor(reader);
    const row = await WikiRevision.findRev(page._id ?? '', rev);
    const raw = row
      ? row.getBody()
      : rev === page.getRev()
        ? page.getBody()
        : null;
    if (raw === null) return null;
    return (await this.renderer()).redactSource(raw, reader);
  }

  /**
   * Any source as `reader` may see it — the page's current body, or text
   * the reader submitted, for a revision-facing surface (the edit
   * conflict) that must not read past the ceiling.
   */
  public async redactFor(reader: Stuff | null, body: string): Promise<string> {
    AccessApi.requireActor(reader);
    return (await this.renderer()).redactSource(body, reader);
  }

  /**
   * Render `body` (default: the page's own) in `page`'s context — its
   * namespace zone, its frontmatter default, its id, the link and snippet
   * resolvers — for the ACTING reader, who the renderer derives itself.
   *
   * ⭐ One render setup, two callers: the `wiki` verb (read, preview) and
   * the tooltip excerpt. Moved here from `WikiControllerBase.renderBody`
   * (tooltips D4) so the excerpt cannot drift from the page.
   */
  @CallSecurity(WikiControllerOnly)
  public async renderFor(
    page: WikiPage,
    opts: { body?: string; appetite?: SpoilerLevel } = {},
  ): Promise<string> {
    // ⭐ A whole page is its body and its SUBJECT's tail (cms D12): the
    // reference block, the panel and the reference link are body text, so
    // they go through the one pipeline and the one gate.
    const body = (opts.body ?? page.getBody()) + page.subjectTail(this.referenceUrlFor(page));
    return this.renderInContext(page, { ...opts, body });
  }

  /**
   * ⭐ A page read for the reading card (cms D13, D16): `ref` resolved — a
   * mixin's name to its page or stub — rendered for the acting reader, its
   * card frame, and the read's header line. `null` when nothing answers.
   * One read for `wiki <page>` and `help mixin.<Name>`, so the two cannot
   * drift. ⚠ The presence note (standing plan D7) stays with the callers:
   * `notePresence` admits the noting SITES by file, and this is not one.
   */
  @CallSecurity(WikiReaders)
  public async readingOf(
    ref: string,
    opts: { appetite?: SpoilerLevel } = {},
  ): Promise<{ page: WikiPage; frame: WikiPageFrame; header: string } | null> {
    const hit = await this.resolve(ref, { mixins: true });
    if (!hit) return null;
    const { page, viaAlias } = hit;
    const body = page.getBody() + page.subjectTail(this.referenceUrlFor(page));
    const rendered = await this.renderInContext(page, { ...opts, body });
    // ⭐ An old name redirects (paths D14): the read says so, naming the
    // name it came by. A stub has no revision to name (cms D13).
    const header = page.isStub()
      ? page.getTitle()
      : viaAlias
        ? `${page.getTitle()}  (${page.getHandle()}, rev ${page.getRev()} — redirected from '${WikiPage.parseRef(ref, DEFAULT_NAMESPACE).name}')`
        : `${page.getTitle()}  (${page.getHandle()}, rev ${page.getRev()})`;
    return { page, frame: await this.pageFrame(page, rendered), header };
  }

  /**
   * The reading card's frame for `page`, around a body already rendered —
   * never a second render (criterion 24). The outline reads the stored
   * source, or the DRAFT when a preview is shown.
   */
  public async pageFrame(
    page: WikiPage,
    rendered: string,
    opts: { draft?: string; preview?: boolean } = {},
  ): Promise<WikiPageFrame> {
    let mayEdit = false;
    try {
      mayEdit = await this.mayEdit(page);
    } catch {
      // A display hint is never worth failing a read over.
      mayEdit = false;
    }
    const subject = page.getSubject();
    return {
      kind: 'wiki-page',
      handle: page.getHandle(),
      title: page.getTitle(),
      rev: page.getRev(),
      body: rendered,
      tags: [...page.getTags()],
      related: [...page.getRelated()],
      sections: Sections.list(opts.draft ?? page.getBody()).map((sec) => ({
        level: sec.level,
        anchor: sec.anchor,
        title: sec.title,
      })),
      // A composition's members ride as the `--subject` option writes them.
      subject: subject
        ? { kind: subject.kind, ref: subject.kind === 'composition' ? subject.refs.join(',') : subject.ref }
        : null,
      updatedBy: page.getUpdatedBy(),
      updatedAt: page.getUpdatedAt().getTime(),
      mayEdit,
      ...(opts.preview ? { preview: true } : {}),
    };
  }

  /**
   * ⭐ The page at `path` for the public site (cms D17), or null when no
   * page answers there — a mixin's stub answers (it is a page). Rendered
   * through the one gate for NOBODY: the reader is derived, and here there
   * is none, so the ceiling is 0 and every fragment above it is deleted
   * before anything leaves (D23). ⚠ Refuses to run with somebody acting: a
   * caller that planted a reader would publish what that reader may see.
   */
  @CallSecurity(SecurityPolicies.FromModule('/api/wiki#WikiApi'))
  public async publicPageAt(path: string): Promise<PublicWikiPage | null> {
    if (ExecutionContextApi.getActingAuthor() !== null) {
      throw new Error('the public wiki page renders for nobody: a reader is acting');
    }
    const hit = await this.resolve(path, { mixins: true });
    if (!hit) return null;
    const { page } = hit;
    const body = page.getBody() + page.subjectTail(this.referenceUrlFor(page));
    const rendered = await this.renderInContext(page, { body });
    const nodes = withoutTitleHeading(publicLinks(Mml.parseTree(rendered)), page.getTitle());
    const guest = await CommandApi.wordReason('wiki-guest', {});
    return {
      title: page.getTitle(),
      path: page.getPath(),
      bodyMml: Mml.serialize(nodes),
      lead: firstSentence(plainText(nodes)),
      guestLine: guest ? guest.line.toString() : null,
    };
  }

  /** The **Full reference ↗** address a mixin page's tail links, or null. */
  private referenceUrlFor(page: WikiPage): string | null {
    const subject = page.getSubject();
    if (subject?.kind !== 'mixin') return null;
    return HelpApi.referenceUrl(`mixin.${subject.ref.replace(/Mixin$/, '')}`);
  }

  /**
   * ⭐ A page's opening section at tooltip size, rendered through the
   * wiki's own gate for the acting reader (tooltips D4): the capability
   * ceiling DELETES, the appetite COLLAPSES — exactly as `wiki <page>`
   * would. `null` for no such page AND for a lead the gate emptied: one
   * answer, so the excerpt cannot be used to probe what is hidden.
   */
  @CallSecurity(SecurityPolicies.FromModule('/api/wiki#WikiApi'))
  public async excerptFor(ref: string): Promise<TooltipDoc | null> {
    const hit = await this.resolve(ref);
    if (!hit) return null;
    const page = hit.page;
    const lead = this.leadOf(page.getBody());
    if (!lead) return null;
    const prose = (await this.renderInContext(page, { body: lead })).trim();
    if (!prose) return null;
    const handle = page.getHandle();
    const updated = page.getUpdatedAt().getTime();
    return {
      header: { name: page.getTitle(), kindWord: 'wiki page' },
      prose,
      facts: [{ label: 'updated', value: new Date(updated).toLocaleDateString('en-US'), source: 'wiki', at: updated }],
      command: `wiki ${handle}`,
    };
  }

  /**
   * ⭐ The CMS's view of the wiki (paths D14, G8 — read-only): `/wiki`
   * lists the namespaces that hold a live page, `/wiki/<ns>` that
   * namespace's live pages by slug. Names are public — every page is
   * readable, and the reveal gate works inside a body, never on whether a
   * page exists.
   */
  @CallSecurity(SecurityPolicies.FromModule('/api/wiki#WikiApi'))
  public async listingAt(path: string): Promise<{ folders: string[]; pages: string[] } | null> {
    const root = WikiPage.zonePathFor('').slice(0, -1);
    if (path === root) {
      const namespaces = new Set((await this.pages()).map((p) => p.getNamespace()));
      return { folders: [...namespaces].sort().map((ns) => WikiPage.zonePathFor(ns)), pages: [] };
    }
    const namespace = path.startsWith(`${root}/`) ? path.slice(root.length + 1) : '';
    if (!namespace || namespace.includes('/')) return null;
    const pages = await this.pagesIn(namespace);
    return { folders: [], pages: pages.map((p) => p.getPath()).sort() };
  }

  /**
   * A page's SOURCE at its path, as the acting reader may see it — the
   * capability ceiling deletes what is above it, as every revision-facing
   * surface does — with its revision; null when no page answers there.
   */
  @CallSecurity(SecurityPolicies.FromModule('/api/wiki#WikiApi'))
  public async sourceAt(path: string): Promise<{ body: string; rev: number; ref: string } | null> {
    const hit = await this.resolve(path);
    if (!hit || hit.viaAlias) return null;
    const body = await (await this.renderer()).redactSource(hit.page.getBody());
    return { body, rev: hit.page.getRev(), ref: shortRefOf(hit.page) };
  }

  /**
   * ⭐ The write-time stamp of a post or a chat line (forums D4). The
   * registry is where the stamp's resolvers are built (mentions from the
   * writer's acquaintances, references from each kind's catalogue — later
   * waves) and handed to the renderer, so the renderer imports neither
   * forums nor the social layer. References are built here (W2); the
   * caller's options never carry a resolver of their own.
   */
  @CallSecurity(SecurityPolicies.FromModule('/api/wiki#WikiApi'))
  public async stamp(source: string, opts: StampOptions): Promise<StampAnswer> {
    const writer = this.actor();
    return (await this.renderer()).stamp(source, {
      policy: opts.policy,
      resolveReference: (typed) => this.lookupReference(typed),
      resolveMention: (word) => this.lookupMention(writer, word, opts.picks ?? []),
      resolveEmbed: (kind, target) => embedFor(kind, target),
    });
  }

  /**
   * ⭐ Who one `@word` names (forums D7): a composer pick (validated — the
   * writer must be able to name that person, else `unknown`), else the
   * people the writer knows by that word (`peopleKnownAs`: an exact name,
   * else a unique prefix). Two or more ask which, each worded with a
   * channel the writer shares with them when there is one.
   */
  private async lookupMention(writer: Stuff | null, word: string, picks: readonly MentionPick[]): Promise<MentionLookup> {
    if (writer === null || !MixinApi.isAcquaintance(writer)) return { found: 'none' };
    const known = writer.peopleKnownAs(word);
    // A pick is the composer's record of the very word it wrote: the same text, not a name to match.
    const pick = picks.find((p) => p.word === word);
    if (pick !== undefined) {
      const picked = known.find((c) => c.who === pick.who);
      return picked ? { found: 'one', who: pick.who, name: await fullNameKnown(picked) } : { found: 'unknown' };
    }
    if (known.length === 0) return { found: 'none' };
    if (known.length === 1) return { found: 'one', who: known[0]!.who, name: await fullNameKnown(known[0]!) };
    const choices: { words: string; write: string }[] = [];
    for (const c of known) {
      const where = await sharedChannelOf(writer, c.who);
      const name = await fullNameKnown(c);
      choices.push({ words: where === null ? name : `${name} (${where})`, write: `@${c.name.split(/\s+/)[0]}` });
    }
    return { found: 'many', choices };
  }

  /**
   * ⭐ The composer's `@` and `[[` lists (forums W6) for the acting writer:
   * candidates from the SAME resolvers the stamp runs, each checked by the
   * very lookup the stamp will make of what the composer writes — so the
   * list never offers what the server would refuse.
   *
   * Mentions are the people the writer can name (`peopleKnownAs`) — never a
   * scan of everyone. References are what the typed words name exactly,
   * then the public boards and laws the writer reads and the help topics
   * that begin with them; each one written as the stamp resolves it alone.
   */
  @CallSecurity(SecurityPolicies.FromModule('/api/wiki#WikiApi'))
  public async composeChoices(
    kind: 'mention' | 'reference',
    word: string,
  ): Promise<{ mentions: MentionCandidate[]; references: ReferenceCandidate[] }> {
    const writer = this.actor();
    const typed = word.trim().slice(0, 120);
    if (writer === null || typed === '') return { mentions: [], references: [] };
    if (kind === 'mention') return { mentions: await this.mentionChoices(writer, typed), references: [] };
    // A `[[` the writer already closed offers nothing — it is written.
    if (typed.includes(']]')) return { mentions: [], references: [] };
    return { mentions: [], references: await this.referenceChoices(writer, typed) };
  }

  /** See {@link composeChoices}: the people `@typed` can name, each as a pick the stamp accepts. */
  private async mentionChoices(writer: Stuff, typed: string): Promise<MentionCandidate[]> {
    if (!MixinApi.isAcquaintance(writer) || !MENTION_WORD.test(typed)) return [];
    const out: MentionCandidate[] = [];
    for (const c of writer.peopleKnownAs(typed).slice(0, CHOICES_SHOWN)) {
      const word = c.name.split(/\s+/)[0] ?? '';
      // The word the composer writes must name them to the stamp: its pick check, exactly.
      if (!MENTION_WORD.test(word) || !writer.peopleKnownAs(word).some((k) => k.who === c.who)) continue;
      const where = await sharedChannelOf(writer, c.who);
      const name = await fullNameKnown(c);
      out.push({ who: c.who, word, words: where === null ? name : `${name} (${where})` });
    }
    return out;
  }

  /** See {@link composeChoices}: what `[[typed` can open, each written so the stamp resolves it alone. */
  private async referenceChoices(writer: Stuff, typed: string): Promise<ReferenceCandidate[]> {
    let boards: Promise<Subject[]> | null = null;
    const publicBoards = (): Promise<Subject[]> => (boards ??= this.publicBoardsFor(writer));
    const writes: string[] = [];
    const exact = await this.lookupReference(typed);
    if (exact.found === 'one') writes.push(typed);
    if (exact.found === 'many') writes.push(...exact.choices.map((c) => c.write.replace(/^\[\[|\]\]$/g, '')));
    const named = GrammarApi.nameAmong(
      typed,
      (await publicBoards()).map((b) => ({ value: b, keywords: [nameWords(b.getLeaf()), nameWords(b.getTitle())], title: b.getTitle() })),
    );
    const subjects = named.kind === 'one' ? [named.one] : named.kind === 'tie' ? named.tie : [];
    for (const b of subjects) writes.push(`${isLawSubject(b) ? 'law' : 'board'}:${b.getLeaf()}`);
    for (const t of HelpApi.typeahead(typed).slice(0, CHOICES_SHOWN)) writes.push(`help:${t.id}`);
    const out: ReferenceCandidate[] = [];
    const seen = new Set<string>();
    for (const write of writes) {
      if (out.length >= CHOICES_SHOWN) break;
      const lookup = await this.lookupReference(write);
      if (lookup.found !== 'one') continue;
      const ref = lookup.ref;
      const key = `${ref.getKind()} ${ref.getTo()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ write, label: await this.ownLabelOf(ref), words: REFERENCE_WORDS[ref.getKind()] ?? '' });
    }
    return out;
  }

  /**
   * A candidate's own title, never the words typed so far: a bare title's
   * lookup labels by the author's words (`votes act`), so the list asks
   * again by the target's address, which labels by its title (`Votes Act`).
   */
  private async ownLabelOf(ref: Reference): Promise<string> {
    const kind = ref.getKind();
    const address = kind === 'law' || kind === 'board' ? ref.getTo() : `${kind}:${ref.getTo()}`;
    const own = await this.lookupReference(address);
    return own.found === 'one' ? own.ref.getLabel() : ref.getLabel();
  }

  /**
   * ⭐ What one `[[…]]` names (ruling G1). `[[title]]` matches across wiki
   * pages, laws, boards and help topics; a prefix pins the kind
   * (`[[law:votes-act]]`, `[[board:tavern-talk]]`, `[[help:chat]]`,
   * `[[wiki:Votes Act]]`); a path works (`[[/forum/tavern-talk]]`,
   * `[[/wiki/guide/x]]`); `[[target|label]]` words it. One title matching
   * two kinds asks which.
   *
   * ⭐ A law IS its subject here, as on the Govern screen: the open verb a
   * law has is `forum read <its subject>` — no command shows a law's text.
   *
   * ⭐ Privacy: a board or a law resolves only when the writer may read it
   * AND everyone may — a stamped body goes to readers the writer does not
   * choose, and its `to` would otherwise name a private subject's path.
   * Wiki pages and help topics are public by construction.
   *
   * The label is what the author wrote, unless they wrote an address (a
   * prefix or a path) — then the target's own title.
   *
   * ⭐ A board or a law is found by its KEY — the path, or the words its
   * card carries (leaf, title) — and its readers asked of that one subject
   * ({@link publicBoardAt}), never by reading every board the writer reads.
   */
  private async lookupReference(typed: string): Promise<ReferenceLookup> {
    const bar = typed.indexOf('|');
    const target = (bar === -1 ? typed : typed.slice(0, bar)).trim();
    const written = bar === -1 ? '' : typed.slice(bar + 1).trim();
    if (!target) return { found: 'none' };
    const one = (ref: Reference | null): ReferenceLookup =>
      ref === null ? { found: 'none' } : { found: 'one', ref };

    if (target.startsWith('/')) {
      if (target.startsWith('/wiki/')) return one(await this.wikiReference(target, written || null));
      const subject = await publicBoardAt(this.actor(), target);
      return one(subject === null ? null : boardReference(subject, written || subject.getTitle()));
    }

    const colon = target.indexOf(':');
    const prefix = colon > 0 ? target.slice(0, colon).trim().toLowerCase() : '';
    if (REFERENCE_PREFIXES.has(prefix)) {
      const rest = target.slice(colon + 1).trim();
      if (!rest) return { found: 'none' };
      switch (prefix) {
        case 'wiki':
          return one(await this.wikiReference(rest, written || null));
        case 'help':
          return one(helpReference(rest, written || null));
        // ⭐ Owner, after W2: `[[bill:12]]` opens `bill 12` (the Compact's
        // legislature — its docket is public); `[[thread:<id>]]` and
        // `[[post:<id>]]` open `forum read <id>`.
        case 'bill':
          return one(await billReference(rest, written || null));
        case 'thread':
        case 'post':
          return one(await entryReference(prefix, rest, written || null));
        case 'law':
        case 'board': {
          const want = prefix === 'law';
          const hits = subjectsNamed(rest, (await publicBoardsNamed(this.actor(), rest)).filter((b) => isLawSubject(b) === want));
          return one(hits.length === 1 ? boardReference(hits[0]!, written || hits[0]!.getTitle()) : null);
        }
      }
    }

    // A bare title: every kind, the author's words as the label.
    const label = written || target;
    const candidates: { ref: Reference; words: string; write: string }[] = [];
    const wiki = await this.wikiReference(target, label);
    if (wiki !== null) candidates.push({ ref: wiki, words: 'the wiki page', write: `[[wiki:${target}]]` });
    const subjects = subjectsNamed(target, await publicBoardsNamed(this.actor(), target));
    for (const want of [true, false]) {
      const hits = subjects.filter((b) => isLawSubject(b) === want);
      // Two of one kind under one title is no single target: left as typed.
      if (hits.length !== 1) continue;
      const subject = hits[0]!;
      candidates.push({
        ref: boardReference(subject, label),
        words: want ? 'the law' : 'the board',
        write: `[[${want ? 'law' : 'board'}:${subject.getLeaf()}]]`,
      });
    }
    const help = helpReference(target, label);
    if (help !== null) candidates.push({ ref: help, words: 'the help topic', write: `[[help:${target}]]` });
    if (candidates.length === 0) return { found: 'none' };
    if (candidates.length === 1) return { found: 'one', ref: candidates[0]!.ref };
    return { found: 'many', choices: candidates.map(({ words, write }) => ({ words, write })) };
  }

  /** A live wiki page by name, handle or path, as a reference; null when none. */
  private async wikiReference(ref: string, label: string | null): Promise<Reference | null> {
    const hit = await this.resolve(ref);
    return hit === null ? null : new Reference('wiki', hit.page.getHandle(), label ?? hit.page.getTitle());
  }

  /** The subjects with a board that `writer` reads and everyone reads — the composer's `[[` list (see {@link referenceChoices}). */
  private async publicBoardsFor(writer: Stuff | null): Promise<Subject[]> {
    if (writer === null) return [];
    const out: Subject[] = [];
    for (const s of await SubjectApi.readableBy(writer)) {
      if (s.boardOrganizer() === null) continue;
      if ((await SubjectApi.readersWord(s.getPath())) !== 'public') continue;
      out.push(s);
    }
    return out;
  }

  /** A stamped body rendered for its reader (forums D4). */
  @CallSecurity(SecurityPolicies.FromModule('/api/wiki#WikiApi'))
  public async renderStamped(body: string, opts: StampedRenderOptions): Promise<RenderResult> {
    return (await this.renderer()).renderStamped(body, opts);
  }

  /**
   * ⭐ A page's OPENING SECTION — what a tooltip shows of it: the source
   * before the first heading; when the body opens on a heading (an
   * article's title line), the text under it up to the next heading.
   * Source-level, cut BEFORE the reveal gate renders it, so the gate sees
   * exactly what it would see on the page.
   */
  private leadOf(body: string): string {
    const spans = Sections.list(body);
    if (spans.length === 0) return body.trim();
    const before = body.slice(0, spans[0]!.start).trim();
    if (before) return before;
    const lineEnd = body.indexOf('\n', spans[0]!.start);
    const from = lineEnd === -1 ? body.length : lineEnd + 1;
    const to = spans[1]?.start ?? body.length;
    return body.slice(from, to).trim();
  }

  private async renderInContext(
    page: WikiPage,
    opts: { body?: string; appetite?: SpoilerLevel },
  ): Promise<string> {
    const renderer = await this.renderer();
    const zone = await this.zoneFor(page.getNamespace());
    const result = await renderer.render(opts.body ?? page.getBody(), {
      pageId: page._id ?? '',
      spoilerDefault: page.getSpoilerLevel(),
      ...(zone ? { namespaceZone: zone } : {}),
      ...(opts.appetite !== undefined ? { appetite: opts.appetite } : {}),
      // A mixin's page exists before anybody writes it (cms D13), so a
      // link to one is a link, never a redlink.
      resolveLink: async (r) => {
        const target = await this.resolve(r, { mixins: true });
        return target
          ? { handle: target.page.getHandle(), title: target.page.getTitle() }
          : null;
      },
      // A snippet IS a page (S1) — it resolves through the same lookup as
      // everything else, just pinned to its namespace.
      resolveSnippet: async (name) => {
        const { name: leaf } = WikiPage.parseRef(name, SNIPPET_NAMESPACE);
        const target = await this.resolve(`${SNIPPET_NAMESPACE}:${leaf}`);
        return target ? target.page.getBody() : null;
      },
    });
    return result.body;
  }

  /** The renderer singleton — the one reveal gate (its `RenderCallers` admit this registry). */
  private async renderer(): Promise<WikiRenderer> {
    return StuffApi.singleton<WikiRenderer>(TemplatePaths.wikiRenderer);
  }

  // ── Maintenance reports (the four that keep a wiki from rotting) ──

  /**
   * Pages linking to `handle` — "what links here".
   *
   * Derived from the link graph on every read rather than maintained
   * as an index. Deliberate: an index would need invalidating on every
   * edit, rename and delete, and a *stale backlink index* is worse
   * than a slow one — it reports links that are not there, which is
   * indistinguishable from a bug in the resolver. Recomputing is
   * O(pages) over bodies the registry has anyway.
   */
  public async backlinks(handle: string): Promise<WikiPage[]> {
    const want = handle.trim().toLowerCase();
    const pages = await this.pages();
    const target = await this.resolve(want);
    // Match through aliases too, so a rename does not orphan the
    // backlinks pointing at the old name.
    const names = new Set<string>([want]);
    if (target) {
      for (const n of target.page.getNames()) {
        names.add(`${target.page.getNamespace()}:${n}`);
      }
    }
    return pages.filter((p) =>
      WikiPage.linkRefs(p.getBody(), p.getNamespace()).some((r) =>
        names.has(r),
      ),
    );
  }

  /**
   * **Wanted pages** — the redlinks, ranked by how many pages want
   * them. The best authoring to-do list a wiki has: each entry is a
   * reader who noticed a gap, counted.
   */
  public async wanted(): Promise<Array<{ ref: string; demand: number }>> {
    const pages = await this.pages();
    const live = new Set<string>();
    for (const p of pages) {
      for (const n of p.getNames()) live.add(`${p.getNamespace()}:${n}`);
    }
    const demand = new Map<string, number>();
    for (const p of pages) {
      for (const ref of WikiPage.linkRefs(p.getBody(), p.getNamespace())) {
        if (live.has(ref)) continue;
        demand.set(ref, (demand.get(ref) ?? 0) + 1);
      }
    }
    return [...demand.entries()]
      .map(([ref, n]) => ({ ref, demand: n }))
      .sort((a, b) => b.demand - a.demand || a.ref.localeCompare(b.ref));
  }

  /** Pages nothing links to. Not an error — just unreachable by browsing. */
  public async orphans(): Promise<WikiPage[]> {
    const pages = await this.pages();
    const linked = new Set<string>();
    for (const p of pages) {
      for (const ref of WikiPage.linkRefs(p.getBody(), p.getNamespace())) {
        linked.add(ref);
      }
    }
    return pages.filter(
      (p) =>
        !p.getNames().some((n) => linked.has(`${p.getNamespace()}:${n}`)),
    );
  }

  /**
   * ⚠ **Dangling subjects** — articles whose `subject` names a template
   * that no longer exists.
   *
   * The CMS renames and deletes templates and the wiki points at
   * paths, so this **will** happen. It is the wiki's own version of the
   * shipped gate lint: without it a stale article quietly documents
   * nothing, and the only symptom is a panel that says "no template
   * here" to whoever happens to read that page.
   *
   * Only `template`-kind subjects are checked. A `mixin` or `command`
   * reference is a compilation unit, not a `domain` row — resolving
   * those means loading modules, which is the panel's job at read time
   * and too expensive for a sweep.
   */
  public async dangling(): Promise<Array<{ page: WikiPage; ref: string }>> {
    const pages = await this.pages();
    const out: Array<{ page: WikiPage; ref: string }> = [];
    const checked = new Map<string, boolean>();
    for (const page of pages) {
      const subject = page.getSubject();
      if (!subject || subject.kind !== 'template') continue;
      if (!checked.has(subject.ref)) {
        checked.set(subject.ref, (await Template.findByPath(subject.ref)) !== null);
      }
      if (!checked.get(subject.ref)) out.push({ page, ref: subject.ref });
    }
    return out;
  }

  /**
   * The namespace zone a page's access resolves against, or null when
   * the namespace has no seeded zone.
   *
   * Null is not an error: it means the ladder's zone rungs are
   * unreachable, so the capability ceiling stays 0 for a non-wizard
   * and every rung above `anyone` refuses. That is the fail-closed
   * direction for a namespace somebody forgot to seed.
   */
  public async zoneFor(namespace: string): Promise<WikiNamespaceZone | null> {
    const cached = this.zoneCache.get(namespace);
    if (cached !== undefined) return cached;
    let zone: WikiNamespaceZone | null = null;
    try {
      const resolved = await StuffApi.singleton<Stuff>(
        WikiPage.zonePathFor(namespace),
      );
      if (resolved instanceof WikiNamespaceZone) zone = resolved;
    } catch {
      // Missing template, broken class import — treat as no zone and
      // let the ladder fail closed rather than throwing mid-render.
      zone = null;
    }
    this.zoneCache.set(namespace, zone);
    return zone;
  }

  /**
   * The effective protection for a page: the stricter of its
   * namespace's (inherited via `Zone.lookupField`) and its own.
   */
  public async protectionFor(page: WikiPage): Promise<Protection> {
    const zone = await this.zoneFor(page.getNamespace());
    const namespaceLevel = zone ? await zone.effectiveProtection() : 'anyone';
    const own = page.getProtection();
    return own ? WikiPage.strictest(namespaceLevel, own) : namespaceLevel;
  }

  /**
   * Whether the **current** principal may edit `page`. Read as a
   * predicate by the controller before it attempts a mutation, so the
   * refusal can name a reason rather than surfacing a `SecurityError`.
   *
   * The actor comes from the execution context, never a parameter —
   * the same rule as revision authorship, for the same reason.
   */
  public async mayEdit(page: WikiPage): Promise<boolean> {
    return (await this.refusalToEdit(page)) === null;
  }

  /**
   * **Why** a write to `page` would be refused, or `null` if it would
   * not — the same question `mayEdit` asks, answered in words.
   *
   * One computation behind both, so the reason a verb prints and the
   * reason a mutator throws can never drift apart. The verb reads this
   * BEFORE opening the composer: refusing somebody who has just
   * written an article is technically identical to refusing them up
   * front, and humanly very different.
   */
  public async refusalToEdit(page: WikiPage): Promise<string | null> {
    const level = await this.protectionFor(page);
    if (await this.satisfies(level, page.getNamespace())) return null;
    if (this.actingGuest()) return GUEST_REFUSAL;
    // ⭐ A namespace a group holds by title (a guild's handbook, paths
    // D14) names the group: the editors there are its members.
    const editors = level === 'editors' ? await this.editorsGroupOf(page.getNamespace()) : null;
    if (editors !== null) return `Only members of ${editors} may edit ${page.getHandle()}.`;
    return `'${page.getHandle()}' is protected: only ${level} may edit it.`;
  }

  /**
   * What a line calls the group whose members are `namespace`'s editors —
   * the group holding the longest-prefix title over the namespace's path —
   * or null when no group holds it.
   */
  private async editorsGroupOf(namespace: string): Promise<string | null> {
    const owner = await ParcelApi.ownerOf(WikiPage.zonePathFor(namespace));
    return owner?.kind === 'group' ? GroupApi.nameOf(owner.path) : null;
  }

  /**
   * Whether the **current** principal may write a NEW page into
   * `namespace` — the same question `mayEdit` asks of an existing
   * page, for the case where there is no page yet.
   *
   * Read by the verb before it opens the composer. Refusing after
   * somebody has written an article is technically identical and
   * humanly very different.
   */
  public async mayCreate(namespace: string): Promise<boolean> {
    return (await this.refusalToCreate(namespace)) === null;
  }

  /** Why a NEW page in `namespace` would be refused, or `null`. */
  public async refusalToCreate(namespace: string): Promise<string | null> {
    const zone = await this.zoneFor(namespace);
    const level = zone ? await zone.effectiveProtection() : 'anyone';
    if (await this.satisfies(level, namespace)) return null;
    if (this.actingGuest()) return GUEST_REFUSAL;
    const editors = level === 'editors' ? await this.editorsGroupOf(namespace) : null;
    if (editors !== null) return `Only members of ${editors} may write in the '${namespace}' namespace.`;
    return `the '${namespace}' namespace is protected: only ${level} may write there.`;
  }

  /** Whether the current principal holds the moderator rung. */
  public async mayModerate(namespace: string): Promise<boolean> {
    return this.satisfies('moderators', namespace);
  }

  // ── Mutations (controller-only) ──

  /**
   * Create a page and its first revision.
   *
   * Refuses a name another page in the namespace already holds,
   * **naming the holder** (criterion 63) — "taken" tells an author
   * nothing they can act on, whereas the holder's title tells them
   * whether they wanted that page all along.
   */
  @CallSecurity(WikiWriters)
  public async createPage(input: {
    namespace?: string;
    slug: string;
    title?: string;
    body?: string;
    subject?: WikiSubject | null;
    tags?: string[];
    related?: string[];
    spoilerLevel?: 0 | 1 | 2 | 3;
    summary?: string;
    /**
     * The content installer submitting a pack's page AS the pack: skips
     * the namespace protection walk (there is no acting player at boot)
     * and stamps `pack:<id>` as the author. Reachable only through the
     * `PackLogic` gate; the `wiki` verb never sets it.
     */
    asInstaller?: string;
  }): Promise<WikiPage> {
    const namespace = WikiPage.normalizeName(
      input.namespace ?? DEFAULT_NAMESPACE,
    );
    const slug = WikiPage.normalizeName(input.slug);
    if (!slug) throw new Refusal('wiki-unnamed', {}, { message: 'a page needs a name' });
    if (!input.asInstaller) await this.assertMayEditNamespace(namespace);
    await this.assertNameFree(namespace, slug);
    if (!input.asInstaller) this.refuseIfModerated(`${input.title ?? ''}\n${input.body ?? ''}`);

    const author = input.asInstaller
      ? installerAuthor(input.asInstaller)
      : this.actorKey();
    const page = new WikiPage();
    page.namespace = namespace;
    page.slug = slug;
    page.title = input.title?.trim() || input.slug.trim();
    // Mint anchors for every heading up front, so the very first
    // citation to a section is already durable.
    page.body = Sections.reconcile('', input.body ?? '');
    page.subject = input.subject ?? null;
    page.tags = input.tags ?? [];
    page.related = input.related ?? [];
    page.spoilerLevel = input.spoilerLevel ?? 0;
    page.rev = 1;
    page.createdBy = author;
    page.updatedBy = author;
    await page.save();
    this.reindexSubject(page);
    await this.appendRevision(page, 'create', input.summary ?? '', true, null, undefined, author);
    return page;
  }

  /**
   * Apply an edit, appending a revision.
   *
   * `baseRev` is the **compare-and-swap** token. A mismatch throws
   * {@link WikiConflict} rather than merging: a wiki edit is prose, and
   * a machine-merged paragraph is worse than an honest conflict.
   * Passing `undefined` skips the check — which is the seeding and
   * scripted path, not the player one.
   */
  @CallSecurity(WikiWriters)
  public async editPage(
    page: WikiPage,
    body: string,
    opts: {
      baseRev?: number;
      summary?: string;
      draft?: boolean;
      /** Edit only this section's span, leaving the rest byte-identical. */
      section?: string;
      /** The content installer editing AS the pack — see `createPage`. */
      asInstaller?: string;
      /**
       * Metadata the installer applies beside the body (a pack file's
       * frontmatter). Honoured under `asInstaller` only.
       */
      fields?: {
        title?: string;
        subject?: WikiSubject | null;
        tags?: string[];
        related?: string[];
        spoilerLevel?: 0 | 1 | 2 | 3;
      };
    } = {},
  ): Promise<WikiPage> {
    if (!opts.asInstaller) await this.assertMayEdit(page);
    if (!opts.asInstaller && opts.draft !== true) this.refuseIfModerated(body);
    if (opts.baseRev !== undefined && opts.baseRev !== page.getRev()) {
      throw new WikiConflict(opts.baseRev, page.getRev(), opts.section);
    }
    const author = opts.asInstaller ? installerAuthor(opts.asInstaller) : this.actorKey();
    if (opts.asInstaller && opts.fields) {
      const f = opts.fields;
      if (f.title !== undefined) page.title = f.title;
      if (f.subject !== undefined) page.subject = f.subject;
      if (f.tags !== undefined) page.tags = f.tags;
      if (f.related !== undefined) page.related = f.related;
      if (f.spoilerLevel !== undefined) page.spoilerLevel = f.spoilerLevel;
    }

    const prior = page.getBody();
    let next: string;
    if (opts.section) {
      // ⭐ A section edit replaces one byte-range and leaves every
      // other byte alone. Two edits to DIFFERENT sections therefore
      // touch disjoint ranges and commute — which is how section
      // editing removes conflicts rather than resolving them
      // (criterion 35).
      const replaced = Sections.replace(prior, opts.section, body);
      if (replaced === null) {
        throw new Refusal(
          'wiki-no-section',
          { section: opts.section, page: page.getHandle() },
          { message: `no section '${opts.section}' in '${page.getHandle()}'` },
        );
      }
      next = replaced;
    } else {
      next = body;
    }
    // Sticky anchors: carry the prior body's anchors forward so a
    // rewording does not break a citation (criterion 45), and mint one
    // for every heading that still lacks one.
    next = Sections.reconcile(prior, next);

    const published = opts.draft !== true;
    page.rev += 1;
    page.updatedBy = author;
    // ⚠ A draft does NOT touch what the page serves (criterion 37).
    // The revision records the proposed text; `page.body` still holds
    // the last published one.
    if (published) page.body = next;
    await page.save();
    await this.appendRevision(
      page,
      'edit',
      opts.summary ?? '',
      published,
      null,
      published ? undefined : next,
      author,
    );
    return page;
  }

  /**
   * Restore a revision's body **and append a new revision** — the log
   * stays append-only (criterion 10). Rolling back is an edit; it is
   * recorded as one, marked `rollback` so history reads honestly.
   */
  @CallSecurity(WikiControllerOnly)
  public async rollback(
    page: WikiPage,
    toRev: number,
    summary?: string,
  ): Promise<WikiPage> {
    await this.assertMayEdit(page);
    const target = await WikiRevision.findRev(page._id ?? '', toRev);
    if (!target) throw new Refusal('wiki-no-revision', { rev: String(toRev) }, { message: `no revision ${toRev} of this page` });
    page.body = target.getBody();
    page.rev += 1;
    page.updatedBy = this.actorKey();
    await page.save();
    await this.appendRevision(
      page,
      'rollback',
      summary ?? `restored rev ${toRev}`,
      true,
      toRev,
    );
    return page;
  }

  /**
   * Rename: the new slug becomes current and **the old one becomes an
   * alias**, so both names keep resolving (criterion 64) and every link
   * and citation survives (criterion 3).
   */
  @CallSecurity(WikiControllerOnly)
  public async movePage(page: WikiPage, newSlug: string): Promise<WikiPage> {
    await this.assertMayEdit(page);
    const slug = WikiPage.normalizeName(newSlug);
    if (!slug) throw new Refusal('wiki-unnamed', {}, { message: 'a page needs a name' });
    if (slug === page.getSlug()) return page;
    await this.assertNameFree(page.getNamespace(), slug, page._id);
    const old = page.getSlug();
    page.slug = slug;
    if (old && !page.aliases.includes(old)) page.aliases.push(old);
    page.updatedBy = this.actorKey();
    await page.save();
    this.reindexSubject(page);
    return page;
  }

  /** Soft delete. Revisions are untouched; undelete clears the field. */
  @CallSecurity(WikiControllerOnly)
  public async deletePage(page: WikiPage): Promise<WikiPage> {
    await this.assertMayModerate(page.getNamespace());
    page.deletedAt = Date.now();
    page.deletedBy = this.actorKey();
    await page.save();
    this.reindexSubject(page);
    return page;
  }

  /** Undelete — clearing a field, which is the whole point of soft. */
  @CallSecurity(WikiControllerOnly)
  public async undeletePage(page: WikiPage): Promise<WikiPage> {
    await this.assertMayModerate(page.getNamespace());
    page.deletedAt = null;
    page.deletedBy = null;
    await page.save();
    this.reindexSubject(page);
    return page;
  }

  /**
   * ⚠ **Purge — the one hard exception**, and the one place "history is
   * sacred" loses.
   *
   * For content that must not exist at all (illegal material, doxxing,
   * a leaked secret), a moderator removes the page *and its revisions*.
   * Pretending otherwise does not protect the log — it just means the
   * only available remedy is somebody with database access doing it by
   * hand, unlogged.
   *
   * Moderator-only, irreversible, and **recorded as an event even
   * though its subject is gone**: a tombstone revision naming who
   * purged what, which is what keeps the act accountable.
   */
  @CallSecurity(WikiControllerOnly)
  public async purgePage(page: WikiPage): Promise<number> {
    await this.assertMayModerate(page.getNamespace());
    const pageId = page._id ?? '';
    const removed = await WikiRevision.deleteForPage(pageId);
    await page.delete();
    this.reindexSubject(page, true);
    // The tombstone. It carries no body — the body is what had to go —
    // and it is why `purge` is auditable rather than merely possible.
    const tomb = new WikiRevision();
    tomb.pageId = pageId;
    tomb.rev = 0;
    tomb.body = '';
    tomb.author = this.actorKey();
    tomb.at = Date.now();
    tomb.kind = 'edit';
    tomb.published = true;
    tomb.summary =
      `purged '${page.getHandle()}' (${removed} revisions removed)`;
    await tomb.save();
    return removed;
  }

  /** Set a per-page protection override. Moderator-only. */
  @CallSecurity(WikiControllerOnly)
  public async protectPage(
    page: WikiPage,
    level: Protection | null,
  ): Promise<WikiPage> {
    await this.assertMayModerate(page.getNamespace());
    page.protection = level;
    page.updatedBy = this.actorKey();
    await page.save();
    return page;
  }

  /** Update frontmatter (title / tags / related / subject / level). */
  @CallSecurity(WikiControllerOnly)
  public async setFrontmatter(
    page: WikiPage,
    patch: {
      title?: string;
      tags?: string[];
      related?: string[];
      subject?: WikiSubject | null;
      spoilerLevel?: 0 | 1 | 2 | 3;
    },
  ): Promise<WikiPage> {
    await this.assertMayEdit(page);
    if (patch.title !== undefined) page.title = patch.title.trim();
    if (patch.tags !== undefined) page.tags = patch.tags;
    if (patch.related !== undefined) page.related = patch.related;
    if (patch.subject !== undefined) page.subject = patch.subject;
    if (patch.spoilerLevel !== undefined) page.spoilerLevel = patch.spoilerLevel;
    page.updatedBy = this.actorKey();
    await page.save();
    this.reindexSubject(page);
    return page;
  }

  // ── Private ──

  /**
   * The acting principal's durable identity, **from the execution
   * context**. Authorship a caller can supply is authorship a caller
   * can forge, so there is no parameter to pass.
   */
  /**
   * ⭐ A wiki page is durable text others read, so a mute reaches it too
   * (moderation-go-live D19): asked of the acting person before the write.
   * A draft is the author's own until published, and the installer is
   * nobody — neither is asked. Lands at no place and no channel, so only a
   * realm-wide act covers it.
   */
  private refuseIfModerated(text: string): void {
    const actor = this.actor();
    if (actor === null || !MixinApi.isCitizen(actor)) return;
    const refused = actor.expressionRefusal({
      kind: 'speech',
      node: new ModerationNode('realm'),
      text,
      freeSlots: [],
      private: false,
    });
    if (refused) throw refused;
  }

  private actorKey(): string {
    const actor = this.actor();
    if (actor === null) return 'system';
    return actor.getIdentityPath() ?? actor.stuffId;
  }

  /** The acting principal, or null. */
  private actor(): Stuff | null {
    const raw = ExecutionContextApi.getActingAuthor();
    if (
      typeof raw === 'object' &&
      raw !== null &&
      typeof (raw as { getIdentityPath?: unknown }).getIdentityPath ===
        'function'
    ) {
      return raw as Stuff;
    }
    return null;
  }

  /**
   * ⚠ **A guest may read the wiki and may not write to it.**
   *
   * Not a protection rung — a floor beneath all of them, checked
   * before the ladder including the wizard rung, because the objection
   * is to the *identity*, not to the permission.
   *
   * Open editing works here because **undoing is cheaper than
   * reviewing**: there is no review queue, `wiki rollback` takes about
   * four seconds, and the deterrent is that an edit is attributable to
   * somebody who is still around afterwards. A guest is an anonymous
   * throwaway whose identity (`/platform/agent/Avatar/guest-<session id>`) evaporates
   * at disconnect — nobody to talk to, nobody to refuse next time,
   * and a revision log full of names that mean nothing. The whole
   * accountability model assumes a durable author, so admitting a
   * guest does not loosen the wiki, it removes the thing that makes
   * the wiki's openness safe.
   *
   * Reading is deliberately untouched. A wiki nobody can read before
   * signing up is a wiki that cannot recruit its own authors.
   */
  private actingGuest(): boolean {
    const actor = this.actor();
    if (actor === null || !PlayerApi.isAvatarStuff(actor)) return false;
    // `isAvatarStuff` reads the template-path prefix, so it can be
    // right about identity and wrong about the class (an HMR cycle, a
    // moved backing class). Asking optionally means an unrecognisable
    // principal falls through to the ladder — which then decides on
    // its own terms — rather than throwing inside a permission check.
    return (
      (actor as { getIsGuest?: () => boolean }).getIsGuest?.() === true
    );
  }

  /** Whether the current principal clears `required` in `namespace`. */
  private async satisfies(
    required: Protection,
    namespace: string,
  ): Promise<boolean> {
    const actor = this.actor();
    if (actor === null) return false;
    // Before every rung — see `actingGuest`.
    if (this.actingGuest()) return false;
    // ⛔ No wizard rung (wizard-axis D6): the axis is authoring
    // TypeScript and confers no content authority. Title decides.
    if (required === 'anyone') {
      // The open floor: any signed-in player. Not a group, because
      // there is no "all players" group and a parcel has one owner.
      return PlayerApi.isAvatarStuff(actor);
    }
    const zone = await this.zoneFor(namespace);
    if (zone === null) return false;
    // `FolderZone` reaches `Stuff` through a mixin chain, so TS needs
    // the widening told to it — the established mixin-host idiom, not a
    // type escape: `AccessApi` wants the zone AS a resource.
    const zoneStuff = zone as unknown as Stuff;
    if (required === 'moderators') {
      return AccessApi.canMutateZone(actor, zoneStuff);
    }
    return AccessApi.can(actor, 'edit', zoneStuff);
  }

  private async assertMayEdit(page: WikiPage): Promise<void> {
    const refusal = await this.refusalToEdit(page);
    if (refusal !== null) throw new Refusal('wiki-may-not-edit', { why: refusal }, { message: refusal });
  }

  private async assertMayEditNamespace(namespace: string): Promise<void> {
    const refusal = await this.refusalToCreate(namespace);
    if (refusal !== null) throw new Refusal('wiki-may-not-edit', { why: refusal }, { message: refusal });
  }

  private async assertMayModerate(namespace: string): Promise<void> {
    if (await this.mayModerate(namespace)) return;
    if (this.actingGuest()) throw new Refusal('wiki-guest', {}, { message: GUEST_REFUSAL });
    throw new Refusal(
      'wiki-moderators-only',
      { namespace },
      { message: `only moderators of '${namespace}' may do that` },
    );
  }

  /**
   * Refuse a name another page holds, naming the holder. Slugs and
   * aliases share one name space, so both are checked.
   */
  private async assertNameFree(
    namespace: string,
    name: string,
    exceptId?: string,
  ): Promise<void> {
    const hit = await this.resolve(`${namespace}:${name}`, {
      includeDeleted: true,
    });
    if (!hit) return;
    if (exceptId && hit.page._id === exceptId) return;
    throw new Refusal(
      'wiki-name-held',
      {
        name,
        holder: hit.page.getTitle(),
        handle: hit.page.getHandle(),
        how: hit.viaAlias ? 'as an alias' : 'as its name',
      },
      {
        message:
          `'${name}' is held by '${hit.page.getTitle()}' (${hit.page.getHandle()})` +
          (hit.viaAlias ? ' as an alias' : ''),
      },
    );
  }

  /**
   * Append one revision. `draftBody` overrides the page's body for an
   * unpublished revision — the proposed text lives on the row while the
   * page keeps serving what it served.
   */
  private async appendRevision(
    page: WikiPage,
    kind: RevisionKind,
    summary: string,
    published: boolean,
    restoredFrom: number | null,
    draftBody?: string,
    author?: string,
  ): Promise<WikiRevision> {
    const rev = new WikiRevision();
    rev.pageId = page._id ?? '';
    rev.rev = page.getRev();
    rev.body = draftBody ?? page.getBody();
    rev.author = author ?? this.actorKey();
    rev.at = Date.now();
    rev.summary = summary;
    rev.kind = kind;
    rev.published = published;
    rev.restoredFrom = restoredFrom;
    await rev.save();
    return rev;
  }
}

/** A template-subject index that would not load stays cold (the chip shows no link) — said, never swallowed. */
function reportColdIndex(err: unknown): void {
  console.error('wiki: the template-subject index could not be read', err);
}

/**
 * A page's entry in the subject index, or `null` when it is not one: a
 * template page under its path, a mixin page under `mixin:<Name>`.
 */
function indexEntryOf(page: WikiPage): { path: string; value: { id: string; ref: string } } | null {
  const subject = page.getSubject();
  if (page.isDeleted() || subject === null) return null;
  const value = { id: page._id ?? '', ref: shortRefOf(page) };
  if (subject.kind === 'template' && subject.ref) return { path: subject.ref, value };
  if (subject.kind === 'mixin' && subject.ref) {
    const name = subject.ref.endsWith('Mixin') ? subject.ref : `${subject.ref}Mixin`;
    return { path: mixinKey(name), value };
  }
  return null;
}

/** The subject index's key for a mixin page — never a template path, which starts `/`. */
function mixinKey(name: string): string {
  return `mixin:${name}`;
}

/** The shortest reference `wiki <ref>` opens a page by: its slug in `main`, else its handle. */
function shortRefOf(page: WikiPage): string {
  return page.getNamespace() === DEFAULT_NAMESPACE ? page.getSlug() : page.getHandle();
}

/**
 * A rendered body's links as the public site reads them (cms D17): a page
 * link (`mudcmd:wiki <ref>`) becomes the page's address on the site, and a
 * reference link (`mudcmd:help <id>`) the reference site's page for it when
 * the reference has one. Every other link is left as it is, and
 * `Mml.toHtml` turns it into its words.
 */
function publicLinks(nodes: readonly MmlNode[]): MmlNode[] {
  return nodes.map((node) => {
    if (node.kind === 'text') return node;
    const children = publicLinks(node.children);
    if (node.tag !== 'link') return { ...node, children };
    const href = publicHref(node.attrs.href ?? '');
    return { ...node, attrs: href === null ? {} : { href }, children };
  });
}

/** One link's public address — see {@link publicLinks}. Null drops the link to its words. */
function publicHref(href: string): string | null {
  const wiki = /^mudcmd:wiki (\S+)$/.exec(href);
  if (wiki) {
    const [ref, anchor] = wiki[1]!.split('#', 2) as [string, string | undefined];
    const { namespace, name } = WikiPage.parseRef(ref, DEFAULT_NAMESPACE);
    if (!namespace || !name) return null;
    return `${WikiPage.zonePathFor(namespace)}/${name}${anchor ? `#${anchor}` : ''}`;
  }
  const help = /^mudcmd:help (\S+)$/.exec(href);
  if (help) return HelpApi.referenceUrl(help[1]!);
  return href.startsWith('mudcmd:') ? null : href;
}

/**
 * The body without an opening `h1` that only repeats the title — the
 * public frame states the title once, as its own heading.
 */
function withoutTitleHeading(nodes: MmlNode[], title: string): MmlNode[] {
  const first = nodes.findIndex((n) => n.kind !== 'text' || n.text.trim() !== '');
  const head = nodes[first];
  if (head?.kind !== 'tag' || head.tag !== 'h1') return nodes;
  if (plainText(head.children).trim() !== title.trim()) return nodes;
  const rest = nodes.slice(first + 1);
  const lead = rest[0];
  if (lead?.kind === 'text') rest[0] = { kind: 'text', text: lead.text.trimStart() };
  return rest;
}

/** The words of a node list, headings left out (a lead is prose, not a title). */
function plainText(nodes: readonly MmlNode[]): string {
  return nodes
    .map((n) => (n.kind === 'text' ? n.text : /^h[1-3]$/.test(n.tag) ? ' ' : plainText(n.children)))
    .join('');
}

/** The first sentence of `text`, whitespace collapsed. */
function firstSentence(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  const end = /[.!?](?=\s|$)/.exec(flat);
  return end ? flat.slice(0, end.index + 1) : flat;
}

/**
 * ⭐ A person the writer knows, named in full (forums W12): a player known
 * by their own given name is named by their full name (`PlayerApi
 * .nameInFullOf`, given name and surname); anyone known by another word keeps it.
 */
async function fullNameKnown(c: { who: string; name: string }): Promise<string> {
  if (!PlayerApi.isAvatarIdentityPath(c.who)) return c.name;
  const full = await PlayerApi.nameInFullOf(c.who.slice(c.who.lastIndexOf('/') + 1));
  return full !== null && (full === c.name || full.split(/\s+/)[0] === c.name) ? full : c.name;
}

/**
 * A channel `writer` and the person at `who` are both tuned into, worded
 * for a sentence (`the Floor`, `Help`) — what tells two people of one name
 * apart in an ambiguous `@name`. Asked of the stored subscriptions of the
 * writer and of the person if they are loaded; null when none is shared.
 * ⭐ Each shared path is read by its key and asked once whether the writer
 * reads it — never every subject the writer reads.
 */
async function sharedChannelOf(writer: Stuff, who: string): Promise<string | null> {
  if (!MixinApi.isSubjectSubscriber(writer)) return null;
  const them = StuffApi.findByIdentityPath(who).find((s) => MixinApi.isSubjectSubscriber(s)) ?? null;
  if (them === null || !MixinApi.isSubjectSubscriber(them)) return null;
  const shared = writer
    .subscribedSubjectPaths()
    .filter((p) => writer.getSubjectSubscription(p)?.followed === true && them.getSubjectSubscription(p)?.followed === true)
    .sort();
  for (const path of shared) {
    const named = await SubjectApi.resolve(writer, path);
    if (!named.ok || !named.subject.hasChat()) continue;
    return named.subject.getTitle().replace(/^The /, 'the ');
  }
  return null;
}

/**
 * ⭐ The board (or law) at `path` when `writer` (who is acting) reads it AND
 * everyone does (see {@link WikiRegistry.lookupReference}'s privacy rule) —
 * one subject read by its path, its readers asked once.
 */
async function publicBoardAt(writer: Stuff | null, path: string): Promise<Subject | null> {
  if (writer === null) return null;
  // The path names it; `resolve` asks the writer's read of that one subject.
  const named = await SubjectApi.resolve(writer, path);
  if (!named.ok || named.subject.boardOrganizer() === null) return null;
  return (await SubjectApi.readersWord(path)) === 'public' ? named.subject : null;
}

/**
 * ⭐ The public boards a typed name can name — found by the words on each
 * subject's card (its leaf; its title, with and without *the*), each read
 * by its path and asked its readers once. `subjectsNamed` then ranks the
 * few it found by the one rule's phrase tier, exactly as before.
 */
async function publicBoardsNamed(writer: Stuff | null, typed: string): Promise<Subject[]> {
  const bare = nameWords(GrammarApi.withoutArticle(typed));
  const words = new Set([typed.trim().toLowerCase(), GrammarApi.withoutArticle(typed).trim().toLowerCase(), bare, bare.replace(/ /g, '-')]);
  const paths = new Set<string>();
  for (const word of words) {
    if (word === '') continue;
    for (const doc of await DocumentApi.findByKey('subject', 'word', { eq: word })) paths.add(doc.getPath());
  }
  const out: Subject[] = [];
  for (const path of [...paths].sort()) {
    const subject = await publicBoardAt(writer, path);
    if (subject !== null) out.push(subject);
  }
  return out;
}
