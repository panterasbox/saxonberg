/**
 * Walter — Seznick House's property manager, and Mayfield Holdings'
 * agent. The Katie pattern one rung up the ladder: the same shape, a
 * building instead of a dorm.
 *
 * Almost entirely content (name, species, dispositions, the lease
 * dialogue tree in his seed). The one thing that cannot be content is
 * this class: **a verb affordance is a static on a class**, never a
 * field on a row — a row that writes `commandContributions:` into its
 * `data` block is writing to an instance property nothing reads, and
 * the verbs it means to hang are simply unreachable, silently. So the
 * raw desk verbs live here.
 *
 * `peers`, not `environment`: Walter is a person standing in the lobby
 * with you, so the affordance goes SIDEWAYS to whoever shares the room
 * — the same bucket Katie's desk verbs use. The views carry no
 * credential check: the controllers' `execute()` admits a seat (the
 * agency's staff or the building's committee) and refuses anyone else
 * with the seat named, and the player's path is the dialogue.
 *
 * His authority is a JOB, never a seat: he holds the `agent` position at
 * Mayfield Holdings (`mayfield-row/idea/agency`, an Organization whose
 * appointing authority is the building's committee), read off its
 * authored roster. He is not a member of the `terminus` group that holds
 * the title (the city's since power-utility D21) — an NPC is never on a
 * committee (economic bootstrap D8).
 */

import NPC from "@saxonberg/server/mud/lib/npc/NPC";
import { CastMixin } from "@saxonberg/server/mud/lib/npc/Cast";
import { StagedMixin } from "@saxonberg/server/mud/lib/stuff/Staged";
import type { CommandContributions } from "@saxonberg/server/mud/api/command";

export default class Walter extends CastMixin(StagedMixin(NPC)) {
  static commandContributions: CommandContributions = {
    // ⭐ SELF too: the desk's own dialogue `dispatch`es these verbs AS him, and a
    // verb nobody affords to the dispatcher is `unknown-verb` — the intake
    // was dead on that alone (wizard-axis drive, 2026-11-05).
    self: [
      "world/terminus/city/mayfield-row/cmd/lease.yaml",
      "world/terminus/city/mayfield-row/cmd/unlease.yaml",
    ],
    peers: [
      "world/terminus/city/mayfield-row/cmd/lease.yaml",
      "world/terminus/city/mayfield-row/cmd/unlease.yaml",
    ],
    environment: [],
  };
}
