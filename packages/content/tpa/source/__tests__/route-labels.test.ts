/**
 * ⭐ Every shipped route says what its stop is called, and says what the stop
 * calls itself. A board reads no far terminal for a name (lazy places), so the
 * name is written twice, and this is where the two are read side by side.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { parse } from "yaml";
import { packFiles } from "@saxonberg/server/pack-roots";

interface Gate {
  boardLabel?: string;
  routes?: { to?: string; warren?: string; label?: string }[];
}

const gates = new Map<string, Gate>();
for (const { file, address, tree } of packFiles()) {
  if (tree !== "content") continue;
  const text = readFileSync(file, "utf8");
  if (/^ {2}(?:routes|boardLabel):/m.test(text)) gates.set(address, ((parse(text) as { data?: Gate }).data ?? {}) as Gate);
}

describe("the shipped routes", () => {
  it("each names its stop, by the stop's own name where it has one", () => {
    const routes = [...gates].flatMap(([gate, data]) => (Array.isArray(data.routes) ? data.routes : []).map((r) => ({ gate, ...r })));
    expect(routes.length).toBeGreaterThan(10);
    for (const { gate, to, label } of routes) {
      expect(label, `${gate} → ${to}`).toBeTruthy();
      const own = gates.get(to ?? "")?.boardLabel;
      if (own !== undefined) expect(label, `${gate} → ${to}`).toBe(own);
    }
  });
});
