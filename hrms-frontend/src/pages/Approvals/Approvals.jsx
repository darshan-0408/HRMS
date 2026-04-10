import styles from './Approvals.module.css';
import { useState } from 'react';
import { Filter, Search, CheckSquare } from 'lucide-react';
import { useQuery, useMutation } from '../../api/apollo.js';
import { GET_APPROVALS } from '../../api/approvalQueries.js';
import { UPDATE_LEAVE_STATUS } from '../../api/leaveQueries.js';
import { UPDATE_MOVEMENT_STATUS } from '../../api/movementQueries.js';
import { GET_DEPARTMENTS } from '../../api/settingsQueries.js';
import { getStatusBadgeClass, formatStatus } from '../../utils';
import Pagination from '../../components/Pagination';
import LeaveDetailsSlider from '../../components/LeaveDetailsSlider/LeaveDetailsSlider';
import MovementDetailsSlider from '../../components/MovementDetailsSlider/MovementDetailsSlider';
import { useCurrentUser } from '../../utils/useCurrentUser';

const DEFAULT_PAGE_SIZE = 10;

export default function Approvals() {
  const user = useCurrentUser();

  const [filters, setFilters] = useState({ search: '', department: '', status: '', approvalType: 'all' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [selectedLeave, setSelectedLeave] = useState(null);
  const [selectedMovement, setSelectedMovement] = useState(null);
  const [isLeaveSliderOpen, setIsLeaveSliderOpen] = useState(false);
  const [isMovementSliderOpen, setIsMovementSliderOpen] = useState(false);

  const { data: deptData } = useQuery(GET_DEPARTMENTS);
  const departments = deptData?.listDepartments || [];

  const { data, loading, refetch } = useQuery(GET_APPROVALS, {
    variables: {
      filters: {
        ...(filters.search && { search: filters.search }),
        // HOD dept is auto-scoped by backend; only show dept filter for admin/owner
        ...(!user.isHOD && filters.department && { department: filters.department }),
        ...(filters.status && { status: filters.status }),
        ...(filters.approvalType !== 'all' && { approvalType: filters.approvalType }),
      },
      page,
      limit: pageSize,
    },
    fetchPolicy: 'cache-and-network',
  });

  const [updateLeaveStatus, { loading: approvingLeave }] = useMutation(UPDATE_LEAVE_STATUS, {
    onCompleted: () => { setIsLeaveSliderOpen(false); refetch(); },
    onError: err => alert(err.message)
  });

  const [updateMovementStatus, { loading: approvingMovement }] = useMutation(UPDATE_MOVEMENT_STATUS, {
    onCompleted: () => { setIsMovementSliderOpen(false); refetch(); },
    onError: err => alert(err.message)
  });

  const approvals = data?.approvals?.data || [];
  const totalItems = data?.approvals?.total || 0;
  const totalPages = data?.approvals?.totalPages || 1;

  const handleRowClick = (item) => {
    if (item.type === 'leave') {
      setSelectedLeave(item.leaveData);
      setIsLeaveSliderOpen(true);
    } else {
      setSelectedMovement(item.movementData);
      setIsMovementSliderOpen(true);
    }
  };

  const handleLeaveApprove = async (leave) => {
    const role = user.isHOD ? 'deptAdmin' : 'admin';
    await updateLeaveStatus({ variables: { id: leave._id, status: 'approved', role } });
  };

  const handleLeaveReject = async (leave) => {
    const role = user.isHOD ? 'deptAdmin' : 'admin';
    await updateLeaveStatus({ variables: { id: leave._id, status: 'rejected', role } });
  };

  const handleMovementApprove = async (movement) => {
    await updateMovementStatus({ variables: { id: movement._id, status: 'approved' } });
  };

  const handleMovementReject = async (movement) => {
    await updateMovementStatus({ variables: { id: movement._id, status: 'rejected' } });
  };

  const canApprove = user.canApproveAsHOD || user.canApproveAsAdmin;

  return (
    <div className="page-wrapper">
      <div className="page-header">
        <h2 className="page-title">Approvals</h2>
        {user.isHOD && (
          <span className="badge badge-active" style={{ fontSize: '12px', padding: '4px 12px' }}>
            Dept: Your Department
          </span>
        )}
      </div>

      {/* Toolbar */}
      <div className={styles.toolbar}>
        {/* Search: HOD doesn't need it (dept-scoped), but still useful for admin */}
        {!user.isHOD && (
          <div className="search-wrapper">
            <Search size={16} />
            <input
              type="text"
              className="search-input"
              placeholder="Search employee..."
              value={filters.search}
              onChange={(e) => { setFilters({ ...filters, search: e.target.value }); setPage(1); }}
            />
          </div>
        )}

        <div className="filter-bar">
          <div className={styles.filterIcon}><Filter size={16} /> Filters</div>

          {/* Department filter only for admin/owner */}
          {!user.isHOD && (
            <select className="filter-select" value={filters.department}
              onChange={(e) => { setFilters({ ...filters, department: e.target.value }); setPage(1); }}>
              <option value="">All Departments</option>
              {departments.map(d => <option key={d._id} value={d.deptName}>{d.deptName}</option>)}
            </select>
          )}

          <select className="filter-select" value={filters.approvalType}
            onChange={(e) => { setFilters({ ...filters, approvalType: e.target.value }); setPage(1); }}>
            <option value="all">All Types</option>
            <option value="leave">Leave</option>
            <option value="movement">Movement</option>
          </select>

          <select className="filter-select" value={filters.status}
            onChange={(e) => { setFilters({ ...filters, status: e.target.value }); setPage(1); }}>
            <option value="">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="card" style={{ padding: 0 }}>
        <div className="table-wrapper" style={{ border: 'none', borderRadius: 0, boxShadow: 'none' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Type</th>
                <th>Emp ID</th>
                <th>Employee Name</th>
                <th>Department</th>
                <th>Request Type</th>
                <th>Requested On</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="7" style={{ textAlign: 'center', padding: '24px' }}>Loading...</td></tr>
              ) : approvals.length > 0 ? (
                approvals.map((item) => (
                  <tr key={item._id} className="clickable" onClick={() => handleRowClick(item)}>
                    <td>
                      <span className={`badge ${item.type === 'leave' ? 'badge-active' : 'badge-inactive'}`}>
                        {item.type === 'leave' ? 'Leave' : 'Movement'}
                      </span>
                    </td>
                    <td className="font-medium text-muted">{item.empId}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div className="avatar">{item.empName?.charAt(0) || '-'}</div>
                        <span className="font-semibold">{item.empName}</span>
                      </div>
                    </td>
                    <td>{item.department}</td>
                    <td>{item.approvalType}</td>
                    <td>{item.requestedDate}</td>
                    <td><span className={`badge ${getStatusBadgeClass(item.status)}`}>{formatStatus(item.status)}</span></td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7">
                    <div className="empty-state">
                      <CheckSquare size={32} />
                      <p>No approval requests found.</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          page={page}
          totalPages={totalPages}
          total={totalItems}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(newSize) => { setPageSize(newSize); setPage(1); }}
        />
      </div>

      {/* Leave Detail Slider with Approval Actions */}
      <LeaveDetailsSlider
        isOpen={isLeaveSliderOpen}
        onClose={() => setIsLeaveSliderOpen(false)}
        leave={selectedLeave}
        showActions={false}
        showApprovalActions={canApprove}
        onApprove={handleLeaveApprove}
        onReject={handleLeaveReject}
        approving={approvingLeave}
        currentUserRole={user.role}
      />

      {/* Movement Detail Slider with Approval Actions */}
      <MovementDetailsSlider
        isOpen={isMovementSliderOpen}
        onClose={() => setIsMovementSliderOpen(false)}
        movement={selectedMovement}
        showActions={false}
        showApprovalActions={canApprove}
        onApprove={handleMovementApprove}
        onReject={handleMovementReject}
        approving={approvingMovement}
        currentUserRole={user.role}
      />
    </div>
  );
}
