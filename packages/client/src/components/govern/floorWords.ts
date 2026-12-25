/**
 * floorWords — what the Govern screen reads aloud and what its buttons send
 * (floor S19).
 *
 * ⭐ **Every label is the requirements' own** — the transcript's and § The
 * words' lines, as the server's reason rows word them for the terminal
 * (`content/reasons/floor/**`), composed here from the same figures the
 * floor source pushed. No count is derived: a share, a weight, a quorum, a
 * date are `FloorApi`'s, and only their grouping by thousands (`1,840`) is
 * the screen's, as it is the terminal's.
 *
 * ⭐ **Every button sends the sheet's command** — `bill support 12`, `chamber
 * hold 12 "…"`, `election vote capital Wren Ash` — so the terminal and the
 * screen are one interface, and the server's answer (worded by its row) is
 * the reply, in the terminal, either way. The screen never decides who may
 * act: the model's refusal says so (P5). A seat's buttons show to the
 * viewer who holds it (owner, 2026-12-11) — the viewer's seats are the law's
 * own answer (`FloorApi.mine`), and the server still refuses everyone else.
 */

import type {
  BillView,
  ChamberView,
  ClosingFigures,
  DocketBill,
  ElectionReopenedView,
  ElectionView,
  FloorMine,
  FloorWhen,
  HouseFigures,
  PrimeMinisterView,
  RecentBill,
} from "@saxonberg/types";
import { formatWhen } from "../../lib/stream/showTime";

/**
 * ⭐ A floor time in the reader's own zone (front-page D4/D5): the screen
 * formats the instant itself, in the `civic` form the server's lines use.
 */
export function floorTime(w: FloorWhen): string {
  return formatWhen(w.at, "civic");
}

/** The default body — the Compact's legislature, which every command reads when no `--in` names another (bodies D120). */
export const DEFAULT_BODY = "/compact/legislature";

/** The legislature's own subject — the floor, where each law has its subject. */
export const FLOOR_SUBJECT = `${DEFAULT_BODY}/floor`;

/** Is `s` a law's subject — directly under the Compact's floor, and not a bill's? */
export function isLawSubject(s: { path: string }): boolean {
  return isLawUnder(s, FLOOR_SUBJECT);
}

/** Is `s` a law's subject of the body whose floor is `floor` — directly under it, and not a bill's? */
export function isLawUnder(s: { path: string }, floor: string): boolean {
  if (!s.path.startsWith(`${floor}/`)) return false;
  const rest = s.path.slice(floor.length + 1);
  return !rest.includes("/") && !/^bill-\d+$/.test(rest);
}

/** A body's floor subject — where each of its laws has its subject (`<body>/floor`). */
export function floorSubjectOf(body?: string): string {
  return body === undefined ? FLOOR_SUBJECT : `${body}/floor`;
}

/**
 * The plural of a seat's title — `Speakers`, `Guild Masters` — the head
 * `election` prints over a body's seats (bodies D167; the twin of
 * `GrammarApi.pluralWord`, the regular English plural).
 */
export function seatsTitle(seat: string): string {
  if (/(s|x|z|ch|sh)$/i.test(seat)) return `${seat}es`;
  if (/[^aeiou]y$/i.test(seat)) return `${seat.slice(0, -1)}ies`;
  return `${seat}s`;
}

/** A whole weight, grouped by thousands (`1,840`) — the terminal's grouping. */
export function weight(w: number): string {
  return w.toLocaleString("en-US");
}

/** An argument as a command takes it: quoted when it has a space or a quote. */
export function arg(text: string): string {
  if (!/\s|"/.test(text) && text !== "") return text;
  return `"${text.replace(/(["\\])/g, "\\$1")}"`;
}

/** Free text a command takes in quotes (a reason, a statement), always quoted. */
export function quoted(text: string): string {
  return `"${text.replace(/(["\\])/g, "\\$1")}"`;
}

/* ───────────────────────── the commands (the sheet) ───────────────────────── */

/**
 * ` --in <path>` for a body that is not the default (bodies D157): the
 * screen names the body it shows by its path, the default body by nothing,
 * so the Compact's commands are as they were.
 */
function within(body?: string): string {
  return body === undefined ? "" : ` --in ${arg(body)}`;
}

/** A house's key after an election act — none in a body of one house, whose acts take no house word (D138). */
function houseWord(key: string | null): string {
  return key === null ? "" : ` ${key}`;
}

/**
 * Every command takes the body it acts in last (`body`, a path; absent,
 * the default body). `--in` goes where the sheet types it: after a bill's
 * or a house's words, and after an election act's word.
 */
export const cmd = {
  second: (n: number, body?: string) => `bill second ${n}${within(body)}`,
  support: (n: number, body?: string) => `bill support ${n}${within(body)}`,
  oppose: (n: number, body?: string) => `bill oppose ${n}${within(body)}`,
  drop: (n: number, body?: string) => `bill drop ${n}${within(body)}`,
  amend: (n: number, body?: string) => `bill amend ${n}${within(body)}`,
  sign: (n: number, body?: string) => `bill sign ${n}${within(body)}`,
  veto: (n: number, reason: string, body?: string) => `bill veto ${n} ${quoted(reason)}${within(body)}`,
  certify: (n: number, body?: string) => `chamber certify ${n}${within(body)}`,
  hold: (n: number, reason: string, body?: string) => `chamber hold ${n} ${quoted(reason)}${within(body)}`,
  release: (n: number, body?: string) => `chamber release ${n}${within(body)}`,
  /* A house is named by its key — the word its body declares for a command (`capital`); null in a body of one house. */
  stand: (key: string | null, statement: string, body?: string) => `election stand${within(body)}${houseWord(key)} ${quoted(statement)}`,
  withdraw: (key: string | null, body?: string) => `election withdraw${within(body)}${houseWord(key)}`,
  close: (key: string | null, body?: string) => `election close${within(body)}${houseWord(key)}`,
  keep: (key: string | null, body?: string) => `election keep${within(body)}${houseWord(key)}`,
  dropClosing: (key: string | null, body?: string) => `election drop${within(body)}${houseWord(key)}`,
  vote: (key: string | null, names: readonly string[], body?: string) =>
    `election vote${within(body)}${houseWord(key)} ${names.map(arg).join(" ")}`.trimEnd(),
  attest: (key: string | null, body?: string) => `election attest${within(body)}${houseWord(key)}`,
  /** The terminal's own reads of each page — what the screen shows, typed. */
  docket: (body?: string) => `bill${within(body)}`,
  bill: (n: number, body?: string) => `bill ${n}${within(body)}`,
  chamber: (key: string, body?: string) => `chamber ${key}${within(body)}`,
  elections: (body?: string) => `election${within(body)}`,
  /** Point the terminal at a subject's chat (the chat mode's own act). */
  chat: (path: string) => `cockpit terminal #${path}`,
} as const;

/* ───────────────────────── the docket ───────────────────────── */

/** `14  Capture labor standing … — Wren, filed 2 Dec` (the transcript's column spaces are one on a screen) */
export function seekingLine(b: DocketBill): string {
  return `${b.title} — ${b.author}, filed ${floorTime(b.filed)}`;
}

/** `12  Consumer standing from tips  — Ash · seconded by Wren` */
export function floorLine(b: DocketBill): string {
  return `${b.title} — ${b.author} · seconded by ${b.seconder ?? ""}`;
}

/** `12  Consumer standing from tips — the Prime Minister has until 24 Teliminus 20:00` (the executive by its office's name) */
export function awaitingLine(b: DocketBill, executive: string): string {
  return `${b.title} — the ${executive} has until ${b.pmUntil !== null ? floorTime(b.pmUntil) : ""}`;
}

/**
 * One house's count on the docket: `Capital: support 61% (1,840) · oppose
 * 22% (660) of 3,000 · quorum met` · `Labor: no quorum (0 of 6)` · held by
 * its Speaker.
 */
export function docketHouseLine(h: HouseFigures): string {
  if (h.certification.kind === "held") return `${h.house}: held by its ${h.seat} — "${h.certification.reason}"`;
  if (!h.quorumMet) return `${h.house}: no quorum (${weight(h.present)} of ${weight(h.total)})`;
  return (
    `${h.house}: support ${h.supportShare}% (${weight(h.support)}) · ` +
    `oppose ${h.opposeShare}% (${weight(h.oppose)}) of ${weight(h.total)} · quorum met`
  );
}

/** A bill that left the floor lately, as *Recently* lists it. */
export function recentLine(r: RecentBill): string {
  switch (r.how) {
    case "lapsed-unseconded":
      return `${r.n} lapsed (no second in ${r.days ?? 0} days).`;
    case "lapsed-floor":
      return `${r.n} lapsed (${r.days ?? 0} days on the floor without passing).`;
    case "signed":
      return `${r.n} signed.`;
    case "enacted-by-silence":
      return `${r.n} enacted by silence.`;
    case "vetoed":
      return `${r.n} vetoed: "${r.reason ?? ""}".`;
    case "overridden":
      return `${r.n} overridden — enacted.`;
    case "passed":
      return `${r.n} passed — enacted.`;
  }
}

/* ───────────────────────── one bill ───────────────────────── */

/** `12  Consumer standing from tips — version 1, filed by Ash, seconded by Wren` */
export function billHead(b: BillView): string {
  return (
    `${b.title} — version ${b.version}, filed by ${b.author}` +
    (b.seconder !== null ? `, seconded by ${b.seconder}` : "")
  );
}

/**
 * How this viewer names a bill's discussion (bodies D155): the fewest
 * trailing parts of its path that no other subject they read ends with —
 * `bill-12`, or `standing-act/bill-12` beside a `moderators/bill-12` — the
 * terminal's `forum <name>`, from the subjects this screen already holds.
 */
export function discussionName(path: string, readable: readonly string[]): string {
  const others = readable.filter((p) => p !== path);
  const parts = path.split("/").filter((s) => s.length > 0);
  for (let n = 1; n <= parts.length; n++) {
    const suffix = parts.slice(-n).join("/");
    if (!others.some((p) => p === suffix || p.endsWith(`/${suffix}`))) return suffix;
  }
  return path;
}

/** `On the floor: version 2 (filed 9 Teliminus). Earlier: version 1 (filed 2 Teliminus).` */
export function versionsLine(b: BillView): string | null {
  if (b.versions === null) return null;
  const v = (x: { version: number; filed: FloorWhen }) => `version ${x.version} (filed ${floorTime(x.filed)})`;
  return `On the floor: ${v(b.versions.current)}. Earlier: ${b.versions.earlier.map(v).join(", ")}.`;
}

/** One house's line on a bill — counting, waiting, certified, held, or no quorum. */
export function billHouseLine(h: HouseFigures): string {
  const c = h.certification;
  if (c.kind === "waiting") return `${h.houseName}: carried — certifies itself ${floorTime(c.deadline)} unless its ${h.seat} acts`;
  if (c.kind === "certified") {
    return `${h.houseName}: carried — certified${c.bySpeaker ? ` by its ${h.seat},` : ""} ${floorTime(c.at)}`;
  }
  if (c.kind === "held") return `${h.house}: held by its ${h.seat} — "${c.reason}"`;
  if (!h.quorumMet) return `${h.houseName}: no quorum`;
  return (
    `${h.houseName}: support ${h.supportShare}% · oppose ${h.opposeShare}% · quorum met ` +
    `(${weight(h.present)} of ${weight(h.total)} has taken a position; ${weight(h.needed)} needed)` +
    (h.failedBy === "standing" || h.failedBy === "head"
      ? ` · fails by ${h.failedBy}`
      : h.carries
        ? ""
        : " · not yet carried")
  );
}

/**
 * ⭐ A house's count by its method (standing W10 — the requirements'
 * transcript, as `floor-bill-method` · `-tests` · `-recused` · `-delegate`
 * word it): the method cited, its tests, the recused with their stake, each
 * delegate with whom they carry. No lines for a bill seconded before
 * methods were stamped (it counts as before).
 */
export function countLines(h: HouseFigures): string[] {
  const m = h.method;
  if (m === null) return [];
  const by = m.kind === "double-majority" ? "by standing and by head" : m.kind === "heads" ? "by head" : "by standing";
  const standing = m.kind !== "heads" ? `yea ${weight(h.support)} · nay ${weight(h.oppose)} by standing` : "";
  const heads = h.byHead !== null && m.kind !== "standing" ? `${h.byHead.yea}–${h.byHead.nay} by head` : "";
  const failed = h.failedBy === "standing" || h.failedBy === "head" ? ` — fails by ${h.failedBy}` : "";
  const lines = [`${h.houseName} (${m.law} ${m.provision} — ${by})`, `${[standing, heads].filter((x) => x !== "").join(" · ")}${failed}`];
  if (h.recused.length > 0) {
    lines.push(`recused: ${h.recused.map((r) => (r.stake !== null ? `${r.name} (stake ${r.stake}%)` : r.name)).join(", ")}`);
  }
  for (const d of h.delegates) {
    const n = d.carries.length;
    const names = d.carries.map((c) => (c.through !== null ? `${c.name} (through ${c.through})` : c.name)).join(", ");
    lines.push(`${d.name} (${d.side === "support" ? "yea" : "nay"}) carries ${n} delegation${n === 1 ? "" : "s"}: ${names}`);
    if (d.counts !== null && m.delegationCap !== null) {
      lines.push(
        `${d.name} carries more than ${m.delegationCap}% of the house's standing, so each delegation ${d.name} carries counts at ${d.counts}%.`,
      );
    }
  }
  return lines;
}

/** The Prime Minister's line (the executive by its office's name): the window, or what they did — or silence. */
export function primeMinisterLine(pm: PrimeMinisterView, executive: string): string {
  switch (pm.kind) {
    case "window":
      return `The ${executive}: until ${floorTime(pm.until)}; silence enacts.`;
    case "signed":
      return `Signed by the ${executive}, ${floorTime(pm.at)}.`;
    case "vetoed":
      return `Vetoed by the ${executive}, ${floorTime(pm.at)}: "${pm.reason}".`;
    case "silence":
      return `Enacted by silence, ${floorTime(pm.at)}.`;
    case "passed":
      return `Passed by the ${pm.body}, ${floorTime(pm.at)}; enacted.`;
  }
}

/** `Ash (Capital 900 · Consumer 1)` */
export function positionLine(p: BillView["supporting"][number]): string {
  return p.weights.length === 0
    ? p.name
    : `${p.name} (${p.weights.map((w) => `${w.house} ${weight(w.weight)}`).join(" · ")})`;
}

/**
 * What a bill can be asked now, read off its view — which of the sheet's
 * acts apply to the stage it is at. Who may is the model's answer, never
 * the screen's: a button any person sees sends the command, and the law
 * refuses those it does not admit. The one exception is a SEAT's buttons
 * (sign, veto), shown only to the seat's holder as the law reads the
 * viewer's seats (`mine`, owner 2026-12-11) — hidden, never decided.
 */
export function billActs(
  b: BillView,
  mine: FloorMine | null,
): {
  second: boolean;
  position: boolean;
  amend: boolean;
  primeMinister: boolean;
  /** The viewer's own position on it, marked on its button (owner, 2026-12-11). */
  held: "support" | "oppose" | null;
} {
  const enacted = b.pm !== null && (b.pm.kind === "signed" || b.pm.kind === "silence" || b.pm.kind === "passed");
  const onFloor = b.houses !== null && !enacted;
  return {
    second: b.seconder === null,
    position: onFloor,
    amend: onFloor,
    // ⭐ The PM's buttons show to the seated Prime Minister alone (owner,
    // 2026-12-11); the law still refuses anyone else (P5).
    primeMinister: b.pm?.kind === "window" && mine?.executive === true,
    held: mine?.positions.find((p) => p.n === b.n)?.side ?? null,
  };
}

/* ───────────────────────── a house ───────────────────────── */

/** `The Capital House — Speaker: Wren (since 17 Teliminus)` · `… vacant (counts certify themselves)` */
export function chamberHead(c: ChamberView): string {
  const speaker =
    c.speaker === null
      ? "vacant (counts certify themselves)"
      : `${c.speaker.name}${c.speaker.since !== null ? ` (since ${floorTime(c.speaker.since)})` : ""}`;
  return `The ${c.houseName} — ${c.seat}: ${speaker}`;
}

/** `Members: 14 · quorum 1,000 of 3,000` */
export function membersLine(c: ChamberView): string {
  return `Members: ${weight(c.members)} · quorum ${weight(c.quorum)} of ${weight(c.total)}`;
}

/** `bill 12 (carried at 14:02, deadline 16 Dec)` */
export function waitingItem(w: ChamberView["waiting"][number]): string {
  return `bill ${w.n} (carried at ${floorTime(w.carried)}, deadline ${floorTime(w.deadline)})`;
}

/** `Held: bill 12 — "reason" (since 15 Teliminus)` */
export function heldItem(h: ChamberView["held"][number]): string {
  return `Held: bill ${h.n} — "${h.reason}" (since ${floorTime(h.since)})`;
}

/* ───────────────────────── the elections ───────────────────────── */

/** The closing count: `Closing nominations: support 41% · keep 12% · quorum met · certifies itself …` */
export function closingLine(c: ClosingFigures): string {
  return (
    `Closing nominations: support ${c.support}% · keep ${c.keep}% · ${c.quorumMet ? "quorum met" : "no quorum"}` +
    (c.certifies !== null ? ` · certifies itself ${floorTime(c.certifies)}` : "")
  );
}

/** Why nominations are open again — the owner's words (2026-12-11), as `election <house>` prints them. */
export function reopenedLine(r: ElectionReopenedView): string {
  switch (r.why) {
    case "nobody-standing":
      return "Nominations closed with nobody standing. They are open again.";
    case "empty-vote":
      return "Nobody voted. Nominations are open again.";
    case "winner-ineligible":
      return `${r.name ?? "The winner"} can no longer take the seat. Nominations are open again.`;
    case "empty-runoff":
      return "Nobody voted in the runoff. Nominations are open again.";
  }
}

/**
 * One seat as `election` lists it (the docket's line under the seats'
 * title). `bySeat` — a body's only seat, named by the seat (bodies D201:
 * `Guild Master of the Moderators' Guild — vacant. Nominations open: …`).
 */
export function speakerLine(e: ElectionView, bySeat = false): string {
  if (bySeat && e.kind === "nominations") return speakerLine({ ...e, houseName: e.seatName });
  switch (e.kind) {
    case "nominations": {
      const names = e.candidates.map((c) => c.name).join(", ");
      const closing =
        e.closing === null
          ? ""
          : ` Closing them: support ${e.closing.support}%` +
            (e.closing.certifies !== null ? ` · certifies itself ${floorTime(e.closing.certifies)}.` : " · not carried.");
      return `${e.houseName} — vacant. Nominations open: ${names === "" ? "nobody standing" : names}.${closing}`;
    }
    case "voting": {
      const names = e.candidates.map((c) => c.name).join(", ");
      return e.runoff
        ? `${e.houseName} — runoff until ${floorTime(e.until)}: ${names} (tied).`
        : `${e.houseName} — vote open until ${floorTime(e.until)}: ${names}.`;
    }
    case "seated":
      return `${e.houseName} — ${e.name}, seated ${floorTime(e.seated)}. ${e.attested !== null ? "Attested." : "Unattested."}`;
    case "held":
      return `${e.houseName} — ${e.name}.`;
  }
}

/** One house's election in full: its head line (`bySeat`, a body's only seat — D201). */
export function electionHead(e: ElectionView, bySeat = false): string {
  switch (e.kind) {
    case "nominations":
      return speakerLine(e, bySeat);
    case "voting":
      return e.runoff
        ? `${e.houseName} — runoff until ${floorTime(e.until)}: ${e.candidates.map((c) => c.name).join(", ")} (tied).`
        : `${e.seatName} — nominations closed ${floorTime(e.closed)}. The vote is open until ${floorTime(e.until)}.`;
    case "seated":
      return `${e.seatName} — ${e.name}, seated ${floorTime(e.seated)}. ${e.attested !== null ? "Attested." : "Unattested."}`;
    case "held":
      return `${e.houseName} — ${e.name}.`;
  }
}

/** `Round 1: Wren 48% · Ash 40% · Bea 12% → Bea out.` · `Round 2: … of the weight cast.` */
export function roundLine(r: { shares: Array<{ name: string; share: number }>; out: string[] }, n: number): string {
  const shares = r.shares.map((s) => `${s.name} ${s.share}%`).join(" · ");
  return `Round ${n}: ${shares}${r.out.length > 0 ? ` → ${r.out.join(", ")} out.` : " of the weight cast."}`;
}

/** `Your ballot: 1. Wren, 2. Ash` — the viewer's own, read back to them alone (owner, 2026-12-11). */
export function yourBallotLine(names: readonly string[]): string {
  return `Your ballot: ${names.map((name, i) => `${i + 1}. ${name}`).join(", ")}`;
}

/** `Rankings (no names, no weights): 1. Wren, 2. Ash; 1. Ash` */
export function rankingsLine(rankings: readonly string[][]): string {
  return `Rankings (no names, no weights): ${rankings
    .map((r) => r.map((name, i) => `${i + 1}. ${name}`).join(", "))
    .join("; ")}`;
}
