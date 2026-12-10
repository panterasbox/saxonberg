/**
 * App — a piece of software on a person's line at the Exchange.
 *
 * The one class every app is (aether-devices D2, D2a): an incorporeal
 * `Idea` bound to its host for life (`AetherHostedMixin`), with a name a
 * player reads. A host installs one by row path (`installApp`) and lists
 * it by name (`apps`, `look`). An app's key — what `apps install <key>`
 * types — is the last segment of its row path.
 *
 * An app's verbs are declared by its class (aether-devices-slate § 12.6):
 * `MessagesApp` (`dm`, `reply`, `chat`, `broadcast`), `WalletApp`,
 * `ForumsApp`, `CalendarApp`, `RodneyApp`. Every app is the character's
 * (installed on the body, `HasLineMixin`), never on a device.
 *
 * ⭐ An app instance is re-cloned into its host from the host's persisted
 * installed list, and an app that KEEPS something (broadcast D45) declares
 * persistent `runtimeState` fields as any Stuff does: the host's record
 * nests them under its row path (`AetherHostMixin.captureSlice`) and gives
 * them back after the re-clone. Kept only while installed — uninstalling
 * destructs the instance, and a reinstall starts empty. An app may refuse
 * its own uninstall, or let go of what it keeps outside the instance first
 * ({@link App.releaseForUninstall}).
 */

import { Idea } from "../../lib/stuff/Idea";
import { AetherHostedMixin } from "../../lib/augmentation/AetherHosted";
import { TemplatePaths } from "../../lib/paths";
import type { FieldMeta } from "../../lib/mixin";
import type { RefusalFacts } from "../../lib/errors";
import type { Stuff } from "../../lib/stuff/Stuff";
import { CallSecurity } from "../../lib/security/decorators";
import { SecurityPolicies } from "../../lib/security/SecurityPolicies";
import { Mixins } from "../../lib/mixin";
import { MixinApi } from "../../api/mixin";

/** Why an app will not leave a line — its reason row words it. */
export interface UninstallRefusal {
  reason: string;
  facts: RefusalFacts;
}

export default class App extends AetherHostedMixin(Idea) {
  /**
   * ⭐ Who asks an app to let go (broadcast D61): the line it is hosted on
   * (`HasLineMixin.uninstall`, a fork's merge dropping it), and the app
   * itself — so an override's `super.releaseForUninstall()` is admitted and
   * the hook stays gateable. An override names this same policy.
   */
  static readonly RELEASE_CALLERS = SecurityPolicies.AnyOf(
    SecurityPolicies.SelfOnly,
    SecurityPolicies.FromMixin(Mixins.HasLine, {
      where: (caller, target) => {
        const app = target as Stuff;
        return MixinApi.isAetherHosted(app) && app.getHost()?.stuffId === (caller as Stuff).stuffId;
      },
    }),
  );

  /** The Messages row (`MessagesApp`). */
  static readonly MESSAGES_PATH = TemplatePaths.messagesApp;

  /** `ridesField` is authored on the row — declared so it is applied. */
  static fieldMeta: FieldMeta = {
    ridesField: { persistent: true },
    floor: { persistent: true },
  };

  /**
   * Authored: this app rides the field itself (the Exchange build, § 12.5).
   * Its verbs never ask the Exchange's works, and the dispatcher does not
   * gate them on reach: they ask the person's comms, which holds what cannot
   * go yet. Messages says yes; a rival messenger may.
   */
  ridesField = false;

  ridesTheField(): boolean {
    return this.ridesField === true;
  }

  /**
   * Authored: this app is on the floor of every line — it can't be
   * uninstalled (the Exchange build: *can this leave someone unable to
   * talk?*). Messages and the Wallet say yes.
   */
  floor = false;

  isFloorApp(): boolean {
    return this.floor === true;
  }

  /**
   * Asked by `HasLineMixin.uninstall` before this instance is destructed:
   * refuse (its reason row words it), or let go of whatever this app keeps
   * OUTSIDE its instance — the instance's own fields die with it. Default:
   * nothing to refuse, nothing outside.
   *
   * @hook Override to refuse an uninstall or release external records;
   *   return `null` to let the uninstall proceed. Gate the override with
   *   {@link App.RELEASE_CALLERS} — a decorator does not ride an override.
   * @nothing `null` is "no refusal": the uninstall proceeds — an absence, not a hidden reason.
   */
  @CallSecurity(App.RELEASE_CALLERS)
  async releaseForUninstall(): Promise<UninstallRefusal | null> {
    return null;
  }
}
