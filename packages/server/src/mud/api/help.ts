/**
 * HelpApi — the single read chokepoint over the boot-warmed help index.
 *
 * The in-game **rulebook** surface: the `help` verb controller and the
 * REST help routes both read through this facade, never the catalogue
 * directly. Help is transparency-by-default, so the catalogue's reads are
 * ungated (the `RecipeCatalogue` precedent); the only
 * gate is the **capability filter**, and it lives once, here.
 *
 * Thin forwarding shell: the warmed index lives in the {@link
 * HelpCatalogue} singleton at `/platform/idea/catalogue/HelpCatalogue`, resolved synchronously
 * via `StuffApi.findByTemplatePath`. Before the catalogue warms (or in a
 * harness without boot) every read returns an empty result.
 *
 * The capability filter is a **no-op pass at the anonymous floor** this
 * cycle — nothing is withheld — but it runs on every read and is shaped so
 * a real ceiling (the spoiler slate) drops in as a one-place change. The
 * viewer shape stays server-internal; it is not yet a wire DTO.
 */

import type { ApiNeed } from './security';
import type {
  HelpKind,
  HelpTopic,
  HelpIndexEntry,
  HelpIndexResult,
  HelpKindListResult,
  HelpSearchResult,
} from "@saxonberg/types";
import { StuffApi } from "./stuff";
import { TemplatePaths } from "../lib/paths";
import type HelpCatalogue from "../platform/idea/catalogue/HelpCatalogue";
import { SecurityApi } from './security';
import { CallSecurity } from "../lib/security/decorators";
import { SecurityPolicies } from "../lib/security/SecurityPolicies";

/**
 * The viewer's capability tier. `anonymous` is the floor — sees
 * everything this cycle. The spoiler slate owns the richer shape; the
 * filter logic below is already written against the tier so the ceiling
 * is a one-place flip.
 */
export type HelpViewer = { tier: "anonymous" };

const FLOOR: HelpViewer = { tier: "anonymous" };

/**
 * Whether a viewer may see spoiler-flagged topics. Floor (anonymous) →
 * yes (nothing is a spoiler yet). A future non-floor tier → no.
 */
function viewerCanSeeSpoilers(viewer: HelpViewer): boolean {
  return viewer.tier === "anonymous";
}

/** The warmed HelpCatalogue singleton, or `null` before it warms. */
function catalogue(): HelpCatalogue | null {
  return (
    (StuffApi.findByTemplatePath(
      TemplatePaths.helpCatalogue
    ) as HelpCatalogue | null) ?? null
  );
}

export class HelpApi {
  /**
   * ⭐ What this Api's reads stand on — stood ONCE at boot with every Api's
   * needs (`AppBootstrap`, load-on-use W10), so no caller ever readies it.
   */
  static readonly needs: readonly ApiNeed[] = [TemplatePaths.helpCatalogue];

  /** Light index slice + the category descriptors. */
  static index(viewer: HelpViewer = FLOOR): HelpIndexResult {
    const cat = catalogue();
    if (!cat) return { entries: [], categories: [] };
    const entries = HelpApi.applyFilter(
      cat.indexSlice(),
      (e) => cat.getTopic(e.id)?.spoiler ?? false,
      viewer
    );
    return { entries, categories: cat.categories() };
  }

  /** Every topic of one kind (category drill-in). */
  static listKind(
    kind: HelpKind,
    viewer: HelpViewer = FLOOR
  ): HelpKindListResult {
    const cat = catalogue();
    if (!cat) return { kind, topics: [] };
    const topics = HelpApi.applyFilter(
      cat.listByKind(kind),
      (e) => cat.getTopic(e.id)?.spoiler ?? false,
      viewer
    );
    return { kind, topics };
  }

  /** The verb categories with counts — bare `help` (D24). */
  static commandCategories(): { category: string; count: number }[] {
    return catalogue()?.commandCategories() ?? [];
  }

  /**
   * The verbs of one category (`help <category>`), or `null` when no verb
   * is in a category of that name.
   */
  static commandCategory(
    category: string,
    viewer: HelpViewer = FLOOR,
  ): HelpIndexEntry[] | null {
    const cat = catalogue();
    if (!cat) return null;
    const entries = cat.listCommandCategory(category.toLowerCase());
    if (entries.length === 0) return null;
    return HelpApi.applyFilter(
      entries,
      (e) => cat.getTopic(e.id)?.spoiler ?? false,
      viewer,
    );
  }

  /** A single full topic by id (body + relations), or `null`. */
  static fullTopic(id: string, viewer: HelpViewer = FLOOR): HelpTopic | null {
    const cat = catalogue();
    if (!cat) return null;
    const topic = cat.getTopic(id);
    return HelpApi.applyFilter(
      topic ? [topic] : [],
      (t) => t.spoiler,
      viewer
    )[0] ?? null;
  }

  /** Search by query, results grouped by kind. */
  static search(q: string, viewer: HelpViewer = FLOOR): HelpSearchResult {
    const cat = catalogue();
    if (!cat) return { query: q, groups: [] };
    const groups = cat.search(q).map((g) => ({
      kind: g.kind,
      hits: HelpApi.applyFilter(
        g.hits,
        (e) => cat.getTopic(e.id)?.spoiler ?? false,
        viewer
      ),
    }));
    return { query: q, groups: groups.filter((g) => g.hits.length > 0) };
  }

  /** Client-local typeahead candidates. */
  static typeahead(q: string, viewer: HelpViewer = FLOOR): HelpIndexEntry[] {
    const cat = catalogue();
    if (!cat) return [];
    return HelpApi.applyFilter(
      cat.typeaheadMatch(q),
      (e) => cat.getTopic(e.id)?.spoiler ?? false,
      viewer
    );
  }

  /** Resolve a command topic by verb (or alias), or `null`. */
  static commandTopic(
    verb: string,
    viewer: HelpViewer = FLOOR
  ): HelpTopic | null {
    const cat = catalogue();
    if (!cat) return null;
    const topic = cat.findCommandTopic(verb);
    return HelpApi.applyFilter(
      topic ? [topic] : [],
      (t) => t.spoiler,
      viewer
    )[0] ?? null;
  }

  /** Resolve a collection topic by name (`bank_ledger`), or `null`. */
  static collectionTopic(
    name: string,
    viewer: HelpViewer = FLOOR
  ): HelpTopic | null {
    const cat = catalogue();
    if (!cat) return null;
    const topic = cat.findCollectionTopic(name);
    return HelpApi.applyFilter(
      topic ? [topic] : [],
      (t) => t.spoiler,
      viewer
    )[0] ?? null;
  }

  /** Resolve a concept topic by its authored key (`extraction`), or `null`. */
  static conceptTopic(
    key: string,
    viewer: HelpViewer = FLOOR
  ): HelpTopic | null {
    const cat = catalogue();
    if (!cat) return null;
    const topic = cat.findConceptTopic(key);
    return HelpApi.applyFilter(
      topic ? [topic] : [],
      (t) => t.spoiler,
      viewer
    )[0] ?? null;
  }

  /** Resolve an api/mixin/type topic by id / `Type.member` / bare name. */
  static apiTopic(
    target: string,
    viewer: HelpViewer = FLOOR
  ): HelpTopic | null {
    const cat = catalogue();
    if (!cat) return null;
    const topic = cat.findApiTopic(target);
    return HelpApi.applyFilter(
      topic ? [topic] : [],
      (t) => t.spoiler,
      viewer
    )[0] ?? null;
  }

  /**
   * ⭐ What `help <word>` means, in one place (tooltips D7): a verb, then a
   * concept, a collection, the engine surface, and a law — the order a player
   * means by a bare word. The `help` verb and a tooltip's glossary term
   * both resolve through here, so a term's tooltip and the page `help`
   * shows can never be two different topics. A verb CATEGORY is not a
   * topic and stays the verb's own fallthrough. An exact topic id
   * (`mixin.Tangible`) also resolves, so a link that names one works.
   *
   * @nothing no topic answers that word — the tooltip says so; nothing refused.
   */
  static resolveTopic(word: string, viewer: HelpViewer = FLOOR): HelpTopic | null {
    const w = word.trim();
    if (!w) return null;
    return (
      HelpApi.commandTopic(w, viewer) ??
      HelpApi.conceptTopic(w, viewer) ??
      HelpApi.collectionTopic(w, viewer) ??
      HelpApi.apiTopic(w, viewer) ??
      // ⭐ The law rung (cms D21, ruling 15): a law of the Compact by its
      // citation key (`access-act`). LAST of the named rungs, so a law never
      // takes a word from anything asked before it — `draft` stays the
      // ranching verb, and `law.draft` is the law (the exact-id rung).
      HelpApi.applyFilter(
        [catalogue()?.findLawTopic(w)].filter((t): t is HelpTopic => t != null),
        (t) => t.spoiler,
        viewer,
      )[0] ??
      HelpApi.fullTopic(w, viewer)
    );
  }

  /**
   * ⭐ The **Full reference ↗** address of a topic (cms D11) — the site's base
   * and the topic's page — or null when the reference names no site (a
   * local world) or has no page for it. Its one caller is the wiki registry,
   * writing a mixin page's tail; the address is public, and the gate is
   * narrow because nothing else needs it.
   */
  @CallSecurity(SecurityPolicies.FromTemplate("/platform/idea/registry/WikiRegistry"))
  static referenceUrl(id: string): string | null {
    return catalogue()?.referenceUrl(id) ?? null;
  }

  /**
   * ⭐ Re-read the reference (cms W3): re-run the catalogue's projectors
   * over the `author-surface.json` on disk and the live command roster.
   * The box's follower calls it after it fetched a newer reference; a world
   * with no catalogue stood does nothing. Gated to the follower's root —
   * the `update` system, as `HotReloadApi.reloadSet` is.
   */
  @CallSecurity(SecurityPolicies.SystemRootOf("update"))
  static async reproject(): Promise<void> {
    await catalogue()?.reproject();
  }

  /**
   * The single capability chokepoint. Every list/single read routes
   * through here. At the anonymous floor it is an **identity pass**
   * (nothing withheld); a real ceiling drops spoiler-flagged items.
   */
  private static applyFilter<T>(
    items: T[],
    spoilerOf: (item: T) => boolean,
    viewer: HelpViewer
  ): T[] {
    if (viewerCanSeeSpoilers(viewer)) return items; // floor: no-op pass
    return items.filter((it) => !spoilerOf(it));
  }
}

SecurityApi.decorateApiClass(HelpApi);
