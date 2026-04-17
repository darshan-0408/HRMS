import { useRef, useEffect } from 'react';
import { Download, X } from 'lucide-react';
import ReportHeader from './ReportHeader';
import ReportSignatory from './ReportSignatory';
import ReportFooter from './ReportFooter';
import usePdfDownload from '../hooks/usePdfDownload';
import styles from '../Reports.module.css';

/**
 * ReportPdfPreview — Full-screen A4 preview modal.
 *
 * Props:
 *   reportTitle   – string
 *   payload       – { rows, columns, renderPdfRow, filterSummary, departmentId, departmentName }
 *   autoDownload  – boolean (true = trigger PDF download immediately on mount)
 *   onClose       – () => void
 */
export default function ReportPdfPreview({ reportTitle, payload, autoDownload, onClose }) {
  const previewRef = useRef(null);
  const { downloading, downloadPdf } = usePdfDownload();
  const { rows, columns, renderPdfRow, filterSummary, departmentId, departmentName } = payload;

  // Auto-download on mount if requested
  useEffect(() => {
    if (autoDownload) {
      const timer = setTimeout(() => {
        downloadPdf(previewRef.current, reportTitle.replace(/\s+/g, '_'));
      }, 600);
      return () => clearTimeout(timer);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Parse filter summary string "Key: Value · Key2: Value2" into pairs
  const filterPairs = filterSummary
    ? filterSummary.split(' · ').map(item => {
        const colonIdx = item.indexOf(': ');
        if (colonIdx === -1) return { key: item.trim(), val: '' };
        return { key: item.slice(0, colonIdx).trim(), val: item.slice(colonIdx + 2).trim() };
      })
    : [];

  // Render a cell — supports "Name\nEmpId" multi-line format
  const renderCell = (value) => {
    if (typeof value === 'string' && value.includes('\n')) {
      const [main, ...rest] = value.split('\n');
      return (
        <div>
          <div style={{ fontWeight: 600 }}>{main}</div>
          {rest.map((line, idx) => (
            <div key={idx} style={{ fontSize: 10, color: '#64748b' }}>{line}</div>
          ))}
        </div>
      );
    }
    return value;
  };

  // Determine if we should group PDF rows by department
  // Group when no specific dept is selected AND rows have employee.department
  const shouldGroup = !departmentId && rows.length > 0 && rows.some(r => r?.employee?.department);

  const renderTableBody = () => {
    if (!shouldGroup) {
      return rows.map((row, i) => {
        const cells = renderPdfRow(row, i);
        return (
          <tr key={i}>
            {cells.map((cell, j) => <td key={j}>{renderCell(cell)}</td>)}
          </tr>
        );
      });
    }

    // Group rows by department (sorted alphabetically)
    const grouped = {};
    rows.forEach(row => {
      const dept = row.employee?.department || 'Unassigned';
      if (!grouped[dept]) grouped[dept] = [];
      grouped[dept].push(row);
    });
    const deptNames = Object.keys(grouped).sort();
    let globalIdx = 0;

    return deptNames.flatMap(dept => [
      // Department header row
      <tr key={`hdr-${dept}`}>
        <td
          colSpan={columns.length}
          style={{
            background: '#1e293b',
            color: '#ffffff',
            fontWeight: 700,
            fontSize: 10,
            padding: '5px 10px',
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            borderTop: '2px solid #0f172a',
          }}
        >
          {dept}
          <span style={{ fontWeight: 400, marginLeft: 8, opacity: 0.75, textTransform: 'none', letterSpacing: 0 }}>
            ({grouped[dept].length} {grouped[dept].length === 1 ? 'employee' : 'employees'})
          </span>
        </td>
      </tr>,
      // Data rows for this department
      ...grouped[dept].map((row, i) => {
        const cells = renderPdfRow(row, globalIdx++);
        return (
          <tr key={`${dept}-${i}`}>
            {cells.map((cell, j) => <td key={j}>{renderCell(cell)}</td>)}
          </tr>
        );
      }),
    ]);
  };

  return (
    <div className={styles.pdfPreviewOverlay}>
      {/* Toolbar */}
      <div className={styles.pdfPreviewToolbar}>
        <span className={styles.pdfPreviewTitle}>{reportTitle}</span>
        <div className={styles.pdfPreviewToolbarActions}>
          <button
            className={styles.pdfDownloadBtn}
            onClick={() => downloadPdf(previewRef.current, reportTitle.replace(/\s+/g, '_'))}
            disabled={downloading}
          >
            <Download size={14} />
            {downloading ? 'Generating...' : 'Download PDF'}
          </button>
          <button className={styles.pdfCloseBtn} onClick={onClose} title="Close">
            <X size={16} />
          </button>
        </div>
      </div>

      {/* A4 scroll area */}
      <div className={styles.pdfPreviewScrollArea}>
        <div className={styles.pdfA4Page} ref={previewRef}>
          <ReportHeader reportTitle={reportTitle} />

          {/* Filter Summary — dark, prominent, row-wise, PDF-ready */}
          {filterPairs.length > 0 && (
            <div style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0',
              marginBottom: 16,
              border: '1px solid #1e293b',
              borderRadius: 4,
              overflow: 'hidden',
            }}>
              {filterPairs.map(({ key, val }, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 0,
                    borderRight: idx < filterPairs.length - 1 ? '1px solid #334155' : 'none',
                  }}
                >
                  <span style={{
                    background: '#1e293b',
                    color: '#94a3b8',
                    fontSize: 9,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                    padding: '4px 8px',
                    whiteSpace: 'nowrap',
                  }}>
                    {key}
                  </span>
                  <span style={{
                    background: '#0f172a',
                    color: '#f8fafc',
                    fontSize: 10,
                    fontWeight: 600,
                    padding: '4px 10px',
                    whiteSpace: 'nowrap',
                  }}>
                    {val || '—'}
                  </span>
                </div>
              ))}
            </div>
          )}

          {rows.length === 0 ? (
            <p style={{ textAlign: 'center', color: '#94a3b8', marginTop: 40 }}>No records found.</p>
          ) : (
            <table className={styles.reportTable}>
              <thead>
                <tr>
                  {columns.map((col, i) => <th key={i}>{col}</th>)}
                </tr>
              </thead>
              <tbody>
                {renderTableBody()}
              </tbody>
            </table>
          )}

          {rows.length > 0 && (
            <>
              <ReportSignatory
                showHOD={!!departmentId}
                departmentName={departmentName}
              />
              <ReportFooter />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
