import styles from './LeaveTab.module.css';
import { useState, useMemo, useEffect } from 'react';
import { Plus, Filter, AlertCircle } from 'lucide-react';
import dayjs from 'dayjs';
import isBetween from 'dayjs/plugin/isBetween';
import utc from 'dayjs/plugin/utc';
import { useQuery, useMutation } from '../../../../../api/apollo.js';
import { GET_LEAVE_APPLICATIONS, GET_LEAVE_BALANCES, APPLY_LEAVE } from '../../../../../api/leaveQueries';
import { GET_HOLIDAYS_BY_DATE_RANGE } from '../../../../../api/holidayQueries';
import { GET_LEAVE_TYPES } from '../../../../../api/settingsQueries';
import { getStatusBadgeClass, formatStatus } from '../../../../../utils';
import Modal from '../../../../../components/Modal';
import LeaveDetailsSlider from '../../../../../components/LeaveDetailsSlider/LeaveDetailsSlider';
import TableSkeleton from '../../../../../components/TableSkeleton/TableSkeleton';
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

dayjs.extend(isBetween);
dayjs.extend(utc);

export default function LeaveTab({ employeeId, employeeName, dept, status }) {
  const [isApplyOpen, setIsApplyOpen] = useState(false);
  const [selectedLeave, setSelectedLeave] = useState(null);
  const [isSliderOpen, setIsSliderOpen] = useState(false);
  const [filters, setFilters] = useState({
    type: '',
    status: '',
    start: dayjs().startOf('year').format('YYYY-MM-DD'),
    end:   dayjs().endOf('year').format('YYYY-MM-DD'),
  });
  const [filterDateOpen, setFilterDateOpen] = useState({ start: false, end: false });
  const [applyDateOpen, setApplyDateOpen] = useState({ start: false, end: false });

  // Apply Leave Form State
  const [leaveForm, setLeaveForm] = useState({
    leaveTypeId: '', fromDate: '', toDate: '', reason: '', document: '', days: []
  });
  const [formError, setFormError] = useState('');

  const { data: appData, loading: appLoading, refetch: refetchApps } = useQuery(GET_LEAVE_APPLICATIONS, {
    variables: {
      filter: {
        employeeId,
        ...(filters.type && { leaveTypeId: filters.type }),
        ...(filters.status && { status: filters.status }),
        ...(filters.start && { fromDate: { $gte: filters.start } }),
        ...(filters.end && { toDate: { $lte: filters.end } }),
      }
    }
  });

  const { data: balanceData, loading: balanceLoading, refetch: refetchBalances } = useQuery(GET_LEAVE_BALANCES, {
    variables: { employeeId }
  });

  const { data: typeData } = useQuery(GET_LEAVE_TYPES);

  const { data: holidayData } = useQuery(GET_HOLIDAYS_BY_DATE_RANGE, {
    variables: {
      startDate: leaveForm.fromDate || dayjs().format('YYYY-MM-DD'),
      endDate: leaveForm.toDate || dayjs().format('YYYY-MM-DD')
    },
    skip: !leaveForm.fromDate || !leaveForm.toDate
  });
  const holidays = holidayData?.getHolidaysByDateRange || [];
  const holidayDatesSet = useMemo(() => new Set(holidays.map(h => dayjs.utc(h.date).format('YYYY-MM-DD'))), [holidays]);

  const [applyLeave, { loading: applying }] = useMutation(APPLY_LEAVE, {
    onCompleted: () => {
      setIsApplyOpen(false);
      refetchApps();
      refetchBalances();
      setLeaveForm({ leaveTypeId: '', fromDate: '', toDate: '', reason: '', document: '', days: [] });
      setFormError('');
    },
    onError: (err) => setFormError(err.message)
  });

  const balances = balanceData?.getLeaveBalances || [];
  const leaveTypes = typeData?.listLeaveTypes || [];
  const applications = appData?.listLeaveApplications?.employees || [];

  // Generate days array when dates change
  useEffect(() => {
    if (leaveForm.fromDate && leaveForm.toDate) {
      const start = dayjs.utc(leaveForm.fromDate).startOf('day');
      const end = dayjs.utc(leaveForm.toDate).startOf('day');
      const diff = end.diff(start, 'day');

      const newDays = [];
      for (let i = 0; i <= diff; i++) {
        const currentDate = start.add(i, 'day');
        const isSunday = currentDate.day() === 0;
        const dateStr = currentDate.format('YYYY-MM-DD');
        const isHolidayDate = holidayDatesSet.has(dateStr);

        let dayType = 'full';
        if (isSunday) dayType = 'weekend';
        else if (isHolidayDate) dayType = 'holiday';

        newDays.push({
          date: currentDate.toISOString(),
          dayType
        });
      }
      setLeaveForm(prev => ({ ...prev, days: newDays }));
    }
  }, [leaveForm.fromDate, leaveForm.toDate, holidayDatesSet]);

  const totalDays = useMemo(() => {
    return leaveForm.days.reduce((acc, d) => {
      if (d.dayType === 'full') return acc + 1;
      if (d.dayType === 'halfMorning' || d.dayType === 'halfAfternoon') return acc + 0.5;
      return acc;
    }, 0);
  }, [leaveForm.days]);

  const selectedBalance = balances.find(b => b.leaveTypeId === leaveForm.leaveTypeId || b?._id === leaveForm.leaveTypeId);
  const selectedType = leaveTypes.find(t => t._id === leaveForm.leaveTypeId);

  const validationError = useMemo(() => {
    if (!leaveForm.leaveTypeId) return null;
    if (selectedBalance && totalDays > selectedBalance.remaining) {
      return `Applied number of days (${totalDays}) is more than remaining leaves (${selectedBalance.remaining})`;
    }
    if (selectedType && totalDays > selectedType.maxConsecutiveDays) {
      return `Leave cannot exceed ${selectedType.maxConsecutiveDays} consecutive days for this type`;
    }
    return null;
  }, [leaveForm.leaveTypeId, selectedBalance, totalDays, selectedType]);

  const isSubmitDisabled = !leaveForm.fromDate || !leaveForm.toDate || !leaveForm.leaveTypeId || !leaveForm.reason ||
                           totalDays === 0 || !!validationError || applying;

  const handleApplyChange = (e) => {
    setFormError('');
    setLeaveForm({ ...leaveForm, [e.target.name]: e.target.value });
  };

  const handleDayTypeChange = (index, type) => {
    const updatedDays = [...leaveForm.days];
    updatedDays[index].dayType = type;
    setLeaveForm({ ...leaveForm, days: updatedDays });
  };

  const handleApplySubmit = async (e) => {
    e.preventDefault();
    if (isSubmitDisabled) return;

    await applyLeave({
      variables: {
        input: {
          employeeId,
          leaveTypeId: leaveForm.leaveTypeId,
          fromDate: leaveForm.fromDate,
          toDate: leaveForm.toDate,
          reason: leaveForm.reason,
          totalDays,
          days: leaveForm.days.map(d => ({ date: d.date, dayType: d.dayType })),
          document: leaveForm.document
        }
      }
    });
  };

  return (
    <div className={styles.container}>
      {/* Leave Balances Summary */}
      <div className={styles.balancesRow}>
        {balances.map(b => (
          <div key={b._id || b.leaveTypeId} className={styles.balanceCard}>
            <span className={styles.balanceCode}>{b.leaveType?.leaveCode || '-'}</span>
            <div className={styles.balanceStats}>
              <div className={styles.stat}><span>Used</span><strong>{b.consumed ?? 0}</strong></div>
              <div className={styles.stat}><span>Left</span><strong className="text-primary">{b.remaining ?? 0}</strong></div>
            </div>
          </div>
        ))}
      </div>

      <div className="card" style={{ padding: 0 }}>
        <div className={styles.toolbar} style={{ borderBottom: '1px solid #e2e8f0', padding: '16px', margin: 0, borderRadius: '8px 8px 0 0', backgroundColor: '#fff' }}>
        <div className="filter-bar">
          <div className={styles.filterIcon}><Filter size={16} /> Filters</div>
          <select name="type" className="filter-select" value={filters.type} onChange={(e) => setFilters({...filters, type: e.target.value})}>
            <option value="">All Leave Types</option>
            {leaveTypes.map(t => <option key={t._id} value={t._id}>{t.leaveName}</option>)}
          </select>
          <select name="status" className="filter-select" value={filters.status} onChange={(e) => setFilters({...filters, status: e.target.value})}>
            <option value="">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <ThemeProvider theme={muiTheme}>
            <LocalizationProvider dateAdapter={AdapterDayjs}>
              <div className={styles.dateField} style={{ minWidth: '130px' }}>
                <label className={styles.dateLabel}>From</label>
                <MobileDatePicker
                  format="DD/MM/YYYY"
                  showToolbar={true}
                  open={filterDateOpen.start}
                  onOpen={() => setFilterDateOpen(prev => ({...prev, start: true}))}
                  onClose={() => setFilterDateOpen(prev => ({...prev, start: false}))}
                  value={filters.start ? dayjs(filters.start) : null}
                  onChange={(val) => setFilters({ ...filters, start: val ? val.format('YYYY-MM-DD') : '' })}
                  maxDate={filters.end ? dayjs(filters.end) : undefined}
                  slotProps={{ textField: { size: 'small', style: { padding: 0, minWidth: '130px' }, onClick: () => setFilterDateOpen(prev => ({...prev, start: true})), InputProps: { readOnly: true, sx: { fontSize: '13px', height: '36px', cursor: 'pointer', '& input': { cursor: 'pointer' } } } } }}
                />
              </div>
              <span className={styles.dateSep}>→</span>
              <div className={styles.dateField} style={{ minWidth: '130px' }}>
                <label className={styles.dateLabel}>To</label>
                <MobileDatePicker
                  format="DD/MM/YYYY"
                  showToolbar={true}
                  open={filterDateOpen.end}
                  onOpen={() => setFilterDateOpen(prev => ({...prev, end: true}))}
                  onClose={() => setFilterDateOpen(prev => ({...prev, end: false}))}
                  value={filters.end ? dayjs(filters.end) : null}
                  onChange={(val) => setFilters({ ...filters, end: val ? val.format('YYYY-MM-DD') : '' })}
                  minDate={filters.start ? dayjs(filters.start) : undefined}
                  slotProps={{ textField: { size: 'small', style: { padding: 0, minWidth: '130px' }, onClick: () => setFilterDateOpen(prev => ({...prev, end: true})), InputProps: { readOnly: true, sx: { fontSize: '13px', height: '36px', cursor: 'pointer', '& input': { cursor: 'pointer' } } } } }}
                />
              </div>
            </LocalizationProvider>
          </ThemeProvider>
        </div>

        <button
          className="btn btn-primary"
          onClick={() => setIsApplyOpen(true)}
          disabled={status === 'inactive'}
          title={status === 'inactive' ? 'Cannot apply leave for inactive employees' : ''}
          style={status === 'inactive' ? { opacity: 0.5, cursor: 'not-allowed' } : {}}
        >
          <Plus size={16} /> Apply Leave
        </button>
      </div>

      {/* Table */}
      <div className="table-wrapper" style={{ border: 'none', borderRadius: '0 0 8px 8px', boxShadow: 'none' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Leave Type</th>
                <th>Leave Date(s)</th>
                <th>Days Req</th>
                <th>Req Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {appLoading ? (
                <TableSkeleton cols={5} rows={6} badgeCol={4} />
              ) : applications && applications.filter(Boolean).length > 0 ? (
                applications.filter(Boolean).map((record) => (
                  <tr key={record._id || Math.random().toString()} className="clickable" onClick={() => { setSelectedLeave(record); setIsSliderOpen(true); }}>
                    <td className="font-medium text-primary">{record.leaveType?.leaveName || 'Unknown'}</td>
                    <td>{record.fromDate ? dayjs.utc(record.fromDate).local().format('DD MMM YYYY') : '-'} to {record.toDate ? dayjs.utc(record.toDate).local().format('DD MMM YYYY') : '-'}</td>
                    <td>{record.totalDays || 0} Day(s)</td>
                    <td>{record.created_at ? dayjs.utc(record.created_at).local().format('DD MMM YYYY') : '-'}</td>
                    <td><span className={`badge ${getStatusBadgeClass(record.status)}`}>{formatStatus(record.status)}</span></td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan="5"><div className="empty-state"><p>No leave records found.</p></div></td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Apply Leave Modal */}
      <Modal isOpen={isApplyOpen} onClose={() => setIsApplyOpen(false)}
        title={`Apply Leave for ${employeeName}`} size="lg" footer={null}
      >
        <form className={styles.form} onSubmit={handleApplySubmit}>
          <div className="form-group">
            <label className="form-label">Leave Type</label>
            <div className={styles.leaveTypesGrid}>
              {balances.map(b => (
                <div
                  key={b._id}
                  className={`${styles.typeCard} ${leaveForm.leaveTypeId === b.leaveTypeId ? styles.typeCardActive : ''}`}
                  onClick={() => setLeaveForm(prev => ({ ...prev, leaveTypeId: b.leaveTypeId }))}
                >
                  <div className={styles.typeRadio}>
                    <div className={`${styles.radioCircle} ${leaveForm.leaveTypeId === b.leaveTypeId ? styles.radioSelected : ''}`} />
                  </div>
                  <div className={styles.typeContent}>
                    <span className={styles.typeName}>{b.leaveType?.leaveName}</span>
                    <span className={styles.typeBal}>{b.remaining} days available</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <ThemeProvider theme={muiTheme}>
            <LocalizationProvider dateAdapter={AdapterDayjs}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="fromDate">From Date</label>
                  <MobileDatePicker
                    format="DD/MM/YYYY"
                    showToolbar={true}
                    open={applyDateOpen.start}
                    onOpen={() => setApplyDateOpen(prev => ({ ...prev, start: true }))}
                    onClose={() => setApplyDateOpen(prev => ({ ...prev, start: false }))}
                    value={leaveForm.fromDate ? dayjs(leaveForm.fromDate) : null}
                    onChange={(val) => {
                      setFormError('');
                      setLeaveForm({ ...leaveForm, fromDate: val ? val.format('YYYY-MM-DD') : '' });
                    }}
                    maxDate={leaveForm.toDate ? dayjs(leaveForm.toDate) : undefined}
                    slotProps={{ textField: { size: 'small', fullWidth: true, onClick: () => setApplyDateOpen(prev => ({ ...prev, start: true })), InputProps: { readOnly: true, required: true } } }}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="toDate">To Date</label>
                  <MobileDatePicker
                    format="DD/MM/YYYY"
                    showToolbar={true}
                    open={applyDateOpen.end}
                    onOpen={() => setApplyDateOpen(prev => ({ ...prev, end: true }))}
                    onClose={() => setApplyDateOpen(prev => ({ ...prev, end: false }))}
                    value={leaveForm.toDate ? dayjs(leaveForm.toDate) : null}
                    onChange={(val) => {
                      setFormError('');
                      setLeaveForm({ ...leaveForm, toDate: val ? val.format('YYYY-MM-DD') : '' });
                    }}
                    minDate={leaveForm.fromDate ? dayjs(leaveForm.fromDate) : undefined}
                    slotProps={{ textField: { size: 'small', fullWidth: true, onClick: () => setApplyDateOpen(prev => ({ ...prev, end: true })), InputProps: { readOnly: true, required: true } } }}
                  />
                </div>
              </div>
            </LocalizationProvider>
          </ThemeProvider>

          {/* Per-Day Breakdown */}
          {leaveForm.days.length > 0 && (
            <div className={styles.breakdownSection}>
              <h4 className={styles.sectionTitle}>Daily Breakdown ({totalDays} Days)</h4>
              <div className={styles.daysList}>
                {leaveForm.days.map((d, idx) => (
                  <div key={idx} className={styles.dayRow}>
                    <span className={styles.dayDate}>{dayjs(d.date).format('ddd, DD MMM YYYY')}</span>
                    {d.dayType === 'weekend' ? (
                      <span className={styles.weekendTag}>Weekend (Sunday)</span>
                    ) : d.dayType === 'holiday' ? (
                      <span className={styles.holidayTag}>
                        Holiday — {holidays.find(h => dayjs(h.date).format('YYYY-MM-DD') === dayjs(d.date).format('YYYY-MM-DD'))?.name}
                      </span>
                    ) : (
                      <select
                        className={styles.daySelect}
                        value={d.dayType}
                        onChange={(e) => handleDayTypeChange(idx, e.target.value)}
                      >
                        <option value="full">Full Day</option>
                        <option value="halfMorning">Half-Day Morning</option>
                        <option value="halfAfternoon">Half-Day Afternoon</option>
                      </select>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="form-group" style={{ marginTop: '16px' }}>
            <label className="form-label" htmlFor="reason">Reason</label>
            <textarea id="reason" name="reason" className="form-textarea" rows="2" value={leaveForm.reason} onChange={handleApplyChange} required placeholder="State your reason for leave..." />
          </div>

          {(validationError || formError) && (
            <div className={styles.errorBanner} style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#ef4444', background: '#fef2f2', padding: '12px', borderRadius: '8px', fontSize: '14px', fontWeight: '500', marginTop: '12px' }}>
              <AlertCircle size={16} />
              <span>{validationError || formError}</span>
            </div>
          )}

          <div className={styles.modalActions} style={{ marginTop: '24px' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setIsApplyOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={isSubmitDisabled}>
              {applying ? 'Submitting...' : 'Submit Leave Request'}
            </button>
          </div>
        </form>
      </Modal>

      <LeaveDetailsSlider
        isOpen={isSliderOpen}
        onClose={() => setIsSliderOpen(false)}
        leave={selectedLeave}
      />
    </div>
  );
}
