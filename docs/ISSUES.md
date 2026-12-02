# Issues

Bugs, small features and changes, one file each in `docs/issues/NNN-slug.md` (from
`issues/_TEMPLATE.md`). Logged and dispatched with the `report-issue` skill, fixed one per fresh
agent with the `fix-issue` skill. Next ID = highest ID in both tables + 1, three digits.

Status: `open` → `in-progress` → `fixed` (row moves to Closed) or `wontfix`.

## Open

| ID  | Title | Type | Sev | Area | Status | Depends on |
| --- | ----- | ---- | --- | ---- | ------ | ---------- |

## Roadmap (next stage)

Logged for the stage after "Team"; not dispatched with the current batch.

| ID  | Title                                   | Type    | Sev | Area        | Status | Depends on    |
| --- | --------------------------------------- | ------- | --- | ----------- | ------ | ------------- |
| 015 | Live progress on the admin's Team board | feature | P2  | server · ui | open   | 008, 010, 011 |

## Closed

| ID  | Title                                                                         | Type    | Status | Manual check                                                                                                                                                                                                                               |
| --- | ----------------------------------------------------------------------------- | ------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 001 | Team rules and types (shared)                                                 | feature | fixed  | Nothing visible yet                                                                                                                                                                                                                        |
| 002 | Team storage: tables, Db methods, backups, /data for admins only              | feature | fixed  | Nothing visible yet (old backups restore without touching the team)                                                                                                                                                                        |
| 003 | Member profiles and personal PIN login (server)                               | feature | fixed  | Nothing visible yet (API only)                                                                                                                                                                                                             |
| 004 | Planning API: templates, day tasks, schedule                                  | feature | fixed  | Nothing visible yet (API only)                                                                                                                                                                                                             |
| 017 | Client tests fail at random under high machine load                           | bug     | fixed  | None                                                                                                                                                                                                                                       |
| 005 | Member API: my day and done/undo                                              | feature | fixed  | Nothing visible yet (API only)                                                                                                                                                                                                             |
| 006 | Team page shell + Profiles tab                                                | feature | fixed  | Team → Profiles: add Anna 2001 / Maria 2002, PIN 1111 says housekeeper, rename, archive, unarchive, reload keeps tab, en/et/ru                                                                                                             |
| 007 | Task library column (task generator/editor)                                   | feature | fixed  | Team → Plan: create 35/15 min tasks, special 60 min → 90 ⭐, override points + reset, edit, delete, drag + ↑/↓ reorder, en/et/ru                                                                                                           |
| 009 | Schedule tab: monthly hours per member                                        | feature | fixed  | Team → Schedule: Anna 8 h Mon–Fri (Fill), Maria 6 h some days, totals and Working counts, next/previous month, en/et/ru                                                                                                                    |
| 010 | My day page (mobile) for a member                                             | feature | fixed  | Phone: log in as Anna (2001) → My day greeting; Done/Undo moves the scale; all done → 100 % with total time; Counter, Cleaning follow; PIN 1111 has no My day                                                                              |
| 018 | Team data transfer: recent window in /data, full backup, light My day         | change  | fixed  | Settings → Backup file has older team days; NPM gzip lines → `/api/data` shows `content-encoding: gzip`                                                                                                                                    |
| 008 | Planning board: day pool, member columns, drag and drop                       | feature | fixed  | Team → Plan: schedule Anna 8 h / Maria 6 h; drag library → Day → Anna/Maria, between them and back; overfill Maria → red; tomorrow; tick one                                                                                               |
| 011 | Game layer: animations, levels, celebration, level thresholds                 | feature | fixed  | Phone as Anna: Done → scale glides, "+35" floats, special bursts stars, "Level up" when crossing; last task → fireworks + glowing total; OS reduced motion → nothing moves. Admin: Settings → Team levels 50/80; board headers show badges |
| 019 | Plan board layout: library with search · today · employee tabs                | change  | fixed  | Desktop admin, 3 scheduled: search "clean"; Today totals; drag onto Maria's tab label (tab stays, time grows); hover label → opens; drag back; columns scroll alone, no sideways scroll at 1280 px                                         |
| 012 | Per-player fireworks (admin sets them)                                        | feature | fixed  | Admin → Team → Profiles ✨: Anna "Super, Anna!" Gold, Maria Rainbow, a third off; Preview each. Phone as Anna/Maria: finish the day → their fireworks; the third → none                                                                    |
| 014 | Players choose their own app theme colour                                     | feature | fixed  | Phone as Anna: My day → My colours → Sunset + Dark → whole app changes; log out → device colours back; Maria → her own; Anna on another browser → sunset/dark again; forest/sunset readable light + dark; admin Profiles shows the dots    |
| 016 | PINs of members that no longer exist stay "taken"                             | bug     | fixed  | None (covered by the test)                                                                                                                                                                                                                 |
| 013 | Demo seed for the Team stage                                                  | change  | fixed  | `session.sh start --fresh`: Team board has tasks; Anna (2001) and Maria (2002) log in                                                                                                                                                      |
| 020 | My day: progress bar sticks under the top bar; remove the "My colours" button | change  | fixed  | Phone as Maria: no "My colours" button; progress bar right under the top bar and stays while scrolling; Done still animates it; top-bar palette/theme toggles still work                                                                   |
| 021 | My day: bigger stars that fly to the total; done tasks fall to the bottom     | change  | fixed  | Phone as Anna: bigger stars; special Done → "+N"/burst stay where tapped, star flies to the total, total pops and counts up; done card slides to the bottom after a beat, Undo slides it back; reduced motion → nothing flies or slides    |
| 024 | Levels per day instead of per month                                           | change  | fixed  | Phone as Maria: badge shows today's level and "Today: N %"; finishing tasks crosses Silver/Gold during the day; month strip shows only points and ⭐. Admin board: badges change when switching days                                       |
| 023 | My day: bigger, slower points animation and a clearly visible brush level-up  | change  | fixed  | Phone as Maria: Done past 60 % → big overlay, brush turns silver, flies into the score card, badge pulses; "+N" large and slow; points count up visibly; reduced motion → static overlay, closes on tap/3 s                                |
| 022 | Add several copies of a task to the day at once                               | feature | fixed  | Plan tab: Add to day → 6 → six copies in Day (+3 h 30 min for a 35-min task); drag to two employees; ⋮ → Add another lands right after it                                                                                                  |
