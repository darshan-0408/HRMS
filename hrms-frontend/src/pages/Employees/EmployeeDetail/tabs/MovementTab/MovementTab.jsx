import { useState, useCallback } from 'react';
import { Plus, AlertCircle, CheckCircle, XCircle, Calendar, Clock } from 'lucide-react';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { useQuery, useMutation } from '../../../../../api/apollo.js';
import { GET_EMPLOYEE_MOVEMENTS, CREATE_MOVEMENT } from '../../../../../api/movementQueries.js';
import { GET_HOLIDAYS_BY_DATE_RANGE } from '../../../../../api/holidayQueries.js';
import { getStatusBadgeClass, formatStatus } from '../../../../../utils';
import Modal from '../../../../../components/Modal';
import MovementDetailsSlider from '../../../../../components/MovementDetailsSlider/MovementDetailsSlider';
import TableSkeleton from '../../../../../components/TableSkeleton/TableSkeleton';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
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

export default function MovementTab({ employeeId, status }) {
  const [isApplyOpen, setIsApplyOpen] = useState(false);
  const [selectedMovement, setSelectedMovement] = useState(null);
  const [isSliderOpen, setIsSliderOpen] = useState(false);
  const [formError, setFormError] = useState('');
  const [toasts, setToasts] = useState([]);

  const [form, setForm] = useState({ movementDate: '', startTime: '', endTime: '', reason: '' });
  const [dateOpen, setDateOpen] = useState(false);
  const [startOpen, setStartOpen] = useState(false);
  const [endOpen, setEndOpen] = useState(false);

  const showToast = useCallback((message, type = 'success') => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, message, type }]);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const { data, loading, refetch } = useQuery(GET_EMPLOYEE_MOVEMENTS, {
    variables: { empId: employeeId, page: 1, limit: 100 }
  });

  const [applyMovement, { loading: applying }] = useMutation(CREATE_MOVEMENT, {
    onCompleted: () => {
      setIsApplyOpen(false);
      setForm({ movementDate: '', startTime: '', endTime: '', reason: '' });
      setFormError('');
      refetch();
      showToast('Movement applied successfully!', 'success');
    },
    onError: err => setFormError(err.message)
  });

  const { data: holData } = useQuery(GET_HOLIDAYS_BY_DATE_RANGE, {
    variables: {
      startDate: form.movementDate ? dayjs(form.movementDate).startOf('month').format('YYYY-MM-DD') : dayjs().format('YYYY-MM-DD'),
      endDate: form.movementDate ? dayjs(form.movementDate).endOf('month').format('YYYY-MM-DD') : dayjs().format('YYYY-MM-DD')
    },
    skip: !form.movementDate
  });

  const selectedDateHoliday = holData?.getHolidaysByDateRange?.find(
    h => dayjs(h.date).format('YYYY-MM-DD') === form.movementDate
  );

  const isSunday = form.movementDate ? dayjs(form.movementDate).day() === 0 : false;
  const isSubmitDisabled = applying || selectedDateHoliday || isSunday;

  const movements = data?.employeeMovements?.data || [];

  const handleApplySubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    await applyMovement({
      variables: {
        input: {
          employeeId,
          ...form
        }
      }
    });
  };

  return (
    <div className="card" style={{ padding: 0 }}>
      {/* Toast notifications */}
      {toasts.length > 0 && (
        <div className="toast-container">
          {toasts.map(t => <Toast key={t.id} message={t.message} type={t.type} onDone={() => removeToast(t.id)} />)}
        </div>
      )}

      {/* Header */}
      <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ fontSize: 'var(--font-size-lg)', fontWeight: 'var(--font-weight-bold)' }}>Movement History</h3>
        <button
          className="btn btn-primary"
          onClick={() => { setIsApplyOpen(true); setFormError(''); }}
          disabled={status === 'inactive'}
          title={status === 'inactive' ? 'Cannot apply movements for inactive employees' : ''}
          style={status === 'inactive' ? { opacity: 0.5, cursor: 'not-allowed' } : {}}
        >
          <Plus size={16} /> Apply Movement
        </button>
      </div>

      <div className="table-wrapper" style={{ border: 'none', borderRadius: 0, boxShadow: 'none' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Movement Time (From — To)</th>
              <th>Reason</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <TableSkeleton cols={4} rows={6} badgeCol={3} />
            ) : movements.length > 0 ? (
              movements.map((record) => (
                <tr key={record._id} className="clickable" onClick={() => { setSelectedMovement(record); setIsSliderOpen(true); }}>
                  <td className="font-medium text-primary">{dayjs.utc(record.movementDate).local().format('DD MMM YYYY')}</td>
                  <td>{record.movementTime}</td>
                  <td style={{ maxWidth: '300px' }} className="truncate" title={record.reason}>
                    {record.reason}
                  </td>
                  <td>
                    <span className={`badge ${getStatusBadgeClass(record.status)}`}>
                      {formatStatus(record.status)}
                    </span>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="4">
                  <div className="empty-state">
                    <p>No movement records found.</p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Apply Movement Modal */}
      <Modal isOpen={isApplyOpen} onClose={() => setIsApplyOpen(false)} title="Apply Movement" size="md" footer={null} overflowVisible={true}>
        <ThemeProvider theme={muiTheme}>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <form onSubmit={handleApplySubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="form-group">
                <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Calendar size={14} /> Movement Date
                </label>
                <DatePicker
                  format="DD/MM/YYYY"
                  open={dateOpen}
                  onOpen={() => setDateOpen(true)}
                  onClose={() => setDateOpen(false)}
                  value={form.movementDate ? dayjs(form.movementDate) : null}
                  onChange={(val) => setForm({ ...form, movementDate: val ? val.format('YYYY-MM-DD') : '' })}
                  slotProps={{ textField: { size: 'small', fullWidth: true, required: true, onClick: () => setDateOpen(true), InputProps: { readOnly: true } } }}
                />
              </div>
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
                    value={form.startTime ? dayjs(`2000-01-01T${form.startTime}`) : null}
                    onChange={(val) => setForm({ ...form, startTime: val ? val.format('HH:mm') : '' })}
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
                    value={form.endTime ? dayjs(`2000-01-01T${form.endTime}`) : null}
                    onChange={(val) => setForm({ ...form, endTime: val ? val.format('HH:mm') : '' })}
                    slotProps={{ textField: { size: 'small', fullWidth: true, required: true, onClick: () => setEndOpen(true), InputProps: { readOnly: true } } }}
                    timeSteps={{ minutes: 5 }}
                  />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Reason</label>
                <textarea className="form-textarea" rows="3" required value={form.reason} onChange={e => setForm({ ...form, reason: e.target.value })} placeholder="Enter the reason for your movement..."></textarea>
              </div>

          {formError && (
            <div className="inline-error">
              <AlertCircle size={16} />
              <span>{formError}</span>
            </div>
          )}

          {selectedDateHoliday && (
            <div className="inline-error" style={{ color: '#d97706', backgroundColor: '#fef3c7', borderColor: '#fde68a' }}>
              <AlertCircle size={16} />
              <span>{dayjs(form.movementDate).format('DD MMM YYYY')} is {selectedDateHoliday.name} — movements cannot be applied on holidays.</span>
            </div>
          )}

          {isSunday && (
            <div className="inline-error" style={{ color: '#d97706', backgroundColor: '#fef3c7', borderColor: '#fde68a' }}>
              <AlertCircle size={16} />
              <span>Movements cannot be applied on Sundays.</span>
            </div>
          )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '8px' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setIsApplyOpen(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={isSubmitDisabled}>{applying ? 'Saving...' : 'Save'}</button>
            </div>
          </form>
        </LocalizationProvider>
      </ThemeProvider>
      </Modal>

      {/* View-only slider (no actions) */}
      <MovementDetailsSlider
        isOpen={isSliderOpen}
        onClose={() => setIsSliderOpen(false)}
        movement={selectedMovement}
        showActions={false}
      />
    </div>
  );
}
