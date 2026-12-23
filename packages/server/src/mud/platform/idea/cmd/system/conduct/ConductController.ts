/**
 * ConductController — bare `conduct` — read the conduct code: the rules
 * every place Saxonberg gathers keeps, by number (moderation-go-live W11).
 *
 * The code is the help catalogue's `concept.conduct` topic, harvested from
 * the one document a sanction cites (`HelpCatalogue`'s conduct leg), so the
 * verb and the rulebook are one text, never a copy. Since `conduct` became
 * a verb, `help conduct` answers with the VERB's help (a verb wins a bare
 * help word) — and that help says to type `conduct`.
 *
 * Input and output only: the topic, rendered as `help` renders one (the
 * reading card included).
 */

import type { CommandContext } from "../../../../../api/command";
import { HelpApi } from "../../../../../api/help";
import { HelpControllerBase, type HelpModel } from "../help/HelpControllerBase";

export default class ConductController extends HelpControllerBase {
  async execute(_model: HelpModel, context: CommandContext): Promise<void> {
    const topic = HelpApi.conceptTopic("conduct");
    if (!topic) return HelpControllerBase.tellText(context, "\nThe conduct code is not installed yet.\n");
    return HelpControllerBase.renderTopic(topic, context);
  }
}
