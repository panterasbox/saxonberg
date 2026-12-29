# Connection Lifecycle

How a user becomes a connection becomes an avatar — and back out
again. Covers auth, WebSocket bootstrap, the `Login` handoff,
multiplexing, message routing, and disconnect/logout.

This doc is the **plumbing** map. Sibling docs cover related ground
without overlap:

- [state-model.md](./state-model.md) — what `User`/`Avatar` carry as
  data, why there is no `Player` class, the persistent-vs-runtime
  field split.
- [lifecycle.md](./lifecycle.md) — the generic Stuff create/destroy
  choreography (`onCreate`, `onDestruct`).
- [messaging.md](./messaging.md) — Scene composer, Sensor routing,
  MML rendering. This doc points at the boundary; the inside lives
  there.

## The Cast

Five distinct objects participate. Confusing them is the most common
mistake. The dichotomy is laid out in
[state-model.md § The Data Model](./state-model.md#the-data-model);
this is the operational summary.

| Class | Layer | Persisted? | Lifetime |
|---|---|---|---|
| `User` | auth identity | yes (`users` collection) | account |
| `AccountLink` | one outside account (Google, Twitch, Kick, YouTube, GitLab): identity + **credentials** where a purpose needs them | yes (`account_links`) | per link |
| `Avatar` | ⭐ **abstract** family root (`lib/character/Avatar.ts`) — a human's handle in the world | n/a; nothing instances it | — |
| `PrimaryAvatar` | the **body of record** — the one you play | minted identity path (`/platform/agent/Avatar/<playerId>`), snapshot-backed — no per-player template row | from first connection until explicit destruct |
| `ShadeAvatar` | the body you wear while dead | no — the arc lives on the identity | death → `passage` |
| `SandboxAvatar` | the body you wear inside a circle | no — rolled back at the door | the crossing |
| `Interactive` | live connection | **no** | one WebSocket session |
| `Login` | entry-procedure scratch object | **no** | one entry — destructed when `enter()` finishes |

**`User`** owns a `playerIds: string[]` — the authoritative "which
characters does this user own?" list (`User.ts`). Each id is a
character slot; the matching identity path is `/platform/agent/Avatar/<playerId>`
(minted, snapshot-backed — no per-player template row).

⭐ **Account links — one record per outside account** (standing plan
D31–D33). `User` holds **no** provider keys: every outside account
behind an account is an `AccountLink` row in `account_links` that names
its account (`userId`), keyed `(provider, externalId)` — unique, which
*is* the rule that two accounts may never claim one identity. Login
resolves `(provider, externalId)` → link → `User.findById(userId)`, the
same way for every provider. A link carries the site's `handle` (a
Twitch login, a Kick slug, a GitLab username, a Google email — lower-
cased where the site matches without case), `displayName`, `givenName`
(Google's, the name suggester's seed), `avatarUrl` (Google's photo is a
portrait's fallback), the **verified** `emails` only, `channelId`
(Kick's broadcaster id), its `purposes`, and **one grant** —
`accessToken`/`refreshToken` (encrypted at rest by the
`EncryptedStringMarshaller`; every write goes through the Document),
`expiresAt`, `scopes`. A link no purpose needs a token for keeps them
empty. Reads are the Document statics `AccountLink.of(provider,
externalId)`, `forUser(userId, provider?)`, `byHandle(provider,
handle)`, `byEmail(email, provider?)`.

**Which sites exist is data** — a `provider` document each at
`/platform/providers/<key>` (the platform pack's
`content/platform/providers/`), served by `ProviderCatalogue` and read
through `ConnectionApi.provider(key)` / `providers()`: its `name`, its
`purposes` (`login` · `broadcast` · `contribution`, copied onto a link
when it is made — and what the rest of the game reads: the arrival keys
read the `login` links, standing and the stream the `broadcast` ones,
git authorship the `contribution` ones), and — for a site that speaks
standard OAuth — an `oauth` block that is the **generic strategy's whole
configuration** (`authorize`, `token`, `userinfo`, `scope`, the `id` and
`handle` fields of the userinfo answer, and an optional verified-emails
endpoint). Five rows ship: Google (`login`), Twitch and Kick (`login`,
`broadcast`), YouTube (`broadcast`) and **GitLab** (`contribution`, the
first provider that is a row and no code). Google, Twitch and Kick keep
bespoke strategies (Google's library; Twitch's Helix profile; Kick's
PKCE S256 + owner-channel fetch); a row with an `oauth` block gets a
generic `<key>-link` strategy registered by `PassportConfig` once the
packs are installed, gated on `<KEY>_CLIENT_ID` / `_SECRET` /
`_CALLBACK_URL` — link only (no generic site is a way to sign in), at
`/auth/<key>/link[/callback]`.

**YouTube is its own link** — the `youtube.readonly` step-up on the
account's own Google sign-in (`/auth/google/youtube`) writes a
`provider: youtube` link keyed by the channel it authorizes, holding the
offline refresh token; `youtube:<channel>` standing holders resolve like
every other.

An authenticated user can **link** more outside accounts and **unlink**
any — but never the last one that signs in (a `login` link). ⚠ **A
re-sign-in never narrows a grant**: `AccountLink.takeGrant` keeps the
stored tokens when the new ones carry fewer scopes, so a streamer's
plain Twitch sign-in (identity scope only) does not cost the chat and
follower scopes a re-consent granted. `/auth/status` carries the
signed-in account's own links (`links: [{ provider, handle }]`) — the
account page lists them as one list (client-shell.md).

**`Avatar`** is what walks around the world. Composes
`HasInteractiveMixin` so it can carry zero, one, or many connected
`Interactive`s. `user` and `playerId` are runtime-only pointers
stamped from the clone context (`Avatar.ts § onCreate`); the
public surface is `getUser()` / `getPlayerId()`.

**`Interactive`** is a connection. Holds `socketId`, `sessionId`, the
authenticated `User`, and a `holder: HasInteractive & Stuff` that
points at whoever currently owns the connection — `Login` during
entry, `Avatar` during play. The contract is methods-only:
`getSocketId()` / `getSessionId()` / `getUser()` / `getUserId()` /
`getHolder()` / `setHolder()` (`Interactive.ts`). Routing goes
through `ConnectionApi`; nothing dispatches on the holder field
directly.

**`Login`** is a one-shot orchestrator. Composes `HasInteractiveMixin`
too, so the handoff from Login → Avatar uses the same
`interactive.transferTo` mechanism that any future re-handoff would.
Lives only as long as `enter()` takes; `StuffApi.destruct(this)` is
the last line of its body (`Login.ts § enter`).

There is no `Player` class. The id is "still called `playerId`" — see
[state-model.md § No Player class](./state-model.md#no-player-class).

## Login Flow at a Glance

```
HTTP /auth/{google,twitch}
       │
       ▼
Provider OAuth ──▶ /auth/{provider}/callback
                          │
                          ▼
              Backend.handleProviderAuth(provider, …)
                          │   (runRoot frame)
                          ▼
              Application.findOrCreateUserFromProvider(provider, …)
                  ├─ AccountLink.of(provider, externalId)  (account_links)
                  └─ known → refresh the link · unknown → a new User + its link
                       └─ a user with an empty roster; no character is
                          minted here (char-gen does it, at `embody
                          confirm`)
                          │
                          ▼
                  Passport serializes { id, authProvider } into session
                          │
                          ▼
                Client redirected to ${CLIENT_URL}/?auth=success
                          │
        ── client opens WebSocket ──
                          ▼
       httpServer 'upgrade' → sessionMiddleware → userId from session
                          │   (401 if missing)
                          ▼
              Backend.handleWebSocketConnect
                          │   (runRoot frame)
                          ▼
              Application.handleUserConnect
                  ├─ User.findById(userId)
                  ├─ ConnectionManager.createInteractive(...)
                  └─ StuffApi.create(() => new Login(interactive))
                          │
                          ▼
                       login.enter()
                  ├─ interactive.transferTo(login)
                  ├─ PlayerApi.loadAvatarsForUser(user)
                  ├─ interactive.transferTo(avatar)
                  ├─ avatar.teleport(startingRoom, { silent: true })
                  ├─ MessageApi.scene(avatar)…session.link
                  ├─ EventApi.emit(Events.PlayerLoggedIn | …Reconnected, …)
                  └─ StuffApi.destruct(this)
```

## Phase 1: HTTP Auth → `User` Creation

`Server.setupMiddleware()` (`Server.ts:59-110`) wires the middleware
stack: CORS with credentials, JSON/URL parsers, cookie parser,
**`express-session` with `SESSION_SECRET`**, then `passport.initialize()`
and `passport.session()`.

The session middleware instance is **stashed onto the Express app
itself** so the WebSocket upgrade handler can run the same instance
later (`Server.ts:109`). One source of session truth.

```typescript
// Server.ts:81-91
const sessionMiddleware = session({
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  store: MongoStore.create({ client, dbName, collectionName: 'sessions', … }),
  cookie: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 24 * 60 * 60 * 1000,    // 24 hours
  },
});
```

⭐ **Sessions survive a reboot** (live-ops ruling 15). The store is
`connect-mongo` over the app's own Mongo connection, writing the
`sessions` collection (`src/schema/sessions.yaml`); a row expires with its
cookie by the schema's TTL index on `expires` (the store's own index is
off). A restarted process reads the same rows, so the client reconnects on
the cookie it already holds — before this, the default in-memory store
died with the process and every reconnect was refused *no userId in
session*. A whole-database reset still drops them (`reset: wipe`).

**At the reboot's zero nothing new connects** ([live-ops.md](./live-ops.md)): until the
process exits, the upgrade is closed before the session is read (as the
booting listener closes it) and a sign-in under `/auth/` of any method
gets the maintenance page.

`PassportConfig` registers, per provider that has credentials in the
env, a **login** strategy and a **link** strategy:

- **Google** — `passport-google-oauth20`, names `'google'` /
  `'google-link'`.
- **Twitch** — a hand-rolled `passport-oauth2` `OAuth2Strategy` pointed
  at Twitch's endpoints (the verify callback does a Helix `/users` fetch
  to build the profile), names `'twitch'` / `'twitch-link'`. Chosen over
  the lightly-maintained `passport-twitch-*` wrappers. The login scope is
  identity-only (`user:read:email`); chat scopes are deferred.

Each strategy is **gated on its provider's `*_CLIENT_ID/SECRET`
presence**, independent of `AUTH_MODE` — CI / e2e run without those vars,
so the strategy is skipped there and the test-auth seam
(`backend/TestHooks.ts` behind `TestAuthRoutes`) handles login.
All four strategies set **`state: true`** — a session-stored nonce on the
OAuth round-trip that protects both login and (critically) account
**linking** against CSRF.
The login verify callbacks hand off to
`Backend.handleProviderAuth(provider, profile, done)`; the link verify
callbacks to `Backend.handleProviderLink(provider, userId, profile,
done)`.

Routes (`AuthRoutes.ts`):

- `GET /auth/{google,twitch}` — kick off login OAuth.
- `GET /auth/{provider}/callback` — Passport runs verify, then
  `AuthRoutes.finishSignIn` redirects to
  `${CLIENT_URL}/?auth=success&via=<provider>` (or `?auth=failure`); `via`
  lets the client remember the method the visitor used. A new person who
  has not answered the age question comes back `?auth=age` instead
  (`finishUnanswered`), with no account made — § The age mark.
- `POST /auth/age` — **authenticated**: `{}` marks an account made before
  the question existed; `{ under: true }` closes it and ends the session.
- `GET /auth/{provider}/link` + `/link/callback` — **authenticated**
  (`AuthMiddleware.requireAuth`) account linking.
- `POST /auth/{provider}/unlink` — **authenticated** unlinking.
- `GET /auth/status` — `{ isAuthenticated, user?, links?, ageAsked? }` (`links`: the asker's own `[{ provider, handle }]`).
- `POST /auth/logout` — `req.logout()` + `req.session.destroy()`.

`Backend.handleProviderAuth` (mirrored by `handleProviderLink` /
`handleProviderUnlink`) wraps the call in a security root frame and
serializes `{ id, authProvider }` into the session:

```typescript
const userId = await ExecutionContextApi.runRoot(
  Backend,
  'findOrCreateUserFromProvider',
  () => app.findOrCreateUserFromProvider(provider, profile)
);
done(null, { id: userId, authProvider: provider });
```

`Application.findOrCreateUserFromProvider(provider, profile)` reads the
provider's profile into the one link shape, then resolves
`AccountLink.of(provider, externalId)`. A link whose account exists is
**refreshed** (names, verified emails, and its grant — never narrowed)
and saved through the Document, so the marshaller encrypts the tokens;
its account is the answer. Otherwise a **new account** is made (a
network ban refuses it first — moderation D7) with an empty roster, and
the link — new, carrying its provider row's `purposes`, or the old one
whose account was gone — is given to it. A provider no `provider`
document names refuses the sign-in. In production, characters are
minted by char-gen's `commit`, never at account creation.

#### ⭐ The age mark, and closing an account (front-page D13–D15, D85, D86)

**No door makes an unmarked account.** `User.over13` is the only thing kept
about a person's age: that they said 13 or older.
`findOrCreateUserFromProvider(…, over13)` signs an existing account in
either way; for a new identity with no answer it returns `null` and
**writes nothing**. The order is therefore *sign in first, then ask only a
new person*: the page asks when the sign-in comes back `age`, and the
sign-in runs again carrying `?over13=1`. Nothing is held between the two —
no profile waits in the session. ⚠ Asked before the sign-in, the page could
only remember by browser, and an account that had answered was asked again
on every new device. An under-13 answer never leaves the browser.

An older, unmarked account is refused by `Login.enter`
(`account-age-unasked`) before the token branch, so no door skips it.

`PlayerApi.closeAccounts(userIds, memo)` closes an account for good:
sessions ended, bodies and what they carry, Compact and group seats,
appointments, titles passed up the tree, balances retired to the reserve (a
new ledger line — none is edited), then its rows and links. ⭐ Its memo and
its one log line say *that* an account closed, never why.

**The popup** (D16): a start route with `popup=1` answers its opener by a
same-origin `postMessage` and closes, so a playing broadcast keeps playing;
a blocked popup is a redirect.

**Linking & unlinking.** `Application.linkProvider(userId, provider,
profile)` resolves the identity's link **before** any write: unlinked
→ a new link to this account (`linked`); already this account's → its
names and grant are refreshed, never narrowed (`already-linked` — the
re-consent path); another account's → **refused**, nothing written
(`collision` — no merge). `Application.unlinkProvider(userId, provider)`
**deletes the link** (its tokens and profile data with it), refuses
removing the account's last **sign-in** link (`only-provider`), and
no-ops when not linked. Both are data-integrity operations on the
persistence layer, not the route handler.

**Token refresh.** `AccountLink.applyRefreshedToken(...)` is the
refresh's write-back target: it writes **only the grant's own fields**,
keyed on `(provider, externalId)` — never the whole row from a possibly
stale read — re-encrypting the rotated tokens through the marshaller.

⚠⚠ **`createDefaultAvatarTemplate` does not exist.** This paragraph
described it as the live signup path until 2026-10-01 and it is gone
from the code entirely — as is `SeederManager`, and as is the whole
scheme of **forking a per-player template row**. Nothing mints a
character at auth time: a new user arrives with an empty roster and
char-gen mints the body at `embody confirm`.

A played body is cloned from the single authored row
`/platform/agent/PrimaryAvatar` (`PrimaryAvatar.ROW_TEMPLATE_PATH`),
with the per-player identity supplied as `asIdentityPath` and the state
living in `holder_snapshots` through the persistence spine. ⭐ **No row
is ever written per player**, so `/platform/agent/Avatar/` holds no rows
at all — it is purely the identity namespace. The row sat at
`/platform/agent/Avatar/seed` (a reserved fake playerId) long after the
scheme that needed it was deleted.

Passport serializes `{ id: userId }` into the session
(`PassportConfig.ts § serializeUser`). At this point the persistent state is
done: `users` and `account_links` written.
**No runtime objects exist yet.**

## Phase 2: WebSocket Upgrade

`Server.start()` passes the saved `sessionMiddleware` into
`WebSocketService.initialize`.
`WebSocketService` attaches its own handler to the HTTP server's
`upgrade` event:

```typescript
// WebSocketService.ts:51-56
httpServer.on('upgrade', (request, socket, head) => {
  sessionMiddleware(request as any, {} as any, () => {
    this.handleUpgrade(request, socket, head);
  });
});
```

The session middleware runs against the upgrade request **before**
`handleUpgrade` decides whether to accept. `handleUpgrade` reads
`req.session.passport.user.id`; if absent, writes `401` and destroys
the socket. Otherwise, it calls `wss.handleUpgrade` and on success
delegates to `Backend.handleWebSocketConnect(ws, userId, sessionId)`.

**Token principals short-circuit.** Before the session check,
`handleUpgrade` looks for a `?broadcast=<token>` or `?control=<token>`
query param (OBS browser sources can't set WS headers). The token is
hashed and its record read at `/platform/stream-tokens/<sha256>`; a
match with the right scope is accepted as the per-streamer principal
`broadcast:<playerId>` (the read-only `BroadcastFeed`, a pure push
target with **no `Interactive`**) or `control:<playerId>` (pblive's
Stream Deck, whose only accepted message is one `rodney` command run as
the streamer). There is no env door (`BROADCAST_TOKEN` retired with
stream arrival; boot warns if it is still set). A bad,
revoked or wrong-scope token is a 401 — never a fallback to a shared
feed. See [livestream.md § Tokens and the two doors](./livestream.md).

⭐ **A personal access token signs in as its character** (the MCP build,
D6–D7). Before the session check, `handleUpgrade` reads an
`Authorization: Bearer <secret>` header. Any valid token
(`AccessTokenApi.admit`: known, not revoked, not expired, the account not
banned) is accepted; anything else is a 401 — never a fall-through to the
cookie. The token is fixed on the `Interactive` when it is built
(`ConnectOptions.grant`; there is no setter), and `Login.enter` goes
**straight to the token's character** with no roster: an absent body is stood
up and the room sees it arrive, a body a browser already plays gains a second
connection. On that connection:

- only `command`, `prompt-response`, `prompt-cancel` and `ping` are taken;
  any other message is refused *takes commands only*;
- `handleCommand` admits every command again (`AccessTokenApi.readmit`: the
  `run` scope, revoked, expired), holds it to the token's extent by where
  the body **stands** (`Stuff.standsWithin`), and runs it under a root
  **marked** with the token; a refusal is said to that connection only;
- a command sent before the body's `session.link` welcome finds no connection
  and is dropped, so a program waits for that frame.

See [access-tokens.md](./access-tokens.md).

The `WebSocketServer` is configured with `noServer: true` and
`maxPayload: 50MB` (`WebSocketService.ts:44-48`). `ws` does not bind
its own listener; the manual `upgrade` interception is what lets
sessions be checked first.

## Phase 3: `Interactive` and `Login` Bootstrap

`Backend.handleWebSocketConnect` (`Backend.ts:99-134`):

1. Mints `socketId = socket_<timestamp>_<rand>`.
2. Stores the raw `WebSocket` in `socketsBySocketId`.
3. Wires `message`/`close`/`error` handlers.
4. Plants the network → Application root frame and calls
   `Application.handleUserConnect(userId, sessionId, socketId)`.

```typescript
ExecutionContextApi.runRoot(Backend, 'handleUserConnect', () =>
  app.handleUserConnect(userId, sessionId, socketId)
);
```

`Application.handleUserConnect`:

1. `User.findById(userId)` — load the persistent record.
2. `ConnectionManager.get().createInteractive(socketId, sessionId, user)` —
   constructs an `Interactive` via `StuffApi.create` and registers it
   in the `interactivesBySocketId` map.
3. `await StuffApi.create(() => new Login(interactive))`.
4. `await login.enter()`.

`Interactive` is created via `StuffApi.create` rather than `clone` —
it's a runtime-only object built from constructor args, not from a
template (closes over `socketId`/`sessionId`/`user` directly).

The `Login` constructor seeds itself with the Interactive:

```typescript
constructor(interactive: Interactive) {
  super();
  this.interactive = interactive;
  // Login multiplexing never actually happens — it's just consistency
  // with the mixin so MixinApi.isHasInteractive(login) works.
  this.addInteractive(interactive);
}
```

The seed is `addInteractive`, NOT `interactive.transferTo`. The
Interactive's `holder` is still `null` at this point. The first
proper `transfer` happens inside `enter()` (next phase).

## Phase 4: Avatar Materialization and Handoff

### ⭐ The socket and the session are two mixins (sweep-2 W6a)

`HasInteractiveMixin` is **the socket** — the connection set, the routing
table, delivery (`sendMessage` to every connection; the sensor's
`handleMessage` / `handleEnvelope`, which send a frame to the holder's own
connections as it is), the `prompt` verb, the residency veto, the portrait
and the derived presence status — and anything a human can be behind
composes it (`Login` too, with `SensorMixin` inside it, as the avatar family
has). A played body's `Avatar.handleMessage` replaces the delivery: it also
records the frame, stamps its feeds, and reaches the live body while parked. `PlayerMixin` (`lib/connection/Player.ts`, `Mixins.Player`) is **the
session's life on a played body**: `enter` and its steps, the presence
announcements, `onLinkdead`, the drop and its grace, the sign-out holds and
retirement, `claimForLogin` / `retireIfSessionless`, `lastSeen` and
`leftAtS`, and the trigger that bills a return as a night. It composes on
the `Avatar` family's base just inside `WardrobeMixin`, so all three bodies
carry it, and **never** on `Login`. The periodic save is the body of
record's alone (`PrimaryAvatar`, owner ruling H1); parking stays on the
whole `Avatar` family (the owner, 2026-12-25 — a shade can cross into a
circle).

Below, `Avatar.enter` / `Avatar.onLinkdead` name the member as every body
answers it; the code is `PlayerMixin`'s.

### ⭐ Who is online is one tracked answer (sweep-2 W7)

**Online = the body holding its player's slot, with a live connection.** A
linkdead body is not; a body parked while its player is in a circle is, for as
long as somebody is on the line in there; a guest never is (it has no slot). A
second window counts once. Nothing walks the players to find out: the answer is
kept current by what changes it ([tracked-collections.md](./tracked-collections.md)). It is
given in the order the bodies took their slots (`Avatar.getSlotSince`), so
somebody who drops and comes back keeps their place in `who`, and somebody who
signed out and returned comes last.

| ask | read |
|---|---|
| everybody online · how many | `PlayerApi.connectedAvatars()` · `connectedCount()` |
| is this person online, and on which body | `PlayerApi.connectedAvatarAt(identityPath)` |
| does somebody online go by this name | `PlayerApi.isNameOnline(name)` |
| who is online in this place | `PlayerApi.onlineIn(placeId)` |
| which places have a player in them (the ticks) | `ConnectionApi.occupiedPlaces()` |
| the body holding a player's slot, online or not | `PlayerApi.findAvatarByPlayerId(id)` |

⚠ `Avatar.slotHeld` is the source of truth for the slot: `registerAvatar`
(create, death, return) refuses a taken one, and only the holder gives it up.

⚠ **A line can drop beneath a body still arriving.** `enter` asks after every
await whether anybody is still on it and ends there, so no arrival is announced
after its own drop and the held window is never cancelled by nobody. The window
then ends the visit as any drop's does. A login whose line went while its body
was being stood up hands it nothing; one that ended with a dropped body in hand
gives it its window back (`retireIfSessionless`).

The entry procedure splits cleanly across two objects:

- **`Login.enter()`** owns connection routing — take ownership of
  the Interactive, resolve which Avatar this user should connect to,
  transfer the Interactive to the Avatar, hand off to
  `avatar.enter()`, destruct.
- **`Avatar.enter(interactive)`** owns the session-start — anything
  that's "playing as this avatar" (location placement, welcome
  scene, look description, autosave, the PlayerLoggedIn event).

The split keeps each side's concerns aligned with the object whose
lifecycle they belong to. Login doesn't need to know what "starting
a session" means; Avatar doesn't need to know how Login picked it.

### `Login.enter()` — verbatim sequence

1. **`interactive.transferTo(this)`** — formal handoff
   to Login. Calls `interactive.setHolder(login)` and fires
   `onConnectionAttached` on Login.

2. **`PlayerApi.loadAvatarsForUser(interactive.getUser())`** — for
   each `playerId` on the user, returns the existing in-memory
   Avatar if one is registered; otherwise clones from the per-user
   template with context `{ user, playerId }` so
   `Avatar.onCreate` can stamp the runtime fields synchronously.

   ```typescript
   avatar = await StuffApi.clone<Avatar>(
     AvatarClass.getTemplatePath(playerId),
     { user, playerId }
   );
   ```

   **`Avatar.onCreate` registers the avatar with `PlayerApi`
   keyed on `playerId`** — that's what makes "second connection
   finds the same avatar" possible.

3. **`if (avatars.length !== 1) throw`** — multi-character is not
   yet supported. See [§ Not Yet Implemented](#not-yet-implemented).

4. **`interactive.transferTo(avatar)`** — moves the
   holder slot from Login to Avatar. Witness hooks fire (see
   [§ Multiplexing](#multiplexing)).

5. **`await avatar.enter(interactive)`** — hand off to Avatar's
   session-start. Login doesn't introspect the result; whatever
   Avatar needs to do is its responsibility.

6. **`StuffApi.destruct(this)`** — Login is gone. The connection
   has been handed off; nothing depends on Login any more.

### `Avatar.enter(interactive)` — session start

1. **Resolve the starting location.** Consults the avatar's live
   container first — set by whoever minted it (enroll's spawn, the
   seed's `startLocation`) or by `Avatar.restore()` re-hydrating saved
   state. Only when the avatar has no container does the fallback
   fire:
   `StuffApi.singleton(DEFAULT_STARTING_LOCATION_PATH)` and a
   silent `avatar.teleport(loc, { silent: true })`. Per-Avatar
   persist-back makes this branch the rarer path; the common case
   across restarts is `avatar.getContainer()` already pointing at
   the saved location.

2. **`avatar.startAutoSave()`** installs the periodic persist-back
   timer (see [§ Auto-save lifecycle](#auto-save-lifecycle)).

3. **Welcome scene** at topic `session.link`,
   audience `toSelf`, body `"Welcome back, <fullName>!"`, with a
   **payload** the client needs for bootstrap:

   ```typescript
   .payload({
     userId: interactive.getUserId(),
     socketId: interactive.getSocketId(),
     sessionId: interactive.getSessionId(),
     player: {
       _id: avatar.getPlayerId(),
       honorific: avatar.getHonorific(),
       name: avatar.getName(),
       surname: avatar.getSurname(),
       nameSuffix: avatar.getNameSuffix(),
       alternateNames: avatar.getAlternateNames(),
       pronouns: avatar.getPronouns(),
     },
   })
   ```

4. **`this.autoLookOnArrival()`** — delegates to `MobileMixin`'s
   existing auto-look path: forces the `look` verb (with focus
   reset), same code that fires after a traversal. Avoids
   reimplementing the look output in Avatar.

5. **`EventApi.emit(Events.PlayerLoggedIn | Events.PlayerReconnected,
   { playerId, userId })`** — engine event for any observer (audit,
   achievements, the social presence relay). A first-ever `enter()` for
   this instance is a fresh login (`PlayerLoggedIn`); a second `enter()`
   (a connection returning to a body that lingered linkdead) is a
   reconnect (`PlayerReconnected`), discriminated by a transient
   `sessionActive` flag that survives the linkdead window. (Separately,
   `Application.handleUserConnect` captures the connection's country of
   origin via `interactive.recordOrigin` when the Interactive is created
   — see [social-graph.md](./social-graph.md) § Country of origin.)

After `Avatar.enter()` returns, the user is in-world.
`interactive.getHolder() === avatar`; Login is destructed and
unregistered.

## Multiplexing

> Multiplexing was an explicit MUST-NOT-regress requirement
> (`state-model.md:243-249`). It works as follows.

`HasInteractiveMixin` (`HasInteractive.ts`) gives any composing
class:

```typescript
protected interactives: Set<Interactive>   // host-internal storage
addInteractive(i)                          // primitive
removeInteractive(i)                       // primitive
clearInteractives()                        // bulk drop (destruct-time)
getInteractives(): ReadonlySet<...>        // safe read
isConnected() / isLinkdead()               // count-based predicates

// Persisted client UI state — see "Client state" below.
_clientState: Record<string, unknown>      // persistent field
getClientState<T>(key)                     // stored value, else schema default
setClientState(key, value)                 // schema-validated write; ≤ 64 K characters, ≤ 32 levels
snapshotClientState(): Record<...>         // dense snapshot for welcome payload
```

External code does NOT call `addInteractive`/`removeInteractive`
directly; `interactive.transferTo` and `interactive.detach` are
the only sanctioned mutators (`connection.ts:80-150`).

### A second connection for the same user

`PlayerApi.loadAvatarsForUser` checks the registry first
(`PlayerApi.ts:102`). If the Avatar is already registered (because
a previous connection cloned it), the new Login receives the
**existing** Avatar object. `newInteractive.transferTo(
existingAvatar)` then adds the new connection to the same Set.

The Avatar now has two Interactives. `Avatar.handleMessage` iterates
the whole Set:

```typescript
protected override handleMessage(frame: MessageFrame): void {
  const app = Avatar.getApplicationInstance();
  for (const interactive of this.interactives) {
    app.sendMessageToInteractive(interactive, frame);
  }
}
```

Every message the avatar perceives is sent to **every** connected
client. Multiplexed sessions share a single in-world identity but
each get their own outbound stream.

### Witness Hooks

`interactive.transferTo` fires per-connection AND presence-transition
hooks (`connection.ts § transfer`):

| Hook | When | Why |
|---|---|---|
| `onConnectionAttached(conn)` | every transfer | per-device events |
| `onConnectionDetached()` | every detach | per-device events |
| `onLinkdead()` | count crosses 1 → 0 | last connection dropped |
| `onLinkRestored()` | count crosses 0 → 1 | first connection back |

All four are **optional**. `Avatar` overrides `onLinkdead` to emit a
global presence event, split by intent: `Events.PlayerLoggedOut` for a
**deliberate** leave (sign-out / switch-character — the client closed
with `INTENTIONAL_LEAVE_CLOSE_CODE` 4000, which
`Application.handleUserDisconnect` recorded via `Avatar.setLeaveIntent`),
else `Events.PlayerDisconnected` for an **involuntary** linkdead drop
(the body lingers; the next `enter()` is a reconnect). Per-device hooks
aren't currently used.

[Metabolism](./metabolism.md) is a **read-only** consumer of presence and
adds **no connection-layer work**: its lazy reconcile checks
`isHasInteractive(self) && isLinkdead()` to freeze the in-session
metabolic clock (a linkdead body lingers in-world but doesn't tick), and
logout state rides the `Avatar` save/restore. ⭐ At the return the away
time is billed as **a night** (at most 8 game hours asleep where the body
lies, then basal food and water to a floor — `Avatar.wakeFromAbsence`,
[sleep.md](./sleep.md)); the old far-past guard is retired for a player's
body.

### Client state — three mixins, and the line between them

⭐⭐ **The tower**, outermost first:

```
SaxonbergClientMixin  →  ClientStateMixin  →  HasInteractiveMixin
  our client's words       the mechanism        a human is here
```

The dependency arrow only ever points right, and each answers a
different question. Narrow on the one you actually need:
`MixinApi.isSaxonbergClient` to read a `cockpit.*` key,
`isClientState` to push a key you do not own, `isHasInteractive` only
to ask *is anyone connected?*

- **`HasInteractiveMixin`** (`lib/connection/HasInteractive.ts`) — the
  connection set and nothing else: `getInteractives`, the witness
  hooks, the residency veto, `presenceStatus`, `getPortraitUrl`. **No
  UI vocabulary at all.**
- **`ClientStateMixin`** (`lib/connection/ClientState.ts`) — the
  mechanism, and ⭐ **zero keys**: the two stores,
  `get`/`set`/`snapshot`/`push`, the fork slice, the backend→mudlib
  push DI seam. Requires `HasInteractive` because the push iterates
  the connection set.
- **`SaxonbergClientMixin`** (`lib/connection/SaxonbergClient.ts`) —
  our client's vocabulary: the fifteen `console.*` / `cards.*` /
  `style.overlay` / `cockpit.*` keys, the nine cockpit methods,
  `refreshDisplays`, `openArrangement`, and the `cockpit` verb tree.

**Storage.** `_clientState` (Hydrator-saved) and
`_transientClientState` (in-memory, reset on a fresh login), both on
`ClientStateMixin`. Keys are dotted strings; values are JSON-shape per
the schema.

**Schema.** ⭐ A **chain walk**, not a flat array. Any mixin on the
host's chain may declare `static clientStateSchema` and every
declaration is unioned, nearest winning on a duplicate key; the result
is memoized per constructor. `ClientStateMixin` declares **nothing**,
which is what makes the vocabulary separable from the mechanism.

⚠ `getClientState` **throws** on a key no entry declares — it is not a
soft read. So a host that does not compose our client mixin genuinely
has no `cockpit.mode`, and a reader that assumes otherwise crashes at
the command bus rather than quietly defaulting. That is deliberate;
`HasInteractive.schema.test.ts` pins the key set by name.

**Methods.** `getClientState<T>(key)` returns the stored value or
the schema default; `setClientState(key, value)` validates +
writes; `snapshotClientState()` returns a dense map (every
declared key with its stored-or-default value);
`pushClientStateUpdate(key, value)` pushes the authoritative
value to every connected Interactive.

**Wire surface.** Three flows:

- **Server → client at session-establish.**
  `ConnectionEstablishedPayload.clientState` carries
  `avatar.snapshotClientState()` in the welcome scene.
- **Client → server on UI mutation.**
  `{ type: 'client-state-write', payload: { key, value } }` —
  generic inbound message. The handler calls
  `avatar.setClientState(key, value)` (schema check happens
  there) then `avatar.save()`.
- **Server → client on server-initiated mutation.**
  `{ type: 'client-state subscription change', payload: { key, value } }` —
  outbound push parallel to `client-state-write`. Server code
  that mutates a key out-of-band (the `cockpit` verb is the v1
  caller) calls `host.pushClientStateUpdate(key, value)` so the
  client re-renders without waiting on the next reconnect
  snapshot. The implementation is strategy-injected
  (`setClientStateUpdatePush` in `HasInteractive.ts`) to break
  the `Application → Avatar/Login → HasInteractive → Application`
  load-time cycle that direct import would create.

One generic wire trio covers every feature. Adding a new key =
append one schema entry. No feature-specific wire messages, no
per-feature persistence shim.

**Contrast with adjacent stores.**

| Substrate | Purpose | Where composed |
|---|---|---|
| `EnvironmentMixin` (settings) | Player-tunable knobs via the `settings` shell command | Avatar + a few others |
| `PropertiedMixin` | Universal per-Stuff key/value bag | Every Stuff in the world |
| `HasInteractiveMixin._clientState` | UI state the server holds on behalf of a client | Only where a client attaches |

See [shell-environment.md](./shell-environment.md) for settings;
[properties.md](./properties.md) for PropertiedMixin.

The transition fire-once-per-edge semantics matter: a user with two
devices who closes one tab does NOT trigger `onLinkdead`. Only the
last close does.

### ⭐⭐ What a second client implements

> **A second client implements the connection set and the
> client-state mechanism — the `Interactive` frames and the
> `client-state-write` / a change on the client-state subscription / welcome-snapshot
> trio — and nothing about modes, arrangements, cards-per-mode or
> shelves, which are one client's vocabulary declared on one mixin.**

That sentence is the deliverable of the three-way split, and it is
checkable: everything a second client must implement is named above
it, and everything it may ignore is in
`lib/connection/SaxonbergClient.ts`.

What is **protocol** (any client renders it): a pushed card
(`CardApi`, `Interactive.pushCard`), the message frames, the welcome
payload's shape, the client-state key/value channel.

What is **ours** (one client's answer, and replaceable by composing a
different mixin): which cards open in which mode, the mode and
arrangement axes themselves, the console's tabs and routing, the
overlay theme, the shelf, and the `cockpit` verb that edits all of it.

⚠ **It is kernel, not a pack, and that is a conclusion rather than a
convenience.** A capability pack must hold a namespace root, because
class resolution is by longest path prefix — and none of the five axes
takes a client. It is not a thing, a place, a trade, a firm, or
something written down; and `/system/` means *true whether or not
anyone is participating*, which a client is precisely the opposite of.
Making it a pack needs a sixth axis (*how the world is seen*) plus a
way for the platform's own `cockpit.yaml` and its six controllers to
move out of the platform pack. That is a namespace design, not a
refactor.

### Inbound from a multiplexed session

A multiplexed pair is symmetric for OUTBOUND but asymmetric for
INBOUND: each socket sends commands independently and the dispatcher
treats them as if the same avatar typed both. There is no input
arbitration today. (Two devices typing `attack` simultaneously will
each enqueue a command.)

## Inbound Messages (Client → Game)

```
ws 'message' → Backend.handleWebSocketMessage(socketId, data)
                      │   (runRoot frame)
                      ▼
              Application.processUserMessage(socketId, message)
                      │
                      ▼ switch on message.type
              ┌───────┼───────┐
            echo    ping    command
              │       │       │
              ▼       ▼       ▼
            echo    pong   handleCommand
                              │
                              ▼
                  giver.executeCommand(text, ctx)
```

`Backend.handleWebSocketMessage` parses JSON and dispatches under
another root frame. Bad JSON sends back an `error` frame.

### ⭐ Two inbound lanes per socket

A client's messages are **serialized per socket**, so a connection's
commands process in arrival order, never interleaved. ⛔ **Never per
account** (#352): money-sweep D2 keyed the lane by user id for a while,
and a command parked on a socket that died (a prompt nobody answers, a
restart's reconnect) then held the account's lane, so every new socket of
that account waited forever. Money does not rely on this order —
the ledger orders its own postings per currency
([banking.md](./banking.md)). Lanes are `SerialQueue`s, which forget a
key as soon as its last message settles, so a closed socket leaves
nothing to clear. (Without this,
two rapid commands that clone the same controller template would trip
`StuffApi.clone`'s in-flight cycle guard — see
[char-gen.md](./char-gen.md).) `Application.processUserMessage` is
`async` and awaits its handler, so a lane spans the full dispatch.

⚠ That is exactly why there are **two** lanes. A command that raises a
prompt does not settle until the prompt is answered, so putting the
ANSWER in the same lane deadlocks the socket: `prompt-response` waits
for the command, which waits for `prompt-response`. Every interactive
prompt raised from inside a command dispatch was unanswerable — a
well-formed frame, no error, nothing logged, and a prompt that hung
forever.

`prompt-response` and `prompt-cancel` therefore ride a **second lane**.
They are replies addressed by `promptId` rather than by position — an
interrupt, which is what a prompt is — so they keep order against each
other while never waiting on a command. Bypassing sequencing
altogether would have fixed the deadlock too, and would have let a
reply interleave with an unrelated queued command; a second lane costs
one queue and gives that up for nothing.

⭐ **The entry is the socket's first turn** (#131). `Backend` holds the
ordered lane on `handleUserConnect`, so a line sent the moment the socket
opens waits for whoever will answer it and then runs. Before this a guest's
or a token connection's first line met no holder, or a login screen on its
way out, and was lost; `play` was always a turn of its own.

**Who owns what:** `ConnectionApi.sequenceInbound` decides *which lane*
(module-scope state in `ConnectionLogic`, the `PromptLogic` registry
precedent, so an in-flight ordering guarantee survives the singleton's
dest/recreate). `Backend` supplies *what frame it runs in* — the root
frame and the socket's circle scope. That split is not taste:
`ExecutionContextApi`'s frame mutators are gated to boundary files
(`backend/**`, `mud/api/**`, security, `CommandGiver`), a logic
singleton is not a boundary, and an inbound turn genuinely begins at
the transport.

> ⚠ The `--async` interaction, because it is not obvious. The async
> detach happens at `_executeOne`, *after* everything accept-time — so
> a prompt raised in a controller BODY under `async: true` was never in
> a lane and always worked, while an **accept-time** prompt (the
> `confirm-prompt` phase, MQL disambiguation) sat in the lane and
> deadlocked regardless of mode. `--async` was an accidental workaround
> for half the bug. A verb carrying `async: true` because "prompts
> hang" should be re-examined on its own merits.

`Application.processUserMessage` looks up the Interactive by
socketId, then switches on `message.type`:

- `echo` — round-trip the payload (debug).
- `ping` — reply `pong` with timestamp.
- `command` — routed to `handleCommand` (`backend/inbound/command.ts`).

`handleCommand` requires `interactive.getHolder()` to be a
`CommandGiver` — checked by capability via `MixinApi.isCommandGiver`,
never `instanceof` — and anything else gets a `No active character`
error. **Both `Avatar` (in-world) and `Login` (pre-world char-gen /
roster) are `CommandGiver`s**, so the same path serves both; the
char-gen `embody`/`play` verbs ride this exact pipeline (see
[char-gen.md](./char-gen.md)). The placeless guard (holder has no
container) is **Avatar-only** — a `Login` is intentionally locationless
and still dispatches. The handler builds the `CommandContext` and calls
`giver.executeCommand(text, ...)` (`giver` being whichever
`CommandGiver` holds the connection). The result is discarded — prose
is fired via `Scene` inside the controller; success/failure reaches the
client via the dispatch-response envelope (see
[command-routing.md](./command-routing.md)).

## Outbound Messages (Game → Client)

The full pipeline (Scene composer, audience routing, MML, sensors)
lives in [messaging.md](./messaging.md). The connection-relevant
boundary:

```
MessageApi.scene(actor)…send()
              │
              ▼
recipient.onMessage(frame)         (SensorMixin chokepoint)
              │
              ▼
recipient.handleMessage(frame)     (after filterMessage)
              │
              ▼ (Avatar override)
for (const i of this.interactives):
    i.sendMessage(frame)
              │
              ▼
Application.sendMessageToInteractive(i, frame)
              │
              ▼
Backend.sendMessageToSocket(socketId, frame)
              │
              ▼
ws.send(JSON.stringify(frame))     (only if ws.readyState === OPEN)
```

`interactive.sendMessage` / `sendEnvelope` are the mudlib's **only**
way onto the wire; they forward through `ConnectionLogic` to
`Application`, which owns the Backend reference and stamps the
per-Interactive `frameId`. A `Stuff` never holds an `Application`
reference — under [the import boundary](../architecture.md) a mudlib
module may not import `backend/` at all, so the connection subsystem
owning the socket *and* the send is what makes the layering hold.
Avatar's override at `handleMessage` is what implements multiplexing.
`Backend.sendMessageToSocket` is the final network call; logs and
skips if the socket is missing or closed.

## Disconnect

WebSocket close is the canonical disconnect. The browser navigating
away, the user closing the tab, network failure, and explicit client
close all converge on `ws.on('close', code)`. The **close code**
distinguishes a deliberate leave from an involuntary drop: the client's
`disconnect()` (sign-out / leave-world) closes with
`INTENTIONAL_LEAVE_CLOSE_CODE` (4000); a tab-close / network failure
carries a normal/abnormal code. `handleWebSocketClose` reads it and
passes `intentional` down, so the presence layer can fire `loggedOut`
(deliberate) vs `disconnected` (linkdead) — see the hooks table above.

```
ws 'close' (code) → Backend.handleWebSocketClose(socketId, code)
                       │
                       ├─ socketsBySocketId.delete(socketId)
                       │   (runRoot frame; intentional = code === 4000)
                       ▼
              Application.handleUserDisconnect(socketId, intentional)
                       │  └─ if intentional: holder.setLeaveIntent(true)
                       │
                       ├─ interactive.teardownSubstrateState()
                       │     (cancel MQL + forum subs, reaction
                       │      streams, reject pending prompts) ← before remove
                       ▼
              ConnectionManager.removeInteractive(socketId)
                       │
                       ├─ StuffApi.destruct(interactive)
                       │     │
                       │     ├─ interactive.onDestruct()
                       │     │     └─ this.detach()
                       │     │            ├─ avatar.removeInteractive(this)
                       │     │            ├─ interactive.holder = null
                       │     │            ├─ avatar.onConnectionDetached?()
                       │     │            └─ avatar.onLinkdead?()  ← if last
                       │     ├─ shadow detach
                       │     └─ destroy() → unregister
                       │
                       └─ interactivesBySocketId.delete(socketId)
```

⭐ **The leave rule for a token connection** (the MCP build, D7): its close
is **always a deliberate leave**, whatever the close code. Nothing waits for
a program to come back, so a killed MCP program does not leave a linkdead
body standing. If a browser still holds the same body, the body stays.
Revoking a token, or ending the account's sessions, closes its token
connections (`ConnectionApi.endTokenSessions`), and the character leaves if
that was its last connection.

### Per-Interactive substrate teardown

Before the Interactive is removed, `handleUserDisconnect` calls
`interactive.teardownSubstrateState()`. The per-Interactive teardown
list — cancel live subscriptions (MQL **and** forum), cancel reaction
streams, reject pending prompts (`'host-disconnected'`) — **lives on
`Interactive` itself**, not enumerated at the network boundary.
Application just triggers it. It runs *before* `removeInteractive` so
any final substrate-side delivery still has a live Interactive to
address (and a controller's prompt-catch block can react while the
Interactive is still around). Each subsystem exposes its own
`cancelAllForInteractive(this)` (`SubscriptionApi`, `ForumsApi`,
its own reaction/prompt teardown; adding a new per-Interactive
substrate means appending one call in `teardownSubstrateState`, not
touching Application.

### What survives the disconnect

The Interactive is destructed and gone. What happens to the Avatar depends on
how the LAST connection closed. Each close writes its own code onto the holder
(`setLeaveIntent(intentional)`), so one tab signing out and another dropping
later is a drop, and closing one of several tabs does nothing to the body.

⭐⭐ **A drop lingers; a sign-out leaves (owner, 2026-11-07).**

| the last connection | the body |
|---|---|
| **dropped** (a tab closed, a network failure) | stays where it stands, linkdead, registered with `PlayerApi`, and still receives frames for the record layer, **for `connection.dropGraceMs`** (two real hours — the length of a livestream; sleep D13). The next socket inside the window reconnects to this instance; `PlayerReconnected`. When the window ends with the body still linkdead, the drop becomes a sign-out (`PlayerLoggedOut`, then the row below), billed as a night from the moment of the drop. |
| **signed out** (close code 4000: sign out, switch character) | is saved and then destructed. A return is a fresh login that materializes it from the record; `PlayerLoggedIn`. |

`Avatar.retireSignedOutBody` holds the order:

- ⚠ **A failed save keeps the body.** It stays standing and tries again every
  `SIGN_OUT_RECHECK_MS`; it is never destructed on an unwritten record.
- **A login racing the save wins.** `loadAvatarsForUser` reuses the live body and
  claims it (`claimForLogin`), and the retirement stands down when its save lands.
  A session flag cannot say this: a login awaits between loading a body and
  entering it, and a save landing in that gap destructed the body it was about to
  hand the socket to (found by the dairy drive's `goTo`). `play` re-loads by player
  id, so a roster drawn before the destruct still lands.
- **Signing out is not an escape, and a command finishes.** While `signOutHold`
  names a reason the body stays and asks again: `acting` (a command still running
  finishes on the body that gave it), `fighting` (bounded by `combat.maxBeats`), `dying` (the
  clock runs regardless), `in-water` (the water holds it, underwater D11),
  `carried` (somebody's arms record no place to come back to), `parked` (it
  keeps its residency veto; `onLinkdead` returns before any of this).
- **What it carried goes with it.** A persistable host's destruct is its
  dormancy (`ContainerMixin.cleanupOnDestruct`): the record holds the contents,
  so they are destructed rather than dropped on the floor. A person it was
  holding steps out. Goods left in rooms stay there, kept or not by the
  room (a good is kept by its container — furnishing.md).
- **What it rode stays.** A mount or a vehicle is not its contents; the slot
  vacates, and the record's placement anchors on the room.
- **A shade goes too.** It persists nothing, so it comes back the way it does
  after a restart: re-minted from the arc at the place it died. See
  [mortality.md](./mortality.md).

### Arriving watching (stream arrival, 2026-11-24)

A visitor who came from a stream keeps watching it into the world. Three
words ride the socket URL, each a closed vocabulary validated on the
`Interactive` and otherwise dropped: `from` — the **door** (`twitch` ·
`youtube` · `kick` · `stream`, `ARRIVAL_DOORS`) — and, for a guest (who
runs no command), `watch=<program>` + `carrier=<twitch|youtube|kick>`
(`arrivalWatching`). A signed-in player says it on the command instead:
`play <id> --watch <program> --<carrier>` at the roster, `embody confirm
--watch <program> --<carrier>` at creation. `Login.readWatching` refuses an
unknown program (`no-such-program`) and a missing or doubled carrier
(`watch-needs-carrier`) **at the roster**, before anyone enters. The
character then **arrives** in watch mode on that program's feed for THIS
visit only — `cockpit.sessionMode`, transient; the stored mode is never
touched — and is told *"Watching <title> on <carrier> — for this visit."*
(`Avatar.enter(…, { watching })`). See [cockpit.md](./cockpit.md).

⭐ **The character-select roster stands nothing up (#303).** A character
who is not resident is described off their RECORD —
`PlayerApi.storedRosterBodyOf(playerId)` reads the name parts, species,
short description, last-seen and captured place in ONE read
(`PersistableApi.storedViewOf`), with no body materialized; a resident body
is described live. Only the pick stands up a body
(`PlayerApi.loadAvatarForUser(user, playerId)` — the chosen one, nothing
else). Both record reads are gated to their one caller (the sign-in screen;
the player logic for the view): a record is nobody else's to read. Before
#303 the roster stood up every character to describe them and retired the
unchosen ones when the screen ended — a restart was a slow roster.

A linkdead body is bounded by the drop window (`connection.dropGraceMs`,
sleep D13): when it ends, the body signs out through the path above, holds
and all. `leftAtS` is the game second a live session last had the body (the
drop's moment, stamped once in `onLinkdead`); the night is billed from it.

⚠ **Who cannot find a signed-out person.** `PlayerApi.find*` and
`findByIdentityPath` answer for bodies in the world, exactly as they did after a
restart: payees and beneficiaries named by name must be here; `score <who>` and
`chronicle` bind only somebody in the world, and refuse in words otherwise (`profile`, which `score` replaced, used to read back your own card); `office`
and the forums name an absent person by the name on their record
(`PlayerApi.storedNameOf`); the CMS session has no avatar until the author plays. A
viewer's memory of the person is kept (`BeliefStore.recall` exempts an Avatar
identity from its liveness check).

⚠ **A retired body must become garbage.** Registered is not the test: a destructed
body held by anything long-lived still costs its whole graph. The event history
ring held every emitting frame, so every signed-out body stayed in memory until a
hundred more emits rolled it off; it now keeps payloads only. A census of the live
heap by class (`Runtime.queryObjects`, destroyed included) is how this was found.

### Avatar.onDestruct

When something destructs an Avatar (a sign-out, a death, test cleanup),
**every layer it is made of tears down, each once** (sweep-2, #265 —
`Avatar.onDestruct` used to stop the chain). Outermost first:
`PrimaryAvatar` cancels the periodic persist-back timer · `Avatar` flushes
the belief working set, forgets a guest's map and unregisters from
`PlayerApi` · `PlayerMixin` detaches every still-connected Interactive, then
cancels the session's timers (the sign-out recheck, the drop's grace) ·
`ContactsMixin` stops listening to the person's groups · `EmployedMixin`
settles a shift still open. It saves nothing (money-sweep D8).

The detach (`interactive.detach`) loop guarantees no Interactive is left
holding `holder = avatar` after the avatar is gone, so the witness pipeline
stays consistent even if a caller didn't drop the connections first. ⚠ That
detach IS a drop — `onLinkdead` runs inside the teardown — so the grace is
cancelled after it, and the shift is asked to settle twice in one tick; the
two asks are one settle (`Employed.leaveShifts`, [employment.md](./employment.md)).

### Auto-save lifecycle

`PrimaryAvatar.startAutoSave()` is invoked when the body of record's
session arms (the first step of `enter`; owner ruling H1 — a shade and a
circle body save nothing and arm no timer). It installs a `ScheduleApi.recurring` timer that
calls `avatar.save()` (which captures through the self-persistence spine —
`PersistableApi.capture` → `holder_snapshots`; see
[persistence.md](./persistence.md#the-self-persistence-spine-persistable)).
Three knobs are set explicitly:

- **Cadence**: resolved from the `world.autosave.interval` setting
  (declared on `Avatar`, default 5 minutes). Per-Avatar overrides
  fall out of the standard `resolveSetting` lookup chain
  (persistent store → schema default). The interval is resolved
  **once** at install time; mid-session changes to the setting do
  not restart the running timer (re-login picks up the new
  cadence). Documented limitation.
- **`propagateAttribution: false`** — the periodic save isn't
  causally a follow-on of the login command; the attribution chain
  is severed so callback frames carry no `causingCommandId`.
- **`mode: 'fixed-delay'`** — drift-tolerant; cadence is "roughly
  every N milliseconds," not a guaranteed wall-clock rate. Prevents
  pile-ups if a save runs long.

`stopAutoSave()` cancels the handle via `ScheduleApi.cancel`. It's
called from `PrimaryAvatar.onDestruct`, before the family's teardown.

**Concurrent saves are acceptable.** The periodic timer, the
save at a drop (`onLinkdead`), and any manual `eval avatar.save()`
can run in parallel; each produces a valid full-state snapshot. The
correctness invariant — synchronous capture before the first await —
lives in `PersistableApi.capture`'s implementation; MongoDB's
`replaceOne` resolves write ordering as last-write-wins.

**Multiplexed-session restore.** `Avatar.restore()` is a
developer/admin operation. v1 does NOT add multi-connection
synchronization; connections that observe field flips during a
restore see inconsistent state. Documented limitation. When the
gameplay surface for restore lands (e.g., a "rewind" verb),
coordination will likely shape into a brief `DurativeActivity` that
blocks input for the duration.

**HMR caveat.** A hot-reload of `Avatar.ts` does NOT re-install the
periodic timer on existing instances (their prototype chains keep
the old class). The captured callback closure still works
(field-name dispatch); but admins reloading Avatar.ts in production
should `destruct /platform/agent/Avatar/<playerId>` to clear stale handles and
let the next reconnect pick up the new class.

## Logout (HTTP)

`POST /auth/logout` (`AuthRoutes.ts:67-84`) calls `req.logout()` then
`req.session.destroy()`. The session cookie is invalidated; any
subsequent attempt to upgrade a WebSocket on it will fail at
`WebSocketService.ts:80` with 401.

**Logout does NOT close existing WebSockets.** The route is
HTTP-only. If the client wants to drop in-flight game sessions on
logout, the client must close the socket. If it doesn't, the socket
stays open until the network or browser closes it; on close, the
disconnect path runs as normal. The session being destroyed doesn't
break the live socket because the socket no longer goes through the
session middleware after upgrade — only re-upgrades do.

There is no broadcast "the user has logged out" frame from the
server. (Disconnect doesn't send one either; the WebSocket close is
the signal.)

## Security Frames at the Network Boundary

Every entry from the network into Application is wrapped in
`ExecutionContextApi.runRoot(Backend, '<method>', () => …)`:

| Site | Backend method | Application method |
|---|---|---|
| WebSocket connect | `handleWebSocketConnect` | `handleUserConnect` |
| WebSocket message | `handleWebSocketMessage` | `processUserMessage` |
| WebSocket close | `handleWebSocketClose` | `handleUserDisconnect` |
| OAuth login callback | `handleProviderAuth` | `findOrCreateUserFromProvider` |
| OAuth link callback | `handleProviderLink` | `linkProvider` |
| Unlink (POST) | `handleProviderUnlink` | `unlinkProvider` |

These root frames give the call-stack a well-defined bottom: when a
mudlib method later checks `ExecutionContext`, it sees `Backend` as
the caller at the network boundary, not `null`. Application itself
is annotated `@CallSecurity(SecurityPolicies.Public)`; the comment
there spells out that the
decorator is forward-compatible declaration of intent — instance
methods on Application aren't proxy-mediated. The runtime gate
lives further down, on the Apis Application calls into.

See [call-security.md](./call-security.md) for the broader policy
taxonomy and how `FrameKind`/`runRoot` plant frames.

## Ending sessions and the door (moderation)

`ConnectionApi.endSessions(userId, notice)` sends the notice to each of the
account's live Interactives and ends them — used by `mod eject --realm` and by an
account ban. A token connection is one of them, and its token is refused at the
door afterwards (`admit` asks `ModerationApi.entryRefusal`). **The door:** `Login.enter` asks
`ModerationApi.entryRefusal(subjectKey, playerId)`; a banned account stays at
the sign-in screen with the notice (what, rule, seat, until, how to contest
it), **no roster is stood up**, `embody` and `play` are refused, and `court
plead`/`court contest` run there — `court` is on Login's allowlist with no
`requiresAvatar` (see [court.md](./court.md)); `conduct` is too, for the bare
read of the code (its `report`, `log` and `mine` carry `requiresAvatar`,
which a Login is not). `Login.enter` also prints the court's owed notices in
this barred branch (`CourtApi.owedNotices`). A sanction still running is printed again at
`Avatar.enter` (`owedNotices()`). Addresses are noted at sign-up and sign-in
from the OAuth callback's `clientIp` (the strategies are
`passReqToCallback`); a sign-up or guest mint from a network-banned address is
refused (`done(null, false)` → `/?auth=failure`). See
[moderation.md](./moderation.md).

## Things This Subsystem MUST NOT Regress

- **Multiplexing.** Multiple Interactives → one Avatar; same
  in-memory instance across reconnects (`PlayerApi.loadAvatarsForUser`
  reuses); messages broadcast to every connected device
  (`Avatar.handleMessage`).
- **Session-validated WebSocket upgrade.** No userId in session →
  401 + destroy. The same `sessionMiddleware` instance is shared
  with HTTP; do not duplicate session config in two places.
- **Login destructs itself.** It exists for the entry procedure
  only. Don't keep references to it past `enter()`. Don't subclass
  it for "kept-alive entry contexts" — that's the Avatar's job.
- **`interactive.transferTo` / `detach` are the only mutators of
  the holder slot.** Calling `interactive.setHolder(...)` directly
  skips witness hooks and the cross-cutting
  `Events.ConnectionAttached` event. Don't call
  `addInteractive`/`removeInteractive` directly from outside the
  Api/mixin layer either — those are primitives the Api orchestrates
  in the right order.
- **Network → Application root frames.** Every entry from Backend
  goes through `ExecutionContextApi.runRoot(Backend, ...)`. Adding a
  fifth entry path (e.g. a REST command endpoint) requires planting
  the same frame.
- **Avatar registration via `onCreate`, not constructor.** The
  context bag (`{ user, playerId }`) reaches the Avatar there, and
  registration must happen after the Stuff is in `objectsById` —
  see [lifecycle.md](./lifecycle.md).
- **Avatar persists across disconnect.** The current behavior
  (Avatar stays registered after the last Interactive drops) is
  load-bearing for reconnection. Eviction must run the same cleanup
  path as explicit `StuffApi.destruct` — see
  [lifecycle.md § Open Design — Idle Eviction](./lifecycle.md#open-design--idle-eviction).

## Not Yet Implemented

- **Character deletion.** No act removes a character from
  `user.playerIds`. The act that adds it must call `CompactLogic`'s lock
  (a Compact character holding a handed-off seat or an open vote is not
  deleted) and relies on `User.compactCharacterId()`'s first-character
  fallback for the next face (front-page-sources D2).

- **Multi-character selection.** `Login.enter` throws if the user
  has zero or more than one playerId. The character
  list / pick-a-character UI is the missing piece. When it lands,
  the `Login` body splits into "load avatars → present picker" then
  "transfer to chosen avatar" — the `interactive.transferTo` machinery
  is already general enough to support it.
- **WebSocket close on logout.** `POST /auth/logout` invalidates the
  session but leaves the WebSocket open. Either the route should
  enumerate the user's live sockets and close them, or the client
  should close before calling logout.
- **Avatar idle eviction.** Avatars stay registered indefinitely
  after the last disconnect. See
  [lifecycle.md § Open Design — Idle Eviction](./lifecycle.md#open-design--idle-eviction).
- **Persist-back of Avatar runtime state.** Avatar mutations are
  in-memory only; the avatar template is read on first clone and
  never written back. See the comment on `Avatar.onDestruct`.
  Tracked under the
  unified-model "persist direction" in
  [state-model.md § Not Yet Implemented](./state-model.md#not-yet-implemented).
- **Distributed / multi-process Interactive tracking.** `ConnectionManager`
  and `Backend` are single-process singletons. There is no shared
  state for cross-instance routing.
- **Disconnect / system frames to the client.** No
  `session.link` or "you have been disconnected" frame is
  sent on close — the client only sees the WebSocket close event.
  No `session.link` variant either; an upgrade attempt on a
  destroyed session just gets 401.
- **Inbound arbitration for multiplexed sessions.** Two devices typing
  simultaneously each enqueue a command. No single-active-input
  policy.

## Cross-References

- [state-model.md](./state-model.md) — `User`/`Avatar` data model,
  no `Player` class, what's persistent vs runtime
- [lifecycle.md](./lifecycle.md) — generic Stuff create/destroy,
  `onCreate`, `onDestruct`, idle eviction (open design)
- [messaging.md](./messaging.md) — Scene composer, Sensor routing,
  audiences, MML rendering (the "inside" of outbound delivery)
- [command-routing.md](./command-routing.md) — command pipeline reached via
  `avatar.executeCommand` from `processUserMessage`
- [call-security.md](./call-security.md) — `ExecutionContextApi.runRoot`,
  `FrameKind`, policy taxonomy
- [persistence.md](./persistence.md) — the `Document` track that
  `User` and `AccountLink` ride on; the
  `EncryptedStringMarshaller` (token fields encrypted at rest) rides the
  `fieldMeta`'s marshaller entries seam there
- [broadcast-patronage-track.md](../tracks/broadcast-patronage-track.md)
  — this multi-provider build is Phase 1 of the go-live track (the
  keystone the Twitch chat relay and capital→stake ledger depend on)

## History

- **The Avatar family (avatar-family build, 2026-10, MR !315;
  `dafc87df0..`).** `HasInteractiveMixin` was 1,168 lines holding six
  concerns and was cut into three — `HasInteractiveMixin` (the
  connection set, 204 lines, **no UI vocabulary**), `ClientStateMixin`
  (the mechanism, **zero keys**) and `SaxonbergClientMixin` (our
  client's words). The `clientStateSchema` became a memoized
  prototype-chain walk; the one back-edge (`snapshotClientState`
  hard-coding `cockpit.*`) became an override calling `super`. ⭐ The
  deliverable is § *What a second client implements*, which the split
  makes a checkable sentence rather than an aspiration.

  `Avatar` became an **abstract family root** (`lib/character/Avatar`)
  over three named bodies — `PrimaryAvatar`, `ShadeAvatar`,
  `SandboxAvatar`. ⚠⚠ `instanceof Avatar` now always means the
  abstract: a site left on the concrete record body silently excludes
  shades and circle bodies, which are the same person.

  ⚠⚠ **`PlayerApi.isAvatarStuff` was keying personhood on a lineage
  PREFIX**, so a dead player was not a person to ~90 call sites — none
  of `wallet`/`chat`/`forum`/`office`/`contacts` carries a
  `requiresEmbodied` gate, so that predicate was the only thing
  deciding. It is `instanceof` now, and `SandboxApi`'s fake lineage
  restamp (invented to get vessels past the same string) is deleted.
  See [antipatterns.md § Keying a PERSON on
  `getTemplatePath()`](../antipatterns.md).

- **Multi-provider auth (auth-providers build, 2026-06).** The
  Google-only spine was generalized to be provider-parameterized and
  Twitch added as a co-equal login provider: `handleAuthenticationSuccess`
  → `handleProviderAuth` (+ `handleProviderLink`/`handleProviderUnlink`),
  `findOrCreateUserFromGoogle` → `findOrCreateUserFromProvider`, `User`
  FKs made optional with an at-least-one invariant, `TwitchProfile`
  (credential-bearing, token fields encrypted via
  `EncryptedStringMarshaller`), account link/unlink routes, and
  `session.authProvider`. Kick shipped later as a **third** co-equal
  provider (`KickProfile`, `kickProfileId?` — see § The Cast), and
  incremental chat-scope reauth (`user:write:chat` via
  `/auth/twitch/reauth`) shipped with the relay build — see
  [streaming.md](./streaming.md). Still deferred: account merge,
  provider-side token revocation, name-refraction, YouTube as a
  linkable/login provider. Seeding slate:
  [auth-providers-slate.md](../slates/platform/auth-providers-slate.md).
  ⭐ **Superseded in shape by account links (standing W6, 2026-12-16):**
  the three profile collections and `User`'s three keys became one
  `account_links` collection over a `provider` catalogue; YouTube became
  its own link; GitLab joined as a row with no code
  ([account-links-slate.md](../slates/platform/account-links-slate.md)).

- **Disconnect teardown moved onto `Interactive` (forums build,
  2026-06).** The per-Interactive substrate teardown (cancel MQL + forum
  subscriptions, reaction streams, reject pending prompts) was lifted off
  `Application.handleUserDisconnect`, where the cancellations were
  enumerated inline, onto a new `Interactive.teardownSubstrateState()`.
  Application now just triggers it (before removing the Interactive). The
  forums build was the trigger — adding forum-subscription teardown to the
  list made the case for one home on the Interactive that each subsystem
  appends to via its own `cancelAllForInteractive`. See
  [forums.md](./forums.md).

## Parked bodies (sandbox)

While a player is inside a sandbox circle their field avatar is
**parked** — it keeps the `PlayerApi` registry slot, holds no sockets,
and the player is wearing a vessel elsewhere. Three consequences land
in this subsystem:

- **`Avatar.isConnected()` follows the live vessel while parked.**
  Sockets live on the vessel, so the inherited "any Interactives?"
  answer is `false`, and every consumer of it — `who`, the `online`
  scope that `dm` resolves against, the presence roster, notify —
  reads that as *offline*. Stepping into your own circle made you
  unreachable to the whole world.
- **The registry slot is guarded by object identity.**
  `PlayerApi.unregisterAvatar` deletes only when the avatar holding the
  slot IS the one being unregistered. A playerId no longer implies a
  unique body: a wire body reports the REAL playerId (the identity
  thread), so deleting by id alone meant every vessel reaped evicted
  its player's actual body from the registry — and the next connection
  then materialized a second one and collided on the persistence spine.
- **Transport writes cross the boundary INBOUND only.** The lifecycle's
  reads are symmetric; its writes (`setHolder`, `add`/`removeInteractive`,
  `onConnectionAttached`/`Detached`, `onLinkdead`, `onLinkRestored`) are
  exempt only when the context is field and the receiver is
  circle-scoped — the engine reaching into a circle, never circle code
  reaching out. These are `@hook`s, so they are structurally
  ungateable, and `Avatar.onLinkdead` has a real body.

See [sandbox.md](./sandbox.md).
- **Sleep build (2026-11-30, MR !756).** A dropped connection is held `connection.dropGraceMs` (two real hours), then signs out from the drop; `Avatar.leftAtS` (an accessor, `clock: false`) anchors the night a return bills. See [sleep.md](./sleep.md).

- 2026-12-12 (eternal-city, #303): the roster reads bodies off their records (`storedRosterBodyOf`) and stands up only the pick (`loadAvatarForUser`); both record reads gated to their caller.
