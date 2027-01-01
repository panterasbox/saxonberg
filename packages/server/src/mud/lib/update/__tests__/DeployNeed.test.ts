/**
 * DeployNeed — the classifier, table-driven: one row per line of the plan's
 * need table and of the surface's reasons, plus the
 * reload-set causes (size · reach · state), the raises and memory.
 * Over a fixture tree held in memory.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ImportGraph } from '../ImportGraph';
import { DeployNeed, type ChangedFile, type DeployRaise } from '../DeployNeed';

const REPO = '/repo';
const MUD = `${REPO}/packages/server/src/mud`;
const GLASS = `${REPO}/packages/content/trade-glass`;

/** The fixture tree: a controller, a brain, a logic singleton, a hook, a mixin and its two composers, a wide base, a stateful file, an instanceof target, a file an Api imports. */
const TREE = new Map<string, string>([
  [`${MUD}/platform/idea/cmd/system/LookController.ts`, `export default class LookController {}\n`],
  [`${MUD}/lib/behavior/wander.ts`, `export const brain = class wander {};\n`],
  [`${MUD}/platform/idea/api/LampLogic.ts`, `export class LampLogic {}\n`],
  [`${MUD}/platform/idea/hooks/SaveHook.ts`, `export class SaveHook {}\n`],
  [`${MUD}/lib/lamp/Lit.ts`, `export function LitMixin<T>(B: T) { return B; }\n`],
  [`${MUD}/platform/thing/Lamp.ts`, `import { LitMixin } from '../../lib/lamp/Lit';\nexport class Lamp {}\n`],
  [`${GLASS}/source/thing/Lantern.ts`, `import { LitMixin } from '@saxonberg/server/mud/lib/lamp/Lit';\nexport class Lantern {}\n`],
  [`${MUD}/lib/wide/Base.ts`, `export class Base {}\n`],
  ...Array.from({ length: 41 }, (_, i): [string, string] => [
    `${MUD}/platform/thing/w/W${i}.ts`,
    `import { Base } from '../../../lib/wide/Base';\nexport class W${i} extends Base {}\n`,
  ]),
  [`${MUD}/lib/reg/Registry.ts`, `const all = new Map<string, number>();\nexport function put(k: string) { all.set(k, 1); }\n`],
  [`${MUD}/lib/coin/Coin.ts`, `export class Coin {}\n`],
  [`${MUD}/platform/thing/Purse.ts`, `import { Coin } from '../../lib/coin/Coin';\nexport const isCoin = (x: unknown) => x instanceof Coin;\n`],
  [`${MUD}/lib/weather/Sky.ts`, `export class Sky {}\n`],
  [`${MUD}/api/weather.ts`, `import { Sky } from '../lib/weather/Sky';\nexport class WeatherApi {}\n`],
  // Logic files that keep state a reload would split: a hook wired at
  // boot, a registry written, a queue — and one that only re-finds.
  [`${MUD}/platform/idea/api/ContainmentLogic.ts`, `let _mergeOnArrivalHook: (() => void) | null = null;\nexport class ContainmentLogic { wire(h: () => void) { _mergeOnArrivalHook = h; } }\n`],
  [`${MUD}/platform/idea/api/CommandLogic.ts`, `const commands = new Map<string, number>();\nexport class CommandLogic { put(k: string) { commands.set(k, 1); } }\n`],
  [`${MUD}/platform/idea/api/PackLogic.ts`, `let extraKindPacks: string[] = [];\nexport class PackLogic { begin(p: string[]) { extraKindPacks = [...p]; } }\n`],
  [`${MUD}/platform/idea/api/StandingLogic.ts`, `let queue: Promise<unknown> = Promise.resolve();\nexport class StandingLogic { run(f: () => void) { queue = queue.then(f); } }\n`],
  [`${MUD}/platform/idea/api/ParcelLogic.ts`, `let registryRef: object | null = null;\nexport class ParcelLogic { reg() { if (registryRef) return registryRef; registryRef = {}; return registryRef; } }\n`],
]);

const graph = new ImportGraph(TREE, {
  mudRoot: MUD,
  packages: new Map([['@saxonberg/content-trade-glass', GLASS]]),
});

const need = (files: (string | ChangedFile)[], opts: { raises?: DeployRaise[]; heldMb?: number } = {}): DeployNeed =>
  new DeployNeed(
    files.map((f) => (typeof f === 'string' ? { path: f, status: 'M' } : f)),
    graph,
    { repoRoot: REPO, ...opts },
  );

const S = 'packages/server/src/mud';

describe('DeployNeed — the table, line by line', () => {
  const rows: [string, (string | ChangedFile)[], string, string | null, string | null][] = [
    // [what, files, need, cause, table kind]
    ['a pack row', ['packages/content/trade-glass/content/thing/cup.yaml'], 'content', null, null],
    ["the row at a pack's own ground", ['packages/content/sanitation/content.yaml'], 'content', null, null],
    ['a pack document', ['packages/content/trade-glass/documents/forms/pane.form.yaml'], 'content', null, null],
    ["the document at a pack's own ground", ['packages/content/trade-glass/documents.subject.yaml'], 'content', null, null],
    ['a pack row on other ground', ['packages/content/trade-glass/elsewhere/stuff/content/thing/cup.yaml'], 'content', null, null],
    ['a pack document on other ground', ['packages/content/trade-glass/elsewhere/compact/documents/law/glass.law.yaml'], 'content', null, null],
    ['the quantity tags', ['packages/content/base-library/quantity-tags.yaml'], 'content', null, null],
    ['a pack file in no tree', ['packages/content/trade-glass/src/thing/Lantern.ts'], 'restart', 'table', 'core'],
    ['a loose file in a pack', ['packages/content/trade-glass/notes.yaml'], 'restart', 'table', 'core'],
    ["a pack's manifest", ['packages/content/trade-glass/pack.yaml'], 'restart', 'table', 'manifest'],
    ['a pack added', [{ path: 'packages/content/trade-new/pack.yaml', status: 'A' }], 'restart', 'table', 'pack'],
    ['a pack removed', [{ path: 'packages/content/trade-old/pack.yaml', status: 'D' }], 'restart', 'table', 'pack'],
    ['a package.json', ['packages/server/package.json'], 'restart', 'table', 'dependency'],
    ['the lockfile', ['pnpm-lock.yaml'], 'restart', 'table', 'dependency'],
    ['the workspace', ['pnpm-workspace.yaml'], 'restart', 'table', 'dependency'],
    ['the client', ['packages/client/src/App.tsx'], 'client', null, null],
    ['the shared types', ['packages/types/src/index.ts'], 'restart', 'table', 'core'],
    ['a schema doc', ['packages/server/src/schema/update_events.yaml'], 'restart', 'table', 'schema'],
    ['the backend', ['packages/server/src/backend/Backend.ts'], 'restart', 'table', 'core'],
    ['the transport', ['packages/server/src/services/Server.ts'], 'restart', 'table', 'core'],
    ['the entry', ['packages/server/src/index.ts'], 'restart', 'table', 'core'],
    ['the loader', ['packages/server/src/preload.js'], 'restart', 'table', 'core'],
    ["an Api's surface", [`${S}/api/weather.ts`], 'restart', 'table', 'core'],
    ['a controller', [`${S}/platform/idea/cmd/system/LookController.ts`], 'live', null, null],
    ['a brain', [`${S}/lib/behavior/wander.ts`], 'live', null, null],
    ["an Api's logic", [`${S}/platform/idea/api/LampLogic.ts`], 'live', null, null],
    ["a logic file that only re-finds", [`${S}/platform/idea/api/ParcelLogic.ts`], 'live', null, null],
    ["a logic file's boot-wired hook", [`${S}/platform/idea/api/ContainmentLogic.ts`], 'restart', 'state', null],
    ["a logic file's written registry", [`${S}/platform/idea/api/CommandLogic.ts`], 'restart', 'state', null],
    ["a logic file's kept list", [`${S}/platform/idea/api/PackLogic.ts`], 'restart', 'state', null],
    ["a logic file's queue", [`${S}/platform/idea/api/StandingLogic.ts`], 'restart', 'state', null],
    ['a hook', [`${S}/platform/idea/hooks/SaveHook.ts`], 'live', null, null],
    ['a class', [`${S}/platform/thing/Lamp.ts`], 'new things only', null, null],
    ['a mixin and its importers, a pack among them', [`${S}/lib/lamp/Lit.ts`], 'new things only', null, null],
    ["a pack's own code", ['packages/content/trade-glass/source/thing/Lantern.ts'], 'new things only', null, null],
    ['over the bound', [`${S}/lib/wide/Base.ts`], 'restart', 'size', null],
    ['reaching an Api', [`${S}/lib/weather/Sky.ts`], 'restart', 'reach', null],
    ['state a copy would split', [`${S}/lib/reg/Registry.ts`], 'restart', 'state', null],
    ['an instanceof target', [`${S}/lib/coin/Coin.ts`], 'restart', 'state', null],
    ['docs', ['docs/plans/live-ops-plan.md'], 'live', null, null],
    ['a readme anywhere', ['packages/content/trade-glass/README.md'], 'live', null, null],
    ['e2e', ['e2e/tests/live-ops-walk.spec.ts'], 'live', null, null],
    ['the wire suite', ['packages/wire/tests/live-ops.dirty.wire.test.ts'], 'live', null, null],
    ['rodney', ['packages/rodney/src/main.ts'], 'live', null, null],
    ['tools', ['tools/wt-status'], 'live', null, null],
    ['deploy', ['deploy/dev/update.sh'], 'live', null, null],
    ['CI', ['.gitlab-ci.yml'], 'live', null, null],
    ['the skills', ['.claude/skills/build/SKILL.md'], 'live', null, null],
    ['a test', [`${S}/lib/lamp/__tests__/Lit.test.ts`], 'live', null, null],
    ["the server's scripts", ['packages/server/scripts/check-lib-statics.ts'], 'live', null, null],
    // What the box never runs is nothing to apply …
    ['the MCP program', ['packages/mcp/src/Tools.ts'], 'live', null, null],
    ["the MCP program's manifest", ['packages/mcp/package.json'], 'live', null, null],
    ['the Dockerfile', ['Dockerfile'], 'live', null, null],
    ['the docker ignore list', ['.dockerignore'], 'live', null, null],
    ["a pack's test config", ['packages/content/trade-glass/vitest.config.ts'], 'live', null, null],
    ["the server's gym config", ['packages/server/vitest.gym.config.ts'], 'live', null, null],
    ["a pack's wire test", ['packages/content/trade-glass/wire/scaffold.wire.test.ts'], 'live', null, null],
    ['the doc generator', ['packages/server/typedoc.json'], 'live', null, null],
    ['the env example', ['packages/server/.env.example'], 'live', null, null],
    ['the lint config', ['.eslintrc.js'], 'live', null, null],
    ['the spelling list', ['cspell.json'], 'live', null, null],
    ['the hooks', ['.githooks/pre-commit'], 'live', null, null],
    // … and how the server compiles or starts needs a reboot
    ['the base tsconfig', ['tsconfig.base.json'], 'restart', 'table', 'build'],
    ["the server's tsconfig", ['packages/server/tsconfig.json'], 'restart', 'table', 'build'],
    ["a pack's tsconfig", ['packages/content/trade-glass/tsconfig.json'], 'restart', 'table', 'build'],
    ["the client's tsconfig stays the client's", ['packages/client/tsconfig.json'], 'client', null, null],
    ['anything else', ['README'], 'restart', 'table', 'core'],
    ['a data file beside the source', [`${S}/lib/lamp/colors.yaml`], 'restart', 'table', 'core'],
  ];
  for (const [what, files, word, cause, kind] of rows) {
    it(`${what} → ${word}${cause ? ` (${cause}${kind ? `: ${kind}` : ''})` : ''}`, () => {
      const n = need(files);
      expect(n.need).toBe(word);
      expect(n.cause).toBe(cause);
      expect(n.tableKind).toBe(kind);
    });
  }

  it('a raise lifts the need and says why; it never lowers it', () => {
    const raised = need(['packages/content/trade-glass/content/thing/cup.yaml'], {
      raises: [{ need: 'restart', why: "the reserve's counters move" }],
    });
    expect([raised.need, raised.cause, raised.why]).toEqual(['restart', 'raised', "the reserve's counters move"]);
    const reset = need(['docs/x.md'], { raises: [{ need: 'reset', why: 'the floor' }] });
    expect([reset.need, reset.cause]).toEqual(['reset', 'raised']);
    const lower = need(['packages/server/src/backend/Backend.ts'], { raises: [{ need: 'live', why: 'trust me' }] });
    expect([lower.need, lower.cause, lower.tableKind, lower.why]).toEqual(['restart', 'table', 'core', '']);
    const content = need([`${S}/platform/thing/Lamp.ts`], { raises: [{ need: 'content', why: 'rows' }] });
    expect([content.need, content.cause]).toEqual(['content', null]);
  });

  it('a merge needs the highest of its files; the reload set is the union, the bound on the union', () => {
    const n = need([`${S}/platform/idea/cmd/system/LookController.ts`, `${S}/lib/lamp/Lit.ts`, 'packages/content/trade-glass/content/x.yaml']);
    expect(n.need).toBe('content');
    expect(n.packs).toEqual(['trade-glass']);
    expect([...n.reloadSet].sort()).toEqual(
      [`${MUD}/platform/idea/cmd/system/LookController.ts`, `${MUD}/lib/lamp/Lit.ts`, `${MUD}/platform/thing/Lamp.ts`, `${GLASS}/source/thing/Lantern.ts`].sort(),
    );
    const over = need([`${S}/lib/wide/Base.ts`, `${S}/platform/thing/Lamp.ts`]);
    expect([over.need, over.cause, over.reaches]).toEqual(['restart', 'size', 43]);
    expect(over.reloadSet).toEqual([]);
  });

  it('a waiting merge reloads nothing; a table kind names the change before the core', () => {
    const n = need(['packages/server/src/backend/Backend.ts', 'packages/content/trade-new/pack.yaml', `${S}/lib/lamp/Lit.ts`]);
    expect([n.need, n.cause, n.tableKind]).toEqual(['restart', 'table', 'manifest']);
    expect(n.reloadSet).toEqual([]);
  });

  it('how the server is built names the change before the core, after a dependency', () => {
    const build = need(['packages/server/src/backend/Backend.ts', 'tsconfig.base.json']);
    expect([build.need, build.cause, build.tableKind]).toEqual(['restart', 'table', 'build']);
    const dep = need(['tsconfig.base.json', 'pnpm-lock.yaml']);
    expect(dep.tableKind).toBe('dependency');
  });
});

describe('DeployNeed — the requirements\' table', () => {
  const rows: [string, string[], string][] = [
    ["a command's controller, a brain, an Api's logic, a hook", [
      `${S}/platform/idea/cmd/system/LookController.ts`,
      `${S}/lib/behavior/wander.ts`,
      `${S}/platform/idea/api/LampLogic.ts`,
      `${S}/platform/idea/hooks/SaveHook.ts`,
    ], 'live'],
    ['a class or mixin, its importers few', [`${S}/lib/lamp/Lit.ts`], 'new things only'],
    ['a class or mixin, its importers many', [`${S}/lib/wide/Base.ts`], 'restart'],
    ['content rows', ['packages/content/platform/documents/reasons/update/update-version.reason.yaml'], 'content'],
    ['the client', ['packages/client/src/main.tsx'], 'client'],
    ["an Api's surface", [`${S}/api/weather.ts`], 'restart'],
    ["the server's routes, socket or auth", ['packages/server/src/services/auth/AuthRoutes.ts'], 'restart'],
    ['boot wiring', ['packages/server/src/backend/AppBootstrap.ts'], 'restart'],
    ['a new pack', ['packages/content/trade-new/pack.yaml'], 'restart'],
    ['a dependency', ['packages/content/trade-glass/package.json'], 'restart'],
    ['a schema or index', ['packages/server/src/schema/users.yaml'], 'restart'],
    ["a pack's rows", ['packages/content/trade-glass/content/thing/cup.yaml'], 'content'],
    ["a pack's own code", ['packages/content/trade-glass/source/thing/Lantern.ts'], 'new things only'],
    ["a pack's manifest", ['packages/content/trade-glass/pack.yaml'], 'restart'],
    ['anything the table does not name', ['README'], 'restart'],
    ['what the box never runs', ['Dockerfile', 'packages/mcp/src/main.ts'], 'live'],
    ['how the server is built', ['tsconfig.base.json'], 'restart'],
  ];
  for (const [what, files, word] of rows) {
    it(`${what} → ${word}`, () => {
      expect(need(files).need).toBe(word);
    });
  }
});

describe('DeployNeed — memory', () => {
  it('past the limit, a merge that would reload waits: the server needs fresh memory', () => {
    const over = need([`${S}/lib/lamp/Lit.ts`], { heldMb: DeployNeed.MEMORY_LIMIT_MB + 1 });
    expect([over.need, over.cause, over.reloadSet.length]).toEqual(['restart', 'memory', 0]);
    const live = need([`${S}/platform/idea/cmd/system/LookController.ts`], { heldMb: 1000 });
    expect([live.need, live.cause]).toEqual(['restart', 'memory']);
  });

  it('under the limit it reloads; a merge that reloads nothing never waits for memory', () => {
    expect(need([`${S}/lib/lamp/Lit.ts`], { heldMb: DeployNeed.MEMORY_LIMIT_MB }).need).toBe('new things only');
    const rows = need(['packages/content/trade-glass/content/x.yaml'], { heldMb: 1000 });
    expect([rows.need, rows.cause]).toEqual(['content', null]);
  });
});

describe('DeployNeed — the three store write funnels (cms D6)', () => {
  // ⭐ Each funnel keeps its per-path write sections in a module-scope
  // SerialQueue, so a live apply of the file would split the queue between
  // two copies: the REAL files must read as restart, cause state.
  const REAL = ['platform/idea/api/TemplateLogic', 'platform/idea/api/SourceTreeLogic', 'lib/document/StoredDocument'];
  const realMud = fileURLToPath(new URL('../../..', import.meta.url));
  const tree = new Map<string, string>(
    REAL.map((name) => [
      `${MUD}/${name}.ts`,
      readFileSync(`${realMud}/${name}.ts`, 'utf8'),
    ]),
  );
  const realGraph = new ImportGraph(tree, { mudRoot: MUD, packages: new Map() });
  for (const name of REAL) {
    it(`${name} reads as restart: its write queue is state`, () => {
      const out = new DeployNeed([{ path: `${S}/${name}.ts`, status: 'M' }], realGraph, {
        repoRoot: REPO,
      });
      expect([out.need, out.cause]).toEqual(['restart', 'state']);
      expect(realGraph.stateOf(`${MUD}/${name}.ts`).some((w) => /new SerialQueue/.test(w))).toBe(true);
    });
  }
});
