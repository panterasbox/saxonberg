/**
 * ProviderCatalogue — which outside sites a person may link an account
 * from, as rows (account links, standing plan D32): every shipped
 * `provider` document parses; GitLab is a row with a whole generic-OAuth
 * configuration and no code; the sign-in sites carry no `oauth` block; a
 * malformed row is refused naming what is wrong.
 */

import "../../../test-bootstrap";
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "fs";
import { fileURLToPath } from "url";
import YAML from "yaml";
import ProviderCatalogue from "../idea/catalogue/ProviderCatalogue";
import { makeStuff } from "../../lib/security/__tests__/test-setup";

const PROVIDERS = fileURLToPath(
  new URL("../../../../../content/platform/content/platform/providers/", import.meta.url),
);

function shipped(): Array<{ path: string; data: Record<string, unknown> }> {
  return readdirSync(PROVIDERS)
    .filter((f) => f.endsWith(".yaml"))
    .map((f) => ({
      path: `/platform/providers/${f.slice(0, -".yaml".length)}`,
      data: YAML.parse(readFileSync(PROVIDERS + f, "utf8")) as Record<string, unknown>,
    }));
}

describe("ProviderCatalogue", () => {
  const catalogue = makeStuff(() => new ProviderCatalogue());

  it("every shipped provider row parses — the five the account page and the sign-in name", () => {
    const rows = shipped().map(({ path, data }) => catalogue.parse(data, path));
    expect(rows.map((r) => r.getKey()).sort()).toEqual(["gitlab", "google", "kick", "twitch", "youtube"]);
    const by = Object.fromEntries(rows.map((r) => [r.getKey(), r]));
    expect(by.google!.isFor("login")).toBe(true);
    expect(by.twitch!.getPurposes()).toEqual(["login", "broadcast"]);
    expect(by.youtube!.isFor("login")).toBe(false);
    expect(by.youtube!.isFor("broadcast")).toBe(true);
    // The bespoke and step-up sites carry no generic configuration.
    for (const k of ["google", "twitch", "kick", "youtube"]) expect(by[k]!.getOAuth()).toBeNull();
  });

  it("⭐ GitLab is a row and no code: contribution only, with the whole generic OAuth", () => {
    const gitlab = shipped().find((r) => r.path.endsWith("/gitlab"))!;
    const row = catalogue.parse(gitlab.data, gitlab.path);
    expect(row.getName()).toBe("GitLab");
    expect(row.getPurposes()).toEqual(["contribution"]);
    const oauth = row.getOAuth()!;
    expect(oauth.userinfo).toBe("https://gitlab.com/api/v4/user");
    expect(oauth.scope).toEqual(["read_user"]);
    expect(oauth.id).toBe("id");
    expect(oauth.handle).toBe("username");
    expect(oauth.emails).toEqual({
      url: "https://gitlab.com/api/v4/user/emails",
      field: "email",
      verifiedBy: "confirmed_at",
    });
  });

  it("refuses a row with no name, no purposes, or a half-made oauth block", () => {
    expect(() => catalogue.parse({ purposes: ["login"] }, "/platform/providers/x")).toThrow(/name/);
    expect(() => catalogue.parse({ name: "X", purposes: [] }, "/platform/providers/x")).toThrow(/purposes/);
    expect(() =>
      catalogue.parse(
        { name: "X", purposes: ["presence"], oauth: { authorize: "a", token: "t", scope: ["s"], id: "id", handle: "h" } },
        "/platform/providers/x",
      ),
    ).toThrow(/userinfo/);
    // An open purpose word nothing reads yet is carried, not refused.
    expect(catalogue.parse({ name: "X", purposes: ["presence"] }, "/platform/providers/x").getPurposes()).toEqual([
      "presence",
    ]);
  });
});
