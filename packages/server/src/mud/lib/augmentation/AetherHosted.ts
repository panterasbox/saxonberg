/**
 * AetherHostedMixin — the *app* side of the aether hosting relation.
 *
 * An app is an incorporeal `Idea` that has **no independent existence**:
 * it lives as a member of an aether host's hosted set (`AetherHostMixin`
 * — see `lib/augmentation/AetherHost`), with a back-reference to that
 * host, and its lifecycle is bound to the host. Orphaning an app —
 * removing it from its host with no re-host — destroys it (the
 * must-be-hosted invariant, enforced by the host chokepoint
 * `AetherHostMixin.unhostApp`).
 *
 * This is the third base of the three-base capability model: a
 * capability mixin (forums, the wallet, the calendar) composes around an
 * `Idea` co-composed with `AetherHostedMixin`, and is hosted on a person
 * or a device. Messages is the thinnest app: a row on `App` that the
 * person's comms looks for.
 *
 * **Invariant lives on the relation, not on `Idea`.** A bare `Idea`
 * (Biome / Zone / Controller) composes no `AetherHostedMixin` and is
 * entirely unaffected. Only an Idea that opts into this mixin gains the
 * must-be-hosted constraint.
 *
 * ⛔⛔ **One host for life, and it is no field.** Whose app this is decides
 * who may read what it keeps (their books) or set it (their alarm), so nobody
 * may say it but the host it was given to, once: {@link AetherHosted.setHost}
 * refuses everybody else, and the answer is kept where no write of a field
 * reaches it. An app is re-cloned into its host from the host's installed list,
 * never persisted itself.
 */

import { Mixins, type MixinConstructor, type FieldMeta } from "../mixin";
import type { Stuff } from "../stuff/Stuff";
import type { AetherHost } from "./AetherHost";
import { MixinApi } from "../../api/mixin";
import { ProxyApi } from "../../api/proxy";
import { CallSecurity, Final, Unshadowable } from "../security/decorators";
import { SecurityPolicies } from "../security/SecurityPolicies";
import type { NewsLevel } from "../social/NewsKind";

/** Public shape provided by AetherHostedMixin. */
export interface AetherHosted {
  /** The host this app is plugged into, or `null` when unhosted. */
  getHost(): (Stuff & AetherHost) | null;
  /**
   * Record the host this app is plugged into, or that it has let go. Only
   * that host may, about itself; an app that has ever had one is never given
   * another (throws).
   */
  setHost(host: (Stuff & AetherHost) | null): void;
  /** Is this app currently hosted? */
  isAetherHosted(): boolean;
  /** ⭐ Is `who` its host — the same object, never one that answers to its id? */
  isHostedBy(who: Stuff | null): boolean;
  /** The name a player reads (`Messages`); the row's key when none is authored. */
  getAppName(): string;
  /** The one command that opens it, or `null`: whoever taps it is offered what it gives to type. */
  getOpens(): string | null;
  /** How what it says reaches its person (`notify level`). */
  getNotifyLevel(): NewsLevel;
  /**
   * ⭐ Where this app is, in `viewer`'s words (the `which` build, the
   * Exchange build): *on your line, through your Hollis Pal*, *on your line,
   * by nature*, or *on your line* when nothing shows it now; `''` for an
   * app on nobody's line.
   */
  whereFor(viewer: Stuff): string;
  /**
   * The host's record is back — this app's kept fields AND its person
   * (contents, placement) are restored. Re-arm whatever ran on them.
   *
   * @hook Raised by the host ({@link AetherHost.notifyAppsRestored}) once
   *   per record restore, after the whole record is back. Default: nothing.
   */
  onRestored(): void;
  /**
   * The person ran a command — its VERB only, never its arguments; a
   * forced (runtime) command is not raised.
   *
   * @hook Raised by the host ({@link AetherHost.notifyAppsActed}). Default:
   *   nothing.
   */
  onPersonActed(verb: string): void;
  /**
   * One of the person's client facts moved (`setClientState`), by key.
   *
   * @hook Raised by the host ({@link AetherHost.notifyAppsClientFact}).
   *   Default: nothing.
   */
  onClientFact(key: string): void;
  /**
   * The person may be reachable now where they were not: they came in, woke,
   * finished an act, or a carrier of theirs was readied, switched or charged.
   * An app that owes them something tries again. Settles once whatever it told
   * them has been kept: signing in counts it.
   *
   * @hook Raised by the host ({@link AetherHost.notifyAppsReached}), often:
   *   an override with nothing owed returns at once. Default: nothing.
   */
  onReached(): Promise<void>;
}

/** The host itself: taking the app, or letting it go. */
const ItsHost = SecurityPolicies.FromMixin(Mixins.AetherHost, {
  where: (caller, target, _method, [host]) =>
    ProxyApi.identityOf(caller) ===
    ProxyApi.identityOf(host ?? (target as AetherHosted).getHost()),
});

export function AetherHostedMixin<TBase extends MixinConstructor<Stuff>>(
  Base: TBase,
) {
  class AetherHostedMixin extends Base implements AetherHosted {
    static _mixinName = "AetherHostedMixin";

    /** `appName` is authored on the app's row — declared so it is applied. */
    static fieldMeta: FieldMeta = {
      appName: { persistent: true },
    };

    // `#` (CLAUDE.md special case 2): the host each app was given, and whether
    // it still has it. A field of the app would be anybody's to write.
    static #hosts = new WeakMap<object, { host: Stuff & AetherHost; held: boolean }>();

    static #hostOf(app: unknown): { host: Stuff & AetherHost; held: boolean } | undefined {
      return AetherHostedMixin.#hosts.get(ProxyApi.identityOf(app) as object);
    }

    @Final
    @Unshadowable
    getHost(): (Stuff & AetherHost) | null {
      const given = AetherHostedMixin.#hostOf(this);
      return given?.held === true ? given.host : null;
    }

    @Final
    @Unshadowable
    @CallSecurity(ItsHost)
    setHost(host: (Stuff & AetherHost) | null): void {
      const given = AetherHostedMixin.#hostOf(this);
      if (host === null) {
        if (given !== undefined) given.held = false;
        return;
      }
      if (given !== undefined) throw new Error("AetherHosted: an app has one host for life");
      AetherHostedMixin.#hosts.set(ProxyApi.identityOf(this) as object, { host, held: true });
    }

    isAetherHosted(): boolean {
      return this.getHost() !== null;
    }

    @Final
    @Unshadowable
    isHostedBy(who: Stuff | null): boolean {
      const host = this.getHost();
      return host !== null && ProxyApi.identityOf(who) === ProxyApi.identityOf(host);
    }

    /** Authored: the name a player reads. */
    appName = "";

    getAppName(): string {
      if (this.appName) return this.appName;
      const path = (this as unknown as Stuff).getTemplatePath() ?? "";
      return path.slice(path.lastIndexOf("/") + 1);
    }

    /** Default: nothing opens it. */
    getOpens(): string | null {
      return null;
    }

    /** Default: a line. */
    getNotifyLevel(): NewsLevel {
      return "line";
    }

    whereFor(viewer: Stuff): string {
      const user = this.getHost();
      if (user === null) return "";
      if (user.stuffId !== viewer.stuffId) return "on someone else's line";
      if (!MixinApi.isHasLine(user)) return "on your line";
      const through = user.lineReach(null).throughPhrase(viewer);
      return through ? `on your line, ${through}` : "on your line";
    }

    /** See {@link AetherHosted.onRestored}. Default: nothing to re-arm. */
    onRestored(): void {}

    /** See {@link AetherHosted.onPersonActed}. Default: not listening. */
    onPersonActed(_verb: string): void {}

    /** See {@link AetherHosted.onClientFact}. Default: not listening. */
    onClientFact(_key: string): void {}

    /** See {@link AetherHosted.onReached}. Default: nothing owed. */
    async onReached(): Promise<void> {}

    /**
     * R2.x live-ref cleanup. If this app is destructed directly while still
     * hosted (the misuse path — `unhostApp` lets go before it destructs), take
     * it off the host's list. No re-destruct: we are already mid-destruct.
     */
    static cleanupOnDestruct(update: Stuff): void {
      const given = AetherHostedMixin.#hostOf(update);
      if (given?.held !== true) return;
      given.held = false;
      const { host } = given;
      if (host.isDestroyed()) return;
      // Raw removal (splice + command-delta retire, no re-destruct —
      // we are already mid-destruct).
      host._dropHostedApp(update);
    }
  }
  return AetherHostedMixin;
}
