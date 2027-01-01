/**
 * LawCatalogue — the one reader of law as provisions (standing plan D1, N2),
 * and the law made live on the settings row (D2, D3): both parameter shapes
 * read and project; every shipped law parses; a guild's law moves nothing
 * (P29); `config` refuses a key the law sets, naming the provision; a
 * delegated dial keeps the seat's order.
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync, readdirSync } from "fs";
import { fileURLToPath } from "url";
import YAML from "yaml";
import LawCatalogue from "../idea/catalogue/LawCatalogue";
import { makeStuff, withRootContext } from "../../lib/security/__tests__/test-setup";
import { DocumentApi } from "../../api/document";
import { AppApi } from "../../api/app";
import { AppSettings } from "../../lib/config/AppSettings";
import { PersistenceManager } from "../../../backend/PersistenceManager";
import { StuffApi } from "../../api/stuff";
import { CompactApi } from "../../api/compact";
import { ExecutionContextApi } from "../../api/execution-context";
import { CommandApi } from "../../api/command";
import { Mml } from "../../api/mml";
import type { CommandContext } from "../../api/command";
import type { StoredDocument } from "../../lib/document/StoredDocument";
import ConfigSetController from "../idea/cmd/system/config/ConfigSetController";
import { TestHarnessApi } from "../../api/test-harness";
import { PackLogic } from "../idea/api/PackLogic";

const CONTENT = fileURLToPath(new URL("../../../../../content/", import.meta.url));
const LAWS = `${CONTENT}compact-law/content/law/`;

/** Every shipped law of the Compact, as the store would hold it. */
function shippedLaws(): Array<{ path: string; data: Record<string, unknown> }> {
  return (readdirSync(LAWS, { recursive: true }) as string[])
    .filter((f) => f.endsWith(".yaml"))
    .map((f) => ({
      path: `/compact/law/${f.slice(0, -".yaml".length)}`,
      data: YAML.parse(readFileSync(LAWS + f, "utf8")) as Record<string, unknown>,
    }));
}

/** A stored document as the catalogue reads it. */
function doc(path: string, data: Record<string, unknown>, kind = "law"): StoredDocument {
  return { getPath: () => path, getKind: () => kind, getData: () => data } as unknown as StoredDocument;
}

function catalogue(): LawCatalogue {
  return StuffApi.singletonSync("/platform/idea/catalogue/LawCatalogue", () => new LawCatalogue());
}

function law(articles: unknown[], extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { title: "The Test Act", instrument: "structural", status: "draft", version: "v3", enactment: {}, articles, ...extra };
}

describe("LawCatalogue.parse", () => {
  const cat = (): LawCatalogue => makeStuff(() => new LawCatalogue());

  it("⭐ every shipped law of the Compact parses — the gate a malformed typed block fails", () => {
    const laws = shippedLaws();
    expect(laws.length).toBeGreaterThan(100);
    const c = cat();
    for (const { path, data } of laws) expect(() => c.parse(data, path), path).not.toThrow();
  });

  it("⭐ both parameter shapes read: one key, and parallel keys and values", () => {
    const l = cat().parse(
      law([
        {
          id: "S",
          provisions: [
            { id: "S.1", text: "", parameter: { key: "a.one", value: 600 } },
            { id: "S.2", text: "", parameter: { key: ["b.one", "b.two"], value: [{ x: 1 }, [1, 2]] } },
          ],
        },
      ]),
      "/compact/law/test-act",
    );
    const byKey = new Map(l.getParameters().map((p) => [p.getKey(), p]));
    expect(byKey.get("a.one")?.getSetting()).toBe("600");
    expect(byKey.get("a.one")?.getCitation()).toBe("test-act/S.1");
    expect(byKey.get("a.one")?.getTitle()).toBe("The Test Act");
    expect(byKey.get("a.one")?.getVersion()).toBe("v3");
    expect(byKey.get("b.one")?.getSetting()).toBe('{"x":1}');
    expect(byKey.get("b.two")?.getSetting()).toBe("[1,2]");
    expect(byKey.get("b.two")?.getCitation()).toBe("test-act/S.2");
  });

  it("a value written with its unit holds its magnitude; a word glued to a number is its own value", () => {
    const l = cat().parse(
      law([
        {
          id: "1",
          provisions: [
            { id: "1.1", text: "", parameter: { key: ["k.kelvin", "k.deg", "k.rate", "k.days"], value: ["247 K", "55°", "1.25 %/h", "1d"] } },
          ],
        },
      ]),
      "/compact/law/nature/test-law",
    );
    expect(l.getParameters().map((p) => p.getSetting())).toEqual(["247", "55", "1.25", "1d"]);
    expect(l.getParameters()[0]?.getCitation()).toBe("test-law/1.1");
  });

  it("sets nothing that is not in force: a repealed provision, an uncodified one, a value left open, a model instrument", () => {
    const provisions = [
      { id: "1", text: "", repealed: "v1", parameter: { key: "r.one", value: 1 } },
      { id: "2", text: "", state: "uncodified — not built", parameter: { key: "u.one", value: "TBD" } },
      { id: "3", text: "", parameter: { key: "n.one", value: null } },
      { id: "4", text: "", parameter: { key: "y.one", value: 4 } },
    ];
    expect(cat().parse(law([{ id: "0", provisions }]), "/compact/law/a").getParameters().map((p) => p.getKey())).toEqual(["y.one"]);
    expect(cat().parse(law([{ id: "0", provisions }], { status: "model" }), "/compact/law/b").getParameters()).toEqual([]);
  });

  it("a delegated dial carries its seat and range", () => {
    const [p] = cat()
      .parse(law([{ id: "0", provisions: [{ id: "1", text: "", parameter: { key: "d.one", value: 0.5, range: [0.25, 1], setBy: "the Prime Minister" } }] }]), "/compact/law/d")
      .getParameters();
    expect(p?.isDelegated()).toBe(true);
    expect(p?.getSetBy()).toBe("the Prime Minister");
    expect(p?.getRange()).toEqual([0.25, 1]);
  });

  it("⭐ refuses a malformed typed block, naming its citation", () => {
    const bad = (provision: Record<string, unknown>): (() => unknown) => () =>
      cat().parse(law([{ id: "B", provisions: [{ id: "B.9", text: "", ...provision }] }]), "/compact/law/bad-act");
    expect(bad({ award: { trigger: "first-walk", chamber: "fund" } })).toThrow(/bad-act\/B\.9: award chamber/);
    expect(bad({ award: { chamber: "play" } })).toThrow(/bad-act\/B\.9: award needs a trigger/);
    expect(bad({ trope: { key: "x", roster: "r", role: "y", pays: "sometimes", amount: 1 } })).toThrow(/bad-act\/B\.9: trope pays/);
    expect(bad({ trope: { key: "x", roster: "r", role: "y", pays: "every" } })).toThrow(/bad-act\/B\.9: trope needs an amount/);
    expect(bad({ counting: { kind: "double-majority" } })).toThrow(/bad-act\/B\.9: the double majority needs a headFloor/);
    expect(bad({ counting: { kind: "lottery" } })).toThrow(/bad-act\/B\.9: counting kind/);
    expect(bad({ weight: 0 })).toThrow(/bad-act\/B\.9: weight/);
    expect(bad({ parameter: { key: ["a", "b"], value: [1] } })).toThrow(/bad-act\/B\.9: parameter keys and values/);
  });

  it("⭐ the Standing Act reads as the requirements' defaults", () => {
    const sa = shippedLaws().find((l) => l.path.endsWith("/standing-act"))!;
    const l = cat().parse(sa.data, sa.path);
    const p = new Map(l.getParameters().map((x) => [x.getKey(), x]));
    expect(p.get("labor.bucketSeconds")?.getCitation()).toBe("standing-act/S.1");
    expect(p.get("labor.bucketSeconds")?.getSetting()).toBe("600");
    expect(p.get("standing.halfLifeSeconds")?.getSetting()).toBe(String(14 * 24 * 3600));
    expect(JSON.parse(p.get("standing.bands.make")!.getSetting())).toContainEqual({ name: "familiar", min: 100 });
    expect(JSON.parse(p.get("standing.week.opens")!.getSetting())).toEqual({ day: "saturday", hour: 10, zone: "America/Los_Angeles" });
    expect(p.has("renown.qualityWeight")).toBe(false); // S.5 repealed
    expect(p.has("participation.bucketSeconds")).toBe(false);
    const awards = l.getAwards();
    expect(awards.find((a) => a.getTrigger() === "report-resolved")).toMatchObject({});
    const pay = awards.find((a) => a.getTrigger() === "report-resolved")!;
    expect([pay.getAmount(), pay.getCap(), pay.getChamber(), pay.getCitation()]).toEqual([20, 400, "make", "standing-act/B.1"]);
    expect(awards.filter((a) => a.getTrigger() === "first-walk").map((a) => [a.getPlace(), a.getAmount()])).toEqual([
      ["Dave's Bar", 2],
      ["Market Street", 3],
      ["Saxonberg", 3],
    ]);
    const merit = awards.find((a) => a.getTrigger() === "merit")!;
    expect([merit.getPledgedBy(), merit.getCeiling()]).toEqual(["/compact/executive", 2000]);
    const membership = awards.find((a) => a.getTrigger() === "first-arrival")!;
    expect([membership.getAmount(), membership.isOnce(), membership.fades()]).toEqual([10, true, false]);
    const schedule = new Map(l.getSchedule().map((e) => [e.getTrope(), e]));
    expect(schedule.get("the-word-kept")?.getCitation()).toBe("standing-act/C.3");
    expect(schedule.get("keeping-the-peace")?.getCitation()).toBe("standing-act/C.7");
    expect([schedule.get("the-broken-promise")?.isDebt(), schedule.get("the-broken-promise")?.getAmount()]).toEqual([true, 3]);
  });

  it("⭐ the Votes Act's houses cite methods the count can compute", () => {
    const va = shippedLaws().find((l) => l.path.endsWith("/votes-act"))!;
    const methods = new Map(cat().parse(va.data, va.path).getMethods().map((m) => [m.getCitation(), m]));
    expect(methods.get("votes-act/4.1")?.getKind()).toBe("double-majority");
    expect(methods.get("votes-act/4.1")?.getHeadFloor()).toBe("votes.labor.headFloor");
    expect(methods.get("votes-act/4.4")?.getKind()).toBe("standing");
    expect(methods.get("votes-act/4.5")?.getKind()).toBe("heads");
  });

  it("⭐ the Sergeant at Arms' floor-deputy seats are Offices Act S.10's (standing D42, R-G1)", () => {
    const oa = shippedLaws().find((l) => l.path.endsWith("/offices-act"))!;
    const seats = cat()
      .parse(oa.data, oa.path)
      .getParameters()
      .find((x) => x.getKey() === "legislature.floorDeputySeats")!;
    expect(seats.getCitation()).toBe("offices-act/S.10");
    const row = YAML.parse(
      readFileSync(`${CONTENT}platform/elsewhere/compact/content/legislature/organization/sergeant-at-arms.yaml`, "utf8"),
    ) as { data: { positions: Array<{ key: string; headcount: number }> } };
    expect(String(row.data.positions.find((p) => p.key === "floor-deputy")!.headcount)).toBe(seats.getSetting());
  });

  it("the Compact's root is the legislature body's laws root", () => {
    const body = YAML.parse(readFileSync(`${CONTENT}platform/elsewhere/compact/documents/legislature.body.yaml`, "utf8")) as { laws: string };
    expect(cat().getCompactRoot()).toBe(body.laws);
  });
});

describe("the law made live — projection and the config refusal", () => {
  let stored: StoredDocument[];
  let values: Record<string, string>;

  beforeEach(async () => {
    vi.restoreAllMocks();
    const pm = PersistenceManager.get();
    values = { "labor.bucketSeconds": "900", "d.dial": "0.7" };
    vi.spyOn(pm, "find").mockImplementation(async () => [{ _id: "r", values }] as never);
    vi.spyOn(pm, "save").mockResolvedValue("r" as never);
    AppSettings._resetForTesting();
    await AppSettings.warm();
    stored = [
      ...shippedLaws().map((l) => doc(l.path, l.data)),
      doc("/compact/law/test-dials", law([{ id: "S", provisions: [{ id: "S.1", text: "", parameter: { key: "d.dial", value: 0.5, setBy: "the Prime Minister" } }, { id: "S.2", text: "", parameter: { key: "d.fresh", value: 0.5, setBy: "the Prime Minister" } }, { id: "S.3", text: "", parameter: { key: ["r.dial", "w.dial"], value: [0.5, "far"], range: [[0.25, 1], ["close", "far"]], setBy: "the Prime Minister" } }] }])),
      // A guild's own law: the same key, and one of its own — neither moves anything (P29).
      doc("/guild/moderators/rules/dues", law([{ id: "1", provisions: [{ id: "1.1", text: "", parameter: { key: "labor.bucketSeconds", value: 1 } }, { id: "1.2", text: "", parameter: { key: "guild.only", value: 7 } }] }])),
    ];
    vi.spyOn(DocumentApi, "list").mockImplementation(async (prefix: string) => stored.filter((d) => d.getPath().startsWith(`${prefix}/`)));
    catalogue().forget();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    AppSettings._resetForTesting();
    catalogue().forget();
  });

  const project = () =>
    withRootContext(StuffApi.singletonSync("/platform/idea/api/pack", () => new PackLogic()), "install", () => AppApi.projectLaw());

  it("⭐ projects every parameter the Compact's law sets — a delegated dial only where the row lacks it", async () => {
    const { projected } = await project();
    expect(AppApi.setting("labor.bucketSeconds")).toBe("600");
    expect(AppApi.setting("votes.labor.headFloor")).toBe("100");
    expect(JSON.parse(AppApi.setting("standing.bands.play"))[2]).toEqual({ name: "emerging", min: 10 });
    expect(AppApi.setting("d.dial")).toBe("0.7"); // the seat's order stands
    expect(AppApi.setting("d.fresh")).toBe("0.5"); // absent, the law's default
    expect(projected).toContain("labor.bucketSeconds");
    expect(projected).not.toContain("d.dial");
  });

  it("⭐ a guild's law moves nothing (P29)", async () => {
    await project();
    expect(AppApi.setting("guild.only")).toBe("");
    expect(await AppApi.lawFor("guild.only")).toBeNull();
    expect(await AppApi.lawFor("labor.bucketSeconds")).toBe("standing-act/S.1");
  });

  it("only the law's writers project", () => {
    expect(() => AppApi.projectLaw()).toThrow(/denied/);
  });

  it("⭐ config set labor.bucketSeconds 300 is refused, citing the Standing Act, S.1 (drive 15)", async () => {
    vi.spyOn(CompactApi, "holdsOffice").mockResolvedValue(true as never);
    vi.spyOn(ExecutionContextApi, "getActingAuthor").mockReturnValue({} as never);
    const r = await AppApi.setSetting("labor.bucketSeconds", "300");
    expect(r).toEqual({
      ok: false,
      reason: "set-by-law",
      facts: { key: "labor.bucketSeconds", citation: "standing-act/S.1", title: "the Standing Act", provision: "S.1" },
    });
    expect(AppApi.setting("labor.bucketSeconds")).toBe("900");

    // The controller words it by its row — the requirements' line, exactly.
    const said: string[] = [];
    vi.spyOn(CommandApi, "wordReason").mockImplementation((async (code: string, facts: Record<string, unknown>) => {
      const root = `${CONTENT}platform/content/reasons/`;
      const rel = (readdirSync(root, { recursive: true }) as string[]).find((f) => f.endsWith(`/${code}.yaml`));
      if (!rel) return null;
      const row = YAML.parse(readFileSync(root + rel, "utf8")) as { says: string; topic: string };
      const line = row.says.replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, k: string) => String(facts[k] ?? ""));
      said.push(line);
      return { line: Mml.text(line), topic: row.topic };
    }) as never);
    const ctx = {
      commandGiver: {} as never,
      note: vi.fn(),
      refuse: async (r: { reason: string; facts: Record<string, unknown> }) => {
        await CommandApi.wordReason(r.reason, r.facts);
      },
    } as unknown as CommandContext;
    const ctrl = makeStuff(() => new ConfigSetController());
    await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute({ key: "labor.bucketSeconds", value: "300" } as never, ctx));
    expect(said).toEqual(["labor.bucketSeconds is set by law — the Standing Act, S.1. Amend the law to change it."]);
  });

  it("⭐ whoSets answers the law for a key the law sets — never the Prime Minister's config", async () => {
    await project();
    expect(await AppApi.whoSets("labor.bucketSeconds")).toBe("the law's — the Standing Act, S.1");
    expect(await AppApi.whoSets("an.open.key")).toBe("the Prime Minister's — `config`");
  });

  it("a delegated dial is the seat's to set; a key no law sets is the open namespace", async () => {
    vi.spyOn(CompactApi, "holdsOffice").mockResolvedValue(true as never);
    vi.spyOn(ExecutionContextApi, "getActingAuthor").mockReturnValue({} as never);
    expect(await AppApi.setSetting("d.dial", "0.9")).toMatchObject({ ok: true });
    expect(await AppApi.setSetting("guild.only", "8")).toMatchObject({ ok: true });
  });

  it("⭐ a delegated dial moves only inside its law's range, refused naming the ends and the provision", async () => {
    vi.spyOn(CompactApi, "holdsOffice").mockResolvedValue(true as never);
    vi.spyOn(ExecutionContextApi, "getActingAuthor").mockReturnValue({} as never);
    const facts = (key: string, low: string, high: string) => ({
      ok: false,
      reason: "law-range",
      facts: { key, low, high, citation: "test-dials/S.3", title: "the Test Act", provision: "S.3" },
    });
    expect(await AppApi.setSetting("r.dial", "2")).toEqual(facts("r.dial", "0.25", "1"));
    expect(await AppApi.setSetting("r.dial", "0.2")).toEqual(facts("r.dial", "0.25", "1"));
    expect(await AppApi.setSetting("r.dial", "lots")).toEqual(facts("r.dial", "0.25", "1"));
    expect(await AppApi.setSetting("w.dial", "3")).toEqual(facts("w.dial", "close", "far"));
    expect(AppApi.setting("r.dial")).toBe("");
    expect(await AppApi.setSetting("r.dial", "1")).toMatchObject({ ok: true });
    expect(await AppApi.setSetting("r.dial", "0.25")).toMatchObject({ ok: true });
    expect(await AppApi.setSetting("w.dial", "near")).toMatchObject({ ok: true });

    // `config` words it by its row — the owner's line, exactly.
    const said: string[] = [];
    vi.spyOn(CommandApi, "wordReason").mockImplementation((async (code: string, f: Record<string, unknown>) => {
      const root = `${CONTENT}platform/content/reasons/`;
      const rel = (readdirSync(root, { recursive: true }) as string[]).find((x) => x.endsWith(`/${code}.yaml`));
      if (!rel) return null;
      const row = YAML.parse(readFileSync(root + rel, "utf8")) as { says: string; topic: string };
      const line = row.says.replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, k: string) => String(f[k] ?? ""));
      said.push(line);
      return { line: Mml.text(line), topic: row.topic };
    }) as never);
    const ctx = {
      commandGiver: {} as never,
      note: vi.fn(),
      refuse: (r: { reason: string; facts: Record<string, unknown> }) => void CommandApi.wordReason(r.reason, r.facts),
    } as unknown as CommandContext;
    const ctrl = makeStuff(() => new ConfigSetController());
    await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute({ key: "r.dial", value: "5" } as never, ctx));
    await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute({ key: "w.dial", value: "9" } as never, ctx));
    expect(said).toEqual([
      "r.dial must be between 0.25 and 1 — the Test Act, S.3.",
      "w.dial must be between close and far — the Test Act, S.3.",
    ]);
    expect(AppApi.setting("r.dial")).toBe("0.25");
  });
});
