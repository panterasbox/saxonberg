import "../../src/test-bootstrap";
import { describe, expect, it } from "vitest";
import { LAZY_PLACES_CEILING, NO_PLACE_STOOD, PLACES_STOOD, blind, judge, live, loreOf, scanFile } from "../check-lazy-places";

const at = (body: string, file = "x.ts"): string[] => scanFile(file, body).map((s) => s.at);

describe("lint:lazy-places — what it catches", () => {
  it("⭐⭐⭐ the defect it was written for: an author's ways load their far sides as the room is made", () => {
    const eager = `
      export function ExitableMixin(Base) {
        return class ExitableMixin extends Base {
          static fieldMeta = { exits: { instruction: true } };
          /** Exits hold their destination lazily. */
          async applyExits(map) {
            for (const [dir, spec] of Object.entries(map)) await this._applyExitSpec(dir, spec);
          }
          private async _applyExitSpec(dir, spec) {
            const far = await StuffApi.singleton(spec.destination);
            await this.addExit(new Exit({ dir, far }));
          }
        };
      }`;
    expect(at(eager)).toEqual(["ExitableMixin.applyExits"]);
  });

  it("⭐ a thing that brings a room, a console that brings its stops, a person who brings a workplace", () => {
    expect(at("class Lamp extends Good { async onCreate() { await StuffApi.singleton(this.hall); } }")).toEqual(["Lamp.onCreate"]);
    expect(
      at(`class Console extends Good {
        async onCreate() { await this.arm(); }
        async arm() { await Promise.all([...this.routes].map((r) => NavigationApi.standInPlace(r.ref))); }
      }`),
    ).toEqual(["Console.onCreate"]);
    expect(
      at(`async function open(path) { void StuffApi.singleton(path).then(() => undefined); }
      class Clerk extends Cast {
        static fieldMeta = { worksAt: { persistent: true } };
        set worksAt(v) { open(v); }
        setWorksAt(v) { this.worksAt = v; open(v); }
      }`),
    ).toEqual(["Clerk.worksAt", "Clerk.setWorksAt"]);
  });

  it("an act, a beat and a closure kept for later are not a birth", () => {
    expect(
      at(`class Bell extends Good {
        static fieldMeta = { tone: { persistent: true } };
        constructor() { super(() => StuffApi.singleton("/test/a/place/b")); }
        async ring() { await StuffApi.singleton(this.far); }
        setSwinging(by, on) { return StuffApi.singleton(by); }
        setTone(v) { this.tone = v; }
      }`),
    ).toEqual([]);
  });

  it("a zone, a warren and a logic bring places: that is their work", () => {
    const body = "{ async onCreate() { await StuffApi.singleton(this.hall); } }";
    expect(at(`class Inn extends RoomWarren ${body}`)).toEqual([]);
    expect(at(`class Ward extends SingletonMixin(SpatialZone) ${body}`)).toEqual([]);
    expect(at(`class DoorLogic extends ApiLogic ${body}`, "packages/server/src/mud/platform/idea/api/DoorLogic.ts")).toEqual([]);
    // A room OF a warren is a room like any other.
    expect(at(`class Den extends WarrenMemberMixin(Location) ${body}`)).toEqual(["Den.onCreate"]);
  });

  it("⭐ a constant that says it is an Idea is no place; a local of the same name is not that constant", () => {
    const lore = loreOf(['const GRID_PATH = "/system/energy/idea/GridCatalogue";', 'const path = "/platform/idea/x";']);
    const scan = (arg: string): number => scanFile("x.ts", `class A extends Good { async onCreate() { await StuffApi.singleton(${arg}); } }`, lore).length;
    expect([scan("GRID_PATH"), scan('"/platform/idea/registry/X"'), scan("path"), scan('"/test/a/place/b"')]).toEqual([0, 0, 1, 1]);
  });
});

describe("lint:lazy-places — the tree", () => {
  const read = live();

  it("reads the kernel and the packs, and says so when it reads nothing", () => {
    expect(blind(read)).toBeNull();
    expect(blind({ files: 0, packFiles: 0, calls: 0, sites: [] })).not.toBeNull();
    expect(blind({ ...read, packFiles: 0 })).not.toBeNull();
    expect(blind({ ...read, sites: [] })).not.toBeNull();
  });

  it("⭐ every site is listed, every line has its site, and each says something", () => {
    expect(judge(read.sites)).toMatchObject({ added: [], gone: [], twice: [] });
    for (const why of [...Object.values(NO_PLACE_STOOD), ...Object.values(PLACES_STOOD)]) expect(why.length).toBeGreaterThan(30);
  });

  it("a site nobody listed is refused, and so is a line whose site is gone", () => {
    const planted = scanFile("x.ts", "class Lamp extends Good { async onCreate() { await StuffApi.singleton(this.hall); } }");
    expect(judge([...read.sites, ...planted]).added.map((s) => s.at)).toEqual(["Lamp.onCreate"]);
    expect(judge(read.sites, { ...NO_PLACE_STOOD, "Gone.onCreate": "x" }).gone).toEqual(["Gone.onCreate"]);
  });

  it("the ceiling falls and never rises: 3 when the gate landed", () => {
    expect(LAZY_PLACES_CEILING).toBeLessThanOrEqual(3);
    expect(Object.keys(PLACES_STOOD)).toHaveLength(LAZY_PLACES_CEILING);
  });
});
