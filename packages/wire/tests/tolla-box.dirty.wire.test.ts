/**
 * SPIKE (never merges): Tolla run from her box, and the ordinary Tolla, through the same scenes in one world.
 * What the room says is written to `.wire/tolla-box-<boxed|plain>.txt`, to be read side by side.
 */
import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Session, advanceToHour, advanceWorldClock, declareFile, plain, restartWorld, stageClockAt, stopWorld, tire, uniqueHandle, worldClockNow } from '../src/harness';

export const DIRTY_REASON = 'spike: moves the clock, sets her regard, switches her between the box and plain TypeScript';
declareFile({ file: 'tolla-box.dirty.wire.test.ts', packs: ['platform', 'panterasbox-lounge'], dirtyReason: DIRTY_REASON });

const DAY = 86_400;
const TOLLA = '/world/lounge/agent/tolla';
const BAR = '/world/lounge/place/bar';
const at = (p: string): string => fileURLToPath(new URL(p, import.meta.url));
const SWITCH = at('../../server/.tolla-box');
const LOG = at('../../server/.tolla-box.log');
type Mode = 'boxed' | 'plain';
let mode: Mode = 'boxed';
const use = (m: Mode): void => { mode = m; writeFileSync(SWITCH, m === 'plain' ? 'off\n' : 'on\n'); };
const note = (l: string): void => {
  console.log(`[${mode}] ${l}`);
  appendFileSync(at(`../.wire/tolla-box-${mode}.txt`), `${l}\n`);
};
const squash = (t: string): string =>
  plain(t).replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').replace(/ ([.,;:!?])/g, '$1').trim();
const heard = async (s: Session, ms: number): Promise<string> => squash(await s.listen(ms, { sinceDrain: true }));

let wiz: Session;
async function ev(expr: string): Promise<string> {
  const r = await wiz.cmd(`eval --parcel /world/lounge JSON.stringify(${expr})`);
  return squash(await r.said());
}
const tolla = `StuffApi.findByTemplatePath('${TOLLA}')`;
const beat = (b: string): Promise<string> => ev(`${tolla}.fireBeat('/lib/behavior/${b}')`);

async function toWeekday(weekday: number, hour: number): Promise<void> {
  const into = (await worldClockNow()) % (7 * DAY);
  let left = (weekday * DAY + hour * 3600 + 600 - into + 7 * DAY) % (7 * DAY);
  for (; left > 0; left -= DAY) await advanceWorldClock(`${Math.round(Math.min(left, DAY))} seconds`);
}
async function walkIn(): Promise<Session> {
  const s = await Session.open(uniqueHandle('tb'), { startLocation: '/world/lounge/idea/warren', accountAgeS: 30 * DAY });
  await s.drainProse();
  expect((await s.cmd('north')).status).toBe('ok');
  return s;
}
async function choose(s: Session, want: RegExp): Promise<void> {
  type Body = { promptId?: string; outcome?: { notes?: { kind?: string; label?: string; choices?: { label?: string; response?: string }[] }[] } };
  const p = (await s.awaitPrompt(15_000)) as unknown as Body & { payload?: Body };
  const body = p.payload?.promptId ? p.payload : p;
  const wheel = body.outcome?.notes?.find((n) => n.kind === 'prompt-choice');
  note(`   wheel: ${squash(JSON.stringify(wheel?.choices?.map((c) => c.label)))}`);
  const pick = wheel?.choices?.find((c) => want.test(c.label ?? ''));
  expect(pick, `no ${want}`).toBeDefined();
  s.answerPrompt(body.promptId!, pick!.response ?? '');
}

async function morning(): Promise<void> {
  await tire(TOLLA, 100);
  const s = await walkIn();
  note(`a stranger walks in → ${await heard(s, 6_000)}`);
  for (let i = 0; i < 4; i++) {
    await beat(i % 2 ? 'random-chatter' : 'idles');
    note(`a beat → ${await heard(s, 3_500)}`);
  }
  await s.cmd('talk to tolla');
  for (const line of [/your hand/, /free one/, /Looking for work/]) {
    await choose(s, line);
    note(`talk ${line} → ${await heard(s, 2_500)}`);
  }
  // Everybody new that she can see becomes a regular; out and back in.
  note(`regard set: ${await ev(`${tolla}.getContainer().getContents().filter((x) => x.getIdentityPath()?.includes('/Avatar/')).map((x) => { ${tolla}.adjustRegard(x, 30); return ${tolla}.regardFor(x); })`)}`);
  await s.cmd('south');
  await s.listen(1_500);
  await s.drainProse();
  await s.cmd('north');
  note(`a regular walks in → ${await heard(s, 6_000)}`);
  await s.cmd('talk to tolla');
  await choose(s, /your hand/);
  note(`a regular asks → ${await heard(s, 2_500)}`);
  await choose(s, /That's all/);
  note(`and leaves it → ${await heard(s, 2_000)}`);
  await s.signOut();
}

async function evening(weekday: number, leaves: number): Promise<void> {
  await toWeekday(weekday, 18);
  const s = await walkIn();
  await heard(s, 3_000);
  await toWeekday(weekday, 19);
  await toWeekday(weekday, 20);
  await tire(TOLLA, 100);
  for (let i = 0; i < 10; i++) {
    const said = (await heard(s, 3_000)).slice(0, 700);
    if (/Tolla|dwarf/.test(said)) note(`her night, ${i} → ${said}`);
    await beat('frequents');
  }
  note(`where she is: ${await ev(`[${tolla}.getContainer()?.getTemplatePath(), ${tolla}.currentRest()?.phrase]`)}`);
  await toWeekday(weekday, leaves);
  for (let i = 0; i < 3; i++) {
    note(`after hours, ${i} → ${(await heard(s, 3_000)).slice(0, 500)}`);
    await beat('frequents');
  }
  note(`where she is: ${await ev(`${tolla}.getContainer()?.getTemplatePath() ?? null`)}`);
  await s.signOut();
}

async function firstCut(): Promise<void> {
  const s = await walkIn();
  await advanceToHour(6);
  await advanceWorldClock('15 minutes');
  await tire(TOLLA, 100);
  let said = '';
  for (let i = 0; i < 8 && !said.includes('Gromm'); i++) {
    said += ` ${await heard(s, 4_000)}`;
    if (!said.includes('lights a lamp')) await beat('observes');
  }
  note(`First Cut → ${(/(?:\S+ ){0,4}lights a lamp.*?Gromm tarn\."/.exec(said) ?? [said.slice(0, 900)])[0]}`);
  note(`times lit: ${said.split('lights a lamp').length - 1}`);
  await beat('observes');
  await advanceToHour(14);
  await advanceWorldClock('20 minutes');
  const end = await heard(s, 8_000);
  note(`her shift ends → ${(/.{0,40}puts out the lamp.*?down\./.exec(end) ?? [end.slice(0, 500)])[0]}`);
  note(`look lamp: ${(await s.cmd('look lamp')).status}`);
  await s.signOut();
}

suite('Tolla, boxed and plain', () => {
  beforeAll(async () => {
    wiz = await Session.open('founder', { startLocation: BAR, wizard: true, committees: ['/world/lounge'] });
  }, 120_000);
  afterAll(() => {
    use('boxed');
    console.log(readFileSync(LOG, 'utf8').split('\n').slice(-60).join('\n'));
  });

  it('boxed: a morning', async () => { use('boxed'); await toWeekday(0, 7); await morning(); }, 400_000);
  it('plain: a morning', async () => { use('plain'); await toWeekday(1, 7); await morning(); }, 400_000);
  it('boxed: her night', async () => { use('boxed'); await evening(3, 22); }, 600_000);
  it('plain: her night', async () => { use('plain'); await evening(5, 22); }, 600_000);
  for (const m of ['boxed', 'plain'] as const) {
    it(`${m}: First Cut`, async () => {
      use(m);
      const t = await worldClockNow();
      await wiz.signOut();
      await stopWorld();
      const year = 360 * DAY;
      const day = Math.floor(t / year) * year + 210 * DAY + 5.75 * 3600;
      stageClockAt(day > t ? day : day + year);
      await restartWorld();
      wiz = await Session.open('founder', { startLocation: BAR, wizard: true, committees: ['/world/lounge'] });
      await firstCut();
    }, 1_500_000);
  }
});
