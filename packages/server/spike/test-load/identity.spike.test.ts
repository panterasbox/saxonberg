import "../../src/test-bootstrap";
import { it, expect } from "vitest";
import { writeFileSync } from "node:fs";
import { Attacker } from "../../src/mud/lib/spike/Attacker";
import { StuffApi } from "../../src/mud/api/stuff";
import { ModuleApi } from "../../src/mud/api/module";
import { Stuff } from "../../src/mud/lib/stuff/Stuff";
it("records every attempt, and refuses the plain ones", () => {
  const out: Record<string, string> = {};
  for (const [k, f] of Object.entries(Attacker.attempts())) {
    try { out[k] = `GOT ${String(f())}`; } catch (e) { out[k] = `REFUSED ${(e as Error).name}: ${(e as Error).message.replace(/\/home\S*server\//, "")}`.slice(0, 110); }
    try { (Stuff as any)._endConstruction(false); } catch { /* the test file may */ }
  }
  const pack = (globalThis as any).__vitest_mocker__.executor.__pack;
  writeFileSync(process.env.SPIKE_OUT!, JSON.stringify({ out, stats: pack?.stats ?? "no pack", api: ModuleApi.lookup(StuffApi) }, null, 1));
  for (const k of ["construct", "endConstruct", "branch", "frameRun", "frameRoot", "atReceiver"]) expect(out[k], k).toMatch(/^REFUSED/);
});
