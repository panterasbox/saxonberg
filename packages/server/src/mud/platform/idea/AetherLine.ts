/**
 * AetherLine — **a person's line at the Exchange**: the one host of their
 * apps and the one holder of their aether credentials (the Exchange build,
 * aether-devices-slate § 12).
 *
 * One per player body, stood up by `HasLineMixin.openLine`, bound to its
 * person (`setAppUser`) for life. Its apps' verbs sit on that person's
 * command line once; whether one RUNS is asked at the match
 * (`HasLineMixin.appRefusal`): does a carrier show the line, are the works
 * up, is the license good.
 *
 * - **Hosting** is `AetherHostMixin` — the installed list and the live apps.
 * - **Credentials** are `CredentialWalletMixin` — the payment link, TPA
 *   clearance, the keychain (and, from the purchase wave, licenses).
 * - **The floor** (`floorApps`, authored on the row) can't be uninstalled:
 *   Messages and the Wallet.
 *
 * ⭐ Its record is the Exchange's, not the body's: a `line` document filed in
 * the Exchange's register through the kernel protocol `LineKeeper` (D1). With
 * no keeper standing it is a session line — the same object, never filed.
 *
 * Row: `/platform/idea/line`. Named `AetherLine`, not `Line`: bare `Line` is
 * taken twice (geometry, cordage); prose says *your line at the Exchange*.
 */

import { Idea } from '../../lib/stuff/Idea';
import { AetherHostMixin } from '../../lib/augmentation/AetherHost';
import { CredentialWalletMixin } from '../../lib/credential/CredentialWallet';
import type { CredentialKind } from '../../lib/credential/Credential';
import type { FieldMeta } from '../../lib/mixin';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { AetherHosted } from '../../lib/augmentation/AetherHosted';
import type { LineKeeper, LineRecord } from '../../lib/augmentation/LineKeeper';
import { AppApi } from '../../api/app';
import { AppSettingKeys } from '../../lib/config/AppSettings';
import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';
import { DiagnosticApi } from '../../api/diagnostics';
import { CommandApi } from '../../api/command';
import { WorldClockApi } from '../../api/worldclock';
import { MessageApi } from '../../api/message';
import { Mml } from '../../api/mml';
import { Money } from '../../lib/banking/Money';
import { GrammarApi, type NameAnswer } from '../../api/grammar';
import type { StoreApp, LicenseKind } from './AppStore';
import type { LicenseState } from '../../lib/credential/Credential';
import { Refusal, type RefusalFacts } from '../../lib/errors';
import { TemplatePaths } from '../../lib/paths';
import App from './App';

const AetherLineBase = CredentialWalletMixin(AetherHostMixin(Idea));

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
  /** The listing it was bought from, when it was bought. */
  readonly listing?: string;
}

/** One app the store offers that the line does not run. */
export interface StoreOffered {
  /** What `apps install <key>` types — the listing's word. */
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
}

/** A refusal answered by the line. */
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

export default class AetherLine extends AetherLineBase {
  static readonly TEMPLATE_PATH = TemplatePaths.line;

  /** A line is born holding an (empty) payment link, a floored travel record, an (empty) keychain and no licenses. */
  static defaultCredentialKinds: readonly CredentialKind[] = ['payment', 'travel', 'key', 'license'];

  static fieldMeta: FieldMeta = {
    floorApps: { persistent: true },
    // The Exchange's works this line files through — weak: the works are a
    // singleton nobody owns through a line.
    _keeper: { ref: 'instance', lifetime: 'weak' },
  };

  /** The keeper found at restore (`exchange.worksPath`), or `null` — a session line. Runtime. */
  private _keeper: (Stuff & LineKeeper) | null = null;

  /** Filings in order, one at a time. Runtime. */
  private _keeping: Promise<void> = Promise.resolve();

  /** Authored: the app row paths that can't be uninstalled. */
  floorApps: string[] = [];

  getFloorApps(): readonly string[] {
    return this.floorApps;
  }

  /** Is the app keyed `key` on the floor? */
  isFloorApp(key: string): boolean {
    return this.floorApps.some((p) => keyOf(p) === key);
  }

  /** Every listing in the store. */
  private async listings(): Promise<StoreApp[]> {
    const { TemplateApi } = await import('../../api/template');
    return TemplateApi.appStore().published();
  }

  /** The listing that sells the App row `path`, or `null`. */
  private async listingFor(path: string): Promise<StoreApp | null> {
    return (await this.listings()).find((l) => l.path === path) ?? null;
  }

  /** The app row paths the store offers that this line does not run. */
  async offered(): Promise<readonly StoreOffered[]> {
    const installed = this.getInstalledApps();
    const now = this.nowS();
    const licenses = this.getCredential('license');
    return (await this.listings())
      .filter((a) => !installed.includes(a.path))
      .map((a) => ({
        key: a.key,
        path: a.path,
        price: a.price,
        license: a.license,
        termDays: a.termDays,
        held: licenses?.stateOf(a.key, now) === 'held',
      }));
  }

  /**
   * ⭐ The store app that gives `verb`, when this line does not run it — so
   * a verb typed for an app you uninstalled (or never installed) names the
   * app and how to get it, instead of *I don't understand*. `null` when no
   * listed app gives it. Each listed row is read once (a clone, its verbs,
   * destroyed), then remembered.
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
      if (known.verbs.includes(verb)) return { name: known.name, key: listing.key };
    }
    return null;
  }

  /**
   * ⭐ The app a player's words name (naming overhaul D-C5 rule 5) — by the
   * listing's word (`testbed-plus`), the row's key (`plus`) or the running
   * name (`Plus`), through the one rule — among the `installed` apps, or
   * those and every app the store lists (`any`). Paths.
   */
  async appNamed(text: string, among: 'installed' | 'any'): Promise<NameAnswer<string>> {
    const listings = await this.listings();
    const installed = this.getInstalledApps();
    const pool = among === 'installed' ? [...installed] : [...new Set([...installed, ...listings.map((l) => l.path)])];
    return GrammarApi.nameAmong(
      text,
      pool.map((path) => {
        const listing = listings.find((l) => l.path === path);
        const key = keyOf(path);
        const words = [key, this.nameOf(path), ...(listing ? [listing.key] : [])];
        return {
          value: path,
          keywords: [...new Set(words.flatMap((w) => [w.toLowerCase(), w.toLowerCase().replace(/-/g, ' ')]))],
          title: listing?.key ?? this.nameOf(path),
        };
      }),
    );
  }

  /** What `apps` prints. */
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
          ...(l ? { listing: l.listing } : {}),
        };
      }),
      offered: await this.offered(),
    };
  }

  /** Every license on the line, with whether it is held or lapsed now — what `wallet` lists. */
  licenseStates(): { listing: string; kind: 'owned' | 'subscription'; state: LicenseState }[] {
    const licenses = this.getCredential('license');
    if (!licenses) return [];
    const now = this.nowS();
    return licenses.getLicenses().map((l) => ({ listing: l.listing, kind: l.kind, state: licenses.stateOf(l.listing, now) }));
  }

  /** Game seconds now. */
  private nowS(): number {
    return Math.floor(WorldClockApi.getNow().value);
  }

  /**
   * ⭐ What installing the app at `path` would cost — a pure read, every
   * refusal before any money moves (the Exchange build, D6): an unknown
   * app; a priced listing with no Exchange to sell it (`no-exchange`); a
   * price the buyer cannot pay (`app-unaffordable`). Free, already running,
   * or a license already held: nothing is due (reinstalling is free). A
   * lapsed subscription is quoted as its renewal.
   */
  async quoteInstall(path: string): Promise<InstallQuote | LineRefusal> {
    const listing = await this.listingFor(path);
    const installed = this.getInstalledApps().includes(path);
    if (!installed && listing === null) return this.unknownApp(keyOf(path));
    const state = listing ? (this.getCredential('license')?.stateOf(listing.key, this.nowS()) ?? 'none') : 'none';
    const free = listing === null || listing.price === 0 || state === 'held';
    if (installed && (free || listing === null)) {
      return { ok: true, path, listing, already: true, due: null, renewal: false };
    }
    if (free) return { ok: true, path, listing, already: false, due: null, renewal: false };
    const due = Money.of(listing!.price, await this.currency());
    if (this.getKeeper() === null) return refused('no-exchange', { app: this.nameOf(path) });
    const { BankingApi } = await import('../../api/banking');
    if (!BankingApi.canSettle(due)) {
      return refused('app-unaffordable', { app: this.nameOf(path), price: `${due.minor}z` });
    }
    return { ok: true, path, listing, already: false, due, renewal: state === 'lapsed' };
  }

  /** The compact currency — what an app is priced in. */
  private async currency(): Promise<string> {
    const { BankingApi } = await import('../../api/banking');
    return BankingApi.compactCurrency();
  }

  /**
   * Sell the license `listing` costs now, through the Exchange (the
   * publisher's leg, its cut, the makers' royalty — one charge), then
   * grant it. Throws the settlement's refusal when it cannot clear.
   */
  private async buy(listing: StoreApp): Promise<void> {
    const keeper = this.getKeeper();
    if (keeper === null) throw new Error('AetherLine.buy: no Exchange to sell it');
    const user = this.getAppUser();
    const makers = user !== null && MixinApi.isHasLine(user) ? user.lineReach(null).makers() : [];
    const price = Money.of(listing.price, await this.currency());
    await keeper.sell({
      listing: listing.key,
      price,
      publisher: listing.publisher,
      makers,
      reason: `app: ${this.nameOf(listing.path)}`,
    });
    const licenses = this.ensureCredential('license');
    if (listing.license === 'subscription') {
      licenses.grant({
        listing: listing.key,
        app: listing.path,
        kind: 'subscription',
        paidThroughS: this.nowS() + listing.termDays * GAME_DAY_S,
      });
    } else {
      licenses.grant({ listing: listing.key, app: listing.path, kind: 'owned' });
    }
  }

  /** The name a player reads for the app at `path`. */
  nameOf(path: string): string {
    const running = this.getHostedApps().find((a) => a.getTemplatePath() === path);
    return running ? running.getAppName() : keyOf(path);
  }

  /**
   * Install the app at `path`: quote it again, settle what is due (the
   * purchase or a lapsed subscription's renewal), issue the license, then
   * install — and file the line. A sale that does not clear installs
   * nothing (`app-unaffordable`). Idempotent for an app already running.
   */
  async install(path: string): Promise<InstallDone | LineRefusal> {
    const quote = await this.quoteInstall(path);
    if (!quote.ok) return quote;
    if (quote.due !== null && quote.listing !== null) {
      try {
        await this.buy(quote.listing);
      } catch {
        // @quiet a sale that does not clear — no account linked, too little
        // in it — has moved nothing (the settlement posts all its legs or
        // none), and the refusal below says so.
        return refused('app-unaffordable', { app: this.nameOf(path), price: `${quote.due.minor}z` });
      }
    }
    const app = await this.installApp(path);
    await this.keep();
    return { ok: true, app, already: quote.already && !quote.renewal };
  }

  /**
   * Uninstall the app keyed `key`. Refuses a floor app (`app-floor`) and an
   * app not installed (`not-installed`).
   */
  async uninstall(key: string): Promise<UninstallDone | LineRefusal> {
    const path = this.getInstalledApps().find((p) => keyOf(p) === key);
    if (path === undefined) return refused('not-installed', { app: key });
    const name = this.nameOf(path);
    if (this.isFloorApp(key)) return refused('app-floor', { app: name });
    this.uninstallApp(key);
    await this.keep();
    return { ok: true, name };
  }

  /** `unknown-app`, naming what the store has. */
  async unknownApp(typed: string): Promise<LineRefusal> {
    const offered = (await this.offered()).map((o) => o.key);
    return refused('unknown-app', {
      app: typed,
      offered: offered.length ? `The store has: ${offered.join(', ')}.` : 'The store has nothing else.',
    });
  }

  /** What the Exchange files about this line. */
  record(): LineRecord {
    const user = this.getAppUser();
    return {
      subscriber: user?.getIdentityPath() ?? '',
      installedApps: [...this.getInstalledApps()],
      credentials: this.credentials,
    };
  }

  /**
   * Stand the line up for `person`: restore the filed record (or keep the
   * row's defaults) and relink the payment credential to whatever the
   * person banks with — the accounts are the record.
   */
  async restoreFor(person: Stuff): Promise<void> {
    this._keeper = await this.findKeeper();
    const key = this.keyOf(person);
    const record = this._keeper !== null && key !== null ? await this._keeper.readLine(key) : null;
    if (record !== null) {
      // The floor is the row's, whatever the record says.
      await this.setInstalledApps([...new Set([...record.installedApps, ...this.floorApps])]);
      this.credentials = record.credentials;
    }
    const id = person.getIdentityPath();
    if (id) {
      const { BankingApi } = await import('../../api/banking');
      const pay = this.ensureCredential('payment');
      for (const accountId of await BankingApi.accountIdsOf(id)) pay.linkAccount(accountId);
    }
    await this.renewDue();
    await this.keep();
  }

  /** The Exchange's works, by the setting `exchange.worksPath`, or `null` (no exchange pack). */
  private async findKeeper(): Promise<(Stuff & LineKeeper) | null> {
    let path = '';
    try {
      path = AppApi.setting(AppSettingKeys.exchangeWorksPath) || '';
    } catch {
      // @quiet settings unwarmed (unit fixtures): a session line.
      return null;
    }
    if (!path) return null;
    const keeper = await StuffApi.singleton<Stuff>(path).catch(() => null);
    return keeper !== null && MixinApi.isLineKeeper(keeper) ? keeper : null;
  }

  /** The Exchange that keeps this line, or `null` — a session line. */
  getKeeper(): (Stuff & LineKeeper) | null {
    return this._keeper !== null && !this._keeper.isDestroyed() ? this._keeper : null;
  }

  /** The key `person`'s line is filed under, or `null` (a guest, a sandbox body). */
  private keyOf(person: Stuff | null): string | null {
    return person !== null && MixinApi.isHasLine(person) ? person.lineKey() : null;
  }

  /** Does `app` ride the field itself (Messages) — never gated on reach or the works? */
  appRidesField(app: Stuff & AetherHosted): boolean {
    return app instanceof App && app.ridesTheField();
  }

  /**
   * Why `app` will not run on this line now, beyond reach — the works down,
   * its subscription lapsed — or `null`.
   *
   * @nothing nothing on the line stops it.
   */
  appRefusal(app: Stuff & AetherHosted): Refusal | null {
    // ⭐ Messages rides the field itself (§ 12.5): it never asks the works.
    if (this.appRidesField(app)) return null;
    const works = this.getKeeper()?.worksRefusal(app.getAppName()) ?? null;
    if (works !== null) return works;
    const path = app.getTemplatePath() ?? '';
    const licenses = this.getCredential('license');
    const license = licenses?.forApp(path);
    if (license && licenses!.stateOf(license.listing, this.nowS()) === 'lapsed') {
      return new Refusal('license-lapsed', { app: app.getAppName(), listing: license.listing });
    }
    return null;
  }

  /** Subscriptions already tried at their current term's end — one attempt each. Runtime. */
  private _renewalTried: Set<string> = new Set();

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

  /** Is any installed subscription past its term and not yet tried (a cheap read the dispatcher asks)? */
  hasRenewalDue(): boolean {
    return this.dueUntried().length > 0;
  }

  /**
   * Try ONCE to renew each installed subscription past its term (the
   * Exchange build, D6), at the listing's current price, through the
   * Exchange — so the royalty is paid again, to the carriers then. Success
   * pays it through `now + term` (no charge for time away, so no double
   * charge across a boundary) and tells the person in a line; failure
   * leaves it lapsed. An uninstalled subscription is not renewed. `apps
   * install <app>` on a lapsed one is the manual renewal.
   */
  async renewDue(): Promise<void> {
    const due = this.dueUntried();
    if (due.length === 0 || this.getKeeper() === null) return;
    let changed = false;
    for (const { listing, mark } of due) {
      this._renewalTried.add(mark);
      const row = (await this.listings()).find((l) => l.key === listing);
      if (!row || row.license !== 'subscription') continue;
      try {
        await this.buy(row);
        changed = true;
        this.tell(`Your ${this.nameOf(row.path)} subscription renewed: ${row.price}z for ${row.termDays} days.`);
      } catch {
        // @quiet the person is told: the sale did not clear, so it lapses.
        this.tell(`Your ${this.nameOf(row.path)} subscription lapsed — your account couldn't cover ${row.price}z. \`apps install ${listing}\` renews it.`);
      }
    }
    if (changed) await this.keep();
  }

  /**
   * Set the subscription bought from `listing` paid through `paidThroughS`
   * (a plain setter — the drive stages a term's end with it). Files the line.
   */
  setLicenseTerm(listing: string, paidThroughS: number): boolean {
    const ok = this.getCredential('license')?.setPaidThrough(listing, paidThroughS) ?? false;
    if (ok) this.keepSoon();
    return ok;
  }

  /** Say a line to the person this line serves. */
  private tell(line: string): void {
    const user = this.getAppUser();
    if (user === null) return;
    MessageApi.scene(user).topic('act.deed').toSelf(Mml.fromMarkup(`\n${line}\n`)).send();
  }

  /**
   * File the record with the Exchange — after every act that changes the
   * line (an install, an uninstall, a credential issued). A session line (no
   * keeper, or a person whose line is never filed) keeps nothing. Filings
   * run one at a time, in order; a failed one is a `persistence`
   * diagnostic, never silent.
   */
  keep(): Promise<void> {
    this._keeping = this._keeping.then(() => this.fileNow());
    return this._keeping;
  }

  /**
   * File the record without waiting — for an issuer that cannot await (a
   * synchronous credential write: a key cut, a stop registered). A failure
   * is reported, never floated.
   */
  keepSoon(): void {
    this.keep().catch((err: unknown) => CommandApi.reportFailure(err));
  }

  private async fileNow(): Promise<void> {
    const keeper = this.getKeeper();
    const user = this.getAppUser();
    const key = this.keyOf(user);
    if (keeper === null || key === null) return;
    try {
      await keeper.fileLine(key, this.record());
    } catch (err) {
      const why = err instanceof Error ? err.message : String(err);
      console.error(`AetherLine: filing the line '${key}' failed:`, err);
      void DiagnosticApi.record({
        path: user?.getIdentityPath() ?? key,
        severity: 'error',
        channel: 'persistence',
        message: `filing the line '${key}' at the Exchange failed: ${why}`,
      }).catch(() => undefined);
    }
  }
}
