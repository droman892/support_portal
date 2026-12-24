# ADR 0002: Offer only what the API allows, and let the API decide

**Status:** Accepted

## Context

ticket_service decides who may change a ticket and which status may follow which. A screen that offers everything and shows an error afterwards wastes people's time. A screen that decides for itself can disagree with the API, and anyone can bypass it.

## Options considered

- **Ask the API which actions are allowed.** The best source, but ticket_service has no such endpoint.
- **Offer everything and show the refusal.** Always correct, and tiresome to use.
- **Repeat the rules here to choose what to show, and still treat the API's answer as final.** Easy to use, but the rules exist in two places.

## Decision

Repeat the rules in one small file, `src/tickets/rules.ts`, and use them only to choose what to show. Every change still goes to the API. A refusal is explained in words, and the ticket is loaded again, because the usual cause is that someone else changed it first.

## Consequences

- If ticket_service changes its rules, this file has to follow. The live tests (`e2e/live/staff.spec.ts`) walk a ticket through its whole life against the real service on every push, which catches most differences.
- An outdated copy can hide a button that should be there, or offer one that is refused. It can never let someone do what they may not.
