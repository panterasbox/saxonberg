# Moderation

> ⚠ **Under construction** — the moderation go-live build
> ([plan](../plans/moderation-go-live-plan.md)) is landing in waves; this doc is
> completed at its docs wave (W10). What is written here is what has shipped.

Moderation is the realm's enforcement of the conduct code: who may act, on whom,
where, for how long, and the record every act leaves. It is **out of the
fiction** — nothing in the world reads the record.

## The seat

The **High Constable** is a founder-established office (`OFFICE_APPARATUS`); the
founder holds it by default as caretaker. Its organization is the
**Constabulary** (`/compact/constabulary`), whose appointing authority is the
office. Two positions carry a moderation grant (`Position.moderates`): the head
chair `high-constable`, held **ex officio** by whoever holds the office
(`Position.exOfficio` — stated on the row, never inferred), and `constable`,
filled by `house appoint <person> to constable at /compact/constabulary`.

`EmployedMixin.moderationGrants()` reads a person's grants. A grant's **reach**
is the realm when its organization is the one `moderation.realmOrganization`
names, otherwise the extents that organization holds title over.

## The record

`moderation_events` (append-only; see its schema doc) holds every act,
amendment, report, flag, appeal, resolution and node mode. A `Sanction` is an
act folded with its amendments, evaluated against the moderation clock at every
read — nothing is scheduled to lift anything. `account_addresses` holds the raw
addresses a network ban acts on; no Api returns a row.

**Holds and sentences.** A hold ends itself and never outlives
`moderation.holdBackstop` (14d); a sentence — permanent, an account or network
ban, or the judge's act over `moderation.sentenceOver` — is entered only by the
operator as judge (`CompactApi.isFounder`, asked in one place).

## The conduct code

A `conduct-code` document at `/platform/conduct/current`
(`moderation.conductPath`), shipped by the platform pack. Rule numbers are never
reused.

## Value objects

`ModerationNode` (where an expression lands, and the one coverage rule),
`Sanction`, `HostFilter` (the host's slur list: whole tokens, never substrings),
`TokenBucket`.
