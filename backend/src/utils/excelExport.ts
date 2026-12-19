import ExcelJS from 'exceljs';
import type { Response } from 'express';

export interface ExcelColumnDef {
  header: string;
  key: string;
  width: number;
  numFmt?: string;
  align?: 'left' | 'center' | 'right';
}

export async function sendExcelWorkbook(
  res: Response,
  opts: {
    filename: string;
    sheetName: string;
    title: string;
    subtitle?: string;
    columns: ExcelColumnDef[];
    rows: Array<Record<string, unknown>>;
    totalsRow?: Record<string, unknown>;
  }
) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'LAZISMU SAD';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(opts.sheetName.slice(0, 31));
  const colCount = opts.columns.length;

  // Title banner
  sheet.mergeCells(1, 1, 1, colCount);
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = opts.title;
  titleCell.font = { bold: true, size: 13, color: { argb: 'FFEA580C' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
  sheet.getRow(1).height = 22;

  sheet.mergeCells(2, 1, 2, colCount);
  const subCell = sheet.getCell(2, 1);
  subCell.value =
    opts.subtitle ||
    `Dicetak: ${new Date().toLocaleString('id-ID')} • Total Baris: ${opts.rows.length}`;
  subCell.font = { size: 9, italic: true, color: { argb: 'FF64748B' } };
  sheet.getRow(2).height = 16;

  // Empty spacer row 3
  sheet.getRow(3).height = 6;

  // Header row (Row 4)
  const headerRowIdx = 4;
  const headerRow = sheet.getRow(headerRowIdx);
  headerRow.height = 24;

  opts.columns.forEach((col, i) => {
    const colNum = i + 1;
    sheet.getColumn(colNum).width = col.width;
    const cell = headerRow.getCell(colNum);
    cell.value = col.header;
    cell.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEA580C' } };
    cell.alignment = { vertical: 'middle', horizontal: col.align || 'left', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF9A3412' } },
      bottom: { style: 'thin', color: { argb: 'FF9A3412' } },
      left: { style: 'thin', color: { argb: 'FFFDBA74' } },
      right: { style: 'thin', color: { argb: 'FFFDBA74' } },
    };
  });

  // Data rows
  opts.rows.forEach((rowData, rIdx) => {
    const excelRow = sheet.getRow(headerRowIdx + 1 + rIdx);
    excelRow.height = 19;
    const isZebra = rIdx % 2 === 1;

    opts.columns.forEach((col, cIdx) => {
      const cell = excelRow.getCell(cIdx + 1);
      const val = rowData[col.key];
      cell.value = val === undefined || val === null ? '' : (val as ExcelJS.CellValue);
      cell.font = { size: 9.5, color: { argb: 'FF0F172A' } };
      cell.alignment = { vertical: 'middle', horizontal: col.align || 'left' };
      if (col.numFmt) cell.numFmt = col.numFmt;
      if (isZebra) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF7ED' } };
      }
      cell.border = {
        top: { style: 'hair', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'hair', color: { argb: 'FFE2E8F0' } },
        left: { style: 'hair', color: { argb: 'FFE2E8F0' } },
        right: { style: 'hair', color: { argb: 'FFE2E8F0' } },
      };
    });
  });

  // Optional totals row
  if (opts.totalsRow) {
    const totRow = sheet.getRow(headerRowIdx + 1 + opts.rows.length);
    totRow.height = 22;
    opts.columns.forEach((col, cIdx) => {
      const cell = totRow.getCell(cIdx + 1);
      const val = opts.totalsRow![col.key];
      cell.value = val === undefined || val === null ? '' : (val as ExcelJS.CellValue);
      cell.font = { bold: true, size: 10, color: { argb: 'FF9A3412' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFEDD5' } };
      cell.alignment = { vertical: 'middle', horizontal: col.align || 'left' };
      if (col.numFmt && typeof val === 'number') cell.numFmt = col.numFmt;
      cell.border = {
        top: { style: 'medium', color: { argb: 'FFEA580C' } },
        bottom: { style: 'medium', color: { argb: 'FFEA580C' } },
        left: { style: 'thin', color: { argb: 'FFFDBA74' } },
        right: { style: 'thin', color: { argb: 'FFFDBA74' } },
      };
    });
  }

  // Freeze header & enable autofilter
  sheet.views = [{ state: 'frozen', ySplit: headerRowIdx }];
  sheet.autoFilter = {
    from: { row: headerRowIdx, column: 1 },
    to: { row: headerRowIdx, column: colCount },
  };

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader('Content-Disposition', `attachment; filename="${opts.filename}"`);

  await workbook.xlsx.write(res);
  res.end();
}
