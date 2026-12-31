/**
 * check-turns — ⭐ **nobody keeps a private queue for a saved row or a saved
 * document** (sweep-2 review).
 *
 * ## Why
 *
 * Eight logics each kept a queue of their own for something that is stored: a
 * contract's row, a home's inbox, an organization's hires, a court's cases, a
 * body's bills, a vote, a group, a landing's roll. Each was right alone, and
 * together they were wrong three ways. A writer who did not know the queue
 * wrote round it (seven writes to a contract's row did, and two of those moved
 * money twice). A reload of the logic started a second line beside the first.
 * And a stop waited for none of them.
 *
 * A line lives with the thing that is changed:
 *   - one ROW: `row.inTurn(work)`, or `row.amend(change)` (`Document`);
 *   - a saved DOCUMENT at a path, or several kept under one:
 *     `DocumentApi.keptTurns(kind).run(path, work)`; the store's own transports
 *     take `StoredDocument.writes` inside it.
 *
 * ## What counts
 *
 * Over the server's `src/**` and every pack's `src/**`, tests excluded:
 *   1. a queue made: `new SerialQueue()`, by whatever name it was imported or
 *      rebound, and a class that extends it, here or in another file;
 *   2. a chain by hand: a field, a variable or a map entry given a promise that
 *      waits on the one it held. `q = q.then(f, f)`; `m.set(k, prev.then(f))`
 *      with `prev` read from `m`; an async function that awaits the old one; a
 *      helper of the same file that chains what it is handed; a promise somebody
 *      releases, set where the old one is awaited.
 *
 * Every site stands in {@link TURNS}, with what it orders and why that is
 * neither of the two shared lines'. A site not in it is refused, and so is a
 * line whose site is gone. ⛔ Before adding one: is what it orders STORED? Then
 * it is one of the two lines above and never a new one.
 *
 * ⚠ What it cannot see: a `busy` flag with a list of waiting work, a chain two
 * files make together, a lock from a package, and an `inTurn` that is entered
 * by some writers of a row and not by others (docs/lint-family.md § lint:turns).
 *
 *   pnpm lint:turns                       # CI gate
 *   tsx scripts/check-turns.ts --report   # every site
 */

import { existsSync, readdirSync, readFileSync, statSync } from "fs";
import { dirname, join, relative } from "path";
import { fileURLToPath } from "url";
import ts from "typescript";
import { SERVER_SRC, packSources } from "./pack-roots";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..", "..");

/** One queue or chain the gate found: `file#name`, and which shape. */
export interface TurnSite {
  file: string;
  line: number;
  name: string;
  shape: "queue" | "chain";
}

/** Every line there is, by `file#name`: what it orders, and why it is its own. */
export const TURNS: Readonly<Record<string, string>> = {
  "packages/server/src/mud/lib/SerialQueue.ts#tails": "the queue itself: the one place a chain is written",
  "packages/server/src/mud/lib/persistence/Document.ts#turns": "⭐ THE line for a saved row, on the record's class",
  "packages/server/src/mud/lib/document/StoredDocument.ts#keeperTurns": "⭐ THE outer line for a saved document: what `DocumentApi.keptTurns` answers",
  "packages/server/src/mud/lib/document/StoredDocument.ts#writes": "⭐ THE inner line for a saved document: every transport's writes at a path",
  "packages/server/src/mud/platform/idea/api/BankingLogic.ts#postings": "the ledger, per currency: a posting reads balances, writes rows and folds the supply. Innermost, always (money sweep D1). And an owner's first account, in the owner's own turn",
  "packages/server/src/mud/platform/idea/api/PersistableLogic.ts#recordWrites": "a host's snapshot, per record: a capture writes the live object, and nobody amends one",
  "packages/server/src/mud/platform/idea/api/ChattelLogic.ts#custody": "a good's custody as it is moved: each reads who holds it NOW, off the live good",
  "packages/server/src/mud/platform/idea/api/TemplateLogic.ts#rowWrites": "a content row at a path (`content`, not a saved document), with the version its writer named",
  "packages/server/src/mud/platform/idea/api/SourceTreeLogic.ts#fileWrites": "a source file on disk, with the version its writer named",
  "packages/server/src/mud/platform/idea/api/ConnectionLogic.ts#orderedLanes": "a socket's frames, in the order they came",
  "packages/server/src/mud/platform/idea/api/ConnectionLogic.ts#outOfBandLanes": "a socket's frames that wait on no command, in the order they came",
  "packages/server/src/mud/platform/idea/api/ContractLogic.ts#courierRuns": "a house's courier run: held from an order's flip across the pay of the run beside it, over several contract rows",
  "packages/server/src/mud/platform/idea/api/ContractLogic.ts#arrivalNotes": "one Arrival Note a member: there is no row until the coin is in hand, so no row's turn to take",
  "packages/server/src/mud/platform/idea/api/EmploymentLogic.ts#houseCards": "a house's card as it is dealt to one hand: the thing is on a body and no row, and two askers at once each found none",
  "packages/server/src/mud/platform/idea/api/NarrativeLogic.ts#matching": "a chooser's beats read against the ledgers and told: many rows, none of them changed",
  "packages/server/src/mud/platform/idea/api/StreamLogic.ts#arrivalsTelling": "an account's arrival being told on the air",
  "packages/server/src/mud/platform/idea/cmd/author/EvalController.ts#landTurns": "one eval at a time on one land: the next one destroys this one's scratch",
  "packages/server/src/mud/lib/belief/BeliefStore.ts#personsRows": "ALL of one person's belief rows, read by body after body: the turn is the person's, and a new record has no row to take one of",
  "packages/server/src/mud/platform/idea/api/StandingLogic.ts#queue": "the standing ledger: a line numbered, saved, folded and told. Append-only, so there is no row to amend",
  "packages/server/src/mud/platform/idea/api/LaborLogic.ts#queue": "the play log's open buckets, flushed and merged across accounts",
  "packages/server/src/mud/platform/idea/api/IllustrationLogic.ts#serial": "a subject's commissions: held across a paid call to the image maker, so never in the store's own line",
  "packages/server/src/mud/platform/idea/api/DiagnosticLogic.ts#typecheckQueue": "one type check at a time: each is a process of some 300 MB",
  "packages/server/src/mud/lib/livestream/Broadcast.ts#streamAlertChain": "the alerts' wording, so they leave for the overlay in the order released",
  "packages/server/src/mud/lib/livestream/BroadcastRecord.ts#recordWrites": "the stream log written through from the one live object that keeps it, in order",
  "packages/content/transport/src/thing/HarborBook.ts#filing": "the berth book written through from the one live object that keeps it, in order",
  "packages/server/src/mud/lib/storage/Store.ts#_settling": "a store settling its own shelves after goods arrive",
  "packages/server/src/mud/lib/place/Warren.ts#_memberCreateChain": "rooms of one warren being made",
  "packages/content/trade-mining/src/idea/MineWarren.ts#_carveChain": "cuts of one mine being made",
  "packages/content/water/src/idea/ColumnWarren.ts#_budChain": "bands of one column of water being made",
  "packages/content/water/src/idea/ReachWarren.ts#_mintChain": "patches of one reach being made",
  "packages/content/water/src/idea/SeaWarren.ts#_mintChain": "patches of one sea being made",
};

const WAITS = new Set(["then", "catch", "finally"]);

function strip(e: ts.Expression): ts.Expression {
  let q = e;
  while (
    ts.isParenthesizedExpression(q) ||
    ts.isNonNullExpression(q) ||
    ts.isAsExpression(q) ||
    ts.isTypeAssertionExpression(q) ||
    ts.isSatisfiesExpression(q)
  ) {
    q = q.expression;
  }
  return q;
}

/** The variable an identifier names, from the nearest scope outward. */
function declarationOf(id: ts.Identifier): ts.VariableDeclaration | null {
  for (let at: ts.Node | undefined = id.parent; at; at = at.parent) {
    if (!ts.isBlock(at) && !ts.isSourceFile(at) && !ts.isCaseClause(at) && !ts.isModuleBlock(at)) continue;
    for (const st of at.statements) {
      if (!ts.isVariableStatement(st)) continue;
      for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name) && d.name.text === id.text) return d;
    }
  }
  return null;
}

/** The names a file knows a `SerialQueue` by, given the classes elsewhere that extend it. */
function queueNames(sf: ts.SourceFile, subclasses: ReadonlySet<string>): Set<string> {
  const out = new Set<string>(["SerialQueue"]);
  const isQueueModule = (spec: string): boolean => /(^|\/)SerialQueue$/.test(spec);
  const visit = (n: ts.Node): void => {
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier) && n.importClause) {
      const named = n.importClause.namedBindings;
      if (named && ts.isNamedImports(named)) {
        for (const el of named.elements) {
          const from = (el.propertyName ?? el.name).text;
          if (from === "SerialQueue" || subclasses.has(from)) out.add(el.name.text);
        }
      }
      if (n.importClause.name && (isQueueModule(n.moduleSpecifier.text) || subclasses.has(n.importClause.name.text))) {
        out.add(n.importClause.name.text);
      }
    }
    // `const Line = SerialQueue`, `const { SerialQueue: Line } = await import(…)`.
    if (ts.isVariableDeclaration(n) && n.initializer) {
      const init = strip(n.initializer);
      if (ts.isIdentifier(n.name) && tail(init) !== null && out.has(tail(init)!)) out.add(n.name.text);
      if (ts.isObjectBindingPattern(n.name)) {
        for (const el of n.name.elements) {
          if (ts.isIdentifier(el.name) && el.propertyName && out.has(el.propertyName.getText(sf))) out.add(el.name.text);
        }
      }
    }
    if (ts.isClassLike(n) && n.name) {
      for (const h of n.heritageClauses ?? []) {
        for (const t of h.types) if (tail(t.expression) !== null && out.has(tail(t.expression)!)) out.add(n.name.text);
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** The last name of `X` or `a.X`; null for anything else. */
function tail(e: ts.Expression): string | null {
  const q = strip(e);
  if (ts.isIdentifier(q)) return q.text;
  return ts.isPropertyAccessExpression(q) ? q.name.text : null;
}

/** The classes a file declares that extend a queue. */
export function subclassesIn(text: string): string[] {
  if (!/extends/.test(text) || !/SerialQueue/.test(text)) return [];
  const sf = ts.createSourceFile("x.ts", text, ts.ScriptTarget.ES2022, true);
  const known = queueNames(sf, new Set());
  const out: string[] = [];
  const visit = (n: ts.Node): void => {
    if (ts.isClassLike(n) && n.name && known.has(n.name.text)) out.push(n.name.text);
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** Every queue made and every chain kept by hand in one file. */
export function scanFile(file: string, text: string, subclasses: ReadonlySet<string> = new Set()): TurnSite[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true);
  const out = new Map<string, TurnSite>();
  const add = (node: ts.Node, name: string, shape: TurnSite["shape"]): void => {
    const at = `${name}/${shape}`;
    if (!out.has(at)) out.set(at, { file, line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1, name, shape });
  };

  // 1. A queue made, named for where it is kept.
  const queues = queueNames(sf, subclasses);
  const kept = (n: ts.Node): string => {
    for (let at: ts.Node | undefined = n.parent; at; at = at.parent) {
      if ((ts.isVariableDeclaration(at) || ts.isPropertyDeclaration(at) || ts.isPropertyAssignment(at)) && at.name) {
        return at.name.getText(sf).replace(/^#/, "");
      }
      if (ts.isBinaryExpression(at) && at.operatorToken.kind === ts.SyntaxKind.EqualsToken) return slotName(at.left);
      if (ts.isFunctionLike(at) && at.name) return at.name.getText(sf);
    }
    return "<unnamed>";
  };
  const slotName = (e: ts.Expression): string => {
    const q = strip(e);
    if (ts.isElementAccessExpression(q)) return slotName(q.expression);
    return (ts.isPropertyAccessExpression(q) ? q.name.getText(sf) : q.getText(sf)).replace(/^#/, "");
  };

  /** Does `e` read what `slot` holds — itself, by its map, or through a local that did? */
  const reads = (e: ts.Node, slot: string, seen: Set<ts.Node>): boolean => {
    if (seen.has(e)) return false;
    seen.add(e);
    const bare = ts.isExpression(e) ? strip(e) : e;
    const said = bare.getText(sf).replace(/\?\./g, ".");
    if (said === slot) return true;
    if (ts.isCallExpression(bare) && ts.isPropertyAccessExpression(bare.expression)) {
      const on = bare.expression.expression.getText(sf).replace(/\?/g, "");
      if (on === slot && /^(get|values|at|entries)$/.test(bare.expression.name.text)) return true;
    }
    if (ts.isIdentifier(bare)) {
      const d = declarationOf(bare);
      return d?.initializer !== undefined && reads(d.initializer, slot, seen);
    }
    if (ts.isFunctionLike(bare)) return false; // what a callback reads is read later
    let hit = false;
    ts.forEachChild(bare, (c) => {
      if (!hit && !(ts.isPropertyAccessExpression(bare) && c === bare.name)) hit = reads(c, slot, seen);
    });
    return hit;
  };

  /** Does a function's body hang something on `param`: `param.then(…)`? (An `await` in it is its own caller's.) */
  const chains = (body: ts.Node, param: string): boolean => {
    let hit = false;
    const look = (n: ts.Node): void => {
      if (ts.isCallExpression(n)) {
        const callee = strip(n.expression);
        if (ts.isPropertyAccessExpression(callee) && WAITS.has(callee.name.text)) hit ||= strip(callee.expression).getText(sf) === param;
      }
      if (!hit) ts.forEachChild(n, look);
    };
    look(body);
    return hit;
  };

  /** A function of this file that hangs work on one of its own parameters. */
  const chainers = new Set<string>();
  const learn = (n: ts.Node): void => {
    if ((ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n)) && n.name && n.body) {
      const params = new Set(n.parameters.flatMap((p) => (ts.isIdentifier(p.name) ? [p.name.text] : [])));
      if ([...params].some((p) => chains(n.body!, p))) chainers.add(n.name.getText(sf));
    }
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) {
      const f = strip(n.initializer);
      if (ts.isArrowFunction(f) || ts.isFunctionExpression(f)) {
        const params = f.parameters.flatMap((p) => (ts.isIdentifier(p.name) ? [p.name.text] : []));
        if (params.some((p) => chains(f.body, p))) chainers.add(n.name.text);
      }
    }
    ts.forEachChild(n, learn);
  };

  /**
   * Is `e` a promise that waits on what `slot` holds? ⚠ An `await` where the
   * value is being worked out (`row = await next(row)`) answers a value, never
   * a promise; one inside a function `e` hands over is the wait itself.
   */
  const waitsOn = (e: ts.Node, slot: string, seen: Set<ts.Node> = new Set(), within = false): boolean => {
    if (seen.has(e)) return false;
    seen.add(e);
    if (ts.isAwaitExpression(e)) {
      if (!within) return false;
      if (reads(e.expression, slot, new Set())) return true;
    }
    if (ts.isCallExpression(e)) {
      const callee = strip(e.expression);
      if (ts.isPropertyAccessExpression(callee) && WAITS.has(callee.name.text) && reads(callee.expression, slot, new Set())) return true;
      const name = tail(callee);
      if (name !== null && chainers.has(name) && e.arguments.some((a) => reads(a, slot, new Set()))) return true;
    }
    if (ts.isIdentifier(e) && !(ts.isPropertyAccessExpression(e.parent) && e.parent.name === e)) {
      const d = declarationOf(e);
      if (d?.initializer !== undefined && waitsOn(d.initializer, slot, seen)) return true;
    }
    let hit = false;
    const inside = within || ts.isFunctionLike(e);
    ts.forEachChild(e, (c) => {
      if (!hit) hit = waitsOn(c, slot, seen, inside);
    });
    return hit;
  };
  learn(sf);

  /** `slot = <a promise somebody else releases>`, in a function that awaits what the slot held. */
  const releases = (at: ts.Node, given: ts.Expression, slot: string): boolean => {
    const made = (e: ts.Expression): boolean => {
      const q = strip(e);
      if (ts.isNewExpression(q) && q.expression.getText(sf) === "Promise") return true;
      if (ts.isCallExpression(q) && q.expression.getText(sf) === "Promise.withResolvers") return true;
      if (ts.isPropertyAccessExpression(q)) return made(q.expression);
      const d = ts.isIdentifier(q) ? declarationOf(q) : null;
      return d?.initializer !== undefined && made(d.initializer);
    };
    if (!made(given)) return false;
    let fn: ts.Node = at;
    while (fn.parent && !ts.isFunctionLike(fn)) fn = fn.parent;
    let hit = false;
    const look = (n: ts.Node): void => {
      // Read before and awaited after: a line. (`return await slot` shares one result: a coalescer.)
      if (ts.isAwaitExpression(n) && !ts.isReturnStatement(n.parent) && ts.isIdentifier(strip(n.expression)) && n.pos > at.pos) {
        hit ||= reads(n.expression, slot, new Set());
      }
      if (!hit) ts.forEachChild(n, look);
    };
    look(fn);
    return hit;
  };

  const visit = (n: ts.Node): void => {
    if (ts.isNewExpression(n) && tail(n.expression) !== null && queues.has(tail(n.expression)!)) add(n, kept(n), "queue");
    if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
      const slot = strip(n.left);
      if (ts.isIdentifier(slot) || ts.isPropertyAccessExpression(slot) || ts.isElementAccessExpression(slot)) {
        const text = slot.getText(sf);
        if (waitsOn(n.right, text) || releases(n, n.right, text)) add(n, slotName(slot), "chain");
      }
    }
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && n.expression.name.text === "set" && n.arguments.length === 2) {
      const map = n.expression.expression;
      const text = map.getText(sf);
      if (waitsOn(n.arguments[1]!, text) || releases(n, n.arguments[1]!, text)) add(n, slotName(map), "chain");
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return [...out.values()];
}

/** What is wrong, given what was found and the closed list. */
export function judgeTurns(sites: readonly TurnSite[], listed: Readonly<Record<string, string>>): { added: TurnSite[]; gone: string[] } {
  const found = new Set(sites.map((s) => `${s.file}#${s.name}`));
  return {
    added: sites.filter((s) => !(`${s.file}#${s.name}` in listed)),
    gone: Object.keys(listed).filter((k) => !found.has(k)),
  };
}

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "__tests__" || name === "node_modules" || name === "dist") continue;
    const at = join(dir, name);
    if (statSync(at).isDirectory()) walk(at, out);
    else if (name.endsWith(".ts") && !name.endsWith(".d.ts") && !name.endsWith(".test.ts")) out.push(at);
  }
  return out;
}

/** Every site in the tree as it stands. */
export function live(): TurnSite[] {
  const roots = [SERVER_SRC, ...packSources().map((p) => p.srcDir)].filter(existsSync);
  const files = roots.flatMap((r) => walk(r)).map((f) => ({ file: relative(REPO, f), text: readFileSync(f, "utf8") }));
  const subclasses = new Set(files.flatMap((f) => subclassesIn(f.text)));
  return files.flatMap((f) => scanFile(f.file, f.text, subclasses));
}

function main(): void {
  const sites = live();
  if (process.argv.includes("--report")) {
    for (const s of sites) console.log(`${s.shape.padEnd(5)} ${s.file}:${s.line} ${s.name}`);
    return;
  }
  const { added, gone } = judgeTurns(sites, TURNS);
  console.log(`check-turns: ${sites.length} line(s) kept in order: ${sites.filter((s) => s.shape === "queue").length} queues, ${sites.filter((s) => s.shape === "chain").length} by hand.`);
  if (added.length > 0) {
    console.error(
      "\ncheck-turns: a new private queue. A line lives with the thing that is changed: one row's is `row.inTurn` / `row.amend` (Document); a saved document's is `DocumentApi.keptTurns(kind).run(path, …)`. If what it orders is not stored, add it to TURNS with what it orders and why:",
    );
    for (const s of added) console.error(`  ✗ ${s.file}:${s.line} ${s.name} (${s.shape === "queue" ? "a SerialQueue" : "a promise chained on the one before"})`);
  }
  if (gone.length > 0) {
    console.error("\ncheck-turns: listed, and no longer there. Take the line out of TURNS:");
    for (const k of gone) console.error(`  − ${k}`);
  }
  if (added.length + gone.length > 0) process.exit(1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
