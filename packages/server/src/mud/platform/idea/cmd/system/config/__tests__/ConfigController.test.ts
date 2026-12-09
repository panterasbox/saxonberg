/**
 * The `config` shapes — list / show / set behavior (ConfigListController,
 * ConfigShowController, ConfigSetController — one controller per shape) over a warmed AppSettings
 * (PersistenceManager stubbed; no MongoDB), plus the developer-gate wiring.
 *
 * Output is captured by spying `Mml.fromMarkup` (it calls through), so we
 * read the rendered lines without standing up the scene transport.
 */

import "../../../../../../../test-bootstrap";
import { spySaveMany } from '../../../../../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync, readdirSync } from "fs";
import { fileURLToPath } from "url";
import YAML from "yaml";
import ConfigListController from "../ConfigListController";
import ConfigShowController from "../ConfigShowController";
import ConfigSetController from "../ConfigSetController";
import { AppApi } from "../../../../../../api/app";
import { AppSettings, AppSettingKeys } from "../../../../../../lib/config/AppSettings";
import { MessageApi } from "../../../../../../api/message";
import { Mml } from "../../../../../../api/mml";
import { PersistenceManager } from "../../../../../../../backend/PersistenceManager";
import { makeStuff, makeStuffAtPath } from "../../../../../../lib/security/__tests__/test-setup";
import OfficeRegistry from "../../../../registry/OfficeRegistry";
import requiresPrimeMinister from "../../../../../../lib/command/validators/requiresPrimeMinister";
import { CompactApi } from "../../../../../../api/compact";
import { StuffApi } from "../../../../../../api/stuff";
import { ExecutionContextApi } from "../../../../../../api/execution-context";
import type { CommandContext, CommandModel } from "../../../../../../api/command";
import { AuthorMixin } from "../../../../../../lib/shell/Author";
import { Idea } from "../../../../../../lib/stuff/Idea";
import { CommandApi } from "../../../../../../api/command";
import { CommandLineApi } from "../../../../../../api/command-line";
import { CommandDefinition } from "../../../../../../lib/command/CommandDefinition";
import { TestHarnessApi } from "../../../../../../api/test-harness";

function stubPM() {
  let findResult: Record<string, unknown>[] = [];
  const pm = PersistenceManager.get();
  vi.spyOn(pm, "save").mockResolvedValue("inserted-id" as never);
  spySaveMany(pm);
  vi.spyOn(pm, "find").mockImplementation(async () => findResult);
  return { setFindResult: (d: Record<string, unknown>[]) => (findResult = d) };
}

describe("config controllers", () => {
  let ctx: CommandContext;
  let output: string[];
  let note: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.restoreAllMocks();
    const pm = stubPM();
    // Office names are read through the one door, the registry (archive D50).
    CompactApi._resetOfficeRegistryRefForReload();
    if (!StuffApi.findByTemplatePath("/platform/idea/registry/OfficeRegistry")) makeStuffAtPath(() => new OfficeRegistry(), "/platform/idea/registry/OfficeRegistry");
    // Warm the cache from a seeded row (the seeder's job in real boot).
    pm.setFindResult([
      {
        _id: "r",
        values: {
          [AppSettingKeys.defaultStartLocation]: "/world/lounge/idea/warren",
          [AppSettingKeys.evacuationFallback]: "/platform/place/void",
        },
      },
    ]);
    AppSettings._resetForTesting();
    await AppSettings.warm();

    vi.spyOn(CompactApi, "holdsOffice").mockResolvedValue(true as never);
    // The reason rows are content: word the shipped row over its facts
    // (archive D15); a code no row ships words to null, as it does live.
    vi.spyOn(CommandApi, "wordReason").mockImplementation((async (code: string, facts: Record<string, unknown>) => {
      let row: { says: string; topic: string };
      try {
        // A reason sits in its family's folder (row-folders): find it by its word.
        const root = fileURLToPath(new URL(`../../../../../../../../../content/platform/content/reasons/`, import.meta.url));
        const rel = (readdirSync(root, { recursive: true }) as string[]).find((f) => f.endsWith(`/${code}.yaml`) || f === `${code}.yaml`);
        if (!rel) return null;
        row = YAML.parse(readFileSync(root + rel, "utf8"));
      } catch {
        return null;
      }
      const line = row.says.replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, k: string) => String(facts[k] ?? ""));
      return { line: Mml.text(line), topic: row.topic };
    }) as never);
    // The tier rule reads the ACTING principal from the dispatched context.
    vi.spyOn(ExecutionContextApi, "getActingAuthor").mockReturnValue({} as never);

    // Capture rendered markup; let fromMarkup still build a real Mml.
    output = [];
    const realFromMarkup = Mml.fromMarkup.bind(Mml);
    vi.spyOn(Mml, "fromMarkup").mockImplementation((s: string) => {
      output.push(s);
      return realFromMarkup(s);
    });
    // No-op scene chainable (we assert on captured markup, not transport).
    vi.spyOn(MessageApi, "scene").mockImplementation(() => {
      const b: Record<string, unknown> = {};
      b.topic = () => b;
      b.toSelf = () => b;
      b.send = () => {};
      return b as never;
    });

    note = vi.fn();
    ctx = {
      commandGiver: {} as never,
      note,
      // A refusal is the context's to word; here, recorded as its note.
      refuse: (r: { reason?: string; code?: string }) => note({ kind: "refused", reason: r.reason ?? r.code }),
    } as unknown as CommandContext;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    AppSettings._resetForTesting();
  });

  // ⭐ The binder's arity routing: no key lists, a key shows, a key and a
  // value set (each shape is its own view — see the shapes test below).
  function run(model: Partial<CommandModel & { key: string; value: string }>) {
    const ctrl = !model.key
      ? makeStuff(() => new ConfigListController())
      : model.value === undefined
        ? makeStuff(() => new ConfigShowController())
        : makeStuff(() => new ConfigSetController());
    return TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute(model as never, ctx));
  }

  it("lists every known key with its current value", async () => {
    await run({});
    const text = output.join("\n");
    expect(text).toContain(`${AppSettingKeys.defaultStartLocation} = /world/lounge/idea/warren`);
    expect(text).toContain(`${AppSettingKeys.evacuationFallback} = /platform/place/void`);
  });

  it("shows a single setting", async () => {
    await run({ key: AppSettingKeys.evacuationFallback });
    expect(output.join("\n")).toContain(
      `${AppSettingKeys.evacuationFallback} = /platform/place/void`,
    );
  });

  it("sets a known key, persists, and reflects the new value without restart", async () => {
    await run({
      key: AppSettingKeys.defaultStartLocation,
      value: "/world/somewhere",
    });
    expect(AppApi.setting(AppSettingKeys.defaultStartLocation)).toBe(
      "/world/somewhere",
    );
    const text = output.join("\n");
    expect(text).toContain("set to /world/somewhere");
    expect(text).not.toContain("not a known setting");
    // A set succeeded — no rejection note.
    expect(note).not.toHaveBeenCalled();
  });

  it("⭐ refuses a Tier C key, naming the seat and its verb (wizard-axis D11)", async () => {
    const before = AppApi.setting(AppSettingKeys.bankingSalesTaxRate);
    await run({ key: AppSettingKeys.bankingSalesTaxRate, value: "0.1" });
    expect(AppApi.setting(AppSettingKeys.bankingSalesTaxRate)).toBe(before);
    expect(note).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "controller-rejected", reason: "tier-c" }),
    );
    const said = output.join("\n");
    expect(said).toContain("Minister of Finance");
    expect(said).toContain("treasury set");
  });

  it("the listing marks a Tier C key with its seat", async () => {
    await AppApi.setSetting(AppSettingKeys.bankingWithdrawalDailyCap, "500", "central-bank-governor");
    await run({});
    expect(output.join("\n")).toContain("banking.withdrawalDailyCap = 500  [C: central-bank-governor]");
  });

  it("⭐ a direct write by a non-PM is refused on the model, nothing written (D9)", async () => {
    vi.mocked(CompactApi.holdsOffice).mockResolvedValue(false as never);
    const r = await AppApi.setSetting(AppSettingKeys.defaultStartLocation, "/x");
    expect(r).toMatchObject({ ok: false, reason: "not-seated" });
    expect(AppApi.setting(AppSettingKeys.defaultStartLocation)).toBe("/world/lounge/idea/warren");
  });

  it("⭐ court.juryTenure says what it now means (archive D15)", async () => {
    const composed = vi.spyOn(Mml, "compose");
    await run({ key: AppSettingKeys.courtJuryTenure, value: "30" });
    expect(AppApi.setting(AppSettingKeys.courtJuryTenure)).toBe("30");
    const said = composed.mock.calls.map(([, ...vals]) => vals.map(String).join("")).join("\n");
    expect(said).toContain("court.juryTenure is now 30 days: a member whose account is at least 30 days old may sit on a jury.");
    expect(note).not.toHaveBeenCalled();
  });

  it("⭐ a value a whole-number key does not take is refused, nothing written (archive D15, D31)", async () => {
    for (const [key, bad] of [
      [AppSettingKeys.courtJuryTenure, "thirty"],
      [AppSettingKeys.courtJuryTenure, "-1"],
      [AppSettingKeys.courtJuryTenure, ""],
      [AppSettingKeys.archiveCopyHour, "24"],
      [AppSettingKeys.archiveCopyHour, "4.5"],
    ] as const) {
      const r = await AppApi.setSetting(key, bad);
      expect(r, `${key}=${bad}`).toEqual({ ok: false, reason: "config-bad-value", facts: { key } });
      expect(AppApi.setting(key)).toBe("");
    }
    await run({ key: AppSettingKeys.archiveCopyHour, value: "25" });
    expect(note).toHaveBeenCalledWith(expect.objectContaining({ kind: "refused", reason: "config-bad-value" }));
    expect((await AppApi.setSetting(AppSettingKeys.archiveCopyHour, "23")).ok).toBe(true);
  });

  it("sets an unregistered key (open namespace) with a soft prose note, status ok", async () => {
    await run({ key: "motd", value: "hello world" });
    expect(AppApi.setting("motd")).toBe("hello world");
    const text = output.join("\n");
    expect(text).toContain("set to hello world");
    expect(text).toContain("not a known setting");
    // Soft note is prose only — NOT a controller-rejected envelope note.
    expect(note).not.toHaveBeenCalled();
  });
});

describe("config verb — the Prime Minister's (wizard-axis D12)", () => {
  it("every config shape gates the verb with requiresPrimeMinister, never the wizard axis", () => {
    for (const file of ["config.yaml", "config-show.yaml", "config-set.yaml"]) {
      const path = fileURLToPath(
        new URL(`../../../../../../../../../content/platform/content/platform/cmd/system/${file}`, import.meta.url),
      );
      const view = YAML.parse(readFileSync(path, "utf-8"));
      expect(view.verbs).toContain("config");
      expect(view.validators).toEqual(["/lib/command/validators/requiresPrimeMinister"]);
    }
  });

  it("a seatless wizard is refused, naming the Prime Minister", async () => {
    const ctx = { verb: "config", commandGiver: {} } as unknown as CommandContext;
    vi.spyOn(CompactApi, "holdsOffice").mockResolvedValue(false as never);
    expect(await requiresPrimeMinister.preload!(ctx)).toBe(false);
    expect(requiresPrimeMinister(ctx, false)).toMatch(/Prime Minister/);
    vi.restoreAllMocks();
  });
});

describe('⚠⚠ `config` is actually AFFORDED (the binder, not the controller)', () => {
  it('the operator command surface offers `config`', () => {
    // ⭐ This is the assertion whose absence let the verb ship
    // UNREACHABLE. Everything above is green and always was: the view
    // parses, the gate rejects a non-wizard, the controller lists and
    // sets. None of it asked the one question that matters — *can
    // anybody type the word* — because the suite loads `config.yaml`
    // by path and calls the controllers directly, which skips the
    // binder. A live drive typed `config freshness.muMaxPerHour 120`
    // as a WIZARD and the world answered "I don't understand
    // 'config'". Same shape as `eat`/`vomit` in this build and
    // `feel`/`taste` before them.
    const contributed = (
      AuthorMixin(Idea) as unknown as {
        commandContributions?: { self?: string[] };
      }
    ).commandContributions?.self;
    expect(contributed).toContain('platform/cmd/system/config.yaml');
    expect(contributed).toContain('platform/cmd/system/config-show.yaml');
    expect(contributed).toContain('platform/cmd/system/config-set.yaml');
  });
});

describe('the three `config` shapes bind by arity (controller-liquidity W7a, rung 4)', () => {
  function view(file: string): CommandDefinition {
    const path = fileURLToPath(
      new URL(`../../../../../../../../../content/platform/content/platform/cmd/system/${file}`, import.meta.url),
    );
    return CommandDefinition.fromYaml(readFileSync(path, 'utf-8'), `platform/cmd/system/${file}`);
  }
  const views = ['config.yaml', 'config-show.yaml', 'config-set.yaml'].map(view);

  /** Which views bind the line — the dispatcher tries each; a shape error moves on. */
  function binders(line: string): string[] {
    const parsed = CommandLineApi.parsePipeline(line).commands[0]!;
    return views
      .filter((cmd) => {
        const r = CommandApi.assemble(parsed, cmd, {
          commandGiver: {} as never,
          location: {} as never,
        });
        if ('error' in r) {
          // ⭐ Every miss is a SHAPE miss — a bind error would stop the chain.
          expect(r.error).toBe('shape');
          return false;
        }
        return true;
      })
      .map((cmd) => cmd.resolvedController ?? '');
  }

  it('bare `config` lists', () => {
    expect(binders('config')).toEqual(['/platform/idea/cmd/system/config/ConfigListController']);
  });

  it('`config <key>` shows', () => {
    expect(binders('config defaultStartLocation')).toEqual([
      '/platform/idea/cmd/system/config/ConfigShowController',
    ]);
  });

  it('`config <key> <value>` sets', () => {
    expect(binders('config defaultStartLocation /world/lounge')).toEqual([
      '/platform/idea/cmd/system/config/ConfigSetController',
    ]);
  });

  it('three words bind nothing', () => {
    expect(binders('config a b c')).toEqual([]);
  });
});
