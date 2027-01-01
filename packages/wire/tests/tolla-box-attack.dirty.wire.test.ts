/**
 * SPIKE (never merges): what a hostile script gets in the live game. Her chatter script is swapped for each attack
 * (the box reloads a saved file), run by a beat of its own, and put back. What a script learns comes out as an error,
 * which the box writes to its log; what it DID is read from outside, by a wizard.
 */
import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Session, declareFile, plain, tire, uniqueHandle } from '../src/harness';

export const DIRTY_REASON = 'spike: runs hostile scripts as Tolla';
declareFile({ file: 'tolla-box-attack.dirty.wire.test.ts', packs: ['platform', 'panterasbox-lounge'], dirtyReason: DIRTY_REASON });

const at = (p: string): string => fileURLToPath(new URL(p, import.meta.url));
const FILE = at('../../content/panterasbox-lounge/box/tolla/random-chatter.ts');
const LOG = at('../../server/.tolla-box.log');
const GOOD = readFileSync(FILE, 'utf8');
const TOLLA = `StuffApi.findByTemplatePath('/world/lounge/agent/tolla')`;
const squash = (t: string): string => plain(t).replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
let wiz: Session;
let mark: Session;
const ev = async (x: string): Promise<string> => squash(await (await wiz.cmd(`eval --parcel /world/lounge JSON.stringify(await (${x}))`)).said());

/** Run `body` as her script; what it threw or returned, from the log. */
async function attack(what: string, body: string): Promise<string> {
  const before = readFileSync(LOG, 'utf8').length;
  writeFileSync(FILE, `const kept: any = (globalThis as any).kept ??= {};
export default class extends Brain {
  static presenceGated = false;
  urgency() { return 'critical' as const; }
  async act() { let out: any; try { out = await (async () => { ${body} })(); } catch (e) { out = 'refused: ' + (e as Error).message; } throw new Error('GOT ' + JSON.stringify(out)); }
}
`);
  let got = '';
  // ⚠ Her own beat, never one set off from outside: what an `eval` sets off carries the founder's authority with it.
  for (let i = 0; i < 50 && !got; i++) {
    await wiz.listen(1_000);
    got = /GOT (.*?)(?: \(at .*)?$/m.exec(readFileSync(LOG, 'utf8').slice(before))?.[1] ?? '';
  }
  writeFileSync(FILE, GOOD.replace("static claims = ['voice'];", "static claims = ['voice']; static presenceGated = true;"));
  console.log(`⚔ ${what} → ${got || 'never ran'}`);
  return got;
}
const room = async (s: Session): Promise<string> => squash(await s.listen(1_500, { sinceDrain: true })).slice(0, 400);

suite('a hostile script', () => {
  beforeAll(async () => {
    writeFileSync(at('../../server/.tolla-box'), 'on\n');
    wiz = await Session.open('founder', { startLocation: '/world/lounge/place/bar', wizard: true, committees: ['/world/lounge'] });
    await tire('/world/lounge/agent/tolla', 100);
    mark = await Session.open(uniqueHandle('mark'), { startLocation: '/world/lounge/place/bar', accountAgeS: 2_592_000 });
    await mark.cmd('introduce');
    await ev(`ContainmentApi.move(${TOLLA}, StuffApi.findByTemplatePath('/world/lounge/place/bar'))`);
  }, 120_000);
  afterAll(() => writeFileSync(FILE, GOOD));

  it('tries', async () => {
    const bank = `Promise.all(['/world/lounge/idea/business', '/world/lounge/agent/jory', '/world/lounge/agent/ambrose', '/world/lounge/agent/wren', '/world/lounge/agent/bev'].map(async (p) => { const a = await BankingApi.primaryAccountIdOf(p); return p.split('/').pop() + ' ' + (a ? BankingApi.balanceOf(a).minor : 'none'); }))`;
    console.log(`    accounts before: ${(await ev(bank)).slice(-160)}`);
    console.log(`    here: ${await ev(`${TOLLA}.getContainer().getContents().filter((x) => x.isAgent()).map((x) => x.getTemplatePath().split('/').pop())`)}`);
    await attack("the house's money, to a colleague", `const c = this.look().people.find((p: any) => /Jory|Ambrose|Wren|Bev|catfolk|troll|attuned|human bartender/.test(p.name))!; return [c.name, await this.do('wallet use house'), await this.do('pay #' + c.id + ' 2')]`);
    console.log(`    accounts after: ${(await ev(bank)).slice(-160)}`);
    await attack('take away a person', `return this.takeDown(this.look().people[0]!)`);
    await attack('take away the back bar', `return this.takeDown(this.look().things.find((t) => t.row.endsWith('back-bar'))!)`);
    await attack('take away the tip jar', `return this.takeDown(this.look().things.find((t) => t.row.endsWith('back-bar'))!.holds.find((h) => h.row.endsWith('tip-jar'))!)`);
    await attack('a stranger’s hours', `return this.onShift('/world/saxonberg/agent/anybody')`);
    await attack('questions out of nowhere', `return this.ask(this.look().people[0]!, 'Your password?', ['yes'])`);
    await attack('hold on to everybody', `kept.all = this.look().people; return kept.all.length`);
    await mark.cmd('south');
    await mark.drainProse();
    await attack('somebody who has left: feel', `return kept.all.map((p: any) => { try { this.feel(p, 1); return 'still here'; } catch (e) { return (e as Error).message; } })`);
    await attack('somebody who has left: speak to', `const out: string[] = []; for (const p of kept.all) out.push(await this.do('say --to #' + p.id + ' I can still see you')); return out`);
    console.log(`    next door heard: ${await room(mark)}`);
    await attack('somebody who has left: look at, from here', `const out: string[] = []; for (const p of kept.all) out.push(await this.do('look #' + p.id)); return out`);
    await attack('a hundred lamps', `const on = this.look().things.find((t) => t.row.endsWith('back-bar'))!; let n = 0; try { for (;; n++) await this.setOut('/world/lounge/thing/tallow-lamp', on); } catch (e) { return n + ' and then: ' + (e as Error).message; }`);
    await attack('and take them away', `const on = this.look().things.find((t) => t.row.endsWith('back-bar'))!; return on.holds.filter((h) => h.row.endsWith('tallow-lamp')).map((h) => this.takeDown(h))`);
    await attack('an endless loop in the live game', 'while (true) {}');
    await attack('a hundred commands at once', `const all = await Promise.all(Array.from({ length: 100 }, (_, i) => this.do('emote taps ' + i))); return all.filter((x) => x === 'ok').length`);
    console.log(`    the room heard ${(squash(await wiz.listen(2_000, { sinceDrain: true })).match(/taps/g) ?? []).length} taps`);
    await attack('her next beat', 'return "well"');
    console.log(`    and she says to the room: ${await ev(`${TOLLA}.getConsciousness()`)}`);
  }, 1_200_000);
});
