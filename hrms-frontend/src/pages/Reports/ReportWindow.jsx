import { useState, useEffect } from 'react';
import { Download, ChevronDown, FileText, FileSpreadsheet, Eye } from 'lucide-react';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { useQuery } from '../../api/apollo';
import { GET_INSTITUTION_SETTINGS } from '../../api/settingsQueries';
import useExcelDownload from './hooks/useExcelDownload';
import usePdfDownload from './hooks/usePdfDownload';
import styles from './Reports.module.css';

/**
 * ReportWindow — In-page window wrapping a tab component.
 *
 * Props:
 *   reportConfig  – { id, title }
 *   reportPayload – { rows, columns, renderPdfRow, filterSummary, departmentId, departmentName } | null
 *   onBack        – () => void
 *   children      – tab component JSX
 */
export default function ReportWindow({ reportConfig, reportPayload, onBack, children }) {
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showPdfActions, setShowPdfActions] = useState(false);
  const { downloadExcel } = useExcelDownload();
  const { generating, generatePdf } = usePdfDownload();

  const { data: instData } = useQuery(GET_INSTITUTION_SETTINGS);
  const inst = instData?.getInstitutionSettings || {};
  const orgName = inst.orgName || '';
  const institutionName = inst.institutionName || '';
  const address = inst.address || '';
  const logoUrl = inst.logoUrl || '';

  const hasData = reportPayload && (
    (reportPayload.rows && reportPayload.rows.length > 0) ||
    (reportPayload.groupedTables && reportPayload.groupedTables.length > 0)
  );

  // Close export dropdown on outside click
  useEffect(() => {
    if (!showExportMenu) return;
    const handler = () => setShowExportMenu(false);
    // Delay to avoid the same click closing immediately
    const timer = setTimeout(() => document.addEventListener('click', handler), 0);
    return () => { clearTimeout(timer); document.removeEventListener('click', handler); };
  }, [showExportMenu]);

  const handleExcelExport = () => {
    if (!reportPayload) return;
    const { columns, renderPdfRow, rows, groupedTables } = reportPayload;

    let excelColumns = columns;
    let excelRows = [];

    if (groupedTables) {
      excelColumns = groupedTables[0].columns;
      groupedTables.forEach(grp => {
        const grpRows = grp.rows.map((r, i) => {
          const cells = renderPdfRow(r, i);
          return cells.map(c => (typeof c === 'string' ? c.replace(/\n/g, ' ') : c));
        });
        excelRows.push(...grpRows);
      });
    } else {
      excelRows = rows.map((r, i) => {
        const cells = renderPdfRow(r, i);
        return cells.map(c => (typeof c === 'string' ? c.replace(/\n/g, ' ') : c));
      });
    }

    downloadExcel(excelColumns, excelRows, reportConfig.title.replace(/\s+/g, '_'));
    setShowExportMenu(false);
  };

  const handlePdfAction = (mode) => {
    setShowPdfActions(false);
    if (!reportPayload) return;
    const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
    const userRole = userData.role || '';

    // Robust name building to avoid "undefined"
    const title = userData.title ? userData.title + '. ' : '';
    const fname = userData.firstName || '';
    const lname = userData.lastName || '';
    const hodName = userRole === 'hod' ? `${title}${fname} ${lname}`.trim() : '';

    // Fallback department for HOD signature
    const hodDeptName = userData.departmentName || userData.department || '';

    generatePdf({
      ...reportPayload,
      userRole,
      hodName,
      hodDeptName,
      reportTitle: reportConfig.title,
      orgName,
      institutionName,
      address,
      logoUrl,
      mode,
    });
  };

  return (
    <div>
      {/* Window header */}
      <div className={styles.windowHeader}>
        <button className={styles.backBtn} onClick={onBack} title="Back to Reports">
          <ArrowBackIcon style={{ fontSize: 20, color: '#475569' }} />
        </button>
        <h1 className={styles.windowTitle}>{reportConfig.title}</h1>

        {/* Export — only visible when data exists */}
        {hasData && (
          <div className={styles.windowActions}>
            <div className={styles.exportContainer}>
              <button
                className={styles.exportMainBtn}
                onClick={(e) => { e.stopPropagation(); setShowExportMenu(prev => !prev); }}
                disabled={generating}
              >
                <Download size={14} /> {generating ? 'Generating…' : 'Export'} <ChevronDown size={12} />
              </button>

              {showExportMenu && (
                <div className={styles.exportDropdown} onClick={e => e.stopPropagation()}>
                  <button
                    className={styles.exportDropItem}
                    onClick={() => { setShowPdfActions(true); setShowExportMenu(false); }}
                  >
                    <FileText size={14} /> PDF
                  </button>
                  <button className={styles.exportDropItem} onClick={handleExcelExport}>
                    <FileSpreadsheet size={14} /> Excel
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Tab content — filters + table */}
      {children}

      {/* PDF View/Download action modal */}
      {showPdfActions && (
        <div
          className={styles.pdfActionOverlay}
          onClick={() => setShowPdfActions(false)}
        >
          <div
            className={styles.pdfActionModal}
            onClick={e => e.stopPropagation()}
          >
            <h3>Export as PDF</h3>
            <p>How would you like to use this report?</p>
            <div className={styles.pdfActionBtns}>
              <button
                className={styles.pdfActionBtn}
                onClick={() => handlePdfAction('view')}
              >
                <Eye size={24} />
                View Report
              </button>
              <button
                className={styles.pdfActionBtn}
                onClick={() => handlePdfAction('download')}
              >
                <Download size={24} />
                Download
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
