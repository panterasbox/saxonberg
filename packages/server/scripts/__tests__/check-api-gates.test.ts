/**
 * `lint:api-gates` seen to FAIL on the shape that shipped three times
 * (#346, #353): a public static on an Api with no stated gate — and to pass
 * a gated one, a test seam, a private static and a class-form default.
 */

import { describe, expect, it } from "vitest";
import { collectLiveFindings, scanApiGates, UNGATED_API_STATICS_CEILING } from "../check-api-gates";

const members = (src: string): string[] => scanApiGates(src, "api/x.ts").map((f) => `${f.api}.${f.member}`);

describe("the classifier", () => {
  it("FINDS an ungated public static (AccessTokenApi.issue's shape) — @internal does not hide it", () => {
    const src = `export class TokenApi {
      public static issue(scope: string): string { return scope; }
      /** @internal */
      public static retire(): void {}
    }`;
    expect(members(src)).toEqual(["TokenApi.issue", "TokenApi.retire"]);
  });

  it("passes a stated gate, a @TestOnly, a `_` seam, a private static and an overload signature", () => {
    const src = `export class FooApi {
      @CallSecurity(SecurityPolicies.Public)
      public static read(): number { return 1; }
      @TestOnly('foo') public static advance(): void {}
      public static _resetForTesting(): void {}
      private static helper(): void {}
      static #hard(): void {}
      public static over(a: string): void;
      @CallSecurity(FromModule('/x')) public static over(a: string): void {}
    }`;
    expect(members(src)).toEqual([]);
  });

  it("a class-form @CallSecurity is every static's gate; a non-Api class and a bootstrap Api are not read", () => {
    expect(members(`@CallSecurity(ApiOnly) export class PersistApi { public static save(): void {} }`)).toEqual([]);
    expect(members(`export class Helper { public static x(): void {} }`)).toEqual([]);
    expect(members(`export class SecurityApi { public static x(): void {} }`)).toEqual([]);
  });
});

describe("⭐ the live tree", () => {
  it("holds at or below the ceiling, which is above zero until the sweep", () => {
    expect(collectLiveFindings().length).toBeLessThanOrEqual(UNGATED_API_STATICS_CEILING);
    expect(UNGATED_API_STATICS_CEILING).toBeGreaterThan(0);
  });
});
