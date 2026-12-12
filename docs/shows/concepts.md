# The concept bank — the big ideas, for the show

> **2026-12-11.** A working list for the stream's design-philosophy conversations, harvested from a year of design
> sessions and the docs. The owner: *"I kinda want to organize it around concepts that I refer to a lot in conversation
> with the agents. 'power of the pen' is a really good one. so few words but carry so much weight … and it's not just
> game design its anthropology and politics and sociology and all that shit … the interdisciplinary stuff."*
>
> **How to use it.** One concept is the week's **theme**: The Big Idea takes its philosophy, Under the Hood its architecture (§ Each theme has an architecture side), The Fork a decision on it. `/showprep` builds the week's case card from the
> concept's sources: the thesis, where it bears in the game, the strongest objection, the real-world echoes. Grouped into
> seasons so the audience can follow a thread; reorder and cut freely.
>
> **Wording:** *italic quotes* are the owner's own words as recorded; plain phrases are the short forms coined around
> the owner's rulings, or a doc's maxim. ⚠ The owner, on hearing it: *"some of it lands and some of it misses a bit"* —
> these are prompts to talk from, not positions to read out; the owner says it in their own words on air.

## The throughline: power of the pen

**Power of the pen comes first, and keeps coming back.** The owner: *"power of the pen may come first because its
important but we're going to come back to it over and over again."* It is the lens the other seasons get read through —
who may write the law, the record, the measurement, the world — so it opens the show and returns whenever another
concept turns out to be about who holds a pen. **Many concepts here are more than one conversation**; a season is a
thread to follow, not a schedule. *"better to have too many topics than too few."*

## Each theme has an architecture side

Every concept is also a piece of the engine — *"these things overlap, power of the pen is like political theory and an
anthropological case about access to resources and scarcity but it's also architecture and infrastructure and computer
science."* Under the Hood takes the theme's engine side, for people who have never seen it:

| season | its architecture |
|---|---|
| **Who holds the pen** | ⭐ **the three trees of the authoring surface** — the template tree (what things are), the source tree (the code), the document store — all addressed by path, with complementary paths, and **one rule for who may write where**: title over the path (`AccessApi`, parcel title). Where that general rule applies, against the collections with schema-specific permissions of their own ([cms.md](../subsystems/cms.md), [access.md](../subsystems/access.md), [document-store.md](../subsystems/document-store.md)) · the wizard flag as the one gate on code · hot reload |
| **The honest count** | the append-only records (the ledgers, `authoring_events`, the vote and moderation records) · derive-on-read standing · the archive and its two keys · the call-security gate — *callable == visible == cared-about* |
| **The honest world** | ⭐ **what a mixin is**, and why a world made of mixins can be honest (composition over inheritance; a thing is what it composes) · reconcile-on-read (no clocks ticking) · quantities with units · materials and channels |
| **You can't legislate culture** | the kernel and the packs — the line between the engine and content · moral readings as optional packs · the soft limits as code that enforces law, not culture |
| **The economy of everyday life** | the money chokepoint — conservation in one place · the Business, seats and shifts · RGOs on the reconcile pattern |

## Season 1 — Who holds the pen *(power and legitimacy)*

| concept | the idea | reaches | sources |
|---|---|---|---|
| **Power of the pen** — *"all power in a digital domain is derived by write access … any office … exists only as a proxy to the real person with power which is the person who holds the pen."* | An office is worth exactly the write access it holds; the other power is scarce value. | political science, sociology · Lessig, *Code is law*; Weber on authority | power-is-write-access (memory); manifesto rerecord ch. 6 |
| **A law is a law** — *"anything can be a law because it's all just 1s and 0s … if they say up is down then up is down."* | Physics, game rules and statutes are all law the polity owns. | jurisprudence, physics · legal positivism (Hart, Kelsen) vs natural law | the law pack; legal-code slate |
| **The record is reality** — *"you file, you do not hold the pen"* | A digital world has no outside: whoever controls the record controls what happened, so the record must be checkable by anyone and kept by someone other than its subject. | history, archival science, media · Orwell's *who controls the past*; notaries; Coates's Herd Book | compact/papers/record.md; constitution Art. VI |
| **The executive writes the code; the courts invalidate** | The check on whoever writes the code is judicial review, not a lock. | constitutional law · *Marbury v. Madison* | constitution Art. IV–V |
| **Code enforces; judgment is a person's** | Mechanical law runs as code that cites its statute; discretion and mercy stay human and on the record. | law, public administration · Lessig's four modalities; Lipsky's street-level bureaucracy | compact-political-science.md |
| **The founder is only the PM; the dial turns one way** | No founder carve-outs; the founder's power is a precommitment that only ever sunsets toward the polity. | political theory · Washington stepping down; Ulysses and the mast; Michels' iron law of oligarchy | positioning.md; founding charter |
| **Players are the game developers; everyone is an author** — *"the game developers are all the players themselves … regulated by the compact."* | There is no author tier — every character writes within the land it holds. | media studies · Benkler's peer production; Jenkins' participatory culture | content-packs; publication slate |
| **Can the polity do something we did not want?** | Participation is real only if outcomes the designers dislike are reachable — otherwise it is *"a stage with a ballot box on it."* | democratic theory · legitimacy; Hirschman's *voice* | design-lenses § 3b |
| **Civic infrastructure redistributes a private capability** | A public clock, gauge or washhouse takes an advantage from whoever held it privately — which is why such things are fought over. | STS, political science · Winner, *Do Artifacts Have Politics?*; Scott, *Seeing Like a State* | design-lenses § 7 |
| **Always running, always being debugged** — *"no service interruptions ever … just because the game is sort of always in a state of being debugged."* | No releases: the world is rewritten in place, by people who hold its pens. | philosophy, anthropology · the Ship of Theseus; the city that never closes | releases slate § 0 |

## Season 2 — The honest count *(measurement, standing and voice)*

| concept | the idea | reaches | sources |
|---|---|---|---|
| **An engine for making decisions collectively** — *"the substrate for making decisions that can be measured and given correct attribution. thats why its so important the simulation is honest."* | The simulation exists so choices can be measured and credited to whoever made them. | social choice · Condorcet, Arrow | standard-model.md |
| **The feed hides the measurement; the mirror shows you** | Any measurement the platform makes of you is one you can read. | media studies · Zuboff, *surveillance capitalism*; the quantified self | measurement.md Part 2 |
| **Neutrality is the adversary's answer** | *"We give you the controls; we impose nothing"* is what every attention company says — so the platform says what it imposes. | philosophy of technology · Kranzberg, *technology is not neutral* | design-lenses; measurement.md |
| **The engine reads a measurement, never a valuation** — *"We do not ban leaderboards. We ban ours."* | Only people and institutions ask "how good is this person"; no number is an authority. | sociology of quantification · Goodhart and Campbell's laws; O'Neil, *Weapons of Math Destruction* | measurement.md Part 1; design-lenses § 7 |
| **How consumer standing is minted is the ballgame** | It *is* a morality score — defensible only by structure: exit, published weights, amendment, plurality. | political science, sociology · social credit systems; Bourdieu's symbolic capital | standing-mint slate |
| **Labor makes, consumers engage, capital enables** — *"I'm not trying to overturn centuries of proven capitalist institutions."* | Three chambers; consumers are the third body that balances capital and labor. | political economy · German codetermination; corporatism | constitution Art. III; giving slate |
| **Money may buy goods, never standing** | Spheres of value stay separate; influence *"may not be converted into another."* | political philosophy · Walzer, *Spheres of Justice* | constitution Art. II; positioning.md |
| **Influence weights the vote, never the argument** | In debate every member has one voice, whatever their stake. | political theory · Habermas' ideal speech situation | constitution Art. II § 3 |
| **Labor that pays even when it fails** *(open)* — *"I want people to try out new ideas and still earn on them even if they fail commercially."* | Should making count, or only being used? | economics of innovation · patronage, grants, the R&D subsidy | attribution slate § The labor question |
| **Nobody starts neutral; the first screen is the syllabus** | You arrive with a standard you did not choose; every char-gen field is a first lesson. | anthropology, education · Bourdieu's *habitus*; the hidden curriculum | measurement.md Parts 4, 7 |

## Season 3 — The honest world *(physics, knowledge and magic)*

| concept | the idea | reaches | sources |
|---|---|---|---|
| **Honest models, not backstops** — *"I'd rather things have just stayed broken so I would have noticed them."* | When the world misbehaves, fix the physics or the content, never hide it behind a rule. | philosophy of science · Feynman, *nature cannot be fooled* | design-philosophy.md |
| **Don't corrupt the miniature; the model is the syllabus** | Players build a mental model either way — a faithful world teaches, a fudged one teaches falsehood efficiently. | cognitive science, education · Craik's mental models; Dewey; Lave and Wenger | design-lenses § 1 |
| **Roll to decide what the world IS, never what your action DID** | Randomness may seed the world; it never decides whether your skilled act worked. | statistics, epistemology · aleatory vs epistemic; Knight on risk and uncertainty | uncertainty.md |
| **A testable god is a temporary god** — *"you can't farm a god"* | Divine favor can't be a mechanic: players will test it, and either answer kills the mystery. | theology, philosophy of science · falsifiability (Popper) | uncertainty.md Part 3 |
| **The world publishes data and withholds explanation** — *"knowing that is not knowing why"* | Regularities are real; their causes are left for players to argue. | epistemology, anthropology · correlation vs mechanism; folk science | uncertainty.md Parts 3–3b |
| **Competence buys information, not outcomes; the hands learn** | Skill reads the world more finely; a book doesn't make you able — your own first faithful performance does. | epistemology, education · Ryle's knowing-how; Polanyi's tacit knowledge | instrumentation.md; crafting |
| **Physics in ancient Rome is the same as in New York** | Across eras the mechanics hold and only the dynamics change; an epoch is what does the work. | history of technology · uniformitarianism; Smil, *Energy and Civilization* | design-lenses § 5 |
| **Who holds the obsolete half?** | When a capability survives an epoch, somebody's trade dies — the ice trade, the ferryman. | economic history · Schumpeter's creative destruction | design-lenses § 5 |
| **Magic is never forbidden, only priced; a flag, not future tech** — *"the iron isn't magic, the MINE is."* | Every ban becomes a price, a skill or a supply chain; magic borrows higher rungs, in portions, with a story. | physics, economics · conservation of energy; Sanderson's laws; Clarke's third law turned around | arcane-science.md |

## Season 4 — You can't legislate culture *(society and the engine's restraint)*

| concept | the idea | reaches | sources |
|---|---|---|---|
| **Soft limits** — *"You can't legislate your way out of culture … 'Without incident' is something the game has to earn, not just flip a switch to do."* | No immunity switches; safety comes from witnesses, reputation, enforcers and law. | sociology, law · Jacobs' eyes on the street; Lessig's four regulators | harm act; moderation |
| **The Nazi test — the kernel holds no moral opinion** | If a realm's people willed the objectionable version of the game, the engine must not be what prevents it; moral readings live in optional packs. | liberal philosophy · viewpoint neutrality; Skokie (1977) | narrative.md; content neutrality |
| **Not everything is something else** — *"some things just are and each running game community will derive from that culture of their own."* | Allegory is welcome; the engine imposes none. | literary theory · Tolkien's applicability vs allegory | the bestiary |
| **No evil people** — *"at the root you're either reducing human suffering or you're not."* | Players are never graded good or evil; evil is a force, and deeds are measured, not people. | moral philosophy · Socrates, no one does wrong willingly | alignment |
| **Conventions, not stereotypes** — *"Film history is built on stereotypes … But we call them 'conventions'."* | Cast for the story; prejudice is a projection — true of some, false as a law. | film studies, anthropology · Shklovsky's defamiliarization; Le Guin | the bestiary; species |
| **Players stay players** — *"players should just stay players, I dont want to muddy that."* | No AI plays a person's character; AI labor is an NPC you hire. | philosophy of agency · the principal–agent problem | conduct code |
| **Wait for players to design it** | Don't build the news feed or the rankings before a community exists to shape them. | urbanism · Hayek's spontaneous order; desire paths | — |
| **Nowhere is null** — *"Outside the narrative is just null. You're nowhere."* | No offstage rooms: an agent is somewhere real or nowhere. | narratology · Goffman's front and back stage | behavior.md |
| **Teach once, never nag** | A lesson shows once, then lives only where a player chooses to look. | education · scaffolding and its fading (Vygotsky, Bruner) | — |

## Season 5 — The economy of everyday life

The owner has called Saxonberg *"an rpg about the more mundane economic drivers"* — the season that says why.

| concept | the idea | reaches | sources |
|---|---|---|---|
| **Money is the only scarce thing** — *"anything in the game is free to clone EXCEPT money."* | Goods copy for free; zorkmids are conserved — and that changes what an economy is. | economics · post-scarcity; Castronova, *Synthetic Worlds* | banking.md; the conservation law |
| **Upkeep is somebody's income; taxes can be fun** — *"'taxes aren't fun' is a truism, and it is not true."* | Maintenance is the demand side of a whole service economy. | public finance · the circular flow; Holmes on taxes and civilization | stewardship-doctrine.md |
| **Presence is never the meter** | No mechanic may make logging in the thing that staves off loss. | labor sociology · the attention economy | stewardship-doctrine.md |
| **Care is fought, never watched** — *"A neglected pet leaves you. A neglected plant dies."* | Tending is an activity with something to read, not a bar to babysit. | anthropology of care · Noddings; the Tamagotchi as anti-model | stewardship-doctrine.md |
| **The economy has a blacksmith-shaped hole** | Roles are real vacancies; roleplay is what happens when the job is real. And if noticing is somebody's job, the engine mustn't do it for them. | sociology · Durkheim's division of labor | design-lenses § 3b |
| **An abstraction is legitimate while it still costs somebody the activity** | Shortcuts are fine while someone still pays the real cost. | economics · Polanyi's embeddedness; the Diablo 3 auction house | uncertainty.md Part 4 |
| **The credential is the product** — *"the coursework and the exam isn't the product the university produces … their product is the credential."* | Learning, evidence, competence and credential are four things; you present what you choose. | sociology of education · Spence's signaling; Collins, *The Credential Society* | advancement.md |
| **Trade is mechanism, locality is expression** — *"the thing that makes a mine function like a mine, that's the trade. but the aesthetic, the narrative … that's all in the locality."* | A second venue of the same kind needs no new code. | architecture · Alexander's *A Pattern Language* | content-packs |
| **Zoning exists because of density, not order** | At three meters everyone smells your forge; at two hundred nobody does. A city is where the general store fragments. | urban economics · Adam Smith on market size; Coase | settlement-model.md |
| **A decision economy with no bad decisions carries no information** | The freedom to choose badly is what makes anyone measurable — and why a game needs a constitution. | philosophy, economics · Mill's experiments in living; Sen | positioning.md |
