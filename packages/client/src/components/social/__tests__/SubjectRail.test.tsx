/**
 * The subject rail is the tree (the floor build, D18): a subject sits under
 * the nearest subject above it, roots and siblings by path; a subject whose
 * parent the viewer cannot read is a root, never dropped.
 */

import { describe, expect, it } from "vitest";
import type { ForumSubjectRecord } from "@saxonberg/types";
import { orderSubjects } from "../SubjectRail";

const subject = (path: string, parent: string | null, title = path): ForumSubjectRecord => ({
  id: path,
  path,
  title,
  parent,
  audience: { kind: "public", label: "public" },
  surfaces: ["open-chat"],
  closed: null,
  openObjections: 0,
});

describe("orderSubjects", () => {
  it("⭐ nests each subject under its parent, depth first, by path", () => {
    const floor = subject("/compact/legislature/floor", null, "The Floor");
    const standing = subject("/compact/legislature/floor/standing-act", floor.path, "The Standing Act");
    const access = subject("/compact/legislature/floor/access-act", floor.path, "The Access Act");
    const bill = subject("/compact/legislature/floor/standing-act/bill-12", standing.path);
    const help = subject("/platform/help", null, "Help");
    const rows = orderSubjects([help, bill, standing, floor, access]);
    expect(rows.map((r) => [r.subject.path, r.depth])).toEqual([
      ["/compact/legislature/floor", 0],
      ["/compact/legislature/floor/access-act", 1],
      ["/compact/legislature/floor/standing-act", 1],
      ["/compact/legislature/floor/standing-act/bill-12", 2],
      ["/platform/help", 0],
    ]);
  });

  it("a subject whose parent the viewer cannot read is a root, not dropped", () => {
    const orphan = subject("/home/ada/club/rules", "/home/ada/club");
    expect(orderSubjects([orphan]).map((r) => [r.subject.path, r.depth])).toEqual([
      ["/home/ada/club/rules", 0],
    ]);
  });
});
