/**
 * check-openings — ⭐⭐ **an opening is a judgment about a PERSON, so the
 * criterion must be nameable and the sign must be reachable.**
 *
 * Lens 6's governance limb: when a mechanism judges a person, name the
 * criterion and name the appeal. A hiring criterion is exactly that, so
 * this gate holds five things true across every pack's rows:
 *
 * 1. **The vocabulary is closed.** A `requires` key outside
 *    `{gigs, discipline, band}` is refused — no seat may select on
 *    species, lineage, trait, renown or wealth, and it must not be
 *    possible to add one by typing it in a row. (`Position.fromData`
 *    throws too; this catches it at build time instead of at boot.)
 * 2. **The words resolve.** A `band` outside the competence ladder, or a
 *    `discipline` no shipped `Discipline` row keys, is a criterion
 *    nothing can ever satisfy — a wall wearing a sign's clothes.
 * 3. ⭐ **A house must be REACHABLE from the places it operates.** The
 *    help-wanted sign, `buy`, `house` and the bank all read the LIVE house
 *    operating a room, and nothing is booted to make one live (the scan
 *    sweep, 2026-10-14): the location graph attaches the house to the
 *    places its `operatingLocations` name, and loading the place stands it
 *    up. So every operated path must be a room, or a fixture placed in one.
 *    (Until the sweep this rule said an advertising house must be a
 *    `boot:` entry.)
 * 4. ⭐ **A fulfilling seat's holder must stand somewhere its house
 *    operates.** `isFulfilling` is employer-bounded, so a roster assignee
 *    in a room the business does not list silently stops fulfilling —
 *    exactly the regression the maker-marker retirement could have
 *    shipped.
 * 5. ⭐⭐ **A par line's supplier must be findable.** `restocks` resolves a
 *    supplier by the ROOM its counter stands in, so a house that lists
 *    only its counter fixture is not a supplier at all and the order is
 *    skipped silently — no decline, no log line, no posting. This is the
 *    one that ate the tailor's cloth order and the build's own
 *    more-than-one-supplier acceptance criterion.
 *
 * 6. ⭐⭐ **Hiring's references agree, both ways** (hiring D8). Each
 *    direction of each relation is authored on the row that is asked the
 *    question, and a pair counts only when both rows agree — so a
 *    disagreement is silent at the act, by design, and LOUD here:
 *      - **job ↔ ad**: a seat's `ads` names an ad whose `jobs` names the
 *        seat back, and every job an ad names is a seat that names the ad;
 *      - **employer ↔ guild**: a seat's `requires.member` names a guild
 *        whose membership seat's `hiredBy` names the seat back, and every
 *        `hiredBy` entry is a seat that requires the guild;
 *      - **ad ↔ anywhere**: an ad's `realm: ooc` needs a poster whose realm
 *        (authored, or the publisher default `ooc`) is `ooc` too.
 *    Plus every seat and every ad parses (`Position`, `Ad` — the runtime's
 *    own throws, caught before boot), an organization has at most one
 *    membership seat, and an ad's poster is an organization row.
 * 7. ⭐ **A person-run seat that can open says how it is filled** (D6):
 *    where a person appoints (any authority but an NPC `entity` or
 *    nothing), a seat with a `headcount`, a rostered hand or `membership`
 *    states `hiring` or names an ad — so the default (reviewed) never
 *    lands on a house by surprise.
 *
 * Plus: `confers:` must never come back (the retired seam), and
 * `fulfills` / `purchases` / `headcount` must be the types they claim.
 *
 * Ceiling 0. Self-enrolls: `lint:family` derives its roster from
 * package.json.
 */

import { readFileSync, readdirSync, statSync, existsSync } from 'fs';
import { join, relative } from 'path';
import YAML from 'yaml';
import { CONTENT,
  classFileOf,
  composesMixin,
  effectiveDoc,
  effectiveRow,
  inheritanceIndex,
  packSources,
  type InheritanceIndex,
  type PackSource,
} from './pack-roots';
import { COMPETENCE_BANDS } from '../src/mud/lib/advancement/CompetenceBand';
import { POSITION_REQUIREMENT_KEYS, Position } from '../src/mud/lib/employment/Position';
import { Ad } from '../src/mud/lib/employment/Ad';
import { Authority } from '../src/mud/lib/employment/Authority';
import { packManifests, shippedDirOf } from './pack-roots';

/** One organization row, as the hiring arms (6, 7) read it. */
export interface HiringOrgRow {
  /** The path the row installs at. */
  path: string;
  /** Where to point a finding. */
  file: string;
  /** The row's effective `data`. */
  data: Record<string, unknown>;
  /**
   * ⭐ Is the house owned through a cap table (its class composes
   * `CapTableMixin` — a `Company`)? Then its owners appoint when the row
   * names no authority, which is the class's answer, not the row's
   * (idea-rows D14: `Company.getAppointingAuthority`).
   */
  ownedByCapTable?: boolean;
}

/** One `ad` document, as shipped. */
export interface HiringAdRow {
  /** The document path (`<pack root>/ads/<leaf>`). */
  path: string;
  file: string;
  data: Record<string, unknown>;
}

/**
 * ⭐⭐ Arms 6 and 7 — hiring's two-way agreements (D8) and the stated mode
 * (D6), over rows already read. Pure, so a fixture can prove each finding
 * fires. Returns the findings, each `  <file>\n    <message>`.
 */
export function hiringFindings(orgRows: readonly HiringOrgRow[], adRows: readonly HiringAdRow[]): string[] {
  const out: string[] = [];
  const say = (file: string, msg: string): void => {
    out.push(`  ${file}\n    ${msg}`);
  };
  const orgs = new Map<string, { row: HiringOrgRow; seats: Map<string, Position> }>();
  for (const row of orgRows) {
    const seats = new Map<string, Position>();
    const raw = Array.isArray(row.data.positions) ? (row.data.positions as Array<Record<string, unknown>>) : [];
    for (const p of raw) {
      try {
        const seat = Position.fromData(p as never);
        seats.set(seat.key, seat);
      } catch (err) {
        say(row.file, `position '${String(p?.key ?? '(no key)')}': ${(err as Error).message}`);
      }
    }
    orgs.set(row.path, { row, seats });
  }
  const ads = new Map<string, { row: HiringAdRow; ad: Ad }>();
  for (const row of adRows) {
    try {
      ads.set(row.path, { row, ad: new Ad(row.path, row.data) });
    } catch (err) {
      say(row.file, (err as Error).message);
    }
  }
  const seatName = (org: string, key: string): string => `'${key}' at ${org}`;

  // ── the ads' side: poster, realm, and every job they claim ──
  for (const { row, ad } of ads.values()) {
    const poster = orgs.get(ad.postedBy);
    if (!poster) {
      say(row.file, `posted by '${ad.postedBy}', which is no organization row`);
    } else {
      // ⚠ A publisher's realm DEFAULTS to `ooc` (`Publisher.realm`), and
      // `lint:row-repeats` deletes an authored default — so the poster's
      // realm is its authored value or the default, and the ad's own
      // `realm: ooc` is the switch: an ad read from anywhere needs a poster
      // that is out of the fiction too (D8, G13).
      const posterRealm = (poster.row.data.realm as string | undefined) ?? 'ooc';
      if (ad.readFromAnywhere() && posterRealm !== 'ooc') {
        say(
          row.file,
          `says \`realm: ooc\` but its poster ${ad.postedBy} is \`realm: ${posterRealm}\` — an ad over an ` +
            `in-fiction poster is never read from anywhere (D8)`,
        );
      }
    }
    for (const job of ad.jobs()) {
      const seat = orgs.get(job.organization)?.seats.get(job.position);
      if (!seat) {
        say(row.file, `lists the job ${seatName(job.organization, job.position)}, which no organization row authors`);
      } else if (!seat.ads.includes(ad.path)) {
        say(
          row.file,
          `lists the job ${seatName(job.organization, job.position)}, but that seat's \`ads\` ` +
            `does not name ${ad.path} — one-sided, so the job is NOT on the ad (D8)`,
        );
      }
    }
  }

  // ── the seats' side ──
  for (const { row, seats } of orgs.values()) {
    const members = [...seats.values()].filter((s) => s.membership);
    if (members.length > 1) {
      say(row.file, `has ${String(members.length)} membership seats (${members.map((m) => m.key).join(', ')}) — a guild has one`);
    }
    const authority =
      Authority.fromData(row.data.appointingAuthority ?? row.data.proprietorPath) ??
      (row.ownedByCapTable ? Authority.fromData({ kind: 'owners' }) : null);
    const personRun = authority !== null && authority.kind !== 'entity';
    const roster = Array.isArray(row.data.rosterSlots) ? (row.data.rosterSlots as Array<Record<string, unknown>>) : [];
    for (const seat of seats.values()) {
      // job → ad
      for (const adPath of seat.ads) {
        const named = ads.get(adPath);
        if (!named) {
          say(row.file, `position '${seat.key}' names the ad ${adPath}, which no pack ships`);
        } else if (!named.ad.jobs().some((j) => j.organization === row.path && j.position === seat.key)) {
          say(
            row.file,
            `position '${seat.key}' names the ad ${adPath}, whose \`jobs\` does not list it back — ` +
              `one-sided, so the job is NOT on the ad (D8)`,
          );
        }
      }
      // employer → guild
      const guildPath = seat.requires?.member;
      if (guildPath) {
        const guild = orgs.get(guildPath);
        const membership = guild ? [...guild.seats.values()].find((s) => s.membership) : undefined;
        if (!guild) {
          say(row.file, `position '${seat.key}' requires membership of ${guildPath}, which is no organization row`);
        } else if (!membership) {
          say(row.file, `position '${seat.key}' requires membership of ${guildPath}, which has no membership seat`);
        } else if (!membership.hiredBy.some((h) => h.organization === row.path && h.position === seat.key)) {
          say(
            row.file,
            `position '${seat.key}' requires membership of ${guildPath}, whose membership seat's ` +
              `\`hiredBy\` does not list it back — one-sided (D8)`,
          );
        }
      }
      // guild → employer
      for (const h of seat.hiredBy) {
        const employer = orgs.get(h.organization)?.seats.get(h.position);
        if (!employer) {
          say(row.file, `position '${seat.key}' is hired from by ${seatName(h.organization, h.position)}, which no row authors`);
        } else if (employer.requires?.member !== row.path) {
          say(
            row.file,
            `position '${seat.key}' is hired from by ${seatName(h.organization, h.position)}, ` +
              `which does not require membership of ${row.path} — one-sided (D8)`,
          );
        }
      }
      // 7 — a person-run seat that can open says how it is filled.
      if (!personRun || seat.hiring || seat.ads.length > 0) continue;
      const rostered = roster.some((a) => a.positionKey === seat.key && a.assignee);
      if ((seat.headcount ?? 0) >= 1 || rostered || seat.membership) {
        say(
          row.file,
          `position '${seat.key}' can open and a person appoints here (${authority.kind}), but it ` +
            `states no \`hiring\` and names no ad.\n    ⚠ Unstated, a person-run seat is REVIEWED ` +
            `(D6) — say \`hiring: on-the-spot\` to keep instant hire, or name the ad it is applied through.`,
        );
      }
    }
  }
  return out;
}

/** Every `ad` document every pack ships, at the path it installs at. */
function shippedAds(): HiringAdRow[] {
  const dir = shippedDirOf('ad');
  const out: HiringAdRow[] = [];
  for (const m of packManifests()) {
    const base = join(m.dir, 'content', dir);
    for (const file of walk(base)) {
      const leaf = relative(base, file).replace(/\.yaml$/, '').split(/[\\/]/).join('/');
      let data: Record<string, unknown>;
      try {
        data = (YAML.parse(readFileSync(file, 'utf8')) ?? {}) as Record<string, unknown>;
      } catch {
        continue; // a malformed file is the installer's finding
      }
      out.push({ path: `${m.root}/${dir}/${leaf}`, file: relative(join(CONTENT, '..', '..'), file), data });
    }
  }
  return out;
}

// ⚠ Template inheritance: a CHILD row states no `class:`, so selecting on
// the raw field skips it SILENTLY — which reads exactly like a pass. Every
// row this gate parses goes through `effectiveDoc` first.
let _inheritIdx: InheritanceIndex | null = null;
function inheritIdx(): InheritanceIndex {
  return (_inheritIdx ??= inheritanceIndex());
}
let _sources: PackSource[] | null = null;
function sources(): PackSource[] {
  return (_sources ??= packSources());
}


const EXIT_ON_FINDINGS = true; // CI-gating

interface Row {
  file: string;
  pack: string;
  /** The template path this row would install at. */
  path: string;
  doc: Record<string, unknown>;
}

function walk(dir: string, out: string[] = []): string[] {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const e of entries) {
    const full = join(dir, e);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (e.endsWith('.yaml')) out.push(full);
  }
  return out;
}

function main(): void {
const packs = readdirSync(CONTENT).filter((p) =>
  existsSync(join(CONTENT, p, 'pack.yaml')),
);

/** Every Discipline key any pack ships — the vocabulary a `requires` may name. */
const disciplines = new Set<string>();
for (const pack of packs) {
  for (const file of walk(join(CONTENT, pack, 'content'))) {
    if (!file.includes(`${'/'}idea${'/'}Discipline${'/'}`)) continue;
    disciplines.add(file.split('/').pop()!.replace(/\.yaml$/, ''));
  }
}

/** Every row that carries `positions:`, with the template path it installs at. */
const rows: Row[] = [];
/**
 * Where a thing STANDS: `agent path | fixture path → room path`, read off
 * every location row's `cast:` and `props:` lists. That is how content
 * places people and fixtures, so it is how this gate resolves "here".
 */
const roomOf = new Map<string, string>();
/** Every TPA console's `seatIn:`, by the console's path. */
const containerOf = new Map<string, string>();
/**
 * ⭐ The two classes that make a room a place somebody can BUY at. Both
 * compose `ConsignmentShelfMixin` (a `Stock` counter IS a shelf too),
 * and `restocks` finds a supplier by looking for one of them.
 */
const COUNTER_CLASSES = new Set([
  '/trade/shopkeeping/thing/Stock',
  '/trade/shopkeeping/thing/ConsignmentShelf',
]);
/** Every counter row's template path. */
const counters = new Set<string>();
/** Every house's `operatingLocations`, by the path the house installs at. */
const operatingByPath = new Map<string, string[]>();
/** Every row carrying `parLines:` — the houses that order their shortfall. */
const parRows: Row[] = [];

for (const pack of packs) {
  const contentDir = join(CONTENT, pack, 'content');
  for (const file of walk(contentDir)) {
    let doc: Record<string, unknown>;
    try {
      doc = effectiveDoc(file, (YAML.parse(readFileSync(file, 'utf8')) ?? {}) as Record<string, unknown>, inheritIdx()) as Record<
        string,
        unknown
      >;
    } catch {
      continue; // a malformed row is another gate's finding
    }
    const data = doc.data as Record<string, unknown> | undefined;
    if (!data) continue;
    const here = `/${relative(contentDir, file).replace(/\.yaml$/, '')}`;
    if (typeof data.seatIn === 'string') containerOf.set(here, data.seatIn);
    for (const key of ['cast', 'props'] as const) {
      const list = data[key];
      if (!Array.isArray(list)) continue;
      for (const entry of list) {
        const path =
          typeof entry === 'string'
            ? entry
            : typeof (entry as { template?: unknown })?.template === 'string'
              ? (entry as { template: string }).template
              : '';
        if (path) roomOf.set(path, here);
      }
    }
    // ⭐ Every counter row, by the path it installs at — a `Stock` or a
    // `ConsignmentShelf` is what makes a room a place you can BUY at.
    if (COUNTER_CLASSES.has(String(doc.class ?? ''))) counters.add(here);
    // Every house that keeps a par sheet, and the operating locations of
    // every house at all — arm 5 needs both sides.
    if (Array.isArray(data.operatingLocations)) {
      operatingByPath.set(here, data.operatingLocations as string[]);
    }
    if (Array.isArray(data.parLines)) {
      parRows.push({
        file: relative(join(CONTENT, '..', '..'), file),
        pack,
        path: here,
        doc,
      });
    }
    if (!Array.isArray(data.positions)) continue;
    rows.push({
      file: relative(join(CONTENT, '..', '..'), file),
      pack,
      path: `/${relative(contentDir, file).replace(/\.yaml$/, '')}`,
      doc,
    });
  }
}

const findings: string[] = [];
const say = (row: Row, msg: string): void => {
  findings.push(`  ${row.file}\n    ${msg}`);
};

for (const row of rows) {
  const data = row.doc.data as Record<string, unknown>;
  const positions = data.positions as Array<Record<string, unknown>>;
  const operating = Array.isArray(data.operatingLocations)
    ? (data.operatingLocations as string[])
    : [];
  const roster = Array.isArray(data.rosterSlots)
    ? (data.rosterSlots as Array<Record<string, unknown>>)
    : [];

  // ⭐ A ROUND is roster slots (repair D13): one assignee may hold one
  // seat on several slots, and they must not overlap — two windows that
  // both say "on" at one hour leave the station to file order. Windows
  // overlap only when their days, hours AND seasons all meet (absent
  // seasons = every season): a winter-only slot and a summer-only one at
  // the same hours do not (repair P4, ice's seasonal slots).
  {
    type Window = { days: number[]; hours: [number, number]; seasons: string[] | null; slot: number };
    const rounds = new Map<string, Window[]>();
    roster.forEach((slot, i) => {
      const k = `${String(slot.assignee ?? '')} as ${String(slot.positionKey ?? '')}`;
      const list = rounds.get(k) ?? [];
      for (const e of Array.isArray(slot.schedule) ? (slot.schedule as Record<string, unknown>[]) : []) {
        const hours = Array.isArray(e.hours) ? (e.hours as number[]) : [0, 0];
        list.push({
          days: Array.isArray(e.days) ? (e.days as number[]).map(Number) : [],
          hours: [Number(hours[0] ?? 0), Number(hours[1] ?? 0)],
          seasons: Array.isArray(e.seasons) ? (e.seasons as unknown[]).map(String) : null,
          slot: i,
        });
      }
      rounds.set(k, list);
    });
    for (const [who, windows] of rounds) {
      for (let a = 0; a < windows.length; a++) {
        for (let b = a + 1; b < windows.length; b++) {
          const x = windows[a]!;
          const y = windows[b]!;
          if (x.slot === y.slot) continue;
          const days = x.days.some((d) => y.days.includes(d));
          const hours = x.hours[0] < y.hours[1] && y.hours[0] < x.hours[1];
          const seasons = !x.seasons || !y.seasons || x.seasons.some((s) => y.seasons!.includes(s));
          if (days && hours && seasons) {
            say(
              row,
              `${who}: roster slots ${x.slot} and ${y.slot} are both on at hours ` +
                `${Math.max(x.hours[0], y.hours[0])}–${Math.min(x.hours[1], y.hours[1])} — ` +
                `a round's stops must not overlap (repair D13)`,
            );
          }
        }
      }
    }
  }

  for (const p of positions) {
    const key = String(p.key ?? '(no key)');

    // 0 — the retired seam must not creep back.
    if ('confers' in p) {
      say(
        row,
        `position '${key}' authors \`confers:\` — that seam retired with ` +
          `the trades-and-labor build. What a seat grants is \`fulfills:\` ` +
          `or \`purchases:\`, data on the seat, read off the shift.`,
      );
    }
    if ('purchases' in p && typeof p.purchases !== 'boolean') {
      say(row, `position '${key}': \`purchases\` must be a boolean`);
    }
    // ⭐ `fulfills` names WHICH orders a seat serves, and every entry has
    // to be a discipline something can actually be ordered in — a typo
    // here is a seat that is never picked, silently, forever.
    if ('fulfills' in p && p.fulfills != null) {
      if (typeof p.fulfills === 'boolean') {
        say(
          row,
          `position '${key}': \`fulfills\` is a LIST of disciplines now, ` +
            `not a flag — \`fulfills: [cooking]\`.\n    ⚠ A venue can run ` +
            `two trades off one business (the Hearthworks runs a smith and ` +
            `a cook over both its rooms), so "serves orders here" cannot ` +
            `route an order.`,
        );
      } else if (!Array.isArray(p.fulfills)) {
        say(row, `position '${key}': \`fulfills\` must be a list of disciplines`);
      } else {
        for (const d of p.fulfills as unknown[]) {
          if (typeof d !== 'string' || !disciplines.has(d)) {
            say(
              row,
              `position '${key}': \`fulfills\` names '${String(d)}', which ` +
                `keys no shipped Discipline row — an order in it can never ` +
                `route here`,
            );
          }
        }
      }
    }

    // 1/2 — the criterion vocabulary.
    if ('requires' in p && p.requires != null) {
      const r = p.requires as Record<string, unknown>;
      if (typeof r !== 'object') {
        say(row, `position '${key}': \`requires\` must be a mapping`);
      } else {
        for (const k of Object.keys(r)) {
          if (!(POSITION_REQUIREMENT_KEYS as readonly string[]).includes(k)) {
            say(
              row,
              `position '${key}': '${k}' is not a hiring criterion ` +
                `(expected one of ${POSITION_REQUIREMENT_KEYS.join(', ')}). ` +
                `A seat may ask for work done or competence held — never ` +
                `who somebody is.`,
            );
          }
        }
        if (r.gigs != null && !Number.isInteger(Number(r.gigs))) {
          say(row, `position '${key}': \`requires.gigs\` must be a whole number`);
        }
        if (r.band != null && !COMPETENCE_BANDS.includes(r.band as never)) {
          say(
            row,
            `position '${key}': \`requires.band: ${String(r.band)}\` is not a ` +
              `competence band (${COMPETENCE_BANDS.join(', ')})`,
          );
        }
        if (r.band != null && r.discipline == null) {
          say(
            row,
            `position '${key}': a \`band\` with no \`discipline\` asks nothing`,
          );
        }
        if (r.discipline != null && !disciplines.has(String(r.discipline))) {
          say(
            row,
            `position '${key}': \`requires.discipline: ${String(r.discipline)}\` ` +
              `keys no shipped Discipline row — a criterion nothing can satisfy`,
          );
        }
      }
    }

    // 3a — a headcount is a whole number, and a waged seat is payable.
    if (p.headcount != null) {
      const n = Number(p.headcount);
      if (!Number.isInteger(n) || n < 1) {
        say(row, `position '${key}': \`headcount\` must be a whole number ≥ 1`);
      }
      // ⭐ A waged seat needs somewhere the wage comes FROM. A house with
      // no `banksAt` has no operating account, so `clock off` reaches the
      // pay path and throws — the shift stands, the worker is not paid,
      // and nothing anywhere said the job was unpayable. Found by driving
      // the clock against a test house that authored none.
      if (Number(p.wageRate ?? 0) > 0 && !data.banksAt) {
        say(
          row,
          `position '${key}' advertises a WAGE but this house authors no ` +
            `\`banksAt\`.\n    ⚠ There is no operating account for the wage to ` +
            `come out of: the shift settles into a throw, and the worker is ` +
            `never paid.`,
        );
      }
    }

    // 4 — a fulfilling seat must have premises, and its rostered holders
    // must stand on them.
    if (Array.isArray(p.fulfills) && p.fulfills.length > 0) {
      if (operating.length === 0) {
        say(
          row,
          `position '${key}' fulfills but this house names no ` +
            `\`operatingLocations\`.\n    ⚠ \`isFulfilling\` is ` +
            `employer-bounded — a house with no premises fulfills NOWHERE, ` +
            `silently.`,
        );
        continue;
      }
      // The rooms the house counts as "here": the rooms it names, plus the
      // rooms the fixtures it names stand in.
      const houseRooms = new Set<string>();
      for (const where of operating) {
        houseRooms.add(where);
        const room = roomOf.get(where);
        if (room) houseRooms.add(room);
      }
      for (const slot of roster) {
        const assignee =
          typeof slot.assignee === 'string' ? slot.assignee : '';
        if (slot.positionKey !== p.key || !assignee) continue;
        const stands = roomOf.get(assignee);
        // No placement row found → placed some other way; not this gate's
        // to guess at. Only a KNOWN mismatch is a finding.
        if (!stands || houseRooms.has(stands)) continue;
        say(
          row,
          `position '${key}' fulfills and its roster holds ` +
            `'${assignee}', who stands in '${stands}' — a room this house ` +
            `does not operate.\n    ⚠ They would stand there on shift ` +
            `serving nobody, silently.`,
        );
      }
    }
  }

  checkSeatTerms(row, positions);
}

/**
 * 6 — ⭐⭐ **a seat's standing work and kit are real, and only where a
 * roster can deliver them** (agent-taxonomy D5). A duty is lent to an NPC
 * only through an Employment, and only a Business's roster materializes
 * one (RC3) — so `duties` / `kit` / `coveredBy` on a plain Organization's
 * seat would never run, and that is refused rather than left dead. Every
 * duty's brain resolves and declares a `summary`; `while` is `shift` or
 * `held`; no two duties of one house share a key (one person may hold
 * both seats); every kit entry is a garment row (`WearableMixin`) the
 * house can title (`ChattelMixin`).
 */
function checkSeatTerms(row: Row, positions: Array<Record<string, unknown>>): void {
  const cls = typeof row.doc.class === 'string' ? row.doc.class : '';
  const business = cls !== '' && composesMixin(cls, 'BusinessMixin', sources());
  const houseKeys = new Map<string, string>();
  for (const p of positions) {
    const key = String(p.key ?? '(no key)');
    const has = (f: string): boolean => p[f] !== undefined && p[f] !== null;
    if (!business && (has('duties') || has('kit') || has('coveredBy'))) {
      say(
        row,
        `position '${key}' declares duties, kit or a cover, but ${cls} is ` +
          `not a Business — a plain Organization's roster materializes no ` +
          `employment, so nobody would ever do this work or wear this kit.`,
      );
      continue;
    }
    if (has('coveredBy') && p.coveredBy !== 'proprietor') {
      say(row, `position '${key}': \`coveredBy\` is \`proprietor\` or absent`);
    }
    const duties = Array.isArray(p.duties) ? (p.duties as Array<Record<string, unknown>>) : [];
    if (has('duties') && !Array.isArray(p.duties)) say(row, `position '${key}': \`duties\` must be a list`);
    const seatKeys = new Set<string>();
    for (const d of duties) {
      const brain = typeof d.brain === 'string' ? d.brain : '';
      const dkey = typeof d.as === 'string' ? d.as : brain;
      if (!brain) {
        say(row, `position '${key}': a duty names no brain`);
        continue;
      }
      if (d.while !== undefined && d.while !== 'shift' && d.while !== 'held') {
        say(row, `position '${key}': duty ${brain} — \`while: ${String(d.while)}\` is not \`shift\` or \`held\``);
      }
      const file = classFileOf(brain, sources());
      if (!file || !existsSync(file)) {
        say(row, `position '${key}': duty ${brain} resolves to no brain module`);
      } else if (!/static\s+summary\s*=/.test(readFileSync(file, 'utf8'))) {
        say(row, `position '${key}': duty ${brain} declares no \`summary\` — a seat's work must be sayable`);
      }
      if (seatKeys.has(dkey)) say(row, `position '${key}' lists the duty '${dkey}' twice — give each its own \`as:\``);
      seatKeys.add(dkey);
      const other = houseKeys.get(dkey);
      if (other && other !== key) {
        say(
          row,
          `positions '${other}' and '${key}' both carry the duty '${dkey}' — one ` +
            `person may hold both seats, and the second would never run`,
        );
      }
      houseKeys.set(dkey, key);
    }
    const kit = Array.isArray(p.kit) ? (p.kit as unknown[]) : [];
    if (has('kit') && !Array.isArray(p.kit)) say(row, `position '${key}': \`kit\` must be a list`);
    for (const k of kit) {
      const path =
        typeof k === 'string' ? k : k && typeof k === 'object' ? String((k as { template?: unknown }).template ?? '') : '';
      const eff = path ? effectiveRow(path, inheritIdx().rows, inheritIdx().rules) : null;
      if (!eff || eff.error || !eff.class) {
        say(row, `position '${key}': kit '${path}' names no garment row`);
        continue;
      }
      if (!composesMixin(eff.class, 'WearableMixin', sources())) {
        say(row, `position '${key}': kit '${path}' (${eff.class}) cannot be worn`);
      } else if (!composesMixin(eff.class, 'ChattelMixin', sources())) {
        say(row, `position '${key}': kit '${path}' (${eff.class}) cannot be titled to the house`);
      }
    }
  }
}


/**
 * 3 — ⭐ **every place a house operates is a PLACE** (the scan sweep). The
 * location graph attaches a house to the places in its `operatingLocations`
 * — a room, or a fixture followed to the room whose `props:`/`cast:` place
 * it (or its `seatIn:`) — and loading that place stands the
 * house up. So the one way to lose a house is an operated path that is
 * neither a room nor placed anywhere: the graph would anchor the house at
 * a path that never loads, and nothing would ever stand it up.
 */
const rowData = new Map<string, Record<string, unknown>>();
for (const pack of packs) {
  const contentDir = join(CONTENT, pack, 'content');
  for (const file of walk(contentDir)) {
    try {
      const doc = YAML.parse(readFileSync(file, 'utf8')) as { data?: Record<string, unknown> } | null;
      rowData.set(`/${relative(contentDir, file).replace(/\.yaml$/, '')}`, doc?.data ?? {});
    } catch {
      /* another gate's finding */
    }
  }
}
const isRoom = (path: string): boolean => {
  const d = rowData.get(path);
  return d !== undefined && ('exits' in d || 'coords' in d);
};
const houseFile = new Map<string, string>();
for (const r of [...rows, ...parRows]) houseFile.set(r.path, r.file);
for (const [house, operating] of operatingByPath) {
  for (const op of operating) {
    if (typeof op !== 'string' || op.length === 0) continue;
    if (isRoom(op) || roomOf.has(op) || containerOf.has(op)) continue;
    findings.push(
      `  ${houseFile.get(house) ?? house}\n    operates '${op}', which is neither a room ` +
        `nor placed in one (no props:/cast:/seatIn: reaches it).\n` +
        `    ⚠ The location graph would attach the house to a path that never ` +
        `loads, and nothing would ever stand it up.`,
    );
  }
}

/*
 * ⭐⭐ **Arm 5 — a par line's supplier must be FINDABLE.**
 *
 * The `restocks` beat groups its short lines by supplier and looks the
 * supplier up by the ROOM its counter stands in (`counterRoomOf` walks
 * the supplier's `operatingLocations` for one holding a `Stock` or a
 * `ConsignmentShelf`, because that room is where a hauler goes and buys).
 * A supplier that lists only its counter FIXTURE has no such room — the
 * fixture's own contents are its goods — so the whole bucket is skipped
 * with a `continue` and **no log line is printed at all**.
 *
 * That is what happened to the tailor's cloth order: the general store
 * listed `/world/terminus/city/general-store/counter` and not the shop floor
 * it stands on, and the realm's second board posting silently never
 * existed. Nothing could see it: the brain declines nothing, the suite
 * asserts rows, and the log prints declines only.
 */
for (const row of parRows) {
  const data = row.doc.data as Record<string, unknown>;
  const lines = data.parLines as Array<Record<string, unknown>>;
  for (const line of lines) {
    const supplier = typeof line.supplier === 'string' ? line.supplier : '';
    if (!supplier) continue;
    const operating = operatingByPath.get(supplier);
    if (!operating) {
      say(
        row,
        `par line '${String(line.category ?? '?')}' names supplier ` +
          `'${supplier}', which is not a row with \`operatingLocations\`.`,
      );
      continue;
    }
    const sells = operating.some((where) =>
      [...counters].some((c) => roomOf.get(c) === where),
    );
    if (sells) continue;
    say(
      row,
      `par line '${String(line.category ?? '?')}' names supplier ` +
        `'${supplier}', whose operating locations hold no ROOM with a ` +
        `counter in it.\n    ⚠ \`restocks\` finds a supplier by the room ` +
        `its counter stands in, so this line is skipped SILENTLY — no ` +
        `decline, no log line, no posting. List the room as well as the ` +
        `fixture.`,
    );
  }
}

// 6/7 — hiring's agreements and stated modes.
findings.push(
  ...hiringFindings(
    rows.map((r) => ({
      path: r.path,
      file: r.file,
      data: r.doc.data as Record<string, unknown>,
      ownedByCapTable:
        typeof r.doc.class === 'string' && composesMixin(r.doc.class, 'CapTableMixin', sources()),
    })),
    shippedAds(),
  ),
);

if (findings.length === 0) {
  console.log(
    `check-openings: ${rows.length} organization row(s) and ` +
      `${parRows.length} par sheet(s) scanned; every criterion nameable, ` +
      `every advertising house reachable, every supplier findable ✔`,
  );
  process.exit(0);
}

console.error(
  `check-openings: ${findings.length} finding(s) — the ceiling is 0.\n`,
);
for (const f of findings) console.error(f);
console.error(
  `\n⭐ An opening judges a PERSON, so lens 6's governance limb applies:\n` +
    `name the criterion, and name the appeal. Every criterion in the closed\n` +
    `vocabulary is something a player can go and DO.\n\n` +
    `See docs/design-lenses.md § 6 and docs/subsystems/employment.md.`,
);
process.exit(EXIT_ON_FINDINGS ? 1 : 0);
}

if (process.argv[1] && /check-openings\.ts$/.test(process.argv[1])) main();
