/**
 * ConfigSetController — `config <key> <value>` — set one setting, persist
 * it and refresh the cache (over {@link ConfigControllerBase}).
 *
 * ⭐ A **Tier C** key (a tax, a levy, a capital control —
 * `AppApi.seatFor` names its seat) is refused by the write itself with
 * `wrong-seat` → `tier-c`, naming the seat and its verb (`treasury set`,
 * `reserve set`): a political dial is set through the office that answers
 * for it, and lands in that officer's chronicle.
 *
 * ⭐ A key a law of the Compact sets is refused before anything else
 * (`set-by-law`, naming the provision — standing plan D3): the law is the
 * record of truth and the settings row its projection.
 *
 * A value a shaped key does not take (a whole number, within bounds) is
 * refused by the write (`config-bad-value`); a key with its own row
 * (`config-set-<key>`) says what its value now means.
 *
 * ⭐ `--at <place>` (paths W9, D13): a place's own value of a legal
 * parameter is never `config`'s — the write refuses it naming the seat and
 * the verb that sets it (`local-set-by`), or that the key has one value for
 * the whole realm (`local-law-not-local`).
 *
 * The namespace is open: a set to a key outside the `AppSettingKeys`
 * vocabulary still succeeds and round-trips — it just earns a soft prose
 * note. That note is prose ONLY (status stays `ok`); it is NOT a
 * `controller-rejected` note, because the write succeeded.
 */

import type { CommandContext } from "../../../../../api/command";
import { Mml } from "../../../../../api/mml";
import { AppApi } from "../../../../../api/app";
import { CommandApi } from "../../../../../api/command";
import {
  ConfigControllerBase,
  KNOWN_KEYS,
  type ConfigModel,
} from "./ConfigControllerBase";

export default class ConfigSetController extends ConfigControllerBase {
  async execute(model: ConfigModel, context: CommandContext): Promise<void> {
    const key = model.key ?? "";
    const value = model.value ?? "";
    if (model.at !== undefined && model.at.trim() !== "") {
      // `config` sets as the Prime Minister: the write refuses a place's value
      // to every verb but the seat's own (AppLogic.setAt, D13).
      const local = await AppApi.setAt(key, model.at.trim(), value);
      if (!local.ok) return this.refuse(context, local);
      const line = await CommandApi.wordReason("local-law-set", local.said);
      if (line !== null) ConfigControllerBase.send(context, line.line);
      return;
    }
    // The tier rule is the write's own (AppLogic.setSetting, D9): `config`
    // sets as the Prime Minister; a Tier C dial refuses `wrong-seat`.
    const wrote = await AppApi.setSetting(key, value);
    // A value the key does not take is the write's refusal, worded by its
    // row (archive D15).
    if (!wrote.ok && wrote.reason === "config-bad-value") return this.refuse(context, wrote);
    // A key the law sets is refused naming its provision (`set-by-law`,
    // standing plan D3) — it changes only by a new version of the law.
    if (!wrote.ok && (wrote.reason === "set-by-law" || wrote.reason === "law-range")) return this.refuse(context, wrote);
    if (!wrote.ok) {
      const detail =
        wrote.reason === "wrong-seat"
          ? `\`${key}\` is a Tier C dial: ${wrote.whoSets}.`
          : "You do not hold the Prime Minister's office.";
      ConfigControllerBase.send(context, Mml.fromMarkup(`\n${detail}\n`));
      context.note({
        kind: "controller-rejected",
        reason: wrote.reason === "wrong-seat" ? "tier-c" : "not-seated",
        detail,
      });
      return;
    }
    // A key with a sentence of its own says what the value now means
    // (`config-set-<key>`, archive D15); every other key, the plain line.
    const own = await CommandApi.wordReason(`config-set-${key}`, { value });
    if (own !== null) {
      ConfigControllerBase.send(context, Mml.compose`\n${own.line}\n`);
      return;
    }
    const lines = ["", `${key} set to ${value}.`];
    if (!KNOWN_KEYS.has(key)) {
      lines.push(`(note: "${key}" is not a known setting — it was still saved.)`);
    }
    lines.push("");
    ConfigControllerBase.send(context, Mml.fromMarkup(lines.join("\n")));
  }
}
