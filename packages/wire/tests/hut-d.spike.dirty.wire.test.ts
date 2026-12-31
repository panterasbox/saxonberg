/** SPIKE (spike/hut): what is in the hut now; asked again after a restart. Never merges. */
import { it } from 'vitest';
import { standIn, Session, PLAZA, TESTBED } from '../src/harness';
import { log, quiet, say } from './hut-lib';
export const DIRTY_REASON = 'a spike';
const ROOM = '/world/hut/place/hut';
it('D: what stands', async () => {
  log('\n=========== D', process.env.HUT_LABEL ?? '', new Date().toISOString());
  const v = await standIn(PLAZA, 'hut-vis');
  await say(v, 'look', 'visitor');
  await say(v, 'go hut', 'visitor');
  await say(v, 'look', 'visitor');
  await say(v, 'look lamp', 'visitor');
  await say(v, 'cook hut-salad', 'visitor');
  await say(v, ';hutknock', 'visitor');
  await say(v, 'talk keeper', 'visitor');
  const w = await standIn('/world/terminus/city/infirmary/ward', 'hut-vw');
  await say(w, 'go shed', 'ward visitor');
  const founder = await Session.open('founder', { startLocation: PLAZA, wizard: true });
  await say(founder, 'pack status hut', 'founder');
  await say(founder, 'pack provision hut', 'founder');
  await say(founder, 'pack status test-fixtures', 'founder');
  if (process.env.HUT_LABEL === 'before the restart') {
    const nbr = await standIn(PLAZA, 'hut-nb2', { committees: [TESTBED] });
    await say(nbr, 'title offline /world/hut', 'the neighbor');
  }
  await quiet(500);
}, 300_000);
