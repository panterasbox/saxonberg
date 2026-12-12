/**
 * The house's two dialogue effects (eternal-city D16, D17) — a venue's
 * registration into the generic dialogue-effect registry, the
 * `BankDialogueEffect` shape. Registered by `NPC.onCreate`: a live NPC is
 * what makes them real.
 *
 * ⭐ Both run AS THE NPC: a conversation is the NPC's own act
 * (`Behaved.converse` opens it as itself), so whoever is acting when an
 * effect applies is the person the player is talking to — never the player.
 *
 * - `venue-list` `{ path }` — the house keeps a list (*its runners*): the
 *   interlocutor's identity path is added to the `venue-list` document at
 *   `path`, written as the NPC under the venue-records carve-out (only the
 *   house's own people may write `<operating location>/records/…`). One
 *   entry per call; a name already listed is not added twice.
 * - `call-out` `{ who }` — the speaker calls a colleague to where it stands
 *   (a bartender fetching the owner out of the back). The colleague walks
 *   as itself (`NPC.answerCall`); nothing happens when `who` is not
 *   standing up anywhere, or works for no house that operates here.
 */

import type { DialogueEffectHandler } from "../npc/DialogueEffects";
import { DocumentApi } from "../../api/document";
import { EmploymentApi } from "../../api/employment";
import { MixinApi } from "../../api/mixin";
import { StuffApi } from "../../api/stuff";
import NPC from "../npc/NPC";

/** The document kind a venue's list is filed as. */
const VENUE_LIST_KIND = "venue-list";

export const VENUE_LIST_EFFECT: DialogueEffectHandler = {
  validate: (effect) =>
    typeof effect.path === "string" && effect.path !== "" ? [] : ["venue-list requires a string 'path'"],
  async apply({ player, effect }) {
    const key = player.getIdentityPath();
    if (!key) throw new Error("venue-list: the interlocutor has no identity to list");
    const path = String(effect.path);
    const raw = (await DocumentApi.read(path))?.getData().subjects;
    const subjects = Array.isArray(raw) ? raw.map(String) : [];
    if (subjects.includes(key)) return;
    await DocumentApi.save(path, VENUE_LIST_KIND, { subjects: [...subjects, key] });
  },
};

export const CALL_OUT_EFFECT: DialogueEffectHandler = {
  validate: (effect) =>
    typeof effect.who === "string" && effect.who !== "" ? [] : ["call-out requires a string 'who'"],
  async apply({ npc, effect }) {
    const who = StuffApi.findByTemplatePath(String(effect.who));
    if (!(who instanceof NPC)) return;
    const place = MixinApi.isContainable(npc) ? (npc.getContainer()?.getTemplatePath() ?? "") : "";
    const house = place === "" ? null : EmploymentApi.businessAt(place);
    if (!house) return;
    await who.answerCall(house, place);
  },
};
