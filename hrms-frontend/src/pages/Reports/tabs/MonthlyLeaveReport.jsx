import React, { useState, useEffect, useRef } from 'react';
import { useLazyQuery, useQuery } from '../../../api/apollo';
import { MONTHLY_LEAVE_REPORT } from '../../../api/reportQueries';
import { GET_DEPARTMENTS, GET_LEAVE_TYPES } from '../../../api/settingsQueries';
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
          borderRadius: '6px',
          backgroundColor: 'transparent',
          '& .MuiOutlinedInput-notchedOutline': { border: 'none' },
          '&:hover .MuiOutlinedInput-notchedOutline': { border: 'none' },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': { border: 'none', boxShadow: 'none' },
          '&:hover': { backgroundColor: '#eff6ff' },
          '&.Mui-focused': { backgroundColor: '#dbeafe' },
          transition: 'background-color 0.2s ease',
        },
      },
    },
    MuiInputBase: {
      styleOverrides: { root: { '&.Mui-focused': { outline: 'none', boxShadow: 'none' } } },
    },
  },
});

const cap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '';
const fmtName = (emp) => `${emp.title ? emp.title + '. ' : ''}${cap(emp.firstName)} ${cap(emp.lastName)}`;
const fmtCell = (emp) => `${fmtName(emp)}\n${emp.empId}`;

const TABLE_COLUMNS = ['S.No', 'Employee Name', 'Designation / Department', 'Leave Type', 'Applied', 'Balance'];

export default function MonthlyLeaveReport({ onData, autoRun, onAutoRunConsumed }) {
  const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
  const isHOD = userData.role === 'hod';
  const onDataRef = useRef(onData);
  useEffect(() => { onDataRef.current = onData; }, [onData]);

  const today = dayjs();
  const firstOfMonth = today.startOf('month');
  const [fromDate, setFromDate] = useState(firstOfMonth);
  const [toDate, setToDate] = useState(today);
  const [departmentId, setDepartmentId] = useState(isHOD ? (userData.departmentId || '') : '');
  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [empStatus, setEmpStatus] = useState('active');

  const { data: deptData } = useQuery(GET_DEPARTMENTS);
  const { data: ltData } = useQuery(GET_LEAVE_TYPES);
  const departments = deptData?.listDepartments || [];
  const leaveTypes = ltData?.listLeaveTypes || [];
  const deptName = departments.find(d => d._id === departmentId)?.deptName || '';

  const [fetchReport, { data, loading, called }] = useLazyQuery(MONTHLY_LEAVE_REPORT, { fetchPolicy: 'network-only' });
  const rows = data?.monthlyLeaveReport || [];

  // Auto-run on mount
  useEffect(() => {
    if (autoRun) {
      handleRun();
      onAutoRunConsumed?.();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRun]);

  // Push data payload upstream whenever data changes
  useEffect(() => {
    if (data !== undefined) {
      const r = data?.monthlyLeaveReport || [];
      const renderPdfRow = (row, i) => [
        i + 1, fmtCell(row.employee),
        `${row.employee.designation || '—'} / ${row.employee.department || '—'}`,
        row.leaveType, row.appliedLeaves, row.balanceLeaves,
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
    fetchReport({
      variables: {
        fromDate: fromDate.format('YYYY-MM-DD'),
        toDate: toDate.format('YYYY-MM-DD'),
        departmentId: departmentId || undefined,
        leaveTypeIds: leaveTypeId ? [leaveTypeId] : undefined,
        empStatus: empStatus || undefined,
      },
    });
  };

  return (
    <ThemeProvider theme={muiTheme}>
      <LocalizationProvider dateAdapter={AdapterDayjs}>
        <div>
          {/* Filters */}
          <div className={styles.filterPanel}>
            <div className={styles.filterGroup}>
              <label className={styles.filterLabel}>From Date</label>
              <MobileDatePicker
                format="DD/MM/YYYY"
                value={fromDate}
                onChange={(val) => val && setFromDate(val)}
                slotProps={{ textField: { size: 'small', fullWidth: true, InputProps: { readOnly: true }, className: styles.filterInput } }}
              />
            </div>
            <div className={styles.filterGroup}>
              <label className={styles.filterLabel}>To Date</label>
              <MobileDatePicker
                format="DD/MM/YYYY"
                value={toDate}
                onChange={(val) => val && setToDate(val)}
                slotProps={{ textField: { size: 'small', fullWidth: true, InputProps: { readOnly: true }, className: styles.filterInput } }}
              />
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
              <label className={styles.filterLabel}>Leave Type</label>
              <select className={styles.filterInput} value={leaveTypeId} onChange={e => setLeaveTypeId(e.target.value)}>
                <option value="">All</option>
                {leaveTypes.map(lt => <option key={lt._id} value={lt._id}>{lt.leaveName}</option>)}
              </select>
            </div>
            <div className={styles.filterGroup}>
              <label className={styles.filterLabel}>Status</label>
              <select className={styles.filterInput} value={empStatus} onChange={e => setEmpStatus(e.target.value)}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="all">All</option>
              </select>
            </div>
            <button className={styles.runBtn} onClick={handleRun} disabled={loading}>
              <PlayArrowIcon style={{ fontSize: 16, marginRight: 6 }} /> {loading ? 'Loading…' : 'Run Report'}
            </button>
          </div>

          {/* Table — always show headers after first call */}
      {called && (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>{TABLE_COLUMNS.map(col => <th key={col}>{col}</th>)}</tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={TABLE_COLUMNS.length} style={{ textAlign: 'center', padding: 32, color: '#94a3b8' }}>Loading…</td></tr>
              ) : rows.length > 0 ? (
                rows.map((r, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    <td><EmployeeNameCell {...r.employee} /></td>
                    <td>{r.employee.designation || '—'} / {r.employee.department || '—'}</td>
                    <td>{r.leaveType}</td>
                    <td>{r.appliedLeaves}</td>
                    <td>{r.balanceLeaves}</td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan={TABLE_COLUMNS.length} style={{ textAlign: 'center', padding: 32, color: '#94a3b8' }}>No records found for the selected filters.</td></tr>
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
