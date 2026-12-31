/** SPIKE (spike/hut): the recipe by hand; the place taken away round somebody. Never merges. */
import { it } from 'vitest';
import { rmSync } from 'fs';
import { standIn, Session, PLAZA, storedRows } from '../src/harness';
import { HUT, log, quiet, say, stall, watch } from './hut-lib';
export const DIRTY_REASON = 'a spike';
const ROOM = '/world/hut/place/hut';
const left = (when: string): void => {
  for (const [c, f] of [['content', { path: /^\/world\/(hut|shed)(\/|$)/ }], ['documents', { path: /^\/world\/(hut|shed)(\/|$)/ }], ['parcels', {}], ['pack_installs', {}], ['groups', {}], ['holder_snapshots', {}], ['location_graph', {}]] as const) {
    try {
      const rows = storedRows(c, {}).filter((r) => /\/world\/(hut|shed)|"packId":"(hut|shed)"/.test(JSON.stringify(r)));
      log(`   ${when}: ${c}: ${rows.length} ${JSON.stringify(rows.map((r) => r.path ?? r.extent ?? r.packId ?? r.scope ?? r._id)).slice(0, 500)}`);
      void f;
    } catch (e) { log(`   ${when}: ${c}: ${(e as Error).message.slice(0, 160)}`); }
  }
};
it('E: by hand, then gone', async () => {
  log('\n=========== E', new Date().toISOString());
  const founder = await Session.open('founder', { startLocation: PLAZA, wizard: true });
  const cook = await standIn(ROOM, 'hut-cook');
  for (const c of ['get tomatoes', 'get onions', 'put tomato in pot', 'put tomato in pot', 'put onions in pot', 'look pot', 'cook', 'stir pot', 'inventory', 'look']) { await say(cook, c, 'cook'); await quiet(1500); }
  const sleeper = await standIn(ROOM, 'hut-sleeper');
  await say(sleeper, 'look', 'the one who signs out'); const sleeperHandle = sleeper.handle;
  await sleeper.signOut();
  const inShed = await standIn('/world/shed/place/shed', 'hut-shed');
  const sw = watch(inShed);
  await say(cook, 'talk keeper', 'cook');
  const g = watch(cook); await quiet(1500);
  left('before');
  g.mark(); sw.mark();
  await stall('title offline on the shed', () => say(founder, 'title offline /world/shed', 'founder'));
  await quiet(2500); sw.dump('somebody in the shed as it goes offline');
  await say(inShed, 'look', 'was in the shed');
  rmSync(`${HUT}/content`, { recursive: true });
  g.mark();
  await stall('the hut emptied, somebody inside', () => say(founder, `pack sync "${HUT}@all"`, 'founder'));
  await quiet(4000); g.dump('somebody in the hut as it goes'); g.mark();
  for (const c of ['look', 'inventory', 'out', 'say hello', 'look', 'map', ';hutknock', 'go plaza']) await say(cook, c, 'in the hut');
  const plaza = await standIn(PLAZA, 'hut-last');
  await say(plaza, 'look', 'next door'); await say(plaza, 'go hut', 'next door');
  try { const back = await Session.open(sleeperHandle); await say(back, 'look', 'the one who signed out, back'); } catch (e) { log('signing back in THREW', (e as Error).message.slice(0, 500)); }
  left('after');
  await say(founder, 'pack status hut', 'founder'); await say(founder, 'errors', 'founder');
}, 600_000);
