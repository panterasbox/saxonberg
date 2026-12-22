/**
 * The launch-world fold, in a LIVE world (launch-world-fold drive steps 4–7).
 *
 * The live world is the deploy's own pack set: every `@saxonberg/content-*`
 * dependency of the root `package.json` except the packs whose manifest says
 * `testOnly` (today, `test-fixtures` alone — plan D11). Step 4: it boots with
 * no error naming a missing pack, and a new player lands in the lounge and
 * walks to the bar. Step 5: the bar's menu answers honestly and the lounge
 * terminal lists Market Street, never a crash or a raw path. Step 6: no row under
 * `/world/terminus`, `/world/newbie-wilds` or `/world/north` loads. Step 7:
 * the world restarts and the player is still in the bar.
 *
 * ⚠ `.dirty.`: it needs a world of its own, booted on a dropped database with
 * the test-only packs left out (from the repo root; a pack's directory is its
 * name):
 *   pnpm --filter @saxonberg/server reset:db
 *   SAXONBERG_PACKS="$(node -e 'const fs=require("fs");const p=require("./package.json");console.log(Object.keys(p.dependencies).filter(k=>k.startsWith("@saxonberg/content-")).map(k=>k.slice(19)).filter(id=>!/^testOnly:\s*true/m.test(fs.readFileSync("packages/content/"+id+"/pack.yaml","utf8"))).join(","))')" \
 *   WIRE_BOOT=1 WIRE_PORT=2033 WIRE_BOOT_TIMEOUT=1800000 pnpm -C packages/wire exec vitest run tests/launch-world-fold-live.dirty.wire.test.ts
 *
 * ⚠ It names placeholder paths on purpose: step 6 asserts they are gone.
 */
import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { Session, declareFile, plain, restartWorld, stage, uniqueHandle } from '../src/harness';

export const DIRTY_REASON = 'needs a world whose packs omit every test-only pack';

declareFile({
  file: import.meta.url,
  packs: ['platform', 'panterasbox-lounge', 'tpa', 'eternal-city'],
  dirtyReason: DIRTY_REASON,
});

const squash = (t: string): string => plain(t).replace(/\s+/g, ' ').trim();

/** The ten folded pack ids — none may be installed, and no boot error may name one. */
const FOLDED = [
  'terminus',
  'eternal-university',
  'hearthworks',
  'hearts-delight',
  'hinkley-hills',
  'hollow-mere',
  'waponi-woo',
  'rejection',
  'newbie-wilds',
  'world-seed',
];

/** A raw template path in what a player is told is a leak, never an answer. */
const RAW_PATH = /\/world\/(terminus|newbie-wilds|north)\b/;

const handle = uniqueHandle('live');
let p: Session;

beforeAll(async () => {
  p = await Session.open(handle);
}, 420_000);

afterAll(() => p?.close());

suite('the live world: the lounge and the bar, and nothing placeholder', () => {
  it('step 4 — it boots with no error naming a missing pack', () => {
    const logPath = process.env.WIRE_SERVER_LOG;
    expect(logPath, 'the run reads the world it booted').toBeTruthy();
    const log = readFileSync(logPath!, 'utf8');
    for (const id of FOLDED) {
      expect(log, `pack '${id}' installed`).not.toMatch(new RegExp(`PackApi: '${id}' installed`));
    }
    expect(log).not.toMatch(/PackApi: '[a-z-]+' (?:needs|requires|depends on) [^\n]*(?:not installed|missing|absent)/i);
    expect(log).not.toMatch(/test-fixtures/);
  });

  it('step 4 — a new player arrives in the lounge and walks to the bar', async () => {
    expect(squash(await p.prose('look'))).toMatch(/The Pantera's Box Lounge/);
    const go = await p.cmd('go north');
    expect(go.status).toBe('ok');
    expect(squash(await p.prose('look'))).toMatch(/Dave's Bar/i);
  });

  it('step 5 — the bar reads its menu and its stock: answers, never a crash or a raw path', async () => {
    // ⚠ An order for what has run out is a refusal (the break list), not a
    // crash — the rail restocks from Market Street only over game hours.
    for (const c of ['menu', 'order pint']) {
      const r = await p.cmd(c);
      const said = squash(await r.said());
      expect(r.status, `${c}: ${said}`).not.toBe('error');
      expect(said, c).not.toMatch(RAW_PATH);
    }
  });

  it('step 5 — the lounge terminal lists Market Street, honestly', async () => {
    // ⭐ The fold left the terminal with no destination; Market Street
    // (eternal-city W4) is its first live stop. Still never a crash or a
    // raw placeholder path.
    expect((await p.cmd('go south')).status).toBe('ok');
    for (const c of ['look terminal', 'tpa']) {
      const r = await p.cmd(c);
      const said = squash(await r.said());
      expect(r.status, `${c}: ${said}`).not.toBe('error');
      expect(said, c).not.toMatch(RAW_PATH);
      if (c === 'tpa') expect(said, 'the board lists Market Street').toMatch(/Market Street/);
    }
    expect((await p.cmd('go north')).status).toBe('ok');
  });

  it('step 6 — no row under the placeholder roots loads', async () => {
    for (const path of [
      '/world/terminus/city/terminal/thing/arrival-terminal',
      '/world/newbie-wilds/crossroads/hub',
      '/world/north/station',
    ]) {
      await expect(stage(path, 'invalidateCache'), path).rejects.toThrow(/nothing loads at/);
    }
  });

  it('step 7 — the world restarts and the player is still in the bar', async () => {
    p.close();
    await restartWorld();
    p = await Session.open(handle);
    expect(squash(await p.prose('look'))).toMatch(/Dave's Bar/i);
  }, 1_800_000);
});
