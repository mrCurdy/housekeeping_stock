---
name: release
description: Release develop to the production branch - one "Release:" commit with develop's code and no dev files; prepares the commands, the user runs them. Use only when the user asks to release, ship or update production, or to deploy a new version.
---

# Release to production

`production` is never merged from `develop`. A release is one commit `Release: <summary>` on
`production` that copies develop's files, without the dev files. The user switches the branch,
commits and pushes; `.claude/settings.json` blocks that for Claude, so don't look for another way.

## 1. Check (an agent does this on develop)

- Tree clean, on `develop`; `npm run lint && npm run typecheck && npm test` green (includes
  `server/tests/qr.compat.test.ts`: the printed QR code must keep working).
- What goes out: `git log --format=%s --since="$(git log -1 --format=%cI production)" develop`.
  Write a one-line summary for the commit.
- Tell the user about anything the server needs: a new migration (`db/sqlite/migrations.ts`), a new
  env var (`config.ts`, `.env.example`, `docker-compose.yml`), a changed `Dockerfile` or compose.
- A new top-level dev file or folder (another agent tool's config, say) must be added to the
  exclude list below, or it ships.

## 2. Give the user these lines (each with `!` in front to run them in the session)

```bash
git switch production
git pull --ff-only origin production
git restore --source=develop --staged --worktree -- . ':(exclude).claude' ':(exclude).agents' ':(exclude).codex' ':(exclude).opencode' ':(exclude)docs' ':(exclude)CLAUDE.md' ':(exclude)AGENTS.md' ':(exclude)AGENTS.codex-local.md'
git rm -r -q --ignore-unmatch .agents .codex .opencode AGENTS.md AGENTS.codex-local.md
git status
git diff --stat develop -- . ':(exclude).claude' ':(exclude).agents' ':(exclude).codex' ':(exclude).opencode' ':(exclude)docs' ':(exclude)CLAUDE.md' ':(exclude)AGENTS.md' ':(exclude)AGENTS.codex-local.md'
git commit -m "Release: <summary>"
git push origin production
git switch develop
```

- Use `git restore`, never `git checkout develop -- <paths>`: checkout keeps files that develop
  deleted, which broke the Docker build on 2026-12-29.
- `develop` no longer has `.agents`, `.codex`, `.opencode` or `AGENTS*`; the `git rm` line removes
  the copies `production` still tracks, and does nothing once they are gone.
- The `git diff` line must print nothing. Never `git add -A` on `production`.
- `production` keeps its own `docs/structure.md`.

## 3. Deploy

The user runs `./deploy.sh` on the server (database backup, rebuild, rollback if unhealthy), then
checks `/api/health` (`builtAt` is fresh) and that the printed QR code still logs a phone in.
