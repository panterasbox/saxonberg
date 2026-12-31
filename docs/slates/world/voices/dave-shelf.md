# Dave's shelf — his topics, and a brief for each

> **Status: STARTED 2026-12-28.** The topic list is accepted as a starting place (the owner: *"this is a fine starting
> place but we'll have to see how it performs"*). One brief is drafted, as the trial of the method.
> His voice: [dave.md](./dave.md). His November rulings: [bar-cast-slate](../bar-cast-slate.md) § Dave. The shelf and the
> workflow: [npc-behavior-slate](../../engine/npc-behavior-slate.md).

## The rule for a topic

⭐ **Every topic has something Dave is after, or something he is dodging.** A list of questions where nobody wants anything
is *The Ungame*. The owner wants *"the whole tree to be authored and more or less static … stick with the tried and true"*,
with a dependable way of describing a tree to the model that writes it, and keeps the final cut.

## How a tree is made **[PROPOSED 2026-12-28 — a starting place, on trial]**

The prompt is **composed from parts, never free-written**, as an image's is ([media.md](../../../subsystems/media.md)):

| images | dialogue |
|---|---|
| facts about the subject | facts about the person, from their own row and the story bible |
| the pen | the voice sheet |
| the recipe | **the brief**, one per topic |
| the picture | the tree, plain and static |

- **No shared mixin.** A mixin says what somebody can do in the game; a prompt is only for making them.
- **One document per topic**, holding the brief and its tree together. A tree is edited where a picture is not, so a line a
  person wrote is locked, and survives the rest being generated again.
- **A brief states:** what opens it · what he wants · what he is hiding or dodging · what you can do · how it can end · what
  you leave knowing · what is remembered · what he never says here.

## The topics

| topic | what opens it | what Dave is up to | from |
|---|---|---|---|
| **The house rules** | always | he wants you to love them | November |
| **Who's on tonight** | always | bragging about his staff, then denying it | November |
| **Need a run?** | the shelves are low | he hates asking | November |
| **Do the Bruce Willis** | always | he is "retired" | November |
| **You'd know about this** | you are good at a trade he needs | free advice | November (the comp) |
| **The old place** | trust | the first bar | November, story one |
| ***After Hours*** | trust | the show | November, story two |
| **The books** | trust | why he runs at a loss | November, story three |
| **Who taught you that?** | trained at the university or the guild | un-teaching you | new; his quarrel, 12-27 |
| **What did I miss?** | something happened out front while he was in back | he heard it and wants names | new |
| **Read with me** | you know about the show | is it still funny? | new |
| **Let me buy you one** | you offer | he never says why not | new |
| **About last night** | you were put out, and came back | letting you apologize without making you | new |

## Brief: What did I miss?

- **Opens when:** something happened out front (a glass broken, a fight, somebody put out) while Dave was in the back office
  and you were in the room. Once per event.
- **He wants:** to know what happened, and who. He heard it through the door and it has been itching at him.
- **He is dodging:** that he was worried. He asks as if it were housekeeping.
- **What you can do:** tell him straight · soften it · say you did not see · own up, if it was you · name somebody else,
  truly or not · ask why he wants to know.
- **He may already know.** The bartender has sometimes told him first. He does not say so until you have answered.
- **How it can end:** he thanks you and deals with it · he lets you keep a confidence, and respects it · he catches a lie and
  says so gently, once · you owned up, and it is over.
- **You leave knowing:** Dave cares more about whether you will tell him than about the glass.
- **Remembered:** whether you were straight with him. A later talk may lean on it.
- **Never here:** a threat, a lecture, a reward for informing, the word *trust*.
- **Live facts:** `{event}`, `{culprit}`, `{bartender}`, `{player}`. Guards: `player-is-culprit`, `bartender-told-him`,
  `regard`. ⚠ None of these but `regard` can be read by a guard today.
