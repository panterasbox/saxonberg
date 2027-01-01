/**
 * `lint:boundary-roles` rule 4 seen to FAIL: each way a holder can leave its
 * role unsaid is FOUND, and the same class saying it is not (sweep-2 review,
 * #378: twelve of them were built saying nothing, and every one took a verb
 * out of every circle).
 */
import { describe, expect, it } from "vitest";
import { undeclaredHolders } from "../check-boundary-roles";

const KERNEL = "/r/packages/server/src/mud/platform/idea";
const PACK = "/r/packages/content/water/source/idea";
const names = (file: string, src: string): string[] => undeclaredHolders([{ file, src }]).map((h) => h.cls);
const ROLE = `  static boundaryRole: BoundaryRole = 'commons';\n`;

describe("a holder that does not say what it is", () => {
  it.each(["catalogue", "registry", "source", "standings"])("FINDS one in the kernel's %s folder, whatever it is called", (folder) => {
    const file = `${KERNEL}/${folder}/Thing.ts`;
    expect(names(file, `export default class Thing extends Idea {\n}`)).toEqual(["Thing"]);
    expect(names(file, `export default class Thing extends Idea {\n${ROLE}}`)).toEqual([]);
  });

  it("FINDS a pack's by its name", () => {
    expect(names(`${PACK}/FisheryRegistry.ts`, `export default class FisheryRegistry extends Idea {\n}`)).toEqual(["FisheryRegistry"]);
  });

  it("FINDS a pack's by what it is made of, under any name", () => {
    expect(names(`${PACK}/Harbor.ts`, `export default class Harbor extends SingletonMixin(RegistrarMixin(Idea)) {\n}`)).toEqual(["Harbor"]);
    expect(names(`${PACK}/Dyes.ts`, `export default class Dyes extends DocumentCatalogue<Dye> {\n}`)).toEqual(["Dyes"]);
  });

  it("FINDS one whose head runs over lines, and one exported by name", () => {
    expect(names(`${PACK}/WaterLedger.ts`, `export default class WaterLedger extends SingletonMixin(\n  RegistrarMixin(Idea),\n) {\n}`)).toEqual(["WaterLedger"]);
    expect(names(`${PACK}/BoreRegistry.ts`, `export class BoreRegistry extends Idea {\n}\nexport default BoreRegistry;`)).toEqual(["BoreRegistry"]);
  });

  it("does not take a comment, or another class in the file, for the answer", () => {
    const file = `${KERNEL}/registry/CardRegistry.ts`;
    expect(names(file, `export default class CardRegistry extends Idea {\n  // static boundaryRole: BoundaryRole = 'place';\n}`)).toEqual(["CardRegistry"]);
    expect(names(file, `export class Helper {\n${ROLE}}\nexport default class CardRegistry extends Idea {\n}`)).toEqual(["CardRegistry"]);
    expect(names(file, `export default class CardRegistry extends Idea {\n}\nclass Helper {\n${ROLE}}`)).toEqual(["CardRegistry"]);
  });

  it("takes 'place' said aloud, in either quote", () => {
    const file = `${KERNEL}/standings/LedgerStandings.ts`;
    expect(names(file, `export default class LedgerStandings extends Idea {\n  static boundaryRole: BoundaryRole = "place";\n}`)).toEqual([]);
  });

  it("leaves everything else alone", () => {
    expect(names(`${KERNEL}/Spell.ts`, `export default class Spell extends Idea {\n}`)).toEqual([]);
    expect(names(`${KERNEL}/cmd/shell/LedgerSource.ts`, `export default class LedgerSource extends Idea {\n}`)).toEqual([]);
    expect(names(`${KERNEL}/api/PowerLedger.ts`, `export default class PowerLedger extends Idea {\n}`)).toEqual([]);
    expect(names("/r/packages/content/transport/source/thing/HarborLedger.ts", `export default class HarborLedger extends Good {\n}`)).toEqual([]);
  });
});
