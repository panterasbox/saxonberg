/**
 * ⚠ SPIKE (spike/tolla-in-a-box; never merges). A box for one NPC's scripts: a small JavaScript engine compiled to
 * WASM (`quickjs-emscripten`) that can reach nothing but the DOORS below. `BehavedMixin` asks `ScriptBox.brainFor`
 * for a brain and gets one that runs the author's script, or null for the ordinary TypeScript brain.
 *
 * One box per NPC holds all her scripts. Everything crosses as JSON text; a live thing crosses as its id, and every
 * door looks the id up again and asks whether she can still reach it.
 *
 * Shortcuts are listed in docs/slates/tech-debt/tolla-box-findings.md.
 */
import { ScriptEngine } from '../../backend/ScriptEngine';
import type { QuickJSContext, QuickJSHandle, QuickJSRuntime, QuickJSWASMModule } from 'quickjs-emscripten';
import type { Stuff } from '../lib/stuff/Stuff';
import type { BrainContext, BrainStatics, DialogueOpenArgs, DialogueOpenResult } from '../lib/behavior/brain';
import { Urgency } from '../lib/behavior/Urgency';
import { BrainMoves } from '../lib/behavior/BrainMoves';
import type { Serving } from '../lib/npc/Patron';
import { NPC } from '../lib/npc/NPC';
import { DialogueEffectRegistry } from '../lib/npc/DialogueEffects';
import { DialogueConversation, DialoguePartnerHold, DIALOGUE_CONVERSATION_TYPE } from '../lib/npc/DialogueConversation';
import { DefaultCalendar } from '../lib/time/DefaultCalendar';
import { Postures } from '../lib/slot/Postured';
import { ContainmentApi } from './containment';
import { CultureApi } from './culture';
import { DiagnosticApi } from './diagnostics';
import { MixinApi } from './mixin';
import { PerceptionApi } from './perception';
import { SchedulerApi } from './scheduler';
import { StuffApi } from './stuff';
import { WorldClockApi } from './worldclock';

const TOLLA = '/world/lounge/agent/tolla';
/** The ground her scripts are written on: what they may put out is what stands under it. */
const GROUND = '/world/lounge/';

/**
 * How long a script may run at a stretch, in the processor's own time and not the clock's: on a busy machine the clock
 * runs while nobody does, and the first version cut off Tolla's box while it was being BUILT. The bar would not load
 * without her, and the lounge had no door.
 */
const SLICE_MS = 50;
/** …and by the clock, whatever the processor says. */
const WALL_MS = 2_000;
/** Milliseconds of processor time this process has used. */
const cpu = (): number => {
  const u = process.cpuUsage();
  return (u.user + u.system) / 1000;
};
const MEMORY = 8 * 1024 * 1024;
const STACK = 256 * 1024;
/** Doors one call may open. */
const DOORS_PER_CALL = 300;
/** Things of hers that may stand at once. */
const MOST_SET_OUT = 5;

/** One call into a script, from when it starts to when its promise settles. */
interface Call {
  script: string;
  method: string;
  ctx: BrainContext | null;
  talk: BoxedConversation | null;
  opened: string[];
  boxMs: number;
  /** Of that, ours: answering the doors that answer at once. */
  doorMs: number;
  startedAt: number;
}
interface Waiting {
  call: Call;
  promise: QuickJSHandle;
  resolve: (v: string) => void;
  reject: (e: Error) => void;
}
type Door = (call: Call, ...args: never[]) => unknown;

let engine: QuickJSWASMModule | null = null;
const boxes = new WeakMap<Stuff, ScriptBox>();

export class ScriptBox {
  private readonly rt: QuickJSRuntime;
  private readonly vm: QuickJSContext;
  private readonly prelude: QuickJSHandle;
  private readonly loaded = new Map<string, { stamp: number; statics: Record<string, unknown> }>();
  private readonly configs = new Map<string, unknown>();
  private readonly waiting = new Set<Waiting>();
  private readonly setOut = new Map<string, Stuff>();
  private readonly served = new Map<string, Serving>();
  private outstanding = 0;
  /** In processor time ({@link cpu}), with the clock's own beside it. */
  private deadline = Infinity;
  private wallEnd = Infinity;
  private current: Call | null = null;
  private seen: unknown = null;

  /** The engine loads once, for the whole server. */
  static async warm(host: Stuff): Promise<void> {
    if (ScriptBox.isFor(host)) engine ??= await ScriptEngine.load();
  }

  static isFor(host: Stuff): boolean {
    return host.getTemplatePath() === TOLLA && ScriptEngine.isOn();
  }

  /** `path`'s brain as this NPC's script, or null when she has none or the switch is off. */
  static brainFor(host: Stuff, path: string): BrainStatics | null {
    if (engine === null || !ScriptBox.isFor(host)) return null;
    // ⛔ Nothing that goes wrong in here may get out: whoever asks is standing her up, and the bar waits on her.
    try {
      let box = boxes.get(host);
      if (!box) boxes.set(host, (box = new ScriptBox(engine, host)));
      return box.brain(path.split('/').pop() ?? '');
    } catch (e) {
      ScriptEngine.log(`✗ her box failed, so the ordinary brain runs: ${(e as Error).message}`);
      return null;
    }
  }

  /** The box itself, for the attack trials. */
  static of(host: Stuff): ScriptBox | undefined {
    return boxes.get(host);
  }

  private constructor(q: QuickJSWASMModule, private readonly host: Stuff) {
    this.rt = q.newRuntime();
    this.rt.setMemoryLimit(MEMORY);
    this.rt.setMaxStackSize(STACK);
    this.rt.setInterruptHandler(() => cpu() > this.deadline || performance.now() > this.wallEnd);
    this.vm = this.rt.newContext();
    const door = this.vm.newFunction('__door', (name, args) => this.open(this.vm.getString(name), this.vm.getString(args)));
    this.vm.setProp(this.vm.global, '__door', door);
    door.dispose();
    // Ours, so it has all the time it needs.
    this.prelude = this.vm.unwrapResult(this.vm.evalCode(ScriptEngine.prelude(), 'prelude.js'));
  }

  // ───────── loading ─────────

  /** Load `name` if it is new or was saved since; its statics. */
  private load(name: string): Record<string, unknown> | null {
    const stamp = ScriptEngine.savedAt(name);
    if (stamp === null) return null;
    const had = this.loaded.get(name);
    if (had?.stamp === stamp) return had.statics;
    try {
      const statics = this.define(name, ScriptEngine.source(name));
      this.loaded.set(name, { stamp, statics });
      this.configs.delete(name);
      if (had) this.note(`${name}: reloaded`);
      return statics;
    } catch (e) {
      this.tellAuthor(name, e as Error);
      // A script that will not load leaves the last good one running.
      if (had) had.stamp = stamp;
      return had?.statics ?? null;
    }
  }

  define(name: string, source: string): Record<string, unknown> {
    const js = ScriptEngine.strip(source);
    this.deadline = cpu() + SLICE_MS;
    this.wallEnd = performance.now() + WALL_MS;
    const ns = this.took(this.vm.evalCode(js, `${name}.ts`, { type: 'module' }));
    const cls = this.vm.getProp(ns, 'default');
    ns.dispose();
    const keys = JSON.stringify(['kind', 'claims', 'requiresFree', 'presenceGated', 'interruptibleBy']);
    const out = this.box('load', [this.vm.newString(name), cls, this.vm.newString(keys)]);
    const statics = JSON.parse(this.vm.getString(out)) as Record<string, unknown>;
    out.dispose();
    return statics;
  }

  // ───────── the brain the engine sees ─────────

  private brain(name: string): BrainStatics | null {
    const s = this.load(name);
    if (!s) return null;
    const has = s.has as string[];
    const statics: Record<string, unknown> = { ...s, label: name };
    delete statics.has;
    return {
      ...statics,
      urgency: async (ctx: BrainContext) => {
        const u = JSON.parse(await this.call(name, 'urgency', [], ctx)) as string | { band: string; because?: string };
        return typeof u === 'string' ? new Urgency(u as never) : new Urgency(u.band as never, u.because);
      },
      act: async (ctx: BrainContext) => {
        const who = ctx.perceived?.subject;
        await this.call(name, 'act', who ? [this.person(who)] : [], ctx);
      },
      ...(has.includes('endsShift')
        ? { endsShift: async (ctx: BrainContext) => void (await this.call(name, 'endsShift', [], ctx)) }
        : {}),
      ...(has.includes('callsAt')
        ? { callsAt: (config: Record<string, unknown>) => JSON.parse(this.callNow(name, 'callsAt', [], config)) as string | null }
        : {}),
      ...(has.includes('talk') ? { open: (args: DialogueOpenArgs) => this.openTalk(name, args) } : {}),
    } as unknown as BrainStatics;
  }

  private async openTalk(name: string, { player, npc, config, interactive }: DialogueOpenArgs): Promise<DialogueOpenResult> {
    if (!interactive) return { ok: false, reason: 'no-viewer' };
    if (!MixinApi.isEngaged(npc) || !MixinApi.isEngaged(player)) return { ok: false, reason: 'no-tree' };
    if (npc.getEngagementByType(DIALOGUE_CONVERSATION_TYPE)) return { ok: false, reason: 'busy' };
    const talk = new BoxedConversation(npc, player, interactive, { entry: [], nodes: {} });
    talk.script = async () => {
      const ctx = { host: npc, config, state: {} } as unknown as BrainContext;
      await this.call(name, 'talk', [this.person(player)], ctx, talk);
    };
    if (!SchedulerApi.start(talk).ok) return { ok: false, reason: 'busy' };
    const partner = new DialoguePartnerHold(player, talk);
    talk.setPartner(partner);
    if (!SchedulerApi.start(partner).ok) {
      SchedulerApi.cancel(talk, 'cancelled');
      return { ok: false, reason: 'busy' };
    }
    talk.launch();
    return { ok: true };
  }

  // ───────── calling in ─────────

  /** Run a method and wait for whatever it waits for. */
  async call(script: string, method: string, args: unknown[], ctx: BrainContext | null, talk: BoxedConversation | null = null): Promise<string> {
    const call = this.newCall(script, method, ctx, talk);
    try {
      const out = this.start(call, args, ctx?.config ?? {});
      if (typeof out === 'string') return out;
      return await new Promise<string>((resolve, reject) => {
        this.waiting.add({ call, promise: out, resolve, reject });
        this.pump(call);
      });
    } catch (e) {
      this.tellAuthor(`${script}.${method}`, e as Error);
      throw e;
    } finally {
      this.logCall(call);
    }
  }

  /** Run a method that may not wait. */
  private callNow(script: string, method: string, args: unknown[], config: Record<string, unknown>): string {
    const call = this.newCall(script, method, null, null);
    try {
      const out = this.start(call, args, config);
      if (typeof out === 'string') return out;
      out.dispose();
      throw new Error(`${method} may not wait for anything`);
    } catch (e) {
      this.tellAuthor(`${script}.${method}`, e as Error);
      return 'null';
    }
  }

  private newCall(script: string, method: string, ctx: BrainContext | null, talk: BoxedConversation | null): Call {
    return { script, method, ctx, talk, opened: [], boxMs: 0, doorMs: 0, startedAt: performance.now() };
  }

  private start(call: Call, args: unknown[], config: unknown): string | QuickJSHandle {
    return this.inBox(call, () => {
      if (this.configs.get(call.script) !== config) {
        this.box('configure', [this.vm.newString(call.script), this.vm.newString(JSON.stringify(config))]).dispose();
        this.configs.set(call.script, config);
      }
      const out = this.box('run', [call.script, call.method, JSON.stringify(args)].map((s) => this.vm.newString(s)));
      if (this.vm.typeof(out) !== 'string') return out;
      const text = this.vm.getString(out);
      out.dispose();
      return text;
    });
  }

  /** Let the box go on after a wait, and settle every call that has finished. */
  private pump(call: Call): void {
    let broke: Error | null = null;
    this.inBox(call, () => {
      const ran = this.rt.executePendingJobs();
      if (ran.error) broke = this.failure(ran.error);
      else ran.dispose();
    });
    for (const w of [...this.waiting]) {
      const state = this.vm.getPromiseState(w.promise);
      if (state.type === 'pending') {
        // Nothing left that could ever wake it.
        if (this.outstanding > 0 && !(broke && w.call === call)) continue;
        this.finish(w, () => w.reject(broke ?? new Error('it is waiting for something that will never come')));
      } else if (state.type === 'fulfilled') {
        const text = this.vm.getString(state.value);
        state.value.dispose();
        this.finish(w, () => w.resolve(text));
      } else {
        const err = this.failure(state.error);
        this.finish(w, () => w.reject(err));
      }
    }
  }

  private finish(w: Waiting, done: () => void): void {
    this.waiting.delete(w);
    w.promise.dispose();
    done();
  }

  private inBox<T>(call: Call, fn: () => T): T {
    const before = { current: this.current, deadline: this.deadline, wallEnd: this.wallEnd };
    this.current = call;
    this.seen = null;
    const t = performance.now();
    this.deadline = cpu() + SLICE_MS;
    this.wallEnd = t + WALL_MS;
    try {
      return fn();
    } finally {
      call.boxMs += performance.now() - t;
      this.current = before.current;
      this.deadline = before.deadline;
      this.wallEnd = before.wallEnd;
    }
  }

  private box(fn: string, args: QuickJSHandle[]): QuickJSHandle {
    const f = this.vm.getProp(this.prelude, fn);
    const r = this.vm.callFunction(f, this.vm.undefined, ...args);
    f.dispose();
    for (const a of args) a.dispose();
    return this.took(r);
  }

  private took(r: { error?: QuickJSHandle; value?: QuickJSHandle }): QuickJSHandle {
    if (r.error) throw this.failure(r.error);
    return r.value!;
  }

  private failure(h: QuickJSHandle): Error {
    const d = this.vm.dump(h) as { name?: string; message?: string; stack?: string } | string;
    h.dispose();
    const err = new Error(typeof d === 'string' ? d : `${d.name ?? 'Error'}: ${d.message ?? ''}`);
    if (/interrupted/.test(err.message)) err.message = `it ran for more than ${SLICE_MS} ms without stopping, and was stopped`;
    err.stack = typeof d === 'string' ? '' : (d.stack ?? '').split('\n').filter((l) => !/prelude\.js/.test(l)).join('\n').trim();
    return err;
  }

  // ───────── the doors ─────────

  /** One raw function serves them all: name in, JSON in, JSON or a promise of it out. */
  private open(name: string, args: string): QuickJSHandle {
    const call = this.current!;
    const t = performance.now();
    const tCpu = cpu();
    if (!Object.hasOwn(this.doors, name)) throw new Error(`there is no door called '${name}'`);
    if (call.opened.length >= DOORS_PER_CALL) throw new Error(`more than ${DOORS_PER_CALL} doors in one call`);
    const given = JSON.parse(args) as never[];
    call.opened.push(name === 'do' ? `do(${String(given[0])})` : name);
    const door = (this.doors as unknown as Record<string, Door>)[name]!;
    const text = (v: unknown): QuickJSHandle => this.vm.newString(JSON.stringify(v ?? null));
    if (!ScriptBox.waits.has(name)) {
      const out = text(door(call, ...given));
      const took = performance.now() - t;
      call.doorMs += took;
      if (took > 5) call.opened[call.opened.length - 1] += `[${took.toFixed(0)} ms]`;
      this.ours(t, tCpu);
      return out;
    }
    const later = this.vm.newPromise();
    this.outstanding++;
    // ⚠ After the box is left, never inside it: a command makes noise, and noise wakes her other scripts.
    // Answering is a call into the box like any other, so it has a time slice of its own.
    const answer = (settle: () => void): void => {
      this.outstanding--;
      this.inBox(call, settle);
      this.pump(call);
    };
    Promise.resolve()
      .then(() => door(call, ...given))
      .then(
        (v) => answer(() => text(v).consume((h) => later.resolve(h))),
        (e: unknown) => answer(() => this.vm.newError(e instanceof Error ? e.message : String(e)).consume((h) => later.reject(h))),
      )
      .catch((e: unknown) => this.tellAuthor(`${call.script}.${call.method}`, e as Error));
    this.ours(t, tCpu);
    return later.handle;
  }

  /** Time spent answering a door is not the script's. */
  private ours(sinceWall: number, sinceCpu: number): void {
    this.deadline += cpu() - sinceCpu;
    this.wallEnd += performance.now() - sinceWall;
  }

  private static readonly waits = new Set(['do', 'goTo', 'holidays', 'ask', 'callOut', 'setOut', 'orderRound', 'haveServing']);

  private readonly doors = {
    do: async (_: Call, command: string) => {
      if (typeof command !== 'string') throw new TypeError('do(command) wants the words she would type');
      // ⚠ `executeCommand`, not `forceCommand`: a forced command skips the checks a player's typing meets.
      let came = 'not understood';
      if (MixinApi.isCommandGiver(this.host)) await this.host.executeCommand(command, { onOutcome: (s) => void (came = String(s)) });
      return came;
    },
    // The world cannot change while her script is running, so she looks once each time it is woken.
    look: () => (this.seen ??= this.room()),
    clock: () => {
      const at = WorldClockApi.getNow();
      const d = DefaultCalendar.singleton().decompose(at);
      return { now: at.rawValue(), year: d.year, weekday: d.weekday, hour: d.hour };
    },
    holidays: async (_: Call, path: string) => {
      const now = WorldClockApi.getNow().rawValue();
      const culture = await CultureApi.cultures().ensure(path);
      return culture.holidays().filter((h) => h.isOn(now, DefaultCalendar.singleton())).map((h) => h.name);
    },
    goTo: (_: Call, place: string) => new BrainMoves(this.host, {}).goTo(String(place)),
    onShift: (_: Call, who: string) => {
      const them = StuffApi.findByTemplatePath(this.colleague(who));
      return them !== undefined && MixinApi.isEmployed(them) && them.isOnShift();
    },
    feel: (_: Call, id: string, change: number) => {
      const who = this.near(id);
      if (!who.isAgent()) throw new Error('she has no feelings about that');
      if (typeof change !== 'number' || !Number.isFinite(change)) throw new TypeError('feel(who, change) wants a number');
      if (MixinApi.isBeliefStore(this.host)) this.host.adjustRegard(who, change);
      this.seen = null;
    },
    ask: (call: Call, id: string, line: string, answers: string[]) => {
      if (!call.talk) throw new Error('ask() works only in a conversation somebody started with her');
      return call.talk.ask(id, line, answers);
    },
    callOut: async (_: Call, who: string) => {
      const npc = this.host;
      await DialogueEffectRegistry.get('call-out')?.apply({ npc, player: npc, effect: { who: this.colleague(who) } });
    },
    setOut: async (_: Call, row: string, onId: string) => {
      if (typeof row !== 'string' || !row.startsWith(GROUND)) throw new Error(`'${String(row)}' is not this pack's to put out`);
      const on = this.near(onId);
      if (!MixinApi.isPlacing(on)) throw new Error('nothing can be set on that');
      for (const [id, t] of this.setOut) if (t.isDestroyed()) this.setOut.delete(id);
      if (this.setOut.size >= MOST_SET_OUT) throw new Error(`she has ${MOST_SET_OUT} things out already`);
      const thing = await StuffApi.clone(row);
      if (!MixinApi.isContainable(thing)) throw new Error(`'${row}' is not a thing that can be set down`);
      ContainmentApi.move(thing, on, 'on');
      this.setOut.set(thing.stuffId, thing);
      return { id: thing.stuffId };
    },
    takeDown: (_: Call, id: string) => {
      // Hers if she set it out; else one of her pack's that nobody owns, where she can reach it (a lamp from before a
      // restart). Either way only while it still stands on something: what a guest walked off with is the guest's.
      const thing = this.setOut.get(id) ?? this.near(id);
      if (thing.isDestroyed()) return false;
      if (!(thing.getTemplatePath() ?? '').startsWith(GROUND) || !MixinApi.isContainable(thing)) throw new Error('that is not hers to take away');
      // What she makes is titled to her by itself; anybody else's title keeps it.
      const owner = MixinApi.isChattel(thing) ? thing.stampedOwner() : null;
      if (owner?.kind === 'player' && owner.templatePath !== this.host.getIdentityPath()) throw new Error('that belongs to somebody');
      if (!thing.isThing() || !thing.getPlacement()?.host) return false;
      this.setOut.delete(id);
      StuffApi.destruct(thing);
      this.seen = null;
      return true;
    },
    orderRound: async () => {
      if (!(this.host instanceof NPC)) return null;
      const served = await this.host.orderRound();
      if (!served) return null;
      this.served.set(served.thing.stuffId, served);
      return served.thing.stuffId;
    },
    haveServing: async (_: Call, id: string) => {
      const serving = this.served.get(id);
      this.served.delete(id);
      if (serving && this.host instanceof NPC) await this.host.haveServing(serving);
    },
  };

  // ───────── what looking tells her ─────────

  private contents(): Stuff[] {
    const room = MixinApi.isContainable(this.host) ? this.host.getContainer() : null;
    if (!room || !MixinApi.isContainer(room)) return [];
    return PerceptionApi.perceived(this.host, room.getContents().filter((x) => x.stuffId !== this.host.stuffId));
  }

  private room(): unknown {
    const me = this.host;
    const all = this.contents();
    return {
      place: MixinApi.isContainable(me) ? (me.getContainer()?.getTemplatePath() ?? null) : null,
      me: {
        onShift: MixinApi.isEmployed(me) && me.isOnShift(),
        sitting: MixinApi.isPosed(me) && me.currentRest() !== null,
      },
      people: all.filter((x) => x.isAgent()).map((x) => this.person(x)),
      things: all.filter((x) => !x.isAgent()).map((x) => ({
        id: x.stuffId,
        row: x.getTemplatePath() ?? '',
        words: MixinApi.isPerceptible(x) ? [...x.getKeywords()] : [],
        seats: MixinApi.isPostured(x) ? x.getSlotsAcceptingPosture(Postures.Sit).filter((s) => !x.isSlotFull(s)).length : 0,
        sells: MixinApi.isPricedOffer(x),
        holds: MixinApi.isPlacing(x) ? x.getPlaced().map((t) => ({ id: t.stuffId, row: t.getTemplatePath() ?? '' })) : [],
      })),
    };
  }

  private person(who: Stuff): unknown {
    return {
      id: who.stuffId,
      name: who.describeFor(this.host),
      regard: MixinApi.isBeliefStore(this.host) ? this.host.regardFor(who) : 0,
      knowsMe: MixinApi.isBeliefStore(who) && who.recognizes(this.host),
    };
  }

  /** The thing `id` names, if she can reach it now, on her own or standing on something here. */
  private near(id: string): Stuff {
    for (const x of this.contents()) {
      if (x.stuffId === id) return x;
      const on = MixinApi.isPlacing(x) ? x.getPlaced().find((t) => t.stuffId === id) : undefined;
      if (on) return on;
    }
    throw new Error('that is not here');
  }

  /** Somebody of her own pack's. */
  private colleague(who: string): string {
    if (typeof who !== 'string' || !who.startsWith(`${GROUND}agent/`)) throw new Error(`she does not work with '${String(who)}'`);
    return who;
  }

  // ───────── telling the author ─────────

  private tellAuthor(where: string, e: Error): void {
    const at = e.stack?.split('\n')[0]?.trim() ?? '';
    const message = `script ${where}: ${e.message}${at ? ` (${at})` : ''}`;
    this.note(`✗ ${message}`);
    void DiagnosticApi.record({ path: TOLLA, severity: 'error', message }).catch(() => undefined);
  }

  private logCall(c: Call): void {
    if (c.opened.length === 0 || (c.method === 'urgency' && c.opened.every((d) => !d.startsWith('do(')))) return;
    this.note(`${c.script}.${c.method}  script ${(c.boxMs - c.doorMs).toFixed(2)} ms, quick doors ${c.doorMs.toFixed(1)} ms, ${(performance.now() - c.startedAt).toFixed(0)} ms in all  ${c.opened.join(' · ')}`);
  }

  private note(line: string): void {
    ScriptEngine.log(line);
  }

  /** For the measurements. */
  memory(): number {
    const h = this.rt.computeMemoryUsage();
    const d = this.vm.dump(h) as { memory_used_size: number };
    h.dispose();
    return d.memory_used_size;
  }
}

/** The engine's own conversation, with the author's script in the place of the tree's loop. */
class BoxedConversation extends DialogueConversation {
  script: () => Promise<void> = async () => undefined;

  protected override async drive(): Promise<void> {
    try {
      await this.script();
    } catch {
      // Told to the author by the box.
    }
    this.end();
  }

  /** Her line, then the private wheel; the player's own voice says what they picked. */
  async ask(id: string, line: string, answers: string[]): Promise<number | null> {
    if (id !== this.player.stuffId) throw new Error('ask() is for whoever she is talking to');
    if (!Array.isArray(answers) || answers.some((a) => typeof a !== 'string' || a === '')) throw new TypeError('ask() wants a list of answers');
    if (!this.active) return null;
    if (line) this.speak(this.npc, line, this.player);
    if (!this.coPresent() || answers.length === 0) return null;
    const label = line ? `${this.npc.describeFor(this.player)}: ${line}` : 'How do you respond?';
    let picked: number;
    try {
      picked = Number(await this.interactive.promptChoice(label, answers.map((a, i) => ({ label: a, response: String(i) }))));
    } catch {
      return null;
    }
    if (!this.active || answers[picked] === undefined) return null;
    this.speak(this.player, answers[picked]!, this.npc);
    return picked;
  }
}
