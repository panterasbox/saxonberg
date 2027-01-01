/**
 * controller-seeds.integrity — every controller a command YAML names
 * must have a seed template on disk.
 *
 * Command dispatch clones a fresh controller per execution via
 * `StuffApi.clone(<resolved controller template path>)` (see
 * `CommandGiver._executeOne`). That clone reads a Template out of the
 * `content` collection, which the content installer populates from
 * the packs' rows — one YAML file per template path. A `controller:`
 * field in a command spec with no matching seed YAML therefore throws
 * "Template not found" the first time the verb is dispatched on a
 * fresh DB. It only "works" on a long-lived DB that happens to have
 * accumulated the template some other way, which is exactly the trap:
 * the bug is invisible until a clean deploy.
 *
 * This guard makes the omission a test failure instead. A `controller:`
 * value is a PATH, resolved by the single rule `CommandDefinition`
 * applies (see `resolveController` there):
 *   - starts with `/` → it IS the `/`-rooted mud template path.
 *   - otherwise → resolve relative to the spec file's own directory,
 *     then map to the `/`-rooted mud template path.
 * The resolved template path both names the seed row's address and is the
 * `class:` that seed must declare.
 *
 * Concretely, the two homes shake out as:
 *   - **Engine verbs** — a view at `/platform/cmd/<category>/<verb>`, its
 *     controller written absolute as
 *     `/platform/idea/cmd/<category>/<Name>Controller`.
 *   - **Any other pack's verbs** — a view at `<root>/…/cmd/<verb>`, its
 *     controller often written relative (`../idea/cmd/<Name>Controller`).
 *
 * Both the views and the rows are found by address, whichever pack ships them.
 *
 * Controllers are referenced at two levels — verb-level
 * (`controller:` at the spec root) and per-subcommand
 * (`subcommands.<name>.controller:`). Both are dispatch targets, so the
 * walk collects every `controller` string key at any depth. Relative
 * refs are resolved against the spec file they came from, so every ref
 * is tracked together with its source file.
 */

import "../../../test-bootstrap";
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { posix } from "path";
import YAML from "yaml";
import { shippedDocuments, packFiles } from "../../../../scripts/pack-roots";

/** Every command view, whichever pack ships it. */
const VIEWS = shippedDocuments("command-view");

/** Every row's file, by its address. */
const ROWS = new Map(packFiles().filter((f) => f.tree === "content").map((f) => [f.address, f.file]));

/**
 * Resolve a raw `controller:` value to its `/`-rooted mud template
 * path — byte-for-byte the rule `CommandDefinition.resolveController`
 * applies. Relative refs resolve against the view's own directory.
 */
function resolveController(rawController: string, viewPath: string): string {
  if (rawController.startsWith("/")) return rawController;
  return posix.resolve(posix.dirname(viewPath), rawController);
}

/**
 * Recursively collect every `controller` string value at any depth,
 * tagged with the view it came from (relative refs need it).
 */
function collectControllers(
  node: unknown,
  view: string,
  out: Array<{ raw: string; view: string }>
): void {
  if (Array.isArray(node)) {
    for (const item of node) collectControllers(item, view, out);
    return;
  }
  if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) {
      if (key === "controller" && typeof value === "string") {
        out.push({ raw: value, view });
      } else {
        collectControllers(value, view, out);
      }
    }
  }
}

describe("controller-seed integrity", () => {
  // Resolve every ref exactly as the engine does, deduped by resolved
  // template path.
  const templatePaths = new Set<string>();
  for (const { file, path } of VIEWS) {
    const raws: Array<{ raw: string; view: string }> = [];
    const parsed = YAML.parse(readFileSync(file, "utf-8"));
    collectControllers(parsed, path, raws);
    for (const { raw, view } of raws) {
      templatePaths.add(resolveController(raw, view));
    }
  }

  it("finds controller references to validate", () => {
    // Sanity floor: if the walk collects nothing the test would pass
    // vacuously, hiding a path-resolution regression in this very file.
    expect(templatePaths.size).toBeGreaterThan(50);
  });

  it("covers the domain-local command bundles", () => {
    // Guard the guard: the domain scan must actually pick up the
    // content-local controllers (else this test silently stops covering
    // the pattern it was extended for).
    const domainRefs = [...templatePaths].filter((p) =>
      p.startsWith("/world/")
    );
    expect(domainRefs.length).toBeGreaterThan(0);
  });

  it("every command controller has a seed template on disk", () => {
    const missing: string[] = [];
    for (const p of templatePaths) {
      if (!ROWS.has(p)) missing.push(p);
    }
    expect(
      missing,
      `command controllers missing a seed template (dispatch would throw ` +
        `"Template not found" on a fresh DB):\n  ${missing.sort().join("\n  ")}`
    ).toEqual([]);
  });

  it("every controller seed declares the matching class path", () => {
    const mismatched: string[] = [];
    for (const p of templatePaths) {
      const seed = ROWS.get(p);
      if (seed === undefined) continue; // covered by the test above
      const parsed = YAML.parse(readFileSync(seed, "utf-8")) as {
        class?: string;
      };
      // The resolved template path IS the class the seed must declare.
      if (parsed?.class !== p) {
        mismatched.push(`${p}: class=${parsed?.class ?? "<none>"}`);
      }
    }
    expect(
      mismatched,
      `controller seeds whose 'class' does not match their path:\n  ` +
        mismatched.sort().join("\n  ")
    ).toEqual([]);
  });
});
