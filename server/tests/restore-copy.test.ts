import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { backupSchema, emptyStockData, formatDate, todayLocal } from '@app/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createSqliteDb } from '../src/db/sqlite';
import { setup, type TestEnv } from './helpers';

const today = formatDate(todayLocal());

describe('#181: Restore keeps a copy of the data it replaces', () => {
  let env: TestEnv;
  let dir: string;
  const copies = () => readdirSync(dir).filter((f) => f.startsWith('pre-restore-'));
  const read = (name: string) => JSON.parse(readFileSync(join(dir, name), 'utf8'));
  const names = (data: { items: { name: string }[] }) => data.items.map((i) => i.name);

  beforeEach(async () => {
    env = await setup();
    dir = join(env.dir, 'backups');
    await env.api().post('/api/items').send({ name: 'Towel' }).expect(201);
  });
  afterEach(() => env.cleanup());

  const restoreEmpty = () => env.api().post('/api/restore').send({ items: [] });

  it('writes the current data to its own file; the daily one is left alone', async () => {
    const daily = readFileSync(join(dir, `db-${today}.json`), 'utf8');
    await env.api().post('/api/items').send({ name: 'Sheet' }).expect(201);
    await restoreEmpty().expect(200);

    expect(copies()).toHaveLength(1);
    expect(copies()[0]).toMatch(new RegExp(`^pre-restore-${today}-[\\d-]+\\.json$`));
    const copy = read(copies()[0]!);
    expect(backupSchema.safeParse(copy).success).toBe(true);
    expect(names(copy)).toEqual(['Towel', 'Sheet']);
    expect(copy.guides).toBeDefined();
    expect(readFileSync(join(dir, `db-${today}.json`), 'utf8')).toBe(daily);

    // A second restore never overwrites the first copy
    await restoreEmpty().expect(200);
    expect(copies()).toHaveLength(2);
    expect(
      copies()
        .map((f) => names(read(f)).length)
        .sort(),
    ).toEqual([0, 2]);
  });

  it('refuses the restore when the copy cannot be written', async () => {
    // A file where the folder should be: nothing can be written into it
    rmSync(dir, { recursive: true });
    writeFileSync(dir, '');
    const res = await restoreEmpty();
    expect(res.status).toBe(500);
    expect(names(await env.db.snapshot())).toEqual(['Towel']);
  });

  it('old copies are deleted like the daily ones (BACKUP_DAYS)', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'fomka-copy-'));
    let day = '2026-03-01';
    const db = createSqliteDb(join(tmp, 'stock.db'), { backupDays: 3, today: () => day });
    await db.init();
    const restore = () => db.replace(emptyStockData(), { keepCopy: true });
    const days = () =>
      readdirSync(join(tmp, 'backups'))
        .filter((f) => f.startsWith('pre-restore-'))
        .map((f) => f.slice(12, 22))
        .sort();
    for (day of ['2026-03-01', '2026-03-02', '2026-03-04']) await restore();
    expect(days()).toEqual(['2026-03-02', '2026-03-04']);
    await db.close();
    rmSync(tmp, { recursive: true, force: true });
  });
});
