/**
 * The card catalogue — what each named card actually resolves, and what
 * kind of life it has.
 *
 * ⭐⭐ **The server owns what a card IS, not just what it is called.** A
 * card is born because a COMMAND caused the server to push it; every
 * field of its content comes from here. The predecessor had
 * `InspectionCard.tsx` sending `query: "$focus", cardinality: "many",
 * fields: "detail"` — MQL, in a `.tsx` file. That is the client holding
 * a server semantic, which is the same category error as a client
 * deciding its own affordances.
 *
 * ⚠ **This is a catalogue, not an enum of screens.** Every entry is a
 * card some command actually opens. Adding a row for a card nobody
 * opens is how a vocabulary ends up sized to a mockup rather than to
 * the game.
 *
 * ### The three sources, and why there are three
 *
 * MQL speaks **Stuff**. The roster is `RosterRow[]`, releases are
 * `Release` documents, a wiki page is a rendered payload and the
 * authoring surfaces are REST — so an MQL-only catalogue could not
 * express three of the ten shipped rows at all. Hence
 * {@link CardSource}: `mql` (a server-owned query over Stuff),
 * `payload` (a producer forwarding to the Api that already owns the
 * read), `client` (the client fills the body from its own transport —
 * Monaco, the git panel, the studio composer).
 *
 * ### The two axes are independent, and both are REQUIRED
 *
 * `pinnedByDefault` and `live` are non-optional on purpose — the
 * `COLLECTION_POLICIES` trick from `ResetPolicy`. A new `CardId`
 * without a lifetime decision and a liveness decision is a **compile
 * error**, which is what makes "a new card cannot ship without choosing
 * its lifetime" enforceable rather than aspirational.
 *
 * ### Where the authored tier would go
 *
 * There is deliberately no third source of ROWS yet. Shipped cards are
 * code; player *arrangements* (which cards, in what order) are
 * clientState. A pack or a venue shipping its own card would be a third
 * tier and wants a resolution order across all three — a design
 * conversation, not a map edit.
 */

import type { CardId } from '@saxonberg/types';
import type { FieldAlias, FieldSet } from '../../api/subscription';

/**
 * Where a card's content comes from.
 *
 * ⚠ A discriminated union rather than three optional field groups, so a
 * row that names a query AND a payload producer does not typecheck.
 */
export type CardSource =
  | {
      readonly kind: 'mql';
      /** The MQL the card resolves. Server-owned; never client-supplied. */
      readonly query: string;
      readonly cardinality: 'one' | 'many';
      /**
       * The field set, as either alias or an explicit list.
       *
       * ⚠ **Both aliases are object-DESCRIPTION sets** — `REF_FIELDS` is
       * `displayName`/`quantity`/`primaryKeyword`, `DETAIL_FIELDS` adds
       * descriptions, contents and exits. Neither carries a standing, a
       * competence or any other figure ABOUT the subject, so a card
       * whose whole content is such figures has to name them.
       */
      readonly fields: FieldSet | FieldAlias;
      /**
       * ⭐ A card about a **particular thing** rather than about a fixed
       * place. The open supplies a `stuffId`; the card resolves it by
       * direct lookup **behind the perception gate** rather than by
       * running MQL, and `query` is the inert marker `'$subject'`.
       *
       * ⚠⚠ **Not an `#<stuffId>` MQL seed, and the difference is
       * security.** That seed is authoring-tier and resolves with NO
       * perception gate, so a card built on it would answer for anything
       * whose id the viewer had ever seen on a frame — a peep-hole into
       * every room in the game, looking exactly like the feature
       * working.
       */
      readonly needsSubject?: true;
    }
  | {
      readonly kind: 'payload';
      /**
       * Which producer on `CardLogic` fills the body. Each forwards to
       * the Api that already owns the read (`SocialApi`,
       * `PressApi.recent`, `WikiApi`, the help catalogue) — this build
       * adds no new read Apis.
       */
      readonly producer: CardPayloadKind;
      /**
       * ⭐ The other payload kinds this card shows (cms D16): the reading
       * card carries a wiki page or a reference entry, in place. Absent on
       * every card that shows only its producer's.
       */
      readonly alsoCarries?: readonly CardPayloadKind[];
      /**
       * ⭐ A payload a SOURCE can keep current (the which build): the
       * subscription source's path. A live row with one subscribes while
       * the player keeps it (pinned, placed, a role) and the open carried
       * `params`; otherwise it is a snapshot like any payload card.
       */
      readonly subscription?: string;
    }
  | {
      /**
       * ⚠ The client fills this body from its own transport (the CMS
       * REST tree, the git panel, the studio catalogue). The SERVER
       * still owns the card's existence, identity, lifetime and
       * pinned-ness — only the body is the client's.
       */
      readonly kind: 'client';
    }
  | {
      /** The body is joined by `promptId` against the client's one prompt model. */
      readonly kind: 'prompt';
    };

/** The `payload`-source producers. Mirrors `CardPayload`'s `kind`. */
export type CardPayloadKind =
  | 'roster'
  | 'releases'
  | 'wikiPage'
  | 'helpTopic'
  | 'survey'
  | 'terminal'
  | 'which'
  | 'illustration'
  | 'illustrationSet'
  | 'receipt'
  | 'textPage'
  | 'notifications'
  | 'log';

/** Everything the server needs to open one named card. */
export interface CardDefinition {
  /**
   * Human label — the card's name as a person says it (*the wiki*). The
   * catalogue's own word, for its readers and tests: `client-card list`
   * prints the card's id and key, never this.
   */
  readonly label: string;
  readonly source: CardSource;
  /**
   * ⚠ **REQUIRED, both of them.** Omitting either fails the build (AC 2).
   * Pinned-ness is the whole lifetime axis; liveness is orthogonal and
   * all four combinations are meaningful.
   */
  readonly pinnedByDefault: boolean;
  readonly live: boolean;
  /**
   * The command that produces this card. It **IS** the dedup key for a
   * card the arrangement resolver pushes, and it is what a refresh
   * control re-issues. `<subject>` is filled from the subject's
   * `primaryKeyword` at open.
   *
   * ⚠ It is the dedup key only for a {@link CardDefinition.singleton}
   * row. For everything else the feed is a log and re-running the
   * command stacks another card, so this is a refresh label and an
   * identity, not a uniqueness constraint.
   */
  readonly command: string;
  /**
   * ⚠ This card **cannot degrade to prose**. A Monaco editor has no
   * terminal rendering, and without the declaration a `terminal`-only
   * `shell.result` setting would silently take the authoring surface
   * away. The filter honours it: `terminal` suppresses the card only
   * where this is absent.
   */
  readonly noProse?: true;
  /**
   * ⭐⭐ **This card is a SINGLETON: re-running its command touches the
   * one that is open rather than stacking another.**
   *
   * The feed is a **log**, so stacking is the default — look at two
   * things and you have two cards; look at the same thing twice and you
   * have two cards, because you asked twice and the feed records what
   * you asked. That is the model, and the index-keyed-on-command model
   * it replaces is what made `look` at an already-carded thing produce
   * nothing visible at all.
   *
   * The exceptions are the surfaces that ARE one thing: an editor, a
   * git panel, a composer. A second Monaco with its own unsaved buffer
   * is not a second reading, it is a second application.
   */
  readonly singleton?: true;
  /**
   * ⭐ The document kinds this card opens, each with the command that opens
   * one (cms D4b, ruling 13): which card shows a kind is the CARD's to say,
   * never the kind row's. In the command, `<path>` is the document's path,
   * `<leaf>` its last segment, and any other `<name>` the document's own
   * `name` field (`illustrate <depicts>` — the image's subject). Read by
   * `CardApi.openerFor`; absent on every row that opens no document kind.
   */
  readonly opensKinds?: Readonly<Record<string, string>>;
  /**
   * ⭐ How many of the card area's columns the card spans while it flows
   * at unit size — the CMS takes two, so its explorer and its reader's
   * path read whole (owner, cms /finalize). Never more than the area has;
   * absent = one.
   */
  readonly span?: 2;
  /**
   * ⭐ Everything on the card is its holder's alone (the inbox build, D25): on
   * the air it shows as a husk, its title and nothing else.
   */
  readonly private?: true;
}

/**
 * The shipped cards.
 *
 * `Record<CardId, CardDefinition>` — total by construction, so a new
 * `CardId` with no row is a compile error.
 */
export const CARDS: Readonly<Record<CardId, CardDefinition>> = {
  /**
   * ⭐⭐ **The one card: whatever you looked at.**
   *
   * A location, a person, yourself, a thing — one card, one field set,
   * one set of controls. What differs is only what the SUBJECT HAS:
   * `exits` is absent on a thing, `contents` on an empty one,
   * `illustration` on most. The body shows the sections that are there,
   * so "a location view" and "a thing view" are not two views at all.
   *
   * ⚠⚠ **`place` used to be a second row here, and it should never have
   * been.** A room card and an item card ended this build with
   * `source` blocks that were identical field for field — one subject,
   * `cardinality: 'one'`, `fields: 'detail'`, `needsSubject`. Every
   * difference that survived was a LIFETIME decision (does it start
   * live) or a LAYOUT decision (does it show exits), and neither of
   * those is a reason for a second identity: lifetime is decided by
   * attention and layout is decided by {@link StuffKind}. The residue
   * showed up where residue always does — a command view reading
   * `opens_card: [place, subject]`, which says *this verb opens one of
   * two kinds of card* about a target that is by construction exactly
   * one kind of thing.
   *
   * ⭐ **Unpinned.** It is a record of your ATTENTION, which is a fact
   * about you rather than about the room: it stacks as you look at
   * things and ages out of the relevance window, and looking again
   * mints a new one.
   *
   * ⭐⭐ **Live while you are attending to it, a snapshot otherwise**
   * (client-surface D4). `live: true` here says the KIND can track its
   * subject; whether a given card does is per instance — the one you
   * PLACED or PINNED, and the room card (the `here` role), hold a
   * subscription; one that just flows through the feed is a snapshot with
   * a `takenAt`. A second look at the same subject touches its card (#50);
   * a look at the room you stand in rebinds the `here` card (#53/#92).
   * **Liveness is a property of attention, not of a card kind** — which
   * is exactly why it cannot be what tells two rows apart.
   *
   * ⚠ This works only because the subscription is bound to the
   * SUBJECT. On the relative `here` it followed the viewer instead of
   * the room, and the lounge card silently became a bar card.
   */
  subject: {
    label: 'what you are looking at',
    source: {
      kind: 'mql',
      query: '$subject',
      cardinality: 'one',
      fields: 'detail',
      needsSubject: true,
    },
    pinnedByDefault: false,
    live: true,
    command: 'look <subject>',
  },

  /**
   * ⚠ **Static, and that is a decision rather than a shortcut.** The
   * dependency vocabulary is the holder entry every query-bound
   * subscription installs, the fields it reads, and the `durableKey` poke — **nothing wakes on connect or
   * disconnect**. A live `who` would resolve once and then be
   * permanently wrong while looking exactly like it worked, which is the
   * immortal-card shape. Building a presence wake means every login
   * poking every open `who`, which is real cost for a list one click
   * refreshes.
   */
  who: {
    label: "who's online",
    source: { kind: 'payload', producer: 'roster' },
    pinnedByDefault: false,
    live: false,
    command: 'who',
  },

  news: {
    label: 'the news',
    source: { kind: 'payload', producer: 'releases' },
    pinnedByDefault: false,
    live: false,
    command: 'press',
  },

  /**
   * ⭐⭐ **The one reading card** (cms D16): a wiki page and a reference
   * entry read in the same card, titled by what it shows. A singleton keyed
   * `wiki` — a second `wiki`/`help` read touches it and replaces its body;
   * the client keeps the back history of what it replaced.
   */
  wiki: {
    label: 'the wiki',
    source: { kind: 'payload', producer: 'wikiPage', alsoCarries: ['helpTopic'] },
    pinnedByDefault: false,
    live: false,
    command: 'wiki <subject>',
    singleton: true,
    // ⭐ A law reads in the reading card as a reference entry (ruling 15).
    opensKinds: { law: 'help law.<leaf>' },
  },

  /**
   * ⭐ **The prompt card opens PINNED and auto-releases when answered.**
   *
   * This is where the retired `unanswered` hold's guarantee went —
   * *nothing that is still actionable ever leaves* — expressed on the
   * one lifetime axis with no hold vocabulary. A prompt card that timed
   * out while still owing a reply is precisely the failure the hold
   * model was built to prevent, so the relevance window must not reach
   * it, and `pinnedByDefault` is what keeps the sweep away.
   *
   * ⚠ The BODY is not on the card. The client already holds one prompt
   * model (the prompt queue) and the card joins it by `promptId` — one
   * prompt model, and the feed reads it.
   */
  prompt: {
    label: 'a question for you',
    source: { kind: 'prompt' },
    pinnedByDefault: true,
    live: false,
    command: 'prompt',
    noProse: true,
  },

  cms: {
    label: 'the content editor',
    source: { kind: 'client' },
    pinnedByDefault: true,
    live: false,
    command: 'cms',
    noProse: true,
    singleton: true,
    span: 2,
  },

  git: {
    label: 'version control',
    source: { kind: 'client' },
    pinnedByDefault: true,
    live: false,
    command: 'git',
    noProse: true,
    singleton: true,
  },

  studio: {
    label: 'the composer',
    source: { kind: 'client' },
    pinnedByDefault: true,
    live: false,
    command: 'studio',
    noProse: true,
    singleton: true,
  },

  /**
   * ⭐ **The house stock sheet — the rail against par, live.**
   *
   * The rows are the bulk holders the viewer can **reach and perceive**
   * (`reachable` is giver-anchored, so the perception gate is MQL's own —
   * a bottle in a closed cupboard is not on the sheet, and a keeper in the
   * cellar reading by mind sees nothing of the rail). Each row carries its
   * material and its `bulkAmount`, which `Bulkable` fires on every debit
   * and credit, so a pour moves the sheet without asking. The par lines
   * themselves ride the card's `prose` — the sheet `house stock` just
   * printed — because par is policy on the Business, not a Stuff MQL can
   * enumerate.
   *
   * ⭐ PINNED (client-surface B40): a working instrument, like the survey
   * — the keeper asked for it to watch the rail, and under per-card
   * liveness (D4) a pinned card is a live one, so a pour moves the sheet
   * without asking. Dismissing it lets it age out like any reading.
   */
  stock: {
    label: 'the stock sheet',
    source: {
      kind: 'mql',
      query: '~reachable:[mixin.BulkableMixin]',
      cardinality: 'many',
      fields: ['displayName', 'primaryKeyword', 'bulkMaterial', 'bulkAmount'],
    },
    pinnedByDefault: true,
    live: true,
    command: 'house stock',
  },

  /**
   * ⭐ **The prospector's book — what this character has measured, and
   * what it adds up to.**
   *
   * The three-point problem is played across three measurement points in
   * three places, so without a readable surface it is trigonometry on
   * scrollback. ⚠ Deliberately **not a map and not a minimap**: it is a
   * LEDGER of readings, which is the thing a real prospector carried.
   *
   * **PINNED**, because the whole point is that it accumulates across a
   * walk over an outcrop, and unpinning it after each reading would
   * defeat the instrument. Not live: it is a projection of the
   * character's DISCOVERY beliefs, and those change only when they
   * measure again — at which point `analyze ground` re-projects and the
   * strike row tightens. Nothing accumulates in the card; the card shows
   * what the character knows.
   */
  /**
   * ⭐ **A terminal is a card** (client-surface D6): a filtered view of the
   * one frame store with its own command bar. Its `barId` is minted with
   * the card (`bar-<uuid>`, B16) and never changes, so the shipped per-bar
   * input mode is per terminal by construction. The PRIMARY is a role — minted whenever none is up,
   * never closed. Pinned: a terminal is a workspace, not a reading.
   */
  terminal: {
    label: 'a terminal',
    source: { kind: 'payload', producer: 'terminal' },
    pinnedByDefault: true,
    live: false,
    command: 'cockpit terminal <subject>',
    noProse: true,
  },

  /**
   * ⭐ **Your settings, as a card** (client-surface D10) — the editor that
   * used to be a docked panel. Opened by the `settings` verb; one of it.
   */
  settings: {
    label: 'your settings',
    source: { kind: 'client' },
    pinnedByDefault: true,
    live: false,
    command: 'settings',
    singleton: true,
  },

  /**
   * ⭐ **The stream controls** (broadcast-ready D10) — the phase, a reason
   * picker, the timer, *Back*, the topic and agenda, and the streamer's
   * own numbers. Opened by bare `rodney`; its body is the `stream.state`
   * client-state key, so it needs no payload and no subscription. One of it.
   */
  stream: {
    label: "Rodney's controls",
    source: { kind: 'client' },
    pinnedByDefault: true,
    live: false,
    command: 'rodney',
    // The card IS the controls; the status line `rodney` prints goes to
    // the transcript on its own, so there is no prose to degrade to.
    noProse: true,
    singleton: true,
  },

  /**
   * ⭐ The NAVIGATOR — where you are, at zone level (map slate, the zone
   * navigation card; wave-1 stub with no map yet). Navigation, not
   * inspection: the room you look at is an ordinary subject card.
   *
   * Born by `map` (the slate's command), or by the explore arrangement
   * into the docked slot. ⭐ It carries NO payload (navigation-server D1):
   * its body reads the where-you-are subscription every session already
   * holds, so it is current after every move, a door and your own
   * commands with no command run and nothing printed. Typing `map`
   * anywhere still reads your map out in the transcript.
   */
  map: {
    label: 'where you are',
    source: { kind: 'client' },
    pinnedByDefault: true,
    live: false,
    command: 'map',
    noProse: true,
    singleton: true,
  },

  survey: {
    label: 'the survey',
    source: { kind: 'payload', producer: 'survey' },
    pinnedByDefault: true,
    live: false,
    command: 'analyze ground',
    singleton: true,
  },

  which: {
    label: 'what you can type here',
    // ⭐ A table the answer keeps current while kept (the which build): one
    // card — `which counter` and `which ~` retarget the one that is up.
    source: { kind: 'payload', producer: 'which', subscription: '/platform/idea/source/WhichSource' },
    pinnedByDefault: false,
    live: true,
    command: 'which',
    singleton: true,
  },

  /**
   * ⭐ An image's label (images plan D14): the label `illustrate <thing>`
   * printed, carried as the payload — the controller already computed it.
   * ⭐ **Pinned**: a statement typed into its commission form must not
   * age out of the feed. Re-run by its own buttons, which SEND COMMANDS
   * (`illustrate commission …`, `illustrate approve …`) — the card is no
   * second way to commission, and who may is asked at the act.
   */
  illustration: {
    label: 'an image and its label',
    source: { kind: 'payload', producer: 'illustration' },
    pinnedByDefault: true,
    live: false,
    command: 'illustrate <subject>',
    // ⭐ An image opens as its SUBJECT's card, with the image hung on it
    // (owner, after cms W0): `illustrate` takes the thing, not the image.
    opensKinds: { illustration: 'illustrate <depicts>' },
  },

  /** ⭐ Every subject under a path, captioned (`illustrate --set <path>`); a click opens one's card. */
  'illustration-set': {
    label: 'a set of images',
    source: { kind: 'payload', producer: 'illustrationSet' },
    pinnedByDefault: false,
    live: false,
    command: 'illustrate --set <path>',
  },

  /**
   * ⭐ **One standing line opened** (standing plan W9; the requirements'
   * *the receipt is a card*): its parts, the acts behind them as counts,
   * its arithmetic, and the commits its git credit was read at — which only
   * the card names. A reading, not an instrument: unpinned, static (the
   * line never changes; its worth now is re-read by asking again). The
   * feed stacks it like any reading, so two lines are two cards. Goes to
   * the asking connection (P30).
   */
  receipt: {
    label: 'a receipt',
    source: { kind: 'payload', producer: 'receipt' },
    pinnedByDefault: false,
    live: false,
    command: 'standing receipt <subject>',
  },

  /**
   * ⭐ **The page a reader has open** — paper or phone, one
   * card. A singleton keyed `book`: turning a page replaces the one that is
   * up. Apart from the `wiki` card on purpose: a wiki page is one scrolled
   * body, a book has a place in it and pages either side, and looking
   * something up must not shut the book. It goes to the connection that asked
   * (P30: what somebody keeps on their phone is nobody's to know).
   */
  book: {
    label: 'a book',
    source: { kind: 'payload', producer: 'textPage' },
    pinnedByDefault: false,
    live: false,
    command: 'read <subject>',
    singleton: true,
    // ⭐ Two columns make a line of print a comfortable length.
    span: 2,
  },

  /**
   * ⭐ **What reached you** (the inbox build): the inbox and your phone's
   * screen, as two tabs of one card. `inbox`, `notifications` and the bell all
   * open it, each on its own tab, and it reads itself again while it is open.
   * Pinned: a list you are working through must not age out under you.
   */
  notifications: {
    label: 'your notifications',
    source: { kind: 'payload', producer: 'notifications', subscription: '/platform/idea/source/NotificationsSource' },
    pinnedByDefault: true,
    live: true,
    command: 'inbox',
    singleton: true,
    private: true,
  },

  /** ⭐ Your log of this session, filtered by level (`log`): a reading, taken when you asked. */
  log: {
    label: 'your log',
    source: { kind: 'payload', producer: 'log' },
    pinnedByDefault: false,
    live: false,
    command: 'log',
    singleton: true,
    private: true,
  },
};

/**
 * Lookup shape for a name off the wire, which is a `string` until it is
 * checked. Indexing this and testing for `undefined` IS the validation —
 * there is no second list of legal names to drift from the definitions.
 */
export const CARDS_BY_NAME: Readonly<
  Record<string, CardDefinition | undefined>
> = CARDS;

/**
 * ⭐⭐ **The widget shelf's one subscription — and it is NOT a card.**
 *
 * `me` is a pronoun seed, so this resolves to exactly one Stuff: the
 * viewer. It sits in this module because it is the same *kind* of thing
 * — a server-owned query the client may name — but it deliberately does
 * not join {@link CARDS}, because it has no pinned-ness and no lifetime.
 * Forcing it to declare them would make the catalogue's required-fields
 * gate meaningless, which is the gate that makes AC 2 real.
 *
 * The client names it on the wire as `chrome: 'self'`, the only
 * subscription a client may still open for itself.
 *
 * ⚠ **No dependency flags, deliberately.** These figures wake through
 * `durableKey` pokes from the standing ledgers, not through focus or
 * location, and declaring a flag nothing needs is churn rather than
 * liveness.
 */
export const SHELF_SUBSCRIPTION: {
  readonly label: string;
  readonly query: string;
  readonly cardinality: 'one' | 'many';
  readonly fields: FieldSet | FieldAlias;
} = {
  label: 'your own figures',
  query: 'me',
  cardinality: 'one',
  // `bodyState` joined when the body learned what working is
  // (nutrition-and-fitness W8): breath · hunger · thirst · the build, as
  // words, poked on a band crossing.
  fields: ['playStanding', 'makeStanding', 'renown', 'practisingCompetence', 'bodyState', 'aetherState'],
};
