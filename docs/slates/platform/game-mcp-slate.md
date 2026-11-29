# Game MCP slate — the owner's acts, driven by an agent, through the normal gates

> **Status: DESIGNED in shape** — 2026-11-29, out of capital demand ([budget-slate](./budget-slate.md) § *Driving the
> books*). Nothing is built. **Left:** the server · logging in as the owner's own character · the command path ·
> recording an act as the owner's, through an agent
> **Size:** a small build (most of the wire client exists)

## 0. Why **[DECIDED — the owner: *"yes to all"*]**

The owner: *"I'm gonna wanna manage the budget myself through just driving a claude agent through a live browser or
whatever we need to do once we stand up the demo instance. we might want to invest in building an MCP."* At launch the
owner is caretaker of nearly everything — the High Constable, the Post's appointments, every moderator's assessment,
court day, the offering — which makes them the game's busiest operator.

## 1. The shape

- **A small MCP server that logs in as the owner's own character** and runs commands over the game's **real wire** — the
  `packages/wire` test harness already speaks that protocol, so most of it exists ([testing.md](../../testing.md)).
- ⭐ **Every act goes through the normal command path and its gates** — no bypass, no root shortcut; what the owner could
  not do by typing, the agent cannot do.
- **The record shows each act as the owner's, through an agent** — authorship is the labor plane, and the acting
  principal is the owner.
- **Until it exists**, an agent can drive the live client in a browser (the chrome-devtools MCP) — it works, but clicks a
  UI and is brittle.

## 2. Open

1. How the server holds the owner's credential, and where it may run.
2. Which acts, if any, want a confirmation step before the agent runs them (an offering, an assessment, a hold).
