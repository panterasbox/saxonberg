/** SPIKE (spike/hut): change it, take from it, take it away. Never merges. */
import { it } from 'vitest';
import { execFileSync } from 'child_process';
import { readFileSync, writeFileSync, rmSync } from 'fs';
import { standIn, Session, PLAZA, TESTBED, SERVER_URL } from '../src/harness';
import { HUT, log, quiet, rest, say, stall, watch } from './hut-lib';
export const DIRTY_REASON = 'a spike';
const WARD = '/world/terminus/city/infirmary/ward';
const ROOM = '/world/hut/place/hut';
const edit = (f: string, a: string, b: string): void => {
  const t = readFileSync(`${HUT}/${f}`, 'utf8');
  if (!t.includes(a)) throw new Error(`no '${a}' in ${f}`);
  writeFileSync(`${HUT}/${f}`, t.replace(a, b));
};
const sync = (f: Session, label: string) => stall(label, () => say(f, `pack sync "${HUT}@all"`, 'founder'));
it('C: change, remove, take away', async () => {
  log('\n=========== C', new Date().toISOString());
  const founder = await Session.open('founder', { startLocation: PLAZA, wizard: true });
  await say(founder, 'pack provision hut', 'founder');
  await say(founder, 'pack staff hut', 'founder');
  await say(founder, 'pack staff shed', 'founder');
  // A neighbor's room saved round a conversation.
  const nbr = await standIn(WARD, 'hut-wnbr', { committees: ['/world/terminus', TESTBED] });
  const second = await standIn(WARD, 'hut-ward');
  const w = watch(second);
  await say(second, 'look', 'second (ward)');
  await say(second, 'talk registrar', 'second (ward)');
  await quiet(4000); w.dump('talking to the registrar'); w.mark();
  await sync(founder, 'an unchanged sync, once staffed');
  await quiet(2000); w.dump('an unchanged sync, mid-conversation, a live card open'); w.mark();
  const api = rest(nbr); const row = await api.read(WARD);
  const data = JSON.parse(row.body) as { exits: Record<string, unknown> };
  data.exits.shed = { destination: '/world/shed/place/shed' };
  await stall('the ward saved with a way to the shed', async () => log(await api.write(WARD, data, row.version)));
  await quiet(4000); w.dump('the new door, mid-conversation, a live card open'); w.mark();
  await say(second, 'look', 'second (ward)');
  nbr.close(); second.close();
  // Change a line, somebody inside with the lamp lit and talking to Oda.
  const guest = await standIn(ROOM, 'hut-guest');
  const g = watch(guest);
  await say(guest, 'look', 'guest');
  await say(guest, 'get tomato', 'guest');
  await say(guest, 'light lamp', 'guest');
  await say(guest, 'talk keeper', 'guest');
  await quiet(3000); g.mark();
  edit('content/world/hut/place/hut.yaml', 'The door is a flap of sailcloth.', 'The door is a flap of red sailcloth.');
  edit('content/world/hut/place/hut.yaml', '    - /stuff/thing/items/bowl\n', '    - /stuff/thing/items/bowl\n    - /trade/cooking/thing/cook-pot\n');
  edit('content/world/hut/thing/lamp.yaml', 'with a rag wick', 'with a new rag wick');
  edit('content/world/hut/agent/oda.yaml', 'keeper of the hut', 'keeper of the driftwood hut');
  edit('content/emotes/hutknock.yaml', 'twice', 'three times');
  await sync(founder, 'a changed line, somebody inside');
  await quiet(3000); g.dump('the guest, across the change'); g.mark();
  for (const c of ['look', 'look lamp', 'look keeper', 'cook hut-salad', ';hutknock']) await say(guest, c, 'guest');
  await quiet(8000); await say(guest, 'inventory', 'guest'); await say(guest, 'look', 'guest');
  const doc = await fetch(`${SERVER_URL()}/api/cms/read?backend=document&path=${encodeURIComponent('/world/hut/law/house-rules')}`, { headers: { cookie: guest.cookie } });
  log('the rule, read as the guest:', doc.status, (await doc.text()).slice(0, 500));
  // Remove the lamp.
  g.mark();
  edit('content/world/hut/place/hut.yaml', '    - /world/hut/thing/lamp\n', '');
  rmSync(`${HUT}/content/world/hut/thing/lamp.yaml`);
  await sync(founder, 'the lamp removed');
  await quiet(3000); g.dump('the guest, as the lamp goes'); g.mark();
  await say(guest, 'look', 'guest');
  log(execFileSync('git', ['-C', HUT, 'status', '--short']).toString());
}, 900_000);
