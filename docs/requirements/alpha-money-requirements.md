# The alpha's money — requirements

> **Status: AGREED — the owner, 2026-12-31.** **Kind:** feature · **Leads from:** kernel (first consumer: Dave's Bar)
> Every ruling it rests on is the owner's, of 2026-12-31, in [alpha-money-review-slate](../slates/society/alpha-money-review-slate.md). Needed before the
> game opens. Starts after the rename and the three-folder move.

**The two rules [the owner]:** whoever has the pen funds their own content · nothing new enters the economy without passing in front of the owner.

## What it is

**Ground has money of its own.** Today only a person or a company can hold an account, so a place's money has to pretend to be Dave's or a business's.
After this a piece of ground may have **coffers**: one pot, filled by hand, that everything on that ground is paid from and pays into,
run by whoever holds the ground.

**And nothing makes money by itself.**

## In, and out

| in | out, and where it goes |
|---|---|
| coffers for a piece of ground | lending between places, rent for ground and machine → capital-allocation-slate |
| paying somebody who is not a player goes out and straight back | import money leaving the shop → waits until buyer and shop have different holders (ruled 12-30; nothing on Market Street does) |
| no money by formula, and no advances | player businesses → later in the alpha |
| the Land Bank, for ground alone | the corporations' banks lending against it, interest → capital-allocation-slate |
| 50 for each person, once, from the Compact's coffers | rerolls and a bigger start → lineage and char-gen |
| later characters bankrolled by their person | seats that spend up to so much → committees. Here: the holder, and a second member's yes where there is one |
| the clocks on an absent member off | |

## The surface

| typed | does | who |
|---|---|---|
| `coffers` | what this ground holds, and its last lines | anybody who is a member of what holds it |
| `coffers book` | every line: when, who, how much, why, and which act | the same |
| `coffers put <amount> "<why>"` | from your own account into it | anybody |
| `coffers take <amount> "<why>"` | out of it, to you | the holder; with more than one member, another member's yes |
| `coffers pay <person> <amount> "<why>"` | out of it, to a player | the same |
| `coffers yes <n>` · `coffers no <n>` | answers what another member asked for; whoever asked may `no` their own | a member who did not ask |
| `coffers move <bank>` | moves this ground's coffers to another bank, and back | the holder; with more than one member, another member's yes |
| `reserve override <amount> to <who or place> "<why>"` *(ships, but for the place)* | makes new money, straight into that place's coffers | the Governor, which today is the Prime Minister |

```
> coffers
Dave's Bar holds 1,000 zorkmids.
  today    Mara Voss, a shift            -4
           Ben, a gin and tonic          +3
  Paid out and straight back today: 212 (wages, stock).

> coffers take 200 "a new sign"
Taken: 200, for a new sign. Dave's Bar holds 800.

> coffers take 200 "a new sign"                    (more than one member)
Asked. Somebody else on the committee has to say yes.

> coffers pay Ben 20 "found the missing keg"
Ben has 20, for finding the missing keg. Dave's Bar holds 780.

> coffers                                          (ground with none of its own)
This ground pays from the lounge's coffers. You are not a member there.

> coffers take 5000 "why not"
Dave's Bar holds 780.
```

**What a player sees** is what they see now: a drink costs 3, a shift pays 1 an hour. A job the coffers cannot pay is not offered, and says so on the board: *Not hiring: the coffers are
empty.* Nobody works and then goes unpaid.

**A new person** finds 50 in their hand, once in their life here. If the Compact's coffers are empty they come in all the same, and are told *50 zorkmids are owed to you*, which are paid into their hand when they can be. **A second character** starts with nothing. While making it: *This character starts with nothing. Send some from yours? (you have 41)*

**What happens on its own:** wages at the end of a shift, stock when it runs low, the 8% on a sale. Each is a line in the book. ⛔ Nothing on its own ever makes the total
bigger.

## Five things settled after the plan was drafted **[DECIDED — the owner, 2026-12-31: "yes to all five, write it up"]**

1. **The Compact's coffers are the treasury.** One pot, with the command it has now (`treasury`). The sales tax lands there as it does today, the newcomers' 5,000 is
   put there, and the Minister of Finance spends from it and from no other ground's.
2. **The second member's yes.** `coffers` lists what is waiting. `coffers yes <n>` and `coffers no <n>` answer it. An ask lapses after a week, and whoever asked can
   withdraw it.
3. **The holder, where a group holds the ground.** Until a committee has a chair in the code, any member may ask, and another member's yes does it. A group of one acts
   alone.
4. **`coffers move <bank>`**, the holder's, with the same second yes.
5. **New money may name a place**, and goes straight into its coffers, through nobody's own account.

## The Land Bank **[the owner, 2026-12-31; the workings PROPOSED]**

*"what I think we actually need is a national retail bank as well as the reserve bank. I don't really like that these purses are all forced into corpo run
banks, you should have an option to choose a public option. we'd have to staff it with the executive somewhere."* And then: *"I don't really want the savings bank
doing business with the typical player. it's really just there for content that gets managed by parcel to fund that parcel. most transactions need to happen at
a real retail bank."*

**So it banks for ground, and for nobody else.** No person has an account there, and no company. Where every account must be at a corporation's bank today (Money Act 1.3;
62 of our houses are at Goodkin), a piece of ground may choose the Compact's.

| | the reserve *(ships)* | the treasury *(ships)* | **the Land Bank** *(new)* | a corporation's bank *(ships)* |
|---|---|---|---|---|
| is for | making money | the Compact's own money | **a piece of ground's coffers** | people, companies, and ground that would rather |
| headed by | the Governor | the Minister of Finance | the Comptroller | the corporation |
| has | — | — | a book its holders can read. No counter, no card, no app, no loans, no fees | all of those |

- **Players meet it as a line in a book.** A drink is paid for from their own bank or their own hand and lands in the bar's coffers; a shift is paid out of the coffers and
  lands in their own bank. Nobody goes there, and nobody has to know its name.
- **New ground starts with its coffers there.** The holder may move them to a corporation's bank, for its credit and its app, and back.
- ⭐⭐ **What is in it is not the state's.** The treasury cannot spend it and the Governor cannot lend it, and the law says so; that is why its head is neither of them.
  The Prime Minister names the Comptroller, and does the job while nobody is in it.
- **A person who has no bank yet** is paid in coin, as now, and goes to a real bank to open an account.

**The law owes** Money Act 1.2 and 1.3 (a third kind of bank, for ground) and the Offices Act (the Comptroller).

## Dave's Bar, and the others there on the first day

- **Dave's Bar: 1,000**, put in by hand, with the reason. **Market Street pays from the same coffers** and into them, since it is there to supply the bar: what Dave
  pays the grocer is back at once.
- **The Compact: 5,000**, for a hundred newcomers. ⭐ The sales tax goes here, so what people spend at the bar helps pay for the next to arrive.
- **The travel network and the bank** are the Compact's, and use its coffers.
- So **6,000 zorkmids in the world on the first morning**, and not one more unless somebody makes it and says why.

⭐ **Every zorkmid is in coffers, with a player, or held for a posted job, and the three add up to what was put in.** `reserve` says so, and says it loudly when they do not.

## Collisions

- **`house draw`**, `house book` and the rest are a company's. The bar stops being one for its money and stays one for its staff and its menu.
- **The Arrival Note, the opening advance, the float and the money for each member** go, with the lines of law that make them.
- **The clocks**: turning them off must not touch how members are counted elsewhere (the review slate says how).
- **The security build** shuts the per-character hole at once; this replaces it.
- **The live world is reset** with this, as with every build now.

**The law owes:** Money Act 1.4 (who may hold an account) and 3.1 (where money comes from) · Treasury Credit Act 3.2 (goes) · Estate Act (the clocks, for the alpha) · Title
Act (ground may have coffers, and they pass with it).

## Lens pass

1. **Pedagogy.** One pot anybody on the committee can read is the plainest lesson in what a place costs. *(grain)*
2. **Expression.** An author pays for whatever they can think of, out of what they put in or earned. No form to fill in. *(invariant)*
3a. **Immersion.** Money comes from somewhere, always. ⚠ *Out and straight back* is a stage trick: an NPC's wage is real in the book and buys nothing. It ends, one step at a time,
   as players take the steps. **A gap, on purpose.**
3b. **Participation.** Any step of the loop can be handed to a player, and then costs what it says.
4. **Values.** Whether to spend the place's money on its people, its goods or yourself, with the others watching. *(grain)*
5. **Continuity.** The same for a village and a city. *(invariant)*
6. **Economy.** It makes nothing. What drains it: nothing yet but power bought in. *Too much money piling up with players is the thing to watch.*
7. **Governance.** The holder decides, everybody on the committee sees, and making money is one named office's act with a reason. *(invariant)*

## The drive

| # | does | sees |
|---|---|---|
| 1 | an empty world, then the two sums put in by hand | 6,000, in two places, and who and why |
| 2 | a night at the bar with nobody there | wages and stock paid; the bar still holds 1,000 |
| 3 | a new person arrives, buys a gin and tonic | 50, then 47; the bar and the Compact are up by 3 between them |
| 4 | the same person makes a second character | nothing in its hand; sends it 10; both books show it |
| 5 | they work a shift | paid by the hour, from the bar's coffers |
| 6 | the holder takes 200, then 5,000 | the first is done; the second is refused |
| 7 | a second member joins; the holder takes 100 | waits for the other's yes |
| 8 | the coffers are emptied | no player is offered a shift; the bar stays open and its people work |
| 9 | the Compact's coffers are emptied, a new person arrives | in, and owed 50; paid when it is filled |
| 10 | a restart in the middle of a shift | nothing lost, nothing paid twice |
| 11 | a month goes by with nobody signing in *(staged)* | nobody's account frozen; the total has not changed |
| 12 | the holder moves the bar's coffers from the Land Bank to Goodkin, and back | nothing lost; the book reads on through it |
| 13 | the Minister of Finance tries to spend what the Land Bank holds; a player tries to open an account there | both refused: the first names the law, the second names the banks that would have them |
| 14 | after every step | the three add up |

## Names **[DECIDED — the owner, 2026-12-31: "yeah Land Bank and coffers work"]**

**The Land Bank**, and a place's **coffers**. Its head is *the Comptroller* until somebody has a better word.

## What the plan asked, and what answers it *(read from rulings already made; say so if one is wrong)*

| asked | answer | from |
|---|---|---|
| what the bar's people pay for supper with | nothing of theirs: it goes out of the coffers and straight back | *"a purse moves only when a player is at one end"* (review slate § 0) |
| a tip, a `pay` or coin handed to somebody who is not a player | into the coffers of the ground they work on | the same; **confirmed by the owner, 2026-12-31** |
| a shift and the coffers running dry | a shift has no set length, so its wage is set aside an hour at a time, each hour before it is worked. When the next hour cannot be covered the shift ends. Nobody works an hour and goes unpaid | **DECIDED — the owner, 2026-12-31: "yes both are okay"** |
| Market Street and the travel network, which other people hold | each says on its own page whose coffers it uses, and those coffers' page says so too. No command | *"Market Street pays from the same coffers"* |
| does new ground have coffers | ground somebody is given has its own, empty. A part of it uses those around it | § 0: *"an outside author's ground comes with an empty purse"* |
| sales tax between Dave and the grocer | none: nothing changed hands | § 0, and step 2 of the drive |
| the bar's opening orders | still posted, when it first opens, out of its coffers | they buy real stock |
| what the Minister of Finance types to be refused (step 13) | `treasury appropriate`, naming another place's coffers as the source | ruling 1 |
| an agent's token taking money out | refused | a person is asked, never a script |
| a job that can spend | buys stock and posts orders for the place. It never pays a person: that is `coffers pay` | the same |
| a bank's till, and coin lying about | the drawer may refill itself from the bank's own money when it runs short of coin, so that people can always take their money out. It makes no new money. `reserve` shows it, and coin lying about, under a fourth figure, *elsewhere*, so that the sum is always whole | **DECIDED — the owner, 2026-12-31: "yes both are okay"**. Nothing on the first morning; 500 at a time after that |

## The lines nobody had written **[APPROVED — the owner, 2026-12-31: "yes the messages are fine and both are right"]**

Seven were shown to the owner word for word: the newcomer's three, `clock on` with too little in the coffers, a request waiting, the yes, and the Land Bank's refusal. The rest are in
the same style and were pointed to here.

| when | what they read |
|---|---|
| a newcomer arrives | *You find 50 zorkmids in your pocket, from the Compact, to start you off.* |
| the treasury is empty | *50 zorkmids are owed to you. The Compact will pay when it can.* |
| and when it is paid | *The Compact pays what it owed you: 50 zorkmids.* |
| `coffers put 20 "for the roof"` | *Put in: 20, for the roof. Dave's Bar holds 1,020.* |
| …without that much | *You have 12.* |
| something is waiting | *Waiting for a yes:* / *1  Ben asks for 200, "a new sign". Lapses in 6 days.* |
| `coffers yes 1` | *Yes to Ben's 200, for a new sign. Dave's Bar holds 800.* |
| …and Ben reads | *Mara said yes. 200, for a new sign, is yours.* |
| `coffers no 1` | *No to Ben's 200.* Ben reads: *Mara said no to your 200, for a new sign.* |
| yes to your own | *Somebody else has to say yes to that one.* |
| it lapses | *Nobody answered about your 200, for a new sign. It has lapsed.* |
| there is no longer enough | *Dave's Bar holds 150, and Ben asked for 200.* The ask stands |
| no reason given | *Say what it is for.* |
| not a member | *You are not a member here.* |
| paying somebody with no bank | they get it in coin if they are here; else *Ben has no bank account, and is not here to be handed it.* |
| `coffers move goodkin` | *Dave's Bar now banks with Goodkin. It holds 780, as before.* |
| a seat tries to pay a person | *That is the place's money. Only whoever holds Dave's Bar can pay a person with it.* |
| `clock on` and the coffers cannot cover it | *The coffers cannot cover your shift, so there is no work today.* |
| the next hour of a shift cannot be covered | *The coffers cannot cover another hour, so your shift ends here. You are paid for what you worked.* (approved word for word, 2026-12-31) |
| the Land Bank, asked for an account | *The Land Bank keeps money for ground and not for people. Goodkin, on Market Street, will have you.* |
| spending another place's coffers from the treasury | *That is Dave's Bar's money, and not the Compact's. Money Act 1.3.* |
| `house draw`, `house book` at the bar | *Dave's Bar is paid from its coffers. Type `coffers`.* |
| `reserve` | *Coffers 5,953 · with players 47 · held for jobs 0 · elsewhere 0. Put in: 6,000. They agree.* |
| …and when they do not | *⚠ THEY DO NOT AGREE: 6,000 put in, 5,990 found. 10 is missing.* |
