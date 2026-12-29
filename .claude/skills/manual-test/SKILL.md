---
name: manual-test
description: Start a manual testing session for the user after fixes or features - write the test script in docs/manual-test.md from the fixed issues, run an isolated seeded copy of Fomka (server :3100, UI :5174, own DB in .manual-test/) and hand over URL, PINs and steps; then turn the user's findings into issues. Use only when the user asks for it ("start a manual test", "let me check it", "start/stop the test session"), never on your own after fixes or a stage.
---

# Manual test session

The user's own dev servers (:3000/:5173) and `data/stock.db` stay untouched. The session runs its
own copy with `session.sh` (backend `tsx watch` and Vite, so later fixes show up after a reload).

```bash
.claude/skills/manual-test/session.sh start             # first run seeds demo data; later runs reuse the DB
.claude/skills/manual-test/session.sh start --fresh     # new demo DB (after a migration, or to reset)
.claude/skills/manual-test/session.sh start --copy-dev  # start from a copy of data/stock.db (its PINs apply)
.claude/skills/manual-test/session.sh start --lan       # also reachable from a phone on the LAN
.claude/skills/manual-test/session.sh status | stop | logs [server|client]
```

Don't pipe `start` into `head`/`tail` (the servers inherit the pipe): run it plain, it returns
once both answer. Test-copy PINs: admin `1234`, housekeeper `1111`, reception `0000`; members Anna `2001`, Maria `2002`.

## Routine

1. **Write the script** (one agent; it commits): in `docs/manual-test.md` add a section
   `## Round YYYY-MM-DD` with one row per fixed issue, from its "Manual check" (the issue file and
   the Closed table), for the issues fixed since the last round. Write Do / Expect in the user's words: role, page, phone width (~390 px) or
   desktop, language (en/et/ru), dark mode where it matters. These are the checks the fixers skipped
   (looks, layout, feel). Commit it: `Manual test: round YYYY-MM-DD`.
2. **Start** the session (`--fresh` if a migration came in since the last start; `--lan` if a row
   says phone and the user tests on a real one). Check `status` shows the health JSON.
3. **Hand over** in a few lines: URL (and phone URL), PINs, the path to the script, and "tell me what
   fails, a screenshot plus one sentence is enough".
4. **Findings** from the user: each one goes through `report-issue` (plan → issue → fresh fixer).
   Mark the rows the user passed with the date in **Passed**; remove rows passed in an older round.
5. **Stop** the session when the user is done (`session.sh stop`), or leave it if they say so.
