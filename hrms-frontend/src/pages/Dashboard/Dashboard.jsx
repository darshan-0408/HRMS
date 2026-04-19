import styles from './Dashboard.module.css';
import { useNavigate } from 'react-router-dom';
import { Users, Clock, CalendarCheck, CheckSquare, Gift, UserPlus, ArrowRight, Building2 } from 'lucide-react';
import { useQuery } from '../../api/apollo.js';
import { GET_DASHBOARD_STATS } from '../../api/dashboardQueries';
import TenantsDashboard from '../SuperAdmin/TenantsDashboard/TenantsDashboard';
import { formatDateShort } from '../../utils';
import Skeleton from '@mui/material/Skeleton';

function DashboardSkeleton() {
  return (
    <div className={`page-wrapper`}>
      <div className="page-header" style={{ marginBottom: '16px' }}>
        <Skeleton variant="text" width={250} height={40} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', marginBottom: '24px' }}>
        {[1, 2, 3, 4].map(i => <Skeleton key={i} variant="rectangular" height={100} style={{ borderRadius: '12px' }} />)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '24px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <Skeleton variant="rectangular" height={300} style={{ borderRadius: '12px' }} />
          <Skeleton variant="rectangular" height={300} style={{ borderRadius: '12px' }} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <Skeleton variant="rectangular" height={300} style={{ borderRadius: '12px' }} />
          <Skeleton variant="rectangular" height={300} style={{ borderRadius: '12px' }} />
        </div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
  const isSuperAdmin = userData.role === 'super-admin';

  const isHOD = userData.role === 'hod';

  const { data, loading } = useQuery(GET_DASHBOARD_STATS, {
    variables: { departmentId: isHOD ? userData.departmentId : undefined },
    fetchPolicy: 'cache-and-network',
    skip: isSuperAdmin
  });

  if (isSuperAdmin) {
    return <TenantsDashboard />;
  }

  const stats = data?.getDashboardStats;

  const todayStr = new Date().toISOString().split('T')[0];

  // Helper to format birthday date box
  const formatDateBox = (dateStr) => {
    if (!dateStr) return { month: '—', day: '—' };
    const d = new Date(dateStr);
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    return { month: months[d.getMonth()], day: d.getDate() };
  };

  if (loading && !stats) {
    return <DashboardSkeleton />;
  }

  return (
    <div className={`page-wrapper ${styles.dashboard}`}>
      <div className="page-header" style={{ marginBottom: '24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <h2 className="page-title">Dashboard Overview</h2>
          <span className="text-muted text-sm">As of {formatDateShort(todayStr)}</span>
        </div>

        {isHOD && userData.departmentName && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: '8px',
            backgroundColor: '#eff6ff', color: '#1d4ed8', border: '1px solid #dbeafe',
            padding: '8px 16px', borderRadius: '50px', fontWeight: '600',
            fontSize: '14px', boxShadow: '0 2px 4px rgba(0,0,0,0.05)'
          }}>
            <Building2 size={18} />
            <span>{userData.departmentName}</span>
          </div>
        )}
      </div>

      {/* Top 4 Stats */}
      <div className={styles.statsGrid}>
        <div className={styles.statCard}>
          <div className={`${styles.statIcon} ${styles.blue}`}><Users size={20} /></div>
          <div className={styles.statInfo}>
            <span className={styles.statLabel}>Total Employees</span>
            <span className={styles.statValue}>{stats?.totalEmployees ?? 0}</span>
          </div>
        </div>

        <div className={styles.statCard}>
          <div className={`${styles.statIcon} ${styles.green}`}><Clock size={20} /></div>
          <div className={styles.statInfo}>
            <span className={styles.statLabel}>Present Today</span>
            <span className={styles.statValue}>—</span>
          </div>
          <div className={styles.statExtra}>
            <span className="text-muted text-xs">Attendance not tracked</span>
          </div>
        </div>

        <div className={styles.statCard} onClick={() => navigate('/leave-applications')} style={{ cursor: 'pointer' }}>
          <div className={`${styles.statIcon} ${styles.orange}`}><CalendarCheck size={20} /></div>
          <div className={styles.statInfo}>
            <span className={styles.statLabel}>Pending Leaves</span>
            <span className={styles.statValue}>{stats?.pendingLeaves ?? 0}</span>
          </div>
          <div className={styles.statExtra}>
            <span className={styles.statLink}>View all <ArrowRight size={12} /></span>
          </div>
        </div>

        <div className={styles.statCard} onClick={() => navigate('/approvals')} style={{ cursor: 'pointer' }}>
          <div className={`${styles.statIcon} ${styles.red}`}><CheckSquare size={20} /></div>
          <div className={styles.statInfo}>
            <span className={styles.statLabel}>Pending Approvals</span>
            <span className={styles.statValue}>{stats?.pendingApprovals ?? 0}</span>
          </div>
          <div className={styles.statExtra}>
            <span className={styles.statLink}>View all <ArrowRight size={12} /></span>
          </div>
        </div>
      </div>

      <div className={styles.mainGrid}>
        {/* Left Column */}
        <div className={styles.leftCol}>
          {/* On Leave Today */}
          <div className="card">
            <h3 className={styles.sectionTitle}>On Leave Today <span className="badge badge-inactive" style={{ marginLeft: 8 }}>{stats?.onLeaveToday?.length ?? 0}</span></h3>
            {stats?.onLeaveToday?.length > 0 ? (
              <div className={styles.listContainer}>
                {stats.onLeaveToday.map(emp => (
                  <div key={emp.empId} className={styles.listItem}>
                    <div className="avatar">{emp.name.charAt(0)}</div>
                    <div className={styles.listText}>
                      <span className="font-semibold text-primary">{emp.name}</span>
                      <span className="text-xs text-muted">{emp.department} • {emp.leaveType}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted text-sm py-4 text-center">No employees on leave today.</p>
            )}
          </div>

          {/* New Hires */}
          <div className="card">
            <h3 className={styles.sectionTitle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><UserPlus size={18} className="text-primary" /> New Hires (Last 30 Days)</div>
            </h3>
            {stats?.newHires?.length > 0 ? (
              <div className={styles.listContainer}>
                {stats.newHires.map(emp => (
                  <div key={emp.empId} className={styles.listItem}>
                    <div className="avatar" style={{ background: 'var(--color-primary-600)', color: 'white' }}>{emp.name.charAt(0)}</div>
                    <div className={styles.listText}>
                      <span className="font-semibold text-primary">{emp.name}</span>
                      <span className="text-xs text-muted">{emp.designation} • Joined {formatDateShort(emp.doj)}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted text-sm py-4 text-center">No new hires recently.</p>
            )}
          </div>
        </div>

        {/* Right Column */}
        <div className={styles.rightCol}>
          {/* Birthdays */}
          <div className="card">
            <h3 className={styles.sectionTitle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Gift size={18} style={{ color: '#ec4899' }} /> Upcoming Birthdays</div>
            </h3>
            {stats?.upcomingBirthdays?.length > 0 ? (
              <div className={styles.listContainer}>
                {stats.upcomingBirthdays.map(emp => {
                  const { month, day } = formatDateBox(emp.dob);
                  return (
                    <div key={emp.empId} className={styles.listItem}>
                      <div className={styles.dateBox}>
                        <span style={{ fontSize: 10, textTransform: 'uppercase', fontWeight: 700 }}>{month}</span>
                        <span style={{ fontSize: 16, fontWeight: 800 }}>{day}</span>
                      </div>
                      <div className={styles.listText}>
                        <span className="font-semibold text-primary">{emp.name}</span>
                        <span className="text-xs text-muted">{emp.department}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-muted text-sm py-4 text-center">No upcoming birthdays.</p>
            )}
          </div>

          {/* Work Anniversaries */}
          <div className="card">
            <h3 className={styles.sectionTitle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><CheckSquare size={18} style={{ color: '#8b5cf6' }} /> Work Anniversaries Today</div>
            </h3>
            {stats?.workAnniversaries?.length > 0 ? (
              <div className={styles.listContainer}>
                {stats.workAnniversaries.map(emp => (
                  <div key={emp.empId} className={styles.listItem}>
                    <div className={styles.dateBoxWrapper}>
                      <span className={styles.yearsBadge}>{emp.years} Yrs</span>
                    </div>
                    <div className={styles.listText}>
                      <span className="font-semibold text-primary">{emp.name}</span>
                      <span className="text-xs text-muted">{emp.department} • Joined {new Date(emp.doj).getFullYear()}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted text-sm py-4 text-center">No work anniversaries today.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
