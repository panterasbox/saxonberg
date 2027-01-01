#!/usr/bin/env python3
"""Moves content rows and documents between packs, and rewrites every mention of them.

  python3 tools/pack-move.py MOVES.yaml                    # dry run: changes nothing, prints the plan
  python3 tools/pack-move.py MOVES.yaml --map FILE         # ... and writes old address, new address, packs, files
  python3 tools/pack-move.py MOVES.yaml --apply            # git mv + rewrite (a clean checkout, on a branch)
  python3 tools/pack-move.py MOVES.yaml --dangling         # after an apply: what still names an old address

Every one takes `--root DIR`, another checkout. MOVES.yaml says what goes where, by ADDRESS:

  new:                                  # only when a pack is made; its `pack.yaml` and `package.json` are written
    id: larder
    root: /goods/larder
    description: What a pantry holds.
    holder: /compact/executive/organization/trade
  moves:                                # the first line that matches an address decides it
    - { from: /trade/baking/thing/food/loaf, to: /goods/larder/thing/loaf, pack: larder }
    - { from: /stuff/thing/food/**, to: /goods/larder/thing/food/**, pack: larder }   # all under it
    - { from: /stuff/thing/lamp/**, pack: lighting }                                  # the pack changes, the address stays
  merged:                               # a thing defined twice: the left one goes, its mentions become the right
    /trade/distilling/thing/spent-grain: /trade/brewing/thing/spent-grain

Where a file sits in its pack is asked of `packages/server/scripts/pack-files.ts` (`PackLayout`): this tool knows
addresses, and spells no folder. Code does not move: a class is its own pack's.

What it rewrites: every exact mention of a moved address in a tracked text file, whatever it is for (a citation,
`extends:`, a comment, a doc, a baseline), every whole path of a moved FILE (from the repository, from the packs'
folder, or relative to the file that names it). Whole paths only. A bare recipe word (`recipe:dough`) needs no
rewrite: no leaf is renamed, and the plan refuses one that would be. It does NOT rewrite, and lists instead: a folder or a glob that covers moved
addresses, and a path glued together in code.
"""
import argparse, collections, json, os, re, subprocess, sys
import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
SERVER = os.path.join(HERE, "..", "packages", "server")
PACKS = "packages/content"
LOADER = getattr(yaml, "CSafeLoader", yaml.SafeLoader)
TEXT = re.compile(r"\.(ya?ml|tsx?|m?js|json|md|py|sh|snap|txt|html)$")
SKIP = re.compile(r"^(docs/plans/|docs/releases/|pnpm-lock\.yaml$)")  # records of what was, and the lock
TOKEN = re.compile(r"/[a-z][\w-]*(?:/[\w-]+)+")
FILE_TOKEN = re.compile(r"(?<![\w./@-])[\w./@-]+\.yaml\b")
CAP = 25


def layout(*args, stdin=None):
    """Ask the packs' own layout rule."""
    out = subprocess.run(["npx", "tsx", "scripts/pack-files.ts", *args], cwd=SERVER, input=stdin, text=True, capture_output=True)
    if out.returncode:
        sys.exit(out.stderr.strip() or "scripts/pack-files.ts did not answer")
    return json.loads(out.stdout)


class Tree:
    """Every shipped row and document, by address."""

    def __init__(self, root):
        self.root = os.path.abspath(root)
        self.files = [f for f in subprocess.check_output(["git", "ls-files", "-z"], cwd=root, text=True).split("\0") if f]
        told = layout(os.path.join(self.root, PACKS))
        self.roots = {p["id"]: p["root"] for p in told["packs"]}
        self.deps = {p["id"]: set(p["depends"]) for p in told["packs"]}
        self.code = {}  # a file of code -> its pack
        self.rows = {}
        for f in told["files"]:
            path = f"{PACKS}/{f['pack']}/{f['rel']}"
            if f["tree"] == "source":
                self.code[path] = f["pack"]
                continue
            raw = yaml.load(self.read(path), Loader=LOADER)
            self.rows[f["address"]] = {"pack": f["pack"], "file": path, "raw": raw if isinstance(raw, dict) else {},
                                       "tree": f["tree"], "kind": f.get("kind")}

    def read(self, f):
        with open(os.path.join(self.root, f), encoding="utf-8") as h:
            return h.read()


class Plan:
    """What goes where, from the moves file."""

    def __init__(self, tree, said, own):
        self.tree, self.new = tree, said.get("new")
        self.own = own  # the moves file, when it is tracked: it keeps its old addresses
        unknown = set(said) - {"new", "moves", "merged"}
        if unknown:
            sys.exit(f"the moves file says {', '.join(sorted(unknown))}; it may say new, moves and merged")
        self.roots = dict(tree.roots)
        if self.new:
            if self.new["id"] in self.roots:
                sys.exit(f"{self.new['id']} is a pack already: the move has been applied here, or it is not new")
            self.roots[self.new["id"]] = self.new["root"]
        self.merged = said.get("merged") or {}
        for a, b in self.merged.items():
            for x in (a, b):
                if x not in tree.rows:
                    sys.exit(f"merged names {x}, which no pack ships")
        self.moves = {}  # old address -> (new address, new pack)
        for rule in said.get("moves") or []:
            self.take(rule)
        asks = [{"root": self.roots[pack], "tree": tree.rows[a]["tree"], "address": to, "kind": tree.rows[a]["kind"]}
                for a, (to, pack) in self.moves.items()]
        placed = layout("--place", stdin=json.dumps(asks)) if asks else []
        self.dst = {a: f"{PACKS}/{self.moves[a][1]}/{rel}" for a, rel in zip(self.moves, placed)}

    def take(self, rule):
        src, pack = rule["from"], rule["pack"]
        to = rule.get("to", src)
        if pack not in self.roots:
            sys.exit(f"{src}: no pack is called {pack}")
        deep = src.endswith("/**")
        if deep != to.endswith("/**"):
            sys.exit(f"{src} -> {to}: both end in /**, or neither")
        src, to = (src[:-3], to[:-3]) if deep else (src, to)
        hit = [a for a in self.tree.rows if (a.startswith(src + "/") if deep else a == src)]
        if not hit:
            sys.exit(f"{rule['from']} names nothing any pack ships")
        for a in hit:
            if a not in self.moves and a not in self.merged:
                self.moves[a] = (to + a[len(src):], pack)

    def address(self, a):
        """Where an address is after the move."""
        return self.merged.get(a) or (self.moves[a][0] if a in self.moves else a)

    def pack(self, a):
        a = self.merged.get(a, a)
        return self.moves[a][1] if a in self.moves else self.tree.rows[a]["pack"]


class Rewriter:
    def __init__(self, plan):
        self.plan, self.tree = plan, plan.tree
        rows = plan.tree.rows
        self.file_to = {rows[a]["file"]: d for a, d in plan.dst.items()}
        self.file_to.update({rows[a]["file"]: plan.dst.get(b, rows[b]["file"]) for a, b in plan.merged.items()})
        self.givers = {rows[a]["pack"] for a in [*plan.moves, *plan.merged]}
        self.prefixes = set()
        for a in plan.moves:
            if plan.address(a) != a:
                while (a := a.rpartition("/")[0]).count("/") > 1:
                    self.prefixes.add(a)

    def file_ref(self, f, said):
        """A written file path -> the same path after the move, in the form it was written; None when it is no moved file."""
        here = os.path.dirname(f)
        if said.startswith("."):
            to = self.file_to.get(os.path.normpath(os.path.join(here, said)))
            rel = to and os.path.relpath(to, here)
            return rel and (rel if rel.startswith(".") else "./" + rel)
        for base in ("", PACKS + "/"):
            to = self.file_to.get(base + said)
            if to:
                return to[len(base):]
        return None

    def rewrite(self, f, text):
        """-> (new text, how many were rewritten, [what only a person can fix])"""
        hits, hand, out = 0, [], []
        for n, line in enumerate(text.split("\n"), 1):
            spans = []
            for m in FILE_TOKEN.finditer(line) if ".yaml" in line else ():
                if "/" in m[0]:
                    spans.append((m.start(), m.end(), self.file_ref(f, m[0])))
            covered = [(a, b) for a, b, _ in spans]
            for m in TOKEN.finditer(line):
                if any(a < m.end() and m.start() < b for a, b in covered):
                    continue
                t, after = m[0], line[m.end():]
                if (t in self.plan.moves or t in self.plan.merged) and not after.startswith(("/", "${")):
                    to = self.plan.address(t)
                    if to != t:
                        spans.append((m.start(), m.end(), to))
                elif t in self.prefixes and re.match(r"/(\$\{|\*|\{|['\"`<]|\.\.\.|…)|\$\{", after):
                    hand.append((n, "a folder, a glob or a built path over moved addresses", t + after[:14]))
            if f.endswith((".ts", ".mjs", ".py")):
                for m in re.finditer(r"([\"'`])([a-z][a-z-]*)\1", line):
                    if m[2] in self.givers:
                        hand.append((n, "code that names a pack which lost files", m[0]))
            for a, b, to in sorted((s for s in spans if s[2] is not None), reverse=True):
                line = line[:a] + to + line[b:]
                hits += 1
            out.append(line)
        return "\n".join(out), hits, hand

    def files(self):
        return [f for f in self.tree.files if f != self.plan.own and TEXT.search(f) and not SKIP.search(f) and os.path.isfile(os.path.join(self.tree.root, f))]


def cited(raw, rows, acc):
    """Every shipped address a row's own data names (comments do not count)."""
    if isinstance(raw, dict):
        for k, v in raw.items():
            cited(k, rows, acc), cited(v, rows, acc)
    elif isinstance(raw, list):
        for v in raw:
            cited(v, rows, acc)
    elif isinstance(raw, str) and raw in rows:
        acc.add(raw)
    return acc


def edges(plan, after):
    """(from pack, to pack) -> ["row -> cited row"]; and the pairs an `extends:` or a class makes. Tests are no edge."""
    tree = plan.tree
    where = plan.pack if after else lambda a: tree.rows[a]["pack"]
    coders = set(tree.code.values())
    by_word = collections.defaultdict(list)
    for a, r in tree.rows.items():
        if r["kind"] == "recipe":
            by_word[a.rpartition("/")[2]].append(a)
    out, hard = collections.defaultdict(list), set()

    def add(a, b, why, is_hard=False):
        if a != b:
            out[(a, b)].append(why)
            if is_hard:
                hard.add((a, b))

    for p, r in tree.rows.items():
        if after and p in plan.merged:
            continue
        a = where(p)
        for q in cited(r["raw"], tree.rows, set()):
            add(a, where(q), f"{p} -> {q}", r["raw"].get("extends") == q)
        c = r["raw"].get("class")
        owners = [k for k in coders if isinstance(c, str) and c.startswith(tree.roots[k] + "/")]
        if owners:
            add(a, max(owners, key=lambda k: len(tree.roots[k])), f"{p} is a {c}", True)
        for w in re.findall(r"recipe:([a-z][a-z-]*)", json.dumps(r["raw"], default=str)):
            for q in by_word[w]:
                add(a, where(q), f"{p} -> {q} (by its word)")
    for f, a in tree.code.items():
        if "/__tests__/" in f or ".test." in f:
            continue
        for n, line in enumerate(tree.read(f).split("\n"), 1):
            if not re.match(r"\s*(\*|//|/\*)", line):
                for t in TOKEN.findall(line):
                    if t in tree.rows:
                        add(a, where(t), f"{f}:{n} -> {t}")
    return out, hard


def closure(deps, pack, seen=None):
    seen = set() if seen is None else seen
    for d in deps.get(pack, ()):
        if d not in seen:
            seen.add(d)
            closure(deps, d, seen)
    return seen


def dependencies(plan):
    """What each package.json gains and loses. A line goes only when the move ended its last reason."""
    tree = plan.tree
    before, _ = edges(plan, False)
    after, hard = edges(plan, True)
    deps = {k: set(v) for k, v in tree.deps.items()}
    add, drop = collections.defaultdict(set), collections.defaultdict(set)
    if plan.new:
        deps[plan.new["id"]] = {b for a, b in after if a == plan.new["id"]} | {"platform"}
    touched = {*plan.moves, *plan.merged, *plan.merged.values()}
    for pack in sorted(tree.deps):
        for b in sorted({b for a, b in after if a == pack} - deps[pack]):
            ends = {x for why in after[(pack, b)] for x in re.split(r" -> | is a | \(", why)}
            if not ends & touched or ((pack, b) not in hard and (b in closure(deps, pack) or pack in closure(deps, b))):
                continue
            deps[pack].add(b)
            add[pack].add(b)
    # A test's import, or a drive's, is a reason too.
    code = collections.defaultdict(str)
    for f in tree.files:
        m = re.match(re.escape(PACKS) + r"/([^/]+)/.*\.ts$", f)
        if m:
            code[m[1]] += tree.read(f)
    for pack in sorted(tree.deps):
        for b in sorted(tree.deps[pack] - {"platform"}):
            if (pack, b) in before and (pack, b) not in after and not re.search(rf"content-{b}\b|[/\"']{b}[/\"']", code[pack]):
                less = {**deps, pack: deps[pack] - {b}}
                if all(y in closure(less, x) for x, y in hard if x in less and y in closure(deps, x)):
                    deps = less
                    drop[pack].add(b)
    return deps, add, drop, [p for p in deps if p in closure(deps, p)]


def report(plan):
    """Prints the plan. -> how many things stop it"""
    tree, rw = plan.tree, Rewriter(plan)
    stops = 0
    print(f"FILES TO MOVE: {len(plan.moves)} ({sum(a != m[0] for a, m in plan.moves.items())} change their address)")
    for (a, b), n in sorted(collections.Counter((tree.rows[p]["pack"], m[1]) for p, m in plan.moves.items()).items()):
        print(f"  {n:4}  {a} -> {b}")
    for p in sorted(plan.moves):
        print(f"  {tree.rows[p]['file'][len(PACKS) + 1:]}\n      -> {plan.dst[p][len(PACKS) + 1:]}")
    for a, b in plan.merged.items():
        print(f"  merged: {a} -> {b}")

    print("\nCOLLISIONS")
    final = collections.defaultdict(list)
    for p, r in tree.rows.items():
        if p not in plan.merged:
            final[(r["tree"], plan.address(p))].append(p)
    words = collections.defaultdict(list)
    for (_, to), olds in final.items():
        if len(olds) > 1 and any(p in plan.moves for p in olds):
            stops += 1
            print(f"  ✗ two things at {to}: {', '.join(olds)}")
        for p in olds:
            if to.rpartition("/")[2] != p.rpartition("/")[2]:
                stops += 1
                print(f"  ✗ a leaf is renamed: {p} -> {to}")
            if tree.rows[p]["kind"] == "recipe":
                words[to.rpartition("/")[2]].append(to)
    for w, ps in words.items():
        if len(ps) > 1:
            stops += 1
            print(f"  ✗ one recipe word, two recipes: {w}: {', '.join(ps)}")
    print(f"  {stops} found")

    over = {d: n for d, n in collections.Counter(to.rpartition("/")[0] for _, to in final).items() if n > CAP}
    print(f"\nFOLDERS OVER {CAP}: {len(over)}" + "".join(f"\n  ✗ {d} {n}" for d, n in over.items()))

    print("\nREFERENCES TO REWRITE")
    hits, hand = {}, []
    for f in rw.files():
        _, n, h = rw.rewrite(f, tree.read(f))
        if n:
            hits[f] = n
        hand += [(f, *x) for x in h]
    for f, n in sorted(hits.items()):
        print(f"  {n:4}  {f}")
    print(f"  {sum(hits.values())} in {len(hits)} files")
    print("\nLEFT FOR A PERSON (not rewritten)")
    for f, n, why, t in hand:
        print(f"  {f}:{n}  {why}: {t}")
    print(f"  {len(hand)} found")

    _, add, drop, rings = dependencies(plan)
    print("\nPACKAGE.JSON")
    for p in sorted({*add, *drop}):
        print(f"  {p}:" + "".join(f" +{x}" for x in sorted(add[p])) + "".join(f" -{x}" for x in sorted(drop[p])))
    print(f"  ✗ a circle: {', '.join(rings)}" if rings else "  no circle")
    return stops + len(rings)


def write_json(path, value):
    with open(path, "w", encoding="utf-8") as h:
        json.dump(value, h, indent=2, ensure_ascii=False)
        h.write("\n")


def apply(plan):
    tree = plan.tree
    run = lambda *a: subprocess.run(a, cwd=tree.root, check=True, stdout=subprocess.DEVNULL)
    if subprocess.check_output(["git", "status", "--porcelain"], cwd=tree.root, text=True).strip():
        sys.exit("the tree is not clean")
    if report(plan):
        sys.exit("nothing was changed: see the ✗ lines")
    deps, add, drop, _ = dependencies(plan)
    rw = Rewriter(plan)
    edited = []
    for f in rw.files():
        text = tree.read(f)
        new = rw.rewrite(f, text)[0]
        if new != text:
            edited.append(f)
            with open(os.path.join(tree.root, f), "w", encoding="utf-8") as h:
                h.write(new)
    where = lambda *p: os.path.join(tree.root, PACKS, *p)
    dep = lambda names: {f"@saxonberg/content-{n}": "workspace:*" for n in sorted(names)}
    made = []
    for a, dst in sorted(plan.dst.items()):
        if dst != tree.rows[a]["file"]:
            os.makedirs(os.path.dirname(os.path.join(tree.root, dst)), exist_ok=True)
            run("git", "mv", tree.rows[a]["file"], dst)
    if plan.merged:
        run("git", "rm", "-q", "-f", "--", *(tree.rows[a]["file"] for a in plan.merged))
    if plan.new:
        n = plan.new
        made = [f"{PACKS}/{n['id']}/pack.yaml", f"{PACKS}/{n['id']}/package.json"]
        with open(where(n["id"], "pack.yaml"), "w", encoding="utf-8") as h:
            yaml.safe_dump({"id": n["id"], "version": "0.1.0", "root": n["root"], "description": n["description"],
                            "requires": {"title": [{"extent": n["root"], "holder": {"organization": n["holder"]}}]}}, h, sort_keys=False, allow_unicode=True)
        write_json(where(n["id"], "package.json"), {
            "name": f"@saxonberg/content-{n['id']}", "version": "0.1.0", "private": True, "description": n["description"], "type": "module",
            "dependencies": {**dep(deps[n["id"]]), "@saxonberg/server": "workspace:*", "@saxonberg/types": "workspace:*"}})
    told = [(where(p, "package.json"), add[p], drop[p]) for p in sorted({*add, *drop})]
    if plan.new:
        told.append((os.path.join(tree.root, "package.json"), {plan.new["id"]}, set()))
    for f, need, less in told:
        with open(f, encoding="utf-8") as h:
            pj = json.load(h)
        have = {k: v for k, v in pj.get("dependencies", {}).items() if k not in dep(less)}
        for k, v in dep(need).items():  # each in its place, the rest of the file as it was
            items = [x for x in have.items() if x[0] != k]
            at = next((i for i, x in enumerate(items) if x[0] > k), len(items))
            have = dict([*items[:at], (k, v), *items[at:]])
        pj["dependencies"] = have
        write_json(f, pj)
        made.append(os.path.relpath(f, tree.root))
    gone = {tree.rows[a]["file"] for a in [*plan.moves, *plan.merged]}
    run("git", "add", "--", *sorted({*made, *plan.dst.values(), *(f for f in edited if f not in gone)}))
    print(f"applied: {len(plan.moves)} files moved, {len(edited)} rewritten. Next: pnpm install, then the packs' suites and the gates.")


def dangling(tree, said):
    """After an apply: every old address still written down."""
    rules = [(r["from"], r.get("to", r["from"])) for r in said.get("moves") or []]
    gone = [(a[:-3] + "/" if a.endswith("/**") else a) for a, b in rules if a != b] + list(said.get("merged") or {})
    n = 0
    for f in tree.files:
        if TEXT.search(f) and not SKIP.search(f) and os.path.isfile(os.path.join(tree.root, f)):
            for i, line in enumerate(tree.read(f).split("\n"), 1):
                for t in TOKEN.findall(line):
                    if t not in tree.rows and any(t.startswith(g) if g.endswith("/") else t == g for g in gone):
                        n += 1
                        print(f"  {f}:{i}  {t}")
    print(f"{n} mentions of an old address left")


def main():
    a = argparse.ArgumentParser()
    a.add_argument("moves", help="the moves file (see the top of this script)")
    a.add_argument("--root", default=os.path.join(HERE, ".."))
    a.add_argument("--apply", action="store_true")
    a.add_argument("--dangling", action="store_true")
    a.add_argument("--map", help="write the mapping here, tab-separated")
    o = a.parse_args()
    with open(o.moves, encoding="utf-8") as h:
        said = yaml.load(h, Loader=LOADER)
    tree = Tree(o.root)
    if o.dangling:
        return dangling(tree, said)
    plan = Plan(tree, said, os.path.relpath(os.path.abspath(o.moves), tree.root))
    if o.map:
        with open(o.map, "w", encoding="utf-8") as h:
            h.write("# old address\tnew address\tfrom pack\tto pack\told file\tnew file\n")
            for p, (to, pack) in sorted(plan.moves.items()):
                h.write(f"{p}\t{to}\t{tree.rows[p]['pack']}\t{pack}\t{tree.rows[p]['file']}\t{plan.dst[p]}\n")
    if o.apply:
        return apply(plan)
    sys.exit(1 if report(plan) else 0)


main()
