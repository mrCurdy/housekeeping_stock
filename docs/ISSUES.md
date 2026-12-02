# Issues

Bugs, small features and changes, one file each in `docs/issues/NNN-slug.md` (from
`issues/_TEMPLATE.md`). Logged and dispatched with the `report-issue` skill, fixed one per fresh
agent with the `fix-issue` skill. Next ID = highest ID in all tables + 1, three digits; fixed issues are cleared from time to time
(git keeps them), so never go below **059**.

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

| ID  | Title                                       | Type   | Status | Manual check                                                               |
| --- | ------------------------------------------- | ------ | ------ | -------------------------------------------------------------------------- |
| 059 | Task dialog: remove the ↑/↓ reorder buttons | change | fixed  | Plan → ✎ on a library task: footer only Cancel / Save; drag still reorders |
