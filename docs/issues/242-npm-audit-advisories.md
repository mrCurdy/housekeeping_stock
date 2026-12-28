# 242 — Dependencies with published advisories (body-parser in production, Vite dev server)

| Type   | Severity | Area | Size | Status | Depends on | Reported          |
| ------ | -------- | ---- | ---- | ------ | ---------- | ----------------- |
| change | P2       | ops  | S    | fixed  | –          | tester 2026-12-28 |

**Kickoff:** `Fix issue 242 (docs/issues/242-npm-audit-advisories.md) using the fix-issue skill.`

## Problem / request

`npm audit` reports 18 findings (5 of them with `--omit=dev`). Two matter for this app; both have a
non-breaking fix. The lockfile is the same as on `production`.

## Evidence

`npm audit` on 2026-12-28:

- `body-parser` 2.3.0 (< 2.4.0, high, GHSA-27r3-jxmh-p828): DoS with trailing bytes after a compressed
  body. The server parses bodies before login (`server/src/app.ts`, 10 kB limit), so it is reachable
  without a session. Not reproduced here.
- `vite` 8.3.4 (< 8.3.7, critical, GHSA-p4f5-76q4-ffq7): remote code execution on a network-exposed
  dev server. Dev only; matters with `vite --host` on the LAN.
- Not reachable as used: `react-router` (SSR advisories, this is a SPA), `exceljs` → `unzipper`/`uuid`
  (the app only writes Excel files; the offered "fix" is a breaking downgrade, don't take it).
- `cross-spawn`, `parse5`, `minimatch`, `semver`, `eslint`, `typescript-eslint`: dev tooling.

## Expected

`npm audit --omit=dev` shows nothing but the `exceljs` chain; `vite` is 8.3.7 or newer.

## Plan

1. `npm audit fix` (never `--force`): lockfile only. The user's OK is needed for dependency changes if
   it touches any `package.json`.
2. Full check and `npm run build`.

## Tests first

None: the check is `npm audit`.

## Files likely touched

- `package-lock.json`

## Docs to update

none.

## Manual check

none.

## Resolution

`npm audit fix` (no `--force`), lockfile only: body-parser 2.4.0, vite 8.4.6, react-router 8.5.5 and dev tooling; no `package.json` changed.
`npm audit` now shows 3 findings, all the `exceljs` chain (`unzipper`, `uuid`), whose offered fix is a breaking downgrade: not taken.
vite 8.4 narrowed the type of `isFileLoadingAllowed`: a cast in `harden.devserver.test.ts`. Full check and `npm run build` green.
