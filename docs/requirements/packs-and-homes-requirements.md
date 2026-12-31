# Packs and homes, part one: one person publishes a place — requirements

> **Status: DRAFT, being written with the owner since 2026-12-31. Not agreed. Nothing may be planned from it yet.**
> **Kind:** feature · **Leads from:** kernel (first consumer: the hut, a stranger's one-room place)
> **Seeded by:** [publication-slate](../slates/platform/publication-slate.md) §§ 7–11 ·
> [gitlab-and-packs-slate](../slates/platform/gitlab-and-packs-slate.md) ·
> [authoring-walkthroughs-slate](../slates/platform/authoring-walkthroughs-slate.md) § A

**The test [the owner]:** *A stranger opens their first place, and nobody else in the game notices anything except a new door.*

## What already exists

- Content is edited in the game, by typing or in the browser, by whoever holds the ground.
- Everybody has a home they may write in, and a sandbox to try things in.
- A GitLab account can be linked in the account settings. It says who somebody is and nothing more.
- A pack already in the game can be brought up to date without a restart.
- Ground can be made public or taken offline.

*Therefore what is new here is:* a home that is a copy of a repo · starting a pack · publishing one that was never there before · bringing
back the version before.

## In, and out **[DECIDED — the owner: "yeah that split works"]**

| in | where the rest goes |
|---|---|
| a home connected to a repo | suggesting a change to somebody else's place → part two, *working with others* |
| starting a pack, and trying it in the sandbox | asking a neighbor for a door → part two; here the neighbor puts it in themselves |
| ground, handed out by the Prime Minister | asking an office for ground → part two |
| publishing: what it adds is shown, somebody says yes, no restart | committees, seats, `/studio` → part two |
| still there after a restart; back to the version before | scripts → the box build |
| a pack touches its own ground and no other | review juries → the review build. Until then the yes is the Prime Minister's |
| every pack says its license (#466) | purses → the money build |

## The surface

### Connecting a home **[DECIDED — the owner, 2026-12-31]**

| typed | what happens |
|---|---|
| `git clone <address>` | the home becomes a copy of that repo. What was written before is kept, and shows as not committed |
| `git status` | what has changed and is not committed |
| `git diff` | the changes |
| `git commit "<message>"` | ⭐ commits **and pushes**, under your name. There is no `push` |
| `git pull` | brings in what you did elsewhere |

- *Why commit pushes:* a copy on our server is not promised to be kept, so a commit left there would look safe and not be.
- Nothing commits by itself, and nothing asks you to.
- If the game's account has not been let into the repo, the refusal says how, with a link, and typing it again goes on.
- A home with no repo says, beside the files, that it is saved nowhere else.

### Starting a pack, and trying it **[DECIDED — the owner, 2026-12-31]**

| typed | what happens |
|---|---|
| `pack new <name>` | makes a small place that already works, in your home: a room, a lamp, somebody who says hello, and the file that says what the pack is. Asks one thing, the license, with Creative Commons already picked |
| `pack try <name>` | takes you into your sandbox and stands you in it, from wherever you are |
| `pack leave` | puts you back where you were |

- What you change while standing in it changes at once.
- What is broken is said as you go: a door to nowhere, a recipe wanting what does not exist.
- Nothing made inside can leave.
- ⭐ **Friends may come in and look**, before anything is published. They are asked by name, come and go as they like, and carry
  nothing out either.
- The wardrobe and its like stay as they are.

### What trying it found, and this build must mend *(build-2's hut, 2026-12-31)*

The hut went into a running game and outlived a restart, so the road is there. These stand between that and the test:

1. **Nobody else pauses.** Today the game stops for 4 to 6 seconds at each publish.
2. **An author can do it**, from their own home, and do it again. Today only the executive may, and the second time is refused.
3. **What was published is what is there.** A lamp added to a standing room is in the room.
4. **An update leaves play alone.** What people lit, moved, opened or left stays as they left it.
5. **Nobody is stranded.** A place that closes or goes says so to those inside and lets them out, and a door to it says that it is closed.
6. **The door is seen by whoever is standing there**, when it appears.
7. **Taking a place away takes all of it**: its ground, its group, its record.
