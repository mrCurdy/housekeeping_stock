---
name: review-change
description: Review one commit read-only against its issue, CLAUDE.md rules, security and data safety; verdict APPROVE or CHANGES. Used by the reviewer agent; also when the user says "review issue NNN" or "review commit".
---

# Review one change

1. Read the issue file (or the plan step), then `git show --stat <hash>` and `git show <hash> -- <file>` per file.
   Read only the surrounding code you need (`grep -n` callers of changed functions).
2. Check, in this order:
   - **Fixes the issue:** Expected is met; the root cause is fixed, not one symptom or one route.
   - **Tests:** they assert the behaviour; none weakened or deleted.
   - **Access:** every new or changed route has `allow(perm)` / member check; own-data-only by id;
     nothing extra in responses, logs or errors.
   - **Data:** zod validation, one transaction, no nulls or empty records, no edited migration,
     backup/restore and old data still work, optimistic client state matches the server.
   - **Old QR code:** link format, `/auth/link`, token hashing, `qr_links` rows, port, host and
     HTTPS unchanged; no QR expiry.
   - **Rules:** CLAUDE.md "Rules" (i18n in three languages, semantic colours, `HttpError`,
     SQL only in `db/`), docs updated, no unrelated changes.
3. Run only the touched test files.
4. **Blocking** = the issue isn't fixed, a regression, an access/data hole, or a broken rule, each
   with a concrete input or state. Style and taste are not findings. Old defects you notice go in
   FOLLOW-UP. Nothing blocking → `APPROVE`; don't invent findings.
