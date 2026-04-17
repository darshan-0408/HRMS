import { useCallback } from 'react';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';

/**
 * Hook for downloading report data as an Excel (.xlsx) file.
 * Usage: const { downloadExcel } = useExcelDownload();
 *        downloadExcel(headers, rows, 'MonthlyLeave_CSE_2026-04-15');
 */
export default function useExcelDownload() {
  const downloadExcel = useCallback((headers, rows, filename) => {
    const data = [headers, ...rows];
    const ws = XLSX.utils.aoa_to_sheet(data);

    // Auto column widths
    const colWidths = headers.map((h, i) => {
      let maxLen = h.length;
      for (const row of rows) {
        const cell = row[i] != null ? String(row[i]) : '';
        if (cell.length > maxLen) maxLen = cell.length;
      }
      return { wch: Math.min(maxLen + 2, 40) };
    });
    ws['!cols'] = colWidths;

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Report');

    const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([excelBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    saveAs(blob, `${filename}.xlsx`);
  }, []);

  return { downloadExcel };
}
