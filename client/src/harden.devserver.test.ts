// @vitest-environment node
import { fileURLToPath, URL } from 'node:url';
import { isFileLoadingAllowed, resolveConfig } from 'vite';
import { beforeAll, describe, expect, it } from 'vitest';

const path = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));

/** Which files `vite` (npm run dev, the manual-test session) answers on `/@fs/<path>`. Reads none. */
describe('dev server file access', () => {
  let config: Awaited<ReturnType<typeof resolveConfig>>;

  beforeAll(async () => {
    config = await resolveConfig(
      { root: path('..'), configFile: path('../vite.config.ts') },
      'serve',
    );
  });

  it('serves the client sources and denies .env', () => {
    expect(isFileLoadingAllowed(config, path('./main.tsx'))).toBe(true);
    expect(isFileLoadingAllowed(config, path('../../.env'))).toBe(false);
  });

  it.fails('#128: does not serve the databases, snapshots or deploy backups', () => {
    for (const rel of [
      '../../data/stock.db',
      '../../data/stock.db-wal',
      '../../data/backups/db-2026-01-01.json',
      '../../backups/stock-2026-01-01.db',
      '../../.manual-test/manual.db',
    ])
      expect(isFileLoadingAllowed(config, path(rel)), rel).toBe(false);
  });
});
