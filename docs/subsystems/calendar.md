# Calendar — one calendar, held by anything

A **calendar** is a list of dated entries kept by whoever needs one: a
played person (reminders a clinician wrote, a date they added), a
publishing organization (the Office's dated events), a program (when the
show airs). ⭐ **There is one calendar** (front-page-sources W8, the
owner's review: *"we already have support for calendar app on for
players, why can't we abstract to general calendars with recurrent events
on them … they should use each other"*): one entry value, one set of
rules, one verb, and the front page's *Coming up* reads several of them
merged. Seeded thin by the clinical-medicine build as the honest home for
*"come back in two weeks"*; the slate is
`docs/slates/engine/personal-calendar-slate.md`.

⚠ **Distinct from the world calendar** (`lib/time/DefaultCalendar`), which
is the shared game date. A calendar here is somebody's diary or schedule.

## The entry — two clocks, an optional repeat

**`CalendarEntry`** (`lib/calendar/CalendarEntry.ts`, a value object) is
`{ id, label, source, addedAtS, firedAtS?, clock, whenGameS?, on?, at?,
zone?, every?, remindS?, remindFromMs?, remindedAtMs?, snoozedUntilMs? }`:

- **`clock: 'game'`** — `whenGameS`, a world-clock second. What medicine
  writes; it **pings** its keeper when it comes due. An entry stored
  before the clock was named has only `whenGameS` and reads as `game` (no
  migration).
- **`clock: 'wall'`** — `on` (`YYYY-MM-DD`), optionally `at` (`HH:MM`) and
  the IANA `zone` it is told in, held by `WallTime` (front-page-sources
  D16): a moment in the visitor's real week. The show and the Office's
  events. ⚠ **A wall entry says nothing when it comes, unless its keeper
  asked to be reminded** (§ Reminders), and only a person's own calendar
  takes a reminder: an organization has nobody to remind.
- **`every: 'week'`** (wall entries) — repeats on the weekday of `on`,
  **starting on `on`**: *the show returns Jan 2, weekly* is one entry, and
  a break is simply the weeks before `on` (this replaced the program's
  `returnsOn`). A weekly occurrence keeps its wall time across DST.

`entry.nextOccurrenceAfter(now)` answers on the entry's own clock (ms for
wall, seconds for game); `occurrenceAfter(nowMs)` answers a wall
occurrence as its dated `WallTime`. ⚠ An occurrence at exactly now is
still the next (the show is starting); a timed one a second past is
gone; a date-only one lasts until its date has ended everywhere (D18).
`wallInWords()` — *Saturdays at 10:00 America/Los_Angeles, from
2027-01-02*.

**`Agenda`** (`lib/calendar/Agenda.ts`) is a calendar's entries read and
changed by one set of rules: `adding(words, addedAtS)` (the date, an
optional leading `HH:MM`, the label — judged by `WallTime`; each bad part
THROWS its row: `calendar-needs-date`, `bad-date`, `bad-time`,
`bad-time-zone`, `time-needs-zone`, `calendar-needs-label`), `without(id)`
(`calendar-no-such-entry`), `upcoming(nowMs, limit)` (one occurrence per
wall entry, soonest first) and `nextOccurrenceAfter(nowMs)`. Wall entries
get an eight-character base58 id, typeable.

## The three holders, each on its own store (W8 C1a)

| holder | how it holds the Agenda | store | who writes | who reads |
|---|---|---|---|---|
| a played person | **`CalendarApp`**, the Calendar on their line, which composes **`CalendarMixin`** (`lib/calendar/Calendar.ts`, `Mixins.Calendar`, `MixinApi.isCalendarKeeping`) — `calendarEntries` | the person's snapshot, nested under `apps` ([exchange.md](./exchange.md)) | the person; medicine (`addCalendarEntry`) | the person |
| a publishing organization | the `calendar` document at `<publisher>/calendar` | the document tree, filing transport `calendar` (`DocumentApi.saveCalendar`, gated to `PressLogic`) | a publishing position (`press post --as`'s rule) | anyone |
| a program | `ProgramData.calendar` | its own record (`DocumentApi.saveProgram`) | the program's pen | anyone |

⭐ **The calendar lives in the app** (owner: *"yeah the calendar should live in
the app"*): installed it is kept, uninstalled it is forgotten, and an NPC has
none. A person's calendar is found by what it is, never by name:
`person.getHostedApp((a) => MixinApi.isCalendarKeeping(a))`; the `calendar`
controllers ask it in one place (`CalendarControllerBase.ownCalendar`).

⭐ **The mixin knows no app, line or player.** Its host says who it tells
(`calendarKeeper`, by default itself; the app answers its person), so a diary or
somebody who minds their own could keep one as it is. Nothing ships that does.

⚠ **Why the other two do not compose the mixin.** An Organization is a
template-hydrated singleton with no runtime store of its own, and
`lint:instanceable` invariant 15 keeps `PersistableMixin` off a
non-container; a `Program` is a value object over its document, not a
Stuff. So both keep the same `Agenda` in the store they already have, and
the mixin stays a Stuff's hold on one. ⚠ A person's entries are written
in memory and captured with the person (logout, the periodic save, the
shutdown sweep) — no explicit capture per entry, as before.

The mixin: `addCalendarEntry({label, whenGameS, source})` (game; the
author seam: the keeper's, and whoever has the keeper to hand, which is
how a clinician writes *remove stitches*), and the keeper's alone, acting:
`amendCalendar(change)` (one `CalendarChange` — `{kind: 'add', words}` | `{kind: 'remove', id}` — judged by `Agenda.applying`; throws the refusal),
`getCalendar()`, `getCalendarEntries()`, `removeCalendarEntry(id)` (throws
`calendar-no-such-entry`), `snoozeReminder(spanS)`, `followCalendar` and
`unfollowCalendar`. Then `dueCalendarEntries(nowS)` (game entries),
`rescheduleCalendarPing()` and `tellDueCalendarEntries()`.

## The ping (game entries)

`rescheduleCalendarPing()` waits for the next game entry and the next reminder
(`Waits`, one wait on each clock, shared with `RemindingMixin`:
[timepieces.md](./timepieces.md)); it is asked again after every change and
when the person's record is back (`CalendarApp.onRestored`). What comes
stamps `firedAtS` and pushes *"Your calendar: <label>."* to self (topic
`session.notice`). ⭐ The ping is **timeliness, never validity** —
`calendar` lists overdue entries regardless of whether the one-shot fired.
⭐ One that comes when nobody can be shown it is offered to the host first
(`missedCalendarEntry`): the Calendar app files it on the phone's list as a
reminder missed and stamps it. Whatever comes while they are there is told by
the calendar's own call. What is found due when they next can be reached is told
if it came within five minutes, on whichever clock it is kept by, with how long
is left; older than that, it was missed and is never told late. A host that keeps nothing leaves it owed, unstamped, and
it is told when they next can be shown it (`onReached`: they came in, or acted).

## Reminders (wall entries)

`calendar add … --remind <span>` keeps `remindS` on the entry, and its keeper is
told that long before each occurrence: *Your calendar: The show, in 30 minutes.*
`CalendarEntry.nextReminderMs()` derives the moment, from the first occurrence
they have not been told of; the mixin waits for the soonest of them as it does for the
ping. There is still no wall-clock
scheduler: a wait is a wait, and a moment already past is told at once.

- A weekly entry reminds every week; after five weeks away, once.
- `calendar snooze [<span>]` puts off **the last thing that reminded you**, a
  clinician's date included (`snoozedUntilMs`; ten minutes when you do not say).
- Once the occurrence has begun the line no longer says how soon.
- ⛔ Nothing followed ever reminds anybody, and an entry with no `--remind`
  never says anything. `--remind` with `--as` is refused.

## The verb — `calendar`

**`CalendarApp`** (`platform/idea/CalendarApp.ts`, row
`/platform/idea/app/calendar`) is installed on the person by
the row's `installedApps`; its `commandContributions.self` flows the
**`calendar`** verb onto the host (view
`platform/cmd/social/gathering/calendar.yaml`):

- `calendar` — your own, led by **the day ahead** (below): game entries
  overdue first (on the world's calendar, `DefaultCalendar.formatDate`),
  then wall entries by their next occurrence in their own zone, the past
  ones last; each with its `[id]`.
- `calendar add <date> [<time>] <what> [--zone <iana>] [--every week]
  [--remind <span>]` — a wall entry. A time needs `--zone`. Game-clock entries stay code-written
  (medicine); there is no game-date parser.
- `calendar delete <id>`.
- `calendar snooze [<span>]` — § Reminders.
- `--as <path>` (verb-scoped) — whose calendar: an organization by its
  path (`/compact/executive/organization/prime-minister`) → `PressApi.calendarOf` / `amendCalendar`; a
  program by its record's (`/platform/programs/<name>`) →
  `StreamApi.programCalendar` / `amendProgram({ calendar: change })`.
  a floor
  body by its path (`/compact/legislature`) → `FloorApi.calendarOf`, read
  only. The path names the holder; **the holder's own logic decides who may
  write** (`calendar-not-yours`, `not-your-program`); `calendar-no-holder`
  for a path that keeps none, `no-calendar` for somebody whose line keeps none;
  `calendar-derived` when a floor body is written to — its elections are its
  calendar.
- `calendar follow <calendar>` · `calendar unfollow <calendar>` — by path or
  by NAME (`the Compact`): § Following.

One controller per subcommand (`CalendarController`,
`CalendarAddController`, `CalendarDeleteController` over
`CalendarControllerBase`); they are IO — every refusal is the holder's,
passed on to its row.

### ⭐ The day ahead (one-clock W6)

Bare `calendar` on your own calendar says how long things are in REAL time (one-clock D4; owner,
2026-12-12). (The phone's timers, stopwatch and alarms are another app, the Clock: [timepieces.md](./timepieces.md).) It leads with the
world's time and date, then what is coming where you stand, then your
entries — every span in real minutes, so a player reads *Sunset in about
1 hour 25 minutes* and knows what that means at the keyboard:

```
Now: 14:20, Fourday the 4th of Arienle.
  Sunset in about 1 hour 25 minutes.
  Dave's Bar is open around the clock.
  Next holiday: First Cut (Ninefold Hold), 1 Ingot, in 17 days.
  Your entries:
    Fiveday, 4 Arienle 1 23:20: stitches out [7Hk2pQ9x]  (in about 2 hours)
```

- **Now** — `calendar-now`, the date by `DefaultCalendar.formatDate`'s
  `{weekday} the {dayOrdinal} of {month}`.
- **The sun** — `calendar-sunset` by day, `calendar-sunrise` by night:
  `CelestialApi.nextSunChange` decides which comes next at your place
  (`{ which, atS, inS }`); `null` on a polar day or night skips the line.
- **The place** — the business you stand in (`EmploymentApi.businessAt`)
  answers its own next change from its authored opening hours
  (`Business.openingChangeAfter`, [employment.md § Opening
  hours](./employment.md)): `calendar-place-closes` /
  `calendar-place-opens` / `calendar-place-always`. No business, or no
  hours authored, says nothing.
- **The holidays** (culture-language D6) — `calendar-holiday-today`, a
  line per holiday kept today (*Today is First Cut (Ninefold Hold).*);
  else `calendar-holiday-next`, a line per holiday on the next game day
  that has any (*Next holiday: First Cut (Ninefold Hold), 1 Ingot, in 17
  days.*; *in 1 day* singular, in the row). ⚠ This is the one span on the
  card in **game** days, not real time (G13). Everyone sees every
  culture's holidays, no app or seat needed. The answer is
  `CultureApi.cultures().nextHoliday(nowS)` — one lookup in the
  catalogue's holiday index, never a walk over cultures — and only
  canonical (`/culture/…`) or published-locality cultures are on it (P29).
  See [culture.md § Holidays](./culture.md).
- **Your entries** — `calendar-entries`, then `calendar-entry-in` per
  entry: the shipped entry line, `[id]` kept, plus *(in about …)* while it
  is ahead (`CalendarEntry.realSecondsUntil` — a game entry's span through
  `WorldClockApi.toRealSeconds`, a wall entry's real already); an overdue
  or past entry has no span. With none, `calendar-empty`.

Every span is worded by **`GrammarApi.aboutSpan(realSeconds)`**: the
nearest five minutes under three hours, the nearest hour under two days,
whole days past that; *about N minutes* under five, *under a minute* under
one. The rows carry the indents; the controller only picks rows (P5). With
`--as`, the calendar reads as it always did — an organization or a program
has no place to stand in.

⚠ **Still no `CalendarApi`.** Each holder's seam is its own (the mixin
method; `PressApi`; `StreamApi`), and `CalendarApi.add(holder, …)` would
be the `XApi.verb(host, …)` shape `lint:object-verbs` holds at zero.

## ⭐ Following a public calendar

A body follows calendars it does not keep: an organization's, a program's, a
floor body's. **Nothing followed is copied** — each holder is asked at the
read, and `lib/calendar/FollowedCalendars` merges what they answer: every
coming entry soonest first, marked by whose it is unless the entry is its
holder's own airing. Bare `calendar` leads with those, then your own
entries, and closes with *You follow: …*.

- **The defaults are the front page's**: the calendars *Coming up* reads (the
  `press.frontPage` publishers, the featured program, the Compact's
  legislature). ⭐ `CalendarMixin` stores only the DEVIATIONS from them —
  `calendarFollowed` and `calendarUnfollowed` — so a default added later
  reaches everybody who has not said no. `calendarFollows(defaults)` answers
  the list; both fields fork to the Calendar on a character's other bodies (`forkSlice_Calendar`, carried
  by the line's slice), whose own entries start empty.
- **A name is one more way to say a path** (`GrammarApi.nameAmong` over the
  calendars the reader already sees), then read as a typed path is.
- ⚠ `calendar` is an app: a shade keeps its follows and gets the shipped
  *nothing you carry reaches your line*.

**A floor body's calendar** (`FloorApi.calendarOf`, Public) is derived from
its elections: a seat with a vote open is a dated row (*Speaker of the
Capital House — the vote closes*), seats with nominations open share one
undated sentence, a held seat is no row. It carries seat names, a phase and
instants — never who stands. The body names it with `calendarName` (*the
Compact*); without one it is *the ‹name›*.

## *Coming up* — calendars merged

`GET /api/front`'s `events` slice is the upcoming occurrences of the
`press.frontPage` publishers' calendars (`PressApi.comingUp`), the
featured program's (`StreamApi.comingUp`) and the legislature's
(`FloorApi.calendarOf`), each absent alone, merged soonest first with the
undated row last — each row `{ headline: label, date, atMs?, undated? }`
(`FrontEvent`). Six are sent; the page shows five, and a sixth offers *The
full calendar*. `show.nextShowAt` is the featured program's next
occurrence; the client formats both in the visitor's zone with the one
`formatShowTime`. See [press.md](./press.md),
[livestream.md](./livestream.md) and
[client-shell.md § The front door](./client-shell.md).

## The medicine consumer

`suture` and `operate` (`trade-medicine`) write the return date when a
`competent+` treater acts, on the patient's own Calendar. A patient whose line
keeps none, and an NPC, get no entry, and `suture` says *The return date is on
their calendar.* only when it is. ⚠ **`assess` stays present-state only** — never a future date.

## History

Shipped by the clinical-medicine build (W4, plan D12). Made the one
calendar by front-page-sources W8 (MR !686; its plan retired at the sweep,
W8): the clock and the weekly repeat, the organization's and the
program's calendars, `calendar add|delete|--as`; the release event date,
the program slot and `program schedule` retired. Following, and a floor
body's calendar, are the front-page build's (2026-12, MR !927). The calendar moved off
the body and into the app with the wearables build (2026-12).
