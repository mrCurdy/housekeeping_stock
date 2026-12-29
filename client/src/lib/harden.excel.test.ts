import { addDays, createStockMath, formatDate, parseDateLocal, type StockData } from '@app/shared';
import ExcelJS from 'exceljs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { en } from '@/i18n/en';
import { stockFixture } from '@/test/fixtures';
import { downloadBlob } from './download';
import { exportExcel } from './excel';

vi.mock('./download', () => ({ downloadBlob: vi.fn() }));

const today = '2026-11-30';
const day = (n: number) => formatDate(addDays(parseDateLocal(today), n));
const from = day(-30);

/** A dataset as pruning leaves it: the old count is carried to the day before `keepFrom`. */
const data = (extra: Partial<StockData>): StockData => ({
  ...stockFixture(),
  items: [{ id: 'i', name: '=HYPERLINK("x")', multipliers: {} }],
  groups: [],
  records: {},
  groupRecords: {},
  counts: {},
  rooms: [],
  ...extra,
});

const run = async (d: StockData) => {
  const math = createStockMath(d, { minDateStr: from });
  const ok = await exportExcel(d, math, { from, today }, en.excel);
  if (!ok) return { ok, math, ws: undefined };
  const blob = vi.mocked(downloadBlob).mock.calls[0]![0];
  const buffer = await new Promise<ArrayBuffer>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.readAsArrayBuffer(blob);
  });
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  return { ok, math, ws: wb.getWorksheet(en.excel.stockSheet)! };
};

/** The Stock column of the last day row (today). */
const stockOfToday = (ws: ExcelJS.Worksheet) => {
  let value: unknown;
  ws.eachRow((row) => {
    const date = row.getCell(1).value;
    if (date instanceof Date && date.toISOString().startsWith(today)) value = row.getCell(4).value;
  });
  return value;
};

describe('Excel export', () => {
  beforeEach(() => vi.mocked(downloadBlob).mockClear());

  it('writes formula-like names as text, not as formulas', async () => {
    const { ws } = await run(data({ records: { i: { [day(-1)]: { i: 5 } } } }));
    const cell = ws!.getCell(1, 2);
    expect(cell.type).toBe(ExcelJS.ValueType.String);
    expect(cell.value).toBe('=HYPERLINK("x")');
  });

  it('#180: the Stock column starts from the count carried over by pruning', async () => {
    const { ws, math } = await run(
      data({ records: { i: { [day(-33)]: { m: 50 }, [day(-1)]: { i: 5 } } } }),
    );
    expect(math.calculateTotal('i', today)).toBe(55);
    expect(stockOfToday(ws!)).toBe(55);
  });

  it('#180: stock known only from the carried-over count is still exported', async () => {
    const { ok, ws } = await run(data({ records: { i: { [day(-33)]: { m: 50 } } } }));
    expect(ok).toBe(true);
    expect(stockOfToday(ws!)).toBe(50);
  });

  it('#180: every day row equals calculateTotal, with records before the exported days', async () => {
    const records = { i: { [day(-33)]: { m: 50 }, [day(-31)]: { i: 2 }, [day(1)]: { i: 5 } } };
    const { ws, math } = await run(data({ records }));
    const rows: [string, unknown][] = [];
    ws!.eachRow((row) => {
      const date = row.getCell(1).value;
      if (date instanceof Date) rows.push([date.toISOString().slice(0, 10), row.getCell(4).value]);
    });
    expect(rows).toEqual([today, day(1)].map((d) => [d, math.calculateTotal('i', d)]));
    expect(stockOfToday(ws!)).toBe(52);
  });
});
