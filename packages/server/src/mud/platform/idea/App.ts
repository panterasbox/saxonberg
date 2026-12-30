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
 *
 * ⭐ **An app may tell its person something** (the inbox build, D7): its row
 * declares each notification it can send, with its words
 * ({@link AppNotifications}), and it sends one with {@link App.notify}, to the
 * person whose line it is on and nobody else. A row that says `when` needs no
 * class of its own: the four moments an app hears (its record back, its
 * person reachable again, a verb they used, a client fact) send it. How loudly
 * it may reach them is the person's to set; the author's own default is a line
 * at most.
 */

import { Idea } from "../../lib/stuff/Idea";
import { AetherHostedMixin } from "../../lib/augmentation/AetherHosted";
import { TemplatePaths } from "../../lib/paths";
import type { FieldMeta } from "../../lib/mixin";
import type { RefusalFacts } from "../../lib/errors";
import type { Stuff } from "../../lib/stuff/Stuff";
import { CallSecurity, Final } from "../../lib/security/decorators";
import { SecurityPolicies } from "../../lib/security/SecurityPolicies";
import { Mixins } from "../../lib/mixin";
import { MixinApi } from "../../api/mixin";
import { DiagnosticApi } from "../../api/diagnostics";
import { ForkableMixin } from "../../lib/persistence/Forkable";
import type { NewsLevel } from "../../lib/social/NewsKind";
import type { NoticeFact } from "../../lib/social/Notice";
import { AppNotifications, type AppMoment } from "../../lib/social/AppNotifications";

/** Why an app will not leave a line — its reason row words it. */
export interface UninstallRefusal {
  reason: string;
  facts: RefusalFacts;
}

/** What a person chose for an app: what another body of theirs is handed. */
interface AppChoices {
  level?: NewsLevel;
  forwardedSince?: number;
}

/** The person's own choices about an app are written by the logic behind `notify`, which asks whose they are. */
const NotifySettings = SecurityPolicies.FromModule('/platform/idea/api/SocialLogic#SocialLogic');

/** Where the platform's own apps are: only they may default to a pop-up. */
const PLATFORM_APPS = '/platform/idea/app/';

export default class App extends ForkableMixin(AetherHostedMixin(Idea)) {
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
    notifications: { persistent: true },
    notifyDefault: { persistent: true },
    opens: { persistent: true },
    // ⭐ The person's own two choices: no row states them, at install or at an edit's go-live.
    _notifyLevel: { persistent: true, runtimeState: true, neverAuthored: true },
    // Wall-clock ms, as a filed entry's stamp is: never the game's time.
    _forwardedSince: { persistent: true, runtimeState: true, clock: false, neverAuthored: true },
  };

  /** Authored: what this app may tell its person ({@link AppNotifications}). */
  notifications: Record<string, unknown> = {};

  /** Authored: how it reaches them until they choose. A pack's app is held to a line. */
  notifyDefault: NewsLevel = 'line';

  /**
   * Authored: the one command that opens it (`calendar`), run by whoever taps
   * its tile. Empty, and the tile offers what the app gives to type.
   */
  opens = '';

  /** The person's own choice for this app, unset for its default. Dies with the app. */
  _notifyLevel: NewsLevel | undefined = undefined;

  /** Since when what it says also goes to their inbox (wall-clock ms); unset for never. */
  _forwardedSince: number | undefined = undefined;

  /** Reachable when last asked, so `reached` is sent once each time and not at every act. Runtime. */
  private _wasReachable = false;

  /** The `notifications` last read, and what they said. Runtime: read again when the row's go-live hands over a new map. */
  private _declared: { from: unknown; said: AppNotifications } | null = null;

  /** What it is telling its person now. Runtime. */
  private _telling: Promise<unknown> = Promise.resolve();

  /**
   * The command that opens it: one line, since whoever taps it is shown one.
   *
   * @nothing its author named none, or no single command.
   */
  override getOpens(): string | null {
    const line = this.opens.trim();
    return line === '' || /[\r\n]/.test(line) ? null : line;
  }

  /**
   * What it may tell its person, read off its row. ⭐ A row that does not read
   * declares nothing: its author is told once each time it loads or goes live,
   * and whoever has the app is not.
   */
  getNotifications(): AppNotifications {
    if (this._declared?.from === this.notifications) return this._declared.said;
    const path = this.getTemplatePath() ?? '';
    let said: AppNotifications;
    try {
      said = new AppNotifications(path, this.notifications);
    } catch (err) {
      said = new AppNotifications(path, undefined);
      void DiagnosticApi.record({
        path,
        message: err instanceof Error ? err.message : String(err),
        stack: err instanceof Error ? (err.stack ?? null) : null,
      }).catch((lost: unknown) => console.warn(`App: the notifications of '${path}' do not read, and that was not kept`, err, lost));
    }
    this._declared = { from: this.notifications, said };
    return said;
  }

  /** How it reaches its person: their choice, else its own default, never louder than a line from a pack. */
  @Final
  override getNotifyLevel(): NewsLevel {
    if (this._notifyLevel !== undefined) return this._notifyLevel;
    const platform = (this.getTemplatePath() ?? '').startsWith(PLATFORM_APPS);
    return this.notifyDefault === 'toast' && !platform ? 'line' : this.notifyDefault;
  }

  /** The person's choice (`notify level <app> …`). */
  @CallSecurity(NotifySettings)
  setNotifyLevel(level: NewsLevel): void {
    this._notifyLevel = level;
  }

  /** Does what it said at `atMs` also go to their inbox? With no moment: does it now? */
  @Final
  isForwarded(atMs: number = Number.MAX_SAFE_INTEGER): boolean {
    return this._forwardedSince !== undefined && this._forwardedSince <= atMs;
  }

  /** The person's choice (`notify forward <app> on|off`): from `sinceMs` on, or not at all. */
  @CallSecurity(NotifySettings)
  setForwarded(sinceMs: number | null): void {
    // On again changes nothing: what was forwarded stays forwarded.
    if (sinceMs === null) this._forwardedSince = undefined;
    else this._forwardedSince ??= sinceMs;
  }

  /**
   * ⭐ Tell the person whose line this is on something this app's row
   * declares: `key`, with the facts its words need. Kept on their phone's
   * list, and told at once as they chose. An app on nobody's line has nobody
   * to tell.
   */
  @CallSecurity(SecurityPolicies.SelfOnly)
  async notify(key: string, facts: Readonly<Record<string, NoticeFact>> = {}): Promise<void> {
    const person = this.getHost();
    if (person === null || !MixinApi.isHasLine(person)) return;
    const told = person.takeNotification(this, key, facts);
    this._telling = Promise.allSettled([this._telling, told]);
    await told;
  }

  /** Send every notification the row ties to `moment`; one that cannot be sent is said where its author looks. */
  private sendAt(moment: AppMoment): void {
    for (const key of this.getNotifications().sentAt(moment)) {
      void this.notify(key)
        .catch((err: unknown) =>
          DiagnosticApi.record({
            path: this.getTemplatePath() ?? '',
            message: `the notification '${key}' was not sent: ${err instanceof Error ? err.message : String(err)}`,
            stack: err instanceof Error ? (err.stack ?? null) : null,
          }),
        )
        .catch((err: unknown) => console.warn(`App: '${key}' was not sent, and that was not kept`, err));
    }
  }

  override onRestored(): void {
    super.onRestored();
    this.sendAt({ at: 'restored' });
  }

  override async onReached(): Promise<void> {
    const person = this.getHost();
    const reachable = person !== null && MixinApi.isHasLine(person) && person.lineReach(null).ok();
    if (reachable && !this._wasReachable) this.sendAt({ at: 'reached' });
    this._wasReachable = reachable;
    await this._telling;
  }

  override onPersonActed(verb: string): void {
    this.sendAt({ at: 'acted', verb });
  }

  override onClientFact(key: string): void {
    this.sendAt({ at: 'client', key });
  }

  /** What the person chose for this app goes with it to another body of theirs. */
  @CallSecurity(SecurityPolicies.SelfOnly)
  forkSlice_Notify(): AppChoices {
    return { level: this._notifyLevel, forwardedSince: this._forwardedSince };
  }

  /** The body it was forked to takes their choices. */
  @CallSecurity(SecurityPolicies.SelfOnly)
  mergeSlice_Notify(slice: unknown): void {
    const choices = slice as AppChoices;
    this._notifyLevel = choices.level;
    this._forwardedSince = choices.forwardedSince;
  }

  /**
   * Authored: this app rides the field itself (the Exchange build, § 12.5).
   * Its verbs never ask the Exchange's works, and the dispatcher does not
   * gate them on reach: they ask the person's comms, which holds what cannot
   * go yet. Messages says yes; a rival messenger may.
   */
  ridesField = false;

  getRidesField(): boolean {
    return this.ridesField === true;
  }

  /**
   * Authored: this app is on the floor of every line — it can't be
   * uninstalled (the Exchange build: *can this leave someone unable to
   * talk?*). Messages and the Wallet say yes.
   */
  floor = false;

  isFloor(): boolean {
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
