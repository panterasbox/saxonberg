/**
 * ⭐ The lounge's two neon signs read EXACTLY as before over the shipped
 * marks, now that a firm's marks live under the firm (paths W5, drive 21):
 * `brand: volk` names `/corpo/veshko/brands/volk` by its word, and the look
 * ends in the same "a product of" line. A content test, beside its content.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync, readdirSync } from "fs";
import { fileURLToPath } from "url";
import { parse } from "yaml";
import CorpoCatalogue from "../../../platform/idea/catalogue/CorpoCatalogue";
import Corpo from "../../../platform/idea/corpo/Corpo";
import Brand from "../../../platform/idea/corpo/Brand";
import { BrandedMixin } from "../../../lib/corpo/Branded";
import Good from "../../../lib/stuff/Good";
import { Stuff } from "../../../lib/stuff/Stuff";
import { StuffApi } from "../../../api/stuff";
import { ShadowApi } from "../../../api/shadow";
import { Template } from "../../../lib/stuff/Template";
import { makeStuff, makeStuffAtPath } from "../../../lib/security/__tests__/test-setup";

class BrandedBottle extends BrandedMixin(Good) {}

type Loose = Record<string, unknown>;

function bottle(brand: string, long: string): BrandedBottle {
  return makeStuff(() => {
    const b = new BrandedBottle();
    b.setShortDescription("a sign");
    b.setLongDescription(long);
    b.setBrandKey(brand);
    return b;
  });
}

/* ── the lounge's two signs, over the SHIPPED marks (paths W5, drive 21) ── */

const CONTENT = fileURLToPath(new URL("../../../../../../content/", import.meta.url));
const FIRMS = ["aevex", "goodkin", "hollis", "veshko", "vionne"] as const;

/** Every firm's mark as the store holds it — at `/corpo/<firm>/brands/<mark>`. */
function shippedMarks(): Loose[] {
  return FIRMS.flatMap((k) => {
    const dir = `${CONTENT}corpo-${k}/content/corpo/${k}/brands/`;
    return readdirSync(dir)
      .filter((f) => f.endsWith(".yaml"))
      .map((f) => {
        const row = parse(readFileSync(`${dir}${f}`, "utf8")) as { class: string; data: Loose };
        return { path: `/corpo/${k}/brands/${f.replace(/\.yaml$/, "")}`, class: row.class, data: row.data };
      });
  });
}

function shippedCorpos(): Loose[] {
  return FIRMS.map((k) =>
    (parse(readFileSync(`${CONTENT}corpo-${k}/content/stuff/idea/corpo/Corpo/${k}.yaml`, "utf8")) as { data: Loose }).data,
  );
}

describe("⭐ the lounge's signs read exactly as before, their marks under their firms (paths W5)", () => {
  beforeEach(async () => {
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
    vi.spyOn(Template, "findDescendants").mockImplementation(async (basePath: string) =>
      (basePath === Corpo.TEMPLATE_PATH_PREFIX
        ? shippedCorpos().map((d) => ({ path: `${basePath}${String(d.key)}`, data: d }))
        : []) as unknown as Template[],
    );
    vi.spyOn(Template, "findByClass").mockImplementation(async (classPath: string) =>
      (classPath === Brand.CLASS_PATH ? shippedMarks() : []) as unknown as Template[],
    );
    const cat = makeStuffAtPath(() => new CorpoCatalogue(), "/platform/idea/catalogue/CorpoCatalogue");
    await cat.onCreate();
  });
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ["neon-veshko", "/corpo/veshko/brands/volk", "Volk — a product of Veshko."],
    ["neon-aevex", "/corpo/aevex/brands/aevex-zero", "aevex zero — a product of Aevex."],
  ])("%s: its `brand:` word names %s, and its look ends in the same mark line", (file, path, line) => {
    const sign = parse(
      readFileSync(`${CONTENT}panterasbox-lounge/content/world/lounge/thing/neon-sign/${file}.yaml`, "utf8"),
    ) as { data: { brand: string; longDescription: string } };
    const b = bottle(sign.data.brand, sign.data.longDescription);
    expect(b.getBrand()?.path).toBe(path);
    const viewer = makeStuff(() => new Good()) as unknown as Stuff;
    expect(b.getMarkupLong(viewer)).toBe(`${sign.data.longDescription}\n\n${line}`);
  });
});
