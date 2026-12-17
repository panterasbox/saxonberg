/**
 * The three money refusals the owner worded at money-sweep review
 * (2026-12-16): each is said by its reason ROW, never a controller string.
 * The codes are asserted where they are raised (credit.test,
 * indemnity.shut.test, house-authority.test); this reads the shipped rows
 * and checks each says the approved line, verbatim.
 */

import "../../../../test-bootstrap";
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "fs";
import { fileURLToPath } from "url";
import { parse as parseYaml } from "yaml";
import { Mml } from "../../../api/mml";
import ReasonCatalogue from "../../../platform/idea/catalogue/ReasonCatalogue";
import { makeStuff } from "../../security/__tests__/test-setup";

const REASONS = fileURLToPath(new URL("../../../../../../content/platform/content/reasons/", import.meta.url));

function says(code: string, facts: Record<string, unknown>): string {
  const rel = (readdirSync(REASONS, { recursive: true }) as string[]).find((r) => r.endsWith(`/${code}.yaml`));
  if (!rel) throw new Error(`no row for ${code}`);
  const data = parseYaml(readFileSync(`${REASONS}${rel}`, "utf8")) as Record<string, unknown>;
  const row = makeStuff(() => new ReasonCatalogue()).parse(data, `/platform/reasons/${rel.slice(0, -5)}`);
  return Mml.flatten(String(row.say(facts)));
}

describe("the shut doors and the refused house card, worded by their rows", () => {
  it("the reserve's window shut: the lending bank refuses by name", () => {
    expect(says("window-shut", { bank: "Goodkin" })).toBe(
      "Goodkin refuses: the reserve's window is shut, and it finances no stock against it.",
    );
    expect(says("window-shut", { bank: "Hollis & Daughters" })).toMatch(/^Hollis & Daughters refuses:/);
  });

  it("the tariff indemnity shut", () => {
    expect(says("cover-shut", {})).toBe("The house pays no cover just now.");
  });

  it("a refused house card", () => {
    expect(says("house-card-declined", {})).toBe("That card doesn't draw on an account you can spend from.");
  });
});
