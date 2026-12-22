/**
 * HelpControllerBase — what the `help` forms share (controller-liquidity
 * W7a, D13: one controller per subcommand over a base per noun; a bare
 * form that reads is its own controller): the in-game rulebook surface,
 * rendered off the boot-warmed help index through {@link HelpApi}.
 *
 *   - bare `help`            → landing: the running build's version line,
 *                              the verb categories + counts, then the rest
 *                              of the rulebook's kinds
 *   - `help <verb>`          → that command's topic (bare fallthrough)
 *   - `help <category>`      → the verbs of that category (D24)
 *   - `help <collection>`    → how the world stores that thing, and why
 *     (all four: `HelpTopicController`)
 *   - `help verb [name]`     → legacy verb form (still works) —
 *                              `HelpVerbController`
 *   - `help api [target]`    → api/mixin/type topic (real signature +
 *                              summary) — `HelpApiController`
 *   - `help search <q>`      → search, results grouped by kind —
 *                              `HelpSearchController`
 *
 * Every form reads through the index. Topic bodies arrive as valid MML
 * (the catalogue escapes them at assembly) and pass through verbatim; the
 * controllers' own chrome (landings, search lists, errors) is plain text,
 * escaped via `Mml.compose`. Emitted on the `shell.result` topic. The
 * base holds the landing, the topic render and the shell words.
 */

import { CommandController } from "../../../../../lib/command/CommandController";
import type { CommandContext, CommandModel } from "../../../../../api/command";
import { MessageApi } from "../../../../../api/message";
import { CardApi } from "../../../../../api/card";
import { Mml } from "../../../../../api/mml";
import { HelpApi } from "../../../../../api/help";
import { AppApi } from "../../../../../api/app";
import { WikiApi } from "../../../../../api/wiki";
import { StuffApi } from "../../../../../api/stuff";
import { ExecutionContextApi } from "../../../../../api/execution-context";
import { TemplatePaths } from "../../../../../lib/paths";
import type WikiRegistry from "../../../registry/WikiRegistry";
import { PAGE_TOPIC as WIKI_PAGE_TOPIC } from "../wiki/WikiControllerBase";
import type { HelpTopic, HelpIndexResult } from "@saxonberg/types";

export interface HelpModel extends CommandModel {
  subcommand?: string;
  topic?: string;
  name?: string;
  target?: string;
  query?: string;
}

export abstract class HelpControllerBase extends CommandController<HelpModel> {
  /** The landing/index view — categories + counts + a hint line. */
  protected static showLanding(context: CommandContext): void {
    const index: HelpIndexResult = HelpApi.index();
    if (index.categories.length === 0) {
      HelpControllerBase.tellText(context, "\nNo help topics available.\n");
      return;
    }
    // ⭐ The first line is the running build (live-ops): the same line the
    // status bar, the pull-down and the front page show — absent when there
    // is no build to name.
    const version = AppApi.version().label();
    const lines: string[] = [
      "",
      ...(version ? [version] : []),
      "Help — the rulebook for how the world works.",
      "",
    ];
    const verbs = HelpApi.commandCategories();
    if (verbs.length > 0) {
      lines.push("Verbs, by category:");
      for (const { category, count } of verbs) {
        lines.push(`  ${category.padEnd(12)} ${count}`);
      }
      lines.push("");
    }
    for (const cat of index.categories) {
      lines.push(`  ${cat.title.padEnd(12)} ${cat.count}`);
    }
    lines.push("");
    lines.push('Type "help <category>" to list its verbs, "help <verb>" for a command,');
    lines.push('"help api <Type>" for the engine surface, "help <collection>" for how');
    lines.push('the world stores something, or "help search <word>".');
    lines.push("");
    HelpControllerBase.tellText(context, lines.join("\n"));
  }

  /**
   * Show a topic in the reading card — or, for a mixin's topic, hand the
   * read to the wiki (cms D13, D16): `help mixin.Container` reads as the
   * Container page, the same card `wiki container` touches. Which page is
   * about the mixin is the wiki's answer ({@link WikiApi.pageForMixin}),
   * never this controller's.
   */
  protected static async renderTopic(topic: HelpTopic, context: CommandContext): Promise<void> {
    const page =
      topic.kind === "mixin" ? WikiApi.pageForMixin(topic.id.replace(/^mixin\./, "")) : null;
    if (page !== null && (await HelpControllerBase.readWikiPage(page, context))) return;
    HelpControllerBase.showTopic(topic, context);
  }

  /**
   * ⭐ The hand-off: the wiki's ONE read ({@link WikiRegistry.readingOf} —
   * the same `wiki <page>` makes), rendered and gated for this reader, shown
   * as the wiki verb shows it: the frame, the card, the carded prose.
   * False when no page answers (the topic is shown instead).
   */
  private static async readWikiPage(ref: string, context: CommandContext): Promise<boolean> {
    const registry = await StuffApi.singleton<WikiRegistry>(TemplatePaths.wikiRegistry);
    const reading = await registry.readingOf(ref);
    if (!reading) return false;
    const { page, frame, header } = reading;
    // ⭐ A page read is written content touched (standing plan D7); a stub
    // is nobody's writing.
    if (!page.isStub()) ExecutionContextApi.notePresence("text", page.getPath());
    MessageApi.scene(context.commandGiver).topic(WIKI_PAGE_TOPIC).toSelf(Mml.fromMarkup(""), frame).send();
    const opened = HelpControllerBase.openReadingCard(context, {
      payload: { kind: "wikiPage", page: frame },
      title: frame.title,
    });
    HelpControllerBase.tell(context, Mml.fromMarkup(`\n${Mml.escape(header)}\n\n${frame.body}\n`), opened);
    return true;
  }

  /** Render a topic's MML body + its navigable relation links. */
  private static showTopic(topic: HelpTopic, context: CommandContext): void {
    // The body is already valid MML (escaped by the catalogue) — pass it
    // through verbatim; the "See also" chrome is plain text and is escaped
    // by `compose`.
    const body = Mml.fromMarkup(topic.body);
    let composed: Mml;
    if (topic.relations.length === 0) {
      composed = Mml.compose`\n${body}\n`;
    } else {
      const seeAlso: string[] = ["", "See also:"];
      for (const rel of topic.relations) {
        seeAlso.push(`  ${rel.kind}: ${rel.targetTitle}`);
      }
      composed = Mml.compose`\n${body}\n${seeAlso.join("\n")}\n`;
    }
    // Card first — `carded` must be a fact, not a promise. See
    // `MessageFrame.meta.carded`.
    const opened = HelpControllerBase.openReadingCard(context, {
      payload: { kind: "helpTopic", topic },
      prose: composed,
      // ⭐ Named by the TOPIC.
      title: topic.title,
    });
    HelpControllerBase.tell(context, composed, opened);
    /*
     * ⭐ The card carries **the topic this read already resolved**, and
     * the prose it just emitted.
     */
  }

  /**
   * ⭐ The one reading card (cms D16), keyed `wiki`: whatever `help` shows —
   * a mixin's wiki page or a topic — replaces what the card showed, in
   * place. The one open site for both reads.
   */
  private static openReadingCard(
    context: CommandContext,
    opts: Omit<Parameters<typeof CardApi.open>[2] & object, "key">,
  ): string | null {
    return CardApi.open(context, "wiki", { ...opts, key: "wiki" });
  }

  /** Escape a plain-text chrome block to MML and send it. */
  protected static tellText(context: CommandContext, text: string): void {
    HelpControllerBase.tell(context, Mml.compose`${text}`);
  }

  /**
   * `carded` says *this content is also on a card*, which is what
   * `shell.result` filters on. Only the topic read sets it — the
   * landing page, the verb list and the search results open no card,
   * so suppressing them would leave `help` doing nothing.
   */
  protected static tell(
    context: CommandContext,
    body: Mml,
    carded: string | null = null,
  ): void {
    const scene = MessageApi.scene(context.commandGiver).topic("shell.result");
    if (carded) scene.meta({ carded });
    scene.toSelf(body).send();
  }
}
