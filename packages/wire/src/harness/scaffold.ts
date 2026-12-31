/**
 * ⭐ The scaffold — where a wire drive stands (test-world-lifecycle D2, D8).
 *
 * The `test-fixtures` pack (`packages/content/test-fixtures/`) ships the
 * testbed, a small locality at `/world/testbed` that exists only for the wire
 * suite: drives stand in it instead of placeholder content like Terminus, so
 * a content rebuild never breaks a kernel drive. ⚠ TEST-ONLY: the pack is
 * `testOnly: true` and installs only in a test world
 * (`SAXONBERG_TEST_WORLD=1`); a live world refuses it.
 *
 * This file holds the template paths of everything the pack ships and the
 * exit words between its places — nothing else. Name a place through these
 * constants, never a literal, so a scaffold change is one edit.
 *
 * The map (all on the testbed zone, `cellSize` 4 m; z = 0 unless noted):
 *
 *   LIBRARY (-1,1), over the unlit STACKS (-1,1,-1), is north of the BANK.
 *
 *            LOT (annex)        HALL (0,1)
 *                 \               | doors (open)
 *   BANK (-1,0) — PLAZA (0,0) — SHOP (1,0) ─cellar→ CELLAR (1,0,-1) — PASSAGE (2,0,-1)
 *               ╱ window          |                  (unlit, door      (unlit, trap)
 *   HUT (-1,-1) — APPROACH (0,-1) — YARD (1,-1) — SHAFT_HEAD (2,-1) ↓ SHAFT_FOOT (2,-1,-1)
 *                     | low door     (gate north to the shop: locked, no key)
 *                 WORKS (0,-2)
 */

import { Session, plain, uniqueHandle, type SessionOptions } from "./session";

// ── the localities ─────────────────────────────────────────────────────────

/** The testbed's root extent (its zone, its title, its committee). */
export const TESTBED = "/world/testbed";
/** The second extent — the one title a drive may take; the purge hands it back. */
export const ANNEX = "/world/testbed/annex";
/** The Locality rows that claim the two addresses — each at its address under `/address` (paths W11). */
export const TESTBED_LOCALITY = "/address/testbed";
export const ANNEX_LOCALITY = "/address/testbed/annex";
/** The addresses those Localities claim. */
export const TESTBED_ADDRESS = "testbed";
export const ANNEX_ADDRESS = "testbed/annex";

// ── the places ─────────────────────────────────────────────────────────────

/** Outdoor square, sky-lit. Noticeboard + the greeter. */
export const PLAZA = "/world/testbed/place/plaza";
/** Outdoor lane south of the plaza, sky-lit. */
export const APPROACH = "/world/testbed/place/approach";
/** Outdoor yard, sky-lit; its north gate is locked with no key anywhere. */
export const YARD = "/world/testbed/place/yard";
/** Enclosed hut lit through its window onto the plaza (no lamp). */
export const HUT = "/world/testbed/place/hut";
/** Lit forge room with a basin and a cistern, entered by a low door. */
export const WORKS = "/world/testbed/place/works";
/** Small sealed UNLIT room behind the locked cellar door. */
export const CELLAR = "/world/testbed/place/cellar";
/** UNLIT dead-end passage off the cellar, with a trap. */
export const PASSAGE = "/world/testbed/place/passage";
/** Top of the climbable drop, sky-lit. */
export const SHAFT_HEAD = "/world/testbed/place/shaft-head";
/** Bottom of the climbable drop, lamp-lit. */
export const SHAFT_FOOT = "/world/testbed/place/shaft-foot";
/** The annex's one place, sky-lit. */
export const LOT = "/world/testbed/annex/place/lot";

/** The named building over the bank, the hall and the shop. */
export const BUILDING = "/world/testbed/building/structure";
/** Lit bank with the teller counter. */
export const BANK = "/world/testbed/building/place/bank";
/** Lit reading room: a kept shelf of printed books that stay, a table with a pamphlet and a notebook that do not. */
export const LIBRARY = "/world/testbed/building/place/library";
/** UNLIT room under the library, behind a shut door nothing locks. */
export const STACKS = "/world/testbed/building/place/stacks";
/** Lit venue hall: a shelf of three notebooks, a tablet, three chairs. */
export const HALL = "/world/testbed/building/place/hall";
/** Lit shopfront: the stock counter, a consignment shelf, a hearth. */
export const SHOP = "/world/testbed/building/place/shop";

// ── the exit words ─────────────────────────────────────────────────────────

export const EXITS = {
  plaza: {
    hall: "north",
    bank: "west",
    shop: "east",
    approach: "south",
    hut: "southwest",
    lot: "northwest",
  },
  approach: { plaza: "north", hut: "west", yard: "east", works: "south" },
  yard: { approach: "west", shop: "north", shaftHead: "east" },
  hut: { approach: "east", plaza: "northeast" },
  works: { approach: "north" },
  bank: { plaza: "east", library: "north" },
  library: { bank: "south", stacks: "down" },
  stacks: { library: "up" },
  hall: { plaza: "south" },
  shop: { plaza: "west", yard: "south", cellar: "down" },
  cellar: { shop: "up", passage: "east" },
  passage: { cellar: "west" },
  shaftHead: { yard: "west", shaftFoot: "down" },
  shaftFoot: { shaftHead: "up" },
  lot: { plaza: "southeast" },
} as const;

// ── the things ─────────────────────────────────────────────────────────────

/** The independent bank's teller counter (`bank: testbed-bank`). */
export const BANK_COUNTER = "/world/testbed/thing/bank-counter";
/** The key the bank counter authors — the bank an account here is held at. */
export const TESTBED_BANK = "testbed-bank";
/** The shop's Stock counter: notebooks imported to par; rope bought from players (starts short). */
export const COUNTER = "/world/testbed/thing/counter";
/** The shop's consignment shelf. */
export const SHELF = "/world/testbed/thing/shelf";
/** The shop's hearth (laid, unlit). */
export const HEARTH = "/world/testbed/thing/hearth";
/** The cellar door: locked, keyway `testbed-cellar`, free from the cellar. */
export const CELLAR_DOOR = "/world/testbed/thing/door/cellar-door";
/** The door between the library and the stacks: shut, never locked. */
export const STACKS_DOOR = "/world/testbed/thing/door/stacks-door";
/** The yard gate: locked, keyway `testbed-gate`, no key anywhere. */
export const GATE = "/world/testbed/thing/door/gate";
/** The hall's double doors, standing open. */
export const HALL_DOORS = "/world/testbed/thing/door/hall-doors";
/** The broadcast desk in the hut (stream arrival C3): `program` and `rodney` with no app. */
export const BROADCAST_DESK = "/world/testbed/thing/broadcast-desk";
/** The on-air sign in the hut — lit while somebody in the hut is on the air. */
export const ON_AIR_SIGN = "/world/testbed/thing/on-air-sign";
/** The hut's window onto the plaza (passes light and sight, never a body). */
export const HUT_WINDOW = "/world/testbed/thing/hut-window";
/** The hall's bed (sleep D17): the shipped bed row, lit, warm, soilable. */
export const BED = "/world/testbed/thing/furniture/bed";
/**
 * ⭐ The decomposition twins (decomposition D17) — cloned by the drive,
 * never standing in the world. One sword row and three histories (a peat
 * bog, damp ground, a dry shelter) read three different states; a bar and
 * its pitted twin read the rust's lost metal; a chest and its silt twin
 * read the wet; a frost-spalled brick reads the frost ladder.
 */
export const DECAY = {
  sword: "/world/testbed/thing/decay/sword",
  swordBog: "/world/testbed/thing/decay/sword-bog",
  swordDamp: "/world/testbed/thing/decay/sword-damp",
  swordDry: "/world/testbed/thing/decay/sword-dry",
  bar: "/world/testbed/thing/decay/bar",
  barPitted: "/world/testbed/thing/decay/bar-pitted",
  chest: "/world/testbed/thing/decay/chest",
  chestSilt: "/world/testbed/thing/decay/chest-silt",
  brickSpalled: "/world/testbed/thing/decay/brick-spalled",
} as const;
/** The hall's shelf (a Fitting) and the like things on it. */
export const HALL_SHELF = "/world/testbed/thing/hall-shelf";
export const NOTEBOOK = "/platform/thing/book";
export const ROPE = "/platform/thing/rope";
/** The hall's chairs (three of them). */
export const CHAIR = "/world/testbed/thing/furniture/chair";
/** The hall's staff tablet. */
export const TABLET = "/world/testbed/thing/tablet";
/** The hall's bank of lockers — a kept container in a plain room (persistence-model W1). */
export const LOCKERS = "/world/testbed/thing/lockers";
/** The plaza's noticeboard. */
export const JOB_BOARD = "/world/testbed/thing/job-board";
/** The lamp every lit interior props. */
export const LAMP = "/world/testbed/thing/lamp";
/** The works' forge, basin and cistern. */
export const FORGE = "/world/testbed/thing/firebox/forge";
export const BASIN = "/world/testbed/thing/basin";
export const CISTERN = "/world/testbed/thing/cistern";
/** The passage's trap. */
export const TRAP = "/world/testbed/thing/trap";
/** The shaft's ladder. */
export const LADDER = "/world/testbed/thing/ladder";

/**
 * ⭐ The testbed's TPA network (first-hour W5): terminals at the plaza (the
 * departure gate the drive stands at), the hall (an arrival surcharge), the
 * works (a free stop) and the yard (nobody is born knowing it); the annex
 * lot's is departures-only. The shop's ticket window sells the Plaza Gate's
 * rides; the transit house operates them, and its ticket seat serves there.
 */
export const TPA = {
  plaza: "/world/testbed/thing/tpa-terminal/plaza-terminal",
  hall: "/world/testbed/thing/tpa-terminal/hall-terminal",
  works: "/world/testbed/thing/tpa-terminal/works-terminal",
  yard: "/world/testbed/thing/tpa-terminal/yard-terminal",
  lot: "/world/testbed/thing/tpa-terminal/lot-terminal",
  window: "/world/testbed/thing/ticket-window/window",
  transit: "/world/testbed/idea/transit",
} as const;

// ── the businesses and NPCs ────────────────────────────────────────────────

/** The bank's Business (positions `teller`, `officer`; chartered). */
export const BANK_BUSINESS = "/world/testbed/idea/bank-business";
/** The hall's Business, which keeps the shop too (`host`, `hand`, `attendant`). */
export const VENUE = "/world/testbed/idea/venue";

/** Rostered around the clock — always at post; never harm these. */
export const TELLER = "/world/testbed/agent/teller";
export const HOST = "/world/testbed/agent/host";
export const ATTENDANT = "/world/testbed/agent/attendant";
export const GREETER = "/world/testbed/agent/greeter";
/** Unrostered and placed nowhere: clone it to have an NPC to harm. */
export const STAND_IN = "/world/testbed/agent/stand-in";
/** The venue's day clerk at the shop counter, on shift 08:00–18:00 (persistence-model W0). */
export const CLERK = "/world/testbed/agent/clerk";
/** A stray cat in the plaza — a kept animal once it has followed somebody (persistence-model W0). */
export const CAT = "/world/testbed/agent/cat";
/**
 * ⭐ The organism-sleep sleepers (organism-sleep W2, W5). The yard's draft
 * horse (a standing kind) and ox (a lying kind), the yard cart and both
 * heaps of straw; at the shaft head a wolf (deep, beds in bracken) and a
 * bullfrog (nocturnal), and three people with no seat — the shaft keeper
 * (a night routine to the cot at the shaft foot), the porter (nothing) and
 * the watchman (a watch, 12:00–18:00).
 */
export const SLEEP = {
  horse: "/world/testbed/agent/draft-animal/horse",
  ox: "/world/testbed/agent/draft-animal/ox",
  cart: "/world/testbed/thing/cart",
  straw: "/world/testbed/thing/furniture/straw",
  strawYard: "/world/testbed/thing/furniture/straw-yard",
  wolf: "/world/testbed/agent/wolf",
  frog: "/world/testbed/agent/frog",
  bracken: "/world/testbed/thing/furniture/bracken",
  keeper: "/world/testbed/agent/sleeper",
  porter: "/world/testbed/agent/porter",
  watchman: "/world/testbed/agent/watchman",
  cot: "/world/testbed/thing/furniture/cot",
} as const;

// ── staging (W4, plan D3) ──────────────────────────────────────────────────
//
// ⭐ What a drive CONSUMES, it makes — whatever the world already holds.
// Each helper leaves one state and is named for it; none adds a server
// route (they compose the verbs and the existing test seams).

/**
 * Log a fresh test character in at a scaffold place: `Session.open` with a
 * unique `wire-<prefix>-…` handle and `startLocation: place`. A migrated drive
 * stands in the testbed this way, never by the world's default landing.
 */
export async function standIn(
  place: string,
  prefix: string,
  opts: Omit<SessionOptions, "startLocation"> = {},
): Promise<Session> {
  return Session.open(uniqueHandle(prefix), { startLocation: place, ...opts });
}

/** The office `reserve override` asks for (`requiresGovernor`). */
const GOVERNOR = "central-bank-governor";

/**
 * ⭐ Leave `handle` holding an account at the testbed bank with `units` whole
 * zorkmids in it (a typed amount — the ledger holds it in hundredths).
 *
 * ⚠ What it does, in the world: logs the character in at the bank and runs
 * `bank open`; opens a fresh `wire-gov` session seated as the central bank's
 * governor (the `offices:` login option MOVES that seat), which runs the
 * recorded `reserve override <units> to <handle> "<why>"`; then `founder`
 * (the Prime Minister) vacates the seat, so no later drive finds it moved. The minted money is retired again by the run's purge. Both sessions
 * are closed; the caller opens its own wherever it needs (a login re-homes an
 * existing character to its `startLocation`).
 *
 * @throws when the bank or the reserve refuses — their own words.
 */
export async function fundedAccount(handle: string, units: number, why = "wire staging"): Promise<void> {
  const holder = await Session.open(handle, { startLocation: BANK });
  try {
    const opened = await (await holder.cmd("bank open")).said();
    if (!/account/i.test(opened)) throw new Error(`fundedAccount: bank open said ${JSON.stringify(opened)}`);
    const gov = await Session.open(uniqueHandle("gov"), { startLocation: BANK, offices: [GOVERNOR] });
    try {
      const minted = await (await gov.cmd(`reserve override ${units} to ${handle} "${why}"`)).said();
      if (!/mints/i.test(minted)) throw new Error(`fundedAccount: the override said ${JSON.stringify(minted)}`);
    } finally {
      gov.close();
    }
  } finally {
    holder.close();
    const founder = await Session.open("founder", { startLocation: BANK });
    try {
      await founder.cmd(`office vacate ${GOVERNOR}`);
    } finally {
      founder.close();
    }
  }
}

/**
 * ⭐ An NPC a drive may harm: `clone` the unrostered stand-in into the
 * session's room. The session must hold the testbed committee seat
 * (`committees: [TESTBED]`), which `clone` checks. Returns the clone's id
 * (`#<id>` addresses it). The scaffold's rostered NPCs are never harmed; the
 * purge destructs the clone at the run's end.
 */
export async function standInNpc(s: Session): Promise<string> {
  const said = await (await s.cmd(`clone ${STAND_IN} --here`)).said();
  const id = /→ [^(]*\(([^)]+)\)/.exec(said)?.[1];
  if (!id) throw new Error(`standInNpc: clone said ${JSON.stringify(said)}`);
  return id;
}

/** One body's own size, as `testharness body-measure` reads it (meters, kg). */
export interface Measured {
  readonly body: string;
  readonly statureM: number;
  readonly footM: number;
  readonly massKg: number;
}

/**
 * ⭐ Read a body's own height, foot and mass — or, with a height and a foot,
 * state them. Every person is born a size of their own, so a drive that
 * compares two people, or pins a number that follows from a size, states it.
 * `body` is `me`, a word in reach, or `#<id>`.
 */
export async function measure(s: Session, body: string, statureM?: number, footM?: number): Promise<Measured> {
  const size = statureM === undefined ? "" : ` ${statureM} ${footM ?? ""}`;
  const said = plain(await (await s.cmd(`testharness body-measure ${body}${size}`.trimEnd())).said());
  const json = /\{.*\}/.exec(said.replace(/&quot;/g, '"'))?.[0];
  if (!json) throw new Error(`measure: body-measure ${body} said ${JSON.stringify(said)}`);
  return JSON.parse(json) as Measured;
}
