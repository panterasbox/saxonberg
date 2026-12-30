# How the game reaches you — the inbox, the phone, feeds and the log — requirements

**Kind:** feature
**Leads from:** kernel (first consumers, all in this build: hiring, the court, the floor, courier runs, seats, capital
standing, the press, forum and chat notices, direct messages, Calendar, court and floor feeds, failed commands)
**Scope estimate:** about 11 waves · 29 blocking-drive steps · the platform pack, the law pack and the client · changes
three shared mechanisms (how a notice is filed, how a held message waits, who may post to a channel), so the plan owes
a census of their consumers.

The game has a dozen ways to tell a player something and no system. Seven checks print one after another at sign-in,
the forum has an inbox no one can see, the phone keeps no list, a personal log exists that almost nothing writes to,
and capital standing arrives without a word. This build makes them one system: four ways to be reached, each with a
clear job, read in the same way and set in one place. Seed:
[notification-slate](../slates/client/notification-slate.md), whose last section is the reuse ledger for the plan.

## What it is

| | who is talking | example | if you are away |
|---|---|---|---|
| **Inbox** | the game, to you the player | your bill carried | it waits |
| **Phone** | your apps, to your character | Dave's Bar hired you | it waits |
| **Feeds** | a read-only channel you follow | every court verdict | it is in the channel's history |
| **Log** | the machinery, about what you just did | a command broke | gone, unless you save it |

The rule that sorts them: about **you** → inbox or phone; for **anyone interested** → a feed; only explains **what
just happened** → the log.

What reaches a player is one of three things, and they end differently:

| kind | example | ends when |
|---|---|---|
| **News** | "The Consumer House carried your bill 7." | you have read it |
| **Waiting on you** | "3 applications are waiting for you." | the thing is done; reading it is not enough |
| **In force** | a mute; a reboot counting down | it stops being true |

The phone's list belongs to every app on the character's line, and Messages is one of them. A phone shows the list and
does not hold it: a lost phone loses nothing.

## What already exists

- **`inbox`** (innate): mentions, replies, mass mentions, followed threads. Its counts reach the client, which draws
  them nowhere.
- **Told-once notices** at sign-in from hiring, the court, the floor and courier runs, each with its own mark; a lost
  seat and a passed estate print their own lines.
- **The client has no bell on purpose**: its design refuses one until a player can say what belongs in it.
- **Apps** live on the line. An alarm rings the phone and nothing remembers it. Messages keeps no list; a held direct
  message prints under "While you were away…".
- **Mudlog**, a personal log with levels, works and has about six callers. It prints and keeps nothing. The chat slate
  said game events go there and never to chat; that is superseded here (owner, 2026-12-28).
- **Channels**: anyone who may read one may post. Owner-only posting was designed and never built.
- **`notify`** sets attention rules by *who*. Nothing sets them by *what*.
- **`press`** publishes; nothing puts a release in front of someone arriving.
- **Capital standing** attaches to its holder when an account is linked. Nobody is told.
- **#303**: the character-select half is on master; the rest is in sweep-2 (!937).

Therefore what is genuinely new here is: one way to file news of any kind, the arrival screen, the phone's list for all
apps, forwarding, one settings verb over all four ways, read-only channels the game can post to, a log a person can
read and save, and the bell.

## Goals

- Everything that happens to an absent player waits for them and is told in one screen when they arrive.
- What needs a player keeps asking until it is done.
- The four ways feel like one system: one place for settings, one shape for reading.
- An author's app can notify the people who installed it, with content alone.
- A new kind of news is content: its words and its settings, with no change to how arrival works.
- Anyone can follow a stream of public events as a channel.
- A command that breaks leaves its details with the person it broke for.
- A person learns when their support became standing.
- Nothing a player must act on, or be warned of, ever depends on a working phone.

## Non-goals

- Tablets, wall screens, watching together, channels of video, and the common system they share →
  [screens-and-channels-slate](../slates/client/screens-and-channels-slate.md). This build makes only the phone's home
  screen, its first real piece (owner).
- Rearranging the tiles, folders, wallpapers → the client polish pass, or the same slate.
- Email, Discord or push outside the game → nowhere for alpha (owner, 2026-12-28).
- Watching any page, place or thing you name, and digests → stays in the notification slate.
- News of labor and consumer standing → nowhere, deliberately: they change constantly; `standing` shows them.
- Sales, crops, leases and bank-balance news → the notification slate's claimants, each added with its trade.
- Attaching a saved log to a bug report → [releases-slate](../slates/platform/releases-slate.md), with bug reports.
- Security denials written to a log for staff → [access-slate](../slates/platform/access-slate.md); this log is a
  person's own.
- Feeds beyond the first two → content, whenever a holder wants one.
- The rest of #303 → sweep-2 (!937).
- NPCs with inboxes → the notification slate, question 6.
- The look of it all → the client polish pass.
- Carrying over notices already owed when this lands → nowhere: the deploy resets.

## Placement

Kernel and the platform pack. A private copy of the game wants all of it: any world has absent players, apps, events
and broken commands. A second kind of news, a second app that notifies and a second feed need no code. Who may reach
the sign-in screen is content of the Compact, not of the engine.

## Collisions

- **sweep-2 (!937, in review)** moves the arrival code. This build starts from master and does not wait (owner). Its
  edit to arrival stays small, and whichever lands second reconciles.
- **build/religion (build-1)** adds a phone reader app. It may use the phone's list once both land; the words
  `messages`, `notifications` and `log` are taken here.
- **Rodney's crawl** already words verdicts and floor results. The two feeds print those same sentences.
- **The barred account at the door** has no body, inbox or phone, and still gets its ban and its court notices.
- **`dm`'s help** quotes "While you were away…" and changes with it.
- **The clock app's alarms** ring as they do now. A ring is not a notification and leaves no entry.
- **On air:** private lines never reach the streamer's screen. The arrival screen, toasts, bell, card and log obey it.
- **A holodeck body or a shade** is the same person: the same lists.

## The surface

### The command sheet

| reading | does |
|---|---|
| `inbox` | what is waiting on you, then the news, newest first, numbered |
| `inbox read <#>` | marks one read; an entry with a longer text prints it |
| `inbox read all` (or `inbox read`) | marks every one read, except security alerts |
| `notifications` | what your apps told you, newest first, numbered |
| `notifications read <#>` · `notifications read all` | the same two acts, on the phone's list |
| `messages` | only your messages, newest first, numbered |
| `messages read <#>` · `messages read all` | the same; a message and its notification are one thing, read once |
| `log` | this session's log, oldest first |
| `log save <name>` | keeps a copy in your home |

| settings | does |
|---|---|
| `notify` | everything: people, game, apps, feeds, log |
| `notify level <name> toast\|line\|quiet` | how a kind, an app or a feed reaches you |
| `notify level log <level>` | the lowest level that prints: `trace debug info warn error fatal` |
| `notify forward <app or feed> on\|off` | also puts it in your inbox |

| running it | does |
|---|---|
| `chat posting <channel> open\|holder` | who may post: every reader, or only whoever holds it |
| `press post … --at-sign-in` | also shows the headline once to each player at sign-in |
| `press post … --kind security` | a security alert |

`notify show|set|move|remove` (the people rules) and every other `chat` subcommand are unchanged. A feed is joined, left,
muted and read back with `chat join|leave|mute|history`. `press edit` takes the same two options; `press retract` takes
the release off the sign-in screen.

### How a person gets the verb

- `inbox`, `notify`, `chat`: innate, as they ship. `log`: innate.
- `notifications`: every person's, but reading it needs a working carrier (a phone, an implant). Without one you get
  the shipped refusal, which says how to fix it.
- `messages`: the Messages app gives it, and that app is on every line already.
- `press`: as it ships, a publishing position. `chat posting`: whoever holds the channel's subject.

### The transcript

**Arriving.** Sections in this order; an empty one is left out; with nothing to say, nothing prints. Anything in force
prints above it, in its shipped words.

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
  3 new notifications on your phone: Messages 2, Calendar 1. (`notifications`)

Headlines
  Week 52: what changed (`press`)
```

- At most eight news lines in full, newest first, security always first; the rest become "5 more. (`inbox`)".
- At most three headlines; the rest become "2 more. (`press`)".
- The phone line names at most three apps, then "and 2 other apps". It says "on your line" for a body with no phone.
- Feeds and the log never appear here.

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

A forwarded entry names where it came from: `2 ● Messages, from your phone: Dave's Bar: You've been appointed courier
at Dave's Bar. · 2h`, or `3 ● #verdicts: <the line> · 1h`.

**The phone.**

```
> notifications
Notifications — 3 unread
1 ● Messages · 2h     Dave's Bar: You've been appointed courier at Dave's Bar.
2 ● Messages · 3h     Remy: you coming tonight?
3 ● Calendar · 3h     You missed a reminder: The weekly broadcast, 10:00.
4   Messages · 1d     Wren: thanks for the limes
> notifications read 2
Remy, 3h ago: you coming tonight?
> notifications read all
You mark 2 notifications read.
> notifications           (none)
You have no notifications.
> notifications read      (none unread)
You have no unread notifications.
> notifications read 40
There is no notification 40.
> notifications           (phone dead)
Notifications can't reach your line: your Hollis Pal is dead. Charge it.

> messages
Messages — 1 unread
1 ● Dave's Bar · 2h     You've been appointed courier at Dave's Bar.
2   Remy · 3h           you coming tonight?
> messages read 1
Dave's Bar, 2h ago: You've been appointed courier at Dave's Bar.
> messages read all
You mark 1 message read.
> messages                (none)
You have no messages.
> messages read           (none unread)
You have no unread messages.
> messages read 40
There is no message 40.
```

**The log.**

```
> log
Your log this session
10:02  info   eval: 3 lines run
10:14  warn   shell: unknown variable: $foo
10:20  error  command: Something went wrong there. It has been noted for whoever looks after it. Reference 7QF2. (`log`)
        <what went wrong, in the detail this person may see>
> log                     (nothing)
Your log is empty. It keeps what the game told you about its own workings since you signed in.
> log                     (a guest)
A guest has no log.
> log save wear-broke
Saved your log to ~/logs/wear-broke.
> log save wear-broke     (again)
You already have a log called wear-broke. Pick another name.
> log save x              (nothing to save)
Your log is empty; there is nothing to save.
> log save x              (a guest)
A guest has no home to keep a log in.
```

A command that breaks prints its shipped sentence and then `Reference 7QF2. (`log`)`; a guest, who has no log, reads
`Reference 7QF2.`

**Settings.**

```
> notify
People    (the shipped list of your rules, top = highest precedence)
Game      mentions toast · replies toast · followed quiet · court toast · bills toast
          standing toast · headlines line · security toast (always)
Apps      messages toast · calendar line
Feeds     verdicts line · floor-results line, also to your inbox
Log       warn and above
> notify level bills quiet
bills waits in your inbox now.
> notify level bills line
bills prints a line now.
> notify level bills toast
bills prints a line and pops up now.
> notify level calendar quiet
calendar waits in your notifications now.
> notify level verdicts quiet
verdicts stays in its channel now.
> notify level log error
Your log prints error and above now. `log` still shows the rest.
> notify level security quiet
Security alerts always reach you.
> notify level weather quiet
Nothing called weather reaches you. `notify` lists what does.
> notify level bills loud
Pick toast, line or quiet.
> notify level                          (no name)
Level of what? notify level <name> toast|line|quiet
> notify level log loud
Pick a log level: trace, debug, info, warn, error or fatal.
> notify forward messages on
messages also goes to your inbox now.
> notify forward messages off
messages no longer goes to your inbox.
> notify forward bills on
bills is in your inbox already.
> notify forward log on
The log stays in the log. `log save <name>` keeps a copy.
> notify forward messages               (a word left out)
Forward what? notify forward <app or feed> on|off
```

A word that names two things is refused and lists both: `calendar could be the app or the channel /world/…/calendar.
Name the channel by its path.`

**Feeds.**

```
> chat posting verdicts holder
Only whoever holds verdicts can post there now.
> chat posting verdicts open
Anyone who reads verdicts can post there now.
> chat posting verdicts holder       (not the holder)
<the shipped refusal for a channel you don't hold>
> chat verdicts nice one
verdicts is read-only: only its holder posts there.
```

`chat list` marks one *read-only*. The game's own posts carry the holding office's name, never a person's.

**While you are playing.**
- An app's notification: `Calendar: <its words>`. Messages names the sender: `Message from Dave's Bar: You've been
  appointed courier at Dave's Bar.` A direct message is as it ships.
- The phone works again and notifications waited: `3 notifications waited for you. (`notifications`)`. This replaces
  "While you were away…" and the replay of each line. *Sending what you held* is unchanged.
- Standing: `You have 12 capital standing from the $25 you gave on Twitch. (`standing`)`. Several gifts at once are one
  line: `You have 30 capital standing from the $60 you gave on Twitch and YouTube.` A reversal:
  `A $25 gift was reversed: you have 12 less capital standing. (`standing`)`.

**`press`.**

```
> press post … --at-sign-in
(the shipped success line)
Everyone sees the headline once when they next sign in.
> press post … --kind security
(the shipped success line)
A security alert: it stays on each player's sign-in screen until they read it.
> press post … --as <the Gazette> --at-sign-in
Only the Prime Minister's office and the press office can put a headline on the sign-in screen.
> press post … --as <the Gazette> --kind security
Only the Prime Minister's office and the press office can send a security alert.
```

Every other notice keeps the words it ships with.

### What others see

Nothing. No list, count or log is visible to anyone but its holder. A feed's lines are seen by everyone who may read its
channel. Notifications make no sound in the room; only an alarm rings, as now.

### Names

*Inbox*, *Notifications*, *Messages*, *Log*, *Waiting on you*, *News*, *Headlines*, *Security*, *Feeds* · the kinds
`mentions replies followed court bills standing headlines security` · the feeds `verdicts` and `floor-results` ·
*Reference* for a broken command. "Mudlog" is never shown to a player.

### Defaults and settings

- The defaults are the ones `notify` prints above. Forwarding is **off** for everything. An app's default is its
  author's, at most `line`; Messages is `toast`.
- `quiet` never discards: it still waits in its list and still counts.
- Inbox and phone each keep 500 entries; a read entry goes after 30 days; an unread one waits however long you are away.
  Security alerts are outside the 500.
- `log` shows this session's last 500 lines, whatever the printing level, and ends when you sign out. A dropped
  connection that comes back is the same session. It is read from the lines the server already keeps for you, so a long
  busy session can lose its oldest ones with the rest of the scrollback, and a guest, whose lines are not kept, has none
  (owner, 2026-12-29).
- Nobody follows `verdicts` or `floor-results` until they join. A channel its holder turns read-only keeps its followers
  (owner, 2026-12-28).
- A `broadcast` missed while the phone can't take it is kept as a notification (owner, 2026-12-28).
- A private guild's bill: its author is told its number and what happened to it, even away or no longer a member (owner,
  2026-12-28).
- An unpaid wage at a house with no single proprietor is told to whoever runs the house (owner, 2026-12-28).
- A house split evenly, so nobody has control: every owner tied for the largest share is told (owner, 2026-12-28).
- A `dm` reaches anyone in your contacts, signed in or not; it waits unread in their `messages` (owner, 2026-12-28).
- `verdicts` and `floor-results` are read-only when they ship. Every other channel stays open.

### Costs and who may

- Free. An app's notification spends the battery use a message spends today.
- `--at-sign-in` and `--kind security`: a publishing position with the Office of the Prime Minister or the press office,
  and nobody else, another ministry included (owner, 2026-12-29).
- **An app** may notify only the people who have it installed. Uninstalling stops it and clears its entries. It cannot
  reach the inbox except by the player's own forwarding, and it cannot raise its own level.
- The court holds `verdicts`; the legislature holds `floor-results`.
- Only a holder reads their lists and their log. A saved log is private as the home is.

### What happens on its own

| what | every event that fires it |
|---|---|
| news is filed | a mention, a reply, a followed post, a bill seconded, carried, vetoed, lapsed or made law, a step in your case, a gift credited or reversed, an alert published |
| the phone is notified | a direct message, a decided application, a run past its deadline, a seat vacated, a calendar reminder nobody could show you, whatever an installed app declares |
| the arrival screen prints | entering the game, a first window, a reconnect. A second window or a reconnect prints only what is new since you last saw it |
| a line shown in full is marked read | the arrival screen; the live line while you play. A count is not a reading. Security never is |
| standing news | an account linked or stepped up, a gift credited, a Compact character chosen, a return after a gift, a reversal |
| a claimed run past its deadline lapses | your own sign-in looks, whoever else has read that board (#410) |
| "Waiting on you" clears | the last application is decided; the case is decided or lapses |
| a feed gets a line | a verdict; a certified carriage, an enactment, a veto, a certified election |
| the log gets a line | what writes to it today, and every command that breaks |

**Asked twice?** Nothing here asks a question. A headline is shown once per account, whichever character or device
arrives. An alert is read once per account.

**Whose:** a character's news stays with that character. Standing, court and moderation, headlines and security are the
account's: they show on whichever character you play, and reading one clears it for all.

**Newcomers** get no headline or alert older than their account. **Guests** have no inbox and no phone list: they see
what is in force, and they have a log.

### The tropes it plays

None. Morally neutral by design: it carries news and judges nobody.

### The law's notes

- **Court Act 5.1** gains one sentence, approved by the owner on 2026-12-28: *"A case that awaits their act is shown at
  each sign-in until it is done."* It stands beside "told once of every step".
- **Court Act 5.2**: verdicts are announced on the stream's overlay. The `verdicts` feed prints the same public line. The
  cases awaiting decision never go to a feed.
- **Moderation**: told at once and at each sign-in while it lasts. Kept as it is, a barred account included.
- **Estate Act 0.3**: a returning member is told which seats were vacated. That is a message, and the arrival screen
  says it is there. What passed with an estate is told on the arrival screen itself.
- **Commerce Act 2.2**: when a house cannot pay a wage, *its proprietor is told*. The plan checks that this happens for
  an absent proprietor; if not, it becomes a message here: `Dave's Bar could not pay Remy's wage: 12z is owed.`
- **Record Act 2.3**: nobody learns they were ignored or blocked. A notice never reveals it.
- **The privacy policy** says that messages and notifications are kept, for whom and how long.

### Who carries it

Players carry all four. NPCs of every kind carry none: nothing is filed to one. Animals and constructs: none.

### The author's surface

- **A kind of news** is a row: its name, its words, whether it is the character's or the account's, its default.
- **An app's tile** needs nothing. An author may name the one command that opens the app.
- **An app that notifies** declares each notification it can send, with its words and what clicking it runs. The author
  says when; the phone does the rest.
- **A feed** is a read-only channel plus the events that post to it.
- **The log**: an author's code writes a line at a level, to the person whose command is running.
- A producer states what happened. It never supplies free text outside its declared words.

### The examples it ships

| consumer | the story it tells | decided by |
|---|---|---|
| hiring, by message | an answer finds you wherever you are | 3b |
| a lapsed run | the world went on without you, and no harm done | 3a |
| Calendar's missed reminder | an app you chose looks after you | 2 |
| a bill | your proposal had a life after you left | 7 |
| a case awaiting the pool | a duty waits for the person who holds it | 7 |
| standing | your support became a say, and you were told | 4 |
| a security alert | what protects you cannot be switched off | 7 |
| `verdicts`, `floor-results` | government is something you can follow | 7 |
| a broken command in the log | the machine owns its mistakes, and hands you the evidence | 1 |

### The screen

**The bell**, in the top bar, with one unread number for the inbox and the phone together and none at zero. It opens a
card in the right column, live while open:

```
┌ Notifications ───────────────── ⚙ ┐
│ [ Inbox 3 ]   [ Phone 2 ]         │
│ WAITING ON YOU                    │
│   3 applications        [ Open ]  │
│ NEW                  [ Read all ] │
│ ● Security: Change your Twitch…   │
│ ● Your bill 7 carried        2h   │
│ EARLIER                           │
│   Your bill 7 is law         2d   │
└───────────────────────────────────┘
```

- The bell runs `inbox`; the Phone tab runs `notifications`; every row and button runs a command a person could type.
- Clicking a row marks it read and opens its subject.
- **The Phone tab is your phone's home screen** (owner, 2026-12-28): what your apps told you, then the apps themselves.

```
┌ Notifications ───────────────── ⚙ ┐
│ [ Inbox 3 ]   [ Phone 2 ]         │
│ Hollis Pal                        │
│ NEW                  [ Read all ] │
│ ● Messages  Dave's Bar: You've…2h │
│ ● Calendar  You missed a…      3h │
│ EARLIER                           │
│   Messages  Wren: thanks…      1d │
│ APPS                              │
│ [Messages 1] [Calendar 1] [Wallet]│
│ [Clock] [Forums]        [Get apps]│
└───────────────────────────────────┘
```

  - Its heading is the carrier's own name. With several, the one `which` names first.
  - Every installed app has a tile with its unread count; a lapsed one says *lapsed*. The order is the one `apps` prints.
  - **Tapping a tile** runs the command that opens the app, if its author named one: `messages`, `calendar`, `wallet`,
    `rodney`. Otherwise the tile unfolds to the app's commands, and tapping one puts it in the command bar.
  - What the command opens is the app's business: a list in the terminal, or a page of its own. The religion build's Books
    names `books`, and each book in it opens the reading page.
  - **Get apps** runs `apps`.
  - With no working carrier the tab shows the shipped refusal and its fix in place of everything else; the count on the
    tab stays.
  - It assumes no phone: the same screen must work later on a tablet or a wall.
- The gear opens the existing notifications settings panel, which grows to the five groups `notify` prints. Each control
  previews its command.
- **Toasts** stay bottom right; clicking one opens its subject instead of only dismissing it.
- **Feeds** sit in Chat's channel list with their unread counts, marked read-only, with no composer.
- **The log** prints in the terminal in a color of its own. `log` opens a card filtered by level.
- **Mobile:** the bell is in the top row and opens full screen.
- **On air:** the bell shows no number; the card, toasts and log card hide private lines.
- **People** are told apart as elsewhere: hovering a name.

## Surface decisions

- **Four ways, one settings verb** (owner): cohesive, not disparate.
- **The game talks to the player, the world to the character** (owner). Hence two lists.
- **The phone's list belongs to every app** (owner), so an author's tool needs no new object to carry.
- **Forwarding is per app or feed and off by default** (owner). The arrival count keeps the rest from being missed.
- **"Waiting on you" is never on the phone**, so no dead battery hides a duty.
- **A business may message a character.** It cannot be answered, so an NPC still never holds a `dm` conversation.
- **Feeds are channels, not a new thing** (owner). They reuse join, leave, mute, history and unread.
- **The log is not news.** If it matters tomorrow, it is news.
- **Unread news never expires** (owner). **Online: a line now, a toast when it is about you** (owner).
- **The sign-in screen belongs to the executive's publishers.** Any publisher could otherwise claim it.

## Lens pass

1. **Pedagogy** — thin, and honest: this is plumbing. The log is the exception: it teaches a person to read a system's
account of itself. No Discipline is exercised; the gap stands.
2. **Expression** — an author's app can speak to its users, and a holder can run a feed, with rows alone. *Grain.*
3a. **Immersion** — the character's mail is on the character's phone; the game's own voice stays out of it. *Grain.*
3b. **Participation** — employers, courts and authors reach people who are away. The voice at the door is a seat the
polity fills.
4. **Values** — the choice is how much may interrupt you, and it is yours. No count is shown to anyone else, an app
cannot make itself louder, and no number nags at zero.
5. **Continuity** — `notifications` answers through whatever carries the line. In an epoch with no carrier the inbox
still works. Letters stay with paper.
6. **Economy** — a working phone and a useful app gain worth; nothing is charged.
7. **Governance** — an alert cannot be refused. *Criterion:* it protects accounts. *Who:* the executive's publishers.
*Appeal:* the court, as for any act of the executive. The feeds make two institutions' results followable by anyone.

## The drive

### Blocking drive

1. `instant · player` A, new, signs in: no arrival block prints, the bell has no number.
2. `instant · player` B mentions A in a channel while A plays: a line, a toast, the bell's number rises.
3. `staged` A signs out. B replies to A's post, declines one application of A's and accepts another; A's bill carries;
   A's claimed run passes its deadline and nobody reads that board; a calendar reminder of A's comes due.
4. `staged` While A is out, a gift on A's unlinked Twitch identity is credited.
5. `instant · player` A signs in: one block, in the order above, with "Messages 3, Calendar 1".
6. `instant · player` `notifications`, then `messages`: the acceptance, the rejection, the lapsed run (#410), unread.
   Reading one in `messages` clears it in `notifications`.
7. `instant · player` A links Twitch: the standing line prints at once with its real figures, and `standing` agrees.
8. `staged` The gift is reversed: the reversal line.
9. `instant · player` A's phone is switched off. B sends a `dm`. `notifications` refuses with the fix. A switches it on:
   "1 notification waited for you."
10. `instant · player` `notify forward messages on`. B sends another `dm`: it is in both lists. Reading it in one clears
    both. Then `off`.
11. `instant · player` A holds applications for a house: signs in twice without acting, and is told twice. Decides them,
    signs in, and is not told.
12. `staged` A contested case shows for a jury-pool member at each sign-in until it is decided.
13. `instant · player` `notify`: five groups. One change to each of toast, line and quiet, on a kind, an app and a feed;
    every refusal in the transcript.
14. `instant · player` A bill made `quiet` prints nothing live and is in `inbox`.
15. `instant · player` An author's test app, content only, notifies A, who has it, and not B, who does not. A uninstalls
    it and its entries go.
16. `instant · player` The Prime Minister posts `--at-sign-in`: A sees it once, on one character and not on a second.
17. `instant · player` A security alert shows at two sign-ins, survives `inbox read all`, and goes after
    `inbox read <#>` on every character of the account.
18. `instant · player` A publisher outside the executive is refused both.
19. `instant · player` A joins `verdicts` and is refused when posting. A verdict is given: the line arrives. B, who did
    not join, sees nothing.
20. `instant · player` A floor result reaches `floor-results`; forwarded, it is in A's inbox too.
21. `instant · player` A holder sets a channel to `holder` and back to `open`; a reader is refused, then posts.
22. `staged` A command is made to break: the shipped sentence, a reference, and the same reference in `log`.
23. `instant · player` `notify level log error` silences a warning on screen; `log` still shows it.
24. `instant · player` `log save`, then the copy is read back from A's home, and B cannot read it. A guest is refused.
25. `staged` A barred account at the door: its ban and its court notice, and nothing else. A guest sees no news.
26. `staged` On air: A's arrival block, toast, bell number, card and log show nothing private on the overlay.
27. `instant` **Restart the world.** Both lists, what was read, the levels, the forwarding, the feeds joined and the saved
    log are as they were. The session's log is empty.
28. `instant · player` A default follower of an ordinary channel still gets its lines and `@here` after signing in (#399).
29. `instant · player` The phone's home screen, in a browser: every installed app has a tile; one opens by its command, one
    unfolds to its commands; an installed test app appears and goes when uninstalled; the phone switched off shows the fix.
30. `instant · player` With a player inside a circle: a security alert reaches somebody else online and the player inside; a
    `dm`, a mention and a house's message sent to the player inside are said to them and kept, and read after they come out;
    what they say in there comes out.
31. `instant · player` Somebody hooded writes: what the reader sees live, in `messages`, on the card and in `cat ~/phone/<#>`
    names nobody, before and after the hood comes off, and `reply` names nobody.

Walk in a browser: steps 2, 5, 6, 10, 13, 14, 17, 19, 22, 24 and 29 through the bell, the card's two tabs, the settings
panel, the channel list and the log card; and the bell on a mobile width. No new place is made, so there is no light
step.

### Soak drive

`inbox.soak.dirty`: `span` thirty real days drop read entries and keep unread ones (its blocking twin sets the dates);
`span` a long absence loses a seat, and the message is waiting (twin: the absence is set).

## Acceptance criteria

- One arrival block, never seven separate runs of lines.
- Everything a player can turn up, turn down or forward is in `notify`, and nowhere else.
- Nothing told to an absent player is lost by signing in on a second window, a restart or a dead phone.
- A person who gave support and then linked their account is told, once, how much standing it became.
- What waits on a person is shown until it is done.
- A lapsed run is told at the claimant's next sign-in, whoever else has read the board (#410).
- An app that notifies ships with no code outside its own pack.
- An app never reaches somebody who has not installed it.
- Everything on a person's phone can be found and opened from its home screen, with no command known beforehand.
- A person whose command broke can read and keep what happened.
- Signing in takes no longer as channels the person never chose are added to the game (#399).
- No list, count, notice or log line reaches anyone but its holder, on air included.

## Cross-references

- [notification-slate](../slates/client/notification-slate.md) · [chat-slate](../slates/engine/chat-slate.md) ·
  [aether-devices-slate](../slates/engine/aether-devices-slate.md)
- [social-graph](../subsystems/social-graph.md) · [aether-devices](../subsystems/aether-devices.md) ·
  [exchange](../subsystems/exchange.md) · [chat](../subsystems/chat.md) · [messaging](../subsystems/messaging.md) ·
  [diagnostics](../subsystems/diagnostics.md) · [press](../subsystems/press.md) ·
  [standing-ledger](../subsystems/standing-ledger.md) · [client-shell](../subsystems/client-shell.md)
- #410 · #399 · #303 (elsewhere)
