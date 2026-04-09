import styles from './Holidays.module.css';
import { useState, useMemo } from 'react';
import { Plus, Edit, Trash2, Filter, CalendarDays, Star, Building2, Calendar } from 'lucide-react';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { useQuery, useMutation } from '../../api/apollo.js';
import { GET_HOLIDAYS, CREATE_HOLIDAY, UPDATE_HOLIDAY, DELETE_HOLIDAY } from '../../api/holidayQueries';
import { VERIFY_PASSWORD } from '../../api/authQueries';
import Modal from '../../components/Modal';
import DeleteConfirmModal from '../../components/DeleteConfirmModal/DeleteConfirmModal';

dayjs.extend(utc);

const CURRENT_YEAR = dayjs().year();

const TYPE_CONFIG = {
  gazetted: { label: 'Gazetted', badgeClass: styles.typeBadgeGazetted, iconClass: styles.statIconGazetted },
  restricted: { label: 'Restricted', badgeClass: styles.typeBadgeRestricted, iconClass: styles.statIconRestricted },
  institutional: { label: 'Institutional', badgeClass: styles.typeBadgeInstitutional, iconClass: styles.statIconInstitutional },
};

export default function Holidays() {
  const [year, setYear] = useState(CURRENT_YEAR);
  const [typeFilter, setTypeFilter] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [editingData, setEditingData] = useState(null);
  const [itemToDelete, setItemToDelete] = useState(null);
  
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [pendingOperation, setPendingOperation] = useState(null);

  const { data, loading, error } = useQuery(GET_HOLIDAYS, {
    variables: { year, ...(typeFilter && { type: typeFilter }) },
  });

  const [createHoliday] = useMutation(CREATE_HOLIDAY, {
    refetchQueries: [{ query: GET_HOLIDAYS, variables: { year } }],
  });
  const [updateHoliday] = useMutation(UPDATE_HOLIDAY, {
    refetchQueries: [{ query: GET_HOLIDAYS, variables: { year } }],
  });
  const [deleteHoliday] = useMutation(DELETE_HOLIDAY, {
    refetchQueries: [{ query: GET_HOLIDAYS, variables: { year } }],
  });
  
  const [verifyAdminPass, { loading: verifying }] = useMutation(VERIFY_PASSWORD);

  const holidays = data?.listHolidays?.items || [];

  // Stats
  const stats = useMemo(() => {
    const g = holidays.filter(h => h.type === 'gazetted').length;
    const r = holidays.filter(h => h.type === 'restricted').length;
    const i = holidays.filter(h => h.type === 'institutional').length;
    return { gazetted: g, restricted: r, institutional: i, total: holidays.length };
  }, [holidays]);

  const isPast = (date) => dayjs(date).startOf('day').isBefore(dayjs().startOf('day'));
  const isToday = (date) => dayjs(date).isSame(dayjs(), 'day');

  const openNew = () => { setEditingData(null); setIsModalOpen(true); };
  const handleEdit = (h) => { setEditingData(h); setIsModalOpen(true); };
  const handleDeleteClick = (h) => { setItemToDelete(h); setIsDeleteOpen(true); };

  const handleConfirmDelete = async () => {
    if (!itemToDelete) return;

    setPendingOperation({ type: 'delete', id: itemToDelete._id });
    setIsDeleteOpen(false);
    setIsPasswordModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const input = {
      name: fd.get('name'),
      date: fd.get('date'),
      type: fd.get('type'),
      description: fd.get('description') || '',
      year: parseInt(fd.get('year'), 10),
    };

    setPendingOperation({ type: 'save', input });
    setIsModalOpen(false);
    setIsPasswordModalOpen(true);
  };

  const executePendingOperation = async (e) => {
    e.preventDefault();
    try {
      const { data } = await verifyAdminPass({ variables: { password } });
      if (!data.verifyAdminPassword) {
        alert('Incorrect password');
        return;
      }

      if (pendingOperation.type === 'save') {
        if (editingData) {
          await updateHoliday({ variables: { id: editingData._id, input: pendingOperation.input } });
        } else {
          await createHoliday({ variables: { input: pendingOperation.input } });
        }
      } else if (pendingOperation.type === 'delete') {
        await deleteHoliday({ variables: { id: pendingOperation.id } });
      }

      setIsPasswordModalOpen(false);
      setPassword('');
      setPendingOperation(null);
      setItemToDelete(null);
      setEditingData(null);
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="page-wrapper">
      <div className="page-header">
        <h2 className="page-title">Holidays</h2>
        <button className="btn btn-primary" onClick={openNew}>
          <Plus size={16} /> Add Holiday
        </button>
      </div>

      {/* Stats */}
      <div className={styles.statsRow}>
        <div className={styles.statCard}>
          <div className={`${styles.statIcon} ${styles.statIconTotal}`}>
            <Calendar size={18} />
          </div>
          <div className={styles.statContent}>
            <span className={styles.statCount}>{stats.total}</span>
            <span className={styles.statLabel}>Total</span>
          </div>
        </div>
        <div className={styles.statCard}>
          <div className={`${styles.statIcon} ${styles.statIconGazetted}`}>
            <Star size={18} />
          </div>
          <div className={styles.statContent}>
            <span className={styles.statCount}>{stats.gazetted}</span>
            <span className={styles.statLabel}>Gazetted</span>
          </div>
        </div>
        <div className={styles.statCard}>
          <div className={`${styles.statIcon} ${styles.statIconRestricted}`}>
            <CalendarDays size={18} />
          </div>
          <div className={styles.statContent}>
            <span className={styles.statCount}>{stats.restricted}</span>
            <span className={styles.statLabel}>Restricted</span>
          </div>
        </div>
        <div className={styles.statCard}>
          <div className={`${styles.statIcon} ${styles.statIconInstitutional}`}>
            <Building2 size={18} />
          </div>
          <div className={styles.statContent}>
            <span className={styles.statCount}>{stats.institutional}</span>
            <span className={styles.statLabel}>Institutional</span>
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className={styles.toolbar}>
        <div className="filter-bar">
          <div className={styles.filterIcon}><Filter size={16} /> Filters</div>
          <div className={styles.yearSelector}>
            <label>Year</label>
            <input
              type="number"
              className={styles.yearInput}
              value={year}
              min="2000"
              max="2100"
              onChange={(e) => setYear(parseInt(e.target.value, 10))}
            />
          </div>
          <select className="filter-select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="">All Types</option>
            <option value="gazetted">Gazetted</option>
            <option value="restricted">Restricted</option>
            <option value="institutional">Institutional</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="card" style={{ padding: 0 }}>
        {loading && <p className="text-muted text-center py-4">Loading holidays...</p>}
        {error && <p className="text-danger text-center py-4">Error: {error.message}</p>}
        <div className="table-wrapper" style={{ border: 'none', borderRadius: 0, boxShadow: 'none' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Date</th>
                <th>Day</th>
                <th>Holiday Name</th>
                <th>Type</th>
                <th>Description</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {holidays.length > 0 ? holidays.map((h, idx) => {
                const cfg = TYPE_CONFIG[h.type] || TYPE_CONFIG.gazetted;
                const past = isPast(h.date);
                const today = isToday(h.date);
                return (
                  <tr key={h._id} style={past ? { opacity: 0.55 } : today ? { background: 'var(--color-primary-50)' } : {}}>
                    <td className="text-muted">{idx + 1}</td>
                    <td className="font-medium text-primary">{dayjs(h.date).format('DD MMM YYYY')}</td>
                    <td><span className={styles.dayOfWeek}>{dayjs(h.date).format('dddd')}</span></td>
                    <td className="font-semibold">{h.name}</td>
                    <td><span className={`${styles.typeBadge} ${cfg.badgeClass}`}>{cfg.label}</span></td>
                    <td><span className={styles.descriptionCell} title={h.description}>{h.description || '—'}</span></td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '8px' }}>
                        <button className="btn-icon" onClick={() => handleEdit(h)} title="Edit"><Edit size={16} /></button>
                        <button className="btn-icon text-danger" onClick={() => handleDeleteClick(h)} title="Delete"><Trash2 size={16} /></button>
                      </div>
                    </td>
                  </tr>
                );
              }) : !loading && (
                <tr>
                  <td colSpan="7">
                    <div className="empty-state">
                      <CalendarDays size={32} />
                      <p>No holidays found for {year}.</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create/Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingData ? 'Edit Holiday' : 'Add Holiday'}
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setIsModalOpen(false)}>Cancel</button>
            <button type="submit" form="holiday-form" className="btn btn-primary">Save</button>
          </>
        }
      >
        <form id="holiday-form" onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="form-group">
            <label className="form-label">Holiday Name *</label>
            <input type="text" name="name" className="form-input" defaultValue={editingData?.name || ''} required placeholder="e.g. Republic Day" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div className="form-group">
              <label className="form-label">Date *</label>
              <input
                type="date"
                name="date"
                className="form-input"
                defaultValue={editingData ? dayjs(editingData.date).format('YYYY-MM-DD') : ''}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Year *</label>
              <input type="number" name="year" className="form-input" defaultValue={editingData?.year || year} min="2000" max="2100" required />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Type *</label>
            <select name="type" className="form-input" defaultValue={editingData?.type || 'gazetted'} required>
              <option value="gazetted">Gazetted</option>
              <option value="restricted">Restricted</option>
              <option value="institutional">Institutional</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Description</label>
            <input type="text" name="description" className="form-input" defaultValue={editingData?.description || ''} placeholder="Optional description" />
          </div>
        </form>
      </Modal>

      {/* Delete Confirm */}
      <DeleteConfirmModal
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Delete Holiday"
        message="Are you sure you want to delete this holiday? This may negatively affect leave balances and movement calculations."
      />

      {/* Password Re-verification Modal */}
      <Modal
        isOpen={isPasswordModalOpen}
        onClose={() => { setIsPasswordModalOpen(false); setPassword(''); setPendingOperation(null); }}
        title="Admin Re-authentication Required"
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => { setIsPasswordModalOpen(false); setPassword(''); setPendingOperation(null); }}>Cancel</button>
            <button type="submit" form="password-form" className="btn btn-danger" disabled={verifying}>
              {verifying ? 'Verifying...' : 'Confirm Disruption'}
            </button>
          </>
        }
      >
        <div style={{ marginBottom: '16px', background: '#fef3c7', color: '#92400e', padding: '12px', borderRadius: '6px', fontSize: '13px' }}>
          <strong>Warning:</strong> Modifying a holiday triggers global synchronization. Any pre-approved leaves overlapping this date may be automatically credited or deducted, and scheduled movements may be cancelled.
        </div>
        <form id="password-form" onSubmit={executePendingOperation}>
          <div className="form-group">
            <label className="form-label">Super Admin Password *</label>
            <input 
              type="password" 
              className="form-input" 
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your login password" 
              required 
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
