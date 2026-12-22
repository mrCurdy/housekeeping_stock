# 081 — shared: team.test.ts typecheck error

| Type | Severity | Area   | Size | Status | Depends on | Reported |
| ---- | -------- | ------ | ---- | ------ | ---------- | -------- |
| bug  | P3       | shared | S    | fixed  | –          | #080 run |

`npm run typecheck` fails in `shared/src/team.test.ts(460,31)`: the test passes tasks with `doneAt: number` where
`TeamDayTask` expects `string`. Not caused by #080 (fails without its diff). Fix the test data (or the type if the
test is right), no behaviour change.

## Resolution

Test data in `shared/src/team.test.ts` (#079 test) used `doneAt: 5`; now a string timestamp. No behaviour change, no new tests.
