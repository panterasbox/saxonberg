# How the game reaches you (the inbox build) — implementation plan

Executes [inbox-requirements](../requirements/inbox-requirements.md): one system for what reaches a player — the inbox,
the phone's list, feeds and the session log — set with one verb and told on one arrival screen. **Kind:** feature.
**Lead end:** kernel (the platform pack, the law pack and the client follow). Branch `build/inbox`, cut from master
`3eebf88845`. The reuse ledger is the last section of [notification-slate](../slates/client/notification-slate.md).

⚠ **Read "Product gaps" first.** The build does not stop for them (`/build` never stops): each gap names the
**build default** that adds the fewest words, and each is a row or a one-line change if the owner rules otherwise.

---

## ✅ Owner rulings (2026-12-28 — `/build` typed on the seven picks and three placements)

1. **A `broadcast` missed while the phone cannot take it is kept as a notification** (a Messages entry). Channel lines stay
   in their channel's history; distant emotes are dropped. (R3)
2. **Making a channel read-only keeps its followers.** Only a channel that *starts* read-only needs joining. (G8 → D21)
3. **An author's app may notify at four moments:** restored, reachable, a chosen verb used, a client event. (G4)
4. **`messages` with a dead phone is refused**, as `notifications` is. (G7)
5. **A broken command shows its reference only**; the detail is for people allowed to see the error. (G5)
6. **The estate notice is a line at the top of the sign-in screen**, not kept in the inbox. (G2)
7. **Lapsed-run and lost-seat messages come from whoever posted the run, or the business.** (G3)

**Ruled during the build (2026-12-28):**

8. **A private guild's bill: its author is told anyway**, away or not, still a member or not. The line gives the bill's
   number and what happened to it, and nothing else (no title, text, name or tally). Replaces W0's answer 5.
9. **Commerce Act 2.2, a house with no single proprietor** (several owners, or an office): the unpaid-wage message goes to
   **whoever runs the house**, the people who can already manage its money and staff, by the authority that ships. A named
   proprietor is told as planned.
10. **`lint:subcommand-words` rises 72 → 74** for `notifications read` and `messages read`: approved command-sheet words, the case
    `inbox read` was allowed for.
11. **The aether postulate's new wording stands** ("waits unread on their line's list. A sender holds at most 50 lines; past that the
    send is refused.").
12. **A word left out gets a usage line**: `notify level` says *Level of what? notify level <name> toast|line|quiet*, `notify forward`
    says *Forward what? notify forward <app or feed> on|off*. A name with no level keeps *Pick toast, line or quiet.* where it fits.

13. **A `dm` reaches a contact who is signed out** (2026-12-28). Anyone in your contacts, signed in or not; it waits unread
    in their `messages`. A block still holds. Somebody signed out who is not a contact is not found, as today.
14. **A private guild's bill, the words:** "Your bill 7 was seconded." / "Your bill 7 was carried." / "Your bill 7 was
    vetoed."
15. **A lapsed run says one line, present or not:** "The run for Dave lapsed; the escrow went back to them. No harm done."
16. **A house split evenly, so nobody has control:** an unpaid wage is told to every owner tied for the largest share.

**Ruled at review (2026-12-29):**

17. **The sign-in screen is the Office of the Prime Minister's and the press office's**, no other ministry's. A row says
    `signInScreen: true`, and it counts only under `/compact/executive/organization/`. Replaces D15's folder-only rule.
18. **`errors` prints a broken command's reference and finds it** (`errors --ref 7QF2`), by the listing's own rule.
19. **`lint:subcommand-words` rises 74 → 78** for `log`. **The privacy policy's paragraph stands. An app with nothing to
    open keeps a quiet tile.**
20. **`LogMixin` is dropped; `log` reads the frames the server already keeps for a player** (the record layer). Accepted:
    a guest has no log, and the shared 2,000-frame window can push out old lines. `MudlogApi` is master's again: anybody
    may name `to:`, and it prints a message to a player with a level. Replaces D16 and D17, and N3 and H1 with them.
    *How it was built:* the printing level is `NotifyPolicyMixin._logLevel`, beside the person's other levels, and goes into
    a circle and a shade with them. A line under it is told and tagged `attention:quiet`, W8's tag for a quiet feed under a
    name that fits both. `log:line` marks a log line: the input echo has a level **and** a category, so those tags could not
    tell it apart. A broken command's one sentence is itself the log line, on `shell.error`, which no level turns down;
    its detail is asked of `errors`' listing as `log` reads, and is on no frame.
21. **The reboot's broadcasts go through `MudlogApi` at `fatal`**: the countdown, a moved or called-off reboot, the closing
    line. Same words, times and people. *How it was built:* one call with a list of whoever holds a connection. A line said
    to a list is not private, so a streamer's screen shows these as it did.

22. **In `log`, a broken command reads as the sentence printed**, not *wear broke*. **A guest typing `log` reads "A guest
    has no log."**, and their reference carries no "(`log`)".

**Ruled after the merge (2026-12-30 — "yes to all, land the inbox first"):**

23. **`lint:set-scans`:** a sparse index on `diagnostics.ref`, read through `DiagnosticApi.withReference`; the other three reads are
    listed, in a commit of their own.
24. **`lint:ceiling-rises`** stays red for this MR by c097e57383 and 36a1cc8a8b. Both rises were the owner's; both commits are older than
    the gate, which replays history. **Accepted.**
25. **News lost in a crash** between an act and its filing: **accepted** (the first audit's 12).
26. The character screen's *Since you left* reads "What you missed is waiting when you enter."
27. Help: "Your inbox keeps 500 entries; when it's full, ones you've read go first.", and `notifications` alike.
28. **A channel line typed inside a circle does not leave it.** Left as it is.

The inbox lands before food and drink (!936).

Placements: **H1** the session log on every played body, never an NPC (replaced by ruling 20) · **H2** per-kind loudness on `NotifyPolicyMixin` ·
**H3** notification settings on every `App`.

**Not in the list the owner approved, so still build defaults — name each in the MR:** G1 (the feed reuses the shipped
`office-ticker-elected` sentence for an election), G6, G9, G10, G11.

### Read against build-1's religion plan

The owner held this build for that plan. It is pushed (`docs/plans/religion-plan.md` on `build/religion`) and
**nothing conflicts**: it changes none of HasLine, AetherHost, AetherHosted, App, MessagesApp, CalendarApp or Comms, and
Books sends no notifications. Shared files are additive on both sides: `PrimaryAvatar.yaml` `installedApps`, `Cards.ts`,
`CardPayload`. It does not say how an app names what opens it, so `opens` (D26) is ours and Books adds one line to its row,
whichever lands second. Its D4 changes who may read a document: re-run steps 6, 24 and 27 if it lands first. The owner took
one piece of the screens design into this build, the phone's home screen (W10b, D26); the rest stays in
`docs/slates/client/screens-and-channels-slate.md`.

## Product gaps (P16) — the owner's, not the plan's

Each is something a person perceives that the requirements' surface does not settle. ⭐ **G2, G3, G4, G5, G7 and G8 are
ruled above, and the ruling wins over this table's last column** (G8's default was the opposite).

| # | the question | what each answer means | build default until ruled |
|---|---|---|---|
| G1 | **What does `floor-results` print for a certified election?** The requirements list it among the feed's events and say the feeds print the crawl's sentences. The crawl has four rows (`floor-crawl-certified-itself`, `-certified-speaker`, `-vetoed`, `-enacted`) and no election line; nothing calls `StreamApi.offerRealmLine` for an election. | a new sentence (the owner writes it) → a fifth crawl row, on the crawl too · or elections stay off the feed for now | **the shipped `office-ticker-elected` sentence** ("The {{ body }} elected {{ name }} as its {{ seat }}."), on the feed only; no new words |
| G2 | **Where on the arrival screen is the estate line** ("You were away long enough for your estate to pass…")? The requirements say it is "told on the arrival screen itself" and name no section and no kind (`estate` is not in the kinds list). | a News entry → it needs a kind name for `notify level`, and it waits in `inbox` · a bare line above the block → no kind, never in `inbox`, told only to the arriving connection | **a bare line printed directly under the in-force lines**, shipped words, not an inbox entry |
| G3 | **Who is the sender of the lapsed-run message and the vacated-seat message?** Both are Messages (step 6; Estate Act note). `messages` prints `<sender> · 2h   <text>`; the transcript shows only `Dave's Bar` and people. | the issuer / the house → an NPC or a person's name can sit in the sender column of a message nobody sent by hand · a fixed office name | **the run's issuer as its record names it; the organization whose seat was vacated**; the wage message's sender is the house |
| G4 | **What may a content-only app's row say for *when* a notification is sent?** "The author says when" and step 15 is content only. | the trigger vocabulary is author surface. Any word list here is a product decision | **the four hooks an app already has** — `restored`, `reached`, `acted: <verb>`, `client: <key>` (`AetherHosted`); nothing new is invented. The drive's test app uses `acted: <verb>` |
| G5 | **What does the detail line under a broken command say to someone who may not read the diagnostic?** The transcript has a placeholder. | a fixed sentence (new words) · no line at all | **no detail line** for a person the `errors` gate would refuse; the row `log-detail-withheld` does not ship |
| G6 | **Which kinds does the arrival screen count instead of printing in full, and what does the count line say for followed threads?** The transcript counts mentions and replies ("2 mentions, 1 reply.") and prints bills and standing in full. The shipped digest also says "N followed threads with new posts". | this is one more thing a kind row says (author surface: `atArrival: line \| count`) | **`mentions`, `replies`, `followed` count; every other kind prints**; the followed part keeps the shipped digest's words |
| G7 | **Does `messages` refuse without a working carrier, as `notifications` does?** The transcript shows the refusal for `notifications` only; Messages rides the field today and is never gated on reach. | refuse → reading old messages needs a charged phone · allow → `messages` shows what `notifications` hides | **refuse with the same shipped row**, `app` = Messages (one read door for one list) |
| G8 | **Is a channel its holder turns read-only with `chat posting` a feed** — so that nobody follows it until they join? The top table defines a feed as "a read-only channel you follow" and the defaults say "Nobody follows a feed until they join it". | yes (the literal reading) → flipping `holder` drops every default follower until they `chat join`; flipping back restores them · no → "feed" is a second fact a row states, and `chat posting` changes posting only | **yes, literal**: the follow default is derived from posting (D21). ⚠ Step 21's "a reader" must have joined |
| G9 | **What does `notifications read <#>` print for an entry that is not a message?** The transcript shows the message shape only. | — | `<App>, 3h ago: <its words>` — the message shape with the app's name |
| G10 | **Does `notify` print a group that has nothing in it** (no feeds joined)? | — | **left out**, the arrival screen's rule |
| G11 | **`log`'s clock**: whose time is `10:02`? | server wall time · the reader's local time (the client formats) | the convention `chat history` ships; the frame carries the timestamp so the log card formats locally |

**Requirements that cannot be built exactly as written, or disagree** — see *Risks & opens* R1–R4.

---

## Grounding

Verified by opening the file on `build/inbox` @ `195834e0ee` unless marked **(unverified)**. Paths are under
`packages/server/src/mud/` unless they start with `packages/` or `docs/`.

**Arrival.**
- `lib/character/Avatar.ts` `enter()` (line 1142). After `markSessionStarted` it runs, in order: the reboot line
  (`AppApi.scheduledReboot`, sent to the arriving **interactive**, 1197–1210) · `this.owedNotices()` (Citizen's
  sanctions, topic `shell.error`) · `EmploymentApi.owedHiringNotices` · `CourtApi.owedNotices` · `FloorApi.owedNotices` ·
  `ContractApi.owedNotices` · `flushHeld()` · `notifyAppsReached()` (ends 1268). Guests skip hiring, floor, contracts.
- `announceSessionPresence` (1655–1708) fires, un-awaited: `PlayerApi.touchEstate(key, {returning:true})` and, when not
  a reconnect and not a guest, `inboxDigest()` on topic `session.inbox`.
- `enter` runs for **every** connection that takes a body: `Login.playCharacter` (`platform/idea/Login.ts:560`) calls
  it after `PlayerApi.loadAvatarForUser`, resident body or not. `markSessionStarted` reads `sessionActive` to tell a
  first entry from a reconnect or second window. ⚠ The docstring above `enter` ("one call per session-start, not per
  connection") is stale. Other callers: `Login.ts:329,337` (guests), `EmbodyController.ts:788`, `SandboxLogic.ts:421,489,643`,
  `ConditionLogic.ts:805,1362`.
- The barred door: `Login.ts:256–271` words the ban, then `CourtApi.owedNotices('account:<userId>', null)` and returns
  with no roster. No body exists there.
- `PlayerLogic.touchEstate` (`platform/idea/api/PlayerLogic.ts:462`): at a return it tells, live, the escheat line or
  the vacated-seats line (`EmploymentApi.vacate`). Nothing is stored.

**The told-once marks.**
- Hiring — `platform/idea/api/EmploymentLogic.ts`: `seat.toldApplicant` (set at `recordAppointment` 3307/3334, the
  decline 4443, the owed read 4506), `hire.data.toldAuthority` (`tellAuthorities` 4075, the owed read 4521),
  `owedHiringNotices` (4457). `waitingFor(reader, org?)` (4239) is already a pure read over the `awaiting` card key.
  The `hire` kind declares both marks (`packages/content/platform/content/kinds/hire.yaml`).
- Court — `platform/idea/api/CourtLogic.ts`: `toldFiled`, `toldOutcome`, `toldModerator[]`, `toldJury[]`; set at file
  (139), plead (275–279), verdict (401–404), lapse (612–614), contest (703–716); read in `owedNotices` (497).
  The accused is keyed by **account** (`respondentKey` = `account:<userId>`), the moderator by **playerId**.
- Floor — `platform/idea/api/FloorLogic.ts`: a `told` `BillEvent` appended by `append` (2094–2103) and `owedNotices`
  (1767); `noticesOf` (2181) re-derives every notice a bill ever owed; `tellAuthor` (2212) tells a connected author.
  D218: an author off the body's readers is told nothing. Bills belong to **any** body (a guild's too).
- Contracts — `platform/idea/api/ContractLogic.ts`: `lapsesOwed` set in `releaseClaim(record, true)` (703), unwound in
  `revertClaimStake` (725), read and cleared in `owedNoticesImpl` (769). `expireStale` (809) lapses lazily;
  `ContractRecord.findActiveByClaimant` exists (used by `activeClaims`, 3479). **#410** (read on GitLab): sign-in never
  lapses the claimant's own overdue claims.
- Every producer also tells **at once** when a body is in the world; those sites are listed above.

**The shipped inbox.** `platform/idea/api/SocialLogic.ts` 829–1172: `NoticeSpec`, `noticeImpl`, `inboxOfImpl`,
`markInboxReadImpl`, `inboxDigestImpl`; documents of kind `notice` at `/home/<playerId>/inbox/<n>` (or
`inbox/thread-<id>`), cap 500, read entries drop at 30 days, one `SerialQueue` per home, `wipedWithAccounts`.
`lib/social/Notice.ts` hard-codes four kinds and their sentences in `line()`. `KEPT_KEEPERS.notice` = `SocialLogic`
(`api/document.ts:215`). `SocialApi.notice` (`api/social.ts:239`) is gated to `ForumsLogic`, `ChannelCatalogue` and a
`CommsMixin` sender filing a mention of their own; five call sites. The reads are methods on `SubjectSubscriberMixin`
(`lib/forum/SubjectSubscriber.ts`), composed only on `Avatar`. `platform/idea/source/InboxSource.ts` pushes
`{unread, mentions}`; the client stores it (`packages/client/src/store/index.ts:446`) and draws it nowhere.
`DocumentApi.fileKept` takes `readers` in the filing turn; a kind indexes a field with `index: <key>` and
`findKept(kind, key, q)` reads by it (`follow.yaml`, `hire.yaml`).

**The phone.** `lib/augmentation/HasLine.ts` (on `Avatar` only): `lineReach`, `appRefusal`, `alert` (gated
`AnAppOnIt`: the caller composes `AetherHostedMixin` and the person hosts it), `uninstall`. `AetherHost.ts`: apps are
re-cloned from `installedApps`; an app's `runtimeState` fields persist nested under its row path and **die at
uninstall**; hooks `onRestored · onPersonActed · onClientFact · onReached`. `platform/idea/App.ts`, `MessagesApp.ts`
(gives `dm`, `reply`, `broadcast`, `chat`; `ridesField`, `floor`), `CalendarApp.ts`. `lib/comms/Comms.ts`: `tell()`
(the dm), `heldInbound` / `heldInboundLost` (persisted frames, cap 200), `holdIfUnreachable` (called from
`Avatar.filterMessage`, 1912) holds **every** aether frame — channel lines too — and `flushHeld` (560) replays them
under "While you were away…". `heldOutbound` is the *Sending what you held* half. A store listing is a document
(`kinds/paper/app-listing.yaml`), so an app with no class of its own is rows.
- ⚠ A line's state is in `holder_snapshots`: nothing can be written to it while the body is unloaded.

**The log.** `api/mudlog.ts` + `platform/idea/api/MudlogLogic.ts`: six level statics, **no gate**, `opts.to` takes any
Sensor; the frame goes on `shell.diagnostic` with `level:` / `category:` tags; nothing is kept. Callers:
`EvalScript.ts:272`, `EvalController.ts:255`, `ShellLogic.ts:359,435` (both pass `to: giver`), `DiagnosticLogic.ts:219`
(`to:` a maintainer), `lib/belief/BeliefStore.ts:1036`. The same topic is used by the command echo
(`lib/command/CommandGiver.ts:1392`, payload `kind: 'issued'`), `PingController`, `ErrorsControllerBase`,
`GitControllerBase` — none of them through `MudlogApi`. `CommandLogic.reportFailure`
(`platform/idea/api/CommandLogic.ts:1071`) records a diagnostic fire-and-forget (`DiagnosticApi.record` returns
`void`) and says the row `went-wrong` / `content-error`. The record layer (`docs/subsystems/record-layer.md`) stores
delivered frames per player, skips guests, survives a restart and has a 2000-frame window over everything.

**Channels.** `platform/idea/catalogue/ChannelCatalogue.ts`: `postToChannel` → `SubjectApi.mayPost` (any reader may
post: `SubjectLogic.ts:236`) → `fanOutPost` (needs a Sensor speaker). A person follows every readable channel by
default (`subscriptionsOf`, 1326: `followed` is true unless stored false). `comeIn` (239) walks every live `tunedIn`
record at each sign-in and asks `audienceOf` for each — **#399** (read on GitLab; the issue names two correct shapes).
`sharesChannel` (294) reads `listedOn`. A holder's channel setting is `setAnonymity` → `SubjectApi.light(actor, path,
'open-chat', {anonymity})`; the view is `chat anonymity` in `…/cmd/social/gathering/chat.yaml`. `chat join` writes a
kept `follow` record indexed by `place` (`kinds/follow.yaml`), so a channel's stored followers, offline included, are
one indexed read (`SubjectLogic.followersOf`, 481). Channel history is an in-memory ring.
- The public lines: `CourtLogic` emits `Events.CourtVerdict` with the row `court-verdict-ticker` (410–418; one
  listener, `StreamLogic:804`); `FloorLogic.crawl` (2224) words four `floor-crawl-*` rows into
  `StreamApi.offerRealmLine`, only for a body that `crawls()` (a body of the Compact, `lib/governance/Body.ts:255`).

**Standing.** `platform/idea/api/StandingLogic.ts`: `accountChangedImpl(userId)` (2795) re-answers every holder the
account names and knows each holder's answer before and after; `onLoginImpl` (2823); `reverseImpl` (1934); `tellSelf`
(985) tells a loaded body only. **(unverified: the gift write's call site and the exact figures a line carries —
read `recordGift` and `grantDeed` (1906) in W7 before coding.)**

**Press.** `…/cmd/system/press.yaml`: `post`, `edit`, `retract`, validator `requiresPublisher`; `--kind` already exists
(`changelog | decision | event | notice | repost`). Releases are `release` documents read by
`findByKey('release','date',…)` (`PressLogic.ts:407`). The Compact's press office row is
`packages/content/platform/content/compact/executive/organization/press.yaml`.

**Settings.** `lib/social/NotifyPolicy.ts` holds `_notifyRules` (persisted) and one setting. Settings are fixed,
schema-declared keys every one of which the `settings` verb can change (`docs/subsystems/shell-environment.md`).

**Law.** `packages/content/compact-law/content/law/court-act.yaml` 5.1 (line 157) and 5.2; `commerce-act.yaml` 2.2
(line 122). **Commerce Act 2.2, found:** `refuseWage` (`EmploymentLogic.ts:2377`) tells the proprietor only when
`StuffApi.findByTemplatePath(proprietorKey)` returns a loaded Avatar. **An absent proprietor is told nothing**; the
arrear is on the book. So the requirements' message is owed. **(unverified: whether `findByTemplatePath` finds a
player proprietor at all — `getProprietor()` may hold an identity path; W0 checks.)**

**The client.** `packages/client/src/components/frame/{Frame,MobileFrame,Toast}.tsx`,
`components/settings/SocialNotificationsPanel.tsx`, `components/chat/ChannelList.tsx`, `components/cards/*`,
`lib/stream/onAir.ts` (`useOnAir`). The no-bell rule: `docs/subsystems/client-shell.md` 150 and 371, asserted at
**three** sites, not two: `frame/__tests__/Frame.test.tsx:106`, `frame/__tests__/MobileFrame.test.tsx:146`,
`e2e/tests/mobile-chrome.spec.ts:141`. `CardId` is a closed union in `packages/types/src/index.ts:1282`.
**(unverified: the panel's internals, `CardApi.open`'s live-card contract, the server's on-air redaction path.)**

**sweep-2 (`origin/build/sweep-2`, !937, merge-base `c1b801781b`).** It moves `enter` and the whole block above,
unchanged, into `PlayerMixin.enter` in a new file `lib/connection/Player.ts` (lines 388–470 there), and
`announceSessionPresence` with it (878–896). It does not touch `comeIn`.

**Staging tools that exist.** `testharness clock-advance | wall-advance | sanction-clock | standing-history | pool |
setting` (`…/cmd/system/testharness.yaml`); drives `hiring.dirty`, `court.dirty`, `floor.dirty`, `capital-faucet.dirty`,
`standing-make-play.dirty`, `aether-devices.dirty`, `forums`, `failure-model`, `failure-model-content.dirty`,
`public-calendar.dirty`, `broadcast.dirty` under `packages/wire/tests/`.

---

## ⭐⭐ New substrate

The goal was a short list. Everything else in the build is a generalization or a deletion.

| # | what | ledger row | P10 · P11 · P12 · P13 (P17 where it sends) |
|---|---|---|---|
| N1 | **`news` document kind** — one row per kind of news at `<root>/news/<kind>` (`name`, `scope: character \| account`, `default`, `words: [reason codes]`, `producers`, `atArrival`) | *genuinely new* — searched `kinds/`, `ReasonCatalogue`, `ReadingCatalogue`: nothing says "which sentences are one kind, whose it is, how loud" | P10 a document, read by path on use and listed with `findByKey`; **no catalogue class, no Api** · P11 n/a · P12 not a reason row: a reason is one sentence, a kind groups several and carries a default · P13 n/a |
| N2 | **`news-mark` document kind** — one record per account: `headlinesSeenAt`, `alertsRead[]` | *genuinely new* — the ledger says "read since last seen"; searched `User` (holds no state, and has only a whole-record save: P24), `_readMarks` (per body) | P10 a document · P12 not a `notice`: it is a cursor, not an entry · kept by `SocialLogic` under a home, found by the `account` card key |
| N3 | ⛔ *dropped, ruling 20* · **`LogMixin`** (`lib/shell/Log.ts`, `Mixins.Log`) — this session's log lines, the printing level, `log` | *generalize* the `MudlogApi` row: "keep this session's lines" needs a place to keep them | P13 header: *"a person's log of this session: what the machinery told them about their own commands"* · P21 a ring, a level, two verbs and a fork slice are a concern, so a mixin and not members on `Avatar` · count below |
| N4 | **`log` document kind** — a saved log under `~/logs/` | ledger: "a kind of its own only if no shipped kind fits". **Conditional**: W9 first reads what `write ~/x` stores; if a plain shipped kind fits, N4 is not made | P10 a document |
| N5 | **Api statics on `SocialApi`** — `notification`, `arrival`, `doorNotices`, `clearApp` (table below); `notice` changes signature | *generalize* row 1 and row 14 | each has a gate, below · P12: `notification` is not `notice` — different list, different gate, and a reviewer must be able to read each gate alone |
| N6 | **`ChatApi.announce`** — a line posted to a read-only channel as its holder | ledger: "the game posting to a channel … reuse the lines and events" | P17: **no new event**; the audience is the channel's tuned-in members, the existing fan-out · P11: callers pass a path; the catalogue decides |
| N7 | **`chat posting`** — the `posting` field on a subject's `open-chat` surface | ledger: "build the design" (the chat slate's `postPermission`) | sits beside `anonymity`, same setter, same gate |

**P2 counts for the one new mixin (N3).** Composed by: one class (`ShelledCharacter`, so the three played bodies —
primary, shade, holodeck). Will ever use it: all three; every player whose command breaks or who runs `eval` holds
lines, guests included. Nearest existing mixin: `EnvironmentMixin` (the session store). They cannot be one: that mixin
is a settings keyspace every key of which `settings` can change, and a ring of lines with its own verb is not a setting.
No NPC composes `ShelledCharacter`, so NPCs carry no log with no guard.

**Not made, deliberately:** a `NotifyApi` (the slate deferred it; `SocialApi` already owns `notify` and the inbox), a
second store for the phone (D1), a store or collection for account news (D2), a catalogue for kinds, a "waiting on you"
protocol (two consumers; D9), a session-log registry, a new event, a new top-level path root, a new collection.

---

## ⭐⭐⭐ The surface, by kind

### Api statics

| static | gate — what it checks, exactly | P34 · P35 · P36 for reads |
|---|---|---|
| `SocialApi.notice(recipient, { kind, reason, facts, from?, anonymous?, place?, thread?, excerpt?, keep? })` — *signature generalized* | **(1)** the caller is a **module** — never an eval, a script or a controller root; **(2)** `kind` is a path to a `news` row that carries a `sourcePack` stamp (a pack shipped it; a document a player wrote at a path they hold is refused); **(3)** one of the row's `producers` is the caller (its module id; an entry naming a mixin, `…#CommsMixin`, is a caller that composes it **and** files only as itself, `from` = the caller — re-planned in W0), and that entry lies under the row's own root (the platform's rows may name `/platform/**`, `/lib/**`; a pack's only its own root — P38); **(4)** `reason` is in the row's `words`; **(5)** `recipient` is an avatar identity path for a `character` kind and a user id for an `account` kind. The caller's module id is taken at the Api face and handed to the logic by the Api, never by the caller. ⚠ If the Api face cannot name its caller (W0 checks), the gate becomes a resident `kind → producer` index warmed when a pack installs — **never a kernel table** (P25) | write |
| `SocialApi.notification(identity, { app, key, facts, from? })` — a phone entry | `AnyOf` of three, each bounded by its arguments: **(a)** the person's own line: `FromMixin(HasLine)` + `SelfSubject(0)` — reached only through `HasLineMixin.takeNotification`, whose own gate is `AnAppOnIt` **and** `args[0] === caller` (an app files only as itself, only on a line that hosts it); **(b)** the kernel's message producers `EmploymentLogic`, `ContractLogic`, `PlayerLogic`, and only with `app` = the Messages row; **(c)** a `CommsMixin` sender, only `app` = Messages and `from` = the caller's own identity (the shipped mention gate's shape). Inside: the `key` must be declared in the app row's `notifications`, read **from the row at the act**, never from what the caller passed (P29) | write |
| `SocialApi.clearApp(identity, appPath)` | `FromMixin(HasLine)` + `SelfSubject(0)`; called by `HasLineMixin.uninstall` | write: deletes that app's entries only |
| ~~`SocialApi.arrival`~~ → `SubjectSubscriber.tellArrival(interactive, since)` (W4's note) — composes and prints the block | `FromMixin(SubjectSubscriberMixin)` + `SelfSubject(0)` (the shipped `InboxOwnerCallers`): a person's own arrival. Works unchanged from `Avatar.enter` and from sweep-2's `PlayerMixin.enter` | P34 the holder's lists and marks · P35 nothing is cached; every part is read at the call · P36 below |
| `SocialApi.doorNotices(userId)` — the barred door | `FromModule('/platform/idea/Login')` | P34 the account's court entries · P35 written at the court's own acts · P36 one indexed read by `account` |
| `ChatApi.announce(channelPath, reason, facts)` | `FromModule` of `CourtLogic` or `FloorLogic`; inside, the channel must lie **under the calling institution's own path** and be `posting: holder` | write |
| `EmploymentApi.waitingOn(person)` · `CourtApi.waitingOn(accountKey, person \| null)` — worded "waiting on you" lines | `FromModule(SocialLogic)` | P34 the hire records' and the cases' own state; the methods live with their keepers · P35 **derived at each read, never stored**, so no event is needed and none can be missed · P36 hires: one indexed read of the `awaiting` card plus one authority question per distinct authority — ⚠ grows with the **world's** waiting hires, not the person's; this is the shipped cost of every sign-in today and is unchanged per call, but `inbox` and the card now ask it too (R6). Court: one indexed read by `respondentKey`, and one by `state = contested` for a pool member |
| `MudlogApi.*` — `opts.to` | **narrowed**: `to` is honored only from `DiagnosticLogic` and `ShellLogic`; any other caller reaches the running command's giver and nobody else (D17) | — |
| `DiagnosticApi.record` | unchanged gate; the diagnostic gains a caller-supplied `ref` | — |

**Retired statics:** `EmploymentApi.owedHiringNotices`, `CourtApi.owedNotices`, `FloorApi.owedNotices`,
`ContractApi.owedNotices`.

### Mixin methods

| method | mixin (hosts today) | why here |
|---|---|---|
| `inbox()`, `readInbox(which)`, `inboxState()` — *widened to the generalized record*; `inboxDigest()` **deleted** | `SubjectSubscriberMixin` (Avatar) | unchanged home; nothing is added to it |
| `notifications(app?)`, `readNotifications(which, app?)`, `takeNotification(app, key, facts)`; `notifications` verb contributed | `HasLineMixin` (Avatar) | the header: *"this person has a line … and reaches it through what they bear"*. The list is the line's; reading asks `lineReach` |
| `notify(key, facts)`; fields `notifyLevel`, `forwardedSince`; authored `notifications` | `App` | P2's rule for an opt-in capability: an app's level and forwarding live **on the app**, die at uninstall, and a person without the app holds nothing of it |
| `messages` verb contributed | `MessagesApp` | it is the Messages app's view of the line's list |
| `newsLevel(kind)`, `setNewsLevel(kind, level)`; field `_newsLevels` | `NotifyPolicyMixin` (Avatar; NPCs that opt in) | header: the per-character attention rules. A kind's level is attention by *what*; the who-rules are untouched |
| `level?`, `forward?` on the stored subscription | `SubjectSubscriberMixin._subjectSubscriptions[path]` | the person's per-channel choices already live in that record |
| `logLevel()`, `setLogLevel(level)` (the level); `RecordApi.sessionLog()`, `saveSessionLog(name)`, `sessionStarts`, `sessionEnds` (the lines) | `NotifyPolicyMixin`; the record layer (ruling 20) | — |
| `posting` on the `open-chat` surface; `isReadOnly()` | `Subject` (value class) | beside `anonymity` |

### Protocols / interfaces
None new. `AetherHosted`'s four hooks gain no member. A "waiting on you" protocol is **not** made (two implementers).

### Value classes
`Notice` (`lib/social/Notice.ts`) stays the one value over a stored entry; it loses its four hard-coded sentences
(`line()` words through the entry's reason row) and gains `list`, `app`, `account`, `reason`, `facts`.

### Documents, kinds and catalogues
`notice` (widened), `news` (N1), `news-mark` (N2), `log` (N4, conditional), `follow` (+ `forward`), `hire` (two fields
removed), `case` (four fields removed), `subject` (surface field), `app` rows (+ `notifications`), `release`
(+ `atSignIn`; `kind: security`). Documents, not Ideas: nothing here has behavior.

### Fields, per host

| field | host | lands in | reset | empty on | names another's thing? (P38) |
|---|---|---|---|---|---|
| `list`, `app`, `reason`, `facts` | `notice` | `content` documents under a home | wiped with accounts (`wipedWithAccounts`), as today | never | `app` is a row path, checked installed at filing |
| `account` (indexed) | `notice`, `news-mark` | same | same | on every character-scope entry — by design: it is how the account's entries are found | a user id; the gate's check (5), and the read is asked only for the reader's own account |
| `_newsLevels` | `NotifyPolicyMixin` | `holder_snapshots` | wiped nightly | on everyone who never changes a level | keys are `news` row paths |
| `notifyLevel`, `forwardedSince` | `App` | nested in the host's snapshot | same | on every app never touched | no |
| `level`, `forward` | the stored subscription; `forward` mirrored on the kept `follow` record | snapshot; `content` | both go with the accounts | on every ordinary channel | the channel path the person already follows |
| `_logLevel` | `NotifyPolicyMixin` (ruling 20) | snapshot | wiped nightly | — (has a default) | no |
| `posting`, `follow` | subject surface | the `subject` document | as subjects are | every channel but the feeds | set by whoever holds the pen at the subject's path, asked in `SubjectApi.light` (shipped) |
| `producers`, `words` | `news` row | pack content | — | — | gate checks (2)–(4) |
| `notifications` | `app` row | pack content | — | most apps | the words are the row's own; `runs` is a command line the **reader** runs as themselves |
| `ref` | `diagnostics` row | `diagnostics` | per its schema doc | on rows not from a broken command | no |
| `atSignIn` | `release` | `content` | kept | most releases | the publisher is asked at the act (D15) |

No kept collection mirrors a wiped one: every entry and mark is a home document and goes with the accounts. ⚠ `release`
documents are kept while `news-mark` is wiped, so after a wipe a headline could show again; the newcomer floor (D14)
bounds it to releases newer than the account.

### Retired
`Seat.toldApplicant` · `Hire.toldAuthority` · `Case.toldFiled / toldOutcome / toldModerator / toldJury` · the `told`
`BillEvent` and `Ledger.told()` · `ContractRecord.lapsesOwed` · the four `owedNotices` doors and their Api statics ·
`SubjectSubscriber.inboxDigest` and `SocialLogic.inboxDigestImpl` · `NoticeKind` / `NOTICE_KINDS` and `Notice.line()`'s
switch · `CommsMixin.heldInbound`, `heldInboundLost`, `HELD_INBOUND_CAP`, the inbound half of `flushHeld` and its
"While you were away…" line · the seven-step block and the digest in `Avatar` · the live estate and vacancy lines'
`MessageApi` sends in `PlayerLogic` (they become G2's line and a message) · the three no-bell assertions and the two
doc paragraphs.

### The command layer

| command (the sheet's) | view | controller | notes |
|---|---|---|---|
| `inbox`, `inbox read` | `…/cmd/social/people/inbox.yaml` (exists; help rewritten) | `inbox/InboxListController`, `InboxReadController` (exist) | `opens_card: notifications` |
| `notifications`, `notifications read` | new `…/cmd/device/notifications.yaml` | new `…/idea/cmd/device/notifications/Notifications{List,Read}Controller` | contributed by `HasLineMixin`; reach is asked by the mixin's read, not the controller |
| `messages`, `messages read` | new `…/cmd/social/speech/messages.yaml` | new `…/idea/cmd/social/speech/messages/Messages{List,Read}Controller` | contributed by `MessagesApp`; same mixin read with the app named |
| `log`, `log save` | new `…/cmd/shell/log.yaml` | new `…/idea/cmd/shell/log/Log{List,Save}Controller` | contributed by `NotifyPolicyMixin`, beside `notify`; `opens_card: log` |
| `notify` (list), `notify level`, `notify forward` | `notify.yaml` (exists) + two subcommands | `notify/NotifyListController` (widened), new `NotifyLevelController`, `NotifyForwardController` | the name is resolved in `SocialLogic` (D12); controllers word the answer |
| `chat posting` | `chat.yaml` + one subcommand | new `chat/ChatPostingController` | `chat anonymity`'s twin |
| `press post|edit … --at-sign-in`, `--kind security` | `press.yaml`: one boolean option; `kind`'s description gains `security` | `PressPostController`, `PressEditController` (exist) | the refusal is `PressLogic`'s |

Every refusal in the transcript is a reason row under `packages/content/platform/content/reasons/notify/` (new folder,
well under 25 files) — listed in W3, W8, W9. Controllers return `this.refuse(context, answer)`; none decides (P5).

### Names
`news` (kind) — checked against `kinds/`: free; `release`'s card is called "news" (`CardId 'news'`), so the **card ids
are `notifications` and `log`**, never `news`. `notification` (Api static) vs `notify` (verb) vs `notice` (kind): three
near-words; the rule is *notice = an entry, notification = a phone entry, notify = the verb*. The log and `MudlogApi`:
"Mudlog" is never shown to a player (requirements) and the Api keeps its name. `posting` vs `mayPost`: fine. The
verbs `messages`, `notifications`, `log` are taken here (religion's reader app is told in *Collisions*).

---

## ⭐⭐ Shared mechanisms changed — the census

Three, as the requirements name them. Each consumer has a drive step.

**1 · How a notice is filed** (`SocialApi.notice`, the `notice` record).

| consumer | where | drive step |
|---|---|---|
| a channel mention, `@channel`, `@here` (`keep: false`) | `ChannelCatalogue.ts:771` | 2, 28 |
| a forum mention, a reply, a followed thread | `ForumsLogic.ts:1130,1136,1146` | 3 (the reply) + `forums.wire` re-run |
| a mention in a dm | `Comms.ts:425` | 10 (the dm) + `aether-devices.dirty` re-run |
| the inbox reads and counts | `SubjectSubscriber`, `InboxSource`, `connection-established.inbox`, the client store | 1, 2, 5 |
| the block rule (`blocksSender`) and the place rule (`readsPlace`) | `SocialLogic` | kept as they are for kinds that carry a `from` / `place`; a unit test per rule |
| **row queries of fields that move** (P20) | `hire.yaml` (`toldAuthority`), `case` kind, `notice.yaml` | none query them: grep `toldApplicant\|toldAuthority\|toldFiled\|toldOutcome\|toldModerator\|toldJury\|lapsesOwed` must end at 0 (W5's ratchet) |

**2 · How a held message waits** (`CommsMixin.heldInbound`, `holdIfUnreachable`, `flushHeld`).

| consumer | what happens now | drive step |
|---|---|---|
| a dm to a person whose phone cannot take it | not held: filed unread on the phone's list; "N notifications waited" when it can be read | 9 |
| a **channel line** to that person | not held and not filed: it is in the channel's history (the requirements' table) | 9, extended: a channel line sent while the phone is off is not replayed |
| a `broadcast` | filed unread as a Messages entry, like a dm (owner, pick 1) | 9, extended: a broadcast sent while the phone is off is in `messages` |
| a remote emote | dropped while unreachable (owner, pick 1). ⚠ Today it is replayed | 9, extended |
| a forum notice toast | filed already; unchanged | 2 |
| `heldOutbound` (*Sending what you held*) | **unchanged** | `aether-devices.dirty` re-run |
| `Avatar.filterMessage` | still asks the comms first; the answer is "drop", never "hold" | — |
| the snapshot | `heldInbound` leaves the record; pre-alpha, no shim (P22: `holder_snapshots` wipes nightly) | 27 |
| **walks** (a host's composition changes where things live) | none: no class gains or loses a containment mixin | — |

**3 · Who may post to a channel** (`SubjectApi.mayPost`).

| consumer | where | drive step |
|---|---|---|
| a channel line | `ChannelCatalogue.postToChannel` (464) | 19, 21 |
| editing a line | `ChannelCatalogue.ts:875` | 21, extended: a reader cannot edit their old line on a channel turned `holder` |
| a forum post on the same subject | `ForumsLogic.ts:1250` | ⚠ `posting` is the **chat surface's** fact (`open-chat`), so a board on the same subject is unaffected; a unit test pins it, and `forums.wire` re-runs |
| `chat list`, the client's channel list and composer | the forum source's channel rows gain `readOnly` | 19 (walk) |
| the follow default (D21) — `subscriptionsOf`, `comeIn`, `tunedInMembers`, `getSubscription`, `followersOf` | `ChannelCatalogue`, `SubjectLogic` | 19, 21, 28 |
| `sharesChannel` (person tips) | `ChannelCatalogue.ts:294` ← `ProfileLogic` | 28, extended: a person tip between two people on one channel answers right after one of them signs in |

**Also changed, and censused because they are read widely:** `MudlogApi`'s recipients (six callers, listed in
*Grounding*; step 22–23) and `Avatar.enter` (nine callers; steps 1, 5, 25, and a holodeck crossing re-run from
`sandbox` drives).

---

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** Filed private entries: the `notice` document. Worded lines: reason rows.
  Counts: `InboxSource`. Reach: `lineReach`. A holder's channel setting: `chat anonymity`. Offline followers: the kept
  `follow` record. Public result lines: the crawl rows. Per-person log recipient: `MudlogApi`. All reused.
- **C2 — unifying, or a new head?** *Replaces X, and X is deleted in this build:* the four told-once doors (W5), the
  login digest (W4), the inbound hold (W2), the estate's live lines (W5), the hard-coded notice sentences (W1).
  **Survivors, named:** (a) the **live** "someone applied" walk (`tellAuthorities`, over `connectedAvatars`) stays as a
  present-tense line with its mark removed — not a second door to absence, which is the waiting read; sweep-2's
  `player.online` index retires the walk. (b) `Citizen.owedNotices` stays, called by the arrival composer: it is the
  "in force" read. (c) `Events.CourtVerdict` and `offerRealmLine` stay for the overlay; the feed post sits beside each
  in the same function. Two paths to one sentence, both fed from one worded line — R5. **The family question:** the
  inbox and the phone's list are one store (D1), not a new sibling of `notice`.
- **C3 — generic names.** `news` (a kind of news) and `news-mark`; `notice` already carries "an entry".
- **C4 — look-alikes after this build.** `news` rows beside `reason` rows (a kind cites reasons — intended);
  `notifications` on an app row beside `news` rows (the same idea for the phone, declared on the app because an app is
  opt-in and its author untrusted — intended, D8); `SocialApi.notice` beside `SocialApi.notification` (intended, gates);
  the session log beside the record layer's frame store (C5).
- **C5 — deliberate divergence.** *The log is not a query over the record layer:* that store skips guests, keeps only
  delivered frames (a line below the printing level is never delivered), survives a restart (step 27 wants an empty
  log) and shares a 2000-frame window with a busy room. *Headlines are derived and bills are filed:* a headline is
  for everybody (one release, a cursor per account), a bill's news is about one person (one write).
  *Levels are not settings:* the `settings` verb would be a second door, and the acceptance criterion forbids one.
- **C6 — fault lines for the Api pass** (api-normalization-slate Part 8): `SocialLogic` now holds the who-rules, the
  store and the arrival composer — a candidate split when the Api reorg names a home for notification; `MudlogApi`'s
  twelve overload statics; `Subject.surfaces['open-chat']` accumulating channel settings.

---

## Plan-level decisions

**D1 — One store.** The inbox and the phone's list are one document kind (`notice`), one keeper (`SocialLogic`), one
value class, one write queue per home and one read-mark door, in **two folders** under the home: `inbox/<n>` and
`phone/<n>`. An entry is stored once, in the list it was filed to. Reasons: both must take writes with no body loaded
(a snapshot cannot); a message and its notification are the same document, so `messages` is `notifications` filtered
by `app`; uninstalling deletes that app's documents; and two folders keep the shipped by-number prune for an absent
recipient (`n − 500`) per list. Each folder keeps 500.

**D2 — A forwarded entry is not copied.** For an app, forwarding is resolved **at the read**: the inbox lists its own
folder plus the phone entries of every app whose `forwardedSince` is at or before the entry's time. One document, so
read once in either place by construction, no write at filing, and it works for an absent recipient with no stored
field to consult. For a feed, a line is not stored per person at all, so forwarding **files** one `inbox` entry per
forwarder (`via` the channel) at the post — found through the kept `follow` records marked `forward`, offline
followers included. The bell's number counts the union once.

**D3 — Account news.** `scope: account` entries (standing, court) are `notice` documents filed under the home of the
account's Compact character (`User.compactCharacterId()`), carrying `account: <userId>` on the card; every read is
`findKept('notice', 'account', {eq: userId})`. Which home holds them is storage; the key is how they are found. So
reading one clears it for every character, a barred account is read with no body, and no new path root, collection or
privacy rule is needed (a home is its member's). ⚠ An account with **no character** has no home: nothing can be
filed, and the door then shows the in-force and waiting reads only — said aloud with a diagnostic (P3), R7.

**D4 — Headlines and alerts are never written per player.** They are `release` documents (`atSignIn: true`;
`kind: security`). An account's `news-mark` holds `headlinesSeenAt` and `alertsRead`. Arrival reads releases newer
than the cursor (one indexed read by `date`), prints three, and moves the cursor in one write per arrival that showed
any. An alert shows until its path is in `alertsRead`, which only `inbox read <#>` appends to. In `inbox`, alerts are
listed first, derived, and are outside the 500. `press retract` needs no extra work: a retracted release is not read.
**The newcomer floor:** neither is shown when older than the account (the `User` record's creation instant; W0 finds
whether `_id` carries it or `Application.findOrCreateUserFromProvider` must write a `createdAt` once).

**D5 — A kind is a row; an entry stores `kind`, `reason` and `facts`** and is worded by its reason row when shown, on
the terminal, the toast and the card alike. The four forum sentences move from `Notice.line()` to rows, word for word.
`mass` files under `mentions`. An entry whose row is gone is skipped and said (a diagnostic), never shown blank.

**D6 — The producer gate** is the `SocialApi.notice` row in the table above. ⭐ **Re-planned in W0: `producers` is a list.**
The plan had one `producer` per row, and `mentions` ships with three: the forums (`ForumsLogic`), a channel line
(`ChannelCatalogue`) and a dm, whose caller is the **sender's body** (`lib/comms/Comms.ts:425`), so its module id is
whichever body class is speaking. A mixin's own class carries no module id (only exports are stamped), so an entry that
names one (`/lib/comms/Comms#CommsMixin`) is asked with `FromMixin` and holds only for a caller filing as itself — the
shipped gate's shape, now stated by the row. A row with no `producers` is one nobody files (`headlines`, `security`). Its point: **untrusted authors cannot file
news at all.** A wizard's code is a module, so check (1) alone would admit it; checks (2) and (3) do not — the row must
be pack-shipped and must name that very module under its own root.

**D7 — The phone's door.** A hosted app calls `this.notify(key, facts)` (on `App`), which calls its host's
`takeNotification(this, key, facts)`. The host checks: the caller is an app it hosts and is the app passed; `key` is
declared on that app's **row**; the words are the row's. Then the level: the player's `notifyLevel` on the app, else
`min(row default, line)` — an author cannot exceed `line`, and has no setter. Then `SocialApi.notification`. An app
that is not installed has no instance and no host, so it has no path to anybody: *unable* rather than *refused*.
A content-only app (G4) declares `when:` per notification and the base `App`'s four hooks fire it. ⚠ A `text` fact is
author-chosen text inside the row's sentence; it reaches only people who installed the app, always behind the app's
name, and uninstall clears it. That is the bound, stated (R8).

**D8 — Messages.** A `broadcast` its recipient cannot take is filed unread the same way (pick 1); one they can take is
not filed. `CommsMixin.tell` files one Messages entry per recipient (the sender's `from`, the text), marked
read at filing when the recipient is connected and `receptionRefusal` is null — the line was shown in full. The kernel
files Messages entries for a possibly-absent character through gate branch (b): a decided application (from the
house), a lapsed run, a vacated seat, an unpaid wage. An NPC never holds a `dm` conversation: these carry no reply
cohort. Battery: a live notification spends what a message read spends (`spendOnHost`), nothing while unreachable.

**D9 — "Waiting on you" and "in force" are reads.** Composed at every arrival, every `inbox` and every refresh of the
card. Waiting: `EmploymentApi.waitingOn` (the shipped `waitingFor`, counted by hire), `CourtApi.waitingOn` — a filed
case awaiting the accused's plea or contest (the shipped `court-notice-filed` words; Court Act 5.1's new sentence:
"a case that awaits their act"), and each contested case for a jury-pool member (`court-notice-jury`). In force:
`Citizen.owedNotices()` and the reboot line, shipped words, above the block. Nothing is stored, so nothing can go
stale; the cost is in the table above. The card's waiting section is kept live by poking the inbox source for the
people an act touches: the decider, the appliers' authorities who are signed in, the pool at a contest and a verdict.

**D10 — Arrival is one call.** `Avatar.enter` replaces lines 1197–1268 with
`await SocialApi.arrival(this, interactive, { since })`, and `announceSessionPresence` loses the digest and awaits
nothing new. `since` is a private session field beside `sessionActive` (`arrivalToldAtMs`): unset on a first entry
(everything unread is told), set after each block (a reconnect or second window tells only entries filed since).
Inside, in order: let the apps file what they owe (`notifyAppsReached`) → the estate touch, **awaited** (it may file
the vacancy message and G2's line) → lapse the person's own overdue claims (#410) → in force → waiting → news →
headlines. The block goes to **the arriving connection** (P30), tagged private. A connection an access token opened
gets no block and marks nothing read. Full lines shown are marked read in one queue turn after the send.

**D11 — sweep-2.** We start from master and edit `Avatar.ts` once, in W4, in one commit titled so it can be found.
Recipe, either order:
- *sweep-2 lands first:* merging master conflicts in `Avatar.ts` (their deletion, our edit). Take theirs for
  `Avatar.ts`. In `lib/connection/Player.ts`, replace everything from `const reboot = AppApi.scheduledReboot()` through
  `this.notifyAppsReached()` in `enter` with the one call, move `arrivalToldAtMs` beside `sessionActive` there, and
  delete the `inboxDigest` block from its `announceSessionPresence`. `noticeTuning` stays on `Avatar` (their D188).
- *we land first:* sweep-2 takes the one call into `PlayerMixin.enter` the same way.
- *the check, both ways:* `git grep -nE "owedNotices|owedHiringNotices|inboxDigest|flushHeld\(\)" -- '*/Avatar.ts' '*/connection/Player.ts'`
  shows only `this.owedNotices` nowhere and `flushHeld` only in `noticeTuning`'s path. The gate on `arrival` is by
  mixin, not by module, so neither file needs a gate change. sweep-2's `connectedAvatars` ratchet: this build adds no
  caller and removes two (`FloorLogic.tellAuthor`, the hold flush).

**D12 — `notify level` and `notify forward`: storage and names.** Stored by **path**, never by word: a kind's level in
`NotifyPolicyMixin._newsLevels[<news row path>]`; an app's on the app instance; a feed's on the person's stored
subscription for that channel path. A typed word is resolved in `SocialLogic.resolveNotifyName(person, word)`:
`log` and `security` first (their fixed answers); then every `news` row by `name`, every installed app by
`appNamed(word, 'installed')`, and the channel `ChatApi.resolveFor` finds, restricted to read-only channels the person
follows. One hit acts. Two or more is the refusal that lists both and says to name the channel by its path; a word
beginning `/` is a channel path and never ambiguous. None is "Nothing called … reaches you".

**D13 — Live delivery obeys the level.** `quiet`: filed, no line. `line`: the line. `toast`: the line with
`MessageApi.Tags.Attention.Toast`. A feed line at `quiet` still reaches the client (the channel pane and its unread
count need it) with a tag the terminal reads as "channel only". Security is always `toast` and has no setter.

**D14 — Standing news** is filed where a holder's answer changes: in `accountChangedImpl`, for holders whose answer
became the account's subject (their lines summed by platform, one entry — "several gifts at once are one line"); at a
gift's write when its holder already answers to a subject; in `reverseImpl` for a capital gift. P27: the standing logic
receives valued gifts already and adds no platform knowledge; the platform's name is on the line it reads.

**D15 — The sign-in screen's publishers.** `--at-sign-in` and `--kind security` are refused in `PressLogic`, at the
act, unless the publishing organization's row lies under the Compact executive's organization folder
(`/compact/executive/organization/`, where the Office of the Prime Minister and the press office ship). P25's second
instance: a private world's executive gets the screen by shipping its publisher rows there — rows, no code. P29: a
publisher row a player writes in their home is outside the folder, and the check is at `post` and again at `edit`.

**D16 — The log's home and its echo.** ⛔ *Superseded by ruling 20.* Lines are kept in `LogMixin._sessionLog` (memory, last 500, whatever the
printing level), fed **only** by `MudlogLogic.emit` — never by topic at the delivery seam, so the command echo, `ping`,
`errors` and `git`, which share the topic, are out by construction. A recipient without the mixin (an NPC) is
delivered to as today and keeps nothing. `emit` delivers the frame only at or above `logPrints()`. The session ends
with the instance (sign-out), a dropped connection keeps it (the instance lingers), and a holodeck body or a shade
gets the lines by `forkSlice_Log` and hands them back by `mergeSlice_Log`. ⚠ W0: neither return is free — a circle's
exit applies only `EPISTEMIC_MERGE_ALLOWLIST` (`SandboxLogic.ts:90`, `['Contacts']` today), so W9 adds `'Log'`; and a
shade's return applies no slices at all, only equanimity by hand (`ConditionLogic.ts:1328,1349`), so W9 adds the log
beside it. `log save` writes one document under `~/logs/`, private as the home is; a guest has no home.

**D17 — `MudlogApi`'s `to` is gated.** ⛔ *Superseded by ruling 20: `to` is open.* Today any authored code can write a line to any Sensor — the free-text channel
the notification slate forbids. `to` is honored from `DiagnosticLogic` (maintainers) and `ShellLogic` (the giver);
every other caller reaches the running command's giver.

**D18 — A broken command.** *(How the line is kept: ruling 20.)* `reportFailure` mints a four-character reference before recording, stores it on the
diagnostic (`ref`), appends `Reference <ref>. (`log`)` to the shipped sentence on both paths (the envelope note and
`sayLate`), and writes one `error` log line to the person it broke for. The detail under it is the diagnostic's own
message **only** for a person `DiagnosticApi.list` would show that diagnostic to — the `errors` verb's own rule, one
predicate, not a second one. Anyone else: G5.

**D19 — Read-only channels.** `posting: open | holder` on the `open-chat` surface, set by `chat posting` through
`SubjectApi.light` (the pen at the subject's path, as `anonymity`). `SubjectLogic.mayPost` refuses a non-holder with
`chat-read-only`. Enforced in `mayPost`, so every door that posts or edits is covered.

**D20 — The game posts as the holder.** `ChatApi.announce(path, reason, facts)` fans out a line with **no speaker
ref**, signed with the holding institution's own name (the court's words for itself, the body's name), and pushes it
to the history ring. The feed's subject sits under its institution's path and is named on that institution's own
document (`court`: `verdictsFeed`; `body`: `resultsFeed`, beside `crawl`). So a guild that runs a floor gets a results
feed with rows (P25). The reference points from the producer to its feed (P7); nobody searches for feeds.

**D21 — A channel that starts read-only is followed by joining** (owner, pick 2). Whether people follow by default is a
fact of its own on the `open-chat` surface, `follow: everyone | joined` (default `everyone`), authored on the two feed rows
and written by nothing else: `chat posting` changes `posting` only, so a holder who turns a channel read-only keeps every
follower. `subscriptionsOf` defaults `followed` from that fact. A stored `followed: true` (a `chat join`) always holds.

**D22 — #399.** `comeIn` becomes O(1): record the body in `present` and append to a bounded arrivals log with a
sequence number. Each live channel record keeps the sequence it has seen and **catches up when it is next read**
(`tunedInMembers`, so a post, `@here`, `chat who`), asking the read rule of the arrivals only. A record that has fallen
behind the log's floor is rebuilt from `present`, the first-read path, which is always right. Default followers are
listed exactly as before, one read later. `sharesChannel` first catches up the live records **for the two people it is
asked about** — cost moved from every sign-in to a rare tip. Sign-in cost no longer depends on the number of channels.

**D23 — #410.** The arrival composer runs `expireStale` over `ContractRecord.findActiveByClaimant(identity)` before it
reads anything, and `lapseClaim` files the message itself. Whoever's touch lapses the claim, the claimant has one
message; no mark.

**D24 — Commerce Act 2.2.** `refuseWage` keeps its shipped line for a proprietor who is present and files the
requirements' message (`Dave's Bar could not pay Remy's wage: 12z is owed.`) for one who is not. The proprietor is
found by identity path.

**D25 — On air.** Every line this build sends carries `MessageApi.Tags.Privacy.Private`; the frame payloads carry no
name or text the line withholds (B9). The client hides the bell's number, and private rows in the card, toasts and
the log card, under `useOnAir`.

**D26 — The phone's home screen.** The tiles are derived from the apps the line hosts (`storeView().installed`, the read
`apps` already makes) and the unread entries grouped by `app`; nothing is stored. `opens` is an authored field on the `App`
row holding one command line the **reader** runs as themselves, as a notification's `runs` does; empty means the tile
unfolds to the verbs the app contributes to its host (its class's `commandContributions`, the one record of affordances).
The payload is a plain description of a screen, so another screen can render it later; no `Screen` abstraction, registry or
"OS" is made here (the screens slate's to design).

---

## ⭐⭐ Host placement

| what | host | it claims | share that answers yes |
|---|---|---|---|
| the inbox reads (widened) | `SubjectSubscriberMixin` → `Avatar` | every player has an inbox | all players; a guest's reads answer empty by the shipped `homePathFor` (the requirements: guests have none) |
| the phone reads, `notifications` verb | `HasLineMixin` → `Avatar` | every player has a line with a list | all players; no NPC composes it |
| `_newsLevels` | `NotifyPolicyMixin` → `Avatar` (+ opted-in NPCs) | everyone with attention rules may set a kind's level | authored data, empty until set (P2's authored-data note). An NPC that composes the mixin holds an empty map and no verb reaches it. **Owner question H2** |
| `notifyLevel`, `forwardedSince`, `notify()` | `App` | every app may notify and be turned down | **few of the shipped six** notify (Messages, Calendar); the fields are the player's choices about an app they installed, on that app. **Owner question H3** |
| `posting` | the `open-chat` surface | every chat may be read-only | authored data; two shipped |
| `verdictsFeed` / `resultsFeed` | `court` / `body` documents | any court or body may run a feed | authored data; one of each ships |
| the arrival field `arrivalToldAtMs` | beside `sessionActive` (`Avatar` now, `PlayerMixin` after sweep-2) | only a connection can mean arrival | 3 of 3 |

No guard re-narrows a host. Nothing is added to `Stuff`, `Creature`, `Character`, `Location` or `Exit`. P13's third
test (*what a person has, an NPC has too*): the requirements rule NPCs out by name ("NPCs of every kind carry none"),
and each host above is one no NPC composes, except `NotifyPolicyMixin`, flagged.

**The three host questions, for the owner before `/build`:**
- **H1** — the session log on every played body (3 of 3). Alternative: a registry keyed by person, no mixin.
- **H2** — a kind's level on `NotifyPolicyMixin`, which NPCs may also compose (players: all; NPCs: none will ever set
  one). Alternative: a field on `SubjectSubscriberMixin` (Avatar only), whose sentence fits less.
- **H3** — `notify()` and two fields on **every** `App` (six ship; two notify today; every app can be turned down
  only if it notifies). Alternative: a `NotifyingMixin` on the apps that notify — one more mixin, for two.

---

## Convention conformance

- **Rows:** `news` rows at `<root>/news/`, reasons at `<root>/reasons/notify/`, the feeds' subjects under their
  institutions' paths; ≤ 25 files a folder (`lint:folders`). The test app is rows in `packages/content/test-fixtures`
  — ⛔ never Market Street, never launch content.
- **Module scope / imports:** nothing at module scope; `lib/shell/Log.ts` imports no backend. No new module category,
  no free helper, no `eslint-disable`.
- **Verbs on objects:** reads are methods on the person; Api statics orchestrate only. No `XApi.verb(host, …)` for a
  read (`lint:object-verbs` stays 0).
- **P3** — an entry whose row is gone, an account with no home, a kind nobody shipped, an undeclared notification
  key: skip-and-say, refuse, or typed throw, as listed in each decision; none is silent.
- **P4** — no pack is imported; a pack app reaches the phone through `App.notify` only.
- **P5** — every decision named above sits in a mixin or a logic; six new controllers word answers.
- **P6** — the fields table.
- **P7** — a kind is read by its path; a feed is named on its institution; nothing boots.
- **P17** — no new event, no send to every connection. **P18/P20** — no value moves onto a class default.
- **P22** — no shim for `heldInbound`, the told marks or the old notice shape. ⚠ `content` is `reset: keep`: stored
  `hire` and `case` documents carry the retired fields and old `notice` documents have no `reason`. **The MR notes a
  content reset at deploy** (the requirements already say the deploy resets).
- **P23** — a home is its member's alone; account entries sit in a home; the feeds' readers are their channels'.
- **P24** — every new write changes one document inside the home's queue; the mark is one record written in the
  account's turn; nothing rewrites a body's snapshot from outside.
- **P26** — no file moves. **P28** — the state "an inbound line is waiting" had one producer (the hold) and now has
  one (the filed entry). **P30** — D10. **P31** — `from` on an entry is attribution by identity path, absent for an
  anonymous line; a business sender is a caption (its label). **P32** — a restart loses: the session log (by design),
  the `arrivalToldAtMs` field (the next arrival tells everything unread — correct), the arrivals log of D22 (records
  rebuild), channel history (shipped). **P33** — every entry is written under a home; nothing is filed then closed.
  **P37** — nothing a premises says. **P38** — the fields table.
- **Gates this build must pass:** `lint:family` whole; by name `lint:schema` (the `diagnostics` doc gains `ref`),
  `lint:mixin-names` (`Mixins.Log`), `lint:mixin-order`, `lint:mixin-clusters`, `lint:command-views`, `lint:one-word`,
  `lint:view-keys`, `lint:folders`, `lint:row-repeats`, `lint:topics`, `lint:whole-table`, `lint:lib-statics`,
  `lint:object-verbs`, `lint:data-ideas`, `lint:imports`, `lint:module-scope`, `lint:instanceable`,
  `lint:test-bootstrap`, `lint:laws`. No ceiling rises; a rise is a re-plan, not a number.

---

## Waves

Estimates are agent-hours of build time. They rest on the number of files and call sites counted in *Grounding*, not on
a measured velocity; W10 and the drive are the least certain. Total ≈ 86 h, about four lane-days before review.

### W0 — Proofs and the drive's skeleton · 3 h
- **Goal:** settle what this plan could not open, before any decision rests on it.
- ✅ **Done.** The eight answers, each read in the code:
  1. **Can the Api face name its caller? Yes.** `WorldClockApi.#assertSystemNamer` asks a policy about
     `ExecutionContextApi.getCaller()` inside a decorated static (`api/worldclock.ts:334`). D6 asks
     `FromModule(<producer>)` the same way; W1's gate tests pin it. ⚠ It re-planned D6: `producers` is a list.
  2. **The account's creation instant: `User.createdAt`.** Every `Document` sets it at construction, stores it and reads
     it back (`lib/persistence/Document.ts:127,202,245`), and it is written only on insert
     (`backend/PersistenceManager.ts:884`). `users` is already indexed on it (`schema/users.yaml:47`). W6 needs no change to
     `Application.ts`.
  3. **Fork and merge.** At the mint both bodies get **every** slice (`PersistableApi.forkRuntimeState`, no allowlist:
     `SandboxLogic.ts:368`, `ConditionLogic.ts:1229`). Coming back: a circle returns only `['Contacts']`, a shade returns
     only its equanimity (D16, amended). ⚠ **`_notifyRules` does not fork**: `NotifyPolicyMixin` has no slice, nor has
     `SubjectSubscriberMixin`, so a holodeck body or a shade has no rules, no kind levels and no feed choices today. W3 adds
     `forkSlice_NotifyPolicy` and `forkSlice_SubjectSubscriber` (mint only, as `ClientState` does: a setting changed inside
     a circle goes with it). The apps' own levels already travel (`forkSlice_Line` carries each app's slices).
  4. **Does `refuseWage` find a player proprietor? Yes, when the authority is an `entity`.** `findByTemplatePath` is keyed
     by identity path first (`api/stuff.ts:763`), so an identity path finds the loaded body. ⚠ `getProprietor()` answers
     only an `entity` (`Organization.ts:557`): a house held by its **owners** (a cap table) or an office has no proprietor, and
     nobody is told, present or absent. W5 files for an `entity` proprietor; who "its proprietor" is for an owners' house is
     the law's question, reported to the owner.
  5. **D218 for an absent author.** `AccessApi.mayReadAs` takes a live `Stuff` (`api/access.ts:318`). The notice carries
     the body's path as its `place`, and the shipped `readsPlace` asks it: a public body's bill news is filed for an absent
     author; **a private body's is not filed while its author is absent** (nobody to ask, so it fails closed). `inbox`
     will not show it later either. The Compact's houses are public, so only a private guild's floor meets this.
  6. **Player id → user id:** the live body's `getUser()`, else `User.find({ playerIds: <id> })`. Three private copies ship
     (`CompactLogic.ts:114`, `StandingLogic.ts:941`, `ModerationLogic.ts:2618`). `playerIds` has no index, so the second half
     scans `users`: fine at alpha size, once per court notice to an absent moderator.
  7. **What `edit ~/x` stores:** a **template row** (`edit -c`) or a source file (`edit -s`), never a document
     (`platform/idea/cmd/shell/WriteController.ts`; the verb `write` is `edit` now). The shipped plain-text document is a
     script (`msh`). So N4, the `log` kind, **is made** in W9.
  8. **`CardApi.open`'s live contract.** A payload card is live when its row names a `subscription` source and says
     `live: true`, the open passed `params`, **and** the card is placed, pinned or fills a role
     (`CardRegistry.ts:1233`). So "live while open" means the `notifications` row is `pinnedByDefault: true` and
     `singleton` (the `stock` card's shape), opened with `params`. Its source must answer the card's **payload**, where
     `InboxSource` answers counts: W10 gives the card its own source (`WhichSource` is the model), poked where the
     counts are.
  - **R10: no door deletes a character alone.** `playerIds` only grows (`EmbodyController.ts:705`, whose filter at 711 undoes
    a failed save); the one deletion is `PlayerApi.closeAccounts`, whole accounts (`PlayerLogic.ts:690`).
- **Files:** `packages/wire/tests/inbox.dirty.wire.test.ts` — all 29 steps as failing stubs, each asserting something
  that cannot pass yet (B2).
- **Acceptance:** each of the eight answered in this plan, in place.
- **Commit:** `plan(inbox): W0 — the eight proofs; the drive's 29 stubs`

### W1 — One store · 7 h · D1, D3, D5, D6 · ✅ done
- ⭐ **Note.** One store in two folders; the five checks each refuse in `api/__tests__/social.notice.test.ts`, called
  through the decorated Api. Decided here: `producers` is a list (D6); `SocialApi.notice` keeps `anonymous` and `keep`
  beside `from` (the block rule must still see an anonymous sender, and `@here` files nothing); a live line follows the
  kind's **row default** until W3 adds the person's level; the shipped-row read is `DocumentApi.shippedOfKind(kind, at)`, one
  point read per filing, no cache. `NewsKind` is the value class over the row: the kind has no catalogue, so a broken
  row is caught by `lib/social/__tests__/NewsKind.test.ts` and at filing. `Notice.sentence()` adds the live line's full
  stop only where the row ends without one (forum rows do; court and floor rows do not). `standing.yaml` ships with no
  `words` (W7's rows) and `court.yaml` still lists `court-notice-filed` (W5 decides if the filing is news or only waits).
  `alerts` is 0 until W6. Stored notices from before this wave do not read as entries and are skipped with a diagnostic:
  the content reset at deploy clears them.
- **Do:** widen the `notice` kind and `Notice`; `news` kind + eight rows (`mentions replies followed court bills
  standing headlines security`) + the forum sentences as reason rows; `SocialApi.notice`'s new signature and gate;
  migrate the five callers; two folders; the `account` key; the reads over both scopes; `InboxSource`'s state gains
  `phone` and `alerts` counts; `inbox`'s transcript lines.
- **Files:** `lib/social/Notice.ts`, `platform/idea/api/SocialLogic.ts`, `api/social.ts`, `api/document.ts` (no change
  expected to `KEPT_KEEPERS`; `news-mark` is added in W6), `platform/idea/catalogue/ChannelCatalogue.ts`,
  `platform/idea/api/ForumsLogic.ts`, `lib/comms/Comms.ts`, `platform/idea/source/InboxSource.ts`,
  `packages/types/src/index.ts` (`InboxState`), `packages/content/platform/content/kinds/{notice,news}.yaml`,
  `…/content/news/*.yaml`, `…/content/reasons/notify/*`, `…/cmd/social/people/inbox.yaml`, the two inbox controllers.
- **Acceptance:** `forums.wire` green; unit tests: the gate's five checks each refuse (a player-written kind row, a
  wrong producer, a reason outside `words`, a script root, a wrong scope); block and place rules; an account entry
  filed with no body and read from a second character; the prune per folder.
- **Commit:** `feat(inbox): one store — a kind of news is a row; account entries by key`

### W2 — The phone's list · 9 h · D2 (apps), D7, D8 · ✅ done
- ⭐ **Note.** Decided here: an app row declares `notifications: { <key>: { reason, runs, when } }`, where `when` is `restored`,
  `reached`, `{ acted: <verb> }` or `{ client: <key> }`, and `reason` lies under the app's own root (`lib/social/AppNotifications.ts`,
  the value class over it, as `NewsKind` is over a kind). `reached` is sent once each time the line comes back, never at every act.
  An entry carries `app`, `key` and `who` (a caption; only a message has one) beside `from`. Two gated statics the table does not
  list, `SocialApi.phoneList` and `readPhone`, both the person's own line's (`clearApp`'s gate): the line's reads need the store, and
  the other shape was a new lint exemption. The kernel does not trust a row's level: a new app forgets whatever its row wrote as the
  player's choice, and only `/platform/idea/app/` may default to `toast`. `App` is `Forkable`, or no level but Calendar's would travel.
  A calendar reminder is missed when nothing could show it, a dead phone included, and is then filed and never told late.
  Asleep with only a phone, both lists are refused in the shipped `aether-asleep` words. `InboxState` gains `total` (D2's union).
  ⚠ **For W4:** `notifyAppsReached` does not wait for what the apps file, and a filing made while the body is connected prints its
  line at once and is filed read. The arrival must await the filings and hold those lines, or step 5's *"Calendar 1"* is 0.
- **Do:** `SocialApi.notification` + `clearApp`; `HasLineMixin` reads, `takeNotification`, the `notifications` verb;
  `App.notify`, the row's `notifications`, the `when:` hooks; `messages`; `tell` files; delete `heldInbound` and the
  inbound flush; "N notifications waited" (row) on `noticeTuning` when unread entries became readable; Calendar's
  missed reminder; uninstall clears; the content-only test app + its listing in test-fixtures.
- **Files:** `lib/augmentation/{HasLine,AetherHost,AetherHosted}.ts`, `platform/idea/{App,MessagesApp,CalendarApp}.ts`,
  `lib/calendar/Calendar.ts`, `lib/comms/Comms.ts`, `lib/character/Avatar.ts` (`filterMessage` only), the four new
  controllers and two views, `…/idea/app/{messages,calendar}.yaml`, `…/cmd/social/speech/dm.yaml` (help),
  `packages/content/test-fixtures/…/app/*`, reasons.
- **Acceptance:** `aether-devices.dirty` green with its held-inbound steps rewritten to the new line; steps 6, 9, 15
  pass; unit: an app not hosted cannot file; an undeclared key throws; a level above `line` from a row is clamped.
- **Commit:** `feat(phone): the line keeps a list — every app's, Messages first; the inbound hold is gone`

### W3 — `notify` over what · 5 h · D12, D13 · ✅ done
- ⭐ **Note.** Decided here: `news` rows gain `order` (the list's order is the requirements', not the alphabet's). Only the `notify`
  verb's controllers may set a level or a forward: a person's own act is not enough, since an app runs inside it. An app that declares
  no notification, and a channel anyone may post on, are no names. A path names the one thing at it, whichever kind it is.
  `Subject.isReadOnly()` and the pack row's `posting:` are here, because a feed has to exist to be listed; `chat posting`, the refusal
  to post, `follow: joined` and the post that files a forwarder's entry are W8's, and until W8 anyone may post on a feed.
  `LogMixin` (N3) is here with the printing level alone: **W9** adds the lines, the `log` verb and the check in `MudlogLogic.emit`.
  A quiet feed's line carries `attention:channel-only`: **W10** keeps it out of the terminal.
  Found by the drive and fixed here, in W8's file: a body destroyed without signing out (a closed account) stayed on its channels'
  live records, and one line there then failed for everyone; `tunedInMembers` strikes it. **W8**: D22's catch-up keeps that.
  ⚠ `lint:subcommand-words` is red at 74 over 72: `notifications read` and `messages read` share a word with the flat `read`, as
  `inbox read` does. The command sheet names both, so the ceiling is the owner's to raise.
- **Do:** the five groups; `notify level`; `notify forward`; the three stores; name resolution; live delivery by level.
- **Files:** `lib/social/NotifyPolicy.ts`, `lib/forum/SubjectSubscriber.ts`, `platform/idea/App.ts`, `SocialLogic.ts`,
  `…/cmd/social/people/notify.yaml`, three controllers, reasons (`notify-level-set-*`, `notify-no-such`,
  `notify-ambiguous`, `notify-pick-level`, `notify-pick-log-level`, `notify-security-always`, `notify-forward-*`,
  `notify-log-stays`).
- **Acceptance:** steps 10, 13, 14; every refusal line in the transcript, word for word (B5).
- **Commit:** `feat(notify): level and forward — a kind, an app, a feed, the log`

### W4 — Arrival is one call · 6 h · D9 (composer), D10, D11 · ✅ done
- ⭐ **Note.** Decided here: the call is **`this.tellArrival(interactive, since)`** on `SubjectSubscriberMixin`, not `SocialApi.arrival`
  (`lint:object-verbs`: a verb whose subject is a person lives on the person; it takes `inboxDigest`'s place there). ⚠ **D11 for
  sweep-2:** `PlayerMixin.enter` takes the same one line and `arrivalToldAtMs`. A connection arrives **once**: crossing into a circle or
  out of a death runs `enter` again on the same connection and tells no screen. The estate settles first, before any app can save
  the record its clock is read from; its line is a row (`estate-passed`) said above the screen; an agent's connection leaves an estate that
  passed for the person to be told of. While somebody arrives, what is filed for them is unread and unprinted, then counted; `onReached`
  settles when the app's filings are kept. A counted kind's words are its row's (`counted: [mention, mentions]`). What a forwarded app
  said is the phone's count, not a second line. `inbox()`, `readInbox()` answer the person's own act alone (`SecurityPolicies.TheirOwnAct`,
  shared with the phone's reads); the counts also answer their subscription.
- **Do:** `SocialApi.arrival` and `doorNotices`; the one edit to `Avatar.enter` and `announceSessionPresence`;
  `Login`'s door. ⚠ Until W5 the composer still calls the four `owed*` doors and prints their lines under News, so
  this wave lands alone.
- **Files:** `SocialLogic.ts`, `api/social.ts`, `lib/character/Avatar.ts`, `platform/idea/Login.ts`, reasons for the
  block's own words (`While you were away`, the section names, `N more`, the phone line).
- **Acceptance:** steps 1, 5 (shape), 25 (shape); a second window prints only what is new; a token connection prints
  nothing; the block is absent from another connection of the same body.
- **Commit:** `feat(arrival): one block, one call — Avatar.enter's seven checks (sweep-2: see plan D11)`

### W5 — Producers file when it happens; the marks are deleted · 9 h · D8, D9, D23, D24 · ✅ done
- ⭐ **Note.** Decided here: **`SocialApi.message(identity, { who, reason, facts })`** is the kernel's one door for a message nobody typed
  (gate: the three logics), so branch (b) leaves `notification`'s gate and no producer words a sentence or files a `text` of its own; what
  goes wrong in telling is a diagnostic, never thrown at the act it tells of (`notice` likewise, past its gate). The four retired doors became
  three reads and two settlers: `EmploymentApi.waitingOn`, `CourtApi.waitingOn` (each `{ reason, facts, runs }`; **W10**'s *Open* runs
  `runs`), `ContractApi.settleClaimsOf` (#410) and `FloorApi.settleBillsOf` (a bill whose window ended with nobody reading is #410's twin,
  which the old floor door covered). **`court-notice-filed` is a waiting read** and has left `court.yaml`'s words; the filing and the jury's
  line are still said live to whoever is there. A juror is not told their own case waits on them. A kind told in full (`atArrival: line`) is
  filed read when it is said live; a counted one stays unread. `news` rows gain `atDoor`: the kinds an account held at the door is told.
  **Ruling 8:** a body not public files the number alone, and the entry and frame hold no more. **Ruling 9:** the authority is the house's
  **appointing authority**. Two fit: `house appoint|dismiss` ask it, and `house payroll|book|pnl` open to anybody with a seat there or
  to it (`opensBooksTo`); it is the one that covers both the money and the staff, where a seat covers the books alone. `holdersOfAuthority`
  is its roll, kind by kind. The Prime Minister's override is not a keeper and is sent nothing.
  A table split with no majority has nobody who runs it. ⚠ **W10 owes** D9's poke: the card's waiting section goes live with its own source.
  ⚠ `house appoint` reaches only somebody standing there, so step 3's A drops the line; a signed-out person cannot be appointed (shipped).
- **Do:** hiring (messages; `waitingOn`); court (account news; `waitingOn`); floor (bills news; `told` events gone);
  contracts (#410; the message); the estate (the vacancy message; G2's line); the wage message. Delete every mark, the
  four doors, their statics, the kinds' fields. Add the census gate: a `lint:*` script counting
  `toldApplicant|toldAuthority|toldFiled|toldOutcome|toldModerator|toldJury|lapsesOwed|owedNotices\(` outside
  `Citizen`, ceiling **0**.
- **Files:** `platform/idea/api/{Employment,Court,Floor,Contract,Player}Logic.ts`, `api/{employment,court,floor,contract}.ts`,
  `kinds/{hire,case}.yaml`, `lib/governance/Citizen.ts` (untouched; named for the gate's exemption), reasons.
- **Acceptance:** steps 3, 5, 6, 11, 12, 25; `hiring.dirty`, `court.dirty`, `floor.dirty`, `standing-make-play.dirty`
  re-run on this branch with their told-once steps rewritten to the list they now land in (B2's second half: name
  the test that types each).
- **Commit:** `refactor(notices): filed when it happens — the four told-once marks and their doors are deleted (#410)`

### W6 — Headlines and alerts · 5 h · D4, D15 · ✅ done
- ⭐ **Note.** Decided here: a release holds **`signInSinceMs`**, the moment it went on the screen, not a yes or no: one put there by
  `press edit` is then new to everybody who came in since it was published, and the newcomer floor and the cursor compare real time with
  real time (a release's `date` is game seconds). It is a key on the release's card, as `pinned` is (`signIn`; no database index is
  added), and `PressBoard` keeps those few releases warm, so **no inbox read asks the store about releases**; an account's `news-mark` is
  read only when something is up. An alert is always on the screen; made into another kind it leaves. Whose it is is asked at the post, at
  the edit and at the read. **`SocialApi.onSignInChanged`** (PressLogic alone) is not in the tables: an alert published while people play
  must be told at once and move their count (requirements, *what happens on its own*), to everybody playing, as the ticker is. It is one
  new caller of `connectedAvatars` against the two this build removed. `inbox read` answers `marked: null` when only alerts are left. The
  Treasury and the trade office are publishers in the executive's folder too, so the folder rule admits them.
- **Do:** `--at-sign-in`, `kind: security`, the executive check, the `news-mark` kind and its keeper entry, the
  derived alert rows in `inbox`, `inbox read all` leaving alerts, the newcomer floor.
- **Files:** `platform/idea/api/PressLogic.ts`, `…/cmd/system/press.yaml`, `SocialLogic.ts`, `api/document.ts`
  (`KEPT_KEEPERS['news-mark']`), `kinds/news-mark.yaml`, `kinds/paper/release.yaml`, reasons; `backend/Application.ts`
  only if W0 (2) needs `createdAt`.
- **Acceptance:** steps 16, 17, 18; no write happens at `press post` beyond the release.
- **Commit:** `feat(press): the sign-in screen — headlines by cursor, alerts until read, the executive's publishers`

### W7 — Standing news · 5 h · D14 · ✅ done
- ⭐ **Note.** The gift's write is `StandingLogic.recordImpl`, reached by `StandingApi.recordGift`; `accountChangedImpl` is where a link, a
  step-up, a Compact character's change and a sign-in re-answer an account's holders. Told outside the ledger's writer. The figures are
  the ledger's: units at their era's weight (what `standing` shows), and what the giver paid, else what reached the project where the
  platform reports no price. A holder that moves between two characters of one account is no news; unlinked and linked again, it is told
  again, because it counts again. Of two changes at once, one tells it. Gifts from two platforms print the transcript's shorter line, with
  no *(standing)*. The founder's match and plus one, Prime subs and gifts that earn nothing tell nobody.
- **Files:** `platform/idea/api/StandingLogic.ts`, reasons (`standing-attached`, `-attached-many`, `-reversed`).
- **Acceptance:** steps 4, 7, 8; `standing` agrees with the figures; `capital-faucet.dirty` green.
- **Commit:** `feat(standing): a holder is told when support becomes standing`

### W8 — Feeds · 9 h · D2 (feeds), D19–D22 · ✅ done
- ⭐ **Note.** Decided here: `SubjectApi.mayPost` takes the **surface** (`open-chat` or `open-forum`), so a read-only chat leaves the board on
  the same subject open; it is asked by a post and by an edit. `ChatApi.announce(by, at, reason, facts)`: `by` is the institution's path
  and name, and the catalogue asks that the feed lies under that path and is read-only; one that is not is a diagnostic, never thrown at a
  verdict or a certification. The frame has no speaker **and no command id**: by a command id a reader could have asked who gave the
  verdict. A forwarded line is an inbox entry of **no kind**, with `via` (the channel) in place of one, filed by one static the tables do
  not list, `SocialApi.forwarded` (the channels alone); it is filed read when their own screen said it. The sign-in screen leaves it out, as
  it does every feed. `FloorLogic.crawl` posts for any body that keeps a `resultsFeed`, the crawl still only for the Compact's. An
  election's sentence is posted where the seat is filled. **D22:** a sign-in is one entry in a list of 500; a channel takes account of
  it when next read, and a record further behind is built again; W3's strike of a destroyed body stays. `sharesChannel` is async now, and
  the person tip with it. A subject record says `readOnly`, and `followed: false` for a feed nobody chose, so the client's channel list
  stays right before W10. `posting` is a reserved subject name, as every `chat` subcommand is.
- **Do:** `posting`, `chat posting`, `mayPost`; the follow default; `ChatApi.announce`; the two subjects and the two
  institution fields; the post beside the verdict event and inside `FloorLogic.crawl`; forwarding by `follow` records;
  the lazy catch-up; `chat list`'s mark.
- **Files:** `lib/forum/Subject.ts`, `platform/idea/api/SubjectLogic.ts`, `api/{subject,chat}.ts`, `ChannelCatalogue.ts`,
  `CourtLogic.ts`, `FloorLogic.ts`, `lib/governance/Body.ts`, the court's value class, `kinds/{subject,follow,court,body}.yaml`,
  the Compact's court and legislature documents and the two subject rows (law pack / platform pack, wherever those
  documents ship — find by `kind: court` and `crawl: true`), `chat.yaml`, one controller, reasons.
- **Acceptance:** steps 19, 20, 21, 28; a unit test that sign-in asks the read rule zero times; `forums.wire` green.
- **Commit:** `feat(chat): read-only channels the game posts to — verdicts, floor-results (#399)`

### W8b — Rulings 13, 15 and 16 · ✅ done
- ⭐ **Note.** **13:** who a `dm` means is the sender's own answer, `CommsMixin.addressees(found, words)`: whom the binder found, and a
  contact the words name better or alone. The contacts come from `ContactsMixin.contactPeople()` (their own avatar entries, by identity, no
  body loaded); neither MQL nor the binder learned a new thing, so `dm.yaml` asks for no least number and `dm` refuses nobody at all through the
  binder's own policy, in its words. A name only: `~friends` is still who is in the world, and a group's member is not a contact. ⭐⭐ **A block had
  to change to go on saying nothing:** a contact is now always reached, so *not found* would have told. To a sender who keeps them, somebody who
  blocks reads as signed out (a message sent, kept for nobody); to anybody else as nobody, as before. `moderation-go-live.dirty` 19 and 24
  follow. `reply` (`whoToAnswer`) falls back to the newest direct message on the phone's list, whose `cohort` a `notice` now stores; a
  broadcast and a house's message have none. An ignored sender's message to somebody away is not kept either: the stored list is asked.
  ⚠ **W10:** Chat mode addresses a conversation as `dm #<stuffId>`, which is gone once they sign out. **15:** one row. **16:**
  `CapTable.largestHolders()`; a table with no majority and one largest owner tells that one. `lint:mixin-clusters` falls to 43.
- **Commit:** `feat(comms): dm reaches a contact who is signed out; one lapse line; tied owners are told of an unpaid wage`

### W9 — The log · 6 h · D16–D18 · ✅ done
- ⭐ **Note.** Two things D16 and D17 took for granted were not so, and each is fixed here. **The command echo went through `MudlogApi`**
  (`CommandGiver`, by a computed level, which is why the census missed it): it is a frame of its own now, so it is in no log and no level turns it
  down. **The diagnostics push ran off an open event** anybody's code could fire at a title holder: `Events.Diagnostic`, its one listener and
  `DiagnosticApi.startRouter` are gone, and the write pushes itself. The `to` gate is asked at the Api face; a line with nobody's command running
  goes to whoever caused the work, so late work needs no `to`. `DiagnosticApi.shownToReader` (not in the tables) is `list`'s own rule asked
  of one row. A reference is minted only for a person who keeps a log. Rows: `reasons/log/`. The `log` kind is made (N4): lines as words, UTC.
  The clock (G11) is `<when form="clock">`: each reader's own. A typed name becomes a file name, and the answer says which. A person's level comes
  back from a circle with the lines. The four `client-*` views moved to `cmd/shell/client/` (`lint:folders`). W3's three fork slices were
  missing from `Forkable.census`, and W8's `chat posting` from the agents' table; both are in.
  ⚠ **`lint:subcommand-words` is red at 78 over 74**: the flat `log` meets `rodney log`, `conduct log`, `git log` and `archive log`.
  The command sheet names it, so the ceiling is the owner's to raise.
- **Files:** `lib/shell/Log.ts` (new), `lib/mixin.ts`, `lib/shell/ShelledCharacter.ts`, `api/mudlog.ts`,
  `platform/idea/api/{Mudlog,Command,Diagnostic}Logic.ts`, `api/diagnostics.ts`,
  `packages/server/src/schema/diagnostics.yaml` (+ `pnpm gen:schema`), `log.yaml`, two controllers, reasons.
- **Acceptance:** steps 22, 23, 24, and 27's last line; unit: the echo is never in the log; an NPC giver keeps
  nothing; a line below the level is kept and not delivered; `to:` from an ungated caller reaches only the giver.
- **Commit:** `feat(log): a person's session log — kept, levelled, saved; a broken command leaves a reference`

### W10 — The client · 12 h · D13, D25 · ✅ done
- ⭐ **Note.** One card for both lists, `which`'s shape and born pinned, so live from the open; its source is `NotificationsSource`. The waiting
  section is poked where hires and cases are saved, with nobody named: whom it waits on is asked at the read. **What opens an entry is the
  producer's word**, as `WaitingOn.runs` already was: `notice` gains `opens` (a command line, and the channel or post it is), and the live line's
  frame carries it, which is how a toast opens its subject. A phone entry's is its app row's `runs`. A private guild's bill carries none (B9).
  A channel opens in Chat mode and a post in Post mode; one click sends its commands as lines of one string, named together by the status bar and
  the phone's sheet. ⭐ **The visual pass changed the design once:** below a card column's width, and in Chat, Post and Govern, a card is a
  chip, so the bell's card hangs over the stage there, and covers a phone's screen. **Dm:** a conversation is written to by `@<id>` while the
  roster shows exactly one person by that name, by name once it does not, and by `#<stuffId>` only for a stranger; what you say to somebody away
  joins their conversation. `sessionLog`'s lines were taking the sigil the next echo was owed (one topic); the client asks for the echo's own
  payload now. A control whose word two things share says the path (`ReachSetting.path`). Two client-* tests W9's move had broken are mended.
  ⚠ For **W11**: a row click on a message runs `messages` after `notifications read <#>`, as the Messages row says, so a message is printed twice.
- **Do:** the bell (top bar; mobile top row, full screen); the `notifications` card with two tabs, every row a
  command; the `log` card filtered by level; `SocialNotificationsPanel` grown to five groups, each control previewing
  its command; read-only channels (mark, no composer); toasts that open their subject; on-air hiding; the log's color.
  **Retire the no-bell rule:** both paragraphs in `client-shell.md` and the three assertions, each replaced by one
  asserting the bell and its zero state.
- **Files:** `packages/client/src/components/frame/{Frame,MobileFrame,Toast}.tsx` + tests, a new
  `components/frame/Bell.tsx`, `components/cards/CardBodies.tsx` (+ two bodies), `components/settings/SocialNotificationsPanel.tsx`,
  `components/chat/ChannelList.tsx` and the composer, `components/Terminal.tsx`, `store/index.ts`,
  `packages/types/src/index.ts` (`CardId`: `notifications`, `log`), `e2e/tests/mobile-chrome.spec.ts`.
- **Acceptance:** `e2e/tests/inbox-walk.spec.ts` — steps 2, 5, 6, 10, 13, 14, 17, 19, 22, 24, and the bell at a mobile
  width; step 26 in the browser with on-air set; B8's written visual pass on a **running** world (seats filled, several
  people, long and short entries) and on a fresh one, at wide, laptop and phone widths.
- **Commit:** `feat(client): the bell, its card, the log card — the no-bell rule retired`

### W10b — The phone's home screen · 6 h · D26 · ✅ done
- ⭐ **Note.** *First, check:* bare `calendar`, `wallet` and `rodney` each print and refuse nothing, so all three and `messages` are their apps'
  `opens`; build-1's plan leaves the field to us and adds `opens: books` when it lands. `HasLineMixin.homeScreen()` is the read; the tiles' verbs
  are what the app's class affords its host. An app that opens by nothing and gives nothing to type (the test app) is a tile that only says its
  name and count. An app's mark is its initial, so a shipped app and anybody's own look alike.
- **Goal:** the card's Phone tab is the phone (added by the owner, 2026-12-28).
- **Do:** the tab's heading, tiles, unread counts, the unfolded commands, *Get apps*, the refusal state; `opens` on the
  four shipped app rows; the test app gets a tile from its rows alone.
- **Files:** a new screen component under `packages/client/src/components/cards/` that takes its content as data and names
  no phone; `platform/idea/App.ts` (`opens`); the four app rows; the card's payload in `HasLineMixin`'s read.
- **First, check:** what bare `calendar`, `wallet` and `rodney` print today, and whether build-1's reading page (their
  plan) already sets how an app names its page. If it does, use theirs.
- **Acceptance:** step 29; the visual pass at wide, laptop and phone widths, with one app and with a dozen.
- **Commit:** `feat(phone): the home screen — what your apps told you, and the apps`

### W11 — Law, words, docs, the drive · 9 h · ✅ done (the full drive and the walk are the parent session's)
- ⭐ **Note.** *Said once:* a message on the phone's list has no `opens`, since reading it by its number says the whole of it (a toast of one still opens
  `messages`); a broken command's log line is kept and not printed (`MudlogOptions.told`), which is what the transcript shows. *Found by writing the soak's
  twin (step 6c):* a holder found gone by somebody else's look at the roster lost the seat with no word; the house sends it wherever the seat is vacated
  (`EmploymentApi.vacate(actor, awayDays)`), and `PlayerLogic` files nothing. *Found by the sweep:* the log's fork slice, and `collectForkSlices` with
  every slice in it, answered anybody; `shownToReader` and `vacate` had no gate; `getLastInboundCohort`/`getLastOutboundCohort` were dead.
  *Found by `wearables.dirty` 22, never run on this branch before:* W2's rule called a reminder missed whenever the clock was read a minute late, to
  somebody playing with a phone that worked. Now what comes while they are there is told by the calendar's own call; only what is found due on a return,
  more than five minutes old, was missed. ⚠ Soak: the lane drops its database before each world, so both spans seed and skip there; a standing world
  holds them. The decisions code cites as *the inbox build, Dn* are indexed in `social-graph.md` § History, so they outlive this plan.
- **Do:** Court Act 5.1's sentence, word for word; the privacy policy's sentence (messages and notifications: kept,
  for whom, how long); `dm`'s help and `inbox`'s; `social-graph.md`, `aether-devices.md`, `chat.md`,
  `diagnostics.md`, `press.md`, `client-shell.md` expanded; `inbox.soak.dirty.wire.test.ts` with its two spans; the
  full blocking drive; the walk. The full suite is `/finalize`'s (`tools/suite`), not this wave's.
- **Commit:** `docs+law(inbox): Court Act 5.1; the privacy policy; the drive record`

---

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| inbox | `inbox` | `SubjectSubscriberMixin` (shipped) | `news` rows, reason rows | the kind's row by path at filing and at read | `which`: optional string |
| phone list | `notifications` | `HasLineMixin.commandContributions` | `notice` under `phone/` | — | `which` optional; reach asked in the read |
| messages | `messages` | `MessagesApp.commandContributions` (on every line) | same, `app` = Messages | — | same |
| an app notifies | — | the app's row `notifications` + `when:` | the app row | the row is re-read at the act | the `key` must be declared — an undeclared key throws, never drops |
| a kind of news | — | the row's `producers` | `news` row with a `sourcePack` stamp | by path | check (2)–(4) |
| levels / forward | `notify level|forward` | `NotifyPolicyMixin` (shipped) | three stores | — | ⚠ `name` and the value are **required with no default**; the binder's refusal must be the transcript's line, so both args are `required: false` in the view and the controller refuses with the row (the instrumentation doc's fail-closed-and-silent trap) |
| read-only channel | `chat posting` | Messages (ships `chat`) | the subject's surface | — | `open|holder` checked in the logic |
| a feed's line | — | the institution's `verdictsFeed` / `resultsFeed` | two subject rows | the institution document, already loaded at the act | the feed must lie under the institution |
| the log | `log`, `log save` | `NotifyPolicyMixin.commandContributions` | the frame store; `~/logs/` | — | `name` refused when empty |
| arrival | — | `Avatar.enter` | everything above | — | — |
| the bell | click → `inbox` | `opens_card: notifications` | `InboxSource` | the session subscription (shipped) | — |

---

## Acceptance-criteria coverage

| criterion | waves | proved by |
|---|---|---|
| one arrival block, never seven | W4, W5 | steps 1, 5; W5's census gate at 0 |
| everything turned up, down or forwarded is in `notify`, nowhere else | W3 | step 13; ⚠ R1 |
| nothing told to an absent player is lost by a second window, a restart or a dead phone | W1, W2, W4 | steps 9, 27; W4's second-window test |
| a supporter who linked is told once how much | W7 | steps 4, 7 |
| what waits is shown until done | W5 | steps 11, 12 |
| a lapsed run is told whoever read the board (#410) | W5 | steps 3, 6 |
| an app that notifies ships no code outside its pack | W2 | step 15 (rows only) |
| an app never reaches somebody without it | W2 | step 15; W2's unit test |
| everything on a phone is found and opened from its home screen | W10b | step 29 |
| a person whose command broke can read and keep it | W9 | steps 22, 24 |
| sign-in no slower as unchosen channels are added (#399) | W8 | step 28; W8's zero-asks unit test (the cause, not a timing) |
| no list, count, notice or log line reaches anyone else, on air included | every wave; W10 | step 26; B9's frame search in the drive |

Nothing is unmapped.

---

## Test & gate strategy

**The 29 blocking steps** (`packages/wire/tests/inbox.dirty.wire.test.ts`):

| step | pace | wave | staged by |
|---|---|---|---|
| 1 | instant | W4 | — |
| 2 | instant | W1 | — |
| 3 | staged | W5 | B's acts are typed; the bill's carriage by the floor drive's own staging (`floor.dirty`: `testharness clock-advance` past the window); the run's deadline by `testharness clock-advance`; the reminder by `testharness wall-advance` |
| 4 | staged | W7 | the gift helper `capital-faucet.dirty` uses (read it; it is the valued-gift intake, not a ledger write) |
| 5 | instant | W4–W7 | — |
| 6 | instant | W2, W5 | — |
| 7 | instant | W7 | the link flow `capital-faucet.dirty` drives |
| 8 | staged | W7 | `standing reverse` typed by the Receiver-General's seat (a seated second player) |
| 9 | instant | W2 | the phone's switch (`switch`) |
| 10 | instant | W3 | — |
| 11 | instant | W5 | — |
| 12 | staged | W5 | `court.dirty`'s contest; the pool by `testharness pool` |
| 13 | instant | W3 | — |
| 14 | instant | W3, W5 | a bill event staged as step 3 |
| 15 | instant | W2 | the test-fixtures app, installed with `apps install` |
| 16 | instant | W6 | a player seated as Prime Minister (the harness's seating, as `floor.dirty`) |
| 17 | instant | W6 | same |
| 18 | instant | W6 | a publisher row outside the executive in test-fixtures |
| 19 | instant | W8 | a verdict: `court.dirty`'s path |
| 20 | instant | W8 | a certified carriage: `floor.dirty`'s path |
| 21 | instant | W8 | — |
| 22 | staged | W9 | the breaking fixture `failure-model.wire` uses (read it). If it cannot be reached from a player's command, **this build owes `testharness break`** — test-world scaffolding, not product surface |
| 23 | instant | W9 | an unknown `$variable` (a shipped `warn`) |
| 24 | instant | W9 | — |
| 25 | staged | W4, W5 | `moderation-go-live.dirty`'s account ban + `court.dirty`'s filing; a guest connection |
| 26 | staged | W10 | `broadcast.dirty`'s on-air staging; assert on the overlay's frames, not the player's |
| 27 | instant | all | the harness's world restart |
| 28 | instant | W8 | a fresh player, never joined anything, on a default channel |
| 29 | instant | W10b | the test-fixtures app; the phone's switch. Its wire half asserts the card's payload, the browser walk the rest |

**Soak** (`inbox.soak.dirty`): thirty real days drop read entries and keep unread ones — blocking twin: a unit test
that sets entry dates and runs the prune (arithmetic, never the blocking drive); a long absence loses a seat and the
message waits — twin: the absence set with `testharness wall-advance`, in step 3's file as an extra check.

**Unit tests:** each gate branch refusing; the prune; name resolution's four outcomes; the level clamp; the lazy
catch-up (default follower listed after one read; a fallen-behind record rebuilt); the log ring's cap and echo
exclusion; D18's predicate; B9 — search every delivered frame's JSON for a withheld name.

**Only the drive can prove:** the restart (27), the door with no body (25), a second window, on air (26).

**B2:** every checkpoint is made to fail once before it is trusted; W0 writes them failing. Every older drive this map
leans on (`hiring`, `court`, `floor`, `capital-faucet`, `standing-make-play`, `aether-devices`, `forums`,
`failure-model`, `moderation-go-live`, `broadcast`) **runs on this branch during its wave**, not first at /finalize.

**The suite:** per wave `pnpm test:near`, the touched packs and the wave's gates by name; `lint:family` once at
code-complete; the full suite once, at `/finalize` (`tools/suite`). Never a bare `pnpm test`.

---

## Risks & opens

- **R1 — an acceptance criterion contradicts the surface.** "Everything a player can turn up, turn down or forward is
  in `notify`, and nowhere else" — but the same document keeps `chat mute` and names `chat join|leave|mute` for feeds,
  and `settings phone.alerts` (how an alarm rings) ships. The plan reads the criterion as: *the levels and forwarding
  this build adds have one door* (which is why they are not settings, C5).
- **R2 — "two assertions"** for the no-bell rule; there are three (two unit, one e2e). All three are retired.
- **R3, R4 — ruled** (picks 1 and 2).
- **R5 — two paths carry one public sentence** (the overlay's event, the feed's post). They are fed from one worded
  line at one site each. Folding the overlay onto the channel is the-show-as-a-pack's question, not this build's.
- **R6 — the waiting read's cost** grows with the world's waiting applications, and is now asked by `inbox` and the
  card as well as sign-in. Fine at alpha scale; the right index (hires by authority) is a follow-up, logged, not built.
- **R7 — an account with no character** cannot hold account news. Believed unreachable for a court case (a hold is put
  on a person through a character), not proved.
- **R8 — an app's `text` facts** are author text behind the app's name, to installers only.
- **R9 — write volume.** Every dm now writes one document per recipient, and a forwarded feed line one per forwarder.
  The audience-writes build cut per-listener writes on channel lines; these are per-addressee, by choice. If the
  drive's round-trip count moves, measure before tuning.
- **R10 — the Compact character can change**, and account entries stay in the old home; they are still found by key.
  W0: no door deletes a character alone, so an entry leaves only with its whole account.
- **R11 — W10 is the least certain estimate**; the panel and the live card were not opened for this plan.
- **Stop and ask rather than guess:** W0 (1) answering "no"; any ceiling that would rise; any transcript line that
  cannot ship word for word (B5).

---

## Deferred seams

- Watching any page, place or thing; digests; NPC inboxes → **notification-slate** (its questions 1–6 stand; this build
  answers question 2 for accounts and leaves subject-keyed subscription untouched).
- Hires indexed by authority (R6) → an issue, labeled for the next sweep.
- A saved log attached to a bug report → **releases-slate**. Security denials to a staff log → **access-slate**.
- The overlay reading the feed channel (R5) → **the-show-as-a-pack slate**.
- `SocialLogic`'s split → **api-normalization-slate** Part 8 (C6).
- A third "waiting on you" producer is the moment to make the protocol; the attach point is the two `waitingOn`
  statics' shared return shape.

---

## Critical files

Read first, in this order: the requirements · this plan's *Product gaps* and D1–D12 ·
`platform/idea/api/SocialLogic.ts` (829–1172) · `lib/social/Notice.ts` · `api/social.ts` · `api/document.ts` (200–233,
489–552) · `lib/augmentation/{HasLine,AetherHost}.ts` · `platform/idea/App.ts` · `lib/comms/Comms.ts` (286–440,
495–610) · `lib/character/Avatar.ts` (1142–1270, 1614–1708, 1898–1914) · `platform/idea/Login.ts` (236–285) ·
`platform/idea/catalogue/ChannelCatalogue.ts` (185–345, 425–470, 1285–1332) · `platform/idea/api/SubjectLogic.ts`
(234–255, 479–570) · `platform/idea/api/{Mudlog,Command}Logic.ts` · the four producers at the lines in *Grounding* ·
`git show origin/build/sweep-2:packages/server/src/mud/lib/connection/Player.ts` (318–470) ·
`docs/subsystems/{social-graph,aether-devices,exchange,chat,document-store,record-layer,client-shell}.md`.

---

## Drive record

*(appended at build time)* — blocking drive: `packages/wire/tests/inbox.dirty.wire.test.ts`; walk:
`e2e/tests/inbox-walk.spec.ts`; soak: `inbox.soak.dirty`.

- **2026-12-28, W2 + W3** (`inbox.dirty`, a fresh world and again after two restarts, port 2033): steps **2, 9, 10, 13, 15** and
  **6a** (step 6's half with a producer today: a dm) pass; the 24 stubs still fail, each naming its wave. Step 14's rule is
  driven inside 13 on `mentions`, a kind that files today. A far emote being dropped is a unit test (`Comms.held`): #181 keeps the
  wire from saying one.
- **2026-12-28, W4 + W5** (`inbox.dirty`, port 2033): steps **1, 3, 5, 6, 11, 12, 14, 25** and **5a** (a second window, a counted line) join
  the passing; step 5 is whole but for W6's headline and W7's standing line. Step 25's ban is contested from the door and its verdict told there once.
- `aether-devices.dirty`, rewritten where a message used to be replayed (6, 7, 16) and mended where #419 left it unable to pass:
  B comes back to A's room for 8 and 11, the pack is waited for, and an emote is typed with its sigil.
- **2026-12-28, the older drives W5 rests on, each once on its own fresh world:** `floor.dirty` 18/18 · `standing-make-play.dirty` 23/23 ·
  `aether-devices.dirty` 27/27 (5 is skipped, as shipped): the phone's charge (14) and the wallet's keys (X15) read back after a restart ·
  `hiring.dirty` 19/19 · `court.dirty` 18/18, on its second world. ⚠ Its first run had four reds that were the drive's own and older than
  this branch: step 11 asked for a heading no source prints (*Open polls:*), and step 13 waited for a poll's NUMBER to leave an overlay the
  jury's poll shares it with since paths numbered polls by their parent. Both lines are mended; 12 and 16 had only followed 11.
- **2026-12-28, the whole `inbox.dirty` for the record**, on a fresh world after W5: the 15 written tests pass; the 16 that fail are the
  stubs W6 to W11 own.
- **2026-12-28, W6 to W8** (`inbox.dirty`, whole, on a fresh world, port 2033): steps **4, 7, 8, 16 to 21, 28** and the rest of **5** join the
  passing, with what W5 had left to unit tests: **5b** a program on an access token is told no screen and reads nothing, **6b** a wage the
  house can't pay reaches whoever runs it, **14a** a private guild's bill gives its absent author its number alone. The six stubs left
  (22, 23, 24, 26, 27, 29) are W9's, W10's and W10b's. After that run, 14a and 18 were rewritten (14a searched the room's listing for the
  seconder's name; 18's publisher moved into the scaffold for `lint:wire-content`) and passed with 5a and 5b on another fresh world.
- **2026-12-28, the older drives W6 to W8 rest on:** `forums` 56/56 (on the inbox drive's world) · `court.dirty` 18/18 · `floor.dirty` 18/18, whose
  step 16 now reads the feed's history: an election, a certification, a veto, an enactment by silence and one by override · `capital-faucet.dirty`
  15/15, on its second world: step 12's staged count read standing through a door the Api tier alone may open (older than this branch; the
  files are the merge base's, byte for byte), and the harness acts as the system, so it asks plainly now.
- **2026-12-29, W8b + W9, the whole `inbox.dirty` for the record** (a fresh world, port 2033): 34 pass, the two that fail are W10's and W10b's
  stubs (26, 29). New: **10a** (a `dm` to a contact signed out, answered; a block, here and signed out, in the same words), **22, 23, 24, 27** (27 over
  a real restart), **24a** (the log through a death and back). 6b was red in two whole runs and green alone: step 3 leaves the founder in the bank.
- **2026-12-29, the older drives these waves rest on, each on its own fresh world:** `failure-model-content.dirty` 2/2 · `aether-devices.dirty` 27/27
  (5 skipped, as shipped) · `standing-make-play.dirty` 23/23 · `moderation-go-live.dirty` 23/24, with 19 and 24 as W8b rewrote them; its step 12
  types a bare `wave`, which has been no emote since the sigil reversal, and this branch touches neither. `failure-model` 10/10, on the inbox
  drive's world.
- **2026-12-29, W10 + W10b** (`inbox.dirty`, a fresh world, port 2033): **25, 26, 27** and **29** pass, so no step is a stub any more. The walk,
  `e2e/tests/inbox-walk.spec.ts`, 3/3 on a fresh world: steps 1, 2, 5, 6, 10, 10a, 13, 14, 17, 19, 22, 24, 26 and 29 by clicks, and the bell on a phone.
  The whole `inbox.dirty` has not run since; it is W11's.
- **2026-12-29, W11** (`inbox.dirty`, three runs of the touched steps, each on a fresh world, port 2033): **3 to 6, 6a, 6b, 6c** (new: the soak
  drive's twin), **10a, 11, 13 to 16, 22 to 26, 24a** pass; 22 also asks that the break is told once. 26 would have failed a whole run (step 11 leaves B in
  the market), so B comes back to the plaza for it. `wearables.dirty` 19 and 22 pass, 22 after the calendar fix above. `economic-bootstrap.dirty` was
  stopped: its step 2 waits for a farm hand's limes that never come, in retail code this branch does not touch; not compared with master. Its estate step
  (10) is therefore not run; 6c is the same rule.
- **2026-12-29, the whole `inbox.dirty` for the record, on the final server code** (2435741098, a fresh world, port 2033): **37 of 37, every one of
  the 29 steps**, 15 min.
- **2026-12-29, the walk on the final code:** first run 2 of 3. A press on the bell just after sign-in was lost in the browser: the first tooltip
  rewrote the one style sheet that held the font faces (dev server only), the bar jumped, and the release landed off the bell. Fixed in the client
  with a second loss beside it, a line half typed at sign-in (0742217872). Then 3 of 3 on a fresh world, with the walk's own wait removed. Client
  suite 1555 of 1555. No server code changed, so the drive's record stands.
- **2026-12-29, two older drives compared with master** (the soak lane, 3eebf88845, a fresh database each): `moderation-go-live.dirty` step 12 is
  red there too, a bare `wave`; the step types `;wave` here now. `economic-bootstrap.dirty` step 2 times out there too; sweep-2 carries its repair,
  so the file is left to them, and its estate step (10) has not run on this branch.
- **2026-12-29, after the review rounds** (4ecf863c0f: LogMixin gone, the reboot's lines at `fatal`), on a fresh world: the whole
  `inbox.dirty` **37 of 37**, 24 min at load 15. The walk 2 of 3: the phone station added a contact before their introduction had arrived, so its
  `dm` was refused. The test's own race, in three places; it waits for the introduction now, and is owed a run after the master merge.

## The independent audit (2026-12-29), finding by finding

1. **A bad `notifications` map broke every command.** Fixed. `App.getNotifications` answers an empty set for a map that does not read and says so
   once per load or go-live; `AetherHost`'s notices hold each app's failure apart. Master had the same hole for the other hooks (none was caught);
   nothing there throws on a row, so only code could reach it.
2. **An edit's go-live could write the person's choices.** Fixed: both fields are `neverAuthored`, `getNotifyLevel` and `isForwarded` are `@Final`.
   `setHost`'s reset is gone: a mint refuses the fields too, and a clone starts without them.
3. **Comms, `reachSettings` and the fork slices were open.** Fixed: `TheirOwnAct` on the six; `tell` had no caller but `message`. A slice that holds a
   person's lists or choices is `SelfOnly` (its one reader is the host's own `collectForkSlices`): Contacts, NotifyPolicy, SubjectSubscriber, an app's,
   Line, Environment, Alias, Calendar. The body's own (Vitals and the rest) are the corpse's to read and stay as they were; so does ClientState,
   whose every read is public.
4. **Alert numbers moved.** Fixed: the alerts last printed to a person keep their numbers, in memory, until `inbox` lists afresh. A toast opens its
   alert by path.
5. **An agent counted as somebody there.** Fixed: `HasInteractive.isAttended`, asked by `listeners`, `canBeShown` and, through it, the feeds.
6. **A forwarded feed line was read unseen.** Fixed: `sendLine` asks `canBeShown` before each line goes.
7. **One source could push out the rest.** Fixed: read entries first, then the oldest of whoever holds the most, as each entry is filed. No index; a
   list is read only when it could be over.
8. **The estate line could be lost.** Fixed: settled only while the connection is there, and said at once. A connection lost during the settling itself
   still loses it.
9. **A line a moderator removes stayed in inboxes.** Fixed for channel lines, a moderator's delete and the author's own: the entry carries the line's
   id on its card (`line`), read by the card index every kind has. No seat can name a `dm`, so `messages` is left alone.
10. **A toast named no command.** Fixed.
11. **A spoiler came open in stored words.** Fixed: kept folded, and left out of an excerpt as an ellipsis.
12. **The act and the word of it are two writes.** The owner's question; nothing changed.
13. **False comments and docs.** Corrected.
14. **News told before the welcome.** Real, and narrow: a client that enters replaces its lines with the welcome's record, so what came between that
    record's reading and the welcome was filed read and never drawn. Fixed in 5's predicate: a connection is attended once it has been welcomed.
    Nothing has to be cleared, so a failed `enter` leaves nobody deaf.

**Found beside them:** since ruling 20 (56c9934b6d) a body whose connection dropped never signed out. The window's timer ended the session's log
itself, a timer's callback is nobody, and the refusal was swallowed before the body left. `Avatar.dropGraceEnded` does it now. Two unit files had
been red for it and for the sign-in screen's call (`Avatar.sign-out`, `Avatar.test`), and no review round had run them.

**Verified 2026-12-29**, port 2033, a fresh world each: the whole `inbox.dirty` 37 of 37 (27 min; step 17 now reads two and three alerts by their
numbers and one by its own line) · the walk 3 of 3 · `aether-devices.dirty` 27, one skipped (22 min). The drop window's end has its unit test only.

## The master merge (2026-12-30): sweep-2 (!937, 9f979e0e5c)

**Impact:** every service that keeps state, everything a connection does on its way in, and every line that names a person.

**What the merge itself decided** (41 conflicts):

- `Avatar.ts` is theirs; D11's one call, `arrivalToldAtMs`, `markWelcomed`, the session's log and `dropGraceEnded` are in
  `lib/connection/Player.ts`. D11's grep finds nothing in either file. `dropGraceEnded` keeps their condition (nobody is on the
  line), which also covers a line that dropped while its body was still arriving.
- The four told-once doors stay deleted, with what sweep-2 had built on them: `markTold`, `amendHire`, the index on
  `lapsesOwed`. Their `appointed` card key stays.
- **Who is told of an application** is found as they find it (`authorityCandidates`), not by a walk of everybody online. Ours,
  `whoAnswersFor`, stays beside it: that one says who RUNS a house, away or tied; theirs names whom to ask, one too many at worst.
- **An enactment that is finished later** (their D214, D229) tells its author again if the server stopped between the telling and
  the bill leaving the open list. The mark that stopped it was a told mark. ⚠ It also posted the result to the public feed and
  to every forwarder again, and "carried", recorded in the same pass and not yet told, was lost. Neither holds now: the second
  audit's 6, below.
- **A channel line names its speaker to each reader as the line signs them** (their D211), in the one sender ours goes out by.
- A command refused at a circle's edge (their `inside-circle`) is a refusal, so it leaves no reference.

**What a clean text merge had hidden:**

- **A hood was seen through, in four places of ours** (`veiled`; comms.md, social-graph.md). A message kept for somebody was
  signed by whoever its reader knows its sender as NOW, so a line from *a hooded figure* read *Mitch* in `messages`; a mention in it
  the same. `dm mitch`, with Mitch hooded in the room, printed *You → a hooded figure*. A hooded person who blocks you, spoken to
  by their looks, answered with their contact name. `reply` to one who had signed out named them.
- **A connection that crosses to another body counted as attended** before its client had that body's world (the audit's 14, at a
  circle and a death). `Interactive.welcomedBy` is the body, not a yes. What an app says during a crossing is shown now; it was
  filed unread with nothing said.
- **A feed that could not be posted to threw at the act it tells of.** The floors catch up at boot now (their #319), and a bill whose
  law was written stayed open to be tried again. `ChatLogic.announce` keeps the failure as a diagnostic.
- A session's log and the inbox's memory were on logic singletons, lost at a reload.

**Their gates, met:** what `RecordLogic` held is on `RecordRegistry`; the room a list has left on `InboxRegistry`; the alert numbers on the
person; where an arrival stands on the connection (`getArrival`). The inbox's turns are the store's (`keptTurns`). `lib/` names `App` as
often as before (`getOpens` and `getNotifyLevel` are `AetherHosted`'s, with a default). `Avatar.isAttended` answers for a parked body, as
`isConnected` does. A session starts and ends by player id, what waits to be decided is asked by identity, and `chat posting` takes its
actor from who is acting. A sign-in a channel has not seen is counted off the end of the list, not searched for.

⛔ **`lint:set-scans` is red by four reads, parked for the owner** (a rise is theirs, a commit of its own). Three lines moved and are no rise.

| rule | read | why it is one |
|---|---|---|
| M1 | `SocialLogic.onSignInChangedImpl` · `connectedAvatars` | LEGIT: a security alert is told to everybody playing as it goes up (requirements, *what happens on its own*) |
| M3 | `RecordLogic.detailsOf` · `DiagnosticApi.list()` | LEGIT, as `errors` is listed: the few references `log` is about to show. ⚠ `diagnostics` has no index on `ref`, so it reads the rows the TTL has left; a sparse index named `ref` would end that, and is the owner's to allow |
| D4 | `SocialLogic.keyed` · `DocumentApi.findKept` | FP: one card key, as `CourtLogic.casesKeyed` is listed |
| D4 | `SocialLogic.newsRows` · `DocumentApi.shippedOfKind` | LEGIT: the eight kinds of news packs ship, as `PenCatalogue.all`; the one asked by path is a point read |

⛔ **`lint:ceiling-rises` is red by two of this branch's own commits**, both older than the gate: c097e57383 (`lint:subcommand-words` 72 → 74, *"Raise it to
74"*) and 36a1cc8a8b (74 → 78, *"everything is fine with me"*). The gate replays every commit since master, and a later commit cannot mend an earlier
one. The merge itself raises nothing.

**Verified 2026-12-30**, port 2033, each drive on a fresh world, on the merged code: the whole `inbox.dirty` 37 of 37 (13 min) · the walk 3 of 3 ·
`hiring.dirty` 22 · `court.dirty` 18 · `floor.dirty` 18 · `moderation-go-live.dirty` 24, step 12's `;wave` and `;dance` for the first time ·
`forums` 56 · `sweep-2.dirty` 32, added because the way in, hiring's and the floor's told lines, presence and a restart are all ours too.
Types, server, client and wire typecheck. Client tests 1559 of 1559. The near tests: 1,582 files of 1,590 green, and the eight that were not are mended and green
(seven were fixtures of the two sides meeting; the eighth, a snapshot, was the box's load).

- `aether-devices.dirty` 28, two known failing: its X12 was red here and on a fresh master (#185, the dorm lobby loses its way up once it has stood empty). The
  drives sign out for real now (`Session.signOut`, #190), which is what shows it; the keychain is its own step and the door is
  marked known failing, as step 18 is.
- `economic-bootstrap.dirty` 13 of 14, run for its estate steps, which had not run on this branch: 10 and 11 pass. Its step 12 (a second edition of
  the Gazette's index) is red on a fresh master the same way.

Not run: the full suite and `lint:family` (`/finalize`'s).

## The second audit (2026-12-30), finding by finding

**Impact:** whatever is told to a person who is not standing beside whoever tells it: inside a circle, under a hood, or signed out and back.

1. **One person in a circle silenced an alert for everybody, and nothing told to them was kept.** Fixed. A person is asked by the body they left
   (`SocialLogic.listeners`, `fileNotification`); the worn one is asked for its connections and its own subscriptions. Word from inside is filed
   in the field (`SocialLogic.across`). The boundary's exempt list is as it was. Each person is asked, told and counted alone, and a failure is a diagnostic
   (`say`, `pokeInboxes`, `ChannelCatalogue.sendLine`, `MudlogLogic.emit`, `CommsMixin.tell` and `announce`).
   - Found by looking for the rest: a reboot's lines stopped at the first person inside (`tellEveryone` → `logLevel`); a channel line said inside
     broke at its first reader (`canBeShown`); the open card of somebody inside was never refreshed from outside (`NotificationsSource`).
   - ⚠ **Older than this branch, and in the way of 1c:** no line could leave a circle at all, `dm` and `chat` alike. What a receiver does with a
     line asks itself, and the boundary denied that hop; so were `kindOf` and `getPresentationMml`, part of every name. The names are read
     across, as `describe` is. ⭐ **The line is handled where its receiver is** (reworked at the coordinator's review): the filter and the handler
     run in the receiver's own scope, by the gate itself; what is filed, counted or remembered for somebody runs there too, by
     `SecurityApi.atReceiver`. The first version ran them with the boundary open, and master ran a circle body's authored filter in the
     field's scope, on a line sent it from the field. ⛔ A **channel** line typed inside still does not leave: a plain post introduces its speaker to each
     reader (`introduceOnChannel`), which asks and teaches a body outside, and that write is denied on purpose. Left for a ruling. A person
     inside has no phone of theirs in there (by design), so today only somebody who makes one can send anything.
2. **`cat ~/phone/<n>` said who was under the hood.** Fixed: such an entry has no `from`, no `cohort` and no `dm:` place, and `veiled` is not stored.
   Block and ignore are asked before it is filed. ⛔ **Lost:** once the live record of the message is gone (a sign-in, a restart, another body),
   `reply` cannot answer it, and answers nobody rather than whoever wrote before.
3. **A `dm` to a hooded contact printed nothing.** Fixed: they are sent the same line as anybody, and the sender's line is as it was.
4. **`reply` named them once the hood was off.** Fixed: answered only while they wear it. Beside it: somebody who puts a hood *on* after writing is
   answered by the name they were called, or *someone*. It said *a hooded figure*, which told whose hood it was.
5. **`dm hooded,bea` told whether they were one person.** Fixed: always two in the line; one person is sent it once.
6. **An enactment told twice, in public.** Fixed: the author's entry and each forwarded one are filed at a key of their own (`once`), and the feed's
   ring holds its line by its key. "Carried" is owed again with the law. ⚠ The ring is memory: after a crash the feed's line is said once more, as
   the floors catch up, before anybody is let in.
7. **A filed group message forgot who was hooded.** Fixed by leaving them out. ⛔ **Lost:** a `reply` from the stored message does not reach them.
8. **A hooded sender was signed by their job to somebody away.** Fixed: signed as they look.
9. **After a sign-out whose body had to stay, not everything unread was told.** Fixed (`PlayerMixin.endSession`).
10. **A session's log could outlive it.** Fixed: the last body of a person's, going with nobody at the line, ends it. ⚠ Not every last body: in a
    death the next one is not standing yet, and the drive's 24a caught the log ending there.
11. **Comments and docs.** Corrected, *Tells its author again* above included.

**`lint:set-scans`, the four reads:** none can be met without an index or a line in the list, so nothing was changed and nothing added.

| read | an honest fix? | what it would take, for the owner |
|---|---|---|
| `onSignInChangedImpl` · `connectedAvatars` | No. The answer IS everybody online, and it is a tracked answer already. | One line, `LEGIT`, as `relayPresenceImpl` and `fanImpl` have. |
| `RecordLogic.detailsOf` · `DiagnosticApi.list()` | Not with the indexes there are: a row's `author` is its code's, not the person's whose command broke, so nothing else narrows it. | An index `{ ref: 1 }`, sparse, on `diagnostics` (written only for a row with a reference), and a read of its own by reference with the listing's rule, some 15 lines: no list line then. Or a `LEGIT` line and no index: it reads the seven days of rows the TTL leaves. |
| `keyed` · `DocumentApi.findKept` | It is one: a read by a card key, on a declared index. The gate flags the call by its name. | One line, `FP`, as `CourtLogic.casesKeyed` and `applicationRowsFor` have. |
| `newsRows` · `DocumentApi.shippedOfKind` | Half: one kind is asked by its path. All of them are the eight rows `notify` prints; a catalogue would only move the call, as `PenCatalogue.all` did. | One line, `LEGIT`. |

**Verified 2026-12-30**, port 2033, each drive on a fresh world. Steps 30 and 31 are new and drive what no drive touched: a circle, and a hood.
The whole `inbox.dirty`: 39 of 39 in one run (13 min) · `circle.dirty` 6 of 6 · `forums` 56 of 56 · the walk 3 of 3, all on the final code.
Before the line's handling was reworked: `floor.dirty` 18 of 18 and `aether-devices.dirty` 28, one skipped. The near tests: 876 files green of
878, one skipped, one red and mended (the list of places a continuation is replanted, which `atReceiver` joins as run at once, not deferred).
Not driven, each with its unit test only: a reboot's line to somebody inside, an enactment finished twice, the two of 9 and 10, an authored
filter on a body in a circle.

**Found beside them, left alone:** a hood only held in the hand hides whoever holds it (`DisguisableMixin.getDisguise` asks every slot, the hands
too), older than this branch; an app uninstalled inside a circle comes back on the way out, and what it had said does not (`clearApp` clears the
person's own list).
