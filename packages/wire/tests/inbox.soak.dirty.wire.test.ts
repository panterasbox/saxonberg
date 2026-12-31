/**
 * ⭐ **How the game reaches you — the soak drive** (the inbox build). The soak
 * lane runs it after merge (`pnpm wire:soak inbox`, `WIRE_SOAK=1`);
 * `pnpm wire` / `wire:dirty` exclude `*.soak.*`. Written with the build, not run.
 *
 *  S1 · span, REAL time — thirty days pass: an entry that was read drops from
 *       its list, and one that was not is still there, unread, however long its
 *       owner was away. The entries carry real milliseconds and nothing in the
 *       game moves that clock, so only thirty real days prove it. Its blocking
 *       twin sets the dates: `SocialLogic.inbox.test.ts`, *keeps the newest 500,
 *       and drops a read notice older than 30 days*.
 *  S2 · span, REAL time — two weeks away loses a seat (Estate Act S.3, the
 *       shipped vacancy period), and the house's message is waiting. Its blocking
 *       twin sets the absence: `inbox.dirty` step 6c.
 *
 * ⭐ A first run SEEDS two people and records them in `.wire/inbox-soak.json`; a
 * run that many days later reads them again. Between the two each step skips,
 * saying how long is left: a skip is not a pass. ⚠ The people live in the
 * world's database. A run that finds them gone (the lane drops its database
 * before each world) says so and seeds again, so the spans are held by a world
 * left standing, or one booted on the same database.
 */

import { describe as suite, it, expect, afterAll } from 'vitest';
import type { TaskContext } from 'vitest';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { Session, declareFile, expectOk, plain, uniqueHandle, PLAZA } from '../src/harness';

export const DIRTY_REASON = 'signs people up, fills a seat, files messages, and keeps a seed file between runs';

declareFile({
  file: 'inbox.soak.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'compact-law', 'saxonberg'],
  dirtyReason: DIRTY_REASON,
});

const DAY_MS = 86_400_000;
/** A read entry is kept this long. */
const READ_KEPT_DAYS = 30;
/** Estate Act S.3's shipped vacancy period. */
const VACANCY_DAYS = 14;
const DAY_S = 86_400;
const NEWSROOM = '/world/testbed/idea/newsroom';
const SEED = join(dirname(fileURLToPath(import.meta.url)), '..', '.wire', 'inbox-soak.json');

interface Seed {
  at: number;
  /** Two entries in each list, one read and one not. */
  keeper: string;
  /** Holds a seat at the newsroom. */
  crier: string;
}

const open: Session[] = [];
afterAll(() => {
  for (const s of open) if (s.isOpen()) s.close();
});

/** `line`'s answer, as a player reads it. */
async function said(s: Session, line: string): Promise<string> {
  await s.drainProse();
  return plain(await (await s.cmd(line)).said())
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ');
}

async function comes(handle: string): Promise<Session> {
  const s = await Session.open(handle, { startLocation: PLAZA, accountAgeS: DAY_S });
  open.push(s);
  return s;
}

/** Stand the two of them up, and leave them alone. */
async function seed(): Promise<Seed> {
  const pm = await Session.open('founder', { startLocation: PLAZA });
  open.push(pm);
  const [keeper, crier, writer] = [await comes(uniqueHandle('inbox-keeper')), await comes(uniqueHandle('inbox-crier')), await comes(uniqueHandle('inbox-writer'))];
  for (const s of [keeper, crier, writer]) expectOk(await s.cmd('introduce'));
  expectOk(await writer.cmd(`contacts add ${keeper.handle} friends`));
  for (const s of [keeper, writer]) expectOk(await s.cmd('chat join help'));
  expectOk(await keeper.cmd('chat help hello from the keeper'));
  expectOk(await writer.cmd(`dm ${keeper.handle} read long ago soakread`));
  expectOk(await writer.cmd(`chat help hey @${keeper.handle} soakread`));
  await keeper.listen(2_000).catch(() => '');
  for (const line of ['messages read all', 'inbox read all']) expectOk(await keeper.cmd(line));

  expectOk(await pm.cmd(`house appoint ${crier.handle} to member at /world/testbed/idea/criers-guild`));
  expectOk(await pm.cmd(`house appoint ${crier.handle} to crier at ${NEWSROOM}`));
  for (const line of ['messages read all', 'inbox read all']) expectOk(await crier.cmd(line));

  keeper.close();
  crier.close();
  await new Promise((r) => setTimeout(r, 5_000));
  expectOk(await writer.cmd(`dm ${keeper.handle} never read soakunread`));
  expectOk(await writer.cmd(`chat help and again @${keeper.handle} soakunread`));

  const made: Seed = { at: Date.now(), keeper: keeper.handle, crier: crier.handle };
  mkdirSync(dirname(SEED), { recursive: true });
  writeFileSync(SEED, JSON.stringify(made));
  return made;
}

/** The people seeded `days` or more ago, or a skip that says why there are none to read yet. */
async function seededFor(days: number, step: string, ctx: TaskContext): Promise<Seed | null> {
  if (!existsSync(SEED)) {
    const made = await seed();
    console.info(`[inbox soak] ${step} SEEDED ${made.keeper} and ${made.crier}: read them again in ${days} days`);
    ctx.skip();
    return null;
  }
  const made = JSON.parse(readFileSync(SEED, 'utf8')) as Seed;
  const left = days - (Date.now() - made.at) / DAY_MS;
  if (left > 0) {
    console.info(`[inbox soak] ${step} SKIPPED — ${left.toFixed(1)} days to go`);
    ctx.skip();
    return null;
  }
  return made;
}

/** The world the people were seeded in is gone: seed the next span, and say so. */
async function startOver(step: string, ctx: TaskContext): Promise<void> {
  rmSync(SEED, { force: true });
  await seed();
  console.info(`[inbox soak] ${step} SKIPPED — this world's database is younger than the seed; seeded again`);
  ctx.skip();
}

suite('how the game reaches you: the soak drive', () => {
  it('S2 [span · real time] — two weeks away loses a seat, and the message is waiting', async (ctx) => {
    const made = await seededFor(VACANCY_DAYS, 'S2', ctx);
    if (made === null) return;
    const crier = await comes(made.crier);
    const messages = await said(crier, 'messages');
    if (/You have no messages\./.test(messages)) return startOver('S2', ctx);
    expect(messages, messages).toMatch(/● The testbed newsroom/i);
    expect(messages, messages).toMatch(/While you were away \([a-z -]+ days\) your seat at the testbed newsroom was vacated/i);
    const pm = await Session.open('founder', { startLocation: PLAZA });
    open.push(pm);
    expect(await said(pm, `house roster at ${NEWSROOM}`)).not.toMatch(new RegExp(made.crier, 'i'));
  }, 1_800_000);

  it('S1 [span · real time] — thirty days: what was read has gone from both lists, what was not is still unread', async (ctx) => {
    const made = await seededFor(READ_KEPT_DAYS, 'S1', ctx);
    if (made === null) return;
    const keeper = await comes(made.keeper);
    const messages = await said(keeper, 'messages');
    if (/You have no messages\./.test(messages)) return startOver('S1', ctx);
    expect(messages, messages).toMatch(/Messages — 1 unread\s+1 ● .+never read soakunread/);
    expect(messages, messages).not.toContain('soakread');
    const inbox = await said(keeper, 'inbox');
    expect(inbox, inbox).toMatch(/● .+ mentioned you in #help/);
    expect(inbox, inbox).toContain('and again');
    expect(inbox, inbox).not.toContain('hey @');
  }, 1_800_000);
});
