/**
 * JobBoard — the physical labor-market discovery surface: a fixture placed
 * in a locality, and the `board` argument of the `job` noun's board
 * subcommands (`job post` / `claim` / `complete` / `abandon` and bare
 * `job`), bound by the view as the board in reach (controllers-are-io W7).
 * ⚠ It no longer affords `job`: the noun is every character's (`Persona`)
 * because `job apply` / `quit` / `fulfill` bind no board, and a second
 * source of one view is a second offer. A gig is posted *to a board* (the board is the pool's
 * visibility surface, not the pool itself); its identity — what gigs key
 * on — is its `templatePath`, and each gig's paper lies under it at
 * `<board>/gigs/<n>`, numbered per board (paths D11). Multiple boards can
 * exist in multiple localities: each is a row naming this class, which is
 * why it lives in `platform/thing/` (instanceable), not `lib/`.
 *
 * ⭐ **A board's rules are the board's** (paths D12, Q4) — two fields every
 * board may set, open and free by default:
 *
 * - `audience` — a group's path. Set, only that group's members may see the
 *   gigs on it, post to it or claim from it; to anybody else it reads as
 *   what it is for, and nothing more.
 * - `postingFee` — whole zorkmids a posting pays to **the board's holder**:
 *   whoever holds the title over the place it stands in (owner ruling — *a
 *   thing in a place is governed by that place's title, as a door is*).
 *
 * Who sets them is whoever holds the pen over the row.
 *
 * The travel half of the surface (`job fulfill`, the diegetic handoff at
 * the destination) binds no board — the drop is wherever you stand.
 */

import Thing from "../../lib/stuff/Thing";
import { MixinApi } from "../../api/mixin";
import { GroupApi } from "../../api/group";
import { ParcelApi } from "../../api/parcel";
import { BankingApi, type Money } from "../../api/banking";
import { Refusal } from "../../lib/errors";
import type { CommandContributions } from "../../api/command";
import type { FieldMeta } from "../../lib/mixin";
import type { Stuff } from "../../lib/stuff/Stuff";
import type { ParcelOwner } from "../../lib/parcel/ParcelRecord";

const JobBoardBase = Thing;

export default class JobBoard extends JobBoardBase {
  // Mounted where the gigs are read (thing-rows D10): nobody walks off with it.
  public override fixedInPlace = true;

  static fieldMeta: FieldMeta = {
    audience: { persistent: true, authorable: true },
    postingFee: { persistent: true, authorable: true },
  };

  /** The group whose members alone may use the board, by path — null: anyone in reach. */
  protected audience: string | null = null;
  /** Whole zorkmids a posting pays the board's holder (authored; {@link getPostingFee} converts). */
  protected postingFee = 0;

  static commandContributions: CommandContributions = {
    self: [],
    peers: [],
    environment: [],
  };

  /** The group the board is for, by path — null when it is open to anyone in reach. */
  public getAudience(): string | null {
    return this.audience;
  }

  public setAudience(v: string | null): void {
    this.audience = typeof v === "string" && v.trim() !== "" ? v.trim() : null;
  }

  /** What a posting here pays the board's holder (nothing, for a free board). */
  public getPostingFee(): Money {
    return BankingApi.money(this.postingFee);
  }

  public setPostingFee(v: number | null): void {
    this.postingFee = typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0;
  }

  /** May `person` see the gigs on this board, post to it and claim from it? */
  public async canUse(person: Stuff): Promise<boolean> {
    if (this.audience === null) return true;
    return GroupApi.isMember(person.getIdentityPath() ?? "", this.audience);
  }

  /**
   * The refusal a person who may not use the board is given: it is for the
   * members of its group, named by the group's title — or by its path when
   * no group stands there to have one.
   */
  public async useRefusal(): Promise<Refusal> {
    const path = this.audience ?? "";
    const named = await GroupApi.nameOf(path);
    const leaf = path.split("/").filter(Boolean).pop() ?? path;
    return new Refusal("job-board-members-only", {
      board: this,
      group: named === leaf ? path : named,
    });
  }

  /** The path of the place the board stands in — its own path when it stands nowhere. */
  public getPlacePath(): string {
    const self = this as unknown as Stuff;
    const place = MixinApi.isContainable(self) ? self.getContainer() : null;
    return place?.getTemplatePath() ?? self.getTemplatePath() ?? "";
  }

  /** ⭐ The board's holder: whoever holds the title over the place it stands in (null: untitled). */
  public getHolder(): Promise<ParcelOwner | null> {
    return ParcelApi.ownerOf(this.getPlacePath());
  }
}
