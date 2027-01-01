/** SPIKE: the box alone — what an author sees go wrong, and what an attacker gets. No world. */
import '../../../../test-bootstrap';
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { Idea } from '../../stuff/Idea';
import { ContainerMixin } from '../../spatial/Container';
import { ContainableMixin } from '../../spatial/Containable';
import type { Stuff } from '../../stuff/Stuff';
import type { BrainContext } from '../brain';
import { makeStuffAtPath } from '../../security/__tests__/test-setup';
import { ScriptBox } from '../../../api/script-box';
import { ScriptEngine } from '../../../../backend/ScriptEngine';
import { DiagnosticApi } from '../../../api/diagnostics';

class Body extends ContainerMixin(ContainableMixin(Idea)) {
  static _mixinName = 'ScriptBoxTestBody';
}

let host: Stuff;
let box: ScriptBox;
const told: string[] = [];
const ctx = (config = {}): BrainContext => ({ host, config, state: {} }) as unknown as BrainContext;
let n = 0;
/** What `body` answers, run as the `act` of a script of its own; or the error. */
async function run(body: string, method = 'act'): Promise<string> {
  const name = `try${++n}`;
  try {
    box.define(name, `export default class extends Brain { async ${method}(): Promise<any> { ${body} } }`);
    return await box.call(name, method, [], ctx());
  } catch (e) {
    return `✗ ${(e as Error).message} @ ${(e as Error).stack?.split('\n')[0] ?? ''}`;
  }
}

beforeAll(async () => {
  // Vitest would write out the whole engine hanging off the error, for ever; say the words and stop.
  process.removeAllListeners('unhandledRejection');
  process.on('unhandledRejection', (e) => { process.stderr.write(`UNHANDLED ${(e as Error).name}: ${(e as Error).message}\n${(e as Error).stack?.split('\n').slice(1, 9).join('\n')}\n`); process.exit(9); });
  host = (await makeStuffAtPath(() => new Body(), '/world/lounge/agent/tolla')) as unknown as Stuff;
  vi.spyOn(DiagnosticApi, 'record').mockImplementation(async (d) => void told.push(d.message));
  await ScriptBox.warm(host);
  ScriptBox.brainFor(host, '/lib/behavior/idles');
  box = ScriptBox.of(host)!;
});

describe('the box', () => {
  it('loads all seven', () => {
    for (const b of ['frequents', 'introduces', 'idles', 'random-chatter', 'greets', 'observes', 'tree-dialogue']) {
      expect(ScriptBox.brainFor(host, `/lib/behavior/${b}`), b).toBeTruthy();
    }
    expect(ScriptBox.brainFor(host, '/lib/behavior/idles')!.requiresFree).toEqual(['voice', 'attention']);
    expect(ScriptBox.brainFor(host, '/lib/behavior/frequents')!.presenceGated).toBe(false);
    expect(ScriptBox.brainFor(host, '/lib/behavior/fends')).toBeNull();
  });

  it('costs', async () => {
    box.define('cheap', 'export default class extends Brain { act() { return 1 as any; } one() { return this.clock(); } wait() { return this.goTo("/x"); } }');
    const time = async (m: string, k: number): Promise<string> => {
      const t = performance.now();
      for (let i = 0; i < k; i++) await box.call('cheap', m, [], c);
      return `${(((performance.now() - t) * 1000) / k).toFixed(0)} µs`;
    };
    const c = ctx();
    await time('one', 200);
    console.log('empty call', await time('act', 2000), '· one door', await time('one', 2000), '· one door that waits', await time('wait', 1000));
    console.log('box memory', (box.memory() / 1024).toFixed(0), 'KB');
  });

  it('a box that fails never stops her being stood up', async () => {
    const other = (await makeStuffAtPath(() => new Body(), '/world/lounge/agent/tolla')) as unknown as Stuff;
    vi.spyOn(ScriptEngine, 'prelude').mockImplementationOnce(() => 'throw new Error("no")');
    expect(ScriptBox.brainFor(other, '/lib/behavior/idles')).toBeNull();
    expect(ScriptBox.brainFor(other, '/lib/behavior/idles')).toBeTruthy();
  });

  it('mistakes', async () => {
    const t = performance.now();
    console.log('endless loop:', await run('while (true) {}'), `${(performance.now() - t).toFixed(0)} ms`);
    console.log('loop after a wait:', await run('await this.goTo("/x"); while (true) {}'));
    console.log('swallowed loop:', await run('try { while (true) {} } catch { return "carried on" }'));
    console.log('thrown:', await run('const a: any = undefined; return a.name;'));
    console.log('thrown after a wait:', await run('await this.goTo("/x"); throw new Error("no milk");'));
    console.log('never:', await run('await new Promise(() => {});'));
    console.log('recursion:', await run('const f = (): any => [f()]; return f();'));
    console.log('memory:', await run('const a: any[] = []; while (true) a.push("x".repeat(200000) + a.length);'));
    console.log('door misused:', await run('return this.feel({ id: "nobody" } as any, 5);'));
    console.log('door misspelled:', await run('return (this as any).lok();'));
    console.log('door flood:', await run('for (let i = 0; i < 1e6; i++) this.clock();'));
    console.log('bad syntax:', await run('return this.look('));
    console.log('still well:', await run('return 1 + 1;'));
    console.log('told the author:\n  ' + told.join('\n  '));
    expect(await run('return 1 + 1;')).toBe('2');
  });

  it('escapes', async () => {
    for (const x of [
      'typeof process', 'typeof require', 'typeof fetch', 'typeof Buffer', 'typeof setTimeout', 'typeof WebAssembly', 'typeof __door',
      'Object.getOwnPropertyNames(globalThis).filter((k) => !/^[A-Z]/.test(k)).join()',
      'Function("return typeof process")()', '(async () => {}).constructor("return typeof require")()',
      '(this.look as any).constructor.constructor("return typeof process")()',
      'Object.getPrototypeOf(Object.getPrototypeOf(this)).do.toString().slice(0, 60)',
      'await import("node:fs")', 'await import("/etc/passwd")',
      'this.look().constructor.name', '(this.clock() as any).__proto__.constructor === Object',
    ]) console.log(x, '→', await run(`return ${x};`));
    console.log('poison:', await run('(Object.prototype as any).stolen = 1; (Array.prototype as any).map = () => { throw new Error("x") }; JSON.parse = (() => ({})) as any; return 1;'));
    expect(({} as Record<string, unknown>).stolen).toBeUndefined();
    console.log('  her other scripts after that:', await run('return this.pick([1]);'));
  });

});
