/**
 * The house's two dialogue effects (eternal-city D16, D17) — a venue's
 * registration into the generic dialogue-effect registry, the
 * `BankDialogueEffect` shape. Registered by `NPC.onCreate`: a live NPC is
 * what makes them real.
 *
 * The conversation runs as the NPC (`Behaved.converse` opens it as itself),
 * but ⚠ the ACTING AUTHOR is still the player: `runAsSelf` sets only the
 * frame's actor, and the author is read off the player's command stack
 * (`getActingAuthor`). So a document gate that asks the author would ask
 * about the player (the live walk: *you don't have permission to write
 * that document*).
 *
 * - `venue-list` `{ path }` — the house keeps a list (*its runners*): the
 *   interlocutor's identity path is added to the `venue-list` document at
 *   `path`, filed AS THE HOUSE (`DocumentApi.saveAsBusiness`) — the house
 *   operating where the speaker stands, and `path` must lie under that
 *   house's own branch (`<business>/records/<list>`). One entry per call;
 *   a name already listed is not added twice; no house here throws.
 * - `call-out` `{ who }` — the speaker calls a colleague to where it stands
 *   (a bartender fetching the owner out of the back). The colleague walks
 *   as itself (`NPC.answerCall`), stood up by the call if he is not
 *   standing yet; nothing happens when he works for no house that operates
 *   here.
 */

import type { DialogueEffectHandler } from "../npc/DialogueEffects";
import { DocumentApi } from "../../api/document";
import { EmploymentApi } from "../../api/employment";
import { MixinApi } from "../../api/mixin";
import { StuffApi } from "../../api/stuff";
import NPC from "../npc/NPC";
import type { Stuff } from "../stuff/Stuff";

/** The document kind a venue's list is filed as. */
const VENUE_LIST_KIND = "venue-list";

export const VENUE_LIST_EFFECT: DialogueEffectHandler = {
  validate: (effect) =>
    typeof effect.path === "string" && effect.path !== "" ? [] : ["venue-list requires a string 'path'"],
  async apply({ npc, player, effect }) {
    const key = player.getIdentityPath();
    if (!key) throw new Error("venue-list: the interlocutor has no identity to list");
    const path = String(effect.path);
    const place = MixinApi.isContainable(npc) ? (npc.getContainer()?.getTemplatePath() ?? "") : "";
    const house = place === "" ? null : EmploymentApi.businessAt(place);
    if (!house) throw new Error(`venue-list: no house operates where the speaker stands ('${place}')`);
    const raw = (await DocumentApi.read(path))?.getData().subjects;
    const subjects = Array.isArray(raw) ? raw.map(String) : [];
    if (subjects.includes(key)) return;
    await DocumentApi.saveAsBusiness(house, path, VENUE_LIST_KIND, { subjects: [...subjects, key] });
  },
};

export const CALL_OUT_EFFECT: DialogueEffectHandler = {
  validate: (effect) =>
    typeof effect.who === "string" && effect.who !== "" ? [] : ["call-out requires a string 'who'"],
  async apply({ npc, effect }) {
    // ⭐ Load on use: a colleague in the back is stood up by the call, not
    // only by somebody walking into his room first.
    const path = String(effect.who);
    const who = StuffApi.findByTemplatePath(path) ?? (await StuffApi.singleton<Stuff>(path));
    if (!(who instanceof NPC)) {
      console.warn(`call-out: '${path}' is not a person who can answer (${who?.constructor?.name ?? "nothing"})`);
      return;
    }
    const place = MixinApi.isContainable(npc) ? (npc.getContainer()?.getTemplatePath() ?? "") : "";
    const house = place === "" ? null : EmploymentApi.businessAt(place);
    if (!house) {
      console.warn(`call-out: no house operates where the caller stands ('${place}')`);
      return;
    }
    const came = await who.answerCall(house, place);
    if (!came) console.warn(`call-out: '${path}' did not answer the call to '${place}'`);
  },
};
