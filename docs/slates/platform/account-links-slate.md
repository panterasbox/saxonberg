# Account links — one record for every outside account a person links

> **Status: PARTIAL** — designed 2026-12-11 with the owner (*"add patreon, show me the architecture"*, then *"yes to
> both, write the slate"*); ⭐ the core shipped in build/standing (!890): the `account_links` collection replacing the
> three profile collections and `User`'s foreign keys, `provider` documents + `ProviderCatalogue`, generic OAuth
> (GitLab a row with no code), the `login` · `broadcast` · `contribution` purposes, the one list on the account page →
> [connection.md](../../subsystems/connection.md). No migration (accounts are wiped at deploy — the owner, 12-16).
> **Left:** claim proofs · the per-character display · the presence and support purposes (Patreon) · unlink's hashed
> ban ids · `status` (needs-reauth, revoked) · a GitLab sign-in button · § Open
> **Size:** a build

## Why

> *"I wanna have a lot more account linking. I wanna know who these people are everywhere if they let me — facebook,
> x, substack, I dunno whatever. But I dont want a dozen different collections holding account data, we need to
> generalize it all."* — the owner, 2026-12-11

Today each provider is its own collection **and** its own foreign key on `users`: `google_profiles`,
`twitch_profiles`, `kick_profiles` ([connection.md](../../subsystems/connection.md); the schema docs in
`packages/server/src/schema/`). That is the dozen-collections pattern, stopped at three. Facebook and X are also
potential **broadcast** platforms (X live is coming), so a link is not only a login.

## 1. Who — sorted by what the link is FOR **[DECIDED]**

Purpose decides what is stored and which permissions are asked for.

| purpose | what it gives | providers |
|---|---|---|
| **login** | a way to sign in | Google, Twitch, Kick (ship); **Discord, GitLab** at alpha; X, Facebook, Apple later |
| **broadcast** | going live, reading chat | Twitch, YouTube, Kick (ship); **X and Facebook Live** later, maybe TikTok Live |
| **contribution** | who wrote this code | **GitLab** first, GitHub |
| **presence** | "this character is also @so-and-so" | any site — X, Bluesky, Facebook, Instagram, Threads, Reddit, Substack, Mastodon, a personal site |
| **support** | recognizing people who pay | **Patreon** (the owner: *"add patreon"*), Ko-fi later |

**Two ways to prove a link is yours**, one record shape:

- **oauth** — the person signs in at the site and the site vouches. Google, Twitch, Kick, Discord, GitLab, GitHub, X,
  Facebook, Reddit, Bluesky, Patreon.
- **claim** — for sites with no sign-in API (**Substack**, Mastodon, a personal site): the person puts a code we give
  them on their profile or in a post, and we check it is there (Mastodon's verified links, Keybase).

⚠ As known on 2026-12-11 and possibly stale: **X's API is paid** beyond a small free tier, and **Facebook reviews an app**
before granting permissions like live video. Neither blocks a presence link (the claim proof); both matter only for
login or broadcast through those sites.

## 2. One collection — `account_links` **[DECIDED]**

> ✅ **Shipped in build/standing (!890)** — without `proof`, `status` or `display` (each arrives with the feature that
> writes it), and with one grant per link flat on the row rather than a map per purpose → [connection.md](../../subsystems/connection.md).

```
account_links
  userId        → users            the account it belongs to
  provider      "patreon"          a row in the provider catalogue (§ 3)
  externalId    "81234"            the site's stable id; (provider, externalId) unique
  handle, displayName, profileUrl, avatarUrl     refreshed on re-check
  proof         oauth | claim
    claim:      url, code, verifiedAt, lastCheckedAt
  purposes      [login, broadcast, contribution, presence, support]
  grants        per purpose: scopes + tokens — encrypted at rest
  display       per character: shown or not
  status        active | needs-reauth | revoked
```

- It **replaces** `google_profiles`, `twitch_profiles`, `kick_profiles`.
- **The provider foreign keys leave `users`.** Login resolves `(provider, externalId)` → link → account. The rule
  *two accounts may never claim the same identity* becomes the unique index here.
- **Tokens only where a purpose needs one.** A presence link stores a handle and a URL, never a token. Token fields keep
  the field marshaller's encryption; a plaintext token is a bug, as it is today.
- The incremental reauth that ships for Twitch chat scopes (connection.md) generalizes: a purpose that needs more
  scopes asks for them on the same row; `needs-reauth` is the state while it waits.

## 3. Providers are data — a catalogue row each **[DECIDED]**

> ✅ **Shipped in build/standing (!890)** — as `provider` DOCUMENTS at `/platform/providers/<key>`, not Idea rows at
> `/platform/idea/provider/…` as sketched below (P10); purposes are open words.

```yaml
# /platform/idea/provider/patreon
name: Patreon
proofs: [oauth]
oauth: { authorize: …, token: …, userinfo: …, idField: data.id }
purposes:
  login:    false
  support:  { scopes: [identity, identity.memberships] }
  presence: { profileUrl: "https://patreon.com/{handle}" }
```

- **A presence-only site is a row, no code**: the claim proof is generic, and so is standard OAuth with a userinfo
  endpoint.
- **Code only where a site truly differs**: non-standard OAuth, every **broadcast transport** (Twitch, YouTube and Kick
  ship — [streaming.md](../../subsystems/streaming.md); X and Facebook Live would be new), and **support** readers
  (pledges and amounts).

## 4. Purposes are what the rest of the game reads **[DECIDED]**

| purpose | read by |
|---|---|
| login | the auth spine |
| broadcast | streaming — this person's live channels |
| contribution | attribution — a GitLab commit maps to a character ([attribution-slate](attribution-slate.md), [publication-slate](publication-slate.md)) |
| presence | the public card — "also @so-and-so" |
| support | the stream intake → the standing ledger ([standing-ledger.md](../../subsystems/standing-ledger.md)) |

No subsystem keeps account data of its own; each asks for *this account's links with purpose X*.

⭐ **The ledger already fits.** A standing-ledger line is keyed on the giver's **platform identity** (`twitch:<id>`,
`youtube:<channel>`, `kick:<id>`), and *an account answers for the identities it has linked* — `account_links` is that
answer, so linking attaches every held line as it does today.

**Patreon** **[DECIDED — the owner, *"yes"*]**: a pledge feeds the support intake **like any other gift**, keyed
`patreon:<id>`. ⚠ Under today's terms only support given **while the stream is live** mints alpha capital standing;
off-air gifts are recorded as support and earn nothing (standing-ledger.md). A pledge is off-air by nature, so whether
it earns is the **Receiver-General's posted terms** — the ledger records it either way.

## 5. Privacy **[DECIDED — the owner, *"yes"*]**

- **A link belongs to the account and is shown per character, opt-in; the default is shown nowhere.** Somebody with
  two characters must not have them tied together by one handle.
- **Unlinking deletes the tokens and profile data at once.** A banned account's links survive only as **hashed ids on
  its ban row**, as network bans copy addresses ([account_addresses](../../../packages/server/src/schema/account_addresses.yaml)),
  so the same identity cannot sign up again.
- **No seat holder ever sees another account's private links.**
- The privacy policy ([privacy-policy.md](../../policies/privacy-policy.md)) gains a section: what is stored for each
  purpose, and how to remove it.

## 6. The move

> ⛔ **Dropped (owner, 2026-12-16)** — no migration: `users` and the profile collections are `reset: wipe`, and
> deployment.md forbids migration code; the deploy drops the old collections.

Accounts are not wiped nightly, so this is the rare case that earns a **one-time migration**: three profile
collections into `account_links`, the foreign keys off `users`, the schema docs and `Collections` regenerated
(`pnpm gen:schema`), the sandbox's REFUSE for identity records carried to the new collection.

## Open

1. **Account merge** (from auth-providers-slate) — two accounts that turn out to be one person; links make it
   detectable, the merge itself is undesigned.
2. **Provider-side revocation** — telling the site we no longer hold its token on unlink.
3. **Re-checking claims** — how often a claim proof is re-verified, and what a failed check does (I'd mark it
   unverified, not delete it).
4. **Ban evasion** — whether hashed link ids should also refuse a new link of a banned identity to an existing account.

## Related

- [auth-providers-slate](auth-providers-slate.md) — what shipped; its residue moves here.
- [connection.md](../../subsystems/connection.md) — the auth spine, the Cast, reauth.
- [streaming.md](../../subsystems/streaming.md) — the broadcast transports.
- [standing-ledger.md](../../subsystems/standing-ledger.md) — identities, gifts, the support intake.
- [privacy-policy.md](../../policies/privacy-policy.md).
