/**
 * ⭐ The goods yards' anvil is a smithy anvil (thing-rows D17): `hammer` and
 * `quench` work there at a heat, as at any smithy.
 *
 * It was the commons' own capability-less anvil row (the commons cannot
 * depend on a trade); the yard now places a row of its own that extends
 * smithing's anvil, keeping the commons row's words and its 200 kg — the
 * lift-gate exemplar of encumbrance.md.
 *
 * The rows are read off the YAML this pack (and smithing) ships, and the
 * anvil is built from them.
 */

import "@saxonberg/server/test-bootstrap";
import { describe, it, expect, afterEach, vi } from "vitest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import YAML from "yaml";
import Anvil from "@saxonberg/content-trade-smithing/source/thing/Anvil";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import { makeStuff } from "@saxonberg/server/mud/lib/security/__tests__/test-setup";

const here = dirname(fileURLToPath(import.meta.url));
const YARDS = join(here, "..", "..", "content", "world", "terminus", "city", "goods-yards");
const SMITHING = join(
  here, "..", "..", "..", "trade-smithing", "content", "trade", "smithing", "thing", "anvil.yaml",
);

interface Row {
  class?: string;
  extends?: string;
  data: Record<string, unknown>;
}

const read = (file: string): Row => YAML.parse(readFileSync(file, "utf-8")) as Row;

describe("the goods yards' anvil", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it("the yard places its own anvil, and it is a smithy anvil", () => {
    const yard = read(join(YARDS, "yard.yaml"));
    expect(yard.data.props).toContain("/world/terminus/city/goods-yards/thing/anvil");
    const anvil = read(join(YARDS, "thing", "anvil.yaml"));
    expect(anvil.extends).toBe("/trade/smithing/thing/anvil");
    expect(anvil.data.mass).toBe(200);
    expect(read(SMITHING).class).toBe("/trade/smithing/thing/Anvil");
  });

  it("⭐ it offers `anvil` and confers `hammer` and `quench`", () => {
    const smithy = read(SMITHING);
    const anvil = makeStuff(() => new Anvil());
    anvil.setCapabilities(smithy.data.capabilities as { kind: string }[]);
    expect(MixinApi.isTool(anvil)).toBe(true);
    // What every anvil recipe asks for beside the hammer (`striking, anvil`).
    expect(anvil.hasCapability("anvil")).toBe(true);
    const env = Anvil.commandContributions.environment ?? [];
    expect(env).toContain("trade/smithing/cmd/crafting/hammer.yaml");
    expect(env).toContain("trade/smithing/cmd/crafting/quench.yaml");
  });
});
