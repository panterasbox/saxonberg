/**
 * check-discipline-by-name — ⭐⭐ **an act's Discipline is named by its
 * DEFINITION, never in code** (tropes D9, D24).
 *
 * A trade names what its act exercises on the row the act already uses —
 * a recipe, a joint, an operation, the host's kind — and the credit is an
 * `Exercise` built from that row (`Exercise.from`). Writing
 * `creditDeed({ discipline: 'ropework', … })` beside the act decides in
 * code what the work is. Three checks, by the TypeScript AST, across the
 * kernel and every pack `source/` (tests excluded):
 *
 *   1. `.creditDeed(` / `.creditSignature(` call sites — a FALLING count
 *      (the legacy door; the sweep is tropes build 2);
 *   2. `new Exercise(` outside `lib/advancement/Exercise.ts` — 0;
 *   3. every `Exercise.from(definition, source)`: `source` names no
 *      Discipline in code — not a literal, not an object literal whose
 *      `discipline` is one (nor the in-file initializer of an identifier
 *      passed as it). The discipline must come from the row's data. The files that
 *      call it are counted: a new one is a new definition family, reviewed.
 *
 *   tsx scripts/check-discipline-by-name.ts --lint
 */
import { join, relative } from 'path';
import ts from 'typescript';
import { MUD, mudSourceFiles, parseTs, ratchet } from './pack-roots';

const REPO_ROOT = join(MUD, '../../../..');

/** The legacy credit-by-name calls — may only fall (tropes build 2 sweeps them). */
export const CREDIT_BY_NAME_CEILING = 91;
export const NEW_EXERCISE_CEILING = 0;
export const LITERAL_SOURCE_CEILING = 0;
/** Files that build an Exercise from a definition — one per family seat. */
export const EXERCISE_FROM_FILES_CEILING = 15; // species: +2, owner ruling 2026-12-16 — BeliefStore.noteSeen (natural history by identification; the Discipline moves onto the marks with G10) and TestHarnessLogic.stageCompetence (test-world staging).

const EXERCISE_HOME = 'packages/server/src/mud/lib/advancement/Exercise.ts';

interface Site {
  rel: string;
  line: number;
  what: string;
}

/** Does `node` hold a string literal anywhere in its subtree? */
function holdsLiteral(node: ts.Node): boolean {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return true;
  return ts.forEachChild(node, (c) => (holdsLiteral(c) ? true : undefined)) === true;
}

/**
 * Does this `source` name its Discipline in code? A literal source, or an
 * object literal whose `discipline` is (or holds) a literal. A call or a
 * field read — the row's data, however reached — is not.
 */
function namesDisciplineInCode(source: ts.Expression): boolean {
  if (ts.isStringLiteral(source) || ts.isNoSubstitutionTemplateLiteral(source)) return true;
  if (!ts.isObjectLiteralExpression(source)) return false;
  for (const p of source.properties) {
    if (ts.isPropertyAssignment(p) && p.name.getText() === 'discipline' && holdsLiteral(p.initializer)) return true;
    if (ts.isShorthandPropertyAssignment(p) && p.name.text === 'discipline') return false;
    if (ts.isSpreadAssignment(p) && ts.isObjectLiteralExpression(p.expression) && namesDisciplineInCode(p.expression)) return true;
  }
  return false;
}

const legacy: Site[] = [];
const constructed: Site[] = [];
const literal: Site[] = [];
const fromFiles = new Set<string>();

for (const { file } of mudSourceFiles()) {
  const rel = relative(REPO_ROOT, file);
  const sf = parseTs(file);
  const inits = new Map<string, ts.Expression>();
  const collect = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      inits.set(node.name.text, node.initializer);
    }
    ts.forEachChild(node, collect);
  };
  collect(sf);
  const visit = (node: ts.Node): void => {
    const line = (): number => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const name = node.expression.name.text;
      if (name === 'creditDeed' || name === 'creditSignature') legacy.push({ rel, line: line(), what: name });
      if (
        name === 'from' &&
        ts.isIdentifier(node.expression.expression) &&
        node.expression.expression.text === 'Exercise'
      ) {
        fromFiles.add(rel);
        const source = node.arguments[1];
        if (source) {
          const traced = ts.isIdentifier(source) ? inits.get(source.text) ?? null : source;
          if (traced && namesDisciplineInCode(traced)) literal.push({ rel, line: line(), what: 'Exercise.from with a literal source' });
        }
      }
    }
    if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'Exercise' && rel !== EXERCISE_HOME) {
      constructed.push({ rel, line: line(), what: 'new Exercise(' });
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

const fmt = (s: Site): string => `${s.rel}:${s.line}  ${s.what}`;
const ADVICE =
  "⭐ Name the Discipline on the act's definition row (a recipe's `discipline`, a joint's or an\n" +
  "  operation's `competence`, a host kind's `exercises:`) and credit `Exercise.from(path, row)`.";
const ok = [
  ratchet('check-discipline-by-name', 'credit-by-name calls (creditDeed / creditSignature)', legacy.length, CREDIT_BY_NAME_CEILING, legacy.map(fmt), ADVICE),
  ratchet('check-discipline-by-name', '`new Exercise(` outside Exercise.from', constructed.length, NEW_EXERCISE_CEILING, constructed.map(fmt), ADVICE),
  ratchet('check-discipline-by-name', 'Exercise.from naming its Discipline in code', literal.length, LITERAL_SOURCE_CEILING, literal.map(fmt), ADVICE),
  ratchet('check-discipline-by-name', 'files building an Exercise from a definition', fromFiles.size, EXERCISE_FROM_FILES_CEILING, [...fromFiles].sort(),
    '⚠ A new file building an Exercise is a new definition family — say which in the commit.'),
].every(Boolean);
if (!ok) process.exit(1);
