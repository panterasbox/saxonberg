/**
 * AetherHostMixin — **this thing hosts aether software**: the apps it
 * runs, and the list of what is installed on it.
 *
 * Split out of `AetherMixin` (aether-devices D2): perceiving the aether
 * and hosting software on it are two facts about two different things. ⭐
 * Since the Exchange build its one host is the person, through their line
 * (`HasLineMixin` composes this mixin): the person perceives (`AetherMixin`)
 * and hosts; a phone or an implant carries the line (`LineCarrierMixin`) and
 * hosts nothing.
 *
 * **Two halves, one concept.**
 *
 * - The **live** half: the hosted set of app `Idea`s (`AetherHosted`),
 *   each with a back-reference to this host, bound to it for life. The
 *   sealed chokepoints `hostApp` / `unhostApp` are the only mutators and
 *   this collection — not the per-app back-ref — is the source of truth
 *   for membership. Not persisted: an app instance is re-cloned.
 * - The **durable** half: `installedApps`, the persisted list of app row
 *   paths. It is what survives a restart; the live set is stood up from
 *   it (`setInstalledApps` reconciles — the template phase at birth and
 *   the restore phase after a reboot both write through it).
 *
 * `installApp(path)` is the ONE way software gets onto any host: it
 * clones the row, hosts it and records it. What `apps install` offers is
 * the ONE app store (stream arrival D21: the apps packs PUBLISHED with an
 * `app-listing` document, `TemplateApi.appStore()`), read by the line.
 *
 * ⭐ **What an app keeps rides this host's record** (broadcast D45–D46):
 * an app that keeps something declares persistent `runtimeState` fields,
 * as any Stuff does, and `captureSlice` nests them under `apps`, keyed by
 * the app's row path, beside `installedApps`. The field pass re-clones the
 * installed apps first; `hydrateSlice` then gives each its fields back, and
 * once the whole record is back the host raises `notifyAppsRestored` so an
 * app re-arms what ran on them (D60). So
 * an app's state lives only while it is installed: uninstalling destructs
 * the instance and a reinstall starts empty. The fork slice (`Line`)
 * carries the installed list only, never what an app keeps.
 *
 * Finding an app is not a bespoke method: it rides the MQL `reachable`
 * seed (self + own hosted apps). Identity-bound reads scan
 * `getHostedApps()` directly. Composed by `Avatar` only: a person's apps
 * are the character's (the Exchange build).
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type {
  AppsSlice,
  CaptureContext,
  HydrateContext,
  MixinSlice,
} from '../persistence/PersistenceSlice';
import { CommandApi } from '../../api/command';
import { DiagnosticApi } from '../../api/diagnostics';
import { StuffApi } from '../../api/stuff';
import { MixinApi } from '../../api/mixin';
import { CallSecurity, Final, Unshadowable } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';
import type { AetherHosted } from './AetherHosted';
import { RelatingMixin, type HeldRelation, type RelatedSet } from '../relation/Relating';

/** The public shape of an aether host. */
export interface AetherHost {
  /** The apps currently running on this host (live-ref). */
  getHostedApps(): readonly (Stuff & AetherHosted)[];
  /**
   * Plug an app instance into this host. The single consistency
   * chokepoint: pushes onto the collection, sets the app's back-ref, and
   * notifies command routing. Idempotent. Sealed. ⛔ An app has one host for
   * life: one that is, or was, on another throws.
   */
  hostApp(app: Stuff & AetherHosted): void;
  /**
   * Remove an app from this host. Retires its command contributions and
   * — enforcing the must-be-hosted invariant — destroys it. Returns
   * whether it was hosted. Sealed.
   */
  unhostApp(app: Stuff & AetherHosted): boolean;
  /**
   * ⭐ The first hosted app the predicate admits, or null (broadcast D61) —
   * the one walk for "find Rodney on this person": pass a compiler-checked
   * narrowing (`(a) => MixinApi.isBroadcastHost(a)`), never a probe.
   */
  getHostedApp<T>(is: (app: Stuff & AetherHosted) => app is Stuff & AetherHosted & T): (Stuff & AetherHosted & T) | null;
  /** Is `app` in this host's hosted set? */
  hostsApp(app: Stuff): boolean;
  /**
   * Raw removal used only by an app's `cleanupOnDestruct` when it is
   * destructed directly while still hosted: splice it out and retire its
   * contributions, with NO destruct (the app is already dying). An app still
   * hosted is left as it is, whoever asks.
   * @internal
   */
  _dropHostedApp(app: Stuff): void;

  /** The installed list — the app row paths this host runs. */
  getInstalledApps(): readonly string[];
  /**
   * Replace the installed list and reconcile the live set to it: rows
   * listed and not running are cloned and hosted, running apps no longer
   * listed are removed. The template and restore phases write through
   * here, so a host stands up its apps at birth and after a reboot.
   */
  setInstalledApps(paths: readonly string[]): Promise<void>;
  /**
   * Install the app at `path`: clone the row, host it, record it.
   * Idempotent by path — an app already installed is returned as it is.
   * Throws when no row stands at `path` (P3: a content defect, loudly).
   */
  installApp(path: string): Promise<Stuff & AetherHosted>;
  /**
   * Uninstall the app at `path` — its FULL row path (#191: two apps with one
   * leaf under different roots are two apps). Returns whether it was installed.
   */
  uninstallApp(path: string): boolean;
  /** Is the app keyed `key` installed? (Reads the record.) */
  hasApp(key: string): boolean;

  /**
   * ⭐ The line's lifecycle notices (broadcast D60): the person's code
   * raises these and names no app; each hosted app hears them on its own
   * hooks (`AetherHosted.onRestored` / `onPersonActed` / `onClientFact` /
   * `onReached`).
   *
   * The host's record is back — fields, contents and placement — so each
   * app re-arms what ran on what it kept. Raised from the host's own
   * `onRestored`, never from `hydrateSlice`: an app that re-arms may save
   * its host, and a save mid-restore would write a half-restored record.
   *
   * ⭐ No app breaks its host: one whose hook fails is reported at its own
   * row, and the rest still hear.
   */
  notifyAppsRestored(): void;
  /** The person ran `verb` (the verb only; never a forced command). */
  notifyAppsActed(verb: string): void;
  /** One of the person's client facts moved. */
  notifyAppsClientFact(key: string): void;
  /**
   * The person may be reachable now where they were not (they came in, woke,
   * acted, readied a phone). Settles once every app has told them what it
   * owed; one app's failure is said where its author looks, and stops nobody
   * else's.
   */
  notifyAppsReached(): Promise<void>;
}

/** An app's key is the last segment of its row path (`…/app/messages`). */
function appKeyOf(path: string): string {
  const i = path.lastIndexOf('/');
  return i < 0 ? path : path.slice(i + 1);
}

/**
 * Every app of `apps` hears one notice now; whoever raised it does not wait for
 * them. ⛔ Functions, these two, never methods of the host: they run what they are
 * given, and as a person's own method that would be done in the person's name.
 */
function tellApps(apps: readonly (Stuff & AetherHosted)[], hook: string, tell: (app: Stuff & AetherHosted) => void): void {
  for (const app of [...apps]) {
    toldTo(app, hook, () => tell(app)).catch((err: unknown) =>
      console.warn(`AetherHost: ${hook} failed for ${app.getTemplatePath() ?? app.stuffId}, and that was not kept`, err),
    );
  }
}

/**
 * One app hears one notice. ⭐ What goes wrong in it is the app's own: kept
 * as a diagnostic about its row, and neither the other apps nor whoever
 * raised the notice (a command, a sign-in) hears of it.
 */
async function toldTo(app: Stuff & AetherHosted, hook: string, tell: () => void | Promise<void>): Promise<void> {
  try {
    await tell();
  } catch (err) {
    await DiagnosticApi.record(DiagnosticApi.failure(`${hook} failed`, app.getTemplatePath() ?? '', err));
  }
}

/**
 * ⭐ Who may change the apps a host runs (#191) — a participant contract,
 * never "anyone holding a reference": the host itself (its own install,
 * uninstall, fork merge and reconcile), the clone pipeline and the restore
 * that stand its list up from a row or a record, and the system root.
 */
const AppListWriters = SecurityPolicies.AnyOf(
  SecurityPolicies.SelfOnly,
  SecurityPolicies.SystemRoot,
  SecurityPolicies.FromModule('/platform/idea/TemplateApplier', { includeSubclasses: true }),
  SecurityPolicies.FromTemplate('/platform/idea/TemplateApplier'),
  SecurityPolicies.FromModule('/platform/idea/api/PersistableLogic#PersistableLogic'),
);

/** Who plugs an app in or takes it out: the host itself, or the engine at work for nobody. */
const AppHosters = SecurityPolicies.AnyOf(SecurityPolicies.SelfOnly, SecurityPolicies.NobodyActing);

export function AetherHostMixin<TBase extends MixinConstructor>(Base: TBase) {
  class AetherHostMixin extends RelatingMixin(Base) implements AetherHost {
    static _mixinName = 'AetherHostMixin';

    static fieldMeta: FieldMeta = {
      // An app cannot exist unhosted (see `unhostApp`, which destructs on
      // removal), so the host owns its apps — the destruct cascade (slot
      // 2.5) takes them with it.
      _hostedApps: { ref: 'instance', lifetime: 'owned' },
      // ⚠ Authored fields must be declared to be APPLIED: the template
      // phase writes only declared persistent fields.
      installedApps: { persistent: true },
    };

    private _hostedApps: (Stuff & AetherHosted)[] = [];

    /**
     * ⭐ The installed list, and what each installed app keeps (broadcast
     * D46). Owning a `captureSlice` means owning this layer's own `fields`
     * too, so `installedApps` is written here; an app with no `runtimeState`
     * field writes no entry.
     */
    static captureSlice(host: Stuff, ctx: CaptureContext): AppsSlice {
      const me = host as Stuff & AetherHost;
      const out: AppsSlice = { fields: { installedApps: [...me.getInstalledApps()] } };
      const apps: Record<string, Record<string, unknown>> = {};
      for (const app of me.getHostedApps()) {
        const at = app.getTemplatePath();
        if (!at) continue;
        const fields = ctx.runtimeFields(app);
        if (Object.keys(fields).length > 0) apps[at] = fields;
      }
      if (Object.keys(apps).length > 0) out.apps = apps;
      return out;
    }

    /**
     * Give each re-cloned app back what it kept. Runs after the field pass,
     * whose `setInstalledApps` has already stood the apps up; an entry whose
     * app is no longer installed is skipped and said (P3).
     */
    static async hydrateSlice(
      host: Stuff,
      slice: MixinSlice,
      ctx: HydrateContext,
    ): Promise<void> {
      const apps = (slice as AppsSlice).apps;
      if (!apps) return;
      const me = host as Stuff & AetherHost;
      for (const [path, fields] of Object.entries(apps)) {
        const app = me.getHostedApps().find((a) => a.getTemplatePath() === path);
        if (!app) {
          console.warn(
            `AetherHost: skipped the kept state of ${path} restoring ` +
              `${host.getTemplatePath() ?? host.stuffId} — it is not installed.`,
          );
          continue;
        }
        await ctx.applyFields(app, fields);
      }
    }


    /** Persisted: the app row paths installed on this host. */
    installedApps: string[] = [];

    /** ⭐ Of its list, those that are its own to run: what each keeps is saved with whoever is answered here. */
    getHostedApps(): readonly (Stuff & AetherHosted)[] {
      return this._hostedApps.filter((app) => app.isHostedBy(this as unknown as Stuff));
    }

    getHostedApp<T>(is: (app: Stuff & AetherHosted) => app is Stuff & AetherHosted & T): (Stuff & AetherHosted & T) | null {
      for (const app of this.getHostedApps()) if (is(app)) return app;
      return null;
    }

    hostsApp(app: Stuff): boolean {
      return this.getHostedApps().some((u) => u === app);
    }

    @Final
    @Unshadowable
    @CallSecurity(AppHosters)
    hostApp(app: Stuff & AetherHosted): void {
      if (app.isHostedBy(this as unknown as Stuff)) return;
      // First: it refuses an app that is somebody else's, and one destroyed takes nothing.
      app.setHost(this as unknown as Stuff & AetherHost);
      if (!app.isHostedBy(this as unknown as Stuff)) throw new Error('AetherHost: an app has one host for life, and this one is gone');
      this._hostedApps.push(app);
      // Surface the app's command contributions on the host's recency
      // stack (gain-post-spawn).
      CommandApi.applyHostedAppDelta(this as unknown as Stuff, app, 'host');
    }

    @Final
    @Unshadowable
    @CallSecurity(AppHosters)
    unhostApp(app: Stuff & AetherHosted): boolean {
      const i = this._hostedApps.indexOf(app);
      if (i < 0) return false;
      this._hostedApps.splice(i, 1);
      app.setHost(null);
      CommandApi.applyHostedAppDelta(this as unknown as Stuff, app, 'unhost');
      // Must-be-hosted invariant: an app hosted nowhere cannot persist or
      // exist. We cleared its back-ref above, so the app's own cleanup
      // no-ops (no re-entry into this host).
      StuffApi.destruct(app);
      return true;
    }

    /**
     * @internal — the app's own teardown (`AetherHosted`) tells its host; an author uninstalls
     * through the Exchange.
     */
    _dropHostedApp(app: Stuff): void {
      if (MixinApi.isAetherHosted(app) && app.isAetherHosted()) return;
      const i = this._hostedApps.findIndex((u) => u === app);
      if (i < 0) return;
      this._hostedApps.splice(i, 1);
      CommandApi.applyHostedAppDelta(this as unknown as Stuff, app, 'unhost');
    }

    getInstalledApps(): readonly string[] {
      return this.installedApps;
    }

    @CallSecurity(AppListWriters)
    async setInstalledApps(paths: readonly string[]): Promise<void> {
      const wanted = [...new Set(paths)];
      // Remove what is running and no longer listed…
      for (const app of [...this._hostedApps]) {
        const at = app.getTemplatePath();
        if (at && !wanted.includes(at)) this.unhostApp(app);
      }
      this.installedApps = [];
      // …and stand up what is listed and not running.
      for (const path of wanted) await this.installApp(path);
    }

    @CallSecurity(AppListWriters)
    async installApp(path: string): Promise<Stuff & AetherHosted> {
      const running = this._hostedApps.find((u) => u.getTemplatePath() === path);
      if (!this.installedApps.includes(path)) this.installedApps.push(path);
      if (running) return running;
      const app = await StuffApi.clone<Stuff & AetherHosted>(path);
      this.hostApp(app);
      return app;
    }

    @CallSecurity(AppListWriters)
    uninstallApp(path: string): boolean {
      if (!this.installedApps.includes(path)) return false;
      this.installedApps = this.installedApps.filter((p) => p !== path);
      for (const app of [...this._hostedApps]) {
        if (app.getTemplatePath() === path) this.unhostApp(app);
      }
      return true;
    }

    hasApp(key: string): boolean {
      return this.installedApps.some((p) => appKeyOf(p) === key);
    }

    notifyAppsRestored(): void {
      tellApps(this.getHostedApps(), 'onRestored', (app) => app.onRestored());
    }

    notifyAppsActed(verb: string): void {
      tellApps(this.getHostedApps(), 'onPersonActed', (app) => app.onPersonActed(verb));
    }

    notifyAppsClientFact(key: string): void {
      tellApps(this.getHostedApps(), 'onClientFact', (app) => app.onClientFact(key));
    }

    async notifyAppsReached(): Promise<void> {
      await Promise.all([...this.getHostedApps()].map((app) => toldTo(app, 'onReached', () => app.onReached())));
    }

    /** ⭐ `device:~apps` — the apps running on it (naming overhaul D-B5); anyone may ask. */
    public relationsFor(asker: Stuff | null): HeldRelation[] {
      return [{ name: 'apps', meaning: 'the apps installed and running' }, ...super.relationsFor(asker)];
    }

    public relatedBy(name: string, asker: Stuff | null): RelatedSet[] {
      const below = super.relatedBy(name, asker);
      if (name !== 'apps') return below;
      return [{ name, meaning: 'the apps installed and running', members: [...this.getHostedApps()] }, ...below];
    }

  }
  return AetherHostMixin;
}
