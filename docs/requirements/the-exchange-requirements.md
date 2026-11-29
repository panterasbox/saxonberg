# The Exchange — requirements

**Kind:** feature
**Leads from:** kernel — your line, the store's purchase path, credentials on the line, and how an
app's verbs show are platform and `/system/` substrate. **First consumers, in this build:**
- every shipped app: Messages, Broadcast, Wallet, Calendar and Forums;
- every shipped credential: the payment link, TPA clearance, and the wallet's keychain entries;
- the TPA (`register`, `teleport`, Tootie's `procure card`);
- Goodkin's bank app, the first app listed by a pack other than the platform.

**The Exchange is the in-game phone company and app store in one.** Every player has a **line**
there: their account, holding the apps they've installed, the licenses they've bought, and every
aether credential an institution has issued them. A phone (or the guest's implant, or a travel
card) is only a window onto that line. Lose the phone, buy another, and everything is still there.
Today apps sit in three different places: on the device (Messages, Broadcast), on the character
(Wallet, Calendar, Forums), or nowhere a store can see. Credentials sit on the character, so the
TPA reads your clearance from your body. This build gives all of it one home and one authority.
It makes installing an app a purchase, which can be free. And it shows, everywhere a player looks,
which app a verb comes from and which device it reaches you through.

Seeded by [aether-devices-slate](../slates/engine/aether-devices-slate.md) § 12 (the Exchange,
decided 2026-11-24) and [eternal-city-slate](../slates/world/eternal-city-slate.md) § 6e (Goodkin's
app). The decisions taken in the requirements conversation (2026-11-29) are under *Surface
decisions*. The reuse ledger is aether-devices-slate § 12.10.

---

## What already exists

The shipped surface, from [aether-devices.md](../subsystems/aether-devices.md),
[credential.md](../subsystems/credential.md) and [fasttravel.md](../subsystems/fasttravel.md):

- **Devices.**
  - The **Hollis Pal**: every new player's starter phone, bound to them and owner-locked.
  - The **Aevex Meridian**, sold.
  - The **implant**: guests only, always on.
  - The **headset**: the implant, worn.
  - **Shades** carry the aether by nature.
  - A phone has a battery, a charger, and a power switch. When a device can't reach, its apps'
    verbs are refused with the reason (*dead — charge it*).
- **Apps — five, in three places.**
  - On the device: **Messages** (`dm`, `reply`, `chat` and remote emotes need it) and
    **Broadcast** (`program`, `rodney` from anywhere).
  - On the character, every login: **Wallet** (`pay`, `wallet`), **Calendar** (`calendar`) and
    **Forums** (`forum`).
- **`apps`** lists, installs and uninstalls (`apps install <app> [on <device>]`), free and instant,
  on one device. A store of **two listings** (Messages, Broadcast) that any pack may add to.
- **Credentials.** The wallet holds three kinds:
  - **payment**: the link to a bank account;
  - **travel**: TPA clearance, written by `register`;
  - **key**: the keychain.

  The NPC shape of payment is a physical **house card** dealt at hire. NPCs have no wallet app and
  no device.
- **The travel card** is a carried instrument that lets you use the TPA at all. It sits beside the
  clearance on your identity, so the un-implanted are never stranded. Tootie gives a lost one back
  free (`procure card`). Dave's paper ticket is a separate bearer ticket.
- **`which <verb>`** names where a verb comes from: *fish — the rod in your right hand*.
- **Goodkin's bank** runs the `bank` verbs at its counter (`statement`, `transfer`, `deposit`,
  `withdraw`).

**Not built anywhere:** a line or account, purchase or pricing of apps, licenses, a publisher, the
Exchange itself, credentials anywhere but the character, and an app's carrier in `which`.

⚠ **In flight, collisions noted below.**
- The **locks requirements** (agreed, not built) ship the `aether` lock technology, whose access
  "is named in a record".
- The **TPA redesign** (pricing and mana) is coming; it touches neither cards nor clearance.
- The **spending-grants slate** (designed) puts `wallet grant` on the Wallet app.

**Therefore what is genuinely new here is:**
- the line, and the Exchange that keeps it (one `/system/` pack);
- the purchase: price, settle, license, then install;
- moving the five apps and the three credential kinds onto the line;
- the travel card as a carrier that shows your line;
- the "through" relation in `which`, and in every refusal;
- the works' up/down state, and Messages surviving it;
- Goodkin's app.

Everything else is reuse.

## Goals

- **Your apps, licenses and aether credentials belong to your line, never to a body or a device.**
  Any carrier you bear shows the same line. A new phone shows everything the old one did, with
  nothing to move.
- **There is one app store, the Exchange, and installing is buying.** A listing is free, owned
  (one payment, kept) or subscription (a term that renews).
  - `apps install` confirms the price, settles from the account your wallet links, issues the
    license, then installs. Every refusal comes before any money moves.
  - Uninstalling keeps the license, so reinstalling is free.
  - A lapsed subscription leaves the app installed but refusing, and says so.
  - A paid install is split three ways (publisher, the Exchange's cut, the carriers' makers'
    royalty), by posted Terms. Every leg is a conserved transfer.
- **The Exchange is the one authority over aether credentials.** Your payment link, your TPA
  clearance and your aether keys live on your line. The TPA decides whether to clear you
  (`register`), and the line is the only record of it.
- **Messages and the Wallet are the floor.** They are free, preinstalled, and can't be uninstalled.
  Messages rides the field itself, so when the Exchange's works are down, every other app refuses
  and says why, while `dm` still goes through.
- **A player can see where a verb comes from and how it reaches them.**
  - `which` lists your apps in their own section, headed by the carrier they come through
    (*Your line, through your Hollis Pal*).
  - `which --verb dm` answers *dm — Messages, on your line, through your Hollis Pal*.
  - A refused app verb names the link that broke (*Messages can't reach your line: your Hollis Pal
    is dead. Charge it.*).
  - Chatting never shows any of this, except at most a tooltip on the message frame.
- **The travel card is the cheapest carrier there is.** It has no battery and does one thing: it
  shows your line to a TPA terminal, tap to ride. A player whose phone is dead, lost or stolen can
  still ride home. A card in someone else's hands rides on their clearance, never yours.
- **A pack publishes an app with rows only.** Goodkin's app installs from the store (not
  preloaded) and lends `bank statement` and `bank transfer` from anywhere. A second bank's app is
  rows.

## Non-goals

- **Players publishing their own apps.** The authoring surface, app review, and what a
  player-made app may do → aether-devices-slate § 12.9.
- **Cutting a line or delisting an app, and the criterion, appeal and entrenchment tier for
  doing it.** Nothing in this build can cut a line, and only packs publish, so nothing judges a
  person → aether-devices-slate § 12.9, owed to the build that adds the power.
- **A paid app in the world.** Every shipped listing stays free, and the demo has no fees
  (eternal-city-slate § 6e). The paid and subscription paths are proved with a test-only listing
  → the first paid app arrives when someone has one worth charging for.
- **The Exchange's works on the grid** (a real power load, priced). This build gives the works
  only an up/down state → the power-generation build and aether-devices-slate § 12.4.
- **The Exchange's building and its operators** (app review, line support, `help ask`) → the
  Saxonberg City slate and aether-devices-slate § 12.2.
- **An aether fob** — the owner, 2026-11-29: *"we'll want to invent an aether key they can carry
  without a phone. like a thumbdrive or something"*. For NPCs and the phoneless, at an aether
  lock → the locks build, which makes aether locks (lock-slate; locks-requirements).
- **Aether locks themselves** → the locks build. This build only puts aether key credentials on
  your line, where those locks will read them.
- **Spending grants** (`wallet grant`, the named-holder credential, the printed bearer card)
  → spending-grants-slate, its own build. It lands on the Wallet app as it stands on your line.
- **More verbs converted to apps** (a watch app, news, contacts inside Messages, the map) →
  aether-devices-slate § 12.9.
- **The TPA's departures board as a service app, and unread badges** → aether-devices-slate
  § 12.3 (a lean) and modes-slate.
- **Phone features** (modes, do-not-disturb, notifications and the inbox, flashlight, compass,
  clock, camera, radio, calls) → the next phone build (aether-devices-slate §§ 4, 7) and the
  recording, broadcasting and delivery slates.
- **Device kinds not yet in the world** (the radio, the needle, the telegraph office as a
  device) → their epochs. This build is proved on the phone, the implant, the headset and the
  travel card.
- **The TPA's pricing and mana redesign** → fast-travel-slate. It meets this build only where a
  fare settles from your wallet's payment link.

## Placement

- **The Exchange is a `/system/` pack.** The test: it is true whether or not anyone is
  participating in it. It holds the lines, the store, the licenses, the works' state and the
  credential authority. It is shaped like the TPA: a public utility, not the state, banking
  commercially, appointed by a committee over its own extent.
- **The kernel keeps the shapes**: what a carrier shows and takes in, the `apps` verb, an app as
  a thing that gives verbs, and the "through" relation. They meet over a protocol, the way
  `teleport` meets `TravelNode`. ⚠ The R3 test: carriers, apps and credentials would make sense
  with no Exchange at all, so they are kernel. The store and the lines are the Exchange's.
- **Apps are listed by whoever ships them.** The platform pack ships Messages, Broadcast, Wallet,
  Calendar and Forums. Goodkin's pack ships Goodkin's bank app (a corpo may publish; § Surface decisions). The TPA pack ships the travel card as a
  carrier.
- **A second instance needs no code.** A second bank's app or a new carrier row is rows. ⚠ A new
  *credential kind* is not yet rows (the kinds are a closed list in code); that gap is recorded,
  not closed here.

## Collisions

- **The locks build (agreed, not built).**
  - It names the aether lock's record; this build makes that record your line.
  - ⚠ Its requirements say an aether lock *"needs coverage. Off grid or in a dead zone it cannot
    be reached by mind."* aether-devices-slate § 1 decided the field has **no** coverage and no
    signal strength. That line is the locks build's to correct (posted off-grid places only), and
    is noted on lock-slate.
- **The TPA.**
  - `register` writes your clearance to your line, not your body.
  - `teleport` reads it, and needs a carrier (a phone, the implant, a travel card).
  - Tootie's `procure card` hands out the card, which is now a carrier.
  - Dave's paper ticket is unchanged: a bearer ticket, outside the Exchange.
  - ⚠ **Vocabulary:** the TPA now says *line* for a mana supply line (*Hesk's line*, *the bar's
    line*). Both words stay — a telephone line and a power line are both real English — and prose
    always qualifies them: *your line at the Exchange*, *the bar's power line*.
- **The wallet keychain.** Every lock that ships is a pin-tumbler lock, and issuing its key writes
  **both** a brass `Key` and a matching keychain entry. The keychain entries move to your line
  **as they are**, so no door behaves differently (the owner, 2026-11-29: *"whatever"*). ⚠ By
  § 12.3 a pin-tumbler lock trusts the brass key, not the line, so these entries are a known
  duplicate. The locks build retires them when it ships aether locks. The physical `Key` stays a
  bearer key, outside the Exchange.
- **NPCs.** No line and no phone. They pay with the physical house card dealt at hire, are paid
  wages through the bank, and emote in the room. An NPC can't use anything that needs a line;
  the fob (above) is how that changes.
- **Livestreaming.** Broadcast's `program` and `rodney` come from your line through a carrier,
  instead of from an app installed on one device. The broadcast desk still lends them in the room.
- **The front door and newcomers.**
  - A new player's line opens with the four preinstalled apps: Messages, Wallet, Calendar and
    Forums.
  - A guest has a line too, so the implant shows Messages.
  - Shades reach their line by nature.
- **The spending-grants build** lands `wallet grant` on the Wallet app. Grants are a payment
  matter and stay on the Wallet, not on Goodkin's app (§ 6e).

## Surface decisions

### What the Exchange is **[agreed — the model, 2026-11-29]**

One Exchange for the world, holding one line per player. It is the app store and the one
authority over aether credentials. It runs every app except Messages on its works. It is neither
the state nor a corpo.

### One build **[the owner: *"do it all in one build"*]**

The credentials half lands with the store, not after it.

### Publishers and prices **[the owner: *"agree, go with your recommendation"*]**

- The whole purchase path ships: free, owned and subscription, the three-way split, and licenses.
- Every listing that ships is free, Goodkin's included.
- Publishers are packs only; player publishing waits.
- The paid paths are proved with a test-only listing.

### No cutting, no delisting **[decided by lens 7]**

No verb cuts a line and only packs publish, so nothing in this build judges a person, and no
criterion or appeal is owed yet. The question stays open in § 12.9.

### The travel card stays, as a carrier **[the owner: *"sure that works"*]**

It shows your line to a TPA terminal and nothing else. It has no battery. A replacement is free at
Tootie's window. The clearance is the holder's own line, so a lent card carries nothing.

The first lean, that the card should go, was wrong. Players start with a phone, not the implant,
so with no card a player whose phone was dead or lost would be stranded at the far end of a ride.

### The works have a state, not a power load **[the owner: *"it doesn't really matter to me"*]**

The works are up or down. While they are down, every app but Messages refuses with that reason,
and Messages keeps working. The grid load waits for the power-generation build.

### The floor **[decided by § 1's test]**

Messages and the Wallet can't be uninstalled. *Can this leave someone unable to talk?*
Uninstalling Messages could. Calendar and Forums are preinstalled and removable.

### NPCs have no line **[the owner: *"yeah that works"*]**

Their credentials are physical, which is outside the Exchange by § 12.3. The single authority is
over aether credentials, and was never over bearer cards or brass keys.

### Corpos publish apps; how they package them is theirs **[the owner, 2026-11-29]**

This reverses aether-devices-slate § 12.2's *"corpos do not publish apps"*. The owner: *"it might
be better if the corpo publishes a suite of different apps for different things and you install
whatever apps from whatever corpos you patronize. it's more granular so there's more to manage,
some people might prefer the app-per-corpo approach better I'm not sure. this is something I'd
a/b test if I could."*

- **A listing is one app; a publisher may list one or many.** One app per corpo, or a suite per
  function, is the publisher's choice and never an engine rule, so both can be tried (lens 2,
  enable authors rather than impose).
- **What stays from § 12.2:** a corpo never curates or blocks the store, and never sits as a toll
  on `dm`. Messages and the Wallet stay free and on every line.
- **Two apps offering the same verb is solved with an option, not a new verb.** Each bank app
  lends the `bank` verbs for its own bank. With one bank app installed, `bank statement` just
  works. With two, the verb takes the bank (`bank statement at goodkin`); bare, it refuses and
  names the banks you could mean. At a counter it means that counter's bank, as today.

### Goodkin's app **[eternal-city-slate § 6e, decided]**

- Goodkin publishes one bank app. It installs from the store and is not preloaded.
- It lends `bank statement` and `bank transfer` from anywhere.
- Cash stays at the counter: `deposit` and `withdraw` away from it are refused as today
  (*"There's no bank here"*).

### No starter travel card **[the owner: *"how would you lose access to your phone before you leave the lounge? you can charge it for free"*]**

A new player starts with the Hollis Pal only. The one stranding case left is a phone that dies far
from any charger, and Tootie's free card covers it.

### No migration

Existing per-device installs and per-character apps are replaced, not carried over (no users, no
data).

### Already decided in § 12, carried as written

- Two carriers borne both show the message.
- The device you typed on matters to the fiction, never to the command. No verb takes a device
  option.
- Kind and brand are separate.
- Hardware features belong to the device, not to apps.
- Apps and cards are separate concepts.
- An app's verbs are declared by its class.
- The radial is out of scope.

## Lens pass

1. **Pedagogy.** Real computing: the work happens elsewhere, and a device is a terminal that shows
   what it physically can. A sale is a license because copying costs nothing. ⚠ **Gap:** no
   computing or signals Discipline exists to exercise (§ 12.7). Recorded, not built.
2. **Expression.** A new carrier row, a new listing and a second bank's app are all rows.
   ⚠ **Gap:** a new credential kind still needs code (the kinds are a closed list). The bespoke case, a walled-garden device for a story
   (a prison phone), is one authored row.
3. **Immersion and participation.** A lost phone replaced with your apps intact is how real
   phones work. The travel card is a real transit pass. The works going down while texts still
   arrive is a real outage. Participation seats wait for operators and player publishers
   (non-goals). For now: a phone's maker earns a royalty, and Tootie keeps the card window.
4. **Values.** The forced choice is which carrier to bear: a private implant, a phone that can
   die, or a card that only rides. ⚠ *Everything follows you everywhere* is the attention device.
   Do-not-disturb is per line (grain, the phone build).
5. **Continuity — the strongest.** One line, every carrier, the same verbs; a needle or a
   telegraph counter in another epoch is a new carrier row. Who holds the obsolete half: the card
   window, and later the telegraph office.
6. **Economy.**
   - Hardware carries it: made, sold, charged, lost, replaced.
   - Software is free to copy and, for now, free.
   - The split exists for when the demand arrives; it wasn't there first, so no paid app ships.
   - No new faucet: every paid leg is a conserved transfer.
7. **Governance.** Nothing here judges a person. ⚠ Cutting a line or delisting an app will judge
   one, so the criterion, appeal and entrenchment tier are owed by the build that adds either.
   § 12.9 keeps it open.

## The drive

Every step is tagged with its pace (`instant` · `short` · `span`) and with how its assertion is
made (`player` · `staged`).

### Blocking drive

1. `instant · player` — **A new player's line.** Log in a new character and type `apps`.
   - **See:** Messages, Wallet, Calendar and Forums installed on your line, shown through your
     Hollis Pal; Broadcast and Goodkin's app listed in the store with their prices (free).
   - No device is named as the place an app lives.
2. `instant · player` — **Where a verb comes from.** `which --verb dm`, `which --verb pay`,
   `which phone`, then bare `which`.
   - **See:** *dm — Messages, on your line, through your Hollis Pal*.
   - `which phone` names what it is (`switch`) and what it carries (your line's apps) as two
     parts.
   - Bare `which` has an app section headed *Your line, through your Hollis Pal*.
3. `instant · player` — **The floor can't be removed.** `apps uninstall messages` and
   `apps uninstall wallet` are refused in words. `apps uninstall calendar` succeeds; `calendar` is
   then refused, and names the missing app. `apps install calendar` restores it, free.
4. `instant · player` — **A free install from a pack's listing.** At any place, `apps install
   goodkin`.
   - **See:** the price confirmed (free), the app installed.
   - `bank statement` and `bank transfer` now work away from the bank (a transfer to a second
     player lands on that player's statement).
   - `deposit` away from the counter is refused, as today (*"There's no bank here"*).
   - With a second test-only bank app installed too, a bare `bank statement` is refused, naming
     both banks; `bank statement at goodkin` answers.
5. `instant · staged` — **Buying an app.** With a test-only listing priced at 10z (owned), a
   funded player runs `apps install <it>`.
   - **See:** the confirmation names the price; on yes, the account falls by 10, and the
     publisher, the Exchange and the phone's maker each get their leg, per the posted Terms
     (each statement shows it).
   - The app installs. `apps uninstall` then `apps install` costs nothing the second time: the
     license is kept.
   - An unfunded player is refused **before** any money moves, and nothing installs.
   - Declining the confirmation moves no money.
6. `instant · staged` — **A subscription lapses** (the staged twin of S1). With a test-only
   subscription listing, install it, empty the account, then stage its term as ended.
   - **See:** renewal is tried once and fails for want of funds. The app is still listed, and its
     verb is refused: *your … subscription lapsed — renew it*.
   - Fund the account and `apps install` it again: that renews, settling once and restoring it,
     with the royalty paid again.
   - A funded subscription past its term renews by itself (S1).
7. `instant · player` — **A new phone shows the same line.** Buy an Aevex Meridian at the general
   store, carry both phones, and `dm` a second player.
   - **See:** the second player gets one message.
   - The sender's two screens both show the sent line (two carriers, both at once).
   - Drop the Hollis Pal: everything still works through the Meridian. `which --verb dm` now says
     *through your Aevex Meridian*.
8. `instant · player` — **A dead phone names the link.** Run the phone's battery flat (or switch
   it off) and type `calendar`.
   - **See:** *Calendar can't reach your line: your Hollis Pal is dead. Charge it.*
   - The `which` app section is still listed, greyed under a heading marked *dead — charge it*.
9. `instant · staged` — **The works go down; Messages doesn't.** Stage the Exchange's works as
   down.
   - **See:** `calendar`, `bank statement` and `program` are refused, naming the works.
   - `dm` to another player still arrives.
   - Bring the works back: the apps answer again.
10. `instant · player` — **Clearance lives on your line.** At a TPA terminal, `register`, then
    `teleport` to a cleared destination.
    - **See:** the ride goes through.
    - Hand your travel card to a second player who never registered. They `teleport` to that
      stop and are refused as not registered (the card carried nothing).
11. `instant · player` — **The phoneless still ride.** Run your phone flat away from a charger.
    - **See:** `teleport` is refused, naming the missing carrier.
    - At Tootie's window, `procure card` hands you a card, free.
    - With only the card, `teleport` home goes through, the card showing your line.
12. `instant · player` — **Keys still open their doors.** A player issued a dorm room key opens
    that door exactly as today. `wallet` lists the keychain entry as on your line, and the brass
    key stays a key in your pocket. After the restart (step 15), the keychain entry is still there.
13. `instant · player` — **A guest and a shade.**
    - A guest's implant shows Messages; `dm` works and `apps` lists the guest's line.
    - A shade, with no device, reaches its line by nature: `which --verb dm` says so.
14. `instant · player` — **NPCs untouched.** At Dave's bar the keeper's buying runs, paying by
    house card. A wage settles at a shift's end. Dave emotes in the room. None of them has a
    line.
15. `instant · staged` — **⭐ A restart.** Restart the world. The step 4 player still has
    Goodkin's app, and the step 5 player still holds the license (reinstall is still free). The
    step 10 clearance still rides, and the step 6 lapse still reads lapsed. Nothing is duplicated
    and nothing reverts to a device.
16. `instant · player` — **Light and look.** No new place ships. The TPA terminal where steps
    10–11 happen and Goodkin's counter read as before.

### Soak drive

- S1. `span` — **A subscription runs its term.** Install a test-only monthly subscription and let
  a game month pass with the subscriber offline.
  - **See:** it renews and settles once, with the royalty paid again.
  - With the account emptied, the next term lapses instead.
  - No double charge across the boundary.

## Acceptance criteria

1. **Your line, every carrier.** A player sees the same apps through any carrier they bear. A new
   phone needs nothing moved. No `apps` output and no refusal names a device as where an app
   lives.
2. **Installing is buying, and refusals come first.** Free, owned and subscription listings
   behave as above; a refused or declined purchase moves no money. A paid install's legs show on
   the publisher's, the Exchange's and the maker's statements.
3. **The floor holds.** Messages and the Wallet can't be uninstalled, and `dm` works while the
   works are down.
4. **The Exchange is the record.** `register`'s clearance, the payment link and aether keys are
   read from your line. A lent travel card carries nothing of its owner's.
5. **The phoneless are never stranded at the TPA.** A travel card alone rides you home, and
   Tootie replaces a lost one.
6. **A player can see where a verb comes from.** `which` and every refused app verb name the app
   and the carrier.
7. **Goodkin's app is rows.** It installs from the store, lends statement and transfer anywhere,
   and refuses cash away from the counter. With two bank apps installed, the `bank` verbs ask which
   bank.
8. **NPCs are unchanged.** They hold no line; their buying, wages and emotes work as before.
9. **A restart loses nothing.** Lines, licenses, credentials and lapses survive a restart, with
   nothing duplicated.

## Cross-references

- **Seeding:**
  - [aether-devices-slate](../slates/engine/aether-devices-slate.md) § 12 (the decisions) and
    § 12.10 (the reuse ledger);
  - [eternal-city-slate](../slates/world/eternal-city-slate.md) § 6e.
- **Subsystems:** [aether-devices.md](../subsystems/aether-devices.md) ·
  [credential.md](../subsystems/credential.md) · [fasttravel.md](../subsystems/fasttravel.md) ·
  [banking.md](../subsystems/banking.md) · [comms.md](../subsystems/comms.md) ·
  [employment.md](../subsystems/employment.md) (the house card) ·
  [command-routing.md](../subsystems/command-routing.md) (`which`, the one record of
  affordances).
- **In flight:**
  - [locks-requirements](./locks-requirements.md) (the aether lock; the coverage collision);
  - [spending-grants-slate](../slates/society/spending-grants-slate.md);
  - [fast-travel-slate](../slates/engine/fast-travel-slate.md) (the pricing redesign).
