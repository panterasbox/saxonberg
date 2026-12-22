---
title: Groups
tags:
- guide
- social
- paths
related:
- guide:your-home
- guide:privacy
---
# Groups {#groups}

A **group** is a roll of players kept at a path: a study circle, a crew, a
guild's members. Whatever can name a group, names it by that path. A
subject's readers, a door that opens for members, a guild's vote and a job
board kept for members all work this way.

## Who keeps a group {#who-keeps-it}

**Whoever holds the pen at the group's path holds the group.** There's no
owner written on the roll. Make a group in your home and it's yours, because
your home is. A guild's roll belongs to the guild, because its path is
under the guild. Hand over the path and you hand over the group.

The holder can trust a member as an **admin**, who may add and remove
members and do nothing else.

## Making and keeping one {#making-one}

- `group make stargazers` — keeps one at `~/groups/stargazers`. You're its
  first member. Give a full path instead to make one anywhere you hold the
  pen.
- `group add stargazers alice` and `group remove stargazers alice`.
- `group role stargazers alice admin` (or `member`).
- `group show stargazers` — the roster. `group list` — every group you're
  on, with your part in it.
- `group rename` and `group delete` — the holder's alone.

You can name a group by its whole path, or by the shortest end of it that
names just one of yours (`stargazers`, `moderators/members`).

See `help group`.
