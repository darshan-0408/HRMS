import styles from './Approvals.module.css';
import { useState } from 'react';
import { Filter, Search, CheckSquare, AlertCircle } from 'lucide-react';
import { useQuery, useMutation } from '../../api/apollo.js';
import { GET_APPROVALS } from '../../api/approvalQueries.js';
import { UPDATE_LEAVE_STATUS } from '../../api/leaveQueries.js';
import { UPDATE_MOVEMENT_STATUS } from '../../api/movementQueries.js';
import { GET_DEPARTMENTS } from '../../api/settingsQueries.js';
import { getStatusBadgeClass, formatStatus } from '../../utils';
import Pagination from '../../components/Pagination/Pagination';
import TableSkeleton from '../../components/TableSkeleton/TableSkeleton';
import LeaveDetailsSlider from '../../components/LeaveDetailsSlider/LeaveDetailsSlider';
import MovementDetailsSlider from '../../components/MovementDetailsSlider/MovementDetailsSlider';
import { useCurrentUser } from '../../utils/useCurrentUser';
import Modal from '../../components/Modal/Modal';
import DeptBadge from '../../components/DeptBadge/DeptBadge';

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

  const [isApprovalModalOpen, setIsApprovalModalOpen] = useState(false);
  const [approvalAction, setApprovalAction] = useState({ type: '', target: '', item: null });
  const [approvalRemarks, setApprovalRemarks] = useState('');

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
    onCompleted: () => {
      setIsApprovalModalOpen(false);
      setApprovalRemarks('');
      setApprovalAction({ type: '', target: '', item: null });
      setIsLeaveSliderOpen(false);
      refetch();
    },
    onError: err => alert(err.message)
  });

  const [updateMovementStatus, { loading: approvingMovement }] = useMutation(UPDATE_MOVEMENT_STATUS, {
    onCompleted: () => {
      setIsApprovalModalOpen(false);
      setApprovalRemarks('');
      setApprovalAction({ type: '', target: '', item: null });
      setIsMovementSliderOpen(false);
      refetch();
    },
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

  const handleLeaveApprove = (leave) => {
    setApprovalAction({ type: 'approved', target: 'leave', item: leave });
    setApprovalRemarks('');
    setIsApprovalModalOpen(true);
  };

  const handleLeaveReject = (leave) => {
    setApprovalAction({ type: 'rejected', target: 'leave', item: leave });
    setApprovalRemarks('');
    setIsApprovalModalOpen(true);
  };

  const handleMovementApprove = (movement) => {
    setApprovalAction({ type: 'approved', target: 'movement', item: movement });
    setApprovalRemarks('');
    setIsApprovalModalOpen(true);
  };

  const handleMovementReject = (movement) => {
    setApprovalAction({ type: 'rejected', target: 'movement', item: movement });
    setApprovalRemarks('');
    setIsApprovalModalOpen(true);
  };

  const submitApprovalAction = async () => {
    if (approvalAction.target === 'leave') {
      const role = user.isHOD ? 'deptAdmin' : 'admin';
      await updateLeaveStatus({ variables: { id: approvalAction.item._id, status: approvalAction.type, role, remarks: approvalRemarks || undefined } });
    } else {
      const role = user.isHOD ? 'hodApproval' : 'admin';
      await updateMovementStatus({ variables: { id: approvalAction.item._id, status: approvalAction.type, role, remarks: approvalRemarks || undefined } });
    }
  };

  const canApprove = user.canApproveAsHOD || user.canApproveAsAdmin;

  const hodDepartmentName = departments.find(d => d._id === user.departmentId)?.deptName || 'Your Department';

  return (
    <div className="page-wrapper">
      <div className="page-header">
        <h2 className="page-title">Approvals</h2>
        {user.isHOD && <DeptBadge name={hodDepartmentName} />}
      </div>

      {/* Toolbar + Table fused into one card */}
      <div className="card" style={{ padding: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '12px', padding: '12px 16px', borderBottom: '1px solid var(--color-border)' }}>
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
          <div className="filter-bar" style={{ marginLeft: 'auto', flexWrap: 'wrap' }}>
            <div className={styles.filterIcon}><Filter size={16} /> Filters</div>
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
                <TableSkeleton cols={7} rows={8} avatarCol={2} badgeCol={6} />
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
        approving={approvingMovement || isApprovalModalOpen}
        currentUserRole={user.role}
      />

      {/* Approval / Rejection Modal */}
      <Modal
        isOpen={isApprovalModalOpen}
        onClose={() => setIsApprovalModalOpen(false)}
        title={approvalAction.type === 'approved' ? `Approve ${approvalAction.target === 'leave' ? 'Leave' : 'Movement'}` : `Reject ${approvalAction.target === 'leave' ? 'Leave' : 'Movement'}`}
        size="sm"
        footer={null}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {approvalAction.type === 'approved' ? (
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '14px' }}>
              Are you sure you want to approve this {approvalAction.target === 'leave' ? 'leave application' : 'movement request'}?
            </p>
          ) : (
            <div className="form-group">
              <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <AlertCircle size={14} /> Reason for Rejection
              </label>
              <textarea
                className="form-textarea"
                rows="3"
                placeholder="Enter reason for rejection..."
                value={approvalRemarks}
                onChange={(e) => setApprovalRemarks(e.target.value)}
                required
              ></textarea>
              <span style={{ fontSize: '12px', color: '#ef4444' }}>* Reason is mandatory for rejections</span>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
            <button className="btn btn-secondary" onClick={() => setIsApprovalModalOpen(false)}>Cancel</button>
            <button
              className="btn btn-primary"
              style={approvalAction.type === 'rejected' ? { background: '#ef4444', borderColor: '#ef4444' } : {}}
              onClick={submitApprovalAction}
              disabled={(approvingLeave || approvingMovement) || (approvalAction.type === 'rejected' && !approvalRemarks.trim())}
            >
              {(approvingLeave || approvingMovement) ? 'Saving...' : (approvalAction.type === 'approved' ? 'Yes, Approve' : 'Reject')}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
