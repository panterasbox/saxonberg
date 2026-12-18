/**
 * AppApi — the application-level operations surface.
 *
 * The stable, caller-facing home for application-wide operations. Its first
 * responsibility is the application-settings read/write surface (over the
 * `AppSettings` singleton Document); future operator operations
 * (`shutdown()`, MOTD, maintenance mode) land here as the engine grows.
 *
 * **Runtime operations only.** Seeding (the platform pack's `settings` kind) and the boot
 * cache-warm (`AppSettings.warm`) are backend startup infrastructure, NOT
 * methods here — deliberately: app settings have nothing to start.
 *
 * Distinct from the backend `Application` class (`packages/server/src/backend/
 * Application.ts`), which is server/OAuth/signup orchestration a layer down.
 *
 * Reads are synchronous from the warmed cache (the evac path in
 * `Container.cleanupOnDestruct` cannot await) and ungated — internal engine
 * consumers (evac, avatar-mint) call them. The values are guaranteed present
 * by the seeder, so reads just hit the DB-backed cache; there are no
 * code-side defaults. Mutation (`setSetting`) is reached only through the
 * developer-gated `config` verb; the gate lives at the verb.
 *
 * Thin, security-gated forwarding shell: the logic lives in the
 * hot-reloadable {@link AppLogic} singleton at `/platform/idea/api/app`, reached
 * synchronously via `StuffApi.singletonSync`. `dest /platform/idea/api/app` reloads it.
 */

import { StuffApi } from "./stuff";
import { HotReloadApi } from "./hot-reload";
import { AppLogic } from "../platform/idea/api/AppLogic";
import type { SettingTier } from "../lib/config/AppSettings";
import { fileURLToPath } from "url";
import { SecurityApi } from './security';
import { CallSecurity } from "../lib/security/decorators";
import { SecurityPolicies } from "../lib/security/SecurityPolicies";

/**
 * What {@link AppApi.setSetting} answers: the value it replaced, or a
 * refusal — `wrong-seat` (the key is not that seat's: Tier C belongs to its
 * office, Tier B to the Prime Minister, the Schedule's `reserve.*` rows to
 * the Governor too) or `not-seated` (the actor does not hold the seat).
 */
export type SettingWrite =
  | { ok: true; before: string }
  | {
      ok: false;
      reason: "wrong-seat" | "not-seated";
      tier: SettingTier;
      /** Who does set it, in words (`whoSets`), or the seat not held. */
      whoSets: string;
    }
  /**
   * The value is not one the key takes (archive D15) — a reason row,
   * `config-bad-value`, worded over `facts`.
   */
  | { ok: false; reason: "config-bad-value"; facts: { key: string } }
  /**
   * ⭐ The key is the law's (standing plan D3): a law of the Compact sets
   * it and delegates the dial to no seat, so it changes only by a new
   * version of that law — a reason row, `set-by-law`, worded over `facts`
   * (*"labor.bucketSeconds is set by law — the Standing Act, S.1. Amend the
   * law to change it."*).
   */
  | {
      ok: false;
      reason: "set-by-law";
      facts: {
        key: string;
        /** `<leaf>/<id>` — `standing-act/S.1`. */
        citation: string;
        /** The law's title as a sentence says it — `the Standing Act`. */
        title: string;
        /** The provision's id — `S.1`. */
        provision: string;
      };
    }
  /**
   * ⭐ A delegated dial set outside the range its law gives it — a reason
   * row, `law-range` (*"<key> must be between <low> and <high> — the Money
   * Act, S.n."*), the ends as the law writes them.
   */
  | {
      ok: false;
      reason: "law-range";
      facts: {
        key: string;
        low: string;
        high: string;
        citation: string;
        title: string;
        provision: string;
      };
    };

/**
 * What {@link AppApi.setAt} answers (paths D13): one of the local refusals — each a reason row worded over
 * `facts` — or the write, with the words its line says (`said`).
 */
export type LocalSettingWrite =
  | {
      ok: true;
      /** The value in force at the place before (a place above it, else the realm's). */
      before: string;
      /** The success line's words: *Market Street's sales tax is now 5%…* */
      said: { place: string; name: string; value: string; realm: string; allows: string };
    }
  /** The actor does not hold the seat the clause's dial belongs to (nor carries it while vacant). */
  | { ok: false; reason: "local-law-not-seated"; facts: { seat: string } }
  /** The key's law clause declares no `local`: one value for the whole realm. */
  | { ok: false; reason: "local-law-not-local"; facts: { key: string } }
  /**
   * Not this verb's seat: *"The sales tax is set by the Minister of Finance
   * (Treasury and Credit Act, S.1): `treasury set`."*
   */
  | {
      ok: false;
      reason: "local-set-by";
      facts: { name: string; setBy: string; title: string; provision: string; verb: string };
    }
  /** No locality at that path or by that name. */
  | { ok: false; reason: "local-law-no-place"; facts: { place: string } }
  /** A government of its own covers the place: it sets the value by its own law. */
  | { ok: false; reason: "local-law-own-enactment"; facts: { place: string; name: string } }
  /** Outside the clause's range: *"The Compact allows a sales tax between 0% and 15%."* */
  | { ok: false; reason: "local-law-range"; facts: { thing: string; low: string; high: string } }
  /** Above the value in force over the place (`tighten-only`). */
  | { ok: false; reason: "local-law-tighten"; facts: { place: string; thing: string; high: string } };

/** One legal parameter a place sets for itself, worded for `government`'s line. */
export type LocalLaw = {
  key: string;
  /** What its provision calls it — `sales tax`. */
  name: string;
  /** The value here, as a sentence says it — `5%`. */
  value: string;
  /** The realm's, the same way — `8%`. */
  realm: string;
  /** Where it is set — `Market Street`. */
  place: string;
};

/** What {@link AppApi.projectLaw} did: the keys it wrote, and how many the law sets. */
export interface LawProjection {
  projected: string[];
  laws: number;
}

const LOGIC_PATH = "/platform/idea/api/app";

/**
 * Who projects the law (standing plan D2): the pack installer, after an
 * install or a sync, and the floor, after an enactment — the writers of
 * the Compact's laws root.
 */
const LawWriters = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule("/platform/idea/api/PackLogic#PackLogic"),
  SecurityPolicies.FromModule("/platform/idea/api/FloorLogic#FloorLogic"),
);
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL("../platform/idea/api/AppLogic", import.meta.url)
);

/** Resolve the HMR-able AppLogic singleton (sync). */
function logic(): AppLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        "AppLogic"
      ) as typeof AppLogic | null) ?? AppLogic)()
  );
}

export class AppApi {
  /**
   * ⭐ **Is the world open for business?**
   *
   * Defaults to OPEN, so nothing in a test or a script has to know this
   * exists. `AppBootstrap` closes it for the length of the boot sequence
   * and opens it at the end.
   *
   * ⚠ The reason is not tidiness. NPC brains are wired at their host's
   * `onCreate`, which necessarily runs early — the host has to exist
   * before it can behave — but the schedules they arm are REAL-TIME, so
   * the cast starts acting minutes before the subsystems it acts through
   * are booted. A live drive of this branch opened with every trade
   * hand's `consigns` beat failing: `wallet` an unknown verb (no house
   * card — employment boots much later), so it fell back to trading as
   * itself and was refused for `no-account`.
   *
   * ⚠⚠ And it is not merely noise: the beats **starve the boot that
   * would fix them**. Measured on that drive — the process sat at 61%
   * CPU for six and a half minutes while `RenownStanding.warm()`'s
   * awaited `find({})` waited behind brain work for an event loop, and
   * the server never reached `listen`. Boot cannot finish because the
   * unbooted world is busy failing.
   *
   * This is the "maintenance mode" the class docstring anticipates,
   * arriving from the boot end first. It is a runtime operation, not a
   * cache-warm: an operator taking the world down for maintenance would
   * flip the same switch.
   */
  static #worldOpen = true;

  /** Whether the world is open — brains and other actors check this. */
  static isWorldOpen(): boolean {
    return AppApi.#worldOpen;
  }

  /** Close the world: the cast holds still. */
  static closeWorld(): void {
    AppApi.#worldOpen = false;
  }

  /** Open the world: the cast may act. */
  static openWorld(): void {
    AppApi.#worldOpen = true;
  }

  private constructor() {}

  /**
   * The current value of a setting (the seeded-or-operator-set value), or
   * `''` for a key that was never seeded or set. Synchronous (cached); safe
   * from no-await consumers.
   */
  static setting(key: string): string {
    return logic().setting(key);
  }

  /**
   * Every setting and its current value — the keys present in the bag
   * (seeded + any operator-set ad-hoc keys). Backs the `config` listing.
   */
  static settings(): Record<string, string> {
    return logic().settings();
  }

  /**
   * Set a setting AS `seat` (default the Prime Minister): the key must be
   * that seat's to set and the acting principal (derived from the
   * dispatched context) must hold it (controller-liquidity D9 —
   * the tier rule is the write's, so a replaced `config` cannot skip it).
   * Writes the key into the bag, persists the row and refreshes the cache.
   * Open namespace — an unregistered key is Tier B.
   */
  static async setSetting(
    key: string,
    value: string,
    seat?: string
  ): Promise<SettingWrite> {
    return logic().setSetting(key, value, seat);
  }

  /**
   * ⭐ A legal parameter read **at a place** (paths D13): the nearest value
   * set on the way up from `placePath` — a locality's path, the tree that
   * decides whose law covers ground — else the realm's. A key whose law
   * clause declares no `local` reads exactly as {@link setting}. A public
   * read: the value is public law.
   */
  static settingAt(key: string, placePath: string): Promise<string> {
    return logic().settingAt(key, placePath);
  }

  /**
   * Every legal parameter set at or above `placePath` to something other
   * than the realm's value — `government`'s *Local law here* line.
   */
  static localLawAt(placePath: string): Promise<LocalLaw[]> {
    return logic().localLawAt(placePath);
  }

  /**
   * Set a legal parameter's own value at a place AS `seat` (default the
   * Prime Minister — `config`'s), as {@link setSetting} sets the realm's:
   * the same gate (the class's), the actor taken from the dispatched
   * context, never passed. The seat, the place, the ground and the bound
   * are the write's own checks, never the verb's.
   */
  static async setAt(
    key: string,
    placePath: string,
    value: string,
    seat?: string
  ): Promise<LocalSettingWrite> {
    return logic().setAt(key, placePath, value, seat);
  }

  /**
   * TEST WORLD: set `key` to `value` directly — past the law (a law-set
   * dial included) and past the seat rule. The test harness's alone
   * (`testharness setting`): a drive stages a short dial (an absence
   * window, a moderation clock) that no seat may set in a played world.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/TestHarnessLogic#TestHarnessLogic'))
  static async stageSetting(key: string, value: string): Promise<{ before: string }> {
    return logic().stageSetting(key, value);
  }

  /**
   * A key's entrenchment tier (measurement.md § Layer 3, wizard-axis D9):
   * `B` (the Prime Minister's `config`) or `C:<office>` (a political dial
   * set through that seat's own verb). An unregistered key — the open
   * namespace — is `B`.
   */
  static tierOf(key: string): SettingTier {
    return logic().tierOf(key);
  }

  /**
   * The office that sets a Tier C key (`minister-of-finance`,
   * `central-bank-governor`), or `null` for a Tier B key.
   */
  static seatFor(key: string): string | null {
    return logic().seatFor(key);
  }

  /**
   * The provision of the Compact's law that sets `key` (`standing-act/S.1`),
   * or `null` for a key no law sets — `whoSets`'s third answer: a key the
   * law sets is no seat's (standing plan D3).
   */
  static lawFor(key: string): Promise<string | null> {
    return logic().lawFor(key);
  }

  /**
   * ⭐ Project the Compact's law into the settings row (standing plan D2):
   * every parameter a law of the Compact sets is written as its value, a
   * delegated dial only where the row lacks it. Run by the pack installer
   * after every install and sync, and by the floor after an enactment;
   * a body's own laws project nothing (P29).
   */
  @CallSecurity(LawWriters)
  static projectLaw(): Promise<LawProjection> {
    return logic().projectLaw();
  }

  /**
   * Who sets `key`, in words a refusal can show: *"the Minister of
   * Finance's — `treasury set`"*, *"the Prime Minister's — `config`"*.
   */
  static whoSets(key: string): Promise<string> {
    return logic().whoSets(key);
  }
}

SecurityApi.decorateApiClass(AppApi);
