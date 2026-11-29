# Account visibility slate — what anyone may know about the person behind a character

> **Status:** UNBUILT — opened 2026-11-29 by the front-page-sources sweep (MR !686), from the
> owner's thread during that build's requirements.
> **Left:** what account-level data is public, and to whom · how a player hides it, and what hiding
> costs · who may see which characters an account owns · how the Compact character's public face
> relates to the account behind it
> **Size:** a build (design first; touches identity, moderation, governance and the client)

Related: [governance.md § The Compact character](../../subsystems/governance.md),
[identity.md](../../subsystems/identity.md),
[moderation-slate](./moderation-slate.md) (meta identity is resolved realm-wide for moderators; a
sanction binds the account), [separation-of-powers-slate](./separation-of-powers-slate.md) (one
account, one vote), [civics.md](../../subsystems/civics.md).

## The ask **[the owner, 2026-11-28]**

*"in some situations even the government isn't privileged to know what account owns what characters.
that's another conversation we have to have is what is publicly available in terms of account level
data we have. I personally would want to be very open and permissive about what's shown but if people
have a real case to want to hide that information and we don't let them then they'll go around us
which is what I don't want."*

## What is true today (front-page-sources)

- Every account has exactly one **Compact character**, public by being the account's face in the
  Compact: its name, the seat it holds, its avatar image.
- The account's **other characters stay unlinked** to it as far as other players can see: another
  player's view of a non-Compact character never says where the account's Make and Fund are shown,
  and the seat-refusal never names another account's Compact character.
- The **engine** knows every link (it must, for one vote per account and for sanctions); moderators
  see meta identity realm-wide (moderation-slate).
- In-fiction governments choose by play standing and never read accounts.

## Open questions

1. **The default.** Open (the owner's lean: permissive) or closed — and per field: linked platform
   handles, the account's age, its other characters, its standing history.
2. **Hiding, and its cost.** A real way to hide that people will use instead of routing around us
   (alts on separate accounts). Does hiding cost anything in the Compact (a vote is still one per
   account either way)?
3. **Who may see what.** Players, offices, moderators, the operator — and whether an office's need to
   know is written as law (a governance tier), not code.
4. **The Compact character's face.** Is linking it to its platform handle (the founder broadcasts under
   his character's name) a choice the player makes, or a fact the page derives?
