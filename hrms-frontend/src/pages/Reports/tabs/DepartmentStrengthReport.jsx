import { useEffect, useRef } from 'react';
import { useQuery } from '../../../api/apollo';
import { DEPARTMENT_STRENGTH_REPORT } from '../../../api/reportQueries';
import styles from '../Reports.module.css';

const TABLE_COLUMNS = ['S.No', 'Department Name', 'Total Employees', 'Active', 'Inactive', 'Head of Department'];

export default function DepartmentStrengthReport({ onData }) {
  const onDataRef = useRef(onData);
  useEffect(() => { onDataRef.current = onData; }, [onData]);

  const { data, loading } = useQuery(DEPARTMENT_STRENGTH_REPORT, { fetchPolicy: 'network-only' });
  const rows = data?.departmentStrengthReport || [];

  useEffect(() => {
    if (data !== undefined) {
      const r = data?.departmentStrengthReport || [];
      const renderPdfRow = (row, i) => [
        i + 1,
        row.departmentName,
        row.totalEmployees,
        row.activeEmployees,
        row.inactiveEmployees,
        row.hodName ? `${row.hodName}${row.hodEmpId ? `\n(${row.hodEmpId})` : ''}` : '—'
      ];
      onDataRef.current({
        rows: r, columns: TABLE_COLUMNS, renderPdfRow,
        filterSummary: `All Departments`,
        departmentId: null, departmentName: null,
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  return (
    <div>
      <div className="table-wrapper" style={{ marginTop: '20px' }}>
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
                <td className="font-semibold text-primary">{r.departmentName}</td>
                <td style={{ textAlign: 'center', fontWeight: 'bold' }}>{r.totalEmployees}</td>
                <td style={{ textAlign: 'center', color: '#16a34a' }}>{r.activeEmployees}</td>
                <td style={{ textAlign: 'center', color: '#dc2626' }}>{r.inactiveEmployees}</td>
                <td>
                  {r.hodName ? (
                    <div>
                      <div style={{ fontWeight: 500 }}>{r.hodName}</div>
                      {r.hodEmpId && <div style={{ fontSize: '0.8em', color: '#94a3b8', marginTop: 2 }}>{r.hodEmpId}</div>}
                    </div>
                  ) : <span className="text-muted">—</span>}
                </td>
              </tr>
            )) : (
              <tr><td colSpan={TABLE_COLUMNS.length} style={{ textAlign: 'center', padding: 32, color: '#94a3b8' }}>No departments found.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
