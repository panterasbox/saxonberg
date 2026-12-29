/**
 * The reboot: `AppApi.scheduleReboot` / `cancelReboot` /
 * `scheduledReboot` / `planStop` over `AppLogic`'s countdown — the seat is
 * the write's, the refusals, the marks at 10 · 5 · 1, the move, the
 * box's countdown and its idempotence, and the zero sequence in order.
 *
 * Lines are rows (`reasons/reboot/`): `CommandApi.wordReason` is stubbed to
 * echo the code and its facts, so each assertion reads which row said what.
 * The backend's stop is a spy; the timers are fake.
 *
 * ⚠ The reboot's state lives on `AppApi` for the process and reaching
 * zero is once only, so the zero case runs last.
 */

import "../../../test-bootstrap";
import { spySaveMany } from "../../lib/persistence/__tests__/pm-fake";
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from "vitest";
import { AppApi } from "../app";
import { CompactApi } from "../compact";
import { CommandApi } from "../command";
import { ConnectionApi } from "../connection";
import { SchedulerApi } from "../scheduler";
import { SubscriptionApi } from "../subscription";
import { ExecutionContextApi } from "../execution-context";
import { Mml } from "../mml";
import { AppSettings, AppSettingKeys } from "../../lib/config/AppSettings";
import { PersistenceManager } from "../../../backend/PersistenceManager";
import { Backend } from "../../../backend/Backend";
import { SecurityError } from "../../lib/security/errors";
import { SensorMixin } from "../../lib/message/Sensor";
import { Idea } from "../../lib/stuff/Idea";
import { makeStuffAtPath } from "../../lib/security/__tests__/test-setup";
import type { MessageFrame } from "@saxonberg/types";

/** Somebody connected, who records what they are told. */
class Person extends SensorMixin(Idea) {
  told: MessageFrame[] = [];
  protected override handleMessage(frame: MessageFrame): void {
    this.told.push(frame);
  }
}

/** A connection of `holder`'s, and what they have been told. */
function connection(holder: Person) {
  holder.told = [];
  return {
    get told(): string[] {
      return holder.told.map((f) => f.body);
    },
    interactive: { getHolder: () => holder },
  };
}

/** The process edge — `Server`'s signal handler, a class the mud loader never stamped. */
class Signal {}
/** A signalled stop, as the process boundary asks for it (`NetworkBoundary`). */
function signal(request: Parameters<typeof AppApi.planStop>[0]): void {
  ExecutionContextApi.runRoot(Signal, "signal", () => AppApi.planStop(request), { acting: { boundary: "signal" } });
}


describe("the reboot", () => {
  let rows: Record<string, unknown>[] = [];
  let seated = true;
  let pmConn: ReturnType<typeof connection>;
  let otherConn: ReturnType<typeof connection>;
  let stops: unknown[];
  let pm: Person;
  let other: Person;
  let pokes: number;
  const connected = 2;

  beforeAll(async () => {
    pm = makeStuffAtPath(() => new Person(), "/platform/agent/Avatar/pm");
    other = makeStuffAtPath(() => new Person(), "/platform/agent/Avatar/b");
    // 12:00 Pacific on a Wednesday.
    vi.useFakeTimers({ now: Date.parse("2026-12-16T20:00:00Z"), toFake: ["setTimeout", "clearTimeout", "Date"] });
    const p = PersistenceManager.get();
    vi.spyOn(p, "save").mockResolvedValue("id" as never);
    spySaveMany(p);
    vi.spyOn(p, "find").mockImplementation(async () => rows as never);
    rows = [{ _id: "r", values: { [AppSettingKeys.rebootQuietHour]: "5" } }];
    AppSettings._resetForTesting();
    await AppSettings.warm();
    rows = [];
  });

  afterAll(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    AppSettings._resetForTesting();
  });

  beforeEach(() => {
    pmConn = connection(pm);
    otherConn = connection(other);
    stops = [];
    pokes = 0;
    vi.spyOn(CompactApi, "holdsOffice").mockImplementation((async () => seated) as never);
    vi.spyOn(ExecutionContextApi, "getActingAuthor").mockReturnValue(pm as never);
    vi.spyOn(CommandApi, "wordReason").mockImplementation((async (code: string, facts: Record<string, unknown>) => ({
      line: Mml.text(`${code} ${Object.entries(facts).map(([k, v]) => `${k}=${String(v)}`).join(';')}`),
      topic: "session.notice",
    })) as never);
    vi.spyOn(ConnectionApi, "getAllInteractives").mockImplementation(
      // B is on two windows: one person, told once, who passes it to both.
      () => [pmConn.interactive, otherConn.interactive, { getHolder: () => other }, { getHolder: () => null }] as never,
    );
    vi.spyOn(ConnectionApi, "getConnectionCount").mockImplementation(() => connected);
    vi.spyOn(SubscriptionApi, "poke").mockImplementation(() => {
      pokes++;
    });
    vi.spyOn(Backend.get(), "requestStop").mockImplementation((s) => {
      stops.push(s);
    });
  });

  it("only the Prime Minister schedules one — the write decides", async () => {
    seated = false;
    const a = await AppApi.scheduleReboot({ kind: "in", seconds: 600 });
    seated = true;
    expect(a).toEqual({ ok: false, reason: "reboot-not-pm" });
    expect(AppApi.scheduledReboot()).toBeNull();
  });

  it("refuses under a minute, a time that has passed, and a time that is not one", async () => {
    expect(await AppApi.scheduleReboot({ kind: "in", seconds: 30 })).toEqual({ ok: false, reason: "reboot-too-soon" });
    expect(await AppApi.scheduleReboot({ kind: "at", time: "3:00" })).toEqual({ ok: false, reason: "reboot-passed" });
    expect(await AppApi.scheduleReboot({ kind: "at", time: "25:00" })).toEqual({
      ok: false,
      reason: "bad-time",
      facts: { value: "25:00" },
    });
    expect(await AppApi.cancelReboot()).toEqual({ ok: false, reason: "reboot-none" });
  });

  it("schedules: the PM is answered, everyone else gets the first line with the reason, then the marks", async () => {
    const a = await AppApi.scheduleReboot({ kind: "in", seconds: 600 }, "the floor opens");
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    expect(a.line.toString()).toContain('reboot-scheduled left=10 minutes;took=');
    expect(pmConn.told).toEqual([]);
    expect(otherConn.told).toEqual(['reboot-in left=10 minutes;why=the floor opens']);
    // ⭐ A log line at the one level nobody can turn down, open on the air.
    expect(other.told[0]).toMatchObject({ topic: "shell.diagnostic", tags: ["level:fatal", "log:line"] });
    expect(pokes).toBeGreaterThan(0);
    const r = AppApi.scheduledReboot()!;
    // Anyone's read names the seat, never the person.
    expect(r).toMatchObject({ reason: "the floor opens", by: "office", counting: true, zero: null });

    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(otherConn.told.at(-1)).toBe('reboot-in left=5 minutes;why=');
    expect(pmConn.told.at(-1)).toBe('reboot-in left=5 minutes;why=');
    expect(AppApi.scheduledReboot()!.left).toBe("5 minutes");
  });

  it("a second reboot replaces the first, and everyone sees it move", async () => {
    const a = await AppApi.scheduleReboot({ kind: "at", time: "quiet" }, "the floor opens");
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    // 05:00 Pacific tomorrow (today's has passed).
    expect(a.line.toString()).toContain('reboot-moves at=5:00 a.m.;why=the floor opens');
    expect(otherConn.told).toEqual(['reboot-moves at=5:00 a.m.;why=the floor opens']);
    expect(pmConn.told).toEqual([]);
    const r = AppApi.scheduledReboot()!;
    expect(r.at).toBe(Date.parse("2026-12-17T13:00:00Z"));
    expect(r.counting).toBe(false);
    // The old marks are gone: the next ten minutes say nothing.
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(otherConn.told).toHaveLength(1);
  });

  it("called off: the PM is answered, and those who were told are told", async () => {
    const a = await AppApi.cancelReboot();
    expect(a.ok).toBe(true);
    expect(AppApi.scheduledReboot()).toBeNull();
    // The moved reboot was far off and never counting: nobody was told it was coming.
    expect(otherConn.told).toEqual([]);
    await AppApi.scheduleReboot({ kind: "in", seconds: 120 });
    other.told = [];
    await AppApi.cancelReboot();
    expect(otherConn.told).toEqual(["reboot-called-off "]);
  });

  it("a reboot is at most a week ahead", async () => {
    const week = 7 * 24 * 3600;
    expect(await AppApi.scheduleReboot({ kind: "in", seconds: week + 1 })).toEqual({ ok: false, reason: "reboot-too-far" });
    // 600 hours once fired at once (a timer past 2^31 − 1 ms): refused now.
    expect(await AppApi.scheduleReboot({ kind: "in", seconds: 600 * 3600 })).toEqual({ ok: false, reason: "reboot-too-far" });
    expect(AppApi.scheduledReboot()).toBeNull();
    const a = await AppApi.scheduleReboot({ kind: "in", seconds: week });
    expect(a.ok).toBe(true);
    expect(AppApi.scheduledReboot()!.at).toBe(Date.now() + week * 1000);
    await AppApi.cancelReboot();
  });

  it("cancelForRestart is the reboot's own: nothing else may call it", () => {
    expect(() => SchedulerApi.cancelForRestart()).toThrow(SecurityError);
  });

  it("planStop is the process edge's: a root a scheduled callback plants is refused", () => {
    expect(() =>
      ExecutionContextApi.runRoot(null, "system:anything", () => AppApi.planStop({}), { acting: { system: "update" } }),
    ).toThrow(SecurityError);
    expect(AppApi.scheduledReboot()).toBeNull();
  });

  it("⭐ the box's countdown: clamped to a week, ten minutes, a later signal ignored, a sooner one moves it, only sooner from the PM, then zero in order", async () => {
    // The last planned reboot measured: zero at stop.at, open at boot.at + tookMs.
    rows = [
      { _id: "b", kind: "boot", at: Date.now() - 1_000_000, tookMs: 200_000, sha: "", version: "" },
      { _id: "s", kind: "stop", at: Date.now() - 1_040_000, planned: true, sha: "", version: "" },
    ];
    const order: string[] = [];
    // Called through: the gate admits the reboot's own zero (AppLogic).
    const acts = vi.spyOn(SchedulerApi, "cancelForRestart");
    acts.mockImplementation(function (this: unknown) {
      order.push("acts");
      acts.mockRestore();
      const ended = SchedulerApi.cancelForRestart();
      return ended;
    });
    const close = vi.spyOn(AppApi, "closeWorld").mockImplementation(() => {
      order.push("closed");
    });
    vi.spyOn(Backend.get(), "requestStop").mockImplementation((s) => {
      order.push("stop");
      stops.push(s);
    });

    // A request a month off is clamped to a week.
    signal({ inMs: 30 * 24 * 3600_000 });
    await vi.advanceTimersByTimeAsync(0);
    expect(AppApi.scheduledReboot()!.at).toBe(Date.now() + 7 * 24 * 3600_000);

    signal({});
    await vi.advanceTimersByTimeAsync(0);
    expect(AppApi.scheduledReboot()).toMatchObject({ by: "box", left: "10 minutes" });
    expect(otherConn.told).toEqual([expect.stringMatching(/^reboot-moves at=/)]);

    signal({ inMs: 20 * 60_000 });
    await vi.advanceTimersByTimeAsync(0);
    expect(AppApi.scheduledReboot()!.left).toBe("10 minutes");

    signal({ inMs: 2 * 60_000, reason: "deploy" });
    await vi.advanceTimersByTimeAsync(0);
    expect(AppApi.scheduledReboot()).toMatchObject({ reason: "deploy", left: "2 minutes" });
    expect(otherConn.told.at(-1)).toMatch(/^reboot-moves/);

    // ⭐ The box is restarting: the PM cannot call it off or put it later…
    expect(await AppApi.cancelReboot()).toEqual({ ok: false, reason: "reboot-box-restarting" });
    expect(await AppApi.scheduleReboot({ kind: "in", seconds: 600 })).toEqual({ ok: false, reason: "reboot-box-restarting" });
    expect(await AppApi.scheduleReboot({ kind: "in", seconds: 120 })).toEqual({ ok: false, reason: "reboot-box-restarting" });
    expect(AppApi.scheduledReboot()).toMatchObject({ reason: "deploy", by: "box" });
    // …only bring it sooner — and a sooner one is still never called off.
    const sooner = await AppApi.scheduleReboot({ kind: "in", seconds: 90 }, "sooner");
    expect(sooner.ok).toBe(true);
    expect(AppApi.scheduledReboot()).toMatchObject({ reason: "sooner", left: "2 minutes" });
    expect(await AppApi.cancelReboot()).toEqual({ ok: false, reason: "reboot-box-restarting" });

    await vi.advanceTimersByTimeAsync(90_000);
    expect(order).toEqual(["closed", "acts", "stop"]);
    expect(otherConn.told.at(-1)).toBe('reboot-now estimate=4 minutes');
    expect(stops).toEqual([{ planned: true, reason: "sooner", by: "/platform/agent/Avatar/pm", since: expect.any(Number) }]);
    expect(AppApi.scheduledReboot()!.zero).toMatchObject({ estimateMs: 240_000, estimate: "4 minutes" });

    // At zero a reboot verb is answered as every command is: the closing line.
    expect(await AppApi.scheduleReboot({ kind: "in", seconds: 600 })).toEqual({
      ok: false,
      reason: "reboot-now",
      facts: { estimate: "4 minutes" },
    });
    expect(await AppApi.cancelReboot()).toEqual({ ok: false, reason: "reboot-now", facts: { estimate: "4 minutes" } });

    // Every later signal joins the stop already at zero.
    signal({ inMs: 0, planned: false });
    await vi.advanceTimersByTimeAsync(0);
    expect(stops).toHaveLength(1);
    close.mockRestore();
  });
});
