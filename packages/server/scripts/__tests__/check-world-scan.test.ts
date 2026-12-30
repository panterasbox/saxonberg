/**
 * `lint:world-scan`'s pin on who may sweep a whole mixin's population: the
 * reader finds every admitted caller, whatever policy names it, and the real
 * list is still where the gate looks. Asserts the invariant, never the number.
 */

import { readFileSync } from "fs";
import { describe, expect, it } from "vitest";
import { REGISTRY_WIDE_READERS_CEILING, registryWideReaders } from "../check-world-scan";

const LIST = `
const RegistryWideReaders = SecurityPolicies.AnyOf(
  // SecurityPolicies.FromTemplate('/a/comment'),
  SecurityPolicies.FromTemplateMethod(
    '/platform/idea/api/tracked',
    'rebuild',
  ),
  SecurityPolicies.FromTemplate('/platform/idea/api/mql'),
  SecurityPolicies.FromModule('/platform/idea/api/FooLogic#FooLogic'),
);
const Others = SecurityPolicies.FromTemplate('/x');
`;

describe("check-world-scan — the pinned readers", () => {
  it("counts each admitted caller once, and nothing outside the list", () => {
    expect(registryWideReaders(LIST)).toEqual([
      "'/platform/idea/api/tracked', 'rebuild'",
      "'/platform/idea/api/mql'",
      "'/platform/idea/api/FooLogic#FooLogic'",
    ]);
  });

  it("finds the shipped list, at or below its pin", () => {
    const shipped = registryWideReaders(readFileSync(new URL("../../src/mud/api/stuff.ts", import.meta.url), "utf8"));
    expect(shipped.length).toBeGreaterThan(0);
    expect(shipped.length).toBeLessThanOrEqual(REGISTRY_WIDE_READERS_CEILING);
  });
});
