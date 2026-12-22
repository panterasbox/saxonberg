/**
 * Brand tests — field defaults, setter validation, and the `owner === ''`
 * independent default.
 */

import "../../../../../test-bootstrap";
import { describe, it, expect, beforeEach } from "vitest";
import Brand from "../../../idea/corpo/Brand";
import { StuffApi } from "../../../../api/stuff";
import { ShadowApi } from "../../../../api/shadow";
import { makeStuff } from "../../../../lib/security/__tests__/test-setup";

const newBrand = (): Brand => makeStuff(() => new Brand());

describe("Brand", () => {
  beforeEach(() => {
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
  });

  it("defaults to an empty, independent brand", () => {
    const b = newBrand();
    expect(b.getName()).toBe("");
    expect(b.getOwner()).toBe("");
    expect(b.isIndependent()).toBe(true);
    expect(b.getCategory()).toBe("");
    expect(b.getPositioning()).toBe("");
    expect(b.getDescriptor()).toBe("");
  });

  it("round-trips its authored fields", () => {
    const b = newBrand();
    b.setName("Volk");
    b.setOwner("veshko");
    b.setCategory("vodka");
    b.setPositioning("well-rail default");
    b.setDescriptor("industrially perfect, soulless, fine");
    expect(b.getName()).toBe("Volk");
    expect(b.getOwner()).toBe("veshko");
    expect(b.isIndependent()).toBe(false);
    expect(b.getCategory()).toBe("vodka");
    expect(b.getPositioning()).toBe("well-rail default");
    expect(b.getDescriptor()).toBe("industrially perfect, soulless, fine");
  });

  it("an empty owner marks the brand independent", () => {
    const b = newBrand();
    b.setName("Crowsfoot Gin");
    b.setOwner("");
    expect(b.isIndependent()).toBe(true);
  });

  it("name is NamedMixin's and does not guard empty; a mark has no authored key (its word is its path's leaf, paths W5)", () => {
    const b = newBrand();
    // ⭐ `name` comes from NamedMixin (the one proper-name surface), not a
    // hand-rolled accessor — NamedMixin.setName accepts any string.
    expect(() => b.setName("")).not.toThrow();
  });
});
