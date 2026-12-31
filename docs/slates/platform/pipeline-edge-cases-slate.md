# Pipeline edge cases — user content, end to end, attacked

> **Status: WORKING PAPER, begun 2026-12-31**, and to be kept going. The owner: *"I need every single edge case explored and know
> it's secure, and fair, and plugs into our Compact for labor standing, consumer standing, and anything else that confers
> status in the game."*
> **holds** — read in the code or the law, and it stands · ⛔ **hole** — read in the code, and it does not · **open** — not
> designed. Code was read, not run. Every fix is PROPOSED.

The pipeline is [publication-slate](./publication-slate.md) §§ 7–11, what a script may do is
[content-authority-slate](./content-authority-slate.md) §§ 10–12, the walk is
[authoring-walkthroughs-slate](./authoring-walkthroughs-slate.md).

## How status is made today

| | made by | counted by |
|---|---|---|
| **Make** (labor) | others playing your content (Standing Act A.2: 10 for each account-bucket, split over what the bucket's acts touched) · law-bound code (A.3) · moderation (B.1) · an award (B.3) | the week's close, from `labor_events` and `ProvenanceApi.sharesOf` |
| **Play** (consumer) | arrival, first walks (B.2, B.4) · tropes (C.3–C.7), capped each and all together | the matcher, by the trope's digest |
| **Fund** (capital) | real money | receipts |

## ⭐⭐⭐ What standing should measure (2026-12-31) **[the owner's, as quoted; the arithmetic PROPOSED]**

*"we need different layers working at different levels. you can only have one environment at a time so every room you're in is
a choice. it's not a big one but it's exclusive … standing is engagement measured quality x quantity. quantity does matter
here. someone who's logged into the game more often should earn more standing. but idling should earn you next to nothing …
that's the quality axis so when it goes <1 you get diminishing returns pretty fast. but there are some choices that require
you to give up a lot and the way we measure standing for that may be on a totally different tranche … what's 'right' here is
a conversation I have with you and, when it comes, the community."*

| layer | what was given up | worth |
|---|---|---|
| being there | an hour that could have been anywhere else | a little, fading as nothing changes |
| doing something | attention | more |
| putting something in | money, a promise, a night's work, a risk | a lot |
| what is done once | the fire, the town | its own scale |

⭐⭐ **Attendance pays the player [DECIDED — the owner]:** *"do we want to reward attendance, of course the answer is yes. I mean
that's the whole ballgame right now is us trying to get people to just show up."* ⚖ This overturns 2026-12-12, by which Play
came from deeds alone (Standing Act 1.7; standing-mint-slate Part 14). The Act is owed the change.

**For the author, one person's hours fade** *(proposed)*: what a visitor's week is worth grows as the square root of their
hours, and visitors add up. Forty hours are worth about 6 from one friend, 20 from ten regulars, 40 from forty strangers. So
a pair cannot pump each other far, and a regular still counts. ⚠ It slows somebody with fifty accounts and does not stop
them.

**The board at the end of the stream [the owner's]:** *"a report at the end of the stream of which viewers logged in and how
much standing they earned, it's a leaderboard for the viewers to fight over right from the get go."* *Proposed:* tonight's
earnings, never totals, so a newcomer can win · with what they did, in words · the early hours of a night worth most ·
attendance puts you on it and doing decides it.
- ⚠ The Act keeps a member's Play lines to themselves (4.2). *Proposed:* on the board by default, told so at the first
  sign-in, with a switch to stay off.
- ⛔ 1.2 comes first, or a script wins the first night.

## 1. Pay for content (Make)

| # | the case | status | |
|---|---|---|---|
| 1.1 | an author plays their own place | holds | their share is dropped, never passed on (influence.md) |
| 1.2 | **an agent plays it**, by an access token | ⛔ hole | `LaborLogic.played` asks for an account and a connection, and never whether an agent is acting. A token's `run` is a connection. Nothing in standing asks but the authorship record |
| 1.3 | a second account of the same person | ⛔ hole | each account is a player. An account is a sign-in |
| 1.4 | two authors play each other's all day | ⛔ hole | lawful, and indistinguishable from friends |
| 1.5 | an author pays people zorkmids to stand there | open | money buying a chamber, by one step |
| 1.6 | a thing everybody handles (a free hat) collects from everywhere | open | the path an act touched is credited wherever the act was |
| 1.7 | padding a shared file with lines, or comments | ⛔ hole | shares are surviving lines, unweighted; blame ignores whitespace only |
| 1.8 | rewriting somebody's file to take their share | ⛔ hole | same rule |
| 1.9 | copying a whole pack and publishing it | open | the license allows the copy. Blame sees moves within one repo, not between two, so the copier is the author of every line |
| 1.10 | **content in a repo of its own** | ⛔ hole | `gen-authorship` blames `packages/content/<pack>/content/**` in the engine's repo alone. A home's pack has no shares, and falls to the author of record |
| 1.11 | extending somebody's thing | open | the credited path is the one touched; a parent earns nothing |
| 1.12 | a boxed script, or engine work under content | open | code earns only where law binds it |
| 1.13 | a script's own commands | holds | they carry no connection, and only a connection's command counts (scripting.md; `CommandGiver`) |
| 1.14 | home and studio work | holds | credits nobody until published |

## 2. Pay for playing (Play)

| # | the case | status | |
|---|---|---|---|
| 2.1 | a match on ground the player holds | holds | pays nothing |
| 2.2 | every role is one account | holds | pays nothing (2.3) |
| 2.3 | a friend's place that stages good deeds | ⛔ hole | the deed is real. Each trope and the week are capped, so it buys the cap for no effort |
| 2.4 | a pack that ships its own copy of a paid trope | holds | the law names the trope and its digest |
| 2.5 | a place that makes people break promises, to put them in debt | open | *The Broken Promise* and *The Slight* record debt |
| 2.6 | an agent doing good deeds for its person | ⛔ hole | as 1.2 |
| 2.7 | a script that puts words in a player's mouth | holds | a body is asked first (compulsion), and speech is never compelled |

## 3. Getting in

| # | the case | status | |
|---|---|---|---|
| 3.1 | somebody links an account that is not theirs | holds | GitLab signs them in |
| 3.2 | a commit under another's email | ⛔ hole | the author is what git says. Blame credits a verified email to its account, whoever pushed |
| 3.3 | a commit that claims `<somebody>@saxonberg.local` | ⛔ hole | read as an in-game commit, and so as that player. Anybody can type it |
| 3.4 | the game's account is let into a repo, then taken over | open | it can reach what let it in, and no more |
| 3.5 | a repo is deleted, made private or renamed | open | the live clone still has the commit it runs |
| 3.6 | history rewritten after a publish | open | the live commit must be kept, whatever the repo now says |
| 3.7 | a linked account is closed or banned on GitLab | open | |

## 4. Publishing

| # | the case | status | |
|---|---|---|---|
| 4.1 | what is reviewed is not what is published | open | a publish names one commit, and so must the yes |
| 4.2 | a pack that reaches outside its ground | open | today the installer grants every claim a pack declares, against the law (Access Act 3.5, *uncodified in part*) |
| 4.3 | a row that names a class it should not | open | naming code is content today; any title holder may name any published class |
| 4.4 | a huge pack; a million things | open | nothing measures what a place uses |
| 4.5 | published at the moment someone is inside | designed | the parcel restarts (publication-slate § 9) |
| 4.6 | two publishes at once | open | |
| 4.7 | the publish fails half way | open | it must come back up on the version before |
| 4.8 | a banned word, a stolen character, something illegal | open | the conduct code covers it; a place cannot be reported |

## 5. Running

| # | the case | status | |
|---|---|---|---|
| 5.1 | a loop, a memory hog | holds | tried: cut off, and the box lives |
| 5.2 | thousands of short calls, each inside its limit | ⛔ hole in the design | a limit on one call is no limit on a script. It wants a budget over time |
| 5.3 | a script asks a player for a password | open | anything may be said by an NPC |
| 5.4 | a script reads what was said near it and keeps it | open | it hears what the room hears. Where may it send it? |
| 5.5 | goods made from nothing | open | content-authority-slate § 6 |
| 5.6 | an effect with no end | designed | it lasts while something feeds it |

## 6. Going wrong

| # | the case | status | |
|---|---|---|---|
| 6.1 | standing earned by a cheat | open | `standing reverse` undoes a line at a time; nothing gathers what one pack paid out |
| 6.2 | votes already cast with it | open | |
| 6.3 | the author has gone | designed | Estate Act; receivership |
| 6.4 | the judge is the accused | open | the pool is one person |
