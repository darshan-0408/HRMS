import styles from './LeaveApplications.module.css';
import { useState, useMemo } from 'react';
import { Search, Filter, Calendar, AlertCircle } from 'lucide-react';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';;
dayjs.extend(utc);
import { useQuery, useMutation } from '../../api/apollo.js';
import { GET_LEAVE_APPLICATIONS, UPDATE_LEAVE, CANCEL_LEAVE, UPDATE_LEAVE_STATUS } from '../../api/leaveQueries';
import { GET_DEPARTMENTS } from '../../api/settingsQueries';
import { getStatusBadgeClass, formatStatus } from '../../utils';
import Pagination from '../../components/Pagination';
import TableSkeleton from '../../components/TableSkeleton/TableSkeleton';
import LeaveDetailsSlider from '../../components/LeaveDetailsSlider/LeaveDetailsSlider';
import MonthPicker from '../../components/MonthPicker/MonthPicker';
import Modal from '../../components/Modal';
import { useCurrentUser } from '../../utils/useCurrentUser';
import DeptBadge from '../../components/DeptBadge/DeptBadge';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { MobileDatePicker } from '@mui/x-date-pickers/MobileDatePicker';
import { ThemeProvider, createTheme } from '@mui/material/styles';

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
        }
      }
    },
    MuiInputBase: {
      styleOverrides: {
        root: {
          '&.Mui-focused': { outline: 'none', boxShadow: 'none' }
        }
      }
    }
  }
});

const DEFAULT_PAGE_SIZE = 10;

export default function LeaveApplications() {
  const user = useCurrentUser();

  const [searchTerm, setSearchTerm] = useState('');
  const [filters, setFilters] = useState({ department: '', status: '', month: dayjs().format('YYYY-MM') });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [updateDateOpen, setUpdateDateOpen] = useState({ start: false, end: false });
  const [isSliderOpen, setIsSliderOpen] = useState(false);
  const [selectedLeave, setSelectedLeave] = useState(null);

  const [isApprovalModalOpen, setIsApprovalModalOpen] = useState(false);
  const [approvalAction, setApprovalAction] = useState({ type: '', item: null });
  const [approvalRemarks, setApprovalRemarks] = useState('');

  // Modals state
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);

  // Update state
  const [updateForm, setUpdateForm] = useState({ fromDate: '', toDate: '', days: [] });

  const { data: deptData } = useQuery(GET_DEPARTMENTS);
  const departments = deptData?.listDepartments || [];
  const hodDepartmentName = departments.find(d => d._id === user.departmentId)?.deptName || 'Your Department';

  const { data: appData, loading: appLoading, refetch } = useQuery(GET_LEAVE_APPLICATIONS, {
    variables: {
      filter: {
        ...(filters.status && { status: filters.status }),
        // Only send department filter for non-member (HOD dept is auto-scoped by backend)
        ...(!user.isMember && filters.department && { department: filters.department }),
        ...(!user.isMember && searchTerm && { search: searchTerm }),
        ...(filters.month && { fromDate: { $regex: `^${filters.month}` } }),
      },
      page,
      limit: pageSize
    }
  });

  const [updateLeave, { loading: updating }] = useMutation(UPDATE_LEAVE, {
    onCompleted: () => { setIsUpdateModalOpen(false); setIsSliderOpen(false); refetch(); },
    onError: (err) => alert(err.message)
  });

  const [cancelLeave, { loading: cancelling }] = useMutation(CANCEL_LEAVE, {
    onCompleted: () => { setIsCancelModalOpen(false); setIsSliderOpen(false); refetch(); },
    onError: (err) => alert(err.message)
  });

  const [updateStatus, { loading: approving }] = useMutation(UPDATE_LEAVE_STATUS, {
    onCompleted: () => {
      setIsApprovalModalOpen(false);
      setApprovalRemarks('');
      setApprovalAction({ type: '', item: null });
      setIsSliderOpen(false);
      refetch();
    },
    onError: (err) => alert(err.message)
  });

  const applications = appData?.listLeaveApplications?.employees || [];
  const totalItems = appData?.listLeaveApplications?.total || 0;
  const totalPages = appData?.listLeaveApplications?.totalPages || 1;

  const filteredData = applications;

  const handleRowClick = (leave) => {
    setSelectedLeave(leave);
    setIsSliderOpen(true);
  };

  const openUpdateModal = (leave) => {
    setUpdateForm({
      fromDate: leave.fromDate.split('T')[0],
      toDate: leave.toDate.split('T')[0],
      days: JSON.parse(JSON.stringify(leave.days))
    });
    setIsUpdateModalOpen(true);
  };

  const handleUpdateDate = (field, dateVal) => {
    if (!selectedLeave) return;
    const origStart = dayjs(selectedLeave.fromDate).startOf('day');
    const origEnd = dayjs(selectedLeave.toDate).startOf('day');
    let newStart = field === 'fromDate' ? dayjs(dateVal).startOf('day') : dayjs(updateForm.fromDate).startOf('day');
    let newEnd = field === 'toDate' ? dayjs(dateVal).startOf('day') : dayjs(updateForm.toDate).startOf('day');

    if (newStart.isBefore(origStart)) newStart = origStart;
    if (newEnd.isAfter(origEnd)) newEnd = origEnd;
    if (newStart.isAfter(newEnd)) newStart = newEnd;

    // Filter the original days array
    const newDays = JSON.parse(JSON.stringify(selectedLeave.days)).filter(d => {
      const dDate = dayjs(d.date).startOf('day');
      return (dDate.isSame(newStart, 'day') || dDate.isAfter(newStart, 'day')) &&
        (dDate.isSame(newEnd, 'day') || dDate.isBefore(newEnd, 'day'));
    });

    setUpdateForm({
      fromDate: newStart.format('YYYY-MM-DD'),
      toDate: newEnd.format('YYYY-MM-DD'),
      days: newDays
    });
  };

  const handleUpdateDayType = (idx, type) => {
    const newDays = [...updateForm.days];
    newDays[idx].dayType = type;
    setUpdateForm({ ...updateForm, days: newDays });
  };

  const handleUpdateSubmit = async () => {
    const totalDays = updateForm.days.reduce((acc, d) => {
      if (d.dayType === 'full') return acc + 1;
      if (d.dayType === 'halfMorning' || d.dayType === 'halfAfternoon') return acc + 0.5;
      return acc;
    }, 0);

    await updateLeave({
      variables: {
        input: {
          id: selectedLeave._id,
          fromDate: updateForm.fromDate,
          toDate: updateForm.toDate,
          days: updateForm.days.map(d => ({ date: d.date, dayType: d.dayType })),
          totalDays
        }
      }
    });
  };

  // HOD approves leave at dept level; admin/owner sends both
  const handleApprove = (leave) => {
    setApprovalAction({ type: 'approved', item: leave });
    setApprovalRemarks('');
    setIsApprovalModalOpen(true);
  };

  const handleReject = (leave) => {
    setApprovalAction({ type: 'rejected', item: leave });
    setApprovalRemarks('');
    setIsApprovalModalOpen(true);
  };

  const submitApprovalAction = async () => {
    const role = user.isHOD ? 'deptAdmin' : 'admin';
    await updateStatus({ variables: { id: approvalAction.item._id, status: approvalAction.type, role, remarks: approvalRemarks || undefined } });
  };

  // Determine if the current user can approve/reject leaves
  // Members cannot approve; HODs and admins can
  const canApprove = user.canApproveAsHOD || user.canApproveAsAdmin;

  return (
    <div className="page-wrapper">
      <div className="page-header">
        <h2 className="page-title">Leave Applications</h2>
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
              <select className="filter-select" value={filters.department} onChange={(e) => { setFilters({ ...filters, department: e.target.value }); setPage(1); }}>
                <option value="">All Departments</option>
                {departments.map(d => <option key={d._id} value={d.deptName}>{d.deptName}</option>)}
              </select>
            )}
            <select className="filter-select" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <MonthPicker
              value={filters.month}
              onChange={(v) => setFilters({ ...filters, month: v })}
            />
          </div>
        </div>
        <div className="table-wrapper" style={{ border: 'none', borderRadius: 0, boxShadow: 'none' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Emp ID</th>
                <th>Employee Name</th>
                <th>Leave Type</th>
                <th>Leave Date(s)</th>
                <th>Days Req</th>
                {!user.isMember && <th>Dept Admin</th>}
                {(!user.isMember && !user.isHOD) && <th>Admin</th>}
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {appLoading ? (
                <TableSkeleton cols={8} rows={8} avatarCol={1} badgeCol={7} />
              ) : filteredData.length > 0 ? (
                filteredData.map((leave) => (
                  <tr key={leave._id} className="clickable" onClick={() => handleRowClick(leave)}>
                    <td className="font-medium text-muted">{leave.employee?.empId}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div className="avatar">{leave.employee?.name.charAt(0)}</div>
                        <span className="font-semibold">{leave.employee?.name}</span>
                      </div>
                    </td>
                    <td><span className="font-medium text-primary">{leave.leaveType?.leaveName}</span></td>
                    <td>{dayjs(leave.fromDate).format('DD MMM')} - {dayjs(leave.toDate).format('DD MMM YYYY')}</td>
                    <td>{leave.totalDays}</td>
                    {!user.isMember && <td><span className={`badge ${getStatusBadgeClass(user.isHOD ? (leave.deptAdminDecision || leave.deptAdminApproval) : leave.deptAdminApproval)}`}>{formatStatus(user.isHOD ? (leave.deptAdminDecision || leave.deptAdminApproval) : leave.deptAdminApproval)}</span></td>}
                    {(!user.isMember && !user.isHOD) && <td><span className={`badge ${getStatusBadgeClass(leave.adminApproval)}`}>{formatStatus(leave.adminApproval)}</span></td>}
                    <td><span className={`badge ${getStatusBadgeClass(leave.status)}`}>{formatStatus(leave.status)}</span></td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan="8"><div className="empty-state"><Calendar size={32} /><p>No leave applications found.</p></div></td></tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={page} totalPages={totalPages} total={totalItems} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(newSize) => { setPageSize(newSize); setPage(1); }} />
      </div>

      {/* Detail Slider — showActions only for admin/owner (approvals and modifications) */}
      <LeaveDetailsSlider
        isOpen={isSliderOpen}
        onClose={() => setIsSliderOpen(false)}
        leave={selectedLeave}
        showActions={user.role === 'admin' || user.role === 'owner'}
        showApprovalActions={canApprove}
        onUpdate={openUpdateModal}
        onCancel={() => setIsCancelModalOpen(true)}
        onApprove={handleApprove}
        onReject={handleReject}
        approving={approving}
        currentUserRole={user.role}
      />

      {/* Update Modal */}
      <Modal
        isOpen={isUpdateModalOpen}
        onClose={() => setIsUpdateModalOpen(false)}
        title="Update Leave Application"
        size="md"
        footer={
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', width: '100%' }}>
            <button className="btn btn-secondary" onClick={() => setIsUpdateModalOpen(false)}>Cancel Update</button>
            <button className="btn btn-primary" onClick={handleUpdateSubmit} disabled={updating}>Update</button>
          </div>
        }
      >
        <ThemeProvider theme={muiTheme}>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: '16px' }}>
                <div className="form-group">
                  <label className="form-label">From Date</label>
                  <MobileDatePicker
                    format="DD/MM/YYYY"
                    showToolbar={true}
                    open={updateDateOpen.start}
                    onOpen={() => setUpdateDateOpen(prev => ({ ...prev, start: true }))}
                    onClose={() => setUpdateDateOpen(prev => ({ ...prev, start: false }))}
                    value={dayjs(updateForm.fromDate)}
                    minDate={dayjs(selectedLeave?.fromDate)}
                    maxDate={dayjs(selectedLeave?.toDate)}
                    onChange={(val) => handleUpdateDate('fromDate', val)}
                    slotProps={{ textField: { size: 'small', fullWidth: true, onClick: () => setUpdateDateOpen(prev => ({ ...prev, start: true })), InputProps: { readOnly: true } } }}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">To Date</label>
                  <MobileDatePicker
                    format="DD/MM/YYYY"
                    showToolbar={true}
                    open={updateDateOpen.end}
                    onOpen={() => setUpdateDateOpen(prev => ({ ...prev, end: true }))}
                    onClose={() => setUpdateDateOpen(prev => ({ ...prev, end: false }))}
                    value={dayjs(updateForm.toDate)}
                    minDate={dayjs(selectedLeave?.fromDate)}
                    maxDate={dayjs(selectedLeave?.toDate)}
                    onChange={(val) => handleUpdateDate('toDate', val)}
                    slotProps={{ textField: { size: 'small', fullWidth: true, onClick: () => setUpdateDateOpen(prev => ({ ...prev, end: true })), InputProps: { readOnly: true } } }}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Reason (Read-only)</label>
                <textarea className="form-textarea" rows="2" value={selectedLeave?.reason} disabled />
              </div>

              <div style={{ maxHeight: '250px', overflowY: 'auto', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)' }}>
                <table className="data-table" style={{ fontSize: '13px' }}>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Day Type</th>
                    </tr>
                  </thead>
                  <tbody>
                    {updateForm.days.map((day, idx) => (
                      <tr key={idx}>
                        <td>{dayjs(day.date).format('DD MMM YYYY')}</td>
                        <td>
                          {day.dayType === 'weekend' ? 'Weekend' : day.dayType === 'holiday' ? 'Holiday' : (
                            <select
                              className="form-input"
                              style={{ height: '28px', padding: '0 8px' }}
                              value={day.dayType}
                              onChange={(e) => handleUpdateDayType(idx, e.target.value)}
                            >
                              <option value="full">Full Day</option>
                              <option value="halfMorning">Half-Day Morning</option>
                              <option value="halfAfternoon">Half-Day Afternoon</option>
                            </select>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </LocalizationProvider>
        </ThemeProvider>
      </Modal>

      {/* Cancel Modal */}
      <Modal
        isOpen={isCancelModalOpen}
        onClose={() => setIsCancelModalOpen(false)}
        title="Cancel Leave Application"
        size="sm"
        footer={null}
      >
        <div style={{ textAlign: 'center', padding: '10px 0' }}>
          <div style={{ color: '#dc2626', marginBottom: '16px' }}><AlertCircle size={48} /></div>
          <h3>Are you sure?</h3>
          <p style={{ color: 'var(--text-muted)', margin: '8px 0 24px' }}>
            This will mark the leave application as Cancelled. This action cannot be undone.
          </p>
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
            <button className="btn btn-secondary" style={{ width: '100px' }} onClick={() => setIsCancelModalOpen(false)}>Cancel</button>
            <button className="btn btn-danger" style={{ width: '100px' }} onClick={() => cancelLeave({ variables: { id: selectedLeave._id } })} disabled={cancelling}>Delete</button>
          </div>
        </div>
      </Modal>

      {/* Approval / Rejection Modal */}
      <Modal
        isOpen={isApprovalModalOpen}
        onClose={() => setIsApprovalModalOpen(false)}
        title={approvalAction.type === 'approved' ? 'Approve Leave' : 'Reject Leave'}
        size="sm"
        footer={null}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {approvalAction.type === 'approved' ? (
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '14px' }}>
              Are you sure you want to approve this leave application?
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
