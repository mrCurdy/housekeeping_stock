// @vitest-environment node
import { fileURLToPath, URL } from 'node:url';
import { isFileLoadingAllowed, resolveConfig } from 'vite';
import { beforeAll, describe, expect, it } from 'vitest';

const path = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));

/** Which files `vite` (npm run dev, the manual-test session) answers on `/@fs/<path>`. Reads none. */
describe('dev server file access', () => {
  // vite 8.4 types the parameter as an environment's config; the top-level one has `server.fs` too
  let config: Parameters<typeof isFileLoadingAllowed>[0];

  beforeAll(async () => {
    config = (await resolveConfig(
      { root: path('..'), configFile: path('../vite.config.ts') },
      'serve',
    )) as typeof config;
  });

  it('serves the client sources and denies .env', () => {
    for (const rel of [
      './main.tsx',
      './pages/data/Example.tsx',
      '../../shared/src/index.ts',
      '../../node_modules/react/index.js',
    ])
      expect(isFileLoadingAllowed(config, path(rel)), rel).toBe(true);
    expect(isFileLoadingAllowed(config, path('../../.env'))).toBe(false);
  });

  it('#128: does not serve the databases, snapshots or deploy backups', () => {
    for (const rel of [
      '../../data/stock.db',
      '../../data/stock.db-wal',
      '../../data/backups/db-2026-01-01.json',
      '../../backups/stock-2026-01-01.db',
      '../../.manual-test/manual.db',
      '../../.manual-test/backups/db-2026-01-01.json',
      // the workspace symlinks in node_modules must not open a way to a database
      '../../node_modules/@app/server/data/stock.db',
    ])
      expect(isFileLoadingAllowed(config, path(rel)), rel).toBe(false);
  });

  it('#133: does not serve JSON snapshots of a data folder inside server/', () => {
    for (const rel of [
      '../../node_modules/@app/server/data/backups/db-2026-01-01.json',
      '../../node_modules/@app/server/data/db.json',
      // the same files in a data folder the symlinks don't lead through
      '../../client/data/backups/db-2026-01-01.json',
      '../../shared/data/backups/pre-restore-2026-01-01T00-00-00-000Z.json',
      '../../shared/data/backups/pre-seed-2026-01-01T00-00-00-000Z.json',
      '../../shared/data/db.json',
    ])
      expect(isFileLoadingAllowed(config, path(rel)), rel).toBe(false);
  });
});
