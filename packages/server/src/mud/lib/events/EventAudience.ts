/**
 * EventAudience — who hears a kind of event whose payload names ONE object
 * (`TargetedEvents` in `lib/events`: a field, a property or a shadow of
 * `payload.target` changed).
 *
 * Such a kind is fired for every object in the world, watched or not, and
 * how often is up to whoever writes content. So a listener may say WHICH
 * objects it cares about (`EventApi.on(kind, fn, { about: [ids] })`, then
 * `watch` / `unwatch` on its handle), and a fire about an object nobody
 * named stops at one lookup here, before the emit gate, the call-stack
 * snapshot, the history record and the dispatch.
 *
 * What it promises:
 *
 * - **A listener that names nothing hears everything.** While a kind has
 *   one, no fire of that kind is passed over.
 * - **When in doubt, send.** A payload with no target string is never
 *   passed over; nor is anything once its table is retired.
 * - **A name given later in the same turn still counts.** Delivery is on a
 *   microtask, so a listener that read an object and named it a moment
 *   later always used to hear a fire that fell between the two. A fire is
 *   therefore kept until the turn ends with who was told of it, and `watch`
 *   hands it, once, to whoever names its object in that time — somebody
 *   else having named it already or not.
 * - **The stamp moves on every fire**, passed over or not
 *   (`EventApi.firesOf`): a read shared "until anything fires" stays honest.
 *
 * State lives on `EventSubscriptions`, which owns the one
 * {@link EventAudiences}; `EventApi` keeps a pointer to it because the
 * question is asked on every setter in the game and a gated call to ask it
 * would cost what it saves (the `TrackedMark` precedent). It holds ids, never
 * objects: a destroyed object nobody has let go of yet keeps an id here.
 */

export class EventAudience<L extends object> {
  /** Moves on every fire of this kind. Compare it; it is not a count. */
  public stamp = 0;

  /** Listeners that named no objects: each hears every fire. */
  private readonly hearsAll = new Set<L>();
  /** Object id → the listeners that named it. */
  private readonly namedBy = new Map<string, Set<L>>();
  /** Listeners that name objects → what each named. */
  private readonly names = new Map<L, Set<string>>();
  /** This turn's fires, by object id — each with the listeners that had named it, who were told. */
  private readonly passed = new Map<string, Array<{ readonly payload: unknown; readonly told: Set<L> }>>();

  /** Add a listener; `about` absent = it hears everything. */
  public join(listener: L, about?: Iterable<string>): void {
    if (about === undefined) {
      this.hearsAll.add(listener);
      return;
    }
    this.names.set(listener, new Set());
    for (const id of about) this.watch(listener, id);
  }

  public leave(listener: L): void {
    this.hearsAll.delete(listener);
    for (const id of this.names.get(listener) ?? []) this.drop(listener, id);
    this.names.delete(listener);
  }

  /**
   * `listener` cares about `id` from here on. Returns the payloads about it
   * fired earlier in this same turn without it, which it is still owed —
   * whether or not somebody else had named the object and was told.
   */
  public watch(listener: L, id: string): readonly unknown[] | undefined {
    const mine = this.names.get(listener);
    if (mine === undefined || mine.has(id)) return undefined;
    mine.add(id);
    let listeners = this.namedBy.get(id);
    if (listeners === undefined) {
      listeners = new Set();
      this.namedBy.set(id, listeners);
    }
    listeners.add(listener);
    if (this.passed.size === 0) return undefined;
    const owed = this.passed.get(id)?.filter(({ told }) => !told.has(listener)) ?? [];
    for (const { told } of owed) told.add(listener);
    return owed.length === 0 ? undefined : owed.map(({ payload }) => payload);
  }

  public unwatch(listener: L, id: string): void {
    if (this.names.get(listener)?.delete(id)) this.drop(listener, id);
  }

  /**
   * A fire of this kind: may it stop here? True only when every listener
   * names its objects and none named this one.
   */
  public passesOver(payload: unknown): boolean {
    this.stamp += 1;
    const target = (payload as { target?: unknown } | null | undefined)?.target;
    if (typeof target !== 'string') return false;
    const named = this.namedBy.get(target);
    // Kept for a naming listener that has not named it: it may, before the turn
    // ends (nobody else can — one that joins hears what is fired after it joined).
    if (this.names.size > (named?.size ?? 0)) this.keep(target, payload, new Set(named));
    return this.hearsAll.size === 0 && named === undefined;
  }

  /** Who hears a fire about `target`; null = nobody. */
  public hearing(target: unknown): L[] | null {
    const named = typeof target === 'string' ? this.namedBy.get(target) : undefined;
    // A payload that names no object goes to every listener.
    const naming = typeof target === 'string' ? (named ?? []) : this.names.keys();
    const all = [...this.hearsAll, ...naming];
    return all.length === 0 ? null : all;
  }

  public clear(): void {
    this.hearsAll.clear();
    this.namedBy.clear();
    this.names.clear();
    this.passed.clear();
  }

  private keep(target: string, payload: unknown, told: Set<L>): void {
    if (this.passed.size === 0) queueMicrotask(() => this.passed.clear());
    const had = this.passed.get(target);
    if (had === undefined) this.passed.set(target, [{ payload, told }]);
    // `EventApi.fire` asks, and the `emit` it goes on to asks again: one fire.
    else if (had[had.length - 1]!.payload !== payload) had.push({ payload, told });
  }

  private drop(listener: L, id: string): void {
    const listeners = this.namedBy.get(id);
    if (listeners === undefined) return;
    listeners.delete(listener);
    if (listeners.size === 0) this.namedBy.delete(id);
  }
}

/** The audiences of every targeted kind, and whether their owner still stands. */
export class EventAudiences<L extends object> {
  /** The owning `EventSubscriptions` was destructed: ask for the new one. */
  public retired = false;
  private readonly byKind = new Map<string, EventAudience<L>>();

  constructor(kinds: Iterable<string>) {
    for (const kind of kinds) this.byKind.set(kind, new EventAudience<L>());
  }

  /** Undefined for a kind that names no object: those always go out. */
  public of(kind: string): EventAudience<L> | undefined {
    return this.byKind.get(kind);
  }

  public clear(): void {
    for (const a of this.byKind.values()) a.clear();
  }
}
