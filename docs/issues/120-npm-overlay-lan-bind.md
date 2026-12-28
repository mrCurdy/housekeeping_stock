# 120 — NPM overlay: port :3000 stays open to the LAN, where X-Forwarded-For is trusted

| Type | Severity | Area | Size | Status | Depends on | Reported                  |
| ---- | -------- | ---- | ---- | ------ | ---------- | ------------------------- |
| bug  | P2       | ops  | S    | fixed  | 117        | reviewer (117) 2026-12-28 |

**Kickoff:** `Fix issue 120 (docs/issues/120-npm-overlay-lan-bind.md) using the fix-issue skill.`

## Problem / request

The overlay sets one trusted proxy hop, but without `APP_BIND=127.0.0.1` a LAN client can reach :3000
directly and dodge the login limit with a made-up `X-Forwarded-For`.

## Evidence

- `docker-compose.npm.yml:12` hop = 1; the published port's bind comes from `APP_BIND` (default 0.0.0.0)

## Expected

- With the overlay the port is not reachable around the proxy (bound to localhost or not published), or the
  setup warns clearly. NPM must still reach the app. Check how it connects before choosing.

Decision: warning/documentation only; do not change the published port, its bind address, the protocol or
host, because the printed QR code may use them (user requirement, 2026-12-28).

## Plan

1. ops: the overlay, README, `.env.example`.

## Tests first

- none (compose config); evidence by `file:line`.

## Files likely touched

- `docker-compose.npm.yml`, `README.md`, `.env.example`

## Docs to update

README deploy section.

## Manual check

On the server: the app opens through the proxy, not directly on :3000 from another machine.

## Resolution

Documentation only, per the Decision: a warning in `docker-compose.npm.yml` (its header no longer claims the port is closed by itself), `README.md` and `.env.example`. No port, bind, protocol or host change. NPM connects over its Docker network to `fomka-app:3000`.
