# The front page at launch — a brief for Claude Design

**For:** a design pass on Saxonberg's front page (mud.panterasbox.com), the page a stranger sees before signing in.
**Grounding rule:** every figure, name and line on this page is **real data** — read from the game or the Compact's
books — or the block is **absent**. Design the layout, the type, the hierarchy and the words around the data. **Never
invent a figure, a headline, an event or a name.** Where this brief says *absent* or *empty*, design that state too.

**What exists today:** [`shipped-desktop.png`](./shipped-desktop.png) and [`shipped-phone.png`](./shipped-phone.png), taken
2026-12-23 from a fresh launch world on the current code. They are the real components: the sign-in buttons, the guild
box and the footer are as shipped. The local world has no founder character, no show and no Capital House members, so the
masthead, the broadcast tile and Fund's figures are missing from the shots. On the live box they are present (below).
⚠ The dashed *dev login* box appears only on a developer's machine.

## What the page is for

The visitor knows one word: *Saxonberg*. The page teaches **the Compact**, the game's written constitution, and how it
reaches into the game's systems. The Compact's legislature has **three houses: Capital, Labor and Consumer**. A person can
take part in **any, all or none** of them. Each block shows one house touching something real: what the game needs, what
it costs, who is being hired, when the votes are.

**Tone** (the owner): respect the viewer. Plain words. Don't get clever. Tease the depth without explaining all of it.
- ⛔ No *"What you're signing up for"*. It reads as ominous, like a trap. Replace the heading.
- ⛔ Nothing like the old *"Articles of Enrollment"*. No ceremony, no costume.
- ⛔ No *"coming soon"* or *"under construction"*. A block is real, or it is not there.

## The names to use

| thing | say |
|---|---|
| the platform | **Saxonberg** (never "the world") |
| the community | **Pantera's Box** |
| the masthead's seat | **Acting Prime Minister** (the founder holds the seat by default until it is handed off) |
| the livestream | **the weekly broadcast from the Acting PM**. Not "the show", not "the Bobalu Show" |
| the legislature's three parts | **the Capital House · the Labor House · the Consumer House** |
| the money in the game | **zorkmids**, written `z` (`33z`) |

## The blocks, with launch-day data

### Host bar
*A Pantera's Box community ↗*, linking to panterasbox.com. Static.

### Identity and masthead
- **Saxonberg** with the seal, and: *"The platform the Pantera's Box community is building together, run under a written
  Compact. It isn't finished — you'd be joining before Ratification."* (shipped; rewording is in scope)
- **Masthead:** the seat holder's character name (the founder's Compact character, as the broadcast shows it), with
  **ACTING PRIME MINISTER** under it and their avatar mark (a glowing `@` on black).

### Capital (Fund today)
Real money keeps the game running. It earns a say in the Capital House **and buys nothing else** (the constitution,
Art. I §2).
- **Running costs**, from the books: last month's total spend. **December's total isn't booked yet.** The estimate is
  about **$244** (Claude $200, Lightsail ~$12, Descript ~$24, email ~$5, DNS and leftover AWS ~$3). The owner books the
  real invoices before launch.
- **Raised:** support from other people (Twitch, YouTube, Kick), a running total. **$0 at launch.** It is never the
  founder's own money, and it never names who gave.
- **Progress bars** (the owner wants them): raised against running costs, e.g. *$0 of $244 this month*. At launch the
  bar is empty, and that is the honest state.
- **The Capital House:** *The Capital House — X capital · N members*. On the live box this is the real roll; on a fresh
  world it is absent.
- No proposals, no targets beyond costs, no support button. You can only give after signing in.

### Labor (Make today)
- Shipped today: the Moderators' Guild box (the screenshot), as the live read returns it:
  > **the Moderators' Guild** — *a private guild · 0 members · membership is unpaid* · **apply to join →**
  > hired by **the Constabulary** — constable · 0 of 5 seats filled · *keeping the peace as a constable* · unpaid
  > hired by **the Saxonberg Post** — moderator · 0 of 2 seats filled · *keeping the Post's channels* · unpaid
  > hired by **the Sergeant at Arms** — floor-deputy · 0 of 3 seats filled · *keeping order on the floor* · unpaid
- **The owner's direction:** say that **the Moderators' Guild is accepting moderators**, and keep the assignments inside
  the game. One line and a link, e.g. *Moderators' Guild — accepting moderators · apply to join →*. Absent when the
  guild's ad is closed.

### Consumer (Play today): what the game needs, goods and services
From the job board at Dave's Bar, the one public board in the launch world.
- **Goods:** what Dave's Bar is short of. The head bartender posts a bounty for each short stock line, priced at the
  Market Street price plus **3z** carriage. Real prices: gin, vodka, whiskey, rums and tequila 10z a bottle · liqueurs
  14z · vermouth 7z · bitters 8z · wine 5z · an ale or lager keg 30z · mixers 2z · limes, lemons and oranges 2z a bag ·
  olives and cherries 3z a jar · ice 2z · glassware 2–3z. Ranked by money waiting. Show at most three.
  ⚠ **At the very first minute the bar is fully stocked, so Goods is empty.** Lines appear within an hour of people
  drinking. Design the empty state, and an ordinary evening, e.g. *Ale, a keg · Dave's Bar · 33z*.
- **Services:** the one job Dave staffs, **the run to Market Street**: fetch the goods from the Market Street shops and
  bring them back to the bar. It pays **3z a run on top of the goods**. Shown while any goods bounty is open; absent when
  none is.
- No "how it's made" links. Never "make your own and sell it to Dave": nobody can make gin yet.

### Sign in (keep the shipped components)
- **Continue with Google · Continue with Twitch · Continue with Kick** (seal red, white mark). Each is greyed when the
  server lacks its keys. ⚠ On the live box today only Google is configured; Twitch and Kick wait for keys (#65).
- **Look around as a guest**, then *"A guest keeps nothing, and nobody can find them."*
- **Who's on:** *"Nobody is connected right now. The lounge still works, and the world is yours to wander."*, or *"One
  person is connected right now."*, or *"N people are connected right now."*
- *"Your characters and what they own are kept."*
- ⭐ **New: the age question.** It appears on pressing any of these, before anything else. Neutral wording: *What year
  were you born?* (year, month), *Continue*, and *We keep only whether you are 13 or older. Terms of use · Privacy*.
  Under 13: *"Sorry — you need to be 13 or older to play Saxonberg."* and nothing else.

### The broadcast tile
- **Offline:** the glowing `@` on black, *Offline · next broadcast Sat, Jan 2 · 10 a.m. PST*. Saturdays 10:00 a.m.
  Pacific, the owner's slot.
- **Live:** the real carrier embed (Twitch / YouTube / Kick) plays in the tile. Use the shipped player, not a mock.
- Byline: *the weekly broadcast from the Acting PM*, with the host's character name. *Sign in to watch it inside
  Saxonberg.*

### From the Office of the Prime Minister (Latest)
- The Office's newest three notices: a date and a headline, each opening its full page.
- ⚠ **On the live box today there are none.** At launch the first notice will be **the first weekly release notes**,
  posted by the Office (headline = the week's summary; the full notes on its own page). Its text is the owner's. Design
  for **one item**, and for **none** (absent).

### Coming up
- **Sat, Jan 2 · 10 a.m. PST** — *The weekly broadcast from the Acting PM* (and every Saturday).
- **To be set** — *Elections · Speakers of the Capital, Labor and Consumer Houses*. All three seats are vacant and no
  vote is scheduled yet. When a house's vote opens, it gets its own dated row.
- Nothing else is dated today. Show at most four rows.

### Footer
panterasbox.com · the broadcast on Twitch / YouTube / Kick (when a feed is set) · Source (AGPL) · Conduct code ·
Moderation log · Capital terms · ⭐ **Terms of use** · ⭐ **Privacy** · the version (*Saxonberg 2026.52 · alpha*).

## Known layout problems (visible in the screenshots)
- The **news band is empty** and still takes space when Latest and Coming up have nothing.
- **Empty space under the left column** beside the sign-in panel, and between the fold and the news band.
- On a phone, sign-in comes first and the chambers follow (keep that order).

## Out of scope for the design
A playable stream as the page's headliner (signing in is the point) · the books' line items · ads for any office other
than the moderators · the Guild Master, Sergeant at Arms and other offices on the calendar (they stay inside the game).
