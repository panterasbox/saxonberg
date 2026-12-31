# The alpha's money — requirements

> **Status: DRAFT 2026-12-31, for the owner to read. Not agreed.** **Kind:** feature · **Leads from:** kernel (first consumer: Dave's Bar)
> Every ruling it rests on is the owner's, of 2026-12-31, in [alpha-money-review-slate](../slates/society/alpha-money-review-slate.md). Needed before the
> game opens. Starts after the rename and the three-folder move.

**The two rules [the owner]:** whoever has the pen funds their own content · nothing new enters the economy without passing in front of the owner.

## What it is

**Ground has money of its own.** Today only a person or a company can hold an account, so a place's money has to pretend to be Dave's or a business's.
After this a piece of ground may have **coffers** *(a stand-in word, see the end)*: one pot, filled by hand, that everything on that ground is paid from and pays into,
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
| `reserve override <amount> "<why>"` *(ships)* | makes new money | the Governor, which today is the Prime Minister |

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

## To settle

**Its name and its head's title.** Used here: *the Land Bank*, headed by *the Comptroller*.

**The word.** The owner called *purse* and *business account* both wrong, and *purse* is already a thing people carry. Used here: **coffers**.
