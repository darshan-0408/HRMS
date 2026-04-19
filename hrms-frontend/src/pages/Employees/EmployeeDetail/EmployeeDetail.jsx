import styles from './EmployeeDetail.module.css';
import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, UserMinus, Edit, MoreVertical } from 'lucide-react';
import { useQuery, useMutation } from '../../../api/apollo.js';
import { GET_EMPLOYEE, DELETE_EMPLOYEE } from '../../../api/employeeQueries';
import { getStatusBadgeClass, formatStatus } from '../../../utils';
import { useCurrentUser } from '../../../utils/useCurrentUser';

import SummaryTab from './tabs/SummaryTab/SummaryTab';
import AttendanceTab from './tabs/AttendanceTab/AttendanceTab';
import MovementTab from './tabs/MovementTab/MovementTab';
import LeaveTab from './tabs/LeaveTab/LeaveTab';
import EventRegisterTab from './tabs/EventRegisterTab/EventRegisterTab';
import MuiTabs from '@mui/material/Tabs';
import MuiTab from '@mui/material/Tab';
import Skeleton from '@mui/material/Skeleton';
import { ThemeProvider, createTheme } from '@mui/material/styles';

export default function EmployeeDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('summary');
  const [showMenu, setShowMenu] = useState(false);
  const user = useCurrentUser();

  const { data, loading, error } = useQuery(GET_EMPLOYEE, {
    variables: { id },
    fetchPolicy: 'cache-and-network',
  });

  const [deleteEmployee] = useMutation(DELETE_EMPLOYEE, {
    onCompleted: () => navigate('/employees'),
  });

  if (loading && !data) return (
    <div className="page-wrapper" style={{ padding: 0 }}>
      <div className={styles.topBar}>
        <div className={styles.topBarLeft}>
          <Skeleton variant="circular" width={52} height={52} />
          <div className={styles.empInfo}>
            <Skeleton variant="text" width={200} height={32} />
            <Skeleton variant="text" width={150} height={20} />
          </div>
        </div>
      </div>
      <div className={styles.tabsContainer}>
        <Skeleton variant="rectangular" width="100%" height={44} />
      </div>
      <div className={styles.tabContent} style={{ padding: '24px' }}>
        <Skeleton variant="rectangular" width="100%" height={200} style={{ marginBottom: '24px' }} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
          <Skeleton variant="rectangular" width="100%" height={150} />
          <Skeleton variant="rectangular" width="100%" height={150} />
        </div>
      </div>
    </div>
  );
  if (error)   return <div className="page-wrapper" style={{ padding: 24 }}>Error: {error.message}</div>;

  const employee = data?.getEmployee;
  if (!employee) return <div className="page-wrapper" style={{ padding: 24 }}>Employee not found.</div>;

  const cap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '';
  const titlePrefix = employee.title ? `${employee.title}. ` : '';
  const displayName = employee.name
    ? (employee.title ? `${employee.title}. ${employee.name}` : employee.name)
    : `${titlePrefix}${cap(employee.firstName)} ${cap(employee.lastName)}`;

  const handleRelieve = () => {
    if (window.confirm('Are you sure you want to relieve this employee?')) {
      deleteEmployee({ variables: { id } });
    }
  };

  // Member viewing their own profile: isSelfView
  const isSelfView = user.isMember && user.employeeId === id;
  // Only admin/owner can manage employees (edit/relieve)
  const canManage = user.canManageEmployees && employee.status === 'active';
  // Show back arrow only if user can navigate to employee list
  const showBackArrow = !user.isMember;
  // HOD can view but not manage
  const isHODView = user.isHOD;

  const tabs = [
    { id: 'summary', label: 'Summary' },
    { id: 'attendance', label: 'Attendance' },
    { id: 'movements', label: 'Movements' },
    { id: 'leaves', label: 'Leave Applications' },
    ...(!user.isMember ? [{ id: 'events', label: 'Event Register' }] : []),
  ];

  return (
    <div className="page-wrapper" style={{ padding: 0 }}>
      {/* Top Bar */}
      <div className={styles.topBar}>
        <div className={styles.topBarLeft}>
          {showBackArrow && (
            <button className="btn-icon" onClick={() => navigate('/employees')} title="Back to list">
              <ArrowLeft size={18} />
            </button>
          )}
          <div className="avatar avatar-lg">{displayName.charAt(0)}</div>
          <div className={styles.empInfo}>
            <div className={styles.empNameRow}>
              <h2 className={styles.empName}>{displayName}</h2>
              <span className={`badge ${getStatusBadgeClass(employee.status)}`}>
                {formatStatus(employee.status)}
              </span>
            </div>
            <p className={styles.empSub}>
              {employee.empId} • {employee.designation?.name || '—'} • {employee.department?.deptName || '—'}
            </p>
          </div>
        </div>
        <div className={styles.topBarRight} style={{ position: 'relative' }}>
          {canManage && (
            <>
              <button
                className="btn-icon"
                onClick={() => setShowMenu(!showMenu)}
                title="Actions"
              >
                <MoreVertical size={20} />
              </button>
              {showMenu && (
                <div className="dropdown-menu" style={{ display: 'flex', flexDirection: 'column' }}>
                  <button className="dropdown-item" onClick={() => { setShowMenu(false); navigate(`/employees/${id}/edit`); }}>
                    <Edit size={16} /> Edit User
                  </button>
                  <button className="dropdown-item danger" onClick={() => { setShowMenu(false); handleRelieve(); }}>
                    <UserMinus size={16} /> Relieve Employee
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Tabs Bar — MUI scrollable */}
      <div className={styles.tabsContainer}>
        <MuiTabs
          value={activeTab}
          onChange={(e, newVal) => setActiveTab(newVal)}
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
          sx={{
            minHeight: 44,
            '& .MuiTabs-indicator': {
              backgroundColor: '#4f46e5',
              height: '3px',
              borderRadius: '3px 3px 0 0',
            },
            '& .MuiTab-root': {
              textTransform: 'none',
              fontFamily: 'inherit',
              fontWeight: 500,
              fontSize: '14px',
              color: '#6b7280',
              minHeight: 44,
              padding: '0 16px',
              '&.Mui-selected': {
                color: '#4f46e5',
                fontWeight: 600,
              },
            },
            '& .MuiTabs-scrollButtons': {
              color: '#6b7280',
              '&.Mui-disabled': { opacity: 0.3 },
            },
          }}
        >
          {tabs.map((t) => (
            <MuiTab key={t.id} value={t.id} label={t.label} />
          ))}
        </MuiTabs>
      </div>

      {/* Tab Content */}
      <div className={styles.tabContent}>
        {activeTab === 'summary'    && <SummaryTab employee={employee} />}
        {activeTab === 'attendance' && <AttendanceTab employeeId={id} />}
        {activeTab === 'movements'  && <MovementTab employeeId={id} status={employee.status} />}
        {activeTab === 'leaves'     && <LeaveTab employeeId={id} employeeName={displayName} dept={employee.department?.deptName} status={employee.status} />}
        {activeTab === 'events'     && <EventRegisterTab employeeId={id} employee={employee} />}
      </div>
    </div>
  );
}
