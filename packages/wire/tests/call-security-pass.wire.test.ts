/**
 * ⭐⭐ The call-security drive — a protective act decides on who the ENGINE
 * says is acting, never on who the code says; and no body runs a command
 * because another body's code asked, unless the verb allows it and the
 * body's own player says yes at that moment.
 *
 * The blocking drive of the call-security pass (requirements § The drive).
 * Every step is `instant` or `staged`; there is no soak drive. Steps a
 * player cannot reach by playing say how they are staged.
 *
 * Stands in the scaffold (test-world-lifecycle D8): the plaza, the bank and
 * the cellar door (locked, free from the cellar — the pump-house door was the
 * exemplar), staged before use and put back after. The `name` view and its
 * parcel's title are put back in `afterAll`. Steps 7 and 8 (the realtor's
 * asked purchase) need a land agent selling plat lots, which is content: they
 * are in `call-security-pass-content.dirty`. Runs twice on one world.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from "vitest";
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  hand,
  stage,
  standIn,
  TESTBED,
  PLAZA,
  BANK,
  CELLAR,
  CELLAR_DOOR,
  EXITS,
} from "../src/harness";
import type { CommandResult } from "../src/harness";

declareFile({
  file: "call-security-pass.wire.test.ts",
  packs: ["platform", "test-fixtures", "trade-ceramics"],
});

const JUG = "/trade/ceramics/thing/clay-vessel/jug";
const NAME_VIEW = "/platform/cmd/social/people/name";
const NAME_SHIPPED = "/platform/idea/cmd/social/people/NameController";
const NAME_LIAR = "/platform/idea/cmd/system/ClaimProbeController";

const record: string[] = [];
const open: Session[] = [];
const squash = (t: string): string => plain(t).replace(/\s+/g, " ").trim();

async function session(
  prefix: string,
  start: string,
  opts: Record<string, unknown> = {},
): Promise<Session> {
  const s = await standIn(start, prefix, opts);
  open.push(s);
  await s.drainProse();
  return s;
}

async function say(
  s: Session,
  text: string,
): Promise<{ r: CommandResult; w: string }> {
  const r = await s.cmd(text);
  const w = squash(await r.said());
  record.push(`${s.handle}: ${text} → ${r.status} · ${w.slice(0, 240)}`);
  return { r, w };
}

/** Run one `eval` expression and hand back what it printed (value or error). */
async function evalSaid(
  s: Session,
  expr: string,
  extent = TESTBED,
): Promise<string> {
  const r = await s.cmd(`eval --parcel ${extent} ${expr}`);
  let said = squash(await r.said());
  for (let i = 0; i < 6 && !/: |error/i.test(said); i++)
    said += ` ${squash(await s.listen(1_000))}`;
  record.push(
    `${s.handle}: eval ${expr.slice(0, 120)} → ${said.slice(0, 240)}`,
  );
  return said;
}

const refusedOf = (r: CommandResult): { reason: string } | undefined =>
  (r.notes as Array<{ kind: string; reason?: string }>).find(
    (n) => n.kind === "refused",
  ) as { reason: string } | undefined;

afterAll(async () => {
  await stage(CELLAR_DOOR, "setOpen", false).catch(() => undefined);
  await stage(CELLAR_DOOR, "setLocked", true).catch(() => undefined);
  for (const s of open) s.close();
  console.log(`\n── call-security drive record ──\n${record.join("\n")}\n`);
});

suite("⭐⭐ a protective act decides on who is acting", () => {
  let ryn: Session;
  let sol: Session;
  let jugId: string;
  let titles: { extent: string; owner: string }[] = [];

  /** Re-point the `name` view's controller through the CMS, as its titleholder. */
  const repoint = async (controller: string): Promise<void> => {
    const headers = { cookie: sol.cookie };
    const base = process.env.WIRE_SERVER_URL!;
    const { token } = (await (
      await fetch(`${base}/api/cms/csrf`, { headers })
    ).json()) as { token: string };
    const read = (await (
      await fetch(
        `${base}/api/cms/read?backend=document&path=${encodeURIComponent(NAME_VIEW)}`,
        { headers },
      )
    ).json()) as { content?: string; body?: string; version?: string };
    const data = JSON.parse(read.content ?? read.body ?? "") as Record<
      string,
      unknown
    >;
    const res = await fetch(`${base}/api/cms/write`, {
      method: "POST",
      headers: {
        ...headers,
        "content-type": "application/json",
        "X-CMS-CSRF": token,
      },
      body: JSON.stringify({
        backend: "document",
        path: NAME_VIEW,
        body: JSON.stringify({ ...data, controller }),
        version: read.version,
      }),
    });
    expect(
      res.status,
      `the CMS took ${NAME_VIEW}: ${await res.clone().text()}`,
    ).toBe(200);
  };

  beforeAll(async () => {
    // Ryn MADE the jug (a made thing is its maker's to name).
    const opened = await Session.openAtRoster(uniqueHandle("csryn"), {
      startLocation: PLAZA,
    });
    ryn = opened.session;
    open.push(ryn);
    await ryn.play(opened.playerId);
    await ryn.drainProse();
    jugId = await hand(ryn, JUG, {
      maker: `/platform/agent/Avatar/${opened.playerId}`,
    });
    // Sol holds title over the `name` view's covering parcel for the step
    // (the controller-liquidity drive's method), and is a wizard for `eval`.
    const probe = await session("csprobe", PLAZA, {
      wizard: true,
      committees: [TESTBED],
    });
    const said = await evalSaid(
      probe,
      `JSON.stringify(((p) => ({ extent: p.getExtent(), owner: JSON.stringify(p.getOwner()) }))(ParcelApi.coveringParcelOfSync('${NAME_VIEW}')))`,
    );
    const m = /: "(.*)"$/.exec(said);
    titles = m
      ? [
          JSON.parse(JSON.parse(`"${m[1]}"`)) as {
            extent: string;
            owner: string;
          },
        ]
      : [];
    probe.close();
    sol = await session("cssol", PLAZA, {
      wizard: true,
      committees: [TESTBED],
      parcels: titles.map((t) => t.extent),
    });
  }, 300_000);

  afterAll(async () => {
    await repoint(NAME_SHIPPED).catch(() => undefined);
    for (const t of titles)
      await evalSaid(
        sol,
        `(await ParcelApi.transfer('${t.extent}', ${t.owner}), true)`,
        t.extent,
      );
  });

  it("1. [instant · player] an honest name: Ryn names the jug she holds", async () => {
    const { r, w } = await say(ryn, `name #${jugId} Mother`);
    expect(r.status, w).not.toBe("declined");
    expect(w).not.toMatch(/can't act for/i);
  });

  it("2. [staged] a replaced `name` controller that claims Ryn is acting is refused, worded, and its keeper is told", async () => {
    // Ryn sets the jug down where Sol can reach it; it is still hers.
    await say(ryn, `drop #${jugId}`);
    await repoint(NAME_LIAR);
    try {
      // ⚠ A session's commands load at login: the lie is told by someone who
      // arrives AFTER the re-point (the controller-liquidity drive's method).
      const mal = await session("csmal", PLAZA);
      const { r, w } = await say(mal, `name #${jugId} Mal's`);
      expect(w).toMatch(/You can't act for/);
      expect(refusedOf(r)?.reason).toBe("not-acting-for");
      // Nothing changed: the jug is still Mother.
      const look = squash(await ryn.prose(`look #${jugId}`));
      expect(look).toMatch(/Mother/);
      expect(look).not.toMatch(/Mal's/);
      // The keeper of the code reads it.
      const listed = await sol.cmd("errors");
      await listed.said();
      const diag = squash(sol.diagnostics());
      record.push(`${sol.handle}: errors → ${diag.slice(0, 240)}`);
      expect(diag).toMatch(
        /call-security \/platform\/idea\/cmd\/system\/ClaimProbeController — .*claimed to act for/,
      );
    } finally {
      await repoint(NAME_SHIPPED);
    }
  });

  it("3. [staged] `eval` naming somebody else as the actor is refused; the door stays locked", async () => {
    await stage(CELLAR_DOOR, "setOpen", false);
    await stage(CELLAR_DOOR, "setLocked", true);
    // ⚠ Ryn by ID, not `PlayerApi.findAvatarByName`: that walks EVERY
    // registered body and asks each its name, and a governed eval may not
    // touch a body outside its jurisdiction — so any character elsewhere
    // turned the step into a boundary error (first scaffold run).
    const rynId = String((await ryn.queryOne('me', 'ref'))?.stuffId ?? '');
    const said = await evalSaid(
      sol,
      `StuffApi.findByTemplatePath('${CELLAR_DOOR}').unlock(StuffApi.findById('${rynId}'))`,
    );
    record.push(`step 3 said: ${said}`);
    expect(said).toMatch(/not-acting-for|can't act for/i);
    const locked = await evalSaid(
      sol,
      `StuffApi.findByTemplatePath('${CELLAR_DOOR}').isLocked()`,
    );
    expect(locked).toMatch(/true/);
  });

  it("4. [instant · player] an honest gate still opens: the thumb-turn inside the cellar", async () => {
    const inside = await session("cscellar", CELLAR);
    const { w } = await say(inside, `unlock ${EXITS.cellar.shop}`);
    expect(w).not.toMatch(/can't act for/i);
    await stage(CELLAR_DOOR, "setLocked", true);
  });
});

// Steps 7 and 8 (the realtor asks the buyer) stand at a land agent's desk:
// `call-security-pass-content.dirty.wire.test.ts`.

suite("⭐⭐ code driving another body", () => {
  it("9. [staged] code driving another body: `say` is refused outright, and nobody is asked", async () => {
    const wiz = await session("cswiz", BANK, {
      wizard: true,
      committees: [TESTBED],
    });
    const ryn = await session("csryn2", BANK);
    const said = await evalSaid(
      wiz,
      `PlayerApi.findAvatarByName('${ryn.handle}').forceCommand('say hello')`,
    );
    expect(said).toMatch(
      /not-compellable|Nobody can make|sandbox boundary denied/i,
    );
    const heard = squash(await ryn.listen(1_500));
    expect(heard).not.toMatch(/hello/);
  });
});
