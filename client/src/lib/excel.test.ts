import { createStockMath, emptyStockData } from '@app/shared';
import ExcelJS from 'exceljs';
import { describe, expect, it, vi } from 'vitest';
import { en } from '@/i18n/en';
import { downloadBlob } from './download';
import { exportExcel } from './excel';

vi.mock('./download', () => ({ downloadBlob: vi.fn() }));

describe('exportExcel', () => {
  it('#160: ignores days far beyond what the app can select', async () => {
    const data = {
      ...emptyStockData(),
      items: [{ id: 'i', name: 'Towel', multipliers: {} }],
      // saved before the limit, or restored from a backup
      records: { i: { '2026-03-10': { i: 1 }, '2026-03-17': { i: 1 }, '2027-03-10': { i: 1 } } },
    };
    const math = createStockMath(data, { minDateStr: '2026-03-01' });
    await exportExcel(data, math, { from: '2026-03-01', today: '2026-03-10' }, en.excel);

    const blob = vi.mocked(downloadBlob).mock.calls[0]![0] as Blob;
    const buffer = await new Promise<ArrayBuffer>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.readAsArrayBuffer(blob);
    });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);
    const rows = wb.worksheets[0]!.getColumn(1).values.map(String);
    // the planned day a week ahead stays, the year ahead is left out
    expect(rows.some((v) => v.includes('17'))).toBe(true);
    expect(wb.worksheets[0]!.rowCount).toBeLessThan(20);
  });
});
