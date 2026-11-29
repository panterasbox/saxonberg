# Organization employment — a plain Organization's roster that does nothing

> **Status: OPEN** — logged by the agents pass (agent-taxonomy, MR !695,
> 2026-11-28). Not designed.
> **Left:** whether a plain Organization's roster materializes employment;
> whether an Employment carries every seat a person holds at a house
> **Size:** a wave

## The gap

Only a `Business` roster materializes an `Employment` record
(`EmploymentLogic.tickBusiness` walks Businesses; `scripts/check-identity.ts`
states it as load-bearing). So a plain `Organization` that rosters people —
the Duncan Hall house (Katie), Mayfield Row (Walter), the Gazette (the
Editor) — gives them no record, and a seat's `duties`/`kit` there could never
reach its holder. The agents pass therefore left those three people's work on
their own rows, and `lint:openings` refuses `duties`/`kit`/`coveredBy` on a
plain Organization's seat rather than leave a dead declaration.

Twelve people do work and hold no seat the engine knows (Gus, Katie, Walter,
the Editor, the duelist, the sellsword, the sentry, the blood donor, the
Hesper lookout, the two Waponi smallholders, the Wharfside fisher); their
work stays on their rows by the has-a rule.

## The related shape

`Employment` is keyed by house and carries ONE `positionKey`; three people
hold two or three seats of one house. `Organization.seatsOf` reads the
roster for the rest. Whether a record should carry its seats is the same
question from the other side.

## Questions (not answered here)

- Should an Organization's roster materialize employment, and what would
  that change for an office's holder (governance seats) and its pay?
- Should `Employment` carry every seat a person holds at a house?
