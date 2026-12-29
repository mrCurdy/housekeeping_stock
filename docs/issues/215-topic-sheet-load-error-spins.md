# 215 — The topic sheet spins for ever when guides cannot load

| Type | Severity | Area | Size | Status | Depends on | Reported    |
| ---- | -------- | ---- | ---- | ------ | ---------- | ----------- |
| bug  | P2       | ui   | S    | fixed  | –          | H18 testing |

**Kickoff:** `Fix issue 215 (docs/issues/215-topic-sheet-load-error-spins.md) using the fix-issue skill.`

## Problem / request

Any reader opens a topic while `GET /guides` fails (offline, server down). The sheet shows only a spinner, with no message and no retry.

## Evidence

- `client/src/pages/guides/TopicSheet.tsx:100-108`: `!loaded` → spinner; `loadError` is never read.

## Expected

The sheet shows the load error (the guide pages already do); Back still closes it. A failed load marks nothing read.

## Plan

1. ui: render `loadError` in the sheet.

## Tests first

- `client/src/pages/guides/harden.guides.test.tsx`: "#215: the topic sheet shows the load error instead of spinning for ever".

## Files likely touched

- `client/src/pages/guides/TopicSheet.tsx`

## Resolution

`TopicSheet` shows `loadError` in place of the spinner until a load succeeds; Back still closes and nothing is marked read. Test: the H18 repro (also checks the alert and no mark).
