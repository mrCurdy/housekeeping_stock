# 042 — Flaky client test: "after logout the device lang is back"

| Type | Severity | Area | Size | Status | Depends on | Reported         |
| ---- | -------- | ---- | ---- | ------ | ---------- | ---------------- |
| bug  | P3       | ui   | S    | fixed  | —          | fixer 2026-12-02 |

## Problem

`client/src/context/I18nContext.test.tsx` › "Language: a member's own language › after logout the
device lang is back" failed once in the full `npm test` run (during issue 039, no client change):
`expected 'ru' to be 'en'` at line 79, right after `findByText('Enter your PIN')`. It passes when run
alone. Likely the PIN screen shows before the language reset reaches `<html lang>` under load (see 017).

## Plan

Wait for the lang (`await waitFor(() => expect(html.lang).toBe('en'))`) or reset the language
before the session state flips, then run the file repeatedly under load.

## Resolution

`<html lang>` is set in an effect, so it can trail the PIN screen under load. The test now
awaits it with `waitFor`. No shared state found leaking (localStorage is reset each test).
I18nContext.test.tsx ran 5 times green, plus the full check.
