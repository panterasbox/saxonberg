# Signing in and the two inboxes — requirements

**Kind:** feature
**Leads from:** kernel (first consumers, all in this build: hiring, the court, the floor, courier runs, seats, capital
standing, the press, forum and chat notices, direct messages)
**Scope estimate:** about 8 waves · 20 blocking-drive steps · the platform pack and the law pack · changes two shared
mechanisms (how a notice is filed, how a held message waits), so the plan owes a census of their consumers.

A player who signs in should learn, in one place and in a sensible order, what happened to them and what needs them.
Today seven separate checks print lines one after another, most of the game has no way to tell an absent player
anything, and capital standing arrives without a word. This build gives every kind of news one way in, splits it
between the game's own inbox and the character's phone, and makes arrival one screen. Seeds:
[notification-slate](../slates/client/notification-slate.md); the reuse ledger for the plan is in that slate.

## What it is

Three kinds of thing reach a player, and they end differently.

| kind | example | ends when |
|---|---|---|
| **News** | "The Consumer House carried your bill 7." | you have read it |
| **Waiting on you** | "3 applications are waiting for you." | the thing is done; reading it is not enough |
| **In force** | a mute; a reboot counting down | it stops being true |

And news has two homes:

| | the **inbox** | **messages**, on the phone |
|---|---|---|
| who it is for | you, the player | your character |
| holds | mentions, replies, followed threads, standing, bills, court, headlines, security | direct messages, job decisions, lapsed runs, lost seats |
| needs | nothing; it always works | the Messages app and a working carrier (a phone, an implant) |

Messages belong to the character's line, as every app does. A phone shows them and does not hold them: a lost phone
loses no message.

## What already exists

- **`inbox`** (innate): mentions, replies, mass mentions, followed threads. Counts are pushed to the client, and the
  client draws them nowhere.
- **Told-once notices** at sign-in from hiring, the court, the floor and courier runs, each with its own mark. A
  lost seat and a passed estate print their own lines.
- **Messages** is an app with no list. A direct message that cannot arrive is held, and then printed under "While you
  were away…".
- **`notify`** sets attention rules by *who*. Nothing sets them by *what*.
- **`press`** publishes; the ticker and the front page read it. Nothing puts a release in front of someone arriving.
- **Capital standing** attaches to its holder by itself when an account is linked. Nobody is told. The founding
  supporter's chronicle entry is the only trace.
- **#303**: character select no longer waits on the body (master); the remainder is in sweep-2 (!937).

Therefore what is genuinely new here is: one way to file news of any kind, the arrival screen, the phone's message
list and its forwarding, a choice of how each kind of news reaches you, headlines and security alerts at sign-in, and
the news that capital standing arrived.

## Goals

- Everything that happens to an absent player waits for them, and is told in one screen when they arrive.
- What needs a player keeps asking until it is done.
- A new kind of news is content: its words and its settings, with no change to how arrival works.
- The Compact can put a headline or a security alert in front of everyone who signs in.
- A person learns when their support became standing.
- A character's messages live on their phone, and a player can have them forwarded.
- Nothing a player must act on, or be warned of, ever depends on a working phone.

## Non-goals

- Email, Discord or push outside the game → nowhere for alpha (owner, 2026-12-28).
- Watching any page, place or thing you name, and digests → stays in the notification slate.
- News of labor and consumer standing → nowhere, deliberately: they change constantly; `standing` shows them.
- Sales, crops, leases and bank-balance news → the notification slate's claimants, each added with its trade.
- The rest of #303 → sweep-2 (!937).
- NPCs with inboxes → the notification slate, question 6.
- The look of it all → the client polish pass.
- Carrying over notices already owed when this lands → nowhere: the deploy resets.

## Placement

Kernel and the platform pack. A private copy of the game wants all of it: any world has absent players. A second
kind of news, and a second publisher, need no code. The Compact's own rule (who may reach the sign-in screen) is
content of the Compact, not of the engine.

## Collisions

- **sweep-2 (!937, in review)** moves the arrival code. This build starts from master and does not wait (owner). Its
  edit to arrival stays small, and whichever lands second reconciles.
- **build/religion (build-1)** adds a phone reader app and touches the chronicle. No shared surface; the word
  `messages` is taken here.
- **food-and-drink (build-2)** reads none of this.
- **The barred account at the door** has no body, no inbox and no phone, and still gets its ban and its court notices.
- **`dm`'s help** quotes "While you were away…" and changes with it.
- **On air:** private lines never reach the streamer's screen. The arrival screen, the toast and the count obey it.
- **A holodeck body or a shade** is the same person: the same inbox, the same messages.

## The surface

### The command sheet

| command | does |
|---|---|
| `inbox` | what is waiting on you, then the news, newest first, numbered |
| `inbox read <#>` | marks one read; an entry with a longer text prints it |
| `inbox read all` (or `inbox read`) | marks every one read, except security alerts |
| `messages` | your messages, newest first, numbered |
| `messages read <#>` | prints one in full and marks it read |
| `messages read all` (or `messages read`) | marks every one read |
| `messages forward on\|off` | whether messages also appear in your inbox; bare `messages forward` says which |
| `notify news` | each kind of news and how it reaches you |
| `notify news <kind> toast\|line\|quiet` | a toast and a line · a line · the list only |
| `press post … --at-sign-in` | also shows the headline once to each player at sign-in |
| `press post … --kind security` | a security alert |

`press edit` takes the same two; `press retract` takes the release off the sign-in screen.

### How a person gets the verb

- `inbox`, `notify`: innate, as they ship.
- `messages`: the Messages app gives it, which is on every line already. It works wherever a working carrier shows
  your line. Without one you get the shipped refusal.
- `press`: as it ships, a publishing position.

### The transcript

**Arriving.** Sections in this order; an empty one is left out; with nothing to say, nothing prints. Anything in
force prints above it, in its shipped words.

```
While you were away

Waiting on you
  3 applications are waiting for you. (`house applications`)
  Case 12 is contested and awaits the court: `court case 12`.

News
  ! Security: Change your Twitch password if you reused it here. (`inbox read 1`)
  You have 12 capital standing from the $25 you gave on Twitch. (`standing`)
  The Consumer House carried your bill 7.
  2 mentions, 1 reply. (`inbox`)
  2 new messages on your phone. (`messages`)

Headlines
  Week 52: what changed (`press`)
```

- News prints at most eight full lines, newest first, security always first; the rest become "5 more. (`inbox`)".
- At most three headlines; the rest become "2 more. (`press`)".
- One message: "1 new message on your phone. (`messages`)". It says "on your line" for a body whose carrier is not a
  phone, or that has none.

**The inbox.**

```
> inbox
Waiting on you
  3 applications are waiting for you. (`house applications`)
Inbox — 3 unread
1 ● Security: Change your Twitch password if you reused it here. · 2h
2 ● Remy mentioned you in #floor · 3h      "agreed @dev…"
3 ● You have 12 capital standing from the $25 you gave on Twitch. (`standing`) · 1d
4   Your bill 7 is law. · 2d
> inbox read 1
Security: Change your Twitch password if you reused it here.
  <the alert's text>
You mark 1 entry read.
> inbox read all
You mark 2 entries read.
> inbox read all          (only alerts unread)
1 security alert is still unread. Read it by its number.
> inbox                   (nothing at all)
Your inbox is empty.
> inbox read 40
There is no entry 40 in your inbox.
```

**Messages.**

```
> messages
Messages — 2 unread
1 ● Dave's Bar · 2h     You've been appointed courier at Dave's Bar.
2 ● Remy · 3h           you coming tonight?
3   Wren · 1d           thanks for the limes
> messages read 2
Remy, 3h ago: you coming tonight?
> messages read all
You mark 1 message read.
> messages                (none)
You have no messages.
> messages read           (none unread)
You have no unread messages.
> messages read 40
There is no message 40.
> messages forward on
Your messages also go to your inbox now.
> messages forward off
Your messages stay on your line now.
> messages forward
Your messages stay on your line. (`messages forward on` sends them to your inbox too.)
Your messages also go to your inbox. (`messages forward off` stops it.)
> messages                (phone dead — as it ships)
Messages can't reach your line: your Hollis Pal is dead. Charge it.
```

A forwarded message in the inbox: `2 ● Dave's Bar, from your phone: You've been appointed courier at Dave's Bar. · 2h`.

**While you are playing.**
- A notice from a business: `Message from Dave's Bar: You've been appointed courier at Dave's Bar.`
- A direct message: as it ships.
- Your phone works again and messages had waited: `3 messages waited for you. (`messages`)`. This replaces
  "While you were away…" and the replay of each line. *Sending what you held* is unchanged.
- Standing: `You have 12 capital standing from the $25 you gave on Twitch. (`standing`)`. Several gifts at once are one
  line: `You have 30 capital standing from the $60 you gave on Twitch and YouTube.` A reversal:
  `A $25 gift was reversed: you have 12 less capital standing. (`standing`)`.

**`notify news`.**

```
> notify news
mentions    toast      jobs       toast
replies     toast      runs       line
followed    quiet      seats      toast
court       toast      headlines  line
bills       toast      security   toast (always)
standing    toast
> notify news bills quiet
News of bills waits in your inbox now.
> notify news bills line
News of bills prints a line now.
> notify news bills toast
News of bills prints a line and pops up now.
> notify news jobs quiet
News of jobs waits in your messages now.
> notify news security quiet
Security alerts always reach you.
> notify news weather quiet
There is no kind of news called weather. The kinds: mentions, replies, followed, court, bills, standing, jobs, runs, seats, headlines, security.
> notify news bills loud
News reaches you as toast, line or quiet.
```

**`press`.**

```
> press post Week 52: what changed --as <the Office of the Prime Minister> --at-sign-in
(the shipped success line)
Everyone sees the headline once when they next sign in.
> press post … --kind security
(the shipped success line)
A security alert: it stays on each player's sign-in screen until they read it.
> press post … --as <the Gazette> --at-sign-in
Only the Compact's executive can put a headline on the sign-in screen.
> press post … --as <the Gazette> --kind security
Only the Compact's executive can send a security alert.
```

Every other notice keeps the words it ships with.

### What others see

Nothing. No notice, count or message is visible to anyone but its holder. A phone that rings for a message is not in
this build: messages arrive as quietly as a `dm` does today.

### Names

*Inbox*, *Messages*, *Waiting on you*, *News*, *Headlines*, *Security*; and the eleven kinds above.

### Defaults and settings

- The defaults are the table `notify news` prints. Forwarding is **off**.
- `quiet` never discards: the news still waits in its list and still counts at sign-in.
- Both lists keep 500 entries; a read entry goes after 30 days; an unread one waits however long you are away. Security
  alerts are outside the 500.
- The notifications settings card gains the kinds and the forwarding switch, each previewing its command.

### Costs and who may

- Free. Reading messages spends the battery use a message spends today.
- `--at-sign-in` and `--kind security`: a publishing position with a publisher of the Compact's executive (today the
  Office of the Prime Minister and the press office).
- Only a holder reads their inbox and messages.

### What happens on its own

| what | every event that fires it |
|---|---|
| news is filed | the event itself: a mention, a reply, a followed post, a decided application, a run past its deadline, a bill seconded, carried, vetoed, lapsed or made law, a step in your case, a seat vacated, a gift credited or reversed, an alert published |
| the arrival screen prints | entering the game, a first window, a reconnect. A second window or a reconnect prints only what is new since you last saw it |
| a line shown in full is marked read | the arrival screen; the live line while you play. A count is not a reading, so mentions, replies and messages stay unread. Security never is |
| a message is marked read | it was delivered to you live, or you read it in either list |
| standing news | an account linked or stepped up, a gift credited, a Compact character chosen, a return after a gift, a reversal |
| a claimed run past its deadline lapses | your own sign-in looks, whoever else has read that board (#410) |
| "Waiting on you" clears | the last application is decided; the case is decided or lapses |

**Asked twice?** Nothing here asks a question. A headline is shown once per account, whichever character or device
arrives. An alert is read once per account.

**Whose:** a character's news stays with that character. Standing, court and moderation, headlines and security are the
account's: they show on whichever character you play, and reading one clears it for all.

**Newcomers** get no headline or alert older than their account. **Guests** have no inbox: they see what is in force.

### The tropes it plays

None. Morally neutral by design: it carries news and judges nobody.

### The law's notes

- **Court Act 5.1** says each party and the jury pool are *told once* of every step. A case that awaits the pool now
  shows at each sign-in until it is decided. The provision gains one sentence, a draft for the owner's word: *"A case
  that awaits their act is shown at each sign-in until it is done."*
- **Moderation**: told at once and at each sign-in while it lasts. Kept as it is, a barred account included.
- **Estate Act 0.3**: a returning member is told which seats were vacated. That is a message, and the arrival screen
  says it is there. What passed with an estate is told on the arrival screen itself.
- **Commerce Act 2.2**: when a house cannot pay a wage, *its proprietor is told*. The plan checks that this happens for
  an absent proprietor; if not, it becomes a `jobs` message here: `Dave's Bar could not pay Remy's wage: 12z is owed.`
- **Record Act 2.3**: nobody learns they were ignored or blocked. A notice never reveals it.
- **The privacy policy** says that messages are kept, for whom and how long.

### Who carries it

Players: both lists. NPCs of every kind: neither; nothing is filed to one. Animals and constructs: none.

### The author's surface

A kind of news is a row: its name, its words, which list it belongs in, whether it is the character's or the account's,
and its default. A producer states what happened, and never supplies free text of its own.

### The examples it ships

| kind | the story it tells | decided by |
|---|---|---|
| hiring | an answer finds you wherever you are | 3b |
| a lapsed run | the world went on without you, and no harm done | 3a |
| a bill | your proposal had a life after you left | 7 |
| a case awaiting the pool | a duty waits for the person who holds it | 7 |
| standing | your support became a say, and you were told | 4 |
| a security alert | what protects you cannot be switched off | 7 |

### The screen

- The top bar gains the unread inbox count; clicking it runs `inbox`. Nothing shows at zero. Its tooltip adds "2 new
  messages on your phone".
- The arrival screen is a terminal block; every command in it is clickable.
- Two people with one name are told apart as names are elsewhere: hovering the name.

## Surface decisions

- **Two inboxes, not one** (owner): the game talks to the player, the world to the character.
- **Forwarding off by default** (owner). The arrival count keeps an unforwarded message from being missed.
- **"Waiting on you" is never on the phone**, so no dead battery hides a duty.
- **A business may message a character.** It cannot be answered, so an NPC still never holds a `dm` conversation.
- **Unread news never expires** (owner).
- **Online: a line now, a toast when it is about you** (owner).
- **The sign-in screen belongs to the executive's publishers.** Any publisher could otherwise claim it.

## Lens pass

1. **Pedagogy** — none dominant. Gap, and honest: this is plumbing.
2. **Expression** — an author adds a kind of news as a row. *Grain.*
3a. **Immersion** — the character's mail is on the character's phone; the game's own voice stays out of it. *Grain.*
3b. **Participation** — employers and courts can reach people who are away. The seat that speaks at the door is one the
polity fills.
4. **Values** — the choice is how much may interrupt you, and it is yours. No count is shown to anyone else, and no
number nags at zero.
5. **Continuity** — `messages` answers through whatever carries the line. In an epoch with no carrier the inbox still
works. Letters stay with paper.
6. **Economy** — a working phone gains worth; nothing is charged.
7. **Governance** — an alert cannot be refused. *Criterion:* it protects accounts. *Who:* the executive's publishers.
*Appeal:* the court, as for any act of the executive.

## The drive

### Blocking drive

1. `instant · player` A, new, signs in: no arrival block prints.
2. `instant · player` B mentions A in a channel while A plays: a line, a toast, the top bar's count rises.
3. `staged` A signs out. B replies to A's post, declines one application of A's and accepts another; A's bill carries;
   A's claimed run passes its deadline and nobody reads that board.
4. `staged` While A is out, a gift on A's unlinked Twitch identity is credited.
5. `instant · player` A signs in: one block. The bill in full, "1 reply", "3 new messages on your phone", in the order
   above.
6. `instant · player` `messages`: the acceptance, the rejection, the lapsed run (#410), unread. `messages read 1`.
7. `instant · player` A links Twitch: the standing line prints at once with its real figures, and `standing` agrees.
8. `staged` The gift is reversed: the reversal line.
9. `instant · player` A's phone is switched off. B sends a `dm`. `messages` gives the shipped refusal. A switches it on:
   "1 message waited for you."
10. `instant · player` `messages forward on`. B sends another `dm`: it is in both lists. Reading it in one clears both.
11. `instant · player` `messages forward off`, then bare `messages forward`; each line as written.
12. `instant · player` A holds applications for a house: signs in twice without acting, and is told twice. Decides them,
    signs in, and is not told.
13. `staged` A contested case shows for a jury-pool member at each sign-in until it is decided.
14. `instant · player` `notify news`, one change to each of the three settings, the security refusal, an unknown kind.
    A bill then made `quiet` prints nothing live and is in `inbox`.
15. `instant · player` The Prime Minister posts `--at-sign-in`: A sees it once, on one character and not on a second.
16. `instant · player` A security alert: it shows at two sign-ins, survives `inbox read all`, and goes after
    `inbox read <#>` on every character of the account.
17. `instant · player` A publisher outside the executive is refused both.
18. `staged` A barred account at the door: its ban and its court notice, and nothing else. A guest sees no news.
19. `staged` On air: A's arrival block, toast and count show nothing private on the overlay.
20. `instant` **Restart the world.** Both lists, what was read, the forwarding and the `notify news` choices are as they
    were.

Walk in a browser: steps 2, 5, 6, 10, 14 and the settings card. No new place is made, so there is no light step.

### Soak drive

`inbox.soak.dirty`: `span` thirty real days drop read entries and keep unread ones (its blocking twin sets the dates);
`span` a long absence loses a seat, and the message is waiting (twin: the absence is set).

## Acceptance criteria

- One arrival block, never seven separate runs of lines.
- Nothing told to an absent player is lost by signing in on a second window, a restart or a dead phone.
- A person who gave support and then linked their account is told, once, how much standing it became.
- What waits on a person is shown until it is done.
- A lapsed run is told at the claimant's next sign-in, whoever else has read the board (#410).
- Signing in takes no longer when the game has more chat channels the person does not follow by choice (#399), and a
  default follower still gets every line and `@here`.
- No notice, count or message reaches anyone but its holder, on air included.

## Cross-references

- [notification-slate](../slates/client/notification-slate.md) ·
  [aether-devices-slate](../slates/engine/aether-devices-slate.md)
- [social-graph](../subsystems/social-graph.md) · [aether-devices](../subsystems/aether-devices.md) ·
  [exchange](../subsystems/exchange.md) · [press](../subsystems/press.md) ·
  [standing-ledger](../subsystems/standing-ledger.md) · [forums](../subsystems/forums.md)
- #410 · #399 · #303 (elsewhere)
