/** SPIKE (spike/hut): the hut put into a running world. Never merges. */
import { it } from 'vitest';
import { standIn, Session, PLAZA, TESTBED } from '../src/harness';
import { HUT, log, quiet, say, stall, watch } from './hut-lib';
export const DIRTY_REASON = 'a spike';
it('A: sync while somebody stands next door', async () => {
  log('\n=========== A', new Date().toISOString());
  const founder = await Session.open('founder', { startLocation: PLAZA, wizard: true });
  const neighbor = await standIn(PLAZA, 'hut-nbr', { committees: [TESTBED, '/world/terminus'] });
  const second = await standIn(PLAZA, 'hut-second');
  const w = watch(second);
  await say(neighbor, 'clone /world/terminus/city/mayfield-row/agent/walter --here', 'neighbor');
  await say(second, 'look', 'second');
  await say(second, 'talk walter', 'second');
  await quiet(4000);
  w.mark(); await quiet(15000); w.dump('15 s before anything (the baseline)');
  w.mark();
  await stall('sync, the folder alone', () => say(founder, `pack sync "${HUT}"`, 'founder'));
  await quiet(2000); w.dump('across the folder-alone sync'); w.mark();
  await stall('sync, the folder told of the installed packs', () => say(founder, `pack sync "${HUT}@all"`, 'founder'));
  await quiet(4000); w.dump('across the sync'); w.mark();
  await say(founder, 'pack status hut', 'founder');
  await say(second, 'look', 'second');
  await say(second, ';hutknock', 'second');
  await say(second, 'help hut salad', 'second');
}, 900_000);
