# Draft Constitution of the Compact

> **Status: DRAFT — not ratified.** ⭐ **Articles move into the law one at a time** — the Preamble and Article I are in [`compact-law`](../../../packages/content/compact-law/content/law/constitution.yaml) (2026-12-05); the rest are still drafted here. A formal consolidation of the design in
> [cooperative-slate.md](../../slates/society/cooperative-slate.md) into normative articles. The
> slate carries the *rationale*; this document carries the *provisions*. Five
> genuinely-undecided points are marked **[OPEN]** with a recommended
> resolution; everything else reflects the settled design. Ratification and
> the transition from founder-fiat are governed by Article XI. The articles are
> the *logic*; every tunable value they reference lives once in the **Schedule
> of Parameters** at the end, each with a change-tier, its value **set at
> ratification** (game-balance rows *calibrated at launch*).
>
> **What belongs here — the three-floor test.** A clause is constitutional
> only if it survives one question: *would a legitimate operator who declares
> "you have no rights" still need it?* Three floors survive; everything else is
> legislation or left to ratification.
>
> 1. **The firewall** — stake-is-not-stock, no cash-out, no pay-to-win, no
>    dividend. Kept not because the polity "wouldn't function" without it, but
>    because dropping it means running an unregistered security or a gambling
>    house: the test here is *can you operate this without a lawyer.* Even the
>    most rights-stripping operator keeps the firewall, out of self-interest.
>    (Eternity.)
> 2. **The machine and its tools** — that chambers, influence, a legislature,
>    an executive, a judiciary, a tamper-evident record, and a defined
>    amendment process *exist*; and that the executive **provides the tools of
>    self-government** — an ungameable deliberation surface (Art. V §8), the
>    machinery of egalitarian justice (Art. VI §4) — built and entrenched, even
>    though a polity may decline to use them and run on operator fiat instead.
>    The tools must *exist and be available*; whether to convene them is the
>    polity's choice. Strip every civil right and the machine still stands.
> 3. **Everything else is deferred.** Civil rights (to ratification); the
>    economic system, the institution roster, and the choice of specific
>    products (to legislation). A clause that names a *specific means* — which
>    institutions, which currency, which polling tool — states a default the
>    polity may replace, never an invariant.
>
> Below the ratification threshold (Art. XI) an instance runs on operator fiat:
> a community may be "you have no rights" indefinitely — a streamer doing their
> own code review and their own ban appeals — with the machine's constraints
> and the civil rights binding only once it grows into a republic and ratifies.
> And ratifying a right is often nothing more than removing operator discretion
> over a tool the executive already provides: **due process** widens the
> judicial jury pool from the operator to a sortition of equals and binds the
> operator to the verdict (Art. VI) — the process was always there, a streamer's
> ban appeals are it at a pool of one; **free expression** binds the
> deliberation surface (Art. V §8). The executive builds the tools once; the
> convention decides where the operator's discretion ends.
>
> **The kernel and the library.** This constitution is deliberately the
> *bare-bones kernel* that ships to every community on the platform — the
> firewall, the machine, and the provided tools, nothing more. The choices it
> defers (which rights to compel, which economy to run, which institutions to
> charter) are *not* meant to be re-solved from scratch by every community.
> They are drawn from a shared **library of model amendments** — pre-drafted,
> composable "political legos" a community adopts through the ordinary Art. X
> process when it onboards or grows into a republic. The kernel is common to
> all; the library is how communities differ *without each reinventing due
> process.* The catalog and its design live in
> [amendment-library-slate.md](../../slates/society/amendment-library-slate.md).

## Preamble

> Final — see the note under Article I below, and the law pack.

## ~~Article I — Foundational Principles~~ — DELETED (owner, 2026-12-05)

> ⭐ **Deleted.** Its seven principles were restated in their home articles
> (I.1–2 → VIII §§1–2 · I.3 → III · I.4 → III §§5–6 · I.5 → IV §1 · I.6 →
> VII · I.7 → V §§6, 9); its only job was to be the list of what is locked
> (Art. X §3), and the owner wants as little locked as possible — that is
> Art. X's conversation. Its loose pieces went home as proposals: the
> citation sentence to Art. V §6, the non-transfer line to Art. III §3. The
> "(Art. I §n)" references below are rewritten as each article is taken up.
> ⚠ The firewall (I.1–2, VIII §§1–2) is **compliance only**, not a value
> (owner): it leaves the constitution for the Capital Standing Act when Art.
> VIII is taken up.
>
> ⭐ **The Preamble is FINAL (owner, 2026-12-05)** — rewritten as one sentence
> on the US pattern: *"We, the players, makers, and funders of this world, in
> order to govern it together, to make governing part of the world itself,
> and to hold all power, its author's included, to account on a public
> record, do establish this Constitution of the Compact."* Players first (the
> thesis: the consumer is the third body); "together" carries co-equality,
> deliberately open; dropped: "those who fund govern" (false — three bodies),
> "earned and spent" (capital is bought), the name's explanation, "better
> than its forebears", and "cannot be falsified" (Art. VII: detectable, not
> impossible).
>
> It is in the law pack:
> [`packages/content/compact-law/content/law/constitution.yaml`](../../../packages/content/compact-law/content/law/constitution.yaml)
> (unreviewed). Articles move there one at a time, each in final language
> after a word-by-word pass.

## Article II — Membership — **FINAL (owner, 2026-12-05)**

> The text is in the law pack (`constitution/II.1`–`II.3`). What it decided:
>
> - **Member, one tier** — "citizen" is the fiction's word (the glossary's
>   rule). ⚠ Sweep owed by this build: `CitizenMixin` → the member word, and
>   "citizen(ship) of the Compact" in court.md, the courts slate and
>   separation-of-powers.
> - **"human being", not "person"** — in law a person can be a corporation;
>   players stay players (no NPC, no LLM, no company).
> - **"plays, makes, or funds"** — the Preamble's three bodies; funding is a
>   contribution ("contribute", never "earn": capital is bought).
> - **"on terms the law sets"** — membership may cost money (a one-time fee
>   against bots, a subscription; owner: the budget decides its use). The
>   draft's "never by wealth or invitation" is gone. A guest plays and is not
>   a member until the law's terms are met.
> - **"No one holds more than one membership"** — the idea under
>   "Sybil-resistant"; how accounts map to memberships (the alt switch, one
>   Compact character per account) is a Membership Act's.
> - **The closed list (II.2)** — age (real law forces it: COPPA, capacity to
>   contract), tenure (the jury ladder), activity (the roll, dormancy, a
>   lapsed subscription), contribution (influence by kind and amount),
>   qualification for an office (a judge's credential; wizard power is an
>   office, never a class — Schell #37), conduct found through due process
>   (sanctions after a verdict). **Residence is off the list on purpose**:
>   where you play is the fiction's, a realm's citizenship is realm law.
> - **"A distinction by activity ends when the activity resumes"** — the
>   roll's safeguard (legal-code-slate § The roll: restoration instant, never
>   discretionary) made constitutional; it covers the roll, dormancy and a
>   lapsed subscription. Decay is untouched (that is contribution).
> - **II.3** — dormancy and escheat never end membership (escheat is
>   reclaimable forever), and neither does a lapsed fee. "Due process of law"
>   is deliberately open; Art. VI's court meets it today.
> - The lens pass and its Schell findings (#37, #25, #33) were run in the
>   session that decided it.

## Article III — Influence — **FINAL (owner, 2026-12-05)**

> The text is in the law pack (`constitution/III.1`–`III.3`), drafted fresh
> from a three-sentence skeleton (the old seven sections were ~450 words).
> What it decided:
>
> - **"making / funding / playing"** — one vocabulary with the Preamble and
>   II.1; **"acquired", never "earned"** (capital is bought).
> - **"each as the law measures it"** — every formula is law: engagement,
>   regard (the old §6 multiplier), decay and the posted rate. The model can
>   mature without an amendment.
> - **III.2 "only in its own chamber"** — a chamber's influence elects its
>   own Speaker and officers (the first election: Speaker of the Capital
>   House) and acts nowhere else: not on another chamber, the executive, the
>   courts, or the fiction's offices. The old "nor into office in any branch"
>   was wrong for chamber leadership (owner) and is gone.
> - **Non-transfer** — labor and consumer influence never transfer, so
>   capital cannot buy the other two chambers; capital follows its stake
>   (like voting stock), its transfer left to the Capital Standing Act.
> - **III.3** keeps the draft's own line, "weights the vote, never the
>   argument."
> - **Gone, and where:** decay and "absence is never penalized" (false
>   against dormancy, which vacates seats) → law under II.2's activity and
>   contribution grounds; the fixed voting method → Art. IV, where it lives;
>   merit pay → dropped, since "as the law measures it" lets the law count a
>   competence-judged award as a measure of making (owner: enough of a
>   fence); its safeguards (no self-award, sub-decisive, public rationale)
>   belong to the statute that creates it.
> - ⚠ Art. IV and later still cite the old "Art. III §n" and "Art. I §n";
>   fixed as each is taken up, and in the final renumbering.

## Article IV — The Legislature — **FINAL (owner, 2026-12-06)**

> The text is in the law pack (`constitution/IV.1`–`IV.6`), drafted fresh from
> a five-point skeleton (the old seven sections were ~900 words), then
> revised (owner, 2026-12-06) to say **one body, three counts**. What it
> decided:
>
> - **IV.1 — one body, three counts.** The members deliberate together on one
>   floor; the chambers are three counts of that body's vote, each of its own
>   kind of influence. "Its members'" was wrong (membership is one body).
> - **IV.5 — the floor versus a chamber's own business.** Floor rules are the
>   whole body acting together, as it passes a bill; a chamber acts ALONE
>   (only its own influence) on its Speaker, its officers and its own
>   business. ⭐ **The Speaker is constitutional** as a separation-of-powers
>   guard, not for familiarity: the executive runs the code that runs the
>   floor, so a chamber with no officer of its own is presided over by
>   whoever holds the pen. "May remove them" is the accountability (the US
>   text is silent, hence the motion-to-vacate fights). Administration is
>   human (draft Art. V §9), and a chamber's business is judgment. Cost to a
>   small community: one election.
> - Interests, caucuses, committees and private working are deliberately
>   NOT here (the founders never named parties; committees grew under one
>   sentence on rules); privacy belongs to Art. VII and law. The explanation
>   of the novel model lives in the companion papers
>   ([docs/compact/papers/](../papers/README.md)).
> - **IV.2 "two of the three"** — an exact number, so an abstaining chamber
>   cannot shrink the count and single-house rule is impossible; a chamber
>   below quorum neither helps nor blocks. Two chambers out of quorum → nothing
>   passes; the fallback is Art. XI's.
> - **IV.3, the veto** (separation-of-powers § 4): silence enacts (the veto
>   exists only inside the window the law sets); a bill all three passed is
>   veto-proof; the override needs no fresh vote — the veto raises the bar
>   from two to three.
> - **IV.4, the method is LAW, not constitution.** Conviction voting stays our
>   choice (received law at the founding — the bootstrap, so there is a prior
>   method from day one), but another community may want plain weighted
>   majority, quadratic voting, delegation, representation or sortition, and
>   ⭐ a Capital House whose stake becomes equity will want linear share voting
>   with proxies — so the method is set **per chamber**, not "alike for all
>   three". The guard is consent, not uniformity: a method changes by ordinary
>   law (two of three) that **must include the affected chamber** — no chamber
>   reformed against its will, none reforming itself alone (the second
>   chamber's assent guards its minority). "Chooses its own officers" is where
>   the Speakers come from; "no rule of a chamber binds a member's vote" is
>   the caucus protection.
> - **IV.5** — requirements and intent, not implementation; "why" because the
>   court reviews code against purpose (Art. VI's spirit face). "May supply
>   code for invariants" dropped.
> - **Gone, and where:** the reservoir/conviction mechanism (§2), bill life
>   (§4), and the structure-vs-constants tiers (§7) → the founding voting law;
>   caretaker governance → Art. XI; how hard the method is to change → Art. X.
> - ⚠ **Open, not solved** — the tobacco finding, kept verbatim below.
> - **Launch note (owner, 2026-12-06):** capital launches **1 for 1** (linear),
>   not concave — *"I need the money and I don't want to discourage large
>   donos"*; moving toward something that favors many small gifts is a later
>   change the community may agree to. That is law (the Capital Standing Act /
>   the beta terms), and IV.4 lets it happen with no amendment.
>
   > ⚠⚠ **A known limit of two-of-three, recorded 2026-09-29** —
   > [lenses/110-transformation.md](../../lenses/110-transformation.md). The
   > three-house requirement filters harm that falls **outside** the
   > classes and **does not** filter a class choosing its own harm while
   > the others profit. Worked case: tobacco in 1955 America — smokers
   > want them, tobacco workers need the jobs, capital sees a bull
   > market; **all three houses align, two of three trivially.** ⭐ That
   > is the Feed's exact shape, so **the one harm this structure cannot
   > filter is the one the project was built against.** Nothing
   > currently addresses it.

## Article V — The Executive — **FINAL (owner, 2026-12-06)**

> The text is in the law pack (`constitution/V.1`–`V.6`), drafted fresh from a
> skeleton (the old nine sections were ~750 words). What it decided:
>
> - ⭐ **V.1 — the mandate (owner: "the most important idea"):** laws coming
>   out of the legislature are enforced by people or by code, and the
>   executive satisfies both — one mandate, two means, neither the fallback.
>   The citation sentence (from deleted I.7) lands here. "Judgment … is a
>   person's" carries both human enforcement and "administration is human"
>   (old §§7, 9) — and is why every chamber has a Speaker (IV.5).
> - **V.2** — no ungranted power; institutions the law charters. "Never the
>   personal instrument of the PM" was CUT: the PM leads the executive, so it
>   was not a promise the text could keep; what is checkable is that the PM
>   invents no institution and no power.
> - **V.3 — seating by headcount** (separation-of-powers § 7e): the members,
>   one vote each (II.1's one membership); a standing floor, if any, is law
>   under II.2; constructive replacement; no investiture bill; term limits
>   left to law. ⭐ **The chambers' removal is FOR CAUSE — "refusing to carry
>   out the law"** — not at will: at will, the 3-of-3 override doubled as a
>   veiled threat (override my veto or I remove you) and invited a loop (the
>   chambers remove a PM the members reseat the next day). "Refusing", not
>   "failing": a PM who reports *unfunded* or *infeasible* is not refusing
>   (the Hollowtown case). ⚠ **Who finds the refusal** — the chambers or the
>   court — is decided at Art. VI.
> - ⭐ **V.4 — succession: the Capital Speaker as caretaker** (owner: *"the
>   most important thing for a game without an executive is that the lights
>   stay on"*; *"I don't think the game can run without capital"*). The danger
>   lives in the powers, not the person, so the caretaker convention is
>   written in: carry out the law, spend what is appropriated, **nothing
>   else** — no veto (silence enacts in a vacancy), no new institutions, no
>   new spending; the members MUST seat a successor within a time the law
>   sets. "Acts as", never "holds" — the Speaker keeps their chair, so V.6 is
>   not breached. No deputy: the PM's own deputy would carry a refusal on.
>   Left to law: who is next if the Capital House has no Speaker.
> - **V.5 — the executive maintains the constitution's controls** (owner,
>   2026-12-06: *"the executive has to at bare minimum support the controls
>   afforded by the constitution … a little circular but I think that's
>   okay"*): the means by which the members and every branch exercise their
>   powers — the floor, the courts' dockets and lot, the record, elections —
>   with the deliberation place (ordered by the argument, never by ranking
>   persons) as its one named minimum. Letting a branch's machinery rot is
>   "refusing to carry out the law" (V.3). Pairs with VI §8: the pen
>   maintains the court's means; the court owns its rules and record.
> - **V.6 — one branch at a time, "once the law so provides"**: a one-person
>   community runs every branch legitimately (Art. VI's pool of one) until
>   its law switches the separation on — gradually, before full ratification
>   if it likes.
> - **Moved to law (the procedure act):** return for cause (the feasibility
>   objection, a lower bar than the veto, declared on the record —
>   amendment-library § The executive veto) and the executive's answers to a
>   directive: a plan, *unfunded*, *infeasible here*. Cost cannot be voted
>   away — the override of "too expensive" is an appropriation.
>
> **⭐ The Hollowtown play-through (owner, 2026-12-06)** — forty members, a PM
> who cloned the repo and runs the server, no engineers, a budget for AI
> agents. It held because: most law is parameters, human enforcement, or law
> adopted from the shared catalog (no code); a directive needing code gets a
> plan or *unfunded*, and the lag is honest; the kernel's limits become
> *infeasible here* and a petition upstream; the clerk's mechanical checks
> (citations match clauses) cost nothing, and a person merges what an agent
> proposes. It found three changes (V.6 scales; removal is for *refusing*;
> cut the personal-instrument clause) and one platform obligation:
> ⚠ **the platform owes voting-method presets** — IV.4 lets law choose a
> chamber's method, which is empty for a community that cannot code one.
>
> The old §§6–7 note on the moving code/human boundary, kept for the papers:
>
   > ⚠⚠ **§6–7 describe a boundary that MOVES, and that is deliberate**
   > (noted 2026-09-29 from [lens #33 · Rules](../../lenses/33-rules.md)).
   > *Mechanically applicable* is bounded by what has been built and paid
   > for, so the line advances toward code as capacity allows — an
   > **economic** frontier, not a principled one. But it does not advance
   > all the way: the **evidence firewall** (`measurement.md` A15 —
   > *kernel omniscience never becomes diegetic evidence*; a crime
   > genuinely unseen is genuinely unproven) and the **speed-camera
   > doctrine** (*prevention reads as physics; automated punishment reads
   > as tyranny; witnessed process reads as law*) both stop it. ⭐⭐ So
   > §6 binds rules that protect **a claim the platform makes**, and reads
   > as a ceiling rather than a floor for rules that protect **a norm the
   > polity holds** — where the enforcement *mode* is itself the
   > legislature's choice ([enforcement-slate](../../slates/society/enforcement-slate.md)).
## Article VI — The Judiciary

1. The judiciary runs **one process at every scale**, which the executive
   shall **provide and maintain** (cf. Art. V §8): an **asynchronous case** —
   a matter is filed with its argument, a **verdict** is rendered by a
   deadline, a no-show yields judgment on the record, a live hearing optional.
   The shape is the same whether the matter is a code review, a ban appeal, or
   a full trial — so a community that already hears appeals adopts *no new
   procedure*, only this process's wider settings.
2. The process judges **verification** (conformance to the letter — that an
   implementation meets the requirement it claims; *code review*) and
   **spirit** (conformance to the purpose — that an act was fair; *the
   appeal*); a consequential act may be tested on both.
3. Only two things **scale with the polity**:
   - **the jury pool** — from a **pool of one** (the operator, hearing their
     own cases) to a **sortition of the citizenry** drawn by lot; a streamer's
     existing appeal flow *is* this process with the pool set to themselves;
     and
   - **bindingness** — from **operator-overridable** (the verdict advises an
     operator who may overrule it) to **operator-bound** (the verdict is
     final).
4. **When the jury pool is the citizenry it is egalitarian** — drawn by lot,
   influence and reputation counting for nothing; the spirit/appeals face from
   the flat citizenry (past a tenure threshold), the verification face from a
   competence-measured pool. Its verdicts are cast through the case's own
   argument structure under fixed rules of sound reasoning — completeness,
   consistency, grounding, conformance to law, freedom from forbidden basis —
   none dictating the *conclusion*.
5. A ratified **due-process** right (Art. IX) sets both knobs to their republic
   positions: it widens the jury pool to sortition and makes the verdict bind
   the operator. It **introduces no process** — the process was always there —
   it changes *who judges* and *removes the override*.
6. The judiciary exercises **constitutional review**, voiding any act or law
   that infringes an entrenched protection or this constitution.
7. **Abatement — taking live content offline.** Removing live, greenlit content
   is a **deprivation**, and demands *more* process than a greenlight's denial,
   not less: live content holds a **presumption** earned by passing review and
   by use, so the burden falls on the challenger. A **fault**-based takedown
   (broken, harmful, exploitative) runs as a **case** — the same two faces
   judging whether the content still verifies and still serves the spirit — and
   yields a **cure order**: the maker is told the specific defect and given a
   **remediation window**, the content going dark only if uncured. Pulling for
   fault **claws back** the influence that content earned (it was never
   legitimately earned); retiring conforming content is **no-fault deprecation**
   — ordinary legislation (a sunset), under which earned influence merely
   **decays naturally**, never clawed back. Content is **never** taken offline
   for mere unpopularity — only for a named standard it violates, or by
   deliberate legislative sunset.

8. **Independence.** The judiciary keeps its own record and its own rules of procedure, and no other branch may alter
   either. Pay for judicial service may not be diminished while it is being served.

> ⭐ **Applied to moderation (2026-11-10):** the mod committee is an Art. V §5 enforcement
> institution that imposes **holds** (interim, reversible, the lightest measure that stops the
> harm); a lasting deprivation is a **sentence** and needs a case under this article, and a hold
> past the line lapses unless its case is heard. At founding the case is heard on the operator's
> weekly stream, publicly, with the audience as an advisory jury: this article at a pool of one,
> operator-overridable. See [moderation-slate § 14a](../../slates/society/moderation-slate.md).

## Article VII — The Record & Its Integrity

1. The **archive** records all governance. It is **operated by the executive**
   (Art. V) — but its **integrity is independent of its operator**, guaranteed
   not by organization but by construction: the record is **tamper-evident**
   (hash-chained, signed, externally anchored, and replicated), so that no
   operator — the executive included — can alter or destroy it *undetectably*.
2. Every integrity output is **universally verifiable** — the record, the
   verifiable random draws, the vote and confidence counts, and the canonical
   text of the law are each independently re-derivable by any member, so that
   *no party need be trusted*. Every member has the **right to verify**.
3. **No act may rest on a falsified or unverifiable record.** The judiciary
   shall void any such act, and any failure of the archive to remain
   tamper-evident, anchored, replicated, and verifiable is itself a justiciable
   violation.
4. Recording is mechanical and complete; access to sealed records is gated by
   due process, yet their integrity is provable without disclosure.
5. Tamper-evidence makes falsification **detectable, not impossible.** Against
   an operator who deletes, withholds, or forks the record in the open, the
   final guarantee is **transparency and exit** (Art. X §4) — a tampering operator
   is seen, and members may fork away.

## Article VIII — The Treasury & the Economic Firewall

1. The polity's **operating funds** (real money, for the world's real costs
   and the makers' compensation) and any **in-world economy** are separated
   by an absolute **firewall**: the two **never convert**. Real money earns no
   in-world currency, property, or advantage; in-world value redeems for no
   real money. They are two concerns with two different failure modes —
   mismanage the in-world economy and you **crash the game**; mismanage the
   operating funds and you **turn off the lights** — and the firewall holds each
   beyond the other's reach. (Art. I §§1–2.)
2. Operating surplus may fund costs, reserves, features, compensation, or be
   given away; it may **never** be distributed back to contributors in
   proportion to contribution. Stake yields no dividend and no redeemable
   claim.
3. **Subject to the firewall, the design of the in-world economy is left to
   legislation.** Its currency, its issuance, its monetary policy — or the
   choice to have none — are ordinary law; the polity may adopt, replace, or
   abolish any economic system, provided no in-world arrangement breaches the
   firewall or converts governance into financial return.
4. **In-world fiscal powers.** The legislature may **tax** in-world activity
   and **appropriate** in-world currency — a cycle (tax, budget, appropriate,
   disburse) run entirely through the in-world treasury. The **operating
   budget** of §1 is governed by the same legislature but is **real money** —
   denominated in real currency, owed to real creditors, bound by real-world law
   — so its failure is real (the lights go out, not a game-over screen). Its
   execution **may** itself be modeled and automated in the codebase — at high
   fidelity the in-world record of a creditor and the real creditor become one,
   and the fiction stops being fiction — yet no modeling dissolves the
   **firewall** (§1): the two denominations never convert. What is human in
   either cycle is the **administration** — the judgment to tax, spend, or pay —
   never the bookkeeping (Art. V §9).

## Article IX — Rights  **[OPEN]**

> **Recommendation.** The substantive bill of rights is **adopted by the
> ratifying convention** (Art. XI), not dictated by the founder — for the
> rights a people hold against their own polity are theirs to choose, not to
> receive. Below ratification an instance runs on operator discretion,
> disciplined by transparency and by the structural exit already guaranteed
> (Art. X §4); the founder enumerates no rights in the interim.
>
> The founder's **recommended starter set** for the convention — binding on no
> one until ratified, and amendable thereafter only under Art. X — is: **due
> process**; **free political expression**, including criticism of the
> government and its founder; **freedom of the press** (added to the recommendation 2026-11-29 — the
> public channels' steward is funded at arm's length by received law, never by its content: see
> [journalism-slate](../../slates/society/journalism-slate.md) § *The law that establishes it*); **property** in one's creations and holdings;
> and **privacy** (records gated, integrity preserved). Two protections often
> grouped with rights need not wait, because the machine already secures them
> independently of any vote: **freedom from disenfranchisement** (Art. I §5)
> and **exit with one's data and creations** (Art. X §4). The convention's
> real work is therefore the civil-rights set above.
>
> **Rights here are bindings on the tools, not new machinery.** The executive
> has already built the apparatus (Art. V §8, Art. VI) and a community already
> runs it — a streamer hearing their own ban appeals *is* the judiciary at a
> jury pool of one. What ratification decides is how much **operator
> discretion** over that apparatus is surrendered. **Due process**, ratified,
> widens the judicial jury pool from the operator to a **sortition of equals**
> and binds the operator to the verdict (Art. VI §5) — it introduces no new
> process, it removes the override. **Free political expression**, likewise,
> compels the deliberation surface and bars sanction for protected speech. The
> convention invents nothing; it decides where the operator's discretion ends.
>
> Whatever is ratified should carry the rule that **no member may be
> sanctioned for the content of protected expression, nor judged by reputation
> rather than by the merits of the matter.**

## Article X — Amendment & Entrenchment

1. Law changes in tiers of increasing difficulty: **ordinary law** (majority
   of chambers); **organic law** (supermajority of the affected chamber);
   **constitutional amendment**; and **eternity clauses**.
2. A constitutional amendment requires a **supermajority of *every*
   chamber**, **sustained** through a mandatory deliberation period, and
   **ratified by a one-member-one-vote referendum** — for justice and the
   social contract belong to all equally, though governance is weighted.
3. **Eternity clauses** — Article I, the firewall, the co-equality of the
   chambers, the **tamper-evidence and universal verifiability of the
   record**, judicial egalitarianism, and this amendment rule itself — may
   not be amended.
4. The only change to an eternity clause is to **found a new polity** (a
   fork), to which members may freely migrate.

## Article XI — Founding & Transition  **[OPEN]**

> **Recommendation.** The founder authors this constitution and governs by
> fiat while the polity is below the population threshold for self-government.
> At that threshold a **ratifying convention** is held: the membership
> ratifies the constitution by egalitarian supermajority referendum,
> converting fiat into consented law. From ratification the constitution
> binds all — the founder included — and changes only by Article X. The
> founder's controlling share dilutes by ordinary arithmetic as members join;
> the **structure**, not the founder, is what is entrenched. The threshold
> should be population-based, not date-based.
>
> **The founding-stake bound.** A founding operator **may** hold a controlling
> stake during the fiat phase — but only on three conditions, which bind from
> the moment money is first taken: the stake is fixed by a **published
> formula**, never discretionary self-grant; it is **enforced by code and
> recorded tamper-evidently**, so every unit is independently verifiable; and
> it **auto-sunsets at ratification**, after which the founder earns only what
> **legislation grants as wage** and holds no privileged stake. The specific
> formula is not kernel text — it is the instance's published **founding
> charter** (for this polity, [founding-charter.md](./founding-charter.md)).
> Before ratification there is no law to bind the founder; what binds them is
> exactly this — code, publication, and exit — the same floor that disciplines
> every operator.

## Article XII — Emergency Powers  **[OPEN]**

> **Recommendation.** In a genuine crisis (security breach, raid, technical
> failure) the executive may take **narrow, protective, restorative** actions
> without prior authorization — never policy, never against political
> opponents. Every emergency act is **logged to the archive**, **auto-sunsets**
> after a short fixed period unless re-authorized by the legislature, and is
> **judicially reviewable after the fact**. Emergency powers may not amend the
> constitution, suspend rights beyond what protection requires, nor extend an
> officeholder's term. The root-power floor (the operator's unremovable
> capacity) is the final backstop, disciplined as ever by transparency and
> exit. Prefer auto-sunset + post-hoc review over pre-authorization — speed in
> the crisis, accountability after it.

## Article XIII — Interpretation  **[OPEN]**

> **Recommendation.** The **judiciary** interprets this constitution through
> constitutional review, reading the archived record of its making for
> intent, and may void acts and laws that infringe it. The **integrity
> branch** attests its canonical text. The legislature's only override of an
> interpretation is **amendment** (Art. X). Eternity clauses are interpreted
> most strictly; their only revision is by founding anew (Art. X §4).

## Schedule of Parameters

The articles above are the **logic**; this Schedule is the **configuration.**
Every tunable value the constitution depends on is named here once, with its
**change-tier** (how hard it is to alter) and its **value**, which is **set at
ratification** — except the game-balance rows marked *calibrate at launch*,
which are organic-law values tuned against a running game and never honestly
knowable in advance. A clause that names a parameter (e.g. *the passage
threshold*, *a bill's maximum lifespan*) refers to its row here. Tiers map to
Article X: **organic** = supermajority of the affected chamber; **amendment** =
supermajority of every chamber + referendum; **eternity** = unamendable
(Art. X §3). Rows pinned to "majority of chambers" are eternity-fixed by
co-equality (Art. I §5), shown for completeness, not tunable.

### Franchise & voting (Art. III–IV)

| Parameter | Meaning | Tier | Value |
|---|---|---|---|
| `influence.cap_curve` | reservoir ceiling as a (concave) function of lifetime contribution | organic | calibrate at launch |
| `influence.regen_rate` | how fast a reservoir refills with continued contribution | organic | calibrate at launch |
| `influence.capital_curve` | the (concave) dollar→capital-influence curve | organic | calibrate at launch |
| `vote.build_period` | time an allocation must rest to reach full conviction weight | organic | calibrate at launch |
| `vote.decay_rate` | how fast weight decays when an allocation is moved | organic | calibrate at launch |
| `vote.passage_threshold` | per-house weight a bill must hold to carry | amendment | set at ratification |
| `vote.threshold_basis` | base the threshold is measured against — votes cast vs. eligible weight | amendment | set at ratification |
| `vote.quorum` | minimum active *membership* for a house's decisions to count; below it the house abstains | amendment | set at ratification |
| `clock` | whether legislative time runs in game-time or real-time | amendment | set at ratification |

### Bills (Art. IV §4)

| Parameter | Meaning | Tier | Value |
|---|---|---|---|
| `bill.sponsor_min` | sponsoring allocation required to table a bill | organic | calibrate at launch |
| `bill.survival_floor` | support below which a bill lapses (abandonment) | organic | calibrate at launch |
| `bill.max_lifespan` | longest a bill may sit unpassed before it dies | organic | calibrate at launch |
| `bill.renewal_bar` | support a continuing resolution must carry to extend a bill | organic | calibrate at launch |

### Merit (Art. III §§6–7)

| Parameter | Meaning | Tier | Value |
|---|---|---|---|
| `merit.regard_bound` | cap on how much renown may multiply earned consumer influence | organic | calibrate at launch |
| `merit.producer_bank_cap` | size of the legislature-minted labor merit-pay bank | organic | set per appropriation |

### Amendment tiers (Art. X)

| Parameter | Meaning | Tier | Value |
|---|---|---|---|
| `amend.ordinary` | passage of ordinary law | eternity | majority of chambers |
| `amend.organic_supermajority` | bar to change organic law, within the affected chamber | amendment | set at ratification |
| `amend.constitutional_supermajority` | per-chamber bar for a constitutional amendment | amendment | set at ratification (rec. ⅔ each) |
| `amend.cooling_period` | mandatory sustained-deliberation time before an amendment ratifies | amendment | set at ratification |

### Executive (Art. V)

| Parameter | Meaning | Tier | Value |
|---|---|---|---|
| `exec.confidence` | confidence required to hold the premiership | eternity | majority of chambers |
| `exec.pm_term_limit` | maximum tenure in the premiership (0 = none) | organic | set at ratification |

### Judiciary (Art. VI)

| Parameter | Meaning | Tier | Value |
|---|---|---|---|
| `judiciary.pool_size` | jurors drawn per case | organic | calibrate at launch |
| `judiciary.tenure_threshold` | membership tenure required to be drawable | organic | calibrate at launch |
| `judiciary.overdraw_factor` | extra jurors drawn against no-shows | organic | calibrate at launch |
| `judiciary.filing_window` | time parties have to file a structured case | organic | calibrate at launch |
| `judiciary.verdict_deadline` | time a jury has to render a verdict | organic | calibrate at launch |
| `judiciary.appeals_depth` | how many levels of appeal exist | organic | set at ratification |
| `abatement.cure_window` | time to remediate before a fault-based takedown darkens live content | organic | calibrate at launch |

### Membership & founding (Art. II, XI) — **[OPEN]**

| Parameter | Meaning | Tier | Value |
|---|---|---|---|
| `membership.citizenship_threshold` | participation that converts a participant into a citizen (the franchise) | amendment | set at ratification ([OPEN] II) |
| `founding.ratification_threshold` | population at which founder-fiat converts to a ratified republic | amendment | set at ratification ([OPEN] XI) |

### Emergency (Art. XII) — **[OPEN]**

| Parameter | Meaning | Tier | Value |
|---|---|---|---|
| `emergency.sunset_period` | how long an emergency act stands before it auto-expires | amendment | set at ratification ([OPEN] XII) |

### Set in the founding charter, not at ratification

These bind from the first dollar, not the convention — see
[founding-charter.md](./founding-charter.md).

| Parameter | Meaning | Tier | Value |
|---|---|---|---|
| `founder.capital_match` | matched capital influence the founder accrues per donor unit | charter | 1 |
| `founder.majority_margin` | extra units guaranteeing the founder a working majority | charter | +1 |
