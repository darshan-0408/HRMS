import React, { useState } from 'react';
import styles from './SettingsLayout.module.css';
import { NavLink, Outlet } from 'react-router-dom';
import { Calendar, Briefcase, Users, LayoutList, Award, ArrowRightLeft, User, Building, ChevronDown, ChevronRight, Settings, Library } from 'lucide-react';

export default function SettingsLayout() {
  const [openGeneral, setOpenGeneral] = useState(true);
  const [openSettings, setOpenSettings] = useState(true);
  const [openOrg, setOpenOrg] = useState(true);

  const generalTabs = [
    { name: 'Personal', path: '/settings/personal', icon: <User size={18} /> },
    { name: 'Institution', path: '/settings/institution', icon: <Building size={18} /> },
  ];

  const organizationTabs = [
    { name: 'Stream', path: '/settings/stream', icon: <Library size={18} /> },
  ];

  const settingsTabs = [
    { name: 'Leave Types', path: '/settings/leave-types', icon: <Calendar size={18} /> },
    { name: 'HRMS Departments', path: '/settings/departments', icon: <Briefcase size={18} /> },
    { name: 'Designations', path: '/settings/designations', icon: <Award size={18} /> },
    { name: 'Employee Categories', path: '/settings/emp-categories', icon: <Users size={18} /> },
    { name: 'Employee Types', path: '/settings/emp-types', icon: <LayoutList size={18} /> },
    { name: 'Movement Settings', path: '/settings/movement', icon: <ArrowRightLeft size={18} /> }
  ];

  return (
    <div className={`page-wrapper ${styles.container}`}>
      <div className={styles.layout}>
        {/* Sidebar Nav */}
        <aside className={styles.sidebar}>
          <nav className={styles.nav}>

            {/* General Settings Section */}
            <div className={styles.section}>
              <button 
                className={styles.sectionHeader} 
                onClick={() => setOpenGeneral(!openGeneral)}
              >
                <div className={styles.sectionTitle}>
                  <Settings size={18} />
                  <span>General Settings</span>
                </div>
                {openGeneral ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
              </button>
              
              {openGeneral && (
                <div className={styles.sectionContent}>
                  {generalTabs.map((tab) => (
                    <NavLink
                      key={tab.path}
                      to={tab.path}
                      className={({ isActive }) => `${styles.navLink} ${isActive ? styles.active : ''}`}
                    >
                      {tab.icon}
                      {tab.name}
                    </NavLink>
                  ))}
                </div>
              )}
            </div>

            {/* Organization Settings Section */}
            <div className={styles.section}>
              <button 
                className={styles.sectionHeader} 
                onClick={() => setOpenOrg(!openOrg)}
              >
                <div className={styles.sectionTitle}>
                  <Building size={18} />
                  <span>Organization Settings</span>
                </div>
                {openOrg ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
              </button>
              
              {openOrg && (
                <div className={styles.sectionContent}>
                  {organizationTabs.map((tab) => (
                    <NavLink
                      key={tab.path}
                      to={tab.path}
                      className={({ isActive }) => `${styles.navLink} ${isActive ? styles.active : ''}`}
                    >
                      {tab.icon}
                      {tab.name}
                    </NavLink>
                  ))}
                </div>
              )}
            </div>

            {/* Sub Settings Section */}
            <div className={styles.section}>
              <button 
                className={styles.sectionHeader} 
                onClick={() => setOpenSettings(!openSettings)}
              >
                <div className={styles.sectionTitle}>
                  <Settings size={18} />
                  <span>Settings</span>
                </div>
                {openSettings ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
              </button>
              
              {openSettings && (
                <div className={styles.sectionContent}>
                  {settingsTabs.map((tab) => (
                    <NavLink
                      key={tab.path}
                      to={tab.path}
                      className={({ isActive }) => `${styles.navLink} ${isActive ? styles.active : ''}`}
                    >
                      {tab.icon}
                      {tab.name}
                    </NavLink>
                  ))}
                </div>
              )}
            </div>

            {/* Standalone User Management Section */}
            <div className={styles.section}>
              <NavLink 
                to="/settings/users"
                className={({ isActive }) => `${styles.sectionHeader} ${isActive ? styles.active : ''}`}
              >
                <div className={styles.sectionTitle}>
                  <Users size={18} />
                  <span>User Management</span>
                </div>
              </NavLink>
            </div>

          </nav>
        </aside>

        {/* Content Area */}
        <main className={styles.content}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
