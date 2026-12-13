/**
 * ⭐ **The guild's ticket, as shipped** (alpha-places W11): the Moderators'
 * Guild's `member` seat names the Teleport Authority in `issuedBy`, and the
 * Authority holds the guild's agency — lounge → Saxonberg, `to: { seat:
 * member }` — beside Dave's Bar's (lounge → Market Street, to its runners'
 * list). Both read through the runtime value class, so a document the
 * engine would refuse fails here.
 *
 * ⚠ The W11 risk, asserted FIRST: an agency issues only FREE tickets. Both
 * agencies' hops must price at zero for a person's place — the route's fee
 * (the lounge terminal's row), the stop's arrival surcharge (each console's
 * row, down its `extends:` chain) and the climb (no zone of the three places
 * authors an elevation, so the lift costs no τ). A non-zero hop is the market
 * run's money question, not something to work around here.
 */

import "@saxonberg/server/test-bootstrap";
import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync, readdirSync, statSync } from "fs";
import { join } from "path";
import { fileURLToPath } from "url";
import { parse as parseYaml } from "yaml";
import { Position } from "@saxonberg/server/mud/lib/employment/Position";
import Good from "@saxonberg/server/mud/lib/stuff/Good";
import Place from "@saxonberg/server/mud/lib/stuff/Place";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { ContainmentApi } from "@saxonberg/server/mud/api/containment";
import { makeStuffAtPath } from "@saxonberg/server/mud/lib/security/__tests__/test-setup";
import { FastTravelMixin } from "@saxonberg/content-tpa/src/lib/FastTravel";
import { AgencyGrant } from "@saxonberg/content-tpa/src/lib/AgencyGrant";
import { TpaPaths } from "@saxonberg/content-tpa/src/lib/paths";

const contentRoot = fileURLToPath(new URL("../../../", import.meta.url));
const yamlAt = (rel: string): Record<string, unknown> =>
  parseYaml(readFileSync(join(contentRoot, rel), "utf8")) as Record<string, unknown>;

/** Where each pack's rows live, by root — enough to walk an `extends:` chain. */
const PACK_OF: Array<[string, string]> = [
  ["/world/eternal-city", "eternal-city"],
  ["/world/saxonberg", "saxonberg"],
  ["/world/lounge", "saxonberg-lounge"],
  ["/system/tpa", "tpa"],
];
const rowAt = (path: string): Record<string, unknown> => {
  const [, pack] = PACK_OF.find(([root]) => path.startsWith(`${root}/`))!;
  return yamlAt(`${pack}/content${path}.yaml`);
};
/** A row's data with its parents' under it — the `extends:` read. */
const dataOf = (path: string): Record<string, unknown> => {
  const row = rowAt(path);
  const own = (row.data ?? {}) as Record<string, unknown>;
  return typeof row.extends === "string" ? { ...dataOf(row.extends), ...own } : own;
};

const LOUNGE = "/world/lounge/thing/terminal";
const SAXONBERG = "/world/saxonberg/thing/console";
const MARKET_STREET = "/world/eternal-city/thing/tpa-console";
const GUILD = "/world/saxonberg/guild-hall/idea/the-moderators-guild";
const BAR = "/world/lounge/idea/business";

class Node extends FastTravelMixin(Good) {
  static _mixinName = "GuildAgencyNode";
}

describe("⚠ the W11 risk — both agencies' hops are free", () => {
  beforeEach(() => StuffApi.clearAll());

  it("no zone of the three places authors an elevation (so the lift costs nothing)", () => {
    const yamls = (dir: string): string[] =>
      readdirSync(dir).flatMap((e) => {
        const full = join(dir, e);
        return statSync(full).isDirectory() ? yamls(full) : e.endsWith(".yaml") ? [full] : [];
      });
    for (const pack of ["saxonberg", "saxonberg-lounge", "eternal-city"]) {
      for (const file of yamls(join(contentRoot, pack, "content", "world"))) {
        expect(readFileSync(file, "utf8"), file).not.toMatch(/^\s*elevation\w*:/m);
      }
    }
  });

  it("priceRide(...).places[0].total === 0 for lounge → Saxonberg and lounge → Market Street", async () => {
    const here = makeStuffAtPath(() => new Place(), "/test/agency/lounge-room");
    const lounge = makeStuffAtPath(() => new Node(), LOUNGE);
    lounge.applyRoutes(dataOf(LOUNGE).routes as never);
    ContainmentApi.move(lounge, here);
    for (const stop of [SAXONBERG, MARKET_STREET]) {
      const room = makeStuffAtPath(() => new Place(), `/test/agency/room${stop}`);
      const node = makeStuffAtPath(() => new Node(), stop);
      node.setDirectionality("both");
      const surcharge = dataOf(stop).surcharge;
      if (surcharge !== undefined) node.setSurcharge(Number(surcharge));
      ContainmentApi.move(node, room);
    }
    const rider = makeStuffAtPath(() => new Place(), "/test/agency/rider");
    for (const stop of [SAXONBERG, MARKET_STREET]) {
      expect(lounge.hasRoute(stop), stop).toBe(true);
      const price = await lounge.priceRide(rider, stop, false);
      expect(price.places[0]!.total, stop).toBe(0);
    }
  });
});

describe("the agencies, as shipped", () => {
  it("the guild's member seat names the Authority in issuedBy", () => {
    const row = yamlAt("saxonberg/content/world/saxonberg/guild-hall/idea/the-moderators-guild.yaml");
    const [member] = ((row.data as { positions: Record<string, unknown>[] }).positions).map((p) => Position.fromData(p));
    expect(member!.key).toBe("member");
    expect(member!.issuedBy).toEqual([TpaPaths.authority]);
  });

  it("the guild's agency: lounge → Saxonberg, to the member seat", () => {
    const path = `${TpaPaths.agencies}${GUILD}`;
    const grant = new AgencyGrant(path, yamlAt(`saxonberg/content${path}.yaml`));
    expect([grant.from, grant.stops, grant.seat, grant.list]).toEqual([LOUNGE, [SAXONBERG], "member", null]);
  });

  it("Dave's Bar's agency: lounge → Market Street, to its runners' list", () => {
    const path = `${TpaPaths.agencies}${BAR}`;
    const grant = new AgencyGrant(path, yamlAt(`saxonberg-lounge/content${path}.yaml`));
    expect([grant.from, grant.stops, grant.seat, grant.list]).toEqual([
      LOUNGE,
      [MARKET_STREET],
      null,
      "/world/lounge/idea/business/records/runners",
    ]);
  });
});
