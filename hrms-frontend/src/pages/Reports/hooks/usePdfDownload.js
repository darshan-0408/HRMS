import { useCallback, useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

/**
 * Helper: load an image URL as a base64 data URL.
 */
function loadImageAsBase64(url) {
  return new Promise((resolve) => {
    if (!url) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/**
 * usePdfDownload — Generates a proper paginated A4 PDF.
 *
 * generatePdf({
 *   columns, rows, renderPdfRow,
 *   reportTitle, filterSummary,
 *   orgName, institutionName, address, logoUrl,
 *   departmentId, departmentName,
 *   orientation: 'portrait' | 'landscape',
 *   mode: 'view' | 'download'
 * })
 */
export default function usePdfDownload() {
  const [generating, setGenerating] = useState(false);

  const generatePdf = useCallback(async ({
    columns, rows, renderPdfRow, groupedTables, reportTitle, filterSummary,
    userRole, hodName, hodDeptName,
    orgName = '', institutionName = '', address = '', logoUrl = '',
    departmentId, departmentName = '',
    orientation = 'portrait',
    mode = 'download'
  }) => {
    setGenerating(true);

    try {
      const logoBase64 = await loadImageAsBase64(logoUrl);

      const doc = new jsPDF(orientation === 'landscape' ? 'l' : 'p', 'mm', 'a4');
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 14;

      // ── Header (every page) ──
      const drawHeader = () => {
        let cursorY = 10;

        // Logo on the left
        if (logoBase64) {
          try {
            doc.addImage(logoBase64, 'PNG', margin, cursorY - 2, 14, 14);
          } catch { /* skip */ }
        }

        // Organization name (smaller, above college name)
        if (orgName) {
          doc.setFontSize(9);
          doc.setFont('helvetica', 'normal');
          doc.setTextColor(100);
          doc.text(orgName, pageWidth / 2, cursorY + 1, { align: 'center' });
          doc.setTextColor(0);
          cursorY += 5;
        }

        // Institution / College name
        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(0);
        doc.text(institutionName || 'Institution', pageWidth / 2, cursorY + 2, { align: 'center' });
        cursorY += 6;

        // Address
        if (address) {
          doc.setFontSize(8);
          doc.setFont('helvetica', 'normal');
          doc.setTextColor(80);
          doc.text(address, pageWidth / 2, cursorY + 1, { align: 'center' });
          doc.setTextColor(0);
          cursorY += 5;
        }

        // ── Divider line (right after address) ──
        cursorY += 1;
        doc.setDrawColor(180);
        doc.setLineWidth(0.4);
        doc.line(margin, cursorY, pageWidth - margin, cursorY);
        cursorY += 4;

        // Report title (below the line)
        doc.setFontSize(11);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(0);
        doc.text(reportTitle, pageWidth / 2, cursorY + 1, { align: 'center' });
        cursorY += 6;

        // Filter summary — vertical key: value lines, dark text
        if (filterSummary) {
          const pairs = filterSummary.split(' · ');
          doc.setFontSize(8);
          pairs.forEach((item) => {
            const colonIdx = item.indexOf(': ');
            const label = colonIdx >= 0 ? item.slice(0, colonIdx).trim() : item.trim();
            const value = colonIdx >= 0 ? item.slice(colonIdx + 2).trim() : '';

            // Label in bold
            doc.setFont('helvetica', 'bold');
            doc.setTextColor(30, 41, 59); // #1e293b
            doc.text(label + ': ', margin, cursorY);

            // Value in normal weight
            const labelW = doc.getTextWidth(label + ': ');
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(0);
            doc.text(value || '—', margin + labelW, cursorY);

            cursorY += 4.5;
          });
          cursorY += 1;
        }

        return cursorY + 1;
      };

      // ── Footer (every page) ──
      const drawFooter = (pageNum, totalPages) => {
        doc.setFontSize(7);
        doc.setFont('helvetica', 'italic');
        doc.setTextColor(150);
        const now = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
        doc.text(`Generated: ${now}`, margin, pageHeight - 8);
        doc.text(`Page ${pageNum} of ${totalPages}`, pageWidth - margin, pageHeight - 8, { align: 'right' });
        doc.text('Uni ERP by Uni Labs Pvt. Ltd.', pageWidth / 2, pageHeight - 8, { align: 'center' });
        doc.setTextColor(0);
      };

      // ── First page header ──
      const tableStartY = drawHeader();

      // ── Track finalY ──
      let lastFinalY = tableStartY;

      const runAutoTable = (tableData, startY) => {
        autoTable(doc, {
          head: [tableData.columns || columns],
          body: tableData.rows,
          startY: startY,
          margin: { left: margin, right: margin, bottom: 45 },
          styles: {
            fontSize: 7.5,
            cellPadding: 2.5,
            lineColor: [220, 220, 220],
            lineWidth: 0.2,
            overflow: 'linebreak',
            valign: 'middle',
            textColor: [0, 0, 0],
          },
          headStyles: {
            fillColor: [59, 130, 246],
            textColor: 255,
            fontStyle: 'bold',
            fontSize: 7.5,
            halign: 'center',
          },
          alternateRowStyles: {
            fillColor: [248, 250, 252],
          },
          columnStyles: {
            0: { halign: 'center', cellWidth: 12 },
          },
          didDrawPage: (data) => {
            if (data.pageNumber > 1 && data.cursor.y - data.settings.margin.top < 10) {
              drawHeader();
            }
          },
        });
        lastFinalY = doc.lastAutoTable.finalY || doc.autoTable.previous.finalY;
      };

      // Helper: render a group of rows as a separate section (heading + table)
      const renderDeptSection = (deptName, deptRows, cols, renderFn, startIdx) => {
        let currentY = lastFinalY + 8;
        if (currentY > pageHeight - 30) {
          doc.addPage();
          currentY = drawHeader();
        }

        // Department heading — bold, like "Civil Engineering (2 employees)"
        doc.setFontSize(10);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(30, 41, 59); // #1e293b
        const heading = `${deptName} (${deptRows.length} ${deptRows.length === 1 ? 'employee' : 'employees'})`;
        doc.text(heading, margin, currentY + 4);
        doc.setTextColor(0);

        // Table rows for this department
        let idx = startIdx;
        const tRows = deptRows.map((row) => {
          const cells = renderFn(row, idx++);
          return cells.map(c => (typeof c === 'string' ? c : (c ?? '').toString()));
        });

        runAutoTable({ rows: tRows, columns: cols }, currentY + 7);
        return idx;
      };

      if (groupedTables) {
        // Already structured as grouped tables (e.g. EmployeeRegisterReport)
        groupedTables.forEach((grp, idx) => {
          let currentY = lastFinalY + (idx === 0 ? 0 : 10);
          if (currentY > pageHeight - 30) {
            doc.addPage();
            currentY = drawHeader();
          }
          doc.setFontSize(10);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(30, 41, 59);
          doc.text(grp.groupName, margin, currentY + 4);
          doc.setTextColor(0);

          const tRows = grp.rows.map((row, i) => {
            const cells = renderPdfRow ? renderPdfRow(row, i) : row;
            return cells.map(c => (typeof c === 'string' ? c : (c ?? '').toString()));
          });

          runAutoTable({ rows: tRows, columns: grp.columns }, currentY + 7);
        });
      } else {
        // Check if we should auto-group by department
        const shouldGroupByDept = !departmentId && rows.length > 0 && rows.some(r => r?.employee?.department);

        if (shouldGroupByDept) {
          // Group rows by department
          const grouped = {};
          rows.forEach(row => {
            const dept = row.employee?.department || 'Unassigned';
            if (!grouped[dept]) grouped[dept] = [];
            grouped[dept].push(row);
          });
          const deptNames = Object.keys(grouped).sort();

          // Set lastFinalY to tableStartY for the first section
          lastFinalY = tableStartY - 8; // offset so first section starts at tableStartY
          let globalIdx = 0;

          deptNames.forEach(dept => {
            globalIdx = renderDeptSection(dept, grouped[dept], columns, renderPdfRow, globalIdx);
          });
        } else {
          // Single flat table
          const tableRows = rows.map((row, i) => {
            const cells = renderPdfRow(row, i);
            return cells.map(c => (typeof c === 'string' ? c : (c ?? '').toString()));
          });
          runAutoTable({ rows: tableRows, columns }, tableStartY);
        }
      }

      // ── Signatory ──
      let sigY = lastFinalY + 30;

      if (sigY + 15 > pageHeight - 20) {
        doc.addPage();
        drawHeader();
        sigY = 60;
      }

      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(0);

      const showHodSignature = userRole !== 'admin' && userRole !== 'owner' && userRole !== 'super-admin';

      if ((departmentId || hodDeptName) && showHodSignature) {
        // HOD Signature (Left side)
        const finalDeptName = departmentName || hodDeptName || 'Department';

        doc.setFontSize(9);
        doc.setFont('helvetica', 'bold');
        doc.text(hodName || 'Department Head', margin, sigY);

        doc.setFontSize(8);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(80);
        doc.text(`HoD . ${finalDeptName}`, margin, sigY + 4);
        doc.text(institutionName || '', margin, sigY + 8);
        doc.setTextColor(0);
      }

      // Principal Signature (Right side)
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text('Principal', pageWidth - margin, sigY, { align: 'right' });

      if (institutionName) {
        doc.setFontSize(8);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(80);
        doc.text(institutionName, pageWidth - margin, sigY + 4, { align: 'right' });
        doc.setTextColor(0);
      }

      // ── Footers on all pages ──
      const totalPages = doc.internal.getNumberOfPages();
      for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        drawFooter(i, totalPages);
      }

      // ── Output ──
      if (mode === 'view') {
        const blob = doc.output('blob');
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
      } else {
        const filename = `${reportTitle.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`;
        doc.save(filename);
      }
    } catch (err) {
      console.error('PDF generation failed:', err);
      alert('Failed to generate PDF. Please try again.');
    } finally {
      setGenerating(false);
    }
  }, []);

  return { generating, generatePdf };
}
