---
title: What others can see
tags:
- guide
- new-here
related:
- guide:you-and-your-character
- guide:keeping-the-peace
---
# What others can see {#privacy}

What other people can learn about you is **yours to decide**, and the answer is the same however they ask — a
command, a script, someone's code. Nobody gets around it by asking a different way, wizards included.

## About you {#about-you}

`privacy` lists what others can see about you and who may see each:

- **history** — your deeds, what `chronicle` and your card show;
- **competence** — what you're good at;
- **standing** — Play, Make and Fund;
- **renown** — how well known you are;
- **status** — whether you're busy or idle.

`privacy <kind> <who>` sets one. `<who>` is `public` (anyone), `contacts` (the people in your contacts), `private`
(only you), or `list:<name>` (the people on one of your contact lists — make one with `contacts`). Your history and
your standing start private; the rest starts as it always was. Status keeps its own two choices: `anyone`, or
`contacts+`.

Your money, your contracts and your transcript are never anyone else's to read, whatever you set.

## Your home {#your-home}

Your home folder (`/home/<you>`) is **yours alone**. Anyone can see that it's there; nobody else can read what's in it
— not other players, not the Prime Minister, not any office.

`title readers <path>` shows who may read a folder and where that comes from. Wherever you hold title — your home, a
business you run, a group you manage — you can change it: `title readers <path> public` opens a folder and everything
in it, `private` closes it again, `--allow <who>` lets one more person or group in, and `--inherit` puts a folder back
to following the one above it. Everything outside a home is public until its holder says otherwise.

## The one exception {#the-exception}

Someone has to make sure a home isn't being used for something illegal. A moderator may **open one home**, for a
limited time, only by saying why on the record (`mod inspect`). When that happens you're told at once — who, why, until
when — the public log shows that a home was opened (never whose), and you can contest it in the
[[guide:the-court|court]]. When it ends, the moderator is shut out again.

Words the host's filter catches, written into your home, are never refused — but they put a note in the moderators'
queue.

See `help privacy`, `help title` and `help mod` for everything they take.
