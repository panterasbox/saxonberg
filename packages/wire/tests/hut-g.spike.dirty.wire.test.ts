/** SPIKE (spike/hut): what is left, the door healing, and a stranger at the verb. Never merges. */
import { it } from 'vitest';
import { cpSync, rmSync } from 'fs';
import { standIn, Session, PLAZA } from '../src/harness';
import { HUT, log, quiet, say, stall, watch } from './hut-lib';
export const DIRTY_REASON = 'a spike';
it('G', async () => {
  log('\n=========== G', new Date().toISOString());
  const founder = await Session.open('founder', { startLocation: PLAZA, wizard: true });
  const v = await standIn(PLAZA, 'hut-g');
  await say(v, 'look', 'visitor'); await say(v, 'go hut', 'visitor'); await say(v, ';hutknock', 'visitor');
  const s = await standIn(PLAZA, 'hut-gs');
  await say(s, `pack sync "${HUT}@all"`, 'an ordinary player');
  rmSync(HUT, { recursive: true }); cpSync(`${HUT}-v2-kept`, HUT, { recursive: true });
  const w = watch(v);
  await stall('the hut put back', () => say(founder, `pack sync "${HUT}@all"`, 'founder'));
  await quiet(2000); w.dump('the hut put back'); 
  await say(v, 'go hut', 'visitor'); await say(v, ';hutknock', 'visitor');
  await say(v, 'look', 'visitor');
  // Stranded: taken away again round the visitor, who then tries everything.
  rmSync(`${HUT}/content/world`, { recursive: true }); 
  await say(founder, `pack sync "${HUT}@all"`, 'founder');
  for (const c of ['look here', 'look', 'where', 'go north', 'out', 'tpa', 'quit']) await say(v, c, 'stranded');
  const handle = v.handle; v.close(); await quiet(3000);
  try { const back = await Session.open(handle); await say(back, 'look', 'the stranded one, signed in again'); await say(back, 'inventory', 'the stranded one'); } catch (e) { log('THREW', (e as Error).message.slice(0, 400)); }
}, 400_000);
