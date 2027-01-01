/**
 * ⭐⭐ `lint:api-gates` — **every public static on an Api states its gate**
 * (#346, #353).
 *
 * ## The defect
 *
 * `SecurityApi.decorateApiClass(FooApi)` gives a static with no
 * `@CallSecurity` the PUBLIC fallback, and `eval` binds every self-decorating
 * Api — so an ungated static is callable by any authored code (a controller,
 * a brain, a script) as whoever is acting. It shipped three times before this
 * gate: `AccessTokenApi.issue/mine/listing/revoke` (!886 — any script rooted
 * at a player minted that player's full-power token), `PersistableApi.retire`
 * and `EmploymentApi.payroll` (!887 — anyone could snapshot another player's
 * live body; any code could make a house pay). Each was caught by an
 * independent audit at /finalize, after the drive and the review.
 *
 * ## What it counts (the TypeScript AST, syntax only)
 *
 * Every public static METHOD (an implementation, not an overload signature)
 * on an exported `*Api` class in `src/mud/api/*.ts` — the four
 * bootstrap-special Apis excepted, which never self-decorate — that carries
 * neither a `@CallSecurity(…)` nor a `@TestOnly(…)` decorator and whose name
 * does not start `_` (the `assertTestOnly` test-seam convention). A static
 * that is public on purpose says so with `@CallSecurity(SecurityPolicies.Public)`:
 * the point is that the builder STATED the gate, not that it is closed. A
 * class-form `@CallSecurity` on the Api (its every static's default) gates
 * them all.
 *
 * ⚠ Narrower than `lint:eval-surface`, which counts only the `@internal`
 * ones; this counts them all. Accessors (`static get`) are not counted —
 * the proxy gates methods.
 *
 * ⭐ Census, then ratchet (docs/lint-family.md): today's count is the
 * ceiling. It may fall, never rise. ⛔ `@internal` does not remove a static
 * from this count, and must never be used to try.
 */

import { readdirSync, readFileSync } from "fs";
import { join, resolve } from "path";
import { pathToFileURL } from "url";
import ts from "typescript";
import { MUD, parseTs, ratchet } from "./pack-roots";

/** The ratchet. Lower it when the census falls; never raise it. */
export const UNGATED_API_STATICS_CEILING = 1511; // alpha-money W4: −1, BankingApi.fullReconcile is the supply read's alone. Was 1512: // the food audit's fixes: −1, `BulkableApi.amountFromQuantity`, which nobody called, is deleted. Was 1513: // inbox × sweep-2 merge: both falls, from 1526. // inbox: −2, DiagnosticApi.startRouter deleted and EmploymentApi.vacate is the estate's alone. // sweep-2 audit 4: −1, ChattelApi.rebuildIndex is the wipe's alone (D240). // sweep-2 audit: −1, StuffApi.singletonSync is gated (D208). // wearables merge: −1, MixinApi.isCalendarApp deleted with its mixin. // front-page finalize: −1, FloorApi.houseFigures deleted (nothing read it). // sweep-2 W9: −3 — EmploymentApi.noteEmployments and organizationLabel, PartyApi.activePartyOf (its keyed successor is gated). // sweep-2 W7: ConnectionApi.originOf deleted (the body answers for its own line). // master merge (culture-language): both falls, ours −5 and theirs −2, from 1530. // culture-language W2: −2, SpeciesApi.nameBanks and resolveNamePools deleted (the door moved to CultureApi, gated Public). // sweep-2 W4: MaterialApi.servingKgOf/servingsOf and CombatApi.moraleBand deleted (ungated); the moved spoilage statics are gated

/** Never bound by eval — they never call `decorateApiClass`. */
const BOOTSTRAP_SPECIAL = new Set(["ExecutionContextApi", "ModuleApi", "SecurityApi", "ProxyApi"]);

export interface UngatedStatic {
  file: string;
  api: string;
  member: string;
  line: number;
}

/** Every ungated public static in one Api module's source. */
export function scanApiGates(text: string, file: string): UngatedStatic[] {
  const sf = parseTs(file, text);
  const out: UngatedStatic[] = [];
  for (const stmt of sf.statements) {
    if (!ts.isClassDeclaration(stmt) || !stmt.name) continue;
    const api = stmt.name.text;
    if (!/Api$/.test(api) || BOOTSTRAP_SPECIAL.has(api)) continue;
    if (!(ts.getModifiers(stmt) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
    // A class-form `@CallSecurity` is every static's default (persist.ts).
    if ((ts.getDecorators(stmt) ?? []).some((d) => /^@CallSecurity\(/.test(d.getText(sf)))) continue;
    for (const m of stmt.members) {
      if (!ts.isMethodDeclaration(m) || !m.body) continue;
      if (ts.isPrivateIdentifier(m.name)) continue;
      const mods = ts.getModifiers(m) ?? [];
      if (!mods.some((x) => x.kind === ts.SyntaxKind.StaticKeyword)) continue;
      if (mods.some((x) => x.kind === ts.SyntaxKind.PrivateKeyword || x.kind === ts.SyntaxKind.ProtectedKeyword)) continue;
      const member = m.name.getText(sf);
      if (member.startsWith("_")) continue;
      const decorators = (ts.getDecorators(m) ?? []).map((d) => d.getText(sf)).join(" ");
      if (/@(CallSecurity|TestOnly)\(/.test(decorators)) continue;
      out.push({ file, api, member, line: sf.getLineAndCharacterOfPosition(m.getStart(sf)).line + 1 });
    }
  }
  return out;
}

/** The live census over `src/mud/api/*.ts`. */
export function collectLiveFindings(mudDir: string = MUD): UngatedStatic[] {
  const apiDir = join(mudDir, "api");
  const out: UngatedStatic[] = [];
  for (const name of readdirSync(apiDir).sort()) {
    if (!name.endsWith(".ts")) continue;
    out.push(...scanApiGates(readFileSync(join(apiDir, name), "utf8"), `api/${name}`));
  }
  return out;
}

function main(): void {
  const all = collectLiveFindings();
  const ok = ratchet(
    "check-api-gates",
    "public Api statics with no stated gate",
    all.length,
    UNGATED_API_STATICS_CEILING,
    all.map((f) => `${f.api}.${f.member}  (${f.file}:${f.line})`),
    "An Api static with no @CallSecurity falls to the PUBLIC fallback and is bound into eval:\n" +
      "any authored code may call it as whoever is acting. State its gate — @CallSecurity(...)\n" +
      "naming who may call (SecurityPolicies.Public when it truly is anyone's), or @TestOnly.\n" +
      "⛔ @internal does not answer this.",
  );
  if (!ok) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}
