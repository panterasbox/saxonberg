/**
 * One home (paths W0, D1). A person's home is read off their identity —
 * `ParcelApi.homePathFor` is the one place `/home/<key>` is built, and
 * `WorkspaceMixin.getHomePath()` is how an author asks for its own (moved
 * off `Avatar` in the paths review: a home is the author's branch). Homes are
 * players' only: an NPC, a guest and a thing have none. `$HOME` and the
 * workspace's home follow it unless `workspace.home` is set.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, afterEach } from "vitest";
import Avatar from "../../../platform/agent/PrimaryAvatar";
import { ParcelApi } from "../../../api/parcel";
import { ShellApi } from "../../../api/shell";
import { StuffApi } from "../../../api/stuff";
import { makeStuffAtPath } from "../../security/__tests__/test-setup";

afterEach(() => StuffApi.clearAll());

function player(playerId: string): Avatar {
  const av = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${playerId}`);
  av.setPlayerId(playerId);
  return av;
}

describe("ParcelApi.homePathFor", () => {
  it("a player's identity owns /home/<their key>", () => {
    expect(ParcelApi.homePathFor("/platform/agent/Avatar/oTz4c1")).toBe("/home/oTz4c1");
  });

  it("is the inverse of the self-home rule", () => {
    const home = ParcelApi.homePathFor("/platform/agent/Avatar/oTz4c1");
    expect(ParcelApi.selfHomeOwnerOf(`${home}/scripts/x`)).toEqual({ kind: "player", templatePath: home });
  });

  it("anything else has no home — an NPC, a nested path, the namespace itself, nothing", () => {
    expect(ParcelApi.homePathFor("/platform/agent/Extra/bartender")).toBeNull();
    expect(ParcelApi.homePathFor("/test/agent/dave")).toBeNull();
    expect(ParcelApi.homePathFor("/platform/agent/Avatar/a/b")).toBeNull();
    expect(ParcelApi.homePathFor("/platform/agent/Avatar/")).toBeNull();
    expect(ParcelApi.homePathFor(null)).toBeNull();
  });

  it("⭐ a guest identity has no home (owner, paths review) — so no pen under /home/guest-*", () => {
    expect(ParcelApi.homePathFor("/platform/agent/Avatar/guest-1b2c")).toBeNull();
  });
});

describe("WorkspaceMixin.getHomePath", () => {
  it("answers the player's home", () => {
    expect(player("oTz4c1").getHomePath()).toBe("/home/oTz4c1");
  });

  it("a guest has none", () => {
    const guest = player("guest-1");
    (guest as unknown as { isGuest: boolean }).isGuest = true;
    expect(guest.getHomePath()).toBeNull();
  });
});

describe("the workspace's home", () => {
  it("defaults to your own home, and $HOME says so", () => {
    const alice = player("oTz4c1");
    expect(alice.getHome()).toBe("/home/oTz4c1");
    expect(ShellApi.expandVariables("$HOME", alice)).toBe("/home/oTz4c1");
  });

  it("a guest's `cd` home is the root, and $HOME says so", () => {
    const guest = player("guest-1");
    (guest as unknown as { isGuest: boolean }).isGuest = true;
    expect(guest.getHome()).toBe("/");
    expect(ShellApi.expandVariables("$HOME", guest)).toBe("/");
  });

  it("an explicit workspace.home still wins", () => {
    const alice = player("oTz4c1");
    alice.setSetting("workspace.home", "/stuff", alice);
    expect(alice.getHome()).toBe("/stuff");
  });
});
