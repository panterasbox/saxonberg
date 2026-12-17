/**
 * check-deploy-needs — ⭐ **a build's raise reads as one of the six words
 * and says why** (live-ops D6).
 *
 * A merge's deploy need is DERIVED from the files it changed; a build may
 * RAISE it — never lower it — with a file in its MR:
 * `deploy/needs/<branch-slug>.yaml`, holding exactly
 *
 * ```yaml
 * need: restart          # live · new things only · content · client · restart · reset
 * why: the reserve's counters move
 * ```
 *
 * The box's follower reads the file from the merge's diff and combines its
 * word by HIGHEST. A file the follower cannot read raises to restart (a
 * raise can only fail upward) — which is safe and also wrong, so this gate
 * refuses it before it merges: the name, the two keys and nothing else, the
 * word one of the six, the reason one line. It replaces the free-text
 * *"deploy needs a content reset"* note an MR used to carry.
 *
 * Self-enrolls: `lint:family` derives its roster from package.json.
 */

import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';
import { DEPLOY_NEEDS } from '../src/mud/lib/update/DeployNeed';

const REPO_ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const NEEDS_DIR = join(REPO_ROOT, 'deploy', 'needs');

const problems: string[] = [];
const files = existsSync(NEEDS_DIR) ? readdirSync(NEEDS_DIR).sort() : [];
let raises = 0;
for (const name of files) {
  if (name === 'README.md') continue;
  const at = `deploy/needs/${name}`;
  if (!/^[a-z0-9][a-z0-9-]*\.yaml$/.test(name)) {
    problems.push(`${at}: the name is the branch's slug — lowercase words and dashes, \`.yaml\``);
    continue;
  }
  let data: unknown;
  try {
    data = parseYaml(readFileSync(join(NEEDS_DIR, name), 'utf8'));
  } catch (err) {
    problems.push(`${at}: not YAML — ${err instanceof Error ? err.message.split('\n')[0] : String(err)}`);
    continue;
  }
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    problems.push(`${at}: holds \`need:\` and \`why:\`, and nothing else`);
    continue;
  }
  const keys = Object.keys(data);
  const extra = keys.filter((k) => k !== 'need' && k !== 'why');
  if (extra.length > 0) problems.push(`${at}: unknown key(s) ${extra.join(', ')} — only \`need:\` and \`why:\``);
  const { need, why } = data as { need?: unknown; why?: unknown };
  if (typeof need !== 'string' || !(DEPLOY_NEEDS as readonly string[]).includes(need)) {
    problems.push(`${at}: \`need:\` is one of ${DEPLOY_NEEDS.join(' · ')} (got ${JSON.stringify(need)})`);
  }
  if (typeof why !== 'string' || why.trim() === '' || /\n/.test(why.trim())) {
    problems.push(`${at}: \`why:\` is one line saying why the files undersell the change`);
  }
  raises++;
}

if (problems.length === 0) {
  console.log(`check-deploy-needs: ${raises} raise(s) in deploy/needs/, each one of the six words with a reason ✔`);
  process.exit(0);
}
console.error(`check-deploy-needs: ${problems.length} problem(s):\n`);
for (const p of problems) console.error(`  ${p}`);
console.error(
  '\nA raise is `deploy/needs/<branch-slug>.yaml` with exactly `need:` (one of the six words)\n' +
    'and `why:` (one line). See docs/plans/live-ops-plan.md D6.',
);
process.exit(1);
