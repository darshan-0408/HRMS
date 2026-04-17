import React, { useState, useEffect, useRef } from 'react';
import { useLazyQuery, useQuery } from '../../../api/apollo';
import { LEAVE_BALANCE_REPORT } from '../../../api/reportQueries';
import { GET_DEPARTMENTS, GET_EMP_CATEGORIES, GET_LEAVE_TYPES } from '../../../api/settingsQueries';
import EmployeeNameCell from '../components/EmployeeNameCell';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import ClearIcon from '@mui/icons-material/Clear';
import styles from '../Reports.module.css';

const cap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '';
const fmtName = (emp) => `${emp.title ? emp.title + '. ' : ''}${cap(emp.firstName)} ${cap(emp.lastName)}`;
const fmtCell = (emp) => `${fmtName(emp)}\n${emp.empId}`;

export default function LeaveBalanceReport({ onData, autoRun, onAutoRunConsumed }) {
  const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
  const isHOD = userData.role === 'hod';
  const onDataRef = useRef(onData);
  useEffect(() => { onDataRef.current = onData; }, [onData]);

  const [departmentId, setDepartmentId] = useState(isHOD ? (userData.departmentId || '') : '');
  const [empCategoryId, setEmpCategoryId] = useState('');
  const [selectedLeaveTypes, setSelectedLeaveTypes] = useState([]);
  const [empStatus, setEmpStatus] = useState('active');
  const [leaveTypeCols, setLeaveTypeCols] = useState([]);

  const { data: deptData } = useQuery(GET_DEPARTMENTS);
  const { data: catData } = useQuery(GET_EMP_CATEGORIES);
  const { data: ltData } = useQuery(GET_LEAVE_TYPES);
  const departments = deptData?.listDepartments || [];
  const categories = catData?.listEmployeeCategories || [];
  const leaveTypes = ltData?.listLeaveTypes || [];
  const deptName = departments.find(d => d._id === departmentId)?.deptName || '';

  const [fetchReport, { data, loading, called }] = useLazyQuery(LEAVE_BALANCE_REPORT, { fetchPolicy: 'network-only' });
  const rows = data?.leaveBalanceReport || [];

  const getBalance = (balances, ltId) =>
    (balances || []).find(b => b.leaveTypeId === ltId)?.remaining ?? 0;

  useEffect(() => {
    if (autoRun) { handleRun(); onAutoRunConsumed?.(); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRun]);

  useEffect(() => {
    if (data !== undefined) {
      const r = data?.leaveBalanceReport || [];
      const ltMap = new Map();
      for (const row of r) {
        for (const bal of (row.balances || [])) {
          if (!ltMap.has(bal.leaveTypeId)) {
            ltMap.set(bal.leaveTypeId, { id: bal.leaveTypeId, code: bal.leaveCode, name: bal.leaveName });
          }
        }
      }
      const cols = Array.from(ltMap.values()).sort((a, b) => a.name.localeCompare(b.name));
      setLeaveTypeCols(cols);

      const columns = ['S.No', 'Employee Name', 'Designation / Department', ...cols.map(lt => lt.code || lt.name), 'Total'];
      const renderPdfRow = (row, i) => {
        const balances = cols.map(lt => getBalance(row.balances, lt.id));
        const total = balances.reduce((sum, v) => sum + v, 0);
        return [
          i + 1, fmtCell(row.employee),
          `${row.employee.designation || '—'} / ${row.employee.department || '—'}`,
          ...balances, total,
        ];
      };
      onDataRef.current({
        rows: r, columns, renderPdfRow,
        filterSummary: `Dept: ${deptName || 'All'} · Category: ${categories.find(c => c._id === empCategoryId)?.name || 'All'} · Status: ${empStatus}`,
        departmentId, departmentName: deptName,
        orientation: 'landscape',
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const toggleLeaveType = (id) => {
    setSelectedLeaveTypes(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const handleRun = () => {
    fetchReport({ variables: { departmentId: departmentId || undefined, empCategoryId: empCategoryId || undefined, leaveTypeIds: selectedLeaveTypes.length ? selectedLeaveTypes : undefined, empStatus: empStatus || undefined } });
  };

  const staticColumns = ['S.No', 'Employee Name', 'Designation / Department'];

  return (
    <div>
      <div className={styles.filterPanel}>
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
          <label className={styles.filterLabel}>Emp Category</label>
          <select className={styles.filterInput} value={empCategoryId} onChange={e => setEmpCategoryId(e.target.value)}>
            <option value="">All</option>
            {categories.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
          </select>
        </div>
        <div className={styles.filterGroup}>
          <label className={styles.filterLabel}>Leave Type</label>
          <select className={styles.filterInput} value="" onChange={e => { if (e.target.value) toggleLeaveType(e.target.value); }}>
            <option value="">{selectedLeaveTypes.length ? `${selectedLeaveTypes.length} selected` : 'All'}</option>
            {leaveTypes.map(lt => (
              <option key={lt._id} value={lt._id}>
                {selectedLeaveTypes.includes(lt._id) ? '✓ ' : ''}{lt.leaveName}
              </option>
            ))}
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

      {selectedLeaveTypes.length > 0 && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
          {selectedLeaveTypes.map(id => {
            const lt = leaveTypes.find(l => l._id === id);
            return (
              <span key={id} style={{ fontSize: 11, background: '#e0e7ff', color: '#3730a3', padding: '3px 8px', borderRadius: 12, display: 'flex', alignItems: 'center', gap: 4 }}>
                {lt?.leaveName || id}
                <button onClick={() => toggleLeaveType(id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#3730a3', fontSize: 14, lineHeight: 1 }}><ClearIcon style={{ fontSize: 12 }} /></button>
              </span>
            );
          })}
          <button onClick={() => setSelectedLeaveTypes([])} style={{ fontSize: 11, color: '#64748b', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}>Clear all</button>
        </div>
      )}

      {called && (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                {staticColumns.map(col => <th key={col}>{col}</th>)}
                {leaveTypeCols.map(lt => <th key={lt.id} title={lt.name}>{lt.code || lt.name}</th>)}
                {leaveTypeCols.length > 0 && <th>Total</th>}
                {leaveTypeCols.length === 0 && !loading && <th>Leave Balances</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={staticColumns.length + Math.max(leaveTypeCols.length, 1) + (leaveTypeCols.length > 0 ? 1 : 0)} style={{ textAlign: 'center', padding: 32, color: '#94a3b8' }}>Loading…</td></tr>
              ) : rows.length > 0 ? (
                rows.map((r, i) => {
                  const rowTotal = leaveTypeCols.reduce((sum, lt) => sum + getBalance(r.balances, lt.id), 0);
                  return (
                    <tr key={i}>
                      <td>{i + 1}</td>
                      <td><EmployeeNameCell {...r.employee} /></td>
                      <td>{r.employee.designation || '—'} / {r.employee.department || '—'}</td>
                      {leaveTypeCols.map(lt => (
                        <td key={lt.id} style={{ textAlign: 'center', fontWeight: 600 }}>
                          {getBalance(r.balances, lt.id)}
                        </td>
                      ))}
                      {leaveTypeCols.length > 0 && (
                        <td style={{ textAlign: 'center', fontWeight: 700, background: '#f1f5f9' }}>{rowTotal}</td>
                      )}
                    </tr>
                  );
                })
              ) : (
                <tr><td colSpan={staticColumns.length + Math.max(leaveTypeCols.length, 1) + (leaveTypeCols.length > 0 ? 1 : 0)} style={{ textAlign: 'center', padding: 32, color: '#94a3b8' }}>No employees found for the selected filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
