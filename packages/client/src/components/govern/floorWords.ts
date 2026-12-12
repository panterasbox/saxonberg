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
  HouseFigures,
  PrimeMinisterView,
  RecentBill,
} from "@saxonberg/types";

/** The legislature's own subject — the floor, where each law has its subject. */
export const FLOOR_SUBJECT = "/compact/legislature/floor";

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

export const cmd = {
  second: (n: number) => `bill second ${n}`,
  support: (n: number) => `bill support ${n}`,
  oppose: (n: number) => `bill oppose ${n}`,
  drop: (n: number) => `bill drop ${n}`,
  amend: (n: number) => `bill amend ${n}`,
  sign: (n: number) => `bill sign ${n}`,
  veto: (n: number, reason: string) => `bill veto ${n} ${quoted(reason)}`,
  certify: (n: number) => `chamber certify ${n}`,
  hold: (n: number, reason: string) => `chamber hold ${n} ${quoted(reason)}`,
  release: (n: number) => `chamber release ${n}`,
  /* A house is named by its key — the word its body declares for a command (`capital`). */
  stand: (key: string, statement: string) => `election stand ${key} ${quoted(statement)}`,
  withdraw: (key: string) => `election withdraw ${key}`,
  close: (key: string) => `election close ${key}`,
  keep: (key: string) => `election keep ${key}`,
  dropClosing: (key: string) => `election drop ${key}`,
  vote: (key: string, names: readonly string[]) => `election vote ${key} ${names.map(arg).join(" ")}`.trimEnd(),
  attest: (key: string) => `election attest ${key}`,
  /** The terminal's own reads of each page — what the screen shows, typed. */
  docket: () => "bill",
  bill: (n: number) => `bill ${n}`,
  chamber: (key: string) => `chamber ${key}`,
  elections: () => "election",
  /** Point the terminal at a subject's chat (the chat mode's own act). */
  chat: (path: string) => `cockpit terminal #${path}`,
} as const;

/**
 * Fund's row (floor G20): `The Capital House — 3,000 capital · 14 members` —
 * `1 member` when there is one (owner, 2026-12-11); the front page prints it.
 */
export function capitalHouseLine(capital: number, members: number): string {
  return `The Capital House — ${weight(capital)} capital · ${weight(members)} ${members === 1 ? "member" : "members"}`;
}

/* ───────────────────────── the docket ───────────────────────── */

/** `14  Capture labor standing … — Wren, filed 2 Dec` (the transcript's column spaces are one on a screen) */
export function seekingLine(b: DocketBill): string {
  return `${b.title} — ${b.author}, filed ${b.filed}`;
}

/** `12  Consumer standing from tips  — Ash · seconded by Wren` */
export function floorLine(b: DocketBill): string {
  return `${b.title} — ${b.author} · seconded by ${b.seconder ?? ""}`;
}

/** `12  Consumer standing from tips — the Prime Minister has until 24 Teliminus 20:00` (the executive by its office's name) */
export function awaitingLine(b: DocketBill, executive: string): string {
  return `${b.title} — the ${executive} has until ${b.pmUntil ?? ""}`;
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
  const v = (x: { version: number; filed: string }) => `version ${x.version} (filed ${x.filed})`;
  return `On the floor: ${v(b.versions.current)}. Earlier: ${b.versions.earlier.map(v).join(", ")}.`;
}

/** One house's line on a bill — counting, waiting, certified, held, or no quorum. */
export function billHouseLine(h: HouseFigures): string {
  const c = h.certification;
  if (c.kind === "waiting") return `${h.houseName}: carried — certifies itself ${c.deadline} unless its ${h.seat} acts`;
  if (c.kind === "certified") {
    return `${h.houseName}: carried — certified${c.bySpeaker ? ` by its ${h.seat},` : ""} ${c.at}`;
  }
  if (c.kind === "held") return `${h.house}: held by its ${h.seat} — "${c.reason}"`;
  if (!h.quorumMet) return `${h.houseName}: no quorum`;
  return (
    `${h.houseName}: support ${h.supportShare}% · oppose ${h.opposeShare}% · quorum met ` +
    `(${weight(h.present)} of ${weight(h.total)} has taken a position; ${weight(h.needed)} needed)` +
    (h.carries ? "" : " · not yet carried")
  );
}

/** The Prime Minister's line (the executive by its office's name): the window, or what they did — or silence. */
export function primeMinisterLine(pm: PrimeMinisterView, executive: string): string {
  switch (pm.kind) {
    case "window":
      return `The ${executive}: until ${pm.until}; silence enacts.`;
    case "signed":
      return `Signed by the ${executive}, ${pm.at}.`;
    case "vetoed":
      return `Vetoed by the ${executive}, ${pm.at}: "${pm.reason}".`;
    case "silence":
      return `Enacted by silence, ${pm.at}.`;
    case "passed":
      return `Passed by the ${pm.body}, ${pm.at}; enacted.`;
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
  const enacted = b.pm !== null && (b.pm.kind === "signed" || b.pm.kind === "silence");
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
      : `${c.speaker.name}${c.speaker.since !== null ? ` (since ${c.speaker.since})` : ""}`;
  return `The ${c.houseName} — ${c.seat}: ${speaker}`;
}

/** `Members: 14 · quorum 1,000 of 3,000` */
export function membersLine(c: ChamberView): string {
  return `Members: ${weight(c.members)} · quorum ${weight(c.quorum)} of ${weight(c.total)}`;
}

/** `bill 12 (carried at 14:02, deadline 16 Dec)` */
export function waitingItem(w: ChamberView["waiting"][number]): string {
  return `bill ${w.n} (carried at ${w.carried}, deadline ${w.deadline})`;
}

/** `Held: bill 12 — "reason" (since 15 Teliminus)` */
export function heldItem(h: ChamberView["held"][number]): string {
  return `Held: bill ${h.n} — "${h.reason}" (since ${h.since})`;
}

/* ───────────────────────── the elections ───────────────────────── */

/** The closing count: `Closing nominations: support 41% · keep 12% · quorum met · certifies itself …` */
export function closingLine(c: ClosingFigures): string {
  return (
    `Closing nominations: support ${c.support}% · keep ${c.keep}% · ${c.quorumMet ? "quorum met" : "no quorum"}` +
    (c.certifies !== null ? ` · certifies itself ${c.certifies}` : "")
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

/** One seat as `election` lists it (the docket's *Speakers:* line). */
export function speakerLine(e: ElectionView): string {
  switch (e.kind) {
    case "nominations": {
      const names = e.candidates.map((c) => c.name).join(", ");
      const closing =
        e.closing === null
          ? ""
          : ` Closing them: support ${e.closing.support}%` +
            (e.closing.certifies !== null ? ` · certifies itself ${e.closing.certifies}.` : " · not carried.");
      return `${e.houseName} — vacant. Nominations open: ${names === "" ? "nobody standing" : names}.${closing}`;
    }
    case "voting": {
      const names = e.candidates.map((c) => c.name).join(", ");
      return e.runoff
        ? `${e.houseName} — runoff until ${e.until}: ${names} (tied).`
        : `${e.houseName} — vote open until ${e.until}: ${names}.`;
    }
    case "seated":
      return `${e.houseName} — ${e.name}, seated ${e.seatedDay}. ${e.attested !== null ? "Attested." : "Unattested."}`;
    case "held":
      return `${e.houseName} — ${e.name}.`;
  }
}

/** One house's election in full: its head line. */
export function electionHead(e: ElectionView): string {
  switch (e.kind) {
    case "nominations":
      return speakerLine(e);
    case "voting":
      return e.runoff
        ? `${e.houseName} — runoff until ${e.until}: ${e.candidates.map((c) => c.name).join(", ")} (tied).`
        : `${e.seatName} — nominations closed ${e.closed}. The vote is open until ${e.until}.`;
    case "seated":
      return `${e.seatName} — ${e.name}, seated ${e.seated}. ${e.attested !== null ? "Attested." : "Unattested."}`;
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
