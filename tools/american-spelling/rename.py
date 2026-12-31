#!/usr/bin/env python3
"""Rename British spellings to American ones: file contents and paths.

    python3 tools/american-spelling/rename.py            # every group
    python3 tools/american-spelling/rename.py mold gray  # these groups
    python3 tools/american-spelling/rename.py --dry      # report only

Works on the tracked files of the current worktree, one WORD at a time: an
identifier is split at its capitals, so `mouldKind` and `MOULD_KIND` both move
and `Greywater` does not. Files are moved with `git mv`, and what
changed is staged by name. Nothing is committed.
A branch that was open when the sweep merged runs this, commits, and then
merges master.

Two words are yours to settle, because one swap cannot. `storey` is a `level`
in code and rows and "two-story" in prose (reported here, refused by the lint).
`draught` is a potion still, a `draft` when it is moving air or an animal's
pull, and `damper` when it is a fire's control: the command, the field, the
setting. Nothing checks that one, so grep for it.
"""
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
SKIP = re.compile(
    r"(^tools/american-spelling/|(^|/)pnpm-lock\.yaml$|(^|/)LICENSE"
    r"|american-spelling[^/]*\.(ts|txt)$|\.(png|jpe?g|webp|woff2?|ttf|ico|mp3|ogg|wav|pdf|gif|gz|zip)$)"
)
# Proper nouns that share a spelling with a listed word.
PROPER = {"Tyre", "Louvre"}
TITLES, BY_HAND = [], []
WORD = re.compile(r"[A-Z]?[a-z]+|[A-Z]+(?![a-z])")


def words(groups):
    pairs, group = {}, None
    with open(os.path.join(HERE, "words.txt")) as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            if line.startswith('"'):
                TITLES.append(line.strip('"'))
            elif line.startswith("["):
                group = line[1:-1]
            elif group == "by-hand":
                BY_HAND.append(line.split()[0])
            elif not groups or group in groups:
                old, new = line.split()
                pairs[old] = new
    return pairs


def main():
    args = sys.argv[1:]
    dry = "--dry" in args
    pairs = words([a for a in args if not a.startswith("-")])

    def swap(m):
        w = m.group(0)
        new = pairs.get(w.lower())
        if new is None or w in PROPER:
            return w
        if w.isupper() and len(w) > 1:
            return new.upper()
        return new.capitalize() if w[0].isupper() else new

    os.chdir(ROOT)
    files = subprocess.run(["git", "ls-files", "-z"], capture_output=True, text=True, check=True)
    # git finds the files that hold a listed word far faster than a scan here.
    found = subprocess.run(
        ["git", "grep", "-lzIiF", "-f", "-"], input="\n".join(pairs) + "\n", capture_output=True, text=True
    )
    holds = set(found.stdout.split("\0"))
    changed, moves, touched = 0, [], []
    for path in filter(None, files.stdout.split("\0")):
        if SKIP.search(path) or os.path.islink(path) or not os.path.isfile(path):
            continue
        if path in holds:
            with open(path, encoding="utf-8", newline="") as f:
                text = f.read()
            kept = re.split("(" + "|".join(map(re.escape, TITLES)) + ")", text) if TITLES else [text]
            new = "".join(p if p in TITLES else WORD.sub(swap, p) for p in kept)
            if new != text:
                changed += 1
                touched.append(path)
                if not dry:
                    with open(path, "w", encoding="utf-8", newline="") as f:
                        f.write(new)
        target = WORD.sub(swap, path)
        if target != path:
            moves.append((path, target))
    clash = [t for _, t in moves if os.path.exists(t)]
    for old, new in moves:
        if new in clash:
            print(f"CLASH  {old} -> {new} (exists; left where it is)")
        elif not dry:
            os.makedirs(os.path.dirname(new) or ".", exist_ok=True)
            subprocess.run(["git", "mv", old, new], check=True)
    if touched and not dry:
        moved = dict(m for m in moves if m[1] not in clash)
        stage = "\0".join(moved.get(t, t) for t in touched)
        subprocess.run(["git", "add", "--pathspec-from-file=-", "--pathspec-file-nul"], input=stage, text=True, check=True)
    left = subprocess.run(
        ["git", "grep", "-lIE", "|".join(f"[{w[0]}{w[0].upper()}]{w[1:]}|{w.upper()}" for w in BY_HAND), "--", ".", ":!tools/american-spelling", ":!*american-spelling*"],
        capture_output=True, text=True,
    ).stdout.split()
    for path in left:
        print(f"BY HAND  {path} still says one of: {', '.join(BY_HAND)}")
    print(f"{changed} files changed, {len(moves) - len(clash)} moved, {len(clash)} clashes")


if __name__ == "__main__":
    main()
