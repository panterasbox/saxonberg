---
name: notes
description: Post the week's public notes — draft them from tools/release-notes, the owner edits, post them in the game as the Office of the Prime Minister (a changelog notice that heads the front page), and commit the copy to docs/releases/<week>.md. Use when the owner asks for the weekly notes or types /notes.
---

# The weekly notes

Every weekly refresh has public notes: a dated headline under *From the Office of the Prime Minister*
on the front page, opening its own page with the full notes. The notes are a **changelog notice
posted by the Office**; the repository keeps a copy in [`docs/releases/`](../../../docs/releases/README.md).

## 1. Draft

The draft names what happened to the world that week — the merges, what each one was for, and the
reboots. Run it **on the box** (it reads the deploy ledger there); a worktree can draft without the
ledger:

```bash
tools/release-notes 2026.52 --out /tmp/notes.md                     # on the box
tools/release-notes 2026.52 --no-ledger --no-glab --out /tmp/notes.md   # anywhere
```

The week is `YYYY.WW` — the version's week (`2026.52 · alpha`). ⚠ The draft goes to `--out`, never into
the box's checkout.

## 2. The owner edits

Show the owner the draft and ask for the headline. Edit it toward **what a player would notice**,
plainly; drop what nobody outside the code would see. The body is at most
`press.bodyMaxLength` (4000) characters. Nothing is posted until the owner approves the words.

## 3. Post as the Office

In the game, as the Prime Minister's seat holder (directly, or through the game MCP's `run`):

```
press post "<headline>" --body "<the notes>" --kind changelog --as /compact/executive/organization/prime-minister
```

The notice reaches the press room and the front page at once.

## 4. Commit the copy

From a worktree (never the box), on a branch:

```bash
tools/release-notes 2026.52 --remove-needs --no-ledger --out /dev/null   # clears the week's deploy/needs raises
```

Write **`docs/releases/<week>.md`** — the headline as the title, the date posted, and the notes exactly
as posted. Stage it (and any removed `deploy/needs/*.yaml`) by name, commit, push, and open the MR.
