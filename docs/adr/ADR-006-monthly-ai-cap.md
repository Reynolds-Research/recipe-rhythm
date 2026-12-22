# ADR-006: Monthly AI spending cap per household

**Status:** Accepted (live once Matt applies the migration on prod)
**Date:** 2026-12-22
**Deciders:** Matt (El Presidente)
**Related:** ADR-004 (AI answer caches), PRD-008 (households), PRD-001 P1.6 (per-minute limits)

## Context

Friends will get access. Every AI feature runs on Matt's Anthropic key, sign-up is open, and the only
limit was per minute (20 recipe reads, 60 other calls), so one account could spend without end. The goal
is not profit; it is not losing money.

## Decision

- **$2 a month per household.** Everyone in a household shares it.
- **$20 a month for all households together**, so many new households can't add up to a big bill.
- **Matt and Sara's household is exempt from both** and doesn't use up the $20. Its spending is still recorded.
- **No guest list.** Matt wants to see whether people share the app.
- **At a limit only the AI pauses.** Saving, planning and browsing carry on. The app says when it's back.
- **Months are UTC**, like Anthropic's bill, so in the US the reset lands the evening before the 1st.

## How it works: a bar tab

1. Before each AI call, the server puts the *most* that call could cost on the household's tab
   (`ai_budget_reserve`). If that doesn't fit under both limits, the call is never made.
2. When the answer comes back, the tab is corrected to the real cost, from the token counts Anthropic
   returns (`ai_budget_settle`).

Reserving first matters because calls arrive together. If the server only looked at past spending, ten calls
in the same second would all see "room left". The database handles reservations one at a time.

"The most" is deliberately generous: every byte of text counts as a token, though it is usually nearer four
bytes a token. So the last few cents of the $2 can be refused, but no wording can cost more than was reserved.

The check wraps the Anthropic client (`api/_lib/aiBudget.js`), not each endpoint's front door, so an answer
from our own cache (ADR-004) still works at the limit, and a recipe read's two AI calls both count.

A refused call answers `429 { error: 'ai_cap_reached', scope: 'household' | 'everyone', resets_on }`.

## When something goes wrong

| What | Result | Why |
|---|---|---|
| Migration not applied | Not capped, logged | The code can deploy before or after the migration |
| No Supabase keys (local dev) | Not capped | Same as the rate limiter |
| Any other database error, or no household | AI call refused | This guards money |
| Anthropic answers with an error | Asked again if it is just busy (twice at most), else taken off the tab | Not billed |
| The connection drops, or the server stops midway | The higher amount stays, and we don't ask again | It may have been billed |

So the tab can run ahead of the real bill, but is not expected to fall behind it.

## Alternatives considered

- **Count calls instead of dollars.** Simpler, but a recipe read costs many times a spelling check.
- **Check past spending at the door.** Simultaneous calls slip past, and cached answers would be blocked.
- **Guest list / invite codes.** Tightest control; Matt chose to leave sharing open.
- **Everyone brings their own API key.** Too technical for these friends.
- **Only Anthropic's own spend limit.** Good backstop, but one heavy user would switch the AI off for everyone, us included.

## Known limits

- One person can open several accounts and get $2 on each. The $20 ceiling bounds it.
- The dollar figures rely on the prices in `MODEL_PRICES`. A test fails if a route uses a model with no price;
  nothing notices if Anthropic changes a price.

## Changing it

- **The limits:** `HOUSEHOLD_CAP_MICROS` and `EVERYONE_CAP_MICROS` in `api/_lib/aiBudget.js` (no migration).
- **Exempt a household:** `INSERT INTO public.ai_cap_exempt (household_id) VALUES ('…');` in the SQL Editor.
- **See this month's spending:**
  ```sql
  SELECT h.name, u.household_id, sum(u.calls) AS calls, round(sum(u.cost_micros) / 1e6, 2) AS dollars
    FROM public.ai_usage u JOIN public.households h ON h.id = u.household_id
   WHERE u.month = date_trunc('month', now() AT TIME ZONE 'UTC')::date
   GROUP BY 1, 2 ORDER BY dollars DESC;
  ```
- **Undo:** `supabase/migrations/rollback_20261222000001.sql`. The app keeps working, uncapped.
