# API docs slate: the wiki, the reference and the site

> **Maturity:** designed · 2026-12-21
> **Status: DESIGNED 2026-12-17.** None of it is built.
> **Left:**
> - one ID for a mixin across the wiki, the in-game reference and the site;
> - a mixin's wiki page pulls in its reference block;
> - links in both directions between every reference entry and its page on the site;
> - a mixin wiki page for every mixin, starting as a stub;
> - composition pages (a page about a set of mixins);
> - one reading card;
> - production always has the reference data;
> - the site made prettier and easier to navigate.
>
> **Size:** a build. Most of it joins up surfaces that already exist.
> **When:** bundled with the **wiki build**, after almost everything else for alpha is done.
> The owner, 2026-12-17: *"this is all gonna get bundled with the wiki build but I'm waiting to do
> that until everything else for alpha is done pretty much."* Listed in the go-live slate's *just
> outside the ten*.

**Captured 2026-12-17.**

> **The owner:** *"It could look a little prettier but it works. it's not very navigable though … For
> me I feel like this starts with the wiki, where we've decided we're going to document the mixin
> architecture. every mixin is at least one interface but that interface may use different value
> classes and all of that needs to be visible to someone trying to understand a given mixin. but I
> dont know if we want to give every single class in the game its own wikipage, that's just
> duplicating what we're doing with the docs build. so somehow we need to bridge the wiki into the
> published api docs and somehow we need to organize these docs in a way that makes sense if you're
> coming from the wiki. also not sure how any of this will actually show up in the client but we
> want it to."*

See also:
- [help.md](../../subsystems/help.md): the API projector, typed relations, and the REST help API.
- [wiki.md](../../subsystems/wiki.md): the typed `subject` and the live composition panel.
- [help-slate](./help-slate.md): Wave 3's public face.
- [wiki-slate](./wiki-slate.md).
- [mixins.md](../../subsystems/mixins.md).
- [tooltips.md](../../subsystems/tooltips.md): the "a card and a tooltip call one builder" rule.

---

## What ships: three surfaces that do not know about each other

| surface | organized by | who writes it | in the client |
|---|---|---|---|
| **The TypeDoc site** (GitLab Pages, a manual CI button) | source file and module | generated | no |
| **`help api`** (`mixin.X` · `type.X` · `api.XApi.member`, and the derived relations *confers · requires · consumed-by · composes*) | ⭐ capability (the mixin) | generated from TSDoc | a help topic renders in a shell card |
| **The wiki** (`subject: { kind: mixin }`, plus the live "what composes this" panel) | the concept | the community | `WikiCard` |

⭐ The mixin organization already exists, in `help api`. What is missing is a shared name for the
same mixin across all three, links between them, and a way into it from what a player sees.
⚠ The reference data file the help projector reads (`author-surface.json`) is not guaranteed to
exist in production. help.md lists this as an ops follow-on.

Ten mixin wiki pages exist in `wiki-starter`: chattel, atmospheric, hauler, combatant, propertied,
concealable, employed, branded, perceptible, good.

## The rulings

1. **The static site stays, and stays comprehensive.**
   - Owner: *"it's going to be comprehensive and what you're describing is going to leave some
     things out if it's all organized by mixin."*
   - TypeDoc remains the published reference for everything public: internal helpers, the backend
     seams, and types that no mixin uses.
   - The capability-organized view is a way to navigate into it, and never replaces it.
   - This slate makes the site prettier and easier to move around, and links it to the other two.
2. **Mixin pages first.**
   - Every mixin gets a wiki page, and a stub until someone writes it, so the page always exists.
     The ten existing pages are the start.
   - Owner: *"if we find that certain mixins generally operate in combination then we can start
     authoring pages about combinations. but that's how I'd want it framed ideally so people are
     always still thinking in terms of mixin composition."*
   - So a page about more than one mixin is a **composition page**. Its subject is a set of mixins,
     and it is not framed as a subsystem, a system or a topic.
   - Pages whose subject is not a mixin (guides, lore, materials, species) are untouched.
3. **No class gets a wiki page because it is a class.**
   - Value classes, Apis and types live in the reference.
   - A mixin page shows the value classes its interface uses, pulled in from the reference rather
     than written out.
   - *(Lens 2: the signatures write themselves, and the community writes concepts.)*
4. **One reading card in the client.**
   - Owner: *"whatever looks good and is intuitive."*
   - The wiki card and the help card become one card that shows wiki pages and reference entries
     alike.
   - Following a link changes what the card shows; back works.

## The shape

### One ID per mixin

`mixin.Container` names the same thing in all three places:
- the wiki page's subject (`subject: { kind: mixin, ref: ContainerMixin }` resolves to it);
- the help topic;
- the site's anchor.

A type is `type.Grade` and an Api member is `api.ContainmentApi.move`, as `help` already writes
them. The site maps each ID to its page, so any surface can link into it without knowing its file
layout.

### The mixin page

Reading down the page:
1. **The community's prose.** This is everything the wiki owns.
2. **The reference block**, pulled in from the help topic and never written out by hand:
   - the interface's summary;
   - the methods it adds, with signatures;
   - the **value classes those methods use** (the derived *requires* relation; each one opens
     its `type.X` entry);
   - the mixins it **composes** with;
   - the Apis that **use** it.
3. **What in this world composes it**: the live panel that already exists.
4. **The full reference**: a link to the mixin's page on the static site.

A stub page is items 2–4 with an empty item 1 and an invitation to write it.

### A type entry links back

A `type.X` entry has no wiki page. Its "used by" list names the mixins whose methods use it, and
each one opens that mixin's wiki page. That is the path back for a reader who started on the wiki.

### Composition pages

- **Subject:** a set of mixins, for example `subject: { kind: composition, refs: [ContainerMixin,
  SealableMixin] }`.
- **Page:** each member's reference block, side by side, plus a panel of what in this world
  composes *all* of them.
- **When one gets written:** when readers notice mixins operating together, never planned ahead.
- The page's name says *composition*, so a reader keeps thinking in terms of mixins.

### The site

TypeDoc stays the generator and the comprehensive reference. This slate asks three things of it:
- **Easier to move around:** the navigation is grouped by the code's own subsystems (each mixin's
  home is `lib/<subsystem>/`), not by a flat module list.
- **Prettier:** a theme that matches the client's design language.
- **Linked:**
  - each mixin's site page links to its wiki page;
  - each reference entry in the game links to its site page.

### In the client

- The **inspection card already names the interface behind each line of `look`**. Clicking that
  name opens the mixin page in the reading card.
- That gives the player-to-contributor path: *look at a thing → which capability said that → what
  it is → what you would call*.
- One card, one way of building it: a tooltip on a mixin name and the card about that mixin come
  from the same help topic (the tooltips rule).

## Lens pass

1. **Pedagogy.** The capability model is what there is to learn. Organizing the way in by mixin
   teaches it. The site's file layout teaches only the folder tree, which is why the site is
   reached *through* the mixin pages and not used as the way in.
2. **Expression.** The ordinary contributor writes prose on a page that already exists. Signatures,
   value classes and composition lists write themselves. Composition pages are the bespoke case.
3. **3a Immersion.** All of this is out of fiction, as the wiki is. The only seam is the
   `look` → interface click, and it is already there.
   **3b Participation.** A player can document a combination nobody planned, which is the test.
4. **Values.** Decided by the owner: the site stays comprehensive, and pages are framed as
   compositions.
5. **Continuity.** The reference regenerates on every build, so code churn cannot make it stale.
   The prose is about concepts, which change slowly.
6. **Economy.** Wiki authorship is community content labor and is credited like any other. The
   reference costs the people who build the projector, not authors.
7. **Governance.**
   - The pages are the wiki editors' (`/wiki`).
   - The reference and the site are the code's holder's: the Ministry of Engineering (executive
     slate Part 9).
   - Internal symbols stay hidden by the existing rule: callable == visible.

## Left, in build order

1. **Production always has the reference data.** Without it the in-game reference is empty in
   production.
2. The shared ID scheme, and the ID-to-site-page map the docs build emits.
3. The mixin page's reference block pulled in, plus a stub page for every mixin in the registry.
4. The reading card covers wiki pages and reference entries, with back.
5. Clicking an inspection-card interface name opens its mixin page.
6. The site: navigation grouped by subsystem, the theme, and links back to the wiki.
7. Composition pages: the `composition` subject kind and its all-of panel.
