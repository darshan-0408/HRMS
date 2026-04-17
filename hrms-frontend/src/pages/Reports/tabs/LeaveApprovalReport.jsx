import React, { useState, useEffect, useRef } from 'react';
import { useLazyQuery, useQuery } from '../../../api/apollo';
import { LEAVE_APPROVAL_REPORT } from '../../../api/reportQueries';
import { GET_DEPARTMENTS, GET_EMP_CATEGORIES } from '../../../api/settingsQueries';
import EmployeeNameCell from '../components/EmployeeNameCell';
import MonthPicker from '../../../components/MonthPicker/MonthPicker';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import SearchIcon from '@mui/icons-material/Search';
import dayjs from 'dayjs';
import styles from '../Reports.module.css';

const cap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '';
const fmtName = (emp) => `${emp.title ? emp.title + '. ' : ''}${cap(emp.firstName)} ${cap(emp.lastName)}`;
const fmtCell = (emp) => `${fmtName(emp)}\n${emp.empId}`;
const fmtDate = (d) => d ? dayjs(d).format('DD/MM/YYYY') : '—';
const fmtDateTime = (d) => d ? dayjs(d).format('DD/MM/YYYY hh:mm A') : '—';

const TABLE_COLUMNS = ['S.No', 'Employee Name', 'Desig / Dept', 'Leave Type', 'Leave Dates', 'No of Days', 'Requested At', 'Dept Admin Approved', 'Admin Approved'];

export default function LeaveApprovalReport({ onData, autoRun, onAutoRunConsumed }) {
  const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
  const isHOD = userData.role === 'hod';
  const onDataRef = useRef(onData);
  useEffect(() => { onDataRef.current = onData; }, [onData]);

  const [departmentId, setDepartmentId] = useState(isHOD ? (userData.departmentId || '') : '');
  const [leaveStatus, setLeaveStatus] = useState('');
  const [month, setMonth] = useState(dayjs().format('YYYY-MM'));
  const [empCategoryId, setEmpCategoryId] = useState('');
  const [empStatus, setEmpStatus] = useState('active');
  const [tableSearch, setTableSearch] = useState('');

  const { data: deptData } = useQuery(GET_DEPARTMENTS);
  const { data: catData } = useQuery(GET_EMP_CATEGORIES);
  const departments = deptData?.listDepartments || [];
  const categories = catData?.listEmployeeCategories || [];
  const deptName = departments.find(d => d._id === departmentId)?.deptName || '';

  const [fetchReport, { data, loading, called }] = useLazyQuery(LEAVE_APPROVAL_REPORT, { fetchPolicy: 'network-only' });
  const allRows = data?.leaveApprovalReport || [];

  // Client-side search filter over fetched rows
  const rows = tableSearch.trim()
    ? allRows.filter(r => {
        const term = tableSearch.toLowerCase();
        const name = fmtName(r.employee).toLowerCase();
        const empId = (r.employee.empId || '').toLowerCase();
        return name.includes(term) || empId.includes(term);
      })
    : allRows;

  const statusBadge = (s) => {
    const cls = { approved: styles.statusApproved, pending: styles.statusPending, rejected: styles.statusRejected, cancelled: styles.statusCancelled };
    return s ? <span className={`${styles.statusBadge} ${cls[s] || ''}`}>{s}</span> : '—';
  };

  useEffect(() => {
    if (autoRun) { handleRun(); onAutoRunConsumed?.(); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRun]);

  useEffect(() => {
    if (data !== undefined) {
      const r = data?.leaveApprovalReport || [];
      const renderPdfRow = (row, i) => [
        i + 1,
        fmtCell(row.employee),
        `${row.employee.designation || '—'} / ${row.employee.departmentShortName || row.employee.department || '—'}`,
        row.leaveType,
        `${fmtDate(row.fromDate)} - ${fmtDate(row.toDate)}`,
        row.totalDays,
        fmtDateTime(row.appliedOn),
        row.hodDecision || '—',
        row.adminDecision || '—',
      ];
      onDataRef.current({
        rows: r, columns: TABLE_COLUMNS, renderPdfRow,
        filterSummary: `Dept: ${deptName || 'All'} · Leave Status: ${leaveStatus || 'All'} · Month: ${month || 'All'} · Emp Status: ${empStatus}`,
        departmentId, departmentName: deptName,
        orientation: 'landscape',
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const handleRun = () => {
    let monthNum, yearNum;
    if (month) {
      const [y, m] = month.split('-');
      monthNum = parseInt(m);
      yearNum = parseInt(y);
    }
    fetchReport({
      variables: {
        departmentId: departmentId || undefined,
        leaveStatus: leaveStatus || undefined,
        month: monthNum || undefined,
        year: yearNum || undefined,
        empCategoryId: empCategoryId || undefined,
        empStatus: empStatus || undefined,
      },
    });
  };

  return (
    <div>
      {/* Filter panel — no search here */}
      <div className={styles.filterPanel}>
        <div className={styles.filterGroup}>
          <label className={styles.filterLabel}>Department</label>
          <select className={styles.filterInput} value={departmentId} onChange={e => setDepartmentId(e.target.value)} disabled={isHOD}>
            <option value="">All</option>
            {departments.map(d => <option key={d._id} value={d._id}>{d.deptName}</option>)}
          </select>
        </div>
        <div className={styles.filterGroup}>
          <label className={styles.filterLabel}>Leave Status</label>
          <select className={styles.filterInput} value={leaveStatus} onChange={e => setLeaveStatus(e.target.value)}>
            <option value="">All</option>
            <option value="pending">Pending</option><option value="approved">Approved</option>
            <option value="rejected">Rejected</option><option value="cancelled">Cancelled</option>
          </select>
        </div>
        <div className={styles.filterGroup}>
          <label className={styles.filterLabel}>Month</label>
          <MonthPicker value={month} onChange={setMonth} />
        </div>
        <div className={styles.filterGroup}>
          <label className={styles.filterLabel}>Emp Category</label>
          <select className={styles.filterInput} value={empCategoryId} onChange={e => setEmpCategoryId(e.target.value)}>
            <option value="">All</option>
            {categories.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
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

      {/* Table with search bar inside */}
      {called && (
        <div className="table-wrapper">
          {/* Compact search above table */}
          <div className={styles.tableSearchBar}>
            {tableSearch && (
              <span className={styles.tableSearchCount}>{rows.length} of {allRows.length}</span>
            )}
            <div className={styles.tableSearchWrap}>
              <SearchIcon style={{ fontSize: 18 }} className={styles.tableSearchIcon} />
              <input
                type="text"
                className={styles.tableSearchInput}
                placeholder="Search by name or ID…"
                value={tableSearch}
                onChange={e => setTableSearch(e.target.value)}
              />
            </div>
          </div>

          <table className="data-table">
            <thead>
              <tr>
                <th>S.No</th>
                <th>Employee Name</th>
                <th>Desig / Dept</th>
                <th>Leave Type</th>
                <th>Leave Dates</th>
                <th>No of Days</th>
                <th>Requested At</th>
                <th>Dept Admin Approved</th>
                <th>Admin Approved</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={9} style={{ textAlign: 'center', padding: 32, color: '#94a3b8' }}>Loading…</td></tr>
              ) : rows.length > 0 ? (
                rows.map((r, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    <td><EmployeeNameCell {...r.employee} /></td>
                    <td>{r.employee.designation || '—'} / {r.employee.departmentShortName || r.employee.department || '—'}</td>
                    <td>{r.leaveType}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(r.fromDate)} – {fmtDate(r.toDate)}</td>
                    <td style={{ textAlign: 'center' }}>{r.totalDays}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{fmtDateTime(r.appliedOn)}</td>
                    <td>{statusBadge(r.hodDecision)}</td>
                    <td>{statusBadge(r.adminDecision)}</td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan={9} style={{ textAlign: 'center', padding: 32, color: '#94a3b8' }}>No leave applications found for the selected filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
