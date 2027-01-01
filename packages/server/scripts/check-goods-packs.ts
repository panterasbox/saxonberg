/**
 * check-goods-packs — a trade never depends on a pack of GOODS.
 *
 * A pack rooted under `/goods/` ships what people get: a loaf, a bottle, a
 * sack of tea, and the crops and recipes behind them. A pack rooted under
 * `/trade/` ships how things are made. The goods name the trades that make
 * them; a trade that names one good back cannot be shipped without all of
 * them (the owner's ruling, 2026-12-29: the trades "don't ship with any
 * food"). A trade asks for what it works BY TAG: any grain, any fruit.
 *
 * Read for every pack rooted under `/trade/`:
 *
 *  1. **the manifest**: no goods pack in `package.json`, dev dependencies
 *     included, nor behind any pack it depends on (the kernel boots them all);
 *  2. **what it ships**: no path under a goods root, and no goods pack's own
 *     folder, in a row, a document or a `.ts` module, comments aside. ⚠ Its
 *     tests are not read: one may open a good's row by file to prove the
 *     trade's own work on it (the bar's menu, the kitchen's pots), which is no
 *     dependency. A test whose every row is a good's lives with the reference
 *     world's (`test-fixtures/source/__tests__/cuisine`);
 *  3. **recipe words**: a `recipe:` that names, by its word, a recipe only a
 *     goods pack ships.
 *
 * Ceiling zero, from the day of the first goods pack (`cuisine`).
 */

import { existsSync, readFileSync, readdirSync, statSync } from "fs";
import { basename, join, relative } from "path";
import { CONTENT, packManifests, shippedDocumentFiles, stripComments, type PackManifestSummary } from "./pack-roots";

export interface GoodsFinding {
  where: string;
  detail: string;
}

/** Every `.ts` and `.yaml` file a pack ships under `dir` (a test is not shipped). */
function filesUnder(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir)) {
    if (e === "node_modules" || e === "__tests__" || e.startsWith(".")) continue;
    const p = join(dir, e);
    if (statSync(p).isDirectory()) filesUnder(p, out);
    else if (/\.(ts|ya?ml)$/.test(e)) out.push(p);
  }
  return out;
}

/** The same file with its comments blanked, line for line. */
function codeOf(file: string): string {
  const text = readFileSync(file, "utf8");
  return file.endsWith(".ts")
    ? stripComments(text)
    : text.replace(/(^|\s)#[^\n]*/g, (m, pre: string) => pre + " ".repeat(m.length - pre.length));
}

/** The recipe words a pack ships (`dog-loaf`). */
function recipeWords(packDir: string, contentDir: string): string[] {
  const root = join(packDir, "content");
  return existsSync(root) ? shippedDocumentFiles(root, "recipe", contentDir).map((f) => basename(f, ".yaml")) : [];
}

/** The shortest chain of dependencies from `from` to a pack of goods, both ends named; empty when there is none. */
function pathToGoods(from: string, packs: readonly PackManifestSummary[], goods: ReadonlySet<string>): string[] {
  const seen = new Set([from]);
  for (const queue = [[from]]; queue.length > 0; ) {
    const chain = queue.shift()!;
    const at = chain[chain.length - 1]!;
    if (goods.has(at)) return chain;
    for (const next of packs.find((p) => p.id === at)?.depends ?? []) {
      if (!seen.has(next)) queue.push([...chain, next]);
      seen.add(next);
    }
  }
  return [];
}

export function checkGoodsPacks(contentDir: string = CONTENT): { trades: number; goods: string[]; findings: GoodsFinding[] } {
  const packs = packManifests(contentDir);
  const goods = packs.filter((p) => p.root.startsWith("/goods/"));
  const trades = packs.filter((p) => p.root.startsWith("/trade/"));
  const findings: GoodsFinding[] = [];

  const elsewhere = new Set(packs.filter((p) => !goods.includes(p)).flatMap((p) => recipeWords(p.dir, contentDir)));
  const goodsRecipes = new Set(goods.flatMap((p) => recipeWords(p.dir, contentDir)).filter((w) => !elsewhere.has(w)));
  const ids = goods.map((p) => p.id).join("|");
  // A path under `/goods/`, or a goods pack's id as one whole step of a file path.
  const named = new RegExp(`(?<![\\w./-])/goods/[\\w/-]+${ids ? `|(?<=["'/])(?:${ids})(?=["'/])|@saxonberg/content-(?:${ids})\\b` : ""}`, "g");

  for (const trade of trades) {
    const manifest = join(trade.dir, "package.json");
    const pkg = existsSync(manifest) ? (JSON.parse(readFileSync(manifest, "utf8")) as Record<string, unknown>) : {};
    for (const list of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
      for (const dep of Object.keys((pkg[list] ?? {}) as Record<string, string>)) {
        const good = goods.find((g) => dep === `@saxonberg/content-${g.id}`);
        if (good) findings.push({ where: relative(contentDir, manifest), detail: `${list} names ${good.id}, a pack of goods` });
      }
    }
    const via = pathToGoods(trade.id, packs, new Set(goods.map((g) => g.id)));
    if (via.length > 2) findings.push({ where: relative(contentDir, manifest), detail: `depends on a pack of goods through ${via.join(" → ")}` });
    for (const file of filesUnder(trade.dir)) {
      codeOf(file)
        .split("\n")
        .forEach((line, i) => {
          const where = `${relative(contentDir, file)}:${i + 1}`;
          for (const m of line.matchAll(named)) findings.push({ where, detail: `names ${m[0]}` });
          const word = /\brecipe:\s*["']?([\w-]+)["']?\s*[,}]?\s*$/.exec(line)?.[1];
          if (word && goodsRecipes.has(word)) findings.push({ where, detail: `names the recipe '${word}', which only a pack of goods ships` });
        });
    }
  }
  return { trades: trades.length, goods: goods.map((g) => g.id), findings };
}

function main(): void {
  const { trades, goods, findings } = checkGoodsPacks();
  if (goods.length === 0 || trades === 0) {
    console.error(`check-goods-packs: ✗ read ${trades} trade(s) and ${goods.length} pack(s) of goods — the walk found nothing to hold.`);
    process.exitCode = 1;
    return;
  }
  if (findings.length === 0) {
    console.info(`check-goods-packs: ok — none of ${trades} trades names a good (${goods.join(", ")}).`);
    return;
  }
  for (const f of findings) console.error(`  ✗ ${f.where}  ${f.detail}`);
  console.error(
    `\n✖ check-goods-packs: ${findings.length} finding(s). A trade asks for what it works by TAG and never names a good. ` +
      `Move the row to the goods, or ask for its tag.`,
  );
  process.exitCode = 1;
}

if (process.argv[1] && process.argv[1].endsWith("check-goods-packs.ts")) {
  main();
}
