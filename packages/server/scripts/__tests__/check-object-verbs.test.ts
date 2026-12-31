/**
 * `lint:object-verbs` seen to FAIL: a static whose subject is a world object
 * IS found on any Api, whatever the Api, and only a line with its mandate and
 * reason keeps one. Asserts the invariant, never today's count.
 */

import { describe, expect, it } from "vitest";
import { parseAllowlist, scanSource } from "../check-object-verbs";

const api = (name: string, body: string, head = ""): string =>
  `import type { Stuff } from '../lib/stuff/Stuff';\n${head}\nexport class ${name} { ${body} }`;
const found = (src: string, exempt?: Map<string, string>) => scanSource("api/x.ts", src, exempt).map((c) => `${c.api}.${c.method}`);

describe("check-object-verbs", () => {
  it("⭐ finds an object verb on an Api that used to be exempt whole", () => {
    expect(found(api("CombatApi", "static strike(who: Stuff) {}"))).toEqual(["CombatApi.strike"]);
  });

  it("a line exempts its own method and no other", () => {
    const src = api("CombatApi", "static strike(who: Stuff) {} static parry(who: Stuff) {}");
    const { exempt } = parseAllowlist("b | CombatApi.strike | the fight as a session");
    expect(found(src, exempt)).toEqual(["CombatApi.parry"]);
  });

  it("a line says its mandate and its reason, or it is malformed", () => {
    for (const bad of ["CombatApi.strike", "b | CombatApi.strike |", "e | CombatApi.strike | because of this", "b | CombatApi | the whole Api"]) {
      expect(parseAllowlist(bad).malformed, bad).toHaveLength(1);
    }
  });

  it.each([
    ["a function in a static field", "static pour = (vessel: Stuff) => 1;", ""],
    ["a subject under a local name", "static pour(vessel: Vessel) {}", "type Vessel = Stuff & { liters: number };"],
    ["a destructured one", "static pour({ vessel }: { vessel: Stuff }) {}", ""],
  ])("%s is found", (_n, body, head) => {
    expect(found(api("PourApi", body, head))).toEqual(["PourApi.pour"]);
  });

  it("a local record that holds a Stuff is a request, not a subject", () => {
    expect(found(api("PourApi", "static pour(matter: Matter) {}", "type Matter = { off: Stuff; liters: number };"))).toEqual([]);
  });
});
