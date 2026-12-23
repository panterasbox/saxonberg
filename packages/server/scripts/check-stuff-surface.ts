/**
 * ⭐ `lint:stuff-surface` — **a public method on `Stuff` answers for every
 * item in the game** (#358).
 *
 * ## The defect
 *
 * The species build put `rungFor` on the root class, so it answered `null` on
 * every chair and every coin; the owner moved it to `OrganismMixin` in review:
 * *"do you really intend to put this logic on every item in the game?"* An
 * honest default that answers "no" on most hosts means the wrong host (P2) —
 * for a method as much as for a field.
 *
 * ## What it counts (the TypeScript AST, syntax only)
 *
 * The public, non-static instance METHODS declared in `lib/stuff/Stuff.ts` on
 * the class `Stuff` — implementations, not overload signatures — whose TSDoc
 * carries no `@hook` tag. Accessors, the constructor, `private`/`protected`
 * members and `#`-private members are not counted. An override hook is the
 * framework's to invoke on every host (`onDestruct`, `canDestruct`) and is
 * marked `@hook`, so it is not surface somebody added for one family.
 *
 * ⭐ Census, then ratchet (docs/lint-family.md): today's count is the
 * ceiling. A rise wants a CALLER AUDIT — which hosts answer something other
 * than the default? — and the answer is almost always a mixin.
 */

import { readFileSync } from "fs";
import { join, resolve } from "path";
import { pathToFileURL } from "url";
import ts from "typescript";
import { MUD, parseTs, ratchet } from "./pack-roots";

/** The ratchet. Lower it when the census falls; never raise it. */
export const STUFF_SURFACE_CEILING = 26;

export interface StuffMethod {
  member: string;
  line: number;
}

function hasHookTag(node: ts.Node, sf: ts.SourceFile): boolean {
  const ranges = ts.getLeadingCommentRanges(sf.text, node.getFullStart()) ?? [];
  return ranges.some((r) => /@hook\b/.test(sf.text.slice(r.pos, r.end)));
}

/** Every counted method on the class `Stuff` in one module's source. */
export function scanStuffSurface(text: string, file = "Stuff.ts"): StuffMethod[] {
  const sf = parseTs(file, text);
  const out: StuffMethod[] = [];
  const seen = new Set<string>();
  for (const stmt of sf.statements) {
    if (!ts.isClassDeclaration(stmt) || stmt.name?.text !== "Stuff") continue;
    for (const m of stmt.members) {
      if (!ts.isMethodDeclaration(m) || !m.body) continue;
      if (ts.isPrivateIdentifier(m.name)) continue;
      const mods = ts.getModifiers(m) ?? [];
      if (
        mods.some(
          (x) =>
            x.kind === ts.SyntaxKind.StaticKeyword ||
            x.kind === ts.SyntaxKind.PrivateKeyword ||
            x.kind === ts.SyntaxKind.ProtectedKeyword,
        )
      ) {
        continue;
      }
      if (hasHookTag(m, sf)) continue;
      const member = m.name.getText(sf);
      if (seen.has(member)) continue;
      seen.add(member);
      out.push({ member, line: sf.getLineAndCharacterOfPosition(m.getStart(sf)).line + 1 });
    }
  }
  return out;
}

/** The live census over the kernel's `lib/stuff/Stuff.ts`. */
export function collectLiveFindings(mudDir: string = MUD): StuffMethod[] {
  return scanStuffSurface(readFileSync(join(mudDir, "lib", "stuff", "Stuff.ts"), "utf8"));
}

function main(): void {
  const all = collectLiveFindings();
  const ok = ratchet(
    "check-stuff-surface",
    "public non-@hook methods on Stuff",
    all.length,
    STUFF_SURFACE_CEILING,
    all.map((f) => `Stuff.${f.member}  (lib/stuff/Stuff.ts:${f.line})`),
    "A public method on Stuff answers for every chair and coin in the game. Name the hosts\n" +
      "that answer something other than the default — that family's mixin is its home\n" +
      "(P2; #358). A framework-invoked override hook is marked @hook on its declaration.",
  );
  if (!ok) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}
