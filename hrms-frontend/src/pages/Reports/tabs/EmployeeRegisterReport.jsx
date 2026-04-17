import { useState, useEffect, useRef } from 'react';
import { useLazyQuery, useQuery } from '../../../api/apollo';
import { EMPLOYEE_REGISTER_REPORT } from '../../../api/reportQueries';
import { GET_DEPARTMENTS } from '../../../api/settingsQueries';
import EmployeeNameCell from '../components/EmployeeNameCell';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import dayjs from 'dayjs';
import styles from '../Reports.module.css';

const cap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '';
const fmtName = (emp) => `${emp.title ? emp.title + '. ' : ''}${cap(emp.firstName)} ${cap(emp.lastName)}`;
const fmtCell = (emp) => `${fmtName(emp)}\n${emp.empId}`;
const fmtDate = (d) => d ? dayjs(d).format('DD/MM/YYYY') : '—';

const TABLE_COLUMNS_UI = ['S.No', 'Employee Name', 'Department', 'Designation', 'Mobile', 'Email', 'Join Date', 'Status'];
const TABLE_COLUMNS_PDF = ['S.No', 'Employee Name', 'Designation', 'Mobile', 'Email', 'Join Date', 'Status'];

export default function EmployeeRegisterReport({ onData, autoRun, onAutoRunConsumed }) {
  const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
  const isHOD = userData.role === 'hod';
  const onDataRef = useRef(onData);
  useEffect(() => { onDataRef.current = onData; }, [onData]);

  const [selectedDeptIds, setSelectedDeptIds] = useState(isHOD ? [userData.departmentId] : []);
  const [empStatus, setEmpStatus] = useState('active');
  const [deptDropdownOpen, setDeptDropdownOpen] = useState(false);
  const deptDropdownRef = useRef(null);

  const { data: deptData } = useQuery(GET_DEPARTMENTS);
  const departments = deptData?.listDepartments || [];

  // Close dropdown on outside click
  useEffect(() => {
    if (!deptDropdownOpen) return;
    const handler = (e) => {
      if (deptDropdownRef.current && !deptDropdownRef.current.contains(e.target)) {
        setDeptDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [deptDropdownOpen]);

  const toggleDept = (id) => {
    setSelectedDeptIds(prev =>
      prev.includes(id) ? prev.filter(d => d !== id) : [...prev, id]
    );
  };

  const selectAllDepts = () => {
    if (selectedDeptIds.length === departments.length) {
      setSelectedDeptIds([]);
    } else {
      setSelectedDeptIds(departments.map(d => d._id));
    }
  };

  const deptLabel = () => {
    if (selectedDeptIds.length === 0) return 'All Departments';
    if (selectedDeptIds.length === departments.length) return 'All Departments';
    if (selectedDeptIds.length === 1) {
      return departments.find(d => d._id === selectedDeptIds[0])?.deptName || '1 Selected';
    }
    return `${selectedDeptIds.length} Departments`;
  };

  const selectedDeptNames = selectedDeptIds
    .map(id => departments.find(d => d._id === id)?.deptName)
    .filter(Boolean)
    .sort()
    .join(', ') || 'All';

  const [fetchReport, { data, loading, called }] = useLazyQuery(EMPLOYEE_REGISTER_REPORT, { fetchPolicy: 'network-only' });
  const rows = data?.employeeRegisterReport || [];

  const statusBadge = (s) => {
    const cls = { active: styles.statusApproved, inactive: styles.statusRejected };
    return <span className={`${styles.statusBadge} ${cls[s] || ''}`}>{s}</span>;
  };

  useEffect(() => {
    if (autoRun) { handleRun(); onAutoRunConsumed?.(); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRun]);

  useEffect(() => {
    if (data !== undefined) {
      const r = data?.employeeRegisterReport || [];
      const grouped = r.reduce((acc, curr) => {
        const dept = curr.employee.department || 'Unassigned';
        if (!acc[dept]) acc[dept] = [];
        acc[dept].push(curr);
        return acc;
      }, {});

      const sorted = Object.keys(grouped).sort();

      const groupedTables = sorted.map(dept => ({
        groupName: `${dept} (${grouped[dept].length} employees)`,
        columns: TABLE_COLUMNS_PDF,
        rows: grouped[dept]
      }));

      const renderPdfRow = (row, i) => [
        i + 1,
        fmtCell(row.employee),
        row.employee.designation || '—',
        row.mobile || '—',
        row.email || '—',
        fmtDate(row.doj),
        row.status || 'active',
      ];

      onDataRef.current({
        groupedTables,
        renderPdfRow,
        filterSummary: `Dept: ${selectedDeptNames} · Status: ${empStatus}`,
        departmentId: selectedDeptIds.length === 1 ? selectedDeptIds[0] : null,
        departmentName: selectedDeptIds.length === 1 ? selectedDeptNames : null,
        orientation: 'landscape'
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const handleRun = () => {
    const ids = selectedDeptIds.length > 0 && selectedDeptIds.length < departments.length
      ? selectedDeptIds
      : undefined;
    fetchReport({ variables: { departmentIds: ids, empStatus: empStatus || undefined } });
  };

  return (
    <div>
      <div className={styles.filterPanel}>
        <div className={styles.filterGroup} ref={deptDropdownRef} style={{ position: 'relative' }}>
          <label className={styles.filterLabel}>Department</label>
          <button
            type="button"
            className={styles.filterInput}
            onClick={() => !isHOD && setDeptDropdownOpen(prev => !prev)}
            disabled={isHOD}
            style={{
              textAlign: 'left', cursor: isHOD ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              minWidth: 180, background: 'var(--color-surface)',
            }}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{deptLabel()}</span>
            <span style={{ fontSize: 10, marginLeft: 6, opacity: .5 }}>▼</span>
          </button>
          {deptDropdownOpen && (
            <div style={{
              position: 'absolute', top: '100%', left: 0, zIndex: 50,
              background: 'var(--color-surface)', border: '1px solid var(--color-border)',
              borderRadius: 8, boxShadow: '0 8px 24px rgba(0,0,0,.12)',
              minWidth: 220, maxHeight: 260, overflowY: 'auto', marginTop: 4,
            }}>
              {/* Select All */}
              <label style={{
                display: 'flex', alignItems: 'center', gap: 8,
                padding: '8px 12px', cursor: 'pointer', fontSize: 13,
                fontWeight: 600, borderBottom: '1px solid var(--color-border)',
                color: 'var(--text-primary)',
              }}>
                <input
                  type="checkbox"
                  checked={selectedDeptIds.length === departments.length || selectedDeptIds.length === 0}
                  onChange={selectAllDepts}
                  style={{ accentColor: '#3b82f6' }}
                />
                Select All
              </label>
              {departments.map(d => (
                <label key={d._id} style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  padding: '7px 12px', cursor: 'pointer', fontSize: 13,
                  color: 'var(--text-primary)',
                  background: selectedDeptIds.includes(d._id) ? '#eff6ff' : 'transparent',
                }}>
                  <input
                    type="checkbox"
                    checked={selectedDeptIds.includes(d._id)}
                    onChange={() => toggleDept(d._id)}
                    style={{ accentColor: '#3b82f6' }}
                  />
                  {d.deptName}
                </label>
              ))}
            </div>
          )}
        </div>
        <div className={styles.filterGroup}>
          <label className={styles.filterLabel}>Emp Status</label>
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

      {called && (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>{TABLE_COLUMNS_UI.map(col => <th key={col}>{col}</th>)}</tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={TABLE_COLUMNS_UI.length} style={{ textAlign: 'center', padding: 32, color: '#94a3b8' }}>Loading…</td></tr>
              ) : rows.length > 0 ? rows.map((r, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td><EmployeeNameCell {...r.employee} /></td>
                  <td>{r.employee.department || '—'}</td>
                  <td>{r.employee.designation || '—'}</td>
                  <td>{r.mobile || '—'}</td>
                  <td>{r.email || '—'}</td>
                  <td>{fmtDate(r.doj)}</td>
                  <td>{statusBadge(r.status)}</td>
                </tr>
              )) : (
                <tr><td colSpan={TABLE_COLUMNS_UI.length} style={{ textAlign: 'center', padding: 32, color: '#94a3b8' }}>No employees found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
