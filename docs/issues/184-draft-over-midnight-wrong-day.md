# 184 — A stock figure typed before midnight is saved to the next day

| Type | Severity | Area | Size | Status | Depends on | Reported        |
| ---- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| bug  | P1       | ui   | S    | fixed  | –          | test 2026-12-28 |

**Kickoff:** `Fix issue 184 (docs/issues/184-draft-over-midnight-wrong-day.md) using the fix-issue skill.`

## Problem / request

Admin or a role with `daily`, Stock page: a number typed in Income, Consumption, Total or Departures and not yet saved (field still focused, e.g. the phone locked over midnight) is saved to the new day when the field blurs, because the selected "today" rolls over under it (#061).

## Evidence

- `client/src/pages/stock/ItemsCard.tsx:45-52`: `save` closes over the current `date`; the inputs are keyed by item only (`:80`)
- `client/src/pages/stock/DeparturesCard.tsx:100-112`: same for departures (keyed by group)
- `client/src/context/DateContext.tsx:55-70`: `today` rolls over on focus or every minute

## Expected

The typed value is saved to the day it was typed for (or the draft is dropped with no write); it never lands on another day.

## Plan

1. ui (`ui` skill): key the day-dependent inputs by date (the unmount flush in `CommitInput` then needs the previous `onCommit`), or remember the date with the draft. Check `CommitInput` unmount behaviour: a remount flushes through `latest.current`, which may already hold the new closure.

## Tests first

Turn these `it.fails` back into `it`:

- `client/src/pages/harden.stock.test.tsx`: the two "#184: …" cases

## Files likely touched

- `client/src/pages/stock/ItemsCard.tsx`
- `client/src/pages/stock/DeparturesCard.tsx`
- `client/src/components/ui/CommitInput.tsx`

## Docs to update

none

## Manual check

Hard by hand: type in Income just before midnight, leave the field focused, blur after midnight.

## Resolution

Day-dependent inputs on Stock (Consumption, Income, Total, Departures) are keyed by date: on
rollover the old field unmounts and flushes its draft with the old day's `onCommit`.
`CommitInput` needed no change. Other date consumers: shift notes were already keyed (guard test
added); room counts keep drafts per date and save only on Enter/button; task add/edit are explicit
submits on the shown day; the rest are click actions.
