import React, { useState, useEffect, useRef } from 'react';
import { useLazyQuery, useQuery } from '../../../api/apollo';
import { MONTHLY_MOVEMENT_REPORT } from '../../../api/reportQueries';
import { GET_DEPARTMENTS } from '../../../api/settingsQueries';
import EmployeeNameCell from '../components/EmployeeNameCell';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import dayjs from 'dayjs';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { MobileDatePicker } from '@mui/x-date-pickers/MobileDatePicker';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import styles from '../Reports.module.css';

const muiTheme = createTheme({
  palette: { primary: { main: '#3b82f6' } },
  typography: { fontFamily: 'inherit' },
  components: {
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: '6px', backgroundColor: 'transparent',
          '& .MuiOutlinedInput-notchedOutline': { border: 'none' },
          '&:hover .MuiOutlinedInput-notchedOutline': { border: 'none' },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': { border: 'none', boxShadow: 'none' },
          '&:hover': { backgroundColor: '#eff6ff' },
          '&.Mui-focused': { backgroundColor: '#dbeafe' },
          transition: 'background-color 0.2s ease',
        },
      },
    },
    MuiInputBase: { styleOverrides: { root: { '&.Mui-focused': { outline: 'none', boxShadow: 'none' } } } },
  },
});

const cap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '';
const fmtName = (emp) => `${emp.title ? emp.title + '. ' : ''}${cap(emp.firstName)} ${cap(emp.lastName)}`;
const fmtCell = (emp) => `${fmtName(emp)}\n${emp.empId}`;
const fmtDate = (d) => d ? dayjs(d).format('DD/MM/YYYY') : '—';

const TABLE_COLUMNS = ['S.No', 'Employee Name', 'Designation / Department', 'Date', 'From', 'To', 'Status', 'Reason'];

export default function MonthlyMovementReport({ onData, autoRun, onAutoRunConsumed }) {
  const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
  const isHOD = userData.role === 'hod';
  const onDataRef = useRef(onData);
  useEffect(() => { onDataRef.current = onData; }, [onData]);

  const today = dayjs();
  const [fromDate, setFromDate] = useState(today.startOf('month'));
  const [toDate, setToDate] = useState(today);
  const [departmentId, setDepartmentId] = useState(isHOD ? (userData.departmentId || '') : '');
  const [movementStatus, setMovementStatus] = useState('');
  const [empStatus, setEmpStatus] = useState('active');

  const { data: deptData } = useQuery(GET_DEPARTMENTS);
  const departments = deptData?.listDepartments || [];
  const deptName = departments.find(d => d._id === departmentId)?.deptName || '';

  const [fetchReport, { data, loading, called }] = useLazyQuery(MONTHLY_MOVEMENT_REPORT, { fetchPolicy: 'network-only' });
  const rows = data?.monthlyMovementReport || [];

  const statusBadge = (s) => {
    const cls = { approved: styles.statusApproved, pending: styles.statusPending, rejected: styles.statusRejected, cancelled: styles.statusCancelled };
    return <span className={`${styles.statusBadge} ${cls[s] || ''}`}>{s}</span>;
  };

  useEffect(() => {
    if (autoRun) { handleRun(); onAutoRunConsumed?.(); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRun]);

  useEffect(() => {
    if (data !== undefined) {
      const r = data?.monthlyMovementReport || [];
      const renderPdfRow = (row, i) => [
        i + 1, fmtCell(row.employee),
        `${row.employee.designation || '—'} / ${row.employee.department || '—'}`,
        fmtDate(row.movementDate), row.startTime, row.endTime, row.status, row.reason,
      ];
      onDataRef.current({
        rows: r, columns: TABLE_COLUMNS, renderPdfRow,
        filterSummary: `Period: ${fromDate.format('DD/MM/YYYY')} to ${toDate.format('DD/MM/YYYY')} · Dept: ${deptName || 'All'} · Status: ${empStatus}`,
        departmentId, departmentName: deptName,
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const handleRun = () => {
    fetchReport({ variables: { fromDate: fromDate.format('YYYY-MM-DD'), toDate: toDate.format('YYYY-MM-DD'), departmentId: departmentId || undefined, movementStatus: movementStatus || undefined, empStatus: empStatus || undefined } });
  };

  return (
    <ThemeProvider theme={muiTheme}>
      <LocalizationProvider dateAdapter={AdapterDayjs}>
        <div>
          <div className={styles.filterPanel}>
            <div className={styles.filterGroup}>
              <label className={styles.filterLabel}>From Date</label>
              <MobileDatePicker format="DD/MM/YYYY" value={fromDate} onChange={(val) => val && setFromDate(val)}
                slotProps={{ textField: { size: 'small', fullWidth: true, InputProps: { readOnly: true }, className: styles.filterInput } }} />
            </div>
            <div className={styles.filterGroup}>
              <label className={styles.filterLabel}>To Date</label>
              <MobileDatePicker format="DD/MM/YYYY" value={toDate} onChange={(val) => val && setToDate(val)}
                slotProps={{ textField: { size: 'small', fullWidth: true, InputProps: { readOnly: true }, className: styles.filterInput } }} />
            </div>
            {!isHOD && (
              <div className={styles.filterGroup}>
                <label className={styles.filterLabel}>Department</label>
                <select className={styles.filterInput} value={departmentId} onChange={e => setDepartmentId(e.target.value)}>
                  <option value="">All</option>
                  {departments.map(d => <option key={d._id} value={d._id}>{d.deptName}</option>)}
                </select>
              </div>
            )}
            <div className={styles.filterGroup}>
              <label className={styles.filterLabel}>Movement Status</label>
              <select className={styles.filterInput} value={movementStatus} onChange={e => setMovementStatus(e.target.value)}>
                <option value="">All</option><option value="approved">Approved</option><option value="pending">Pending</option><option value="rejected">Rejected</option>
              </select>
            </div>
            <div className={styles.filterGroup}>
              <label className={styles.filterLabel}>Emp Status</label>
              <select className={styles.filterInput} value={empStatus} onChange={e => setEmpStatus(e.target.value)}>
                <option value="active">Active</option><option value="inactive">Inactive</option><option value="all">All</option>
              </select>
            </div>
            <button className={styles.runBtn} onClick={handleRun} disabled={loading}>
              <PlayArrowIcon style={{ fontSize: 16, marginRight: 6 }} /> {loading ? 'Loading…' : 'Run Report'}
            </button>
          </div>

          {called && (
            <div className="table-wrapper">
              <table className="data-table">
                <thead><tr>{TABLE_COLUMNS.map(col => <th key={col}>{col}</th>)}</tr></thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={TABLE_COLUMNS.length} style={{ textAlign: 'center', padding: 32, color: '#94a3b8' }}>Loading…</td></tr>
                  ) : rows.length > 0 ? (
                    rows.map((r, i) => (
                      <tr key={i}>
                        <td>{i + 1}</td>
                        <td><EmployeeNameCell {...r.employee} /></td>
                        <td>{r.employee.designation || '—'} / {r.employee.department || '—'}</td>
                        <td>{fmtDate(r.movementDate)}</td>
                        <td>{r.startTime}</td>
                        <td>{r.endTime}</td>
                        <td>{statusBadge(r.status)}</td>
                        <td>{r.reason}</td>
                      </tr>
                    ))
                  ) : (
                    <tr><td colSpan={TABLE_COLUMNS.length} style={{ textAlign: 'center', padding: 32, color: '#94a3b8' }}>No movement records for the selected period.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </LocalizationProvider>
    </ThemeProvider>
  );
}
