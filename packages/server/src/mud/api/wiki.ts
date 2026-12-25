/**
 * WikiApi — the wiki's one door for code outside the `wiki` verb.
 *
 * ⭐ Its readers: a tooltip's glossary term (tooltips D4), the composers
 * panel (cms W5), the public page (cms D17), the
 * creature card's chip, which asks which page is about a node of the
 * living tree (species D18, G14), and the CMS's document tree, which lists
 * and reads pages by path, read-only (paths D14, G8). Everything else about the wiki — reading,
 * editing, history, moderation — is the `wiki` verb, whose controllers
 * reach the registry directly. This exists because the backend may only
 * call an Api, and the excerpt must go through the wiki's own reveal gate
 * rather than a second reader beside it.
 *
 * ⚠ It takes no reader. The reader is the ACTING character, derived by the
 * renderer from the execution context exactly as `wiki <page>` derives it —
 * so the capability ceiling and the appetite are the verb's, and a caller
 * cannot ask on somebody else's behalf.
 *
 * See [wiki.md](../../../../docs/subsystems/wiki.md).
 */

import type { MentionCandidate, ReferenceCandidate, TooltipDoc } from '@saxonberg/types';
import { SecurityApi, type ApiNeed } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import { StuffApi } from './stuff';
import { ExecutionContextApi } from './execution-context';
import { TemplatePaths } from '../lib/paths';
import type WikiRegistry from '../platform/idea/registry/WikiRegistry';
import type { Composers, PublicWikiPage } from '../platform/idea/registry/WikiRegistry';
import { Mixins } from '../lib/mixin';
import type {
  MentionPick,
  RenderResult,
  StampAnswer,
  StampPolicy,
  StampRefused,
  StampOptions,
  StampedRenderOptions,
} from '../lib/wiki/render';

export type { PublicWikiPage };

/**
 * ⭐ Who stamps a body at write (forums D4): the surfaces that own a
 * policy-bearing write — a forum post, a subject's chat line, a dm, a
 * press release.
 */
const StampCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/api/ForumsLogic#ForumsLogic'),
  // A press release's body (forums W9): stamped at publish and at edit.
  SecurityPolicies.FromModule('/platform/idea/api/PressLogic#PressLogic'),
  // A bill's provision lines (owner, after W8/W9): links and mentions only, stamped at filing.
  SecurityPolicies.FromModule('/platform/idea/api/FloorLogic#FloorLogic'),
  SecurityPolicies.FromModule('/platform/idea/catalogue/ChannelCatalogue'),
  SecurityPolicies.FromMixin(Mixins.Comms),
);

/**
 * Who renders a stamped body for its reader: the forum's live read and its
 * CLI read, and a press release's rows (a release that carries an embed —
 * owner, after W8/W9).
 */
const StampedReaders = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/registry/ForumSubscriptionRegistry'),
  SecurityPolicies.FromModule('/platform/idea/api/ForumsLogic#ForumsLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/PressLogic#PressLogic'),
);

/** A stamped body that places an embed whose answer depends on its reader (owner, after W8/W9). */
const READER_EMBED = /<(?:law|poll|help)\b/;

export class WikiApi {
  /**
   * ⭐ What this Api's reads stand on — stood ONCE at boot with every Api's
   * needs, so no caller ever readies it.
   */
  static readonly needs: readonly ApiNeed[] = [TemplatePaths.wikiRegistry];

  /**
   * A page's opening section as a tooltip document, rendered for the
   * acting reader through the wiki's own gate — or `null`, one answer for
   * *no such page* and *nothing you may read*.
   */
  static async excerpt(ref: string): Promise<TooltipDoc | null> {
    const registry = await StuffApi.singleton<WikiRegistry>(TemplatePaths.wikiRegistry);
    return registry.excerptFor(ref);
  }

  /**
   * ⭐ The CMS's listing of the wiki by path (paths D14, G8): at `/wiki`
   * the namespaces (as folder paths), at `/wiki/<ns>` its pages (as page
   * paths); `null` for any other path.
   */
  static async listingAt(path: string): Promise<{ folders: string[]; pages: string[] } | null> {
    const registry = await StuffApi.singleton<WikiRegistry>(TemplatePaths.wikiRegistry);
    return registry.listingAt(path);
  }

  /**
   * The source of the page at `/wiki/<ns>/<slug>` as the acting reader
   * may see it, its revision, and the reference `wiki <ref>` opens it by
   * (its slug in `main`, else `ns:slug`) — or `null` when no page answers
   * there.
   */
  static async sourceAt(path: string): Promise<{ body: string; rev: number; ref: string } | null> {
    const registry = await StuffApi.singleton<WikiRegistry>(TemplatePaths.wikiRegistry);
    return registry.sourceAt(path);
  }

  /**
   * ⭐ **Stamp** a body a person typed, at write (forums D4): parse it
   * under its surface's policy (`rich` = the article dialect, `spoiler` =
   * the chat dialect) and return the MML to store. The writer is derived;
   * the stamp never notifies.
   */
  @CallSecurity(StampCallers)
  static async stamp(source: string, opts: StampOptions): Promise<StampAnswer> {
    const registry = await StuffApi.singleton<WikiRegistry>(TemplatePaths.wikiRegistry);
    return registry.stamp(source, opts);
  }

  /**
   * ⭐ Render a **stamped** body for its reader, at read (forums D4): the
   * policy's embeds resolved, spoilers over the reader's ceiling deleted,
   * those over their appetite folded. The reader is `opts.reader` when a
   * push names its viewer, else the acting author.
   */
  @CallSecurity(StampedReaders)
  static async renderStamped(body: string, opts: StampedRenderOptions): Promise<RenderResult> {
    const registry = await StuffApi.singleton<WikiRegistry>(TemplatePaths.wikiRegistry);
    // ⭐ An embed (a law, a poll, a help topic) is answered by its TARGET's
    // own read rule — a law by the document store, a poll by the vote
    // substrate — and those rules read whoever is acting. A push renders
    // for a viewer who is not (`opts.reader`), so the render runs as them:
    // the embed shows them what they may read and *not available to you*
    // otherwise, never what the writer who woke the push may read. The
    // component itself never learns who reads (criterion 54).
    const reader = opts.reader;
    if (reader === undefined || reader === ExecutionContextApi.getActingAuthor() || !READER_EMBED.test(body)) {
      return registry.renderStamped(body, opts);
    }
    return ExecutionContextApi.runRoot(WikiApi, 'wiki.renderStamped', () => registry.renderStamped(body, opts), {
      acting: { actor: reader },
    });
  }

  /**
   * ⭐ **Preview** a body as a reader will see it (forums D23): stamped and
   * rendered by the same two functions a post takes, for the acting writer
   * as its reader — nothing stored, nobody told. The stamp's refusal
   * (`Which Re?`) comes back as the refusal. The network boundary alone:
   * the composer's `preview-render` request, for the socket's own body.
   */
  @CallSecurity(SecurityPolicies.NetworkBoundary)
  static async preview(
    source: string,
    policy: StampPolicy,
    picks: readonly MentionPick[] = [],
  ): Promise<{ ok: true; render: RenderResult } | StampRefused> {
    const registry = await StuffApi.singleton<WikiRegistry>(TemplatePaths.wikiRegistry);
    const stamped = await registry.stamp(source, { policy, picks });
    if (!stamped.ok) return stamped;
    return { ok: true, render: await registry.renderStamped(stamped.body, { policy }) };
  }

  /**
   * ⭐ The composer's `@` and `[[` lists (forums W6) for the acting writer —
   * from the resolvers the stamp runs, so a candidate is always something
   * the stamp accepts. The network boundary alone (`compose-suggest`).
   */
  @CallSecurity(SecurityPolicies.NetworkBoundary)
  static async composeChoices(
    kind: 'mention' | 'reference',
    word: string,
  ): Promise<{ mentions: MentionCandidate[]; references: ReferenceCandidate[] }> {
    const registry = await StuffApi.singleton<WikiRegistry>(TemplatePaths.wikiRegistry);
    return registry.composeChoices(kind, word);
  }

  /**
   * The reference `wiki <ref>` opens the canonical article about the
   * template at `path` by (*troll*), or `null` when none is written.
   * Synchronous — a projection asks it — so it answers from the index the
   * registry keeps; nothing is read here.
   */
  static pageAbout(path: string): string | null {
    const registry = StuffApi.findByTemplatePath<WikiRegistry>(TemplatePaths.wikiRegistry);
    return registry ? registry.templatePageRef(path) : null;
  }

  /**
   * ⭐ The page at `path` (`/wiki/main/lambret`) as the public site shows
   * it (cms D17) — rendered for nobody, at the guest floor, every fragment
   * above level 0 deleted before it leaves — or null when no page answers
   * there. Asked by the public route alone, from its own root, with nobody
   * acting.
   */
  @CallSecurity(SecurityPolicies.NetworkBoundary)
  static async publicPage(path: string): Promise<PublicWikiPage | null> {
    const registry = await StuffApi.singleton<WikiRegistry>(TemplatePaths.wikiRegistry);
    return registry.publicPageAt(path);
  }

  /**
   * ⭐ The reference `wiki <ref>` opens a mixin's page by (cms D13) — the
   * page written about it, else its stub (`container`) — or null when
   * `name` (`Container` or `ContainerMixin`) is no mixin's. Synchronous, from
   * the registry's subject index. Every page handle is public, so the
   * answer reveals nothing a guest cannot list (D23).
   */
  @CallSecurity(SecurityPolicies.Public)
  static pageForMixin(name: string): string | null {
    const registry = StuffApi.findByTemplatePath<WikiRegistry>(TemplatePaths.wikiRegistry);
    return registry ? registry.mixinPageRef(name) : null;
  }

  /**
   * ⭐ What in this world composes every one of `mixinNames` (cms W5) — the
   * composers panel's answer: how many rows compose them all (exact, a
   * count names nobody), the row count per class, (for one mixin) its own
   * fields, and — when the count is at most `listUpTo` — the rows the
   * READER may read by the content read rule (cms /finalize): a public
   * page lists only rows on the open floor, and a private `/home/<id>/…`
   * row is named to its owner alone. The reader is derived, never passed.
   * Asked by the `<composition>` component alone, which runs only inside
   * the renderer's frame — so the renderer is the one caller admitted.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/WikiRenderer'))
  static async composersOf(mixinNames: readonly string[], listUpTo: number): Promise<Composers> {
    const registry = await StuffApi.singleton<WikiRegistry>(TemplatePaths.wikiRegistry);
    return registry.composersOf(mixinNames, listUpTo);
  }

  /**
   * A row was written or deleted: the composers index is marked stale, and
   * a later panel rebuilds it — at most once a minute (cms W5, /finalize). Asked by the content chokepoint alone.
   * Only a resident registry is told — nothing to drop before it stands.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/hooks/DomainHook'))
  static forgetComposers(): void {
    StuffApi.findByTemplatePath<WikiRegistry>(TemplatePaths.wikiRegistry)?.forgetComposers();
  }
}

SecurityApi.decorateApiClass(WikiApi);
