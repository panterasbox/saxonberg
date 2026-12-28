---
title: Keeping time
tags:
- guide
- time
- phone
related:
- guide:phone
- guide:following-a-calendar
- guide:sleep
---
# Keeping time {#keeping-time}

Two clocks run here. The **world's** clock is the one the sun follows, and
its day is much shorter than yours. **Your** clock is the one at your desk.
Each thing on this page goes by one or the other, and says which.

Everyone's phone comes with the **Clock**. It gives you a timer, a stopwatch
and an alarm, and they are yours, not the phone's: they go on running if you
put the phone away, and if you sign out.

## Timers {#timers}

`timer 4m tea` tells you when four minutes have gone by, and what for. These
are your minutes, the ones at your desk. Bare `timer` lists what is running,
and `timer cancel tea` stops it.

With no phone that works you can still try. `timer` has you count in your
head, and you will be out by a bit. Notice more and you'll be out by less. If
something interrupts you, you lose count.

`stopwatch start`, `stopwatch lap` and `stopwatch stop` do what they say, in
your time too.

## Alarms {#alarms}

`alarm 07:00` goes off at seven by the **world's** clock, and `--every day`
makes it every day there. It will wake you. How it does that is up to your
phone, by a setting:

- `settings set phone.alerts aloud`: it rings, and wakes anyone asleep
  nearby as well;
- `settings set phone.alerts vibrate`: you feel it and nobody else knows;
- `settings set phone.alerts silent`: it shows on the screen and nothing
  more, so it won't wake you.

## Reminders {#reminders}

For something at an hour of your own day, use the calendar. `calendar add`
takes a real date and time, and `--remind 30m` tells you half an hour before.
`calendar snooze` has the last reminder come again a little later.

## If you were away {#away}

Nothing is lost. A timer that ran out, an alarm that went by and a reminder
that came due while you were gone are told to you when you are back, once
each.

<help id="command.timer"/>
<help id="command.alarm"/>
