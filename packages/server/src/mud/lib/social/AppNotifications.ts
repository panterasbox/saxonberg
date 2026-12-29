/**
 * AppNotifications — what one app may tell the people who have it (the inbox
 * build, D7): the `notifications` map an `App` row authors, read into a value
 * that checks it. A key per notification:
 *
 * ```yaml
 * notifications:
 *   done:
 *     reason: /trade/farming/reasons/plot-ready   # the reason row that words it
 *     runs: plot                                   # what clicking it runs, as the reader
 *     when: { acted: plot }                        # what sends it, with no code
 * ```
 *
 * ⭐ `when` is one of the four moments a hosted app already hears
 * (`AetherHosted`'s hooks): `restored` (the person's record is back),
 * `reached` (their line reaches them again), `{ acted: <verb> }` (they used
 * that verb) and `{ client: <key> }` (one of their client's facts moved). A
 * notification with no `when` is sent by the app's own class.
 *
 * ⭐ The words are the app's OWN: its reason row lies under the app's own
 * root, so a row cannot borrow the court's sentence for itself. The
 * platform's apps name the platform's reasons, by their bare word.
 *
 * A value object over authored data; it sends nothing.
 */

/** A moment an app hears about, as `when` names it. */
export type AppMoment =
  | { readonly at: 'restored' }
  | { readonly at: 'reached' }
  | { readonly at: 'acted'; readonly verb: string }
  | { readonly at: 'client'; readonly key: string };

/** One thing an app may tell a person. */
export interface AppNotification {
  readonly key: string;
  /** The reason row that words it. */
  readonly reason: string;
  /** The command clicking it runs, as whoever clicks; `null` for none. */
  readonly runs: string | null;
  /** What sends it, or `null` when the app's class does. */
  readonly when: AppMoment | null;
}

/** Where a pack keeps its apps: what stands before it is the app's root. */
const APP_DIR = '/idea/app/';
/** The platform's root, whose reasons go by their bare word. */
const PLATFORM = '/platform';

export class AppNotifications {
  private readonly byKey: ReadonlyMap<string, AppNotification>;

  /** Read the app row at `path`'s `notifications`. Throws naming what is wrong with it. */
  constructor(private readonly path: string, raw: unknown) {
    const out = new Map<string, AppNotification>();
    if (raw !== undefined && raw !== null) {
      if (typeof raw !== 'object' || Array.isArray(raw)) throw new TypeError(`app '${path}': notifications must be a map`);
      for (const [key, one] of Object.entries(raw)) out.set(key, this.parsed(key, one));
    }
    this.byKey = out;
  }

  /** The notification declared as `key`, or `null`: an app sends only what its row declares. */
  named(key: string): AppNotification | null {
    return this.byKey.get(key) ?? null;
  }

  /** Does the app declare any? One that declares none is no name in `notify`. */
  any(): boolean {
    return this.byKey.size > 0;
  }

  /** The keys `moment` sends. */
  sentAt(moment: AppMoment): string[] {
    const same = (when: AppMoment | null): boolean => {
      if (when === null || when.at !== moment.at) return false;
      if (when.at === 'acted') return moment.at === 'acted' && when.verb === moment.verb;
      if (when.at === 'client') return moment.at === 'client' && when.key === moment.key;
      return true;
    };
    return [...this.byKey.values()].filter((n) => same(n.when)).map((n) => n.key);
  }

  private parsed(key: string, one: unknown): AppNotification {
    const wrong = (what: string): never => {
      throw new TypeError(`app '${this.path}': notification '${key}': ${what}`);
    };
    if (typeof one !== 'object' || one === null || Array.isArray(one)) return wrong('must be a map');
    const { reason, runs, when, ...rest } = one as Record<string, unknown>;
    const extra = Object.keys(rest)[0];
    if (extra !== undefined) return wrong(`unknown key '${extra}'`);
    if (typeof reason !== 'string' || reason === '') return wrong('names no reason row');
    const root = this.path.includes(APP_DIR) ? this.path.slice(0, this.path.indexOf(APP_DIR)) : '';
    const own = root !== '' && reason.startsWith(`${root}/`);
    if (!own && !(root === PLATFORM && !reason.startsWith('/'))) {
      return wrong(`the reason '${reason}' is not under the app's own root`);
    }
    if (runs !== undefined && (typeof runs !== 'string' || runs.trim() === '' || /[\r\n]/.test(runs))) return wrong('runs must be a command line');
    return { key, reason, runs: runs ?? null, when: when === undefined ? null : (this.moment(when) ?? wrong('when is not a moment an app hears')) };
  }

  /** `when` as authored, or `null` when it is none of the four. */
  private moment(when: unknown): AppMoment | null {
    if (when === 'restored' || when === 'reached') return { at: when };
    if (typeof when !== 'object' || when === null) return null;
    const entries = Object.entries(when);
    const [name, value] = entries[0] ?? [];
    if (entries.length !== 1 || typeof value !== 'string' || value === '') return null;
    if (name === 'acted') return { at: 'acted', verb: value };
    return name === 'client' ? { at: 'client', key: value } : null;
  }
}
