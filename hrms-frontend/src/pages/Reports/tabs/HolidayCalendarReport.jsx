import { useState, useEffect, useRef } from 'react';
import { useLazyQuery } from '../../../api/apollo';
import { HOLIDAY_CALENDAR_REPORT } from '../../../api/reportQueries';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import dayjs from 'dayjs';
import styles from '../Reports.module.css';

const fmtDate = (d) => d ? dayjs(d).format('DD/MM/YYYY') : '—';
const TABLE_COLUMNS = ['S.No', 'Holiday Name', 'Date', 'Type', 'Description', 'Status'];

export default function HolidayCalendarReport({ onData, autoRun, onAutoRunConsumed }) {
  const onDataRef = useRef(onData);
  useEffect(() => { onDataRef.current = onData; }, [onData]);

  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);

  const [fetchReport, { data, loading, called }] = useLazyQuery(HOLIDAY_CALENDAR_REPORT, { fetchPolicy: 'network-only' });
  const rows = data?.holidayCalendarReport || [];

  const statusBadge = (s) => {
    const cls = { active: styles.statusApproved, cancelled: styles.statusRejected };
    const label = s.toLowerCase();
    return <span className={`${styles.statusBadge} ${cls[label] || ''}`}>{s}</span>;
  };

  useEffect(() => {
    if (autoRun) { handleRun(); onAutoRunConsumed?.(); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRun]);

  useEffect(() => {
    if (data !== undefined) {
      const r = data?.holidayCalendarReport || [];
      const renderPdfRow = (row, i) => [
        i + 1,
        row.name,
        fmtDate(row.date),
        row.type,
        row.description || '—',
        row.status || 'Active',
      ];
      onDataRef.current({
        rows: r, columns: TABLE_COLUMNS, renderPdfRow,
        filterSummary: `Year: ${year}`,
        departmentId: null, departmentName: null,
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const handleRun = () => {
    fetchReport({ variables: { year: parseInt(year, 10) } });
  };

  const years = Array.from({ length: 5 }, (_, i) => currentYear - 2 + i);

  return (
    <div>
      <div className={styles.filterPanel}>
        <div className={styles.filterGroup}>
          <label className={styles.filterLabel}>Year</label>
          <select className={styles.filterInput} value={year} onChange={e => setYear(e.target.value)}>
            {years.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <button className={styles.runBtn} onClick={handleRun} disabled={loading}>
          <PlayArrowIcon style={{ fontSize: 16, marginRight: 6 }} /> {loading ? 'Loading…' : 'Run Report'}
        </button>
      </div>

      {called && (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>{TABLE_COLUMNS.map(col => <th key={col}>{col}</th>)}</tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={TABLE_COLUMNS.length} style={{ textAlign: 'center', padding: 32, color: '#94a3b8' }}>Loading…</td></tr>
              ) : rows.length > 0 ? rows.map((r, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td className="font-semibold text-primary">{r.name}</td>
                  <td>{fmtDate(r.date)}</td>
                  <td>{r.type}</td>
                  <td>{r.description || '—'}</td>
                  <td>{statusBadge(r.status)}</td>
                </tr>
              )) : (
                <tr><td colSpan={TABLE_COLUMNS.length} style={{ textAlign: 'center', padding: 32, color: '#94a3b8' }}>No holidays found for {year}.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
