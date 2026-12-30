/**
 * HasLineMixin — **this person has a line — the apps installed, the
 * credentials issued — and reaches it through what they bear.**
 *
 * The Exchange build (aether-devices-slate § 12; re-planned as W9): the
 * "account" is the character. A person HOSTS their apps (`AetherHostMixin`)
 * and HOLDS their aether credentials (`CredentialWalletMixin` — the payment
 * link, TPA clearance, the keychain, app licenses); there is no separate line
 * object. Both ride the body's own snapshot, and reach the person's other
 * bodies (a shade, a circle's wire body) by the fork slice `Line`, the way
 * contacts do. Nothing forked merges back.
 *
 * A phone, the guest's implant or a travel card is a CARRIER
 * (`LineCarrierMixin`): it shows the line. The rule *no working carrier, no
 * line* is asked explicitly, in two places:
 * - **running an app's verb** — `appRefusal(app)`, asked by the dispatcher;
 * - **presenting a credential** — `presentCredential(kind, reader)`, asked
 *   by every lock, till and terminal. Issuers write the credential directly.
 *
 * Composed on `Avatar` — every player body. ⚠ Never on an NPC (`Cast`,
 * `Extra`): NPCs have no line, and pay with physical cards.
 *
 * The carriers are DERIVED, the way the conferral substrate finds a borne
 * augment: what the body's slots hold, and the carried goods whose verbs sit
 * on its recency stack (every good lends `ring` outward). Nothing registers
 * itself.
 *
 * ⭐ **The line keeps a list** (the inbox build, D7, D8): what every app on it
 * told this person, Messages first. The list is the line's, never a phone's: a
 * lost phone loses nothing, and reading it takes any carrier that works. An
 * app files on it through {@link HasLine.takeNotification}, as itself, and the
 * entries are kept under the person's home by the social logic.
 */

import type { FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { CommandContributions } from '../../api/command';
import { CommandApi } from '../../api/command';
import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';
import { AppApi } from '../../api/app';
import { PlayerApi } from '../../api/player';
import { SandboxApi } from '../../api/sandbox';
import { WorldClockApi } from '../../api/worldclock';
import { MessageApi } from '../../api/message';
import { Mml } from '../../api/mml';
import { PersistableApi } from '../../api/persistable';
import { ExecutionContextApi } from '../../api/execution-context';
import { GrammarApi, type NameAnswer } from '../../api/grammar';
import { AppSettingKeys } from '../config/AppSettings';
import { SettingTypes, type SettingsSchemaEntry } from '../shell/Environment';
import { Money } from '../banking/Money';
import { Refusal, type RefusalFacts } from '../errors';
import { SecurityError } from '../security/errors';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';
import type { AetherHost } from './AetherHost';
import type { CredentialByKind, CredentialWallet } from '../credential/CredentialWallet';
import type { CredentialKind, LicenseState, SerializedCredential } from '../credential/Credential';
import type { AetherHosted } from './AetherHosted';
import type { LineAlert, LineCarrier, LineNotice } from './LineCarrier';
import type { AppWorks } from './AppWorks';
import { LineReach, type BlockedCarrier } from './LineReach';
import { SocialApi } from '../../api/social';
import { SubscriptionApi } from '../../api/subscription';
import { SUBSCRIPTION_SOURCES } from '@saxonberg/types';
import type { Notice, NoticeFact } from '../social/Notice';
import type { StoreApp, LicenseKind } from '../../platform/idea/AppStore';
import App from '../../platform/idea/App';

/**
 * ⭐ Who may change what a person's line runs and holds (#191) — a
 * participant contract: the person themself (their own commands reach here
 * through their own body: renewal at the next command, the fork merge), the
 * `apps` verbs, and the system root. Never anyone else holding a reference.
 */
const LineWriters = SecurityPolicies.AnyOf(
  SecurityPolicies.SelfOnly,
  SecurityPolicies.SystemRoot,
  SecurityPolicies.FromModule('/platform/idea/cmd/device/Apps*Controller'),
);

/** Who may tell a person something in their line's name: an app that is on it. */
const AnAppOnIt = SecurityPolicies.AnyOf(
  SecurityPolicies.NobodyActing,
  SecurityPolicies.FromMixin('AetherHostedMixin', {
    where: (app, person) => (person as AetherHost).hostsApp(app as Stuff),
  }),
);

/** Who hands the line a notification: an app that is on it, for itself and no other app. */
const ThatAppItself = SecurityPolicies.FromMixin('AetherHostedMixin', {
  where: (app, person, _method, args) =>
    (person as AetherHost).hostsApp(app as Stuff) && (args[0] as Stuff | undefined)?.stuffId === (app as Stuff).stuffId,
});

/** The line's own upkeep, asked by itself or by the logic that keeps its list. */
const LineUpkeep = SecurityPolicies.AnyOf(
  SecurityPolicies.SelfOnly,
  SecurityPolicies.FromModule('/platform/idea/api/SocialLogic#SocialLogic'),
);

/** An app's key is the last segment of its row path (`…/app/messages`). */
function keyOf(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

/** What each listed App row gives — its name and its verbs — read once per row. */
const APP_VERBS: Map<string, { name: string; verbs: readonly string[] }> = new Map();

/** A game day, in game seconds — a subscription's term is counted in them. */
const GAME_DAY_S = 86_400;

/** One installed app as `apps` shows it. */
export interface StoreInstalled {
  readonly path: string;
  readonly name: string;
  /** `lapsed` when its subscription is past its term. */
  readonly license: LicenseState;
  /** The listing it was bought from, as `apps install` types it, when it was bought. */
  readonly listing?: string;
}

/** One app the store offers that the line does not run. */
export interface StoreOffered {
  /** What `apps install <key>` types — the shortest unique suffix of the listing's path. */
  readonly key: string;
  /** The App row it installs. */
  readonly path: string;
  /** The price in z (0 free). */
  readonly price: number;
  /** How it is sold. */
  readonly license: LicenseKind;
  /** A subscription's term in game days. */
  readonly termDays: number;
  /** A license already held for it (reinstalling is free). */
  readonly held: boolean;
}

/** What installing an app would cost, before any money moves. */
export interface InstallQuote {
  readonly ok: true;
  readonly path: string;
  /** The listing it is sold from, or `null` for an installed app no listing names. */
  readonly listing: StoreApp | null;
  /** It is already on the line and runs (nothing to do). */
  readonly already: boolean;
  /** What is due now, or `null` — free, or a license already held. */
  readonly due: Money | null;
  /** It renews a lapsed subscription. */
  readonly renewal: boolean;
}

/** What `apps` prints: the line's apps, then the store. */
export interface StoreView {
  readonly installed: readonly StoreInstalled[];
  readonly offered: readonly StoreOffered[];
}

/** Why the line will not do an act — its reason row words it. */
export interface LineRefusal {
  readonly ok: false;
  readonly reason: string;
  readonly facts: RefusalFacts;
  /** Never set on a refusal: {@link PriceMoved}'s mark. */
  readonly moved?: undefined;
}

/** A refusal answered by the line. */
/**
 * The price moved between the prompt and the purchase (#191): nothing was
 * bought, and `moved` is the new quote, to be asked again. Not a refusal —
 * nobody is told it; the question is put again.
 */
export interface PriceMoved {
  readonly ok: false;
  readonly moved: InstallQuote;
}

function refused(reason: string, facts: RefusalFacts): LineRefusal {
  return { ok: false, reason, facts };
}

/** What an install did. */
export interface InstallDone {
  readonly ok: true;
  readonly app: Stuff & AetherHosted;
  /** It was already on the line. */
  readonly already: boolean;
}

/** What an uninstall did. */
export interface UninstallDone {
  readonly ok: true;
  readonly name: string;
}

/** What the list answers: its entries, newest first, or why it cannot be read now. */
export type NotificationsRead = { readonly ok: true; readonly entries: readonly Notice[] } | LineRefusal;

/** What reading it answers: how many were marked, and the one named. */
export type NotificationsMarked =
  | { readonly ok: true; readonly marked: number; readonly entry: Notice | null }
  | LineRefusal;

/** An app as a screen shows it: its name, and what opens it. */
export interface HomeApp {
  /** Its row's path. */
  readonly path: string;
  readonly name: string;
  /** Its subscription is past its term. */
  readonly lapsed?: true;
  /** The command that opens it, when its row names one. */
  readonly opens?: string;
  /** Else what it gives to type, and what each does. */
  readonly commands: { verb: string; description: string }[];
}

/**
 * What a screen this person reads their line on shows: what their apps told
 * them, then the apps; or, when none can show it now, why not and the fix.
 */
export interface HomeScreen {
  /** What they read it on: the first carrier that works, by its own name. Absent when nothing is looked at. */
  readonly heading?: string;
  readonly refusal?: Mml;
  readonly entries: readonly Notice[];
  readonly apps: readonly HomeApp[];
}

/** The `Line` fork slice: what a person's other body is handed. */
interface LineSlice {
  installedApps: string[];
  credentials: SerializedCredential[];
  /** What an app says goes with it to another body (its own fork slices), by its row path. */
  apps: Record<string, Record<string, unknown>>;
}

/** The public shape of a person with a line: a host of apps and a holder of credentials. */
export interface HasLine extends AetherHost, CredentialWallet {
  /** Find the Exchange's works, relink the payment credential, renew what is due. Idempotent. */
  openLine(): Promise<void>;
  /** ⭐ How the line reaches this person right now, for `reader` (`null`: their own use). */
  lineReach(reader?: Stuff | null): LineReach;
  /** Why `app`'s verb will not run now — reach first, then the works, then the license — or `null`. */
  appRefusal(app: Stuff & AetherHosted): Refusal | null;
  /** The aether sense active with no working borne tuner conferring it (a shade). */
  tunedByNature(): boolean;
  /**
   * ⭐ Tell this person what an app has come to (a timer run out, an alarm):
   * by one carrier that shows their line, one they feel before one the room
   * hears. `false` when it could not reach them now — nobody is there, no
   * carrier works, or it is a silent screen and they are asleep — and the app
   * still owes it.
   */
  alert(notice: LineNotice): boolean;
  /** Can something that comes over the line, on `topic`, be shown to this person now? */
  canBeShown(topic?: string): boolean;
  /** One use of the line: every working carrier that runs on a battery spends it (a message sent or shown). */
  spendLineUse(): void;
  /**
   * ⭐ An app on this line tells its person something: `key`, one of what its
   * row declares, with the facts its words need. Kept on the line's list, and
   * shown at once as they chose. Only the app itself may file, only on a line
   * that hosts it.
   */
  takeNotification(app: Stuff & AetherHosted, key: string, facts: Readonly<Record<string, NoticeFact>>): Promise<void>;
  /** What the apps told this person, newest first: all of them, or `app`'s alone. Refused while nothing shows the line. */
  notifications(app?: (Stuff & AetherHosted) | null): Promise<NotificationsRead>;
  /** Mark read the entry that listing numbers `which` (from 1), or `all` the unread ones. */
  readNotifications(which: string, app?: (Stuff & AetherHosted) | null): Promise<NotificationsMarked>;
  /** The home screen of whatever shows their line: what the apps said, and the apps. */
  homeScreen(): Promise<HomeScreen>;
  /** Something was filed at `atMs` that could not be shown: said when the line can show again. `null`: they have been told the count. */
  noteWaiting(atMs: number | null): void;
  /** Is something waiting that could be shown now? */
  hasWaitingToSay(): boolean;
  /** Say how many notifications waited, once, now that the line can show them. */
  sayWhatWaited(): Promise<void>;
  /** The carriers borne, working or not. */
  getCarriers(): readonly (Stuff & LineCarrier)[];
  /** The Exchange's works, or `null` with no exchange pack. */
  getWorks(): (Stuff & AppWorks) | null;
  offered(): Promise<readonly StoreOffered[]>;
  appGiving(verb: string): Promise<{ name: string; key: string } | null>;
  appNamed(text: string, among: 'installed' | 'any'): Promise<NameAnswer<string>>;
  storeView(): Promise<StoreView>;
  licenseStates(): { listing: string; kind: 'owned' | 'subscription'; state: LicenseState }[];
  quoteInstall(path: string): Promise<InstallQuote | LineRefusal>;
  /**
   * Install the app at `path`. With `confirmed` — the due a person said yes
   * to (`null`: free) — an install whose price has moved since buys nothing
   * and answers {@link PriceMoved} with the new quote, to be asked again.
   */
  install(path: string, confirmed?: Money | null): Promise<InstallDone | LineRefusal | PriceMoved>;
  /** Uninstall the app at `path` (its full row path). */
  uninstall(path: string): Promise<UninstallDone | LineRefusal>;
  unknownApp(typed: string): Promise<LineRefusal>;
  nameOf(path: string): string;
  hasRenewalDue(): boolean;
  renewDue(): Promise<void>;
  setLicenseTerm(listing: string, paidThroughS: number): Promise<boolean>;
}

/**
 * ⚠ Composed OVER `AetherHostMixin` and `CredentialWalletMixin` (`Avatar`'s
 * chain composes them beneath it): its base already hosts and holds. One
 * ABSTRACT construct signature, not `MixinConstructor`'s union — the union
 * drops the base's members (see `NestingConstructor`) — because `Avatar`'s
 * chain runs through the abstract `Character`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type LineBase = abstract new (...args: any[]) => Stuff & AetherHost & CredentialWallet;

// mixin-order: outside CredentialWalletMixin -- defaultCredentialKinds, presentCredential: this layer's answer stands over the inner one's
export function HasLineMixin<TBase extends LineBase>(Base: TBase) {
  abstract class HasLineMixin extends Base implements HasLine {
    static _mixinName = 'HasLineMixin';

    /** `apps` and `notifications` are the person's verbs: their line, whatever carries it. */
    static commandContributions: CommandContributions = {
      self: ['platform/cmd/device/apps.yaml', 'platform/cmd/device/notifications.yaml'],
      peers: [],
      environment: [],
    };

    /** A person is born holding an (empty) payment link, a floored travel record, an (empty) keychain and no licenses. */
    static defaultCredentialKinds: readonly CredentialKind[] = ['payment', 'travel', 'key', 'license'];

    static settings: SettingsSchemaEntry[] = [
      {
        key: 'phone.alerts',
        type: SettingTypes.Enum,
        enumValues: ['aloud', 'vibrate', 'silent'],
        default: 'aloud',
        description:
          'How your phone tells you an alarm or a timer. `aloud` rings, and the ' +
          'room hears it; `vibrate` is felt by you and nobody else; `silent` ' +
          'shows on the screen only.',
      },
    ];

    static fieldMeta: FieldMeta = {
      // The Exchange's works — weak: a singleton nobody owns through a person.
      _works: { ref: 'instance', lifetime: 'weak' },
    };

    /** The works found at `openLine` (`exchange.worksPath`), or `null`. Runtime. */
    private _works: (Stuff & AppWorks) | null = null;

    /** Since when something has waited unshown (wall-clock ms), or `null`. Runtime: signing in tells the count itself. */
    private _waitingSinceMs: number | null = null;

    /** Subscriptions already tried at their current term's end — one attempt (and one word) each. Runtime. */
    private _renewalTried: Set<string> = new Set();

    /**
     * Every listing's path as the store last answered it — what a printed
     * listing word is the shortest unique suffix AMONG (paths W4), so a sync
     * line (a lapsed app's refusal) names a listing as `apps install` takes
     * it. Runtime: refreshed by every store read.
     */
    private _listingPaths: readonly string[] = [];

    /* ── the line, and how it reaches you ── */

    async openLine(): Promise<void> {
      this._works = await this.findWorks();
      const id = (this as unknown as Stuff).getIdentityPath();
      if (id) {
        const { BankingApi } = await import('../../api/banking');
        const pay = this.ensureCredential('payment');
        for (const accountId of await BankingApi.accountIdsOf(id)) pay.linkAccount(accountId);
      }
      await this.renewDue();
    }

    /** The Exchange's works, by the setting `exchange.worksPath`, or `null` (no exchange pack). */
    private async findWorks(): Promise<(Stuff & AppWorks) | null> {
      let path = '';
      try {
        path = AppApi.setting(AppSettingKeys.exchangeWorksPath) || '';
      } catch {
        // @quiet settings unwarmed (unit fixtures): no works, free apps only.
        return null;
      }
      if (!path) return null;
      const works = await StuffApi.singleton<Stuff>(path).catch(() => null);
      return works !== null && MixinApi.isAppWorks(works) ? works : null;
    }

    getWorks(): (Stuff & AppWorks) | null {
      return this._works !== null && !this._works.isDestroyed() ? this._works : null;
    }

    /**
     * ⭐ The works, FOUND AGAIN where money is about to move (#191): the
     * reference kept at `openLine` goes stale when the Exchange is reloaded or
     * replaced, and a priced install, a renewal or "the works are down" must
     * answer to the works as they stand now, not as they stood at login.
     */
    private async currentWorks(): Promise<(Stuff & AppWorks) | null> {
      this._works = await this.findWorks();
      return this._works;
    }

    lineReach(reader: Stuff | null = null): LineReach {
      const me = this as unknown as Stuff;
      const through: (Stuff & LineCarrier)[] = [];
      const blocked: BlockedCarrier[] = [];
      for (const carrier of this.getCarriers()) {
        const why = carrier.lineRefusalFor(me, reader);
        if (why === null) through.push(carrier);
        else blocked.push({ carrier, why });
      }
      const byNature = through.length === 0 && this.tunedByNature();
      return new LineReach(through, byNature, blocked);
    }

    /**
     * ⭐ A person's wallet presents a credential only while something they
     * bear shows their line to `reader` (the Exchange build, R3) — a dead
     * phone's keychain opens no door. Issuers write `ensureCredential`
     * directly and need no carrier.
     *
     * @nothing no carrier shows the line to this reader.
     */
    override presentCredential<K extends CredentialKind>(
      kind: K,
      reader: Stuff | null,
    ): CredentialByKind[K] | undefined {
      return this.lineReach(reader).ok() ? this.getCredential(kind) : undefined;
    }

    /**
     * Why `app`'s verb will not run now — reach first, then the works, then
     * the license — or `null`.
     *
     * @nothing the app rides the field, or reaches and runs.
     */
    appRefusal(app: Stuff & AetherHosted): Refusal | null {
      // ⭐ An app that rides the field (Messages) is never gated here: its
      // verbs ask the person's comms, which HOLDS a line that cannot go yet
      // and sends it when it can (held, never silent — D8).
      if (app instanceof App && app.ridesTheField()) return null;
      const why = this.lineReach(null).refusal(app);
      if (why !== null) return why;
      const works = this.getWorks()?.worksRefusal(app.getAppName()) ?? null;
      if (works !== null) return works;
      const licenses = this.getCredential('license');
      const license = licenses?.forApp(app.getTemplatePath() ?? '');
      if (license && licenses!.stateOf(license.listing, this.nowS()) === 'lapsed') {
        return new Refusal('license-lapsed', { app: app.getAppName(), listing: this.listingWord(license.listing) });
      }
      return null;
    }

    tunedByNature(): boolean {
      const me = this as unknown as Stuff;
      if (!MixinApi.isActive(me, 'AetherMixin')) return false;
      // Tuned, and no borne device is what tunes it: tuned by nature.
      return !this.borne().some(
        (a) =>
          MixinApi.isAugment(a) &&
          a.conferralRefusal() === null &&
          a.confers().includes('AetherMixin'),
      );
    }

    @CallSecurity(AnAppOnIt)
    alert(notice: LineNotice): boolean {
      const me = this as unknown as Stuff;
      if (MixinApi.isHasInteractive(me) && !me.isConnected()) return false;
      if (MixinApi.isVitals(me) && !['conscious', 'asleep'].includes(me.getConsciousness())) return false;
      const reach = this.lineReach(null);
      const by = (how: LineAlert): (Stuff & LineCarrier) | undefined => reach.through.find((c) => c.alertsFor(me) === how);
      const carrier = by('felt') ?? by('sound') ?? by('known');
      if (carrier !== undefined) return carrier.alert(me, notice);
      if (!reach.byNature) return false;
      MessageApi.scene(me).topic('session.notice').toSelf(Mml.compose`Your clock: ${notice.about}.`).send();
      return true;
    }

    canBeShown(topic = 'session.notice'): boolean {
      const me = this as unknown as Stuff;
      // Somebody in a circle is at the other end of the body they left: what
      // reaches it is forwarded to them.
      const played = PlayerApi.isAvatarStuff(me) ? (SandboxApi.activeBodyFor(me.getPlayerId()) ?? me) : me;
      if (MixinApi.isHasInteractive(played) && !played.isConnected()) return false;
      if (!this.lineReach(null).ok()) return false;
      return !MixinApi.isComms(me) || me.receptionRefusal({ topic }) === null;
    }

    @CallSecurity(LineUpkeep)
    spendLineUse(): void {
      const at = this.nowS();
      for (const c of this.lineReach(null).through) {
        if (MixinApi.isBattery(c)) c.spendUse(at, (this as unknown as Stuff).stuffId);
      }
    }

    /* ── the list ── */

    @CallSecurity(ThatAppItself)
    async takeNotification(
      app: Stuff & AetherHosted,
      key: string,
      facts: Readonly<Record<string, NoticeFact>>,
    ): Promise<void> {
      const who = (this as unknown as Stuff).getIdentityPath();
      const path = app.getTemplatePath();
      // A body that is nobody's has no list; an app has a row or was never installed.
      if (who === null || path === null) return;
      await SocialApi.notification(who, { app: path, key, facts });
    }

    /**
     * Why the list cannot be read now, in the words of whichever verb asked.
     *
     * @nothing the line shows it: there is nothing to refuse.
     */
    private listRefusal(app: (Stuff & AetherHosted) | null): LineRefusal | null {
      const me = this as unknown as Stuff;
      const reach = this.lineReach(null);
      const what = app ?? 'Notifications';
      const why = reach.refusal(what);
      if (why !== null) return refused(why.reason, why.facts);
      // A phone is read with your eyes: a sleeper reads only what they know straight.
      if (!reach.needsEyes() || !MixinApi.isVitals(me) || me.getConsciousness() !== 'asleep') return null;
      return refused('aether-asleep', {
        app: typeof what === 'string' ? what : what.getAppName(),
        carrier: reach.nameOf(reach.through[0]!),
      });
    }

    @CallSecurity(SecurityPolicies.TheirOwnAct)
    async notifications(app: (Stuff & AetherHosted) | null = null): Promise<NotificationsRead> {
      const refusal = this.listRefusal(app);
      if (refusal !== null) return refusal;
      const who = (this as unknown as Stuff).getIdentityPath();
      return { ok: true, entries: who === null ? [] : await SocialApi.phoneList(who, app?.getTemplatePath() ?? null) };
    }

    @CallSecurity(SecurityPolicies.TheirOwnAct)
    async readNotifications(which: string, app: (Stuff & AetherHosted) | null = null): Promise<NotificationsMarked> {
      const refusal = this.listRefusal(app);
      if (refusal !== null) return refusal;
      const who = (this as unknown as Stuff).getIdentityPath();
      const answer = who === null ? null : await SocialApi.readPhone(who, which, app?.getTemplatePath() ?? null);
      if (answer !== null) return answer;
      return refused(app === null ? 'notification-no-entry' : 'message-no-entry', { which });
    }

    @CallSecurity(LineUpkeep)
    async homeScreen(): Promise<HomeScreen> {
      const refusal = this.listRefusal(null);
      if (refusal !== null) {
        const said = await CommandApi.wordReason(refusal.reason, refusal.facts);
        if (said === null) throw new Error(`HasLine: no reason row '${refusal.reason}'`);
        return { refusal: said.line, entries: [], apps: [] };
      }
      const who = (this as unknown as Stuff).getIdentityPath();
      const reach = this.lineReach(null);
      const on = reach.through[0];
      return {
        ...(on === undefined ? {} : { heading: GrammarApi.cap(reach.nameOf(on)) }),
        entries: who === null ? [] : await SocialApi.phoneList(who, null),
        apps: this.homeApps(),
      };
    }

    /** Every app on the line, in the order `apps` prints. */
    private homeApps(): HomeApp[] {
      const running = new Map(this.getHostedApps().map((a) => [a.getTemplatePath(), a]));
      const licenses = this.getCredential('license');
      return this.getInstalledApps().map((path) => {
        const app = running.get(path);
        const license = licenses?.forApp(path);
        const opens = app instanceof App ? app.getOpens() : null;
        return {
          path,
          name: this.nameOf(path),
          ...(license && licenses!.stateOf(license.listing, this.nowS()) === 'lapsed' ? { lapsed: true as const } : {}),
          ...(opens === null ? {} : { opens }),
          commands:
            app === undefined
              ? []
              : CommandApi.collectSelfDefs(app.constructor).map((d) => ({ verb: d.getPrimaryVerb(), description: d.description })),
        };
      });
    }

    @CallSecurity(LineUpkeep)
    noteWaiting(atMs: number | null): void {
      this._waitingSinceMs = atMs === null ? null : (this._waitingSinceMs ?? atMs);
    }

    hasWaitingToSay(): boolean {
      return this._waitingSinceMs !== null && this.canBeShown();
    }

    @CallSecurity(LineUpkeep)
    async sayWhatWaited(): Promise<void> {
      const since = this._waitingSinceMs;
      const who = (this as unknown as Stuff).getIdentityPath();
      if (since === null || who === null || !this.canBeShown()) return;
      this._waitingSinceMs = null;
      const waited = (await SocialApi.phoneList(who, null)).filter((n) => n.isUnread() && n.getAt() >= since).length;
      if (waited === 0) return;
      const said = await CommandApi.wordReason('notify-waited', { count: waited });
      if (said === null) throw new Error("HasLine: no reason row 'notify-waited'");
      MessageApi.scene(this as unknown as Stuff)
        .topic(said.topic)
        .tags([MessageApi.Tags.Privacy.Private])
        .toSelf(said.line)
        .send();
    }

    getCarriers(): readonly (Stuff & LineCarrier)[] {
      return this.borne().filter((o): o is Stuff & LineCarrier => MixinApi.isLineCarrier(o));
    }

    /**
     * What this body bears: what its slots hold, and the carried things
     * whose verbs sit on its recency stack.
     */
    private borne(): Stuff[] {
      const me = this as unknown as Stuff;
      const out: Stuff[] = [];
      const add = (o: Stuff): void => {
        if (!out.includes(o)) out.push(o);
      };
      if (MixinApi.isSlotted(me)) {
        for (const occupants of me.getAllOccupants().values()) {
          for (const o of occupants) add(o);
        }
      }
      if (MixinApi.isCommandGiver(me)) {
        for (const o of me.getCommandSources('environment')) add(o);
      }
      return out;
    }

    /* ── the fork slice: a person's other bodies get the line ── */

    @CallSecurity(SecurityPolicies.SelfOnly)
    forkSlice_Line(): unknown {
      const slice: LineSlice = {
        installedApps: [...this.getInstalledApps()],
        credentials: this.getCredentials().map((c) => c.toData()),
        apps: Object.fromEntries(
          this.getHostedApps().flatMap((app) => {
            const at = app.getTemplatePath();
            return at && MixinApi.isForkable(app) ? [[at, app.collectForkSlices()]] : [];
          }),
        ),
      };
      return slice;
    }

    @CallSecurity(LineWriters)
    mergeSlice_Line(slice: unknown): Promise<void> | void {
      if (typeof slice !== 'object' || slice === null) return;
      const s = slice as Partial<LineSlice>;
      // Host-internal: the wallet's persistence accessor, on this same body.
      if (Array.isArray(s.credentials)) {
        (this as unknown as { credentials: SerializedCredential[] }).credentials = s.credentials.map((c) => ({ ...c }));
      }
      if (!Array.isArray(s.installedApps)) return;
      // ⭐ A merge that drops an app drops it as an uninstall does (broadcast
      // D61): each running app the character's list no longer names is asked
      // to let go first. One that refuses (Rodney on air) is KEPT, and said —
      // a reconcile never yanks a live broadcast or leaks what an app keeps
      // outside its instance (its stream tokens).
      const wanted = [...s.installedApps];
      return (async () => {
        for (const running of [...this.getHostedApps()]) {
          const at = running.getTemplatePath();
          if (!at || wanted.includes(at) || !(running instanceof App)) continue;
          const refusal = await running.releaseForUninstall();
          if (refusal) {
            wanted.push(at);
            console.warn(`HasLine: a merge kept ${at} on ${this.getTemplatePath() ?? this.stuffId} — it refused to leave (${refusal.reason}).`);
          }
        }
        await this.setInstalledApps(wanted);
        for (const app of this.getHostedApps()) {
          const state = s.apps?.[app.getTemplatePath() ?? ''];
          if (state !== undefined && MixinApi.isForkable(app)) await app.applyForkedState(state);
        }
      })();
    }

    /* ── the store ── */

    /** Every listing in the store. */
    private async listings(): Promise<StoreApp[]> {
      const { TemplateApi } = await import('../../api/template');
      const all = await TemplateApi.appStore().published();
      this._listingPaths = all.map((l) => l.listing);
      return all;
    }

    /** What `apps install` types for the listing at `listing`: the shortest suffix of its path that names it alone. */
    private listingWord(listing: string): string {
      return GrammarApi.shortestSuffix(listing, this._listingPaths);
    }

    /** The listing that sells the App row `path`, or `null`. */
    private async listingFor(path: string): Promise<StoreApp | null> {
      return (await this.listings()).find((l) => l.path === path) ?? null;
    }

    async offered(): Promise<readonly StoreOffered[]> {
      const installed = this.getInstalledApps();
      const now = this.nowS();
      const licenses = this.getCredential('license');
      return (await this.listings())
        .filter((a) => !installed.includes(a.path))
        .map((a) => ({
          key: this.listingWord(a.listing),
          path: a.path,
          price: a.price,
          license: a.license,
          termDays: a.termDays,
          held: licenses?.stateOf(a.listing, now) === 'held',
        }));
    }

    /**
     * ⭐ The store app that gives `verb`, when this person does not run it —
     * so a verb typed for an app you uninstalled names the app and how to get
     * it, instead of *I don't understand*. Each listed row is read once (a
     * clone, its verbs, destroyed), then remembered.
     *
     * @nothing no app the store lists gives that verb.
     */
    async appGiving(verb: string): Promise<{ name: string; key: string } | null> {
      const installed = this.getInstalledApps();
      for (const listing of await this.listings()) {
        if (installed.includes(listing.path)) continue;
        let known = APP_VERBS.get(listing.path);
        if (known === undefined) {
          const app = await StuffApi.clone<Stuff & AetherHosted>(listing.path).catch(() => null);
          if (app === null) continue;
          const verbs = CommandApi.collectSelfDefs(app.constructor).map((d) => d.getPrimaryVerb());
          known = { name: app.getAppName(), verbs };
          APP_VERBS.set(listing.path, known);
          StuffApi.destruct(app);
        }
        if (known.verbs.includes(verb)) return { name: known.name, key: this.listingWord(listing.listing) };
      }
      return null;
    }

    /**
     * ⭐ The app a player's words name (naming overhaul D-C5 rule 5) — by the
     * listing's word (`testbed-plus`), the row's key (`plus`) or the running
     * name (`Plus`), through the one rule. Paths.
     */
    async appNamed(text: string, among: 'installed' | 'any'): Promise<NameAnswer<string>> {
      const listings = await this.listings();
      const installed = this.getInstalledApps();
      const pool = among === 'installed' ? [...installed] : [...new Set([...installed, ...listings.map((l) => l.path)])];
      return GrammarApi.nameAmong(
        text,
        pool.map((path) => {
          const listing = listings.find((l) => l.path === path);
          const words = [keyOf(path), this.nameOf(path), ...(listing ? [listing.key] : [])];
          return {
            value: path,
            keywords: [...new Set(words.flatMap((w) => [w.toLowerCase(), w.toLowerCase().replace(/-/g, ' ')]))],
            title: listing?.key ?? this.nameOf(path),
          };
        }),
      );
    }

    async storeView(): Promise<StoreView> {
      const now = this.nowS();
      const licenses = this.getCredential('license');
      return {
        installed: this.getInstalledApps().map((path) => {
          const l = licenses?.forApp(path);
          return {
            path,
            name: this.nameOf(path),
            license: l ? licenses!.stateOf(l.listing, now) : 'none',
            ...(l ? { listing: this.listingWord(l.listing) } : {}),
          };
        }),
        offered: await this.offered(),
      };
    }

    licenseStates(): { listing: string; kind: 'owned' | 'subscription'; state: LicenseState }[] {
      const licenses = this.getCredential('license');
      if (!licenses) return [];
      const now = this.nowS();
      return licenses
        .getLicenses()
        .map((l) => ({ listing: this.listingWord(l.listing), kind: l.kind, state: licenses.stateOf(l.listing, now) }));
    }

    nameOf(path: string): string {
      const running = this.getHostedApps().find((a) => a.getTemplatePath() === path);
      return running ? running.getAppName() : keyOf(path);
    }

    /** Game seconds now. */
    private nowS(): number {
      return Math.floor(WorldClockApi.getNow().value);
    }

    /** A shade is incorporeal: a ghost cannot spend (the owner, 2026-10-01; R8). */
    private cannotSpend(): boolean {
      return MixinApi.isIncorporeal(this as unknown as Stuff);
    }

    /* ── installing is buying ── */

    /**
     * ⭐ What installing the app at `path` would cost — a pure read, every
     * refusal before any money moves (D6): an unknown app; a shade buying
     * (`shade-cannot-spend`, R8); a priced listing with no Exchange
     * (`no-exchange`); a price the buyer cannot pay (`app-unaffordable`).
     * Free, already running, or a license already held: nothing is due. A
     * lapsed subscription is quoted as its renewal.
     */
    async quoteInstall(path: string): Promise<InstallQuote | LineRefusal> {
      const listing = await this.listingFor(path);
      const installed = this.getInstalledApps().includes(path);
      if (!installed && listing === null) return this.unknownApp(keyOf(path));
      const state = listing ? (this.getCredential('license')?.stateOf(listing.listing, this.nowS()) ?? 'none') : 'none';
      const free = listing === null || listing.price === 0 || state === 'held';
      if (installed && (free || listing === null)) {
        return { ok: true, path, listing, already: true, due: null, renewal: false };
      }
      if (free) return { ok: true, path, listing, already: false, due: null, renewal: false };
      // The listing's price is posted in whole z; the due is minor (D14).
      const { BankingApi } = await import('../../api/banking');
      const due = BankingApi.money(listing!.price);
      if (this.cannotSpend()) return refused('shade-cannot-spend', { app: this.nameOf(path), price: `${listing!.price}z` });
      if ((await this.currentWorks()) === null) return refused('no-exchange', { app: this.nameOf(path) });
      if (!BankingApi.canSettle(due)) {
        return refused('app-unaffordable', { app: this.nameOf(path), price: `${listing!.price}z` });
      }
      return { ok: true, path, listing, already: false, due, renewal: state === 'lapsed' };
    }

    /**
     * Can this person be charged right now? Only by their own act (the
     * settlement charges the ACTOR — never let another's act pay for this
     * line), and only while something shows their line (no carrier, no
     * account at a till).
     */
    private canBeCharged(): boolean {
      const actor = ExecutionContextApi.getActor() as Stuff | null;
      return actor !== null && actor.stuffId === (this as unknown as Stuff).stuffId && this.lineReach(null).ok();
    }

    /**
     * Sell the license `listing` costs now, through the Exchange (the
     * publisher's leg, its cut, the makers' royalty — one charge). Returns a
     * `Refusal` when the sale cannot clear — raised BEFORE anything posts
     * (the settlement posts all its legs or none). ⚠ Anything thrown after
     * posting propagates as it is: it is never re-worded into "nothing was
     * charged".
     *
     * ⭐⭐ The license is CLAIMED before the sale (money-sweep D3): granted
     * first, with no await since it was read, so a second purchase of the
     * same term running meanwhile finds it held and charges nothing; a sale
     * that is refused puts the license back as it was.
     *
     * @nothing the license is held — bought by this call, or already.
     */
    private async buy(listing: StoreApp): Promise<Refusal | null> {
      const works = await this.currentWorks();
      if (works === null) return new Refusal('no-exchange', { app: this.nameOf(listing.path) });
      if (!this.canBeCharged()) return new Refusal('app-unaffordable', { app: this.nameOf(listing.path), price: `${listing.price}z` });
      const { BankingApi } = await import('../../api/banking');
      const price = BankingApi.money(listing.price);
      const licenses = this.ensureCredential('license');
      if (licenses.stateOf(listing.listing, this.nowS()) === 'held') return null;
      const prior = licenses.get(listing.listing);
      if (listing.license === 'subscription') {
        licenses.grant({
          listing: listing.listing,
          app: listing.path,
          kind: 'subscription',
          paidThroughS: this.nowS() + listing.termDays * GAME_DAY_S,
        });
      } else {
        licenses.grant({ listing: listing.listing, app: listing.path, kind: 'owned' });
      }
      const putBack = (): void => {
        if (prior) licenses.grant(prior);
        else licenses.revoke(listing.listing);
      };
      try {
        await works.sell({
          listing: this.listingWord(listing.listing),
          price,
          publisher: listing.publisher,
          makers: this.lineReach(null).makers(),
          reason: `app: ${this.nameOf(listing.path)}`,
        });
      } catch (err) {
        if (err instanceof Refusal) {
          putBack();
          return err;
        }
        throw err;
      }
      return null;
    }

    /**
     * Install the app at `path`: quote it again, settle what is due, issue
     * the license, then install. A sale that does not clear installs nothing
     * (`app-unaffordable`); one that does is captured at once — a license
     * never trails the ledger.
     */
    @CallSecurity(LineWriters)
    async install(path: string, confirmed?: Money | null): Promise<InstallDone | LineRefusal | PriceMoved> {
      const quote = await this.quoteInstall(path);
      if (!quote.ok) return quote;
      // ⭐ The price said yes to is the price paid (#191): a listing whose
      // price moved since the prompt is not bought — the caller asks again.
      if (confirmed !== undefined && (quote.due?.minor ?? 0) !== (confirmed?.minor ?? 0)) {
        const moved: PriceMoved = { ok: false, moved: quote };
        return moved;
      }
      if (quote.due !== null && quote.listing !== null) {
        // A sale that does not clear (no account linked, too little in it,
        // another's act, no carrier) has moved nothing, and says so.
        if ((await this.buy(quote.listing)) !== null) {
          return refused('app-unaffordable', { app: this.nameOf(path), price: `${quote.listing.price}z` });
        }
        // ⭐ Paid: the license is captured BEFORE the app stands up, so a
        // failure installing it never leaves a license trailing the ledger.
        await PersistableApi.captureHostOf(this as unknown as Stuff);
      }
      const app = await this.installApp(path);
      SubscriptionApi.poke(SUBSCRIPTION_SOURCES.notifications, this as unknown as Stuff);
      if (quote.due !== null) await PersistableApi.captureHostOf(this as unknown as Stuff);
      return { ok: true, app, already: quote.already && !quote.renewal };
    }

    /**
     * Uninstall the app at `path` — its full row path (#191: a leaf two roots
     * share names two apps). Refuses an app on the floor (`app-floor`, the
     * app's own `floor`) and one not installed (`not-installed`).
     */
    @CallSecurity(LineWriters)
    async uninstall(path: string): Promise<UninstallDone | LineRefusal> {
      if (!this.getInstalledApps().includes(path)) return refused('not-installed', { app: keyOf(path) });
      const name = this.nameOf(path);
      const running = this.getHostedApps().find((a) => a.getTemplatePath() === path);
      if (running instanceof App && running.isFloorApp()) return refused('app-floor', { app: name });
      // ⭐ The app is asked first (broadcast G2/G3): it may refuse — Rodney
      // on air — or let go of what it keeps outside its instance.
      if (running instanceof App) {
        const refusal = await running.releaseForUninstall();
        if (refusal) return refused(refusal.reason, refusal.facts);
      }
      this.uninstallApp(path);
      // ⭐ What it told them goes with it, and nothing of any other app's.
      const who = (this as unknown as Stuff).getIdentityPath();
      if (who !== null) await SocialApi.clearApp(who, path);
      // What the app kept rode this person's record: save now, so a restart
      // does not hand the uninstalled app back.
      await PersistableApi.captureHostOf(this as unknown as Stuff);
      return { ok: true, name };
    }

    async unknownApp(typed: string): Promise<LineRefusal> {
      const offered = (await this.offered()).map((o) => o.key);
      return refused('unknown-app', {
        app: typed,
        offered: offered.length ? `The store has: ${offered.join(', ')}.` : 'The store has nothing else.',
      });
    }

    /* ── renewal ── */

    /** The installed subscriptions past their term not yet tried, as `listing@paidThrough`. */
    private dueUntried(): { listing: string; mark: string }[] {
      const licenses = this.getCredential('license');
      if (!licenses) return [];
      const installed = this.getInstalledApps();
      return licenses
        .due(this.nowS())
        .map((listing) => ({ listing, l: licenses.get(listing)! }))
        .filter(({ l }) => installed.includes(l.app))
        .map(({ listing, l }) => ({ listing, mark: `${listing}@${l.paidThroughS ?? 0}` }))
        .filter(({ mark }) => !this._renewalTried.has(mark));
    }

    hasRenewalDue(): boolean {
      return !this.cannotSpend() && this.dueUntried().length > 0;
    }

    /**
     * Try ONCE to renew each installed subscription past its term (D6), at
     * the listing's current price, through the Exchange — so the royalty is
     * paid again, to the carriers then. Success pays it through `now + term`
     * and tells the person; failure leaves it lapsed. A shade makes no
     * attempt (R8): its subscription reads lapsed until it has a body.
     */
    @CallSecurity(LineWriters)
    async renewDue(): Promise<void> {
      if (this.cannotSpend()) return;
      // Only by the person's own act, with their line shown (no renewal at
      // login, none charged to whoever else is acting): left untried, it is
      // attempted at their next command.
      if (!this.canBeCharged()) return;
      const due = this.dueUntried();
      if (due.length === 0 || (await this.currentWorks()) === null) return;
      // Marked tried at once: a renewal that does not clear is tried ONCE a
      // term and said once, never at every command after. (Two overlapping
      // purchases of one term are the license claim's to stop — `buy`.)
      for (const { mark } of due) this._renewalTried.add(mark);
      for (const { listing } of due) {
        const row = (await this.listings()).find((l) => l.listing === listing);
        if (!row || row.license !== 'subscription') continue;
        if ((await this.buy(row)) === null) {
          // ⭐ Captured at once (money-sweep W4): a renewal paid is never a
          // license a restart could lose while the next one is tried.
          await PersistableApi.captureHostOf(this as unknown as Stuff);
          this.tellSelf(`Your ${this.nameOf(row.path)} subscription renewed: ${row.price}z for ${row.termDays} days.`);
        } else {
          this.tellSelf(`Your ${this.nameOf(row.path)} subscription lapsed — your account couldn't cover ${row.price}z. \`apps install ${this.listingWord(listing)}\` renews it.`);
        }
      }
    }

    /**
     * Set the subscription bought from `listing` paid through `paidThroughS`
     * — the drive stages a term's end with it (`testharness stage`). Captured.
     *
     * ⚠ A staging seam ONLY: in a world somebody plays in it is refused
     * (it would be a free subscription forever). `@TestOnly` cannot mark an
     * instance method, so it asks the same question itself.
     */
    async setLicenseTerm(listing: string, paidThroughS: number): Promise<boolean> {
      const { SecurityApi } = await import('../../api/security');
      if (!SecurityApi.isTestEnvironment()) {
        throw new SecurityError('HasLine.setLicenseTerm is a test seam (`testharness stage`): refused in a world somebody plays in.');
      }
      // The stage names a listing as a person types it (`testbed-plus`); the license is its path.
      const { TemplateApi } = await import('../../api/template');
      const named = await TemplateApi.appStore().lookup(listing);
      const path = named.kind === 'one' ? named.one.listing : listing;
      const ok = this.getCredential('license')?.setPaidThrough(path, paidThroughS) ?? false;
      if (ok) await PersistableApi.captureHostOf(this as unknown as Stuff);
      return ok;
    }

    /** Say a line to this person. */
    private tellSelf(line: string): void {
      MessageApi.scene(this as unknown as Stuff).topic('act.deed').toSelf(Mml.fromMarkup(`\n${line}\n`)).send();
    }
  }
  return HasLineMixin;
}
