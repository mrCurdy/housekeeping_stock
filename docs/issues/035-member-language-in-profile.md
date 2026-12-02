# 035 — A member's language is saved in their profile, like their colours

| Type   | Severity | Area                 | Size | Status | Depends on | Reported                      |
| ------ | -------- | -------------------- | ---- | ------ | ---------- | ----------------------------- |
| change | P2       | shared · server · ui | S    | fixed  | 034        | user 2026-12-02 (manual test) |

**Kickoff:** `Fix issue 035 (docs/issues/035-member-language-in-profile.md) using the fix-issue skill.`

## Problem / request

The user: "Make sure that theme and language settings are saved." Checked by the dispatcher on the test copy:

- A member's theme and palette already save to the profile (`PUT /me/look` → `team_members.look`, read by `/auth/me`): they survive a reload
  and follow the member to any device.
- **Language** is only per browser (`localStorage 'lang'`) for everyone, so Maria's language is lost on another phone or after Anna used the same
  phone in another language.
  User decision (2026-12-02): **language joins the member's profile**; admin and the shared PINs keep per-browser saving (theme + language).

## Evidence

- `shared/src/team.ts:65` `MemberLook { palette?, theme? }`, `:71` `normalizeLook`; `memberLookSchema` (zod) in shared.
- `server/src/routes/me.ts:56` `PUT /me/look` (merge, defaults not stored); `server/src/db/sqlite/rows.ts:189–199` look JSON (TEXT column, migration 14 — **no new migration**).
- `client/src/context/ThemeContext.tsx` member binding (`bindMember`, a bound look wins over the device choice, a change goes to `save`);
  `client/src/context/AuthContext.tsx:132–150` binds the member's look; `client/src/context/I18nContext.tsx` (device-only `lang`).
- Languages: `shared/src/names.ts:10` `NAME_LANGS = ['en','et','ru']` (reuse it for the look's `lang`).

## Expected

- `MemberLook.lang?: 'en' | 'et' | 'ru'`; `normalizeLook` keeps a valid lang (drops unknown); zod accepts it; `PUT /me/look { lang }` merges and
  returns it; `/auth/me` returns it with the look.
- Client: `I18nContext` gets a member binding like `ThemeContext` (or AuthContext binds both): while a member is logged in, their saved `lang`
  wins over the device's; changing language as a member saves to the profile (optimistic, toast + revert on failure, same as colours) and
  doesn't overwrite the device's `localStorage 'lang'`. If the profile has no `lang` yet, the member sees the device's language until they pick one.
- After logout the device's own language returns (same as colours, M14).
- Admin, shared housekeeper/QR and reception: unchanged (per-browser localStorage, survives reload and logout) — add a test that proves it.
- Backup/restore and the admin's member list carry the look as today (lang included, nothing else to do).

## Plan

1. shared: type, `normalizeLook`, schema + tests. 2. server: `/me/look` test with lang. 3. client: I18n member binding, AuthContext binds it.

## Tests first

- `shared/src/team.test.ts`: "normalizeLook keeps a known lang and drops an unknown one".
- `server/tests/me.test.ts` (or the file with `/me/look`): "PUT /me/look { lang: 'ru' } is stored and returned by /auth/me"; "lang 'de' → 400".
- `client/src/context/I18nContext.test.tsx` or an Auth test: "a member's saved lang wins over the device and switching saves it to the profile
  (PUT /me/look) without touching localStorage"; "after logout the device lang is back"; "admin's language choice is kept in localStorage across a remount".

## Files likely touched

- `shared/src/team.ts`, `server/src/routes/me.ts` (maybe nothing), `client/src/context/{I18nContext,AuthContext}.tsx`, tests

## Docs to update

`docs/behaviour.md` (member look: colours + language follow the member); `auth`/`ui` skill if they describe the look.

## Manual check

Phone as Maria: switch to Русский; log out; log in as Anna (device language back); log in as Maria in another browser → Russian. Admin: switch to
Eesti, reload → still Eesti.

## Resolution

- shared: `MemberLook.lang?: NameLang` (`NAME_LANGS`); `normalizeLook` keeps a known lang, drops others; `memberLookSchema` and the
  lenient backup `teamSchema` look accept it. Server: nothing to change (`PUT /me/look` merges through `normalizeLook`; no migration).
- client: `I18nContext` gets a member binding (`bindMember`, `useBindMemberLang`): a bound `lang` wins over the device's, `setLang` then
  calls `save` instead of writing `localStorage 'lang'`; unbound (no member, or no saved lang) = the device's. `AuthContext` binds both
  contexts with one shared `save` (PUT /me/look, toast + re-bind the old look on failure).
- Tests: `shared/src/team.test.ts` (normalizeLook lang, teamSchema lang), `server/tests/team.me.test.ts` (lang stored, returned by
  /auth/me, 'de' → 400), `client/src/context/I18nContext.test.tsx` (member lang wins + switching PUTs without localStorage, logout →
  device lang, member without lang → device lang, failed save reverts, admin's choice survives a remount). All failed first.
