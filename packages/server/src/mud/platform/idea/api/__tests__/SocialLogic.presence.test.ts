/**
 * SocialLogic Phase 3 — the presence relay + message restyle.
 *
 * Covers the net-new connect/disconnect → notification fan-out
 * (`PresenceRelay` → `SocialLogic.relayPresence`):
 *   - a policied managed-guild member logging in notifies a viewer who
 *     policied that guild non-silently, with NO contacts entry;
 *   - an unmatched login produces nothing;
 *   - an MQL ref is rejected as a notification subject;
 *   - logout symmetry;
 *   - the rate-limiter suppresses a second emit inside the window;
 *   - no movement event produces a presence frame;
 *   - the pushed frame never leaks the viewer's rule list (privacy);
 * and the message restyle (`SocialApi.styleMessageFor`):
 *   - `full` wraps the body in a color-tinted highlight;
 *   - `silent` suppresses the notification but never drops the message.
 *
 * GroupApi.isMember / RecognitionApi / PlayerApi are stubbed so the
 * relay is exercised without a live world; viewers are in-memory
 * Avatar-shaped hosts (Sensor + NotifyPolicy) capturing their frames.
 */

import "../../../../../test-bootstrap";
import { MixinApi } from "../../../../api/mixin";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { SocialApi } from "../../../../api/social";
import { GroupApi } from "../../../../api/group";
import { PlayerApi } from "../../../../api/player";
import { EventApi } from "../../../../api/event";
import { Events } from "../../../../lib/events";
import EventRegistry from "../../registry/EventRegistry";
import { StuffApi } from "../../../../api/stuff";
import PresenceRelay from "../../PresenceRelay";
import { Stuff } from "../../../../lib/stuff/Stuff";
import { Idea } from "../../../../lib/stuff/Idea";
import { Mml } from "../../../../api/mml";
import { SensorMixin } from "../../../../lib/message/Sensor";
import { NotifyPolicyMixin } from "../../../../lib/social/NotifyPolicy";
import { RESERVED } from "../../../../lib/social/NotifyRule";
import {
  makeStuff,
  makeStuffAtPath,
} from "../../../../lib/security/__tests__/test-setup";
import type { MessageFrame } from "@saxonberg/types";

/**
 * An Avatar-shaped host: Sensor (so `scene.toSelf` works) + NotifyPolicy.
 * `connected` stands in for `HasInteractiveMixin.isConnected()` — the relay
 * scans online viewers only, so a linkdead viewer (`connected = false`) is
 * skipped.
 */
class Viewer extends SensorMixin(NotifyPolicyMixin(Idea)) {
  // Everyone recognized (isBeliefStore is mocked true so the notify
  // resolver reaches this).
  recognizes(_subject: unknown): boolean {
    return true;
  }
  // The name the row would know them by: none here, so the stubbed face says it.
  knownNameOf(_identity: string): string | null {
    return null;
  }
  // The *strangers* rule's question (species W6).
  metInPerson(_subject: unknown): boolean {
    return true;
  }

  public received: MessageFrame[] = [];
  public connected = true;
  constructor(private pid: string) {
    super();
  }
  getPlayerId(): string {
    return this.pid;
  }
  isConnected(): boolean {
    return this.connected;
  }
  protected override handleMessage(frame: unknown): void {
    // This file tests the presence-NOTIFICATION relay. the relay warm
    // also wires the presence-public roster delta tap (Who's Online), so a
    // login/logout legitimately also produces a `self.group`
    // frame on a different topic. Scope capture to the presence topic so
    // these assertions count only the relay under test.
    const f = frame as MessageFrame;
    if (f.topic === "session.presence") this.received.push(f);
  }
}

/** The acting player whose login/logout is relayed. */
class Actor extends Idea {
  public country: string | undefined = undefined;
  getConnectionCountry(): string | undefined {
    return this.country;
  }
  presenceStatus(): string {
    return "active";
  }
  constructor(private pid: string) {
    super();
  }
  getPlayerId(): string {
    return this.pid;
  }
}

/** `${personPlayerId}|${ref}` pairs the stubbed isMember reports membership for. */
let membership: Set<string>;
let avatars: Stuff[];
let actor: Actor;

async function makeRegistry(): Promise<void> {
  const reg = await StuffApi.create(() => {
    const r = new EventRegistry();
    Stuff._stampTemplatePath(r, "/platform/idea/registry/EventRegistry");
    return r;
  });
  StuffApi.unregister(reg);
  StuffApi.register(reg);
  EventApi._setRegistryForTesting(reg);
}

async function flush(): Promise<void> {
  await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setTimeout(r, 0));
}

function makeViewer(pid: string): Viewer {
  const v = makeStuffAtPath(() => new Viewer(pid), `/platform/agent/Avatar/${pid}`);
  avatars.push(v);
  return v;
}

beforeEach(async () => {
  StuffApi.clearAll();
  EventApi._clearAllForTesting();
  membership = new Set();
  avatars = [];

  actor = makeStuffAtPath(() => new Actor("actor"), "/platform/agent/Avatar/actor");

  // The actor + every viewer is an Avatar; persons resolve by playerId.
  vi.spyOn(PlayerApi, "isAvatarStuff").mockImplementation(
    // Every Stuff now has getPlayerId (base returns null); an avatar is one
    // that returns a real id (Viewer/Actor), not merely that the method
    // exists.
    (o: unknown) =>
      o === actor ||
      (o as { getPlayerId?: () => string | null }).getPlayerId?.() != null,
  );
  vi.spyOn(PlayerApi, "findAvatarByPlayerId").mockImplementation(
    (pid: string) => (pid === "actor" ? (actor as never) : undefined),
  );
  vi.spyOn(PlayerApi, "connectedAvatars").mockImplementation(
    () => avatars.filter((a) => (a as Viewer).isConnected()) as never,
  );
  vi.spyOn(GroupApi, "isMember").mockImplementation(
    async (pid: string, ref: string) => membership.has(`${pid}|${ref}`),
  );
  // Default: everyone recognized (so an unmatched person falls to
  // `everyone-else`, not `strangers`). Recognition is the viewer's own
  // belief realm since the OO sweep; the fake face covers the
  // target-side describe.
  vi.spyOn(MixinApi, "isBeliefStore").mockReturnValue(true);
  Stuff._registerRecognitionFace(() => ({
    describe: () => "the actor",
    describeWithStatus: () => "the actor",
    salientFeaturesOf: () => "the actor",
    perceivedKeywords: () => [],
    kindOf: () => "npc" as const,
    knowsTrueType: () => false, rungOf: () => null, warmRungRead: async () => {}, tellingOf: () => null, tellAround: () => {}, floorOf: () => null, inFrame: <T,>(_v: unknown, render: () => T): T => render(),
  }));

  await makeRegistry();
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});


/**
 * Listen the way production does: the PresenceRelay singleton's warm (its
 * template stamp is what the logics' gates admit).
 */
async function bootPresence(): Promise<void> {
  const relay =
    StuffApi.findByTemplatePath<PresenceRelay>(
      "/platform/idea/PresenceRelay",
    ) ??
    makeStuffAtPath(() => new PresenceRelay(), "/platform/idea/PresenceRelay");
  await relay.warm();
}

describe("SocialLogic presence relay", () => {
  it("notifies a viewer who policied a managed guild (no contacts entry)", async () => {
    const v = makeViewer("v1");
    v.setNotifyRule("/test/groups/fighter-guild", { onConnect: "show" });
    membership.add(`/platform/agent/Avatar/actor|/test/groups/fighter-guild`);

    await bootPresence();
    EventApi.emit(Events.PlayerLoggedIn, { playerId: "actor", userId: "u" });
    await flush();

    expect(v.received).toHaveLength(1);
    const frame = v.received[0]!;
    expect(frame.topic).toBe("session.presence");
    const payload = frame.payload as Record<string, unknown>;
    expect(payload.kind).toBe("presence");
    expect(payload.event).toBe("loggedIn");
    expect((payload.actor as { stuffId: string }).stuffId).toBe(actor.stuffId);
    expect(payload.country).toBeUndefined();
    // Rendered via the default `social.presenceFormat` Liquid template
    // through ProseApi — the line names the transition. No country tail
    // (no resolved origin in the stub).
    expect(JSON.stringify(frame.body)).toContain("entered the game");
    expect(JSON.stringify(frame.body)).not.toContain("from ");
  });

  it("⭐ a reload of the logic loses no notice and doubles none (the relay holds the subscriptions)", async () => {
    const v = makeViewer("v1");
    v.setNotifyRule("/test/groups/fighter-guild", { onConnect: "show", onDisconnect: "show" });
    membership.add(`/platform/agent/Avatar/actor|/test/groups/fighter-guild`);
    await bootPresence();
    EventApi.emit(Events.PlayerLoggedIn, { playerId: "actor", userId: "u" });
    await flush();
    StuffApi.destruct(StuffApi.findByTemplatePath("/platform/idea/api/social")!);
    StuffApi.destruct(StuffApi.findByTemplatePath("/platform/idea/api/presence")!);
    // Inside the window: the limiter is the relay's, so the reload forgot nothing.
    EventApi.emit(Events.PlayerLoggedIn, { playerId: "actor", userId: "u" });
    EventApi.emit(Events.PlayerLoggedOut, { playerId: "actor" });
    await flush();
    expect(v.received.map((f) => (f.payload as { event: string }).event)).toEqual(["loggedIn", "loggedOut"]);
  });

  it("⭐ names who left, though they are out of the world before the line is told", async () => {
    const v = makeViewer("v1");
    v.setNotifyRule("/test/groups/fighter-guild", { onDisconnect: "show" });
    membership.add(`/platform/agent/Avatar/actor|/test/groups/fighter-guild`);
    // The body goes while the viewer's rule is still being read.
    vi.mocked(GroupApi.isMember).mockImplementation(async (pid: string, ref: string) => {
      StuffApi.destruct(actor);
      return membership.has(`${pid}|${ref}`);
    });
    await bootPresence();
    EventApi.emit(Events.PlayerLoggedOut, { playerId: "actor" });
    await flush();
    expect(v.received).toHaveLength(1);
    expect(JSON.stringify(v.received[0]!.body)).toContain("the actor");
    expect((v.received[0]!.payload as { actor: { stuffId: string } }).actor.stuffId).toBe(actor.stuffId);
  });

  it("appends country of origin to an arrival when it resolves", async () => {
    actor.country = "Germany";

    const v = makeViewer("v1");
    v.setNotifyRule("/test/groups/fighter-guild", { onConnect: "show" });
    membership.add(`/platform/agent/Avatar/actor|/test/groups/fighter-guild`);

    await bootPresence();
    EventApi.emit(Events.PlayerLoggedIn, { playerId: "actor", userId: "u" });
    await flush();

    expect(v.received).toHaveLength(1);
    const frame = v.received[0]!;
    expect(JSON.stringify(frame.body)).toContain("from Germany");
    expect((frame.payload as { country?: string }).country).toBe("Germany");
  });

  it("produces nothing for an unmatched login", async () => {
    const v = makeViewer("v1");
    // A rule that doesn't contain the actor, and the actor is recognized
    // (so falls to everyone-else → silent).
    v.setNotifyRule("/test/groups/other", { onConnect: "show" });

    await bootPresence();
    EventApi.emit(Events.PlayerLoggedIn, { playerId: "actor", userId: "u" });
    await flush();

    expect(v.received).toHaveLength(0);
  });

  it("rejects an MQL ref as a notification subject", async () => {
    const v = makeViewer("v1");
    // The ONLY non-silent match is an MQL ref → excluded → falls to
    // everyone-else (silent) → no frame.
    v.setNotifyRule("mql:species:robustus", { onConnect: "show" });
    membership.add(`/platform/agent/Avatar/actor|mql:species:robustus`);

    await bootPresence();
    EventApi.emit(Events.PlayerLoggedIn, { playerId: "actor", userId: "u" });
    await flush();

    expect(v.received).toHaveLength(0);
  });

  it("relays a logout symmetrically", async () => {
    const v = makeViewer("v1");
    v.setNotifyRule("/test/groups/fighter-guild", { onDisconnect: "show" });
    membership.add(`/platform/agent/Avatar/actor|/test/groups/fighter-guild`);

    await bootPresence();
    EventApi.emit(Events.PlayerLoggedOut, { playerId: "actor" });
    await flush();

    expect(v.received).toHaveLength(1);
    expect((v.received[0]!.payload as { event: string }).event).toBe(
      "loggedOut",
    );
  });

  it("rate-limits a second emit inside the window", async () => {
    const v = makeViewer("v1");
    v.setNotifyRule("/test/groups/fighter-guild", { onConnect: "show" });
    membership.add(`/platform/agent/Avatar/actor|/test/groups/fighter-guild`);

    await bootPresence();
    EventApi.emit(Events.PlayerLoggedIn, { playerId: "actor", userId: "u" });
    await flush();
    EventApi.emit(Events.PlayerLoggedIn, { playerId: "actor", userId: "u" });
    await flush();

    // Second emit within the window is dropped.
    expect(v.received).toHaveLength(1);
  });

  it("a non-login event produces no presence frame (movement non-goal)", async () => {
    const v = makeViewer("v1");
    v.setNotifyRule("/test/groups/fighter-guild", { onConnect: "show" });
    membership.add(`/platform/agent/Avatar/actor|/test/groups/fighter-guild`);

    await bootPresence();
    // The relay subscribes only to login/logout — an arbitrary
    // movement-style event never reaches it.
    EventApi.emit("world.movement.entered", { playerId: "actor" });
    await flush();

    expect(v.received).toHaveLength(0);
  });

  it("never leaks the viewer's rule list in the pushed frame (privacy)", async () => {
    const v = makeViewer("v1");
    v.setNotifyRule("/test/groups/fighter-guild", { onConnect: "show" });
    v.setNotifyRule("/test/groups/secret-cabal", { onConnect: "silent" });
    membership.add(`/platform/agent/Avatar/actor|/test/groups/fighter-guild`);

    await bootPresence();
    EventApi.emit(Events.PlayerLoggedIn, { playerId: "actor", userId: "u" });
    await flush();

    expect(v.received).toHaveLength(1);
    const payload = v.received[0]!.payload as Record<string, unknown>;
    // Only the actor ref + presentation fields — no rule list, no ref
    // keys. `country` is absent here (no resolved origin in the stub).
    expect(Object.keys(payload).sort()).toEqual(
      ["actor", "color", "event", "kind"].sort(),
    );
    const serialized = JSON.stringify(payload);
    expect(serialized).not.toContain("fighter-guild");
    expect(serialized).not.toContain("secret-cabal");
  });

  it("skips a linkdead viewer (scans online viewers only)", async () => {
    const v = makeViewer("v1");
    v.connected = false; // linkdead — no live Interactive to push to
    v.setNotifyRule("/test/groups/fighter-guild", { onConnect: "show" });
    membership.add(`/platform/agent/Avatar/actor|/test/groups/fighter-guild`);

    await bootPresence();
    EventApi.emit(Events.PlayerLoggedIn, { playerId: "actor", userId: "u" });
    await flush();

    expect(v.received).toHaveLength(0);
  });

  it("does not notify the acting player about their own login", async () => {
    // The actor is itself an online avatar with a matching rule.
    const selfHost = makeStuffAtPath(
      () => new Viewer("actor"),
      "/platform/agent/Avatar/actor-self",
    );
    avatars.push(selfHost);
    vi.spyOn(PlayerApi, "findAvatarByPlayerId").mockImplementation(
      (pid: string) => (pid === "actor" ? (selfHost as never) : undefined),
    );
    selfHost.setNotifyRule("/test/groups/fighter-guild", { onConnect: "show" });
    membership.add(`/platform/agent/Avatar/actor|/test/groups/fighter-guild`);

    await bootPresence();
    EventApi.emit(Events.PlayerLoggedIn, { playerId: "actor", userId: "u" });
    await flush();

    expect(selfHost.received).toHaveLength(0);
  });
});

describe("SocialLogic.styleMessageFor", () => {
  it("wraps a full-surface message in a color-tinted highlight", async () => {
    const v = makeViewer("v1");
    const speaker = makeStuffAtPath(() => new Actor("sp"), "/platform/agent/Avatar/sp");
    // `friends` baseline: onMessage=full, color=amber. Speaker ∈ friends.
    membership.add(`/platform/agent/Avatar/sp|contacts:v1:${RESERVED.friends}`);

    const styled = await v.styleMessageFrom(
      speaker as Stuff,
      Mml.fromMarkup("<speech>hi</speech>"),
    );
    const markup = styled.toString();
    expect(markup).toContain('<highlight color="amber">');
    expect(markup).toContain("<speech>hi</speech>");
  });

  it("silent suppresses the notification but never drops the message", async () => {
    const v = makeViewer("v1");
    const speaker = makeStuffAtPath(() => new Actor("sp"), "/platform/agent/Avatar/sp");
    // `foes` baseline: onMessage=silent. Speaker ∈ foes.
    membership.add(`sp|contacts:v1:${RESERVED.foes}`);

    const body = Mml.fromMarkup("<speech>hi</speech>");
    const styled = await v.styleMessageFrom(speaker as Stuff, body);
    // Body unchanged — the message still renders, no highlight wrap.
    expect(styled.toString()).toBe("<speech>hi</speech>");
  });
});
