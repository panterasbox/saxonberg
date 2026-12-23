/**
 * `lint:stuff-surface` seen to FAIL on the shape the species build shipped
 * (#358: `Stuff.rungFor`, answering null on every chair and coin), and to
 * pass what is not author surface on every host.
 */

import { describe, expect, it } from "vitest";
import { collectLiveFindings, scanStuffSurface, STUFF_SURFACE_CEILING } from "../check-stuff-surface";

const names = (src: string): string[] => scanStuffSurface(src).map((f) => f.member);

describe("the classifier", () => {
  it("FINDS a public method on Stuff (rungFor's shape), with or without the modifier", () => {
    const src = `export abstract class Stuff {
      public rungFor(viewer: Stuff): string | null { return null; }
      describe(): string { return ''; }
    }`;
    expect(names(src)).toEqual(["rungFor", "describe"]);
  });

  it("passes a @hook, a static, private/protected/# members, accessors and overload signatures", () => {
    const src = `export abstract class Stuff {
      /** @hook — the framework calls it on every host. */
      public onDestruct(): void {}
      public static of(): void {}
      private helper(): void {}
      protected prepare(): void {}
      #hard(): void {}
      get name(): string { return ''; }
      public over(a: string): void;
      /** @hook */ public over(a: string): void {}
    }`;
    expect(names(src)).toEqual([]);
  });

  it("reads the class Stuff only", () => {
    expect(names(`export class Thing { public x(): void {} }`)).toEqual([]);
  });
});

describe("⭐ the live tree", () => {
  it("holds at or below the ceiling, which is above zero", () => {
    expect(collectLiveFindings().length).toBeLessThanOrEqual(STUFF_SURFACE_CEILING);
    expect(STUFF_SURFACE_CEILING).toBeGreaterThan(0);
  });
});
