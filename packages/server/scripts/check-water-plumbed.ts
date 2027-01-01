/**
 * check-water-plumbed — ⭐⭐ **a room's plumbing word names a real pipe, and
 * nobody props one by hand** (water-supply; rewritten at review, 2026-11-06).
 *
 * A tap implies its pipe: a plumbed place (`PlumbedMixin`) stands up the run
 * its `plumbing:` word names — `/stuff/thing/fixture/<word>-run` — the first
 * time a fixture needs it, and the default word (`plumbing.defaultRun`) when
 * its row says nothing. So the ordinary room authors nothing. This gate keeps
 * that true, five ways:
 *
 *   1. every authored `plumbing:` is `none` or a word whose run row exists;
 *   2. the default word in the platform settings names a run row too;
 *   3. ⭐ no room props a PRE-LAID run (`/stuff/thing/fixture/*-run`) — the
 *      pattern this replaced, where every room with a tap had to carry a pipe
 *      object and a gate forced it on sixteen rooms. A plumber's job (a run
 *      with a bill, laid with `fit`, under `/trade/plumbing/`) is not that and
 *      stays allowed. A ratchet at zero.
 *   4. ⭐⭐ `plumbing:` is said only on a ROOM — a row whose class composes
 *      `PlumbedMixin` (`Room`, `Hall` and their kept twins). The field is
 *      the room rung's, not every place's (review question P2);
 *   5. ⭐ a tap that needs a pipe stands in a room — anywhere else it reads
 *      unplumbed for ever. Exempt: a tap on a named source (`suppliedBy:`),
 *      in a `Street` (its pipe is under the street), beside its own store,
 *      and natural water (`natural: true` — a pond, a leat).
 *
 * A misspelled word fails HERE, at the content check — never as a room that
 * quietly reads unplumbed.
 */

import { readFileSync, existsSync } from 'fs';
import { join, resolve, dirname, relative } from 'path';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { composesMixin, effectiveRows, extendsAny, inheritanceIndex, packSources } from './pack-roots';

export const WATER_PLUMBED_CEILING = 0;

const SERVER_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO_ROOT = resolve(SERVER_ROOT, '../..');
const CONTENT = join(REPO_ROOT, 'packages/content');

interface Row {
  file: string;
  class: string;
  /** The effective data — the row's own over its `extends:` chain. */
  data: Record<string, unknown>;
}

/** Every template row, through the one reader (#213): class and data folded along the chain. */
function rows(): Map<string, Row> {
  const out = new Map<string, Row>();
  for (const r of effectiveRows(inheritanceIndex(), { includeAbstract: true })) {
    if (r.pack === 'kernel') continue;
    out.set(r.path, { file: r.file, class: r.class ?? '', data: r.data });
  }
  return out;
}

function classOf(all: Map<string, Row>, path: string): string {
  return all.get(path)?.class ?? '';
}

/** A row's props — its effective list (`by-entry` inheritance folded). */
function propsOf(all: Map<string, Row>, path: string): string[] {
  const r = all.get(path);
  if (!r || !Array.isArray(r.data.props)) return [];
  return (r.data.props as unknown[]).map((p) =>
    typeof p === 'string' ? p : String((p as { template?: unknown })?.template ?? ''),
  );
}

const RUN_CLASS = '/platform/thing/PipeRun';
const RUN_ROW = (word: string): string => `/stuff/thing/fixture/${word}-run`;
const PRELAID = /^\/stuff\/thing\/fixture\/[a-z0-9-]+-run$/;

/** The shipped default word, read from the platform pack's settings. */
function defaultRunWord(): string | null {
  const f = join(CONTENT, 'platform/documents/settings/world/water.settings.yaml');
  if (!existsSync(f)) return null;
  const doc = YAML.parse(readFileSync(f, 'utf8')) as { settings?: { key?: string; value?: unknown }[] };
  const row = (doc?.settings ?? []).find((r) => r?.key === 'plumbing.defaultRun');
  return typeof row?.value === 'string' ? row.value : null;
}

const FIXTURE_CLASS = '/platform/thing/WaterFixture';
const STREET_CLASS = '/platform/place/Street';
const STORE_CLASS = '/platform/thing/WaterStore';

function main(): void {
  const all = rows();
  const sources = packSources();
  const mixinCache = new Map<string, boolean>();
  const findings: string[] = [];
  const isRun = (path: string): boolean => classOf(all, path) === RUN_CLASS;
  const isRoom = (path: string): boolean => {
    const cls = classOf(all, path);
    return cls !== '' && composesMixin(cls, 'PlumbedMixin', sources, mixinCache);
  };
  const isA = (path: string, root: string): boolean => {
    const cls = classOf(all, path);
    return cls !== '' && extendsAny(cls, [root], 0, sources);
  };
  for (const [path, row] of all) {
    const word = row.data.plumbing;
    if (word !== undefined && !isRoom(path)) {
      findings.push(
        `${relative(REPO_ROOT, row.file)}: says \`plumbing:\` but its class is not a room — only a ` +
          `Room, a Hall or their kept twins are plumbed (the field is theirs, not every place's)`,
      );
    }
    if (word !== undefined) {
      if (typeof word !== 'string' || word.trim() === '') {
        findings.push(`${relative(REPO_ROOT, row.file)}: plumbing must be a run word or 'none', got ${JSON.stringify(word)}`);
      } else if (word !== 'none' && !isRun(RUN_ROW(word))) {
        findings.push(`${relative(REPO_ROOT, row.file)}: plumbing: ${word} names no run (${RUN_ROW(word)})`);
      }
    }
    if (!/\/place\//.test(path) && !row.class.includes('/place/')) continue;
    const props = propsOf(all, path);
    // ⭐ A tap that needs a pipe stands in a room: anywhere else it reads
    // unplumbed for ever. Not one on a named source (`suppliedBy:`), in a
    // street (its pipe is under the street), beside its own store, or a
    // natural water (a pond, a leat) that no pipe brought.
    const ownStore = props.some((p) => isA(p, STORE_CLASS));
    if (!isRoom(path) && !isA(path, STREET_CLASS) && !ownStore) {
      for (const p of props) {
        if (!isA(p, FIXTURE_CLASS)) continue;
        const fixture = all.get(p);
        if (fixture?.data.natural === true) continue;
        if (fixture && typeof fixture.data.suppliedBy === 'string' && fixture.data.suppliedBy !== '') continue;
        findings.push(
          `${relative(REPO_ROOT, row.file)}: props the tap ${p}, which needs a pipe, but is not a room — ` +
            `make it a Room or a Hall (or name the tap's source with \`suppliedBy:\`)`,
        );
      }
    }
    for (const p of props) {
      if (PRELAID.test(p) && isRun(p)) {
        findings.push(`${relative(REPO_ROOT, row.file)}: props the pre-laid run ${p} — a tap implies its pipe; say \`plumbing: <word>\` instead`);
      }
    }
  }
  const def = defaultRunWord();
  if (def === null || !isRun(RUN_ROW(def))) {
    findings.push(`platform settings: plumbing.defaultRun (${JSON.stringify(def)}) names no run row`);
  }
  const n = findings.length;
  // eslint-disable-next-line no-console -- the gate's own report
  console.log(`check-water-plumbed: ${n} plumbing finding(s) (ceiling ${WATER_PLUMBED_CEILING}).`);
  if (n > WATER_PLUMBED_CEILING) {
    for (const f of findings) console.error(`  ✗ ${f}`);
    console.error(
      'check-water-plumbed: FAIL — a room says its pipe with one word (`plumbing: lead`, `none`) or ' +
        'nothing at all (the default); the word must name /stuff/thing/fixture/<word>-run, and no room ' +
        'props a pre-laid run by hand.',
    );
    process.exit(1);
  }
}

main();
