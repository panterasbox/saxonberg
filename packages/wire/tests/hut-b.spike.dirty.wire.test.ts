/** SPIKE (spike/hut): the door, and walking in. Never merges. */
import { it } from 'vitest';
import { standIn, Session, PLAZA, TESTBED } from '../src/harness';
import { HUT, log, quiet, rest, say, stall, watch } from './hut-lib';
export const DIRTY_REASON = 'a spike';
it('B: a way in', async () => {
  log('\n=========== B', new Date().toISOString());
  const founder = await Session.open('founder', { startLocation: PLAZA, wizard: true });
  const neighbor = await standIn(PLAZA, 'hut-nbr', { committees: [TESTBED, '/world/terminus'] });
  const stranger = await standIn(PLAZA, 'hut-str');
  const second = await standIn(PLAZA, 'hut-second');
  const w = watch(second);
  await stall('sync a shed with no parents, the folder alone', () => say(founder, `pack sync "${HUT.replace(/hut$/, 'shed')}"`, 'founder'));
  await say(neighbor, 'clone /world/terminus/city/infirmary/agent/registrar --here', 'neighbor');
  await say(second, 'talk miren', 'second');
  await quiet(3000); w.mark();
  await stall('sync again, nothing changed', () => say(founder, `pack sync "${HUT}@all"`, 'founder'));
  await quiet(2000); w.dump('across an unchanged sync, mid-conversation'); w.mark();
  const api = rest(neighbor);
  const row = await api.read(PLAZA);
  log('plaza row read', row.version, row.message ?? '');
  const data = JSON.parse(row.body) as { exits: Record<string, unknown> };
  data.exits.hut = { destination: '/world/hut/place/hut' };
  await stall('the neighbor saves the plaza with a way to the hut', async () => log(await api.write(PLAZA, data, row.version)));
  await quiet(4000); w.dump('across the door opening'); w.mark();
  await say(second, 'look', 'second');
  await say(stranger, 'hut', 'stranger');
  await say(stranger, 'go hut', 'stranger');
  await quiet(2000); w.dump('as the stranger walks in'); w.mark();
  for (const c of ['look', 'light lamp', 'look', 'talk oda', 'cook hut-salad', 'inventory', ';hutknock', 'help law.house-rules', 'help house-rules', 'eat salad', 'map']) { await say(stranger, c, 'stranger'); await quiet(1500); }
  await say(second, 'go hut', 'second'); await quiet(1500);
  await say(second, 'look', 'second');
  await say(second, 'out', 'second');
  await say(second, 'look', 'second');
}, 900_000);
