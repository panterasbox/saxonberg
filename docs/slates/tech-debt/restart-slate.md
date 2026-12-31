# Restarting without anybody leaving

> **Status: PROPOSED 2026-12-31**, from the owner's question *what have we never considered*, starting from *hot reload is
> fragile*. The counts are measured; nothing here has been built or tried.

## 1. What hot reload has been worth

192 merges reached master since 2026-12-01. Sorted by the files each changed, against what live-ops says each file needs:

| | merges |
|---|---|
| nothing the server runs (docs, tests, tools) | 130 |
| content or the client only | 12 |
| **the server's code, and needs a restart** | **44** |
| the server's code, and *might* go live | **6** |

So of 50 merges that changed the game's own code, 44 needed a restart whatever hot reload could do: they touched the core
(39), a dependency (33), the shared types (25), the schema (21) or a pack's manifest (18), and mostly several at once. The 6
are at most 6: live-ops asks three more questions of each, about size, reach and state.

It is good at small mends, which is what it was made for, and nearly every build is not small. Its price is paid all the time:
the rules about module state, the owed reload set, memory never given back, standing objects that keep the old code.

**And the script box takes away its best customer.** An author's script is text handed to an engine. Changing it is handing over new
text. It needs none of this.

## 2. What a restart costs now

The screen says *Rebooting — back in about 4 minutes*. Saving is a small part: a stopping world saves about 150 hosts in 2 to 8
seconds *(the soak's load tests)*. The rest is installing, building and standing the world up. Nobody has timed the parts since
August.

## 3. ⭐ The old trick

Diku MUDs had it in the nineties and called it **copyover**: the program saves, replaces itself with the new one, and hands
over the open connections. Players saw a line of text and went on playing.

- **A doorman.** One small process holds the players' connections and does nothing else, so it hardly ever changes. The game
  stands behind it. When the game restarts the doorman keeps everybody, holds what they type, and says *one moment*.
- **Get ready first.** The new version is fetched, built and loaded while the old one still plays. Only then does the old one save
  and stop, and the new one read the world and open.
- **What the player sees** is a pause and not a goodbye.

How long the pause is decides whether this is worth it. Under about fifteen seconds and restarts stop mattering: any change goes
out whenever it is ready, and *always running, always debugged* no longer leans on reload.

## 4. What is in the way

- **What is in flight is lost** at any restart today: a fight, a long act, half a conversation. They end cleanly and say so
  (`restart`). A pause makes that more noticeable and not less.
- **Memory.** The box has 2 GB and the game is allowed 1. Two at once do not fit; *ready* must mean loaded code and not a second
  world.
- **Only one game may write.** The new one opens nothing until the old one says it has saved.
- **The doorman must be dull.** It knows who is connected and passes their words on. Anything clever in it is one more thing that
  cannot be changed without a goodbye.

## 5. If wanted

1. **Time a restart, part by part**, on a machine like the live one. If the world itself takes minutes to stand up, mend that
   first: the doorman would only be holding people through it. The pre-built game being tried now
   ([test-time-slate](./test-time-slate.md)) is the same saving here.
2. Then the doorman.
3. Hot reload stays for what it does, and grows no further.
