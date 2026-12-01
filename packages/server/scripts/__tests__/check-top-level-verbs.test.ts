/** `lint:top-level-verbs` seen to COUNT: a new flat verb raises the census; subcommands and default aliases do not. */

import { describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { TOP_LEVEL_VERBS_CEILING, census } from "../check-top-level-verbs";

function tree(views: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "topverbs-"));
  const dir = join(root, "p", "content", "platform", "cmd", "x");
  mkdirSync(dir, { recursive: true });
  for (const [name, body] of Object.entries(views)) writeFileSync(join(dir, `${name}.yaml`), body);
  return root;
}

describe("the census", () => {
  it("counts each flat verb once, and a second flat verb raises it", () => {
    const one = census(tree({ mod: "verbs: [mod]\ncontroller: /x/Mod\nsubcommands:\n  mute: {}\n  ban: {}\n" }));
    expect([...one.keys()]).toEqual(["mod"]);
    const two = census(
      tree({
        mod: "verbs: [mod]\ncontroller: /x/Mod\n",
        mute: "verbs: [mute]\ncontroller: /x/Mute\n",
      }),
    );
    expect([...two.keys()].sort()).toEqual(["mod", "mute"]);
  });

  it("⭐ subcommands and removable default aliases are not flat verbs", () => {
    const r = census(
      tree({ look: "verbs: [look]\ncontroller: /x/Look\ndefaultAliases: [l]\nsubcommands:\n  around: {}\n" }),
    );
    expect([...r.keys()]).toEqual(["look"]);
  });
});

describe("⭐ the live tree", () => {
  it("at or below the ceiling, above zero", () => {
    const size = census().size;
    expect(size).toBeGreaterThan(0);
    expect(size).toBeLessThanOrEqual(TOP_LEVEL_VERBS_CEILING);
  });
});
