import styles from './Sidebar.module.css';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Users, CalendarCheck, ArrowRightLeft,
  Clock, CheckSquare, Settings, ChevronRight, Building2, Shield, CalendarDays
} from 'lucide-react';
import { useCurrentUser, ROLE_LABELS } from '../../utils/useCurrentUser';

const saasNavItems = [
  { label: 'Platform Overview', icon: LayoutDashboard, path: '/' },
];

const settingsItem = { label: 'Settings', icon: Settings, path: '/settings' };

export default function Sidebar({ isCollapsed, onToggle }) {
  const location = useLocation();
  const user = useCurrentUser();

  const isActive = (path) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname.startsWith(path);
  };

  // Build nav items based on role
  const getNavItems = () => {
    if (user.isSuperAdmin) return saasNavItems;

    if (user.isMember) {
      const memberItems = [
        {
          label: 'My Profile',
          icon: Users,
          path: user.employeeId ? `/employees/${user.employeeId}` : '/employees'
        },
        { label: 'Leave Applications', icon: CalendarCheck, path: '/leave-applications' },
        { label: 'Movement Register', icon: ArrowRightLeft, path: '/movement-register' },
      ];
      return memberItems;
    }

    if (user.isHOD) {
      return [
        { label: 'Dashboard', icon: LayoutDashboard, path: '/' },
        { label: 'Employees', icon: Users, path: '/employees' },
        { label: 'Leave Applications', icon: CalendarCheck, path: '/leave-applications' },
        { label: 'Movement Register', icon: ArrowRightLeft, path: '/movement-register' },
        { label: 'Approvals', icon: CheckSquare, path: '/approvals' },
      ];
    }

    // Admin / Owner — full access
    return [
      { label: 'Dashboard', icon: LayoutDashboard, path: '/' },
      { label: 'Employees', icon: Users, path: '/employees' },
      { label: 'Leave Applications', icon: CalendarCheck, path: '/leave-applications' },
      { label: 'Movement Register', icon: ArrowRightLeft, path: '/movement-register' },
      { label: 'Attendance', icon: Clock, path: '/attendance' },
      { label: 'Holidays', icon: CalendarDays, path: '/holidays' },
      { label: 'Approvals', icon: CheckSquare, path: '/approvals' },
    ];
  };

  const navItems = getNavItems();
  const showSettings = user.canAccessSettings;

  // For member, check active state differently (employee path includes ID)
  const checkActive = (path) => {
    if (user.isMember && path.startsWith('/employees/')) {
      return location.pathname.startsWith('/employees/');
    }
    return isActive(path);
  };

  return (
    <aside className={`${styles.sidebar} ${isCollapsed ? styles.collapsed : ''}`}>
      {/* Logo */}
      <div className={styles.logo} onClick={onToggle} title="Toggle Sidebar">
        <div className={styles.logoIcon}>
          <Building2 size={20} />
        </div>
        <div className={styles.logoText}>
          <span className={styles.logoName}>HRMS</span>
          <span className={styles.logoSub}>SaaS Platform</span>
        </div>
      </div>

      {/* Nav */}
      <nav className={styles.nav}>
        <p className={styles.navGroup}>{user.isSuperAdmin ? 'Platform Management' : 'Main Menu'}</p>
        <ul className={styles.navList}>
          {navItems.map(({ label, icon: Icon, path }) => (
            <li key={path}>
              <NavLink
                to={path}
                className={`${styles.navItem} ${checkActive(path) ? styles.navItemActive : ''}`}
                title={isCollapsed ? label : ''}
              >
                <Icon size={18} className={styles.navIcon} />
                <span className={styles.navLabel}>{label}</span>
                {checkActive(path) && <ChevronRight size={14} className={styles.navChevron} />}
              </NavLink>
            </li>
          ))}
        </ul>

        {showSettings && (
          <>
            <div className={styles.divider} />
            <p className={styles.navGroup}>System</p>
            <ul className={styles.navList}>
              <li>
                <NavLink
                  to={settingsItem.path}
                  className={`${styles.navItem} ${isActive(settingsItem.path) ? styles.navItemActive : ''}`}
                  title={isCollapsed ? settingsItem.label : ''}
                >
                  <Settings size={18} className={styles.navIcon} />
                  <span className={styles.navLabel}>Settings</span>
                  {isActive(settingsItem.path) && <ChevronRight size={14} className={styles.navChevron} />}
                </NavLink>
              </li>
            </ul>
          </>
        )}
      </nav>

      {/* Bottom */}
      <div className={styles.sidebarBottom}>
        <div className={styles.adminBadge}>
          <div className={styles.adminAvatar}>{user.username[0]?.toUpperCase()}</div>
          <div>
            <p className={styles.adminName}>{user.username}</p>
            <p className={styles.adminRole}>{user.displayRole}</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
