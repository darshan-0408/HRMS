import styles from './MovementRegister.module.css';
import { useState, useCallback } from 'react';
import { Search, Filter, ArrowRightLeft, CheckCircle, XCircle, AlertCircle, Clock } from 'lucide-react';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { useQuery, useMutation } from '../../api/apollo.js';
import { GET_MOVEMENTS, UPDATE_MOVEMENT, CANCEL_MOVEMENT, UPDATE_MOVEMENT_STATUS } from '../../api/movementQueries.js';
import { GET_DEPARTMENTS } from '../../api/settingsQueries.js';
import { getStatusBadgeClass, formatStatus } from '../../utils';
import Pagination from '../../components/Pagination';
import TableSkeleton from '../../components/TableSkeleton/TableSkeleton';
import MonthPicker from '../../components/MonthPicker/MonthPicker';
import MovementDetailsSlider from '../../components/MovementDetailsSlider/MovementDetailsSlider';
import Modal from '../../components/Modal';
import { useCurrentUser } from '../../utils/useCurrentUser';
import DeptBadge from '../../components/DeptBadge/DeptBadge';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { TimePicker } from '@mui/x-date-pickers/TimePicker';
import { renderTimeViewClock } from '@mui/x-date-pickers/timeViewRenderers';
import { ThemeProvider, createTheme } from '@mui/material/styles';

const muiTheme = createTheme({
  palette: { primary: { main: '#3b82f6' } },
  typography: { fontFamily: 'inherit' },
  components: {
    MuiOutlinedInput: {
      styleOverrides: {
        root: { borderRadius: '12px', backgroundColor: '#f8fafc', '& .MuiOutlinedInput-notchedOutline': { borderColor: '#e2e8f0' } }
      }
    }
  }
});

dayjs.extend(utc);

const DEFAULT_PAGE_SIZE = 10;

function Toast({ message, type, onDone }) {
  setTimeout(onDone, 3000);
  return (
    <div className={`toast toast-${type}`}>
      {type === 'success' && <CheckCircle size={18} />}
      {type === 'error' && <XCircle size={18} />}
      {message}
    </div>
  );
}

export default function MovementRegister() {
  const user = useCurrentUser();

  const [searchTerm, setSearchTerm] = useState('');
  const [filters, setFilters] = useState({ department: '', status: '', month: dayjs().format('YYYY-MM') });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedMovement, setSelectedMovement] = useState(null);
  const [isUpdateOpen, setIsUpdateOpen] = useState(false);
  const [updateForm, setUpdateForm] = useState({ startTime: '', endTime: '', reason: '' });
  const [startOpen, setStartOpen] = useState(false);
  const [endOpen, setEndOpen] = useState(false);
  const [updateError, setUpdateError] = useState('');
  const [toasts, setToasts] = useState([]);
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const [cancelCandidate, setCancelCandidate] = useState(null);

  const [isApprovalModalOpen, setIsApprovalModalOpen] = useState(false);
  const [approvalAction, setApprovalAction] = useState({ type: '', item: null });
  const [approvalRemarks, setApprovalRemarks] = useState('');

  const showToast = useCallback((message, type = 'success') => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, message, type }]);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const { data: deptData } = useQuery(GET_DEPARTMENTS);
  const departments = deptData?.listDepartments || [];
  const hodDepartmentName = departments.find(d => d._id === user.departmentId)?.deptName || 'Your Department';

  // All filters sent to backend
  const { data, loading, refetch } = useQuery(GET_MOVEMENTS, {
    variables: {
      page,
      limit: pageSize,
      filters: {
        ...(filters.status && { status: filters.status }),
        // Department filter hidden for member/HOD (backend auto-scopes)
        ...(!user.isMember && !user.isHOD && filters.department && { department: filters.department }),
        ...(filters.month && { month: filters.month }),
        ...(!user.isMember && searchTerm && { search: searchTerm }),
      }
    },
    fetchPolicy: 'cache-and-network'
  });

  const [updateMovement, { loading: updating }] = useMutation(UPDATE_MOVEMENT, {
    onCompleted: () => {
      setIsUpdateOpen(false);
      setDrawerOpen(false);
      setUpdateError('');
      refetch();
      showToast('Movement updated successfully!', 'success');
    },
    onError: err => setUpdateError(err.message)
  });

  const [cancelMovement, { loading: cancelling }] = useMutation(CANCEL_MOVEMENT, {
    onCompleted: () => {
      setDrawerOpen(false);
      setIsCancelOpen(false);
      setCancelCandidate(null);
      refetch();
      showToast('Movement cancelled.', 'success');
    },
    onError: err => {
      setIsCancelOpen(false);
      setCancelCandidate(null);
      showToast(err.message, 'error');
    }
  });

  const [updateMovementStatus, { loading: approving }] = useMutation(UPDATE_MOVEMENT_STATUS, {
    onCompleted: () => {
      setIsApprovalModalOpen(false);
      setApprovalRemarks('');
      setApprovalAction({ type: '', item: null });
      setDrawerOpen(false);
      refetch();
      showToast('Movement status updated!', 'success');
    },
    onError: err => showToast(err.message, 'error')
  });

  const movements = data?.movements?.data || [];
  const totalItems = data?.movements?.total || 0;
  const totalPages = data?.movements?.totalPages || 1;

  const handleRowClick = (movement) => {
    setSelectedMovement(movement);
    setDrawerOpen(true);
  };

  const handleUpdateClick = (mov) => {
    setSelectedMovement(mov);
    setUpdateForm({ startTime: mov.startTime, endTime: mov.endTime, reason: mov.reason });
    setUpdateError('');
    setIsUpdateOpen(true);
  };

  const handleUpdateSubmit = async (e) => {
    e.preventDefault();
    setUpdateError('');
    await updateMovement({
      variables: {
        id: selectedMovement._id,
        input: { ...updateForm }
      }
    });
  };

  const handleCancelClick = (mov) => {
    setCancelCandidate(mov);
    setIsCancelOpen(true);
  };

  const confirmCancel = () => {
    if (cancelCandidate) {
      cancelMovement({ variables: { id: cancelCandidate._id } });
    }
  };

  const handleApprove = (movement) => {
    // Approval: just confirm with a simple dialog, no reason needed
    setApprovalAction({ type: 'approved', item: movement });
    setApprovalRemarks('');
    setIsApprovalModalOpen(true);
  };

  const handleReject = (movement) => {
    // Rejection: ask for reason
    setApprovalAction({ type: 'rejected', item: movement });
    setApprovalRemarks('');
    setIsApprovalModalOpen(true);
  };

  const submitApprovalAction = async () => {
    const role = user.isHOD ? 'hodApproval' : 'admin';
    await updateMovementStatus({ variables: { id: approvalAction.item._id, status: approvalAction.type, role, remarks: approvalRemarks || undefined } });
  };

  const canApprove = user.canApproveAsHOD || user.canApproveAsAdmin;

  return (
    <div className="page-wrapper">
      {toasts.length > 0 && (
        <div className="toast-container">
          {toasts.map(t => <Toast key={t.id} message={t.message} type={t.type} onDone={() => removeToast(t.id)} />)}
        </div>
      )}

      <div className="page-header">
        <h2 className="page-title">Movement Register</h2>
        {user.isHOD && <DeptBadge name={hodDepartmentName} />}
      </div>

      {/* Toolbar + Table fused into one card */}
      <div className="card" style={{ padding: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '12px', padding: '12px 16px', borderBottom: '1px solid var(--color-border)' }}>
          {!user.isMember && (
            <div className="search-wrapper">
              <Search size={16} />
              <input
                type="text"
                className="search-input"
                placeholder="Search employee or ID..."
                value={searchTerm}
                onChange={(e) => { setSearchTerm(e.target.value); setPage(1); }}
              />
            </div>
          )}
          <div className="filter-bar" style={{ marginLeft: 'auto', flexWrap: 'wrap' }}>
            <div className={styles.filterIcon}><Filter size={16} /> Filters</div>
            {!user.isMember && !user.isHOD && (
              <select className="filter-select" value={filters.department} onChange={(e) => { setFilters({...filters, department: e.target.value}); setPage(1); }}>
                <option value="">All Departments</option>
                {departments.map(d => <option key={d._id} value={d.deptName}>{d.deptName}</option>)}
              </select>
            )}
            <select className="filter-select" value={filters.status} onChange={(e) => { setFilters({...filters, status: e.target.value}); setPage(1); }}>
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <MonthPicker
              value={filters.month}
              onChange={(v) => { setFilters({...filters, month: v}); setPage(1); }}
            />
          </div>
        </div>
        <div className="table-wrapper" style={{ border: 'none', borderRadius: 0, boxShadow: 'none' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Emp ID</th>
                <th>Employee Name</th>
                <th>Movement Date</th>
                <th>Movement Time</th>
                <th>Reason</th>
                {!user.isMember && <th>HOD Approval</th>}
                {(!user.isMember && !user.isHOD) && <th>Admin Approval</th>}
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeleton cols={8} rows={8} avatarCol={1} badgeCol={7} />
              ) : movements.length > 0 ? (
                movements.map((movement) => (
                  <tr key={movement._id} className="clickable" onClick={() => handleRowClick(movement)}>
                    <td className="font-medium text-muted">{movement.empId}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div className="avatar">{movement.empName?.charAt(0) || '-'}</div>
                        <span className="font-semibold">{movement.empName}</span>
                      </div>
                    </td>
                    <td className="font-medium text-primary">{dayjs.utc(movement.movementDate).local().format('DD MMM YYYY')}</td>
                    <td className="font-medium">{movement.movementTime}</td>
                    <td className="truncate" style={{ maxWidth: '200px' }} title={movement.reason}>{movement.reason}</td>
                    {!user.isMember && <td><span className={`badge ${getStatusBadgeClass(user.isHOD ? (movement.hodDecision || movement.hodApproval) : movement.hodApproval)}`}>{formatStatus(user.isHOD ? (movement.hodDecision || movement.hodApproval) : movement.hodApproval)}</span></td>}
                    {(!user.isMember && !user.isHOD) && <td><span className={`badge ${getStatusBadgeClass(movement.adminApproval)}`}>{formatStatus(movement.adminApproval)}</span></td>}
                    <td><span className={`badge ${getStatusBadgeClass(movement.status)}`}>{formatStatus(movement.status)}</span></td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7">
                    <div className="empty-state">
                      <ArrowRightLeft size={32} />
                      <p>No movement registers found matching your criteria.</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {!loading && <Pagination page={page} totalPages={totalPages} total={totalItems} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(newSize) => { setPageSize(newSize); setPage(1); }} />}
      </div>

      <MovementDetailsSlider
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        movement={selectedMovement}
        showActions={user.isAdmin || user.isOwner}
        showApprovalActions={canApprove}
        onUpdate={handleUpdateClick}
        onCancel={handleCancelClick}
        onApprove={handleApprove}
        onReject={handleReject}
        approving={approving}
        currentUserRole={user.role}
      />

      <Modal isOpen={isUpdateOpen} onClose={() => setIsUpdateOpen(false)} title="Update Movement Time" size="md" footer={null} overflowVisible={true}>
        <ThemeProvider theme={muiTheme}>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <form onSubmit={handleUpdateSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div className="form-group">
                  <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Clock size={14} /> Start Time
                  </label>
                  <TimePicker
                    viewRenderers={{ hours: renderTimeViewClock, minutes: renderTimeViewClock, seconds: renderTimeViewClock }}
                    open={startOpen}
                    onOpen={() => setStartOpen(true)}
                    onClose={() => setStartOpen(false)}
                    value={updateForm.startTime ? dayjs(`2000-01-01T${updateForm.startTime}`) : null}
                    onChange={(val) => setUpdateForm({ ...updateForm, startTime: val ? val.format('HH:mm') : '' })}
                    slotProps={{ textField: { size: 'small', fullWidth: true, required: true, onClick: () => setStartOpen(true), InputProps: { readOnly: true } } }}
                    timeSteps={{ minutes: 5 }}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Clock size={14} /> End Time
                  </label>
                  <TimePicker
                    viewRenderers={{ hours: renderTimeViewClock, minutes: renderTimeViewClock, seconds: renderTimeViewClock }}
                    open={endOpen}
                    onOpen={() => setEndOpen(true)}
                    onClose={() => setEndOpen(false)}
                    value={updateForm.endTime ? dayjs(`2000-01-01T${updateForm.endTime}`) : null}
                    onChange={(val) => setUpdateForm({ ...updateForm, endTime: val ? val.format('HH:mm') : '' })}
                    slotProps={{ textField: { size: 'small', fullWidth: true, required: true, onClick: () => setEndOpen(true), InputProps: { readOnly: true } } }}
                    timeSteps={{ minutes: 5 }}
                  />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Reason</label>
                <textarea className="form-textarea" rows="3" required value={updateForm.reason} onChange={e => setUpdateForm({ ...updateForm, reason: e.target.value })}></textarea>
              </div>
              {updateError && (
                <div className="inline-error">
                  <AlertCircle size={16} />
                  <span>{updateError}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '8px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setIsUpdateOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={updating || !updateForm.startTime || !updateForm.endTime}>{updating ? 'Saving...' : 'Save'}</button>
              </div>
            </form>
          </LocalizationProvider>
        </ThemeProvider>
      </Modal>

      <Modal isOpen={isCancelOpen} onClose={() => setIsCancelOpen(false)} title="Cancel Movement" size="sm" footer={null}>
        <div style={{ padding: '16px 0', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '14px' }}>
            Are you sure you want to cancel this movement record? This action cannot be undone.
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
            <button className="btn btn-secondary" onClick={() => setIsCancelOpen(false)} disabled={cancelling}>No, Keep it</button>
            <button className="btn btn-primary" style={{ background: '#ef4444', borderColor: '#ef4444' }} onClick={confirmCancel} disabled={cancelling}>
              {cancelling ? 'Cancelling...' : 'Yes, Cancel'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Approval / Rejection Modal */}
      <Modal
        isOpen={isApprovalModalOpen}
        onClose={() => setIsApprovalModalOpen(false)}
        title={approvalAction.type === 'approved' ? 'Approve Movement' : 'Reject Movement'}
        size="sm"
        footer={null}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {approvalAction.type === 'approved' ? (
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '14px' }}>
              Are you sure you want to approve this movement request?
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
              disabled={approving || (approvalAction.type === 'rejected' && !approvalRemarks.trim())}
            >
              {approving ? 'Saving...' : (approvalAction.type === 'approved' ? 'Yes, Approve' : 'Reject')}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
