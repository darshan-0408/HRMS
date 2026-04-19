import styles from './EmployeeList.module.css';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, Filter, ChevronRight } from 'lucide-react';
import { useQuery } from '../../../api/apollo.js';
import { LIST_EMPLOYEES } from '../../../api/employeeQueries';
import { GET_DEPARTMENTS } from '../../../api/settingsQueries';
import { getStatusBadgeClass, formatStatus } from '../../../utils';
import Pagination from '../../../components/Pagination/Pagination';
import DeptBadge from '../../../components/DeptBadge/DeptBadge';
import { useCurrentUser } from '../../../utils/useCurrentUser';

export default function EmployeeList() {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [filters, setFilters] = useState({ departmentId: '', status: 'active' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const user = useCurrentUser();

  const { data, loading, error } = useQuery(LIST_EMPLOYEES, {
    variables: {
      filter: {
        search: searchTerm || undefined,
        departmentId: filters.departmentId || undefined,
        status: filters.status || undefined,
      },
      page,
      limit: pageSize,
    },
    fetchPolicy: 'cache-and-network',
  });

  const { data: deptData } = useQuery(GET_DEPARTMENTS);
  const departments = deptData?.listDepartments || [];

  const employees = data?.listEmployees?.employees || [];
  const total = data?.listEmployees?.total || 0;
  const totalPages = data?.listEmployees?.totalPages || 1;

  const handleFilterChange = (e) => {
    setFilters({ ...filters, [e.target.name]: e.target.value });
    setPage(1);
  };

  const hodDepartmentName = departments.find(d => d._id === user.departmentId)?.deptName || 'Your Department';

  return (
    <div className="page-wrapper">
      <div className="page-header">
        <h2 className="page-title">Employees</h2>
        {user.isHOD && <DeptBadge name={hodDepartmentName} />}
        {user.canManageEmployees && (
          <button className="btn btn-primary" onClick={() => navigate('/employees/add')}>
            <Plus size={16} /> Add Employee
          </button>
        )}
      </div>

      <div className="card" style={{ padding: 0 }}>
        <div className={styles.toolbar}>
          <div className="search-wrapper">
            <Search size={16} />
            <input
              type="text"
              className="search-input"
              placeholder="Search by name, ID, or email..."
              value={searchTerm}
              onChange={(e) => { setSearchTerm(e.target.value); setPage(1); }}
            />
          </div>

          <div className="filter-bar">
            <div className={styles.filterIcon}><Filter size={16} /> Filters</div>
            {!user.isHOD && (
              <select name="departmentId" className="filter-select" value={filters.departmentId} onChange={handleFilterChange}>
                <option value="">All Departments</option>
                {departments.map(d => <option key={d._id} value={d._id}>{d.deptName}</option>)}
              </select>
            )}
            <select name="status" className="filter-select" value={filters.status} onChange={handleFilterChange}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>

        {error && <p className="text-danger text-center py-4">Error: {error.message}</p>}

        <div className="table-wrapper" style={{ borderRadius: 0, border: 'none', boxShadow: 'none' }}>
          <table className="data-table actions-table">
            <thead>
              <tr>
                <th>Emp ID</th><th>Name</th><th>Department</th>
                <th>Designation</th><th>Mobile</th><th>Status</th><th></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={`skel-${i}`}>
                    <td><span className={styles.skeleton} style={{ width: 72 }} /></td>
                    <td><span className={styles.skeleton} style={{ width: 130 }} /></td>
                    <td><span className={styles.skeleton} style={{ width: 110 }} /></td>
                    <td><span className={styles.skeleton} style={{ width: 100 }} /></td>
                    <td><span className={styles.skeleton} style={{ width: 90 }} /></td>
                    <td><span className={styles.skeleton} style={{ width: 60, height: 22, borderRadius: 99 }} /></td>
                    <td style={{ textAlign: 'right', paddingRight: 16 }}><span className={styles.skeletonCircle} style={{ width: 36, height: 36 }} /></td>
                  </tr>
                ))
              ) : employees.length > 0 ? employees.map((emp) => (
                <tr key={emp._id}>
                  <td><span className="badge badge-active">{emp.empId}</span></td>
                  <td className="font-bold">{emp.name || `${emp.firstName} ${emp.lastName}`}</td>
                  <td>{emp.department?.deptName || '—'}</td>
                  <td>{emp.designation?.name || '—'}</td>
                  <td>{emp.mobile}</td>
                  <td><span className={`badge ${getStatusBadgeClass(emp.status)}`}>{formatStatus(emp.status)}</span></td>
                  <td style={{ textAlign: 'right', paddingRight: '16px' }}>
                    <button
                      className="btn-icon flex items-center justify-center"
                      style={{ borderRadius: '50%', width: '36px', height: '36px', padding: 0 }}
                      onClick={() => navigate(`/employees/${emp._id}`)}
                      title="View Details"
                    >
                      <ChevronRight size={18} />
                    </button>
                  </td>
                </tr>
              )) : (
                <tr><td colSpan="7"><p className="text-center text-muted py-4">No employees found.</p></td></tr>
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          page={page}
          totalPages={totalPages}
          onPageChange={setPage}
          total={total}
          pageSize={pageSize}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setPage(1);
          }}
        />
      </div>
    </div>
  );
}
