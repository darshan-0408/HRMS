import styles from './EventRegisterTab.module.css';
import { useState, useMemo, useCallback } from 'react';
import { Filter, Search, Calendar, Activity, ArrowRight, Briefcase, Sun, DollarSign, Users, Clock, Download } from 'lucide-react';
import dayjs from 'dayjs';
import { useQuery, useApolloClient } from '../../../../../api/apollo.js';
import { GET_EMPLOYEE_EVENTS, GET_EMPLOYEE_EVENT_STATS } from '../../../../../api/eventRegisterQueries';
import Modal from '../../../../../components/Modal/Modal';
import usePdfDownload from '../../../../Reports/hooks/usePdfDownload.js';
import { GET_INSTITUTION_SETTINGS } from '../../../../../api/settingsQueries.js';
import { useCurrentUser } from '../../../../../utils/useCurrentUser.js';

// ── Helpers ──────────────────────────────────────────────
const TYPE_CONFIG = {
  leave:     { icon: '🟢', label: 'Leave',     badge: styles.badgeLeave,     card: styles.eventLeave,     stat: styles.statLeave },
  movement:  { icon: '🔵', label: 'Movement',  badge: styles.badgeMovement,  card: styles.eventMovement,  stat: styles.statMovement },
  lifecycle: { icon: '🟣', label: 'Lifecycle', badge: styles.badgeLifecycle, card: styles.eventLifecycle, stat: styles.statLifecycle },
  holiday:   { icon: '🟡', label: 'Holiday',   badge: styles.badgeHoliday,   card: styles.eventHoliday,   stat: styles.statHoliday },
  balance:   { icon: '🔴', label: 'Balance',   badge: styles.badgeBalance,   card: styles.eventBalance,   stat: styles.statBalance },
};

const STAT_ICONS = {
  all:       <Activity size={16} />,
  leave:     <Calendar size={16} />,
  movement:  <ArrowRight size={16} />,
  lifecycle: <Users size={16} />,
  holiday:   <Sun size={16} />,
  balance:   <DollarSign size={16} />,
};

function getTypeConfig(eventType) {
  return TYPE_CONFIG[eventType] || TYPE_CONFIG.lifecycle;
}

function formatActionLabel(action) {
  if (!action) return '';
  // "leave.applied" → "Applied"
  const parts = action.split('.');
  const last = parts[parts.length - 1];
  return last.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function cleanDesc(desc) {
  if (!desc) return '-';
  return desc
    .replace(/ \(\d{2}:\d{2} to \d{2}:\d{2}\)/g, '')
    .replace(/ \(\d{2}:\d{2} - \d{2}:\d{2}\)/g, '')
    .replace(/\.? New time: \d{2}:\d{2}-\d{2}:\d{2}/g, '')
    .replace(/ \(HOD\) \(HOD\)/g, ' (HOD)')
    .replace(/ \(Owner\) \(Owner\)/g, ' (Owner)')
    .replace(/ \(Admin\) \(Admin\)/g, ' (Admin)')
    .replace(/ \(Owner\) \(Admin\)/g, ' (Owner)')
    .replace(/ \(Admin\) \(Owner\)/g, ' (Admin)')
    .replace(/ \(Super Admin\) \(Admin\)/g, ' (Super Admin)');
}

function formatTime12(timeStr) {
  if (!timeStr) return '';
  const [h, m] = timeStr.split(':');
  const d = new Date(); d.setHours(h, m);
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

function getMovementDetails(event) {
  if (event.eventType !== 'movement' || !event.metadata) return '';
  const md = event.metadata;
  if (!md.movementDate) return '';
  const pDate = dayjs(md.movementDate).format('DD MMM YYYY');
  if (md.startTime && md.endTime) {
     return `\n(Applied Date: ${pDate}, Time: ${formatTime12(md.startTime)} - ${formatTime12(md.endTime)})`;
  }
  return `\n(Applied Date: ${pDate})`;
}

export default function EventRegisterTab({ employeeId, employee }) {
  const [page, setPage] = useState(1);
  const [activeType, setActiveType] = useState(null); // null = all
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const client = useApolloClient();
  const { data: instData } = useQuery(GET_INSTITUTION_SETTINGS);
  const inst = instData?.getInstitutionSettings || {};
  const { generating: pdfGenerating, generatePdf } = usePdfDownload();
  const user = useCurrentUser();
  const [filters, setFilters] = useState({
    search: '',
    fromDate: '',
    toDate: '',
  });
  const limit = 15;

  // Build filter object for the query
  const queryFilter = useMemo(() => {
    const f = {};
    if (activeType) f.eventType = activeType;
    if (filters.search.trim()) f.search = filters.search.trim();
    if (filters.fromDate) f.fromDate = filters.fromDate;
    if (filters.toDate) f.toDate = filters.toDate;
    return f;
  }, [activeType, filters]);

  const { data: eventsData, loading: eventsLoading } = useQuery(GET_EMPLOYEE_EVENTS, {
    variables: { employeeId, filter: queryFilter, page, limit },
    fetchPolicy: 'cache-and-network',
  });

  const { data: statsData } = useQuery(GET_EMPLOYEE_EVENT_STATS, {
    variables: { employeeId },
    fetchPolicy: 'cache-and-network',
  });

  const stats = statsData?.getEmployeeEventStats || {};
  const events = eventsData?.getEmployeeEvents?.events || [];
  const total = eventsData?.getEmployeeEvents?.total || 0;
  const totalPages = eventsData?.getEmployeeEvents?.totalPages || 1;

  // Group events by month
  const groupedEvents = useMemo(() => {
    const groups = {};
    for (const event of events) {
      const monthKey = dayjs(event.eventDate).format('MMMM YYYY');
      if (!groups[monthKey]) groups[monthKey] = [];
      groups[monthKey].push(event);
    }
    return groups;
  }, [events]);

  const handleTypeFilter = useCallback((type) => {
    setActiveType(prev => prev === type ? null : type);
    setPage(1);
  }, []);

  const handleFilterChange = useCallback((key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setPage(1);
  }, []);

  // ── Stat cards config ──────────────────────────────────
  const statCards = [
    { key: null,         label: 'All Events', value: stats.totalEvents || 0, colorClass: styles.statAll, icon: STAT_ICONS.all },
    { key: 'leave',      label: 'Leave',      value: stats.leaveEvents || 0, colorClass: styles.statLeave, icon: STAT_ICONS.leave },
    { key: 'movement',   label: 'Movement',   value: stats.movementEvents || 0, colorClass: styles.statMovement, icon: STAT_ICONS.movement },
    { key: 'lifecycle',  label: 'Lifecycle',   value: stats.lifecycleEvents || 0, colorClass: styles.statLifecycle, icon: STAT_ICONS.lifecycle },
    { key: 'holiday',    label: 'Holiday',     value: stats.holidayEvents || 0, colorClass: styles.statHoliday, icon: STAT_ICONS.holiday },
    { key: 'balance',    label: 'Balance',     value: stats.balanceEvents || 0, colorClass: styles.statBalance, icon: STAT_ICONS.balance },
  ];

  const generatePDF = async (action) => {
    try {
      setIsExporting(true);

      // Fetch all events for the current filter without pagination
      const { data } = await client.query({
        query: GET_EMPLOYEE_EVENTS,
        variables: { employeeId, filter: queryFilter, page: 1, limit: 10000 },
        fetchPolicy: 'network-only'
      });

      const exportEvents = data?.getEmployeeEvents?.events || [];
      if (exportEvents.length === 0) {
        alert('No events to export matching the current filters.');
        setIsExporting(false);
        setIsExportModalOpen(false);
        return;
      }

      const tableColumn = ["Date", "Type", "Event", "Description"];
      const tableRows = [];

      exportEvents.forEach(event => {
        const config = getTypeConfig(event.eventType);
        tableRows.push([
          dayjs(event.eventDate).format('DD MMM YYYY, hh:mm A'),
          config.label,
          cleanDesc(event.title),
          cleanDesc(event.description) + getMovementDetails(event)
        ]);
      });

      const filterText = [];
      if (activeType) filterText.push(`Type: ${getTypeConfig(activeType).label}`);
      if (filters.search) filterText.push(`Search: "${filters.search}"`);
      if (filters.fromDate || filters.toDate) {
        filterText.push(`Date: ${filters.fromDate || 'Start'} to ${filters.toDate || 'End'}`);
      }

      const empDetails = employee ? `Employee Details: ${employee.title ? employee.title + '. ' : ''}${employee.firstName} ${employee.lastName} | ${employee.designation?.name || '-'} | ${employee.department?.deptName || '-'}` : '';
      const summaryText = filterText.length > 0 ? `${empDetails}\nFilters: ${filterText.join(' | ')}` : empDetails;

      const hodName = user.isHOD ? `${user.title ? user.title + '. ' : ''}${user.firstName} ${user.lastName}`.trim() : '';
      const hodDeptName = user.departmentName || '';

      await generatePdf({
        columns: tableColumn,
        rows: tableRows,
        renderPdfRow: (row) => row,
        reportTitle: 'Employee Event Register',
        filterSummary: summaryText,
        orgName: inst.orgName || '',
        institutionName: inst.institutionName || '',
        address: inst.address || '',
        logoUrl: inst.logoUrl || '',
        departmentName: employee?.department?.deptName || '',
        userRole: user.role,
        hodName,
        hodDeptName,
        mode: action
      });

      setIsExportModalOpen(false);
    } catch (error) {
      console.error('Error generating PDF:', error);
      alert('Failed to generate PDF. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className={styles.container}>
      {/* ── Stats Row ── */}
      <div className={styles.statsRow}>
        {statCards.map((s) => (
          <div
            key={s.label}
            className={`${styles.statCard} ${s.colorClass} ${activeType === s.key ? styles.statCardActive : ''}`}
            onClick={() => handleTypeFilter(s.key)}
            title={`Filter by ${s.label}`}
          >
            <div className={styles.statIcon}>{s.icon}</div>
            <div className={styles.statContent}>
              <span className={styles.statLabel}>{s.label}</span>
              <span className={styles.statValue}>{s.value}</span>
            </div>
          </div>
        ))}
      </div>

      {/* ── Filters Toolbar ── */}
      <div className={styles.toolbar}>
        <div className={styles.filterGroup}>
          <div className={styles.filterIcon}><Filter size={16} /> Filters</div>

          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              className={styles.searchInput}
              style={{ paddingLeft: 30 }}
              placeholder="Search events..."
              value={filters.search}
              onChange={(e) => handleFilterChange('search', e.target.value)}
            />
          </div>

          <div className={styles.dateField}>
            <label className={styles.dateLabel}>From</label>
            <input
              type="date"
              className={styles.dateInput}
              value={filters.fromDate}
              max={filters.toDate || undefined}
              onChange={(e) => handleFilterChange('fromDate', e.target.value)}
            />
          </div>
          <span className={styles.dateSep}>→</span>
          <div className={styles.dateField}>
            <label className={styles.dateLabel}>To</label>
            <input
              type="date"
              className={styles.dateInput}
              value={filters.toDate}
              min={filters.fromDate || undefined}
              onChange={(e) => handleFilterChange('toDate', e.target.value)}
            />
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div className={styles.pageInfo}>
            {total} event{total !== 1 ? 's' : ''} found
          </div>
          <button
            className="btn btn-secondary"
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            onClick={() => setIsExportModalOpen(true)}
          >
            <Download size={16} /> Export
          </button>
        </div>
      </div>

      {/* ── Timeline ── */}
      {eventsLoading && events.length === 0 ? (
        <div className={styles.emptyState}>
          <div className={styles.emptyIcon}><Clock size={24} /></div>
          <p>Loading events...</p>
        </div>
      ) : Object.keys(groupedEvents).length === 0 ? (
        <div className={styles.emptyState}>
          <div className={styles.emptyIcon}><Activity size={24} /></div>
          <p>No events found{activeType ? ` for ${activeType}` : ''}.</p>
        </div>
      ) : (
        <div className={styles.timeline}>
          {Object.entries(groupedEvents).map(([month, monthEvents]) => (
            <div key={month} className={styles.monthGroup}>
              <div className={styles.monthLabel}>{month}</div>
              {monthEvents.map((event) => {
                const config = getTypeConfig(event.eventType);
                return (
                  <div key={event._id} className={`${styles.eventCard} ${config.card}`}>
                    <div className={styles.eventHeader}>
                      <span className={styles.eventTitle}>
                        {config.icon} {cleanDesc(event.title)}
                      </span>
                      <span className={styles.eventDate}>
                        {dayjs(event.eventDate).format('DD MMM YYYY, hh:mm A')}
                      </span>
                    </div>

                    <div className={styles.eventMeta}>
                      <span className={`${styles.eventTypeBadge} ${config.badge}`}>
                        {config.label}
                      </span>
                      <span className={styles.actionBadge}>
                        {formatActionLabel(event.eventAction)}
                      </span>
                      {event.effectiveDate && (
                        <span className={styles.actionBadge}>
                          <Calendar size={10} style={{ marginRight: 3 }} />
                          Effective: {dayjs(event.effectiveDate).format('DD MMM YYYY')}
                        </span>
                      )}
                    </div>

                    {event.description && (
                      <div className={styles.eventDescription} style={{ whiteSpace: 'pre-wrap' }}>
                        {cleanDesc(event.description)}
                        <span style={{ color: 'var(--text-muted)' }}>{getMovementDetails(event)}</span>
                      </div>
                    )}

                    {event.tags && event.tags.length > 0 && (
                      <div className={styles.tagsList}>
                        {event.tags.map((tag, idx) => (
                          <span key={idx} className={styles.tag}>{tag}</span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}

      {/* ── Pagination ── */}
      {totalPages > 1 && (
        <div className={styles.pagination}>
          <button
            className="btn btn-secondary"
            disabled={page <= 1}
            onClick={() => setPage(p => p - 1)}
          >
            ← Prev
          </button>
          <span className={styles.pageInfo}>
            Page {page} of {totalPages}
          </span>
          <button
            className="btn btn-secondary"
            disabled={page >= totalPages}
            onClick={() => setPage(p => p + 1)}
          >
            Next →
          </button>
        </div>
      )}

      {/* ── Export Modal ── */}
      <Modal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        title="Export Event Register"
        size="md"
        footer={null}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '16px 0' }}>
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px', margin: 0 }}>
            Choose how you want to export the currently filtered events.
            ({total} event{total !== 1 ? 's' : ''} will be included).
          </p>
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '16px' }}>
            <button
              className="btn btn-secondary"
              onClick={() => setIsExportModalOpen(false)}
            >
              Cancel
            </button>
            <button
              className="btn btn-primary"
              style={{ background: 'var(--color-surface)', color: 'var(--color-primary-600)', border: '1px solid var(--color-primary-300)' }}
              onClick={() => generatePDF('view')}
              disabled={isExporting || total === 0}
            >
              {isExporting ? 'Generating...' : 'View PDF'}
            </button>
            <button
              className="btn btn-primary"
              onClick={() => generatePDF('download')}
              disabled={isExporting || total === 0}
            >
              {isExporting ? 'Generating...' : 'Download PDF'}
            </button>
          </div>
        </div>
      </Modal>

    </div>
  );
}
