import React, { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation } from '../../../api/apollo.js';
import { GET_USERS, UPDATE_USER_ROLE, TOGGLE_USER_STATUS } from '../../../api/userQueries.js';
import { Search, MoreVertical, ShieldAlert } from 'lucide-react';
import styles from './UserManagement.module.css';
import TableSkeleton from '../../../components/TableSkeleton/TableSkeleton';

const UserActionMenu = ({ user, onChangeRole, onToggleStatus }) => {
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleAction = (action) => {
    setOpen(false);
    action();
  };

  return (
    <div className={styles.dropdownContainer} ref={menuRef}>
      <button className={styles.menuButton} onClick={() => setOpen(!open)}>
        <MoreVertical size={18} />
      </button>
      {open && (
        <div className={styles.dropdownMenu}>
          {user.isActive ? (
            <>
              <button
                className={styles.dropdownItem}
                onClick={() => handleAction(() => onChangeRole(user, user.role === 'admin' ? 'member' : 'admin'))}
              >
                Change to {user.role === 'admin' ? 'Member' : 'Admin'}
              </button>
              <button
                className={`${styles.dropdownItem} ${styles.dangerAction}`}
                onClick={() => handleAction(() => onToggleStatus(user, false))}
              >
                Deactivate User
              </button>
            </>
          ) : (
            <button
              className={`${styles.dropdownItem} ${styles.successAction}`}
              onClick={() => handleAction(() => onToggleStatus(user, true))}
            >
              Activate
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default function UserManagement() {
  const [activeTab, setActiveTab] = useState('users'); // 'users' or 'admins'
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const currentUser = JSON.parse(localStorage.getItem('user_data') || '{}');
  const isOwner = currentUser.role === 'owner';

  // We filter on the frontend for tabs, but backend provides all relevant ones
  const { data, loading, error, refetch } = useQuery(GET_USERS, {
    variables: {
      search: search || undefined,
      isActive: statusFilter === 'all' ? undefined : (statusFilter === 'active')
    },
    fetchPolicy: 'network-only'
  });

  const [updateRole] = useMutation(UPDATE_USER_ROLE);
  const [toggleStatus] = useMutation(TOGGLE_USER_STATUS);

  const users = data?.getUsers?.users || [];

  // Derived filtered users based on activeTab
  const displayedUsers = users.filter((u) => {
    if (activeTab === 'users') return u.role === 'member' || u.role === 'hod';
    if (activeTab === 'admins') return u.role === 'admin';
    return true;
  });

  const handleChangeRole = async (user, newRole) => {
    try {
      await updateRole({ variables: { id: user._id, role: newRole } });
      refetch();
    } catch(err) {
      alert(err.message || 'Error updating role');
    }
  };

  const handleToggleStatus = async (user, isActive) => {
    try {
      await toggleStatus({ variables: { id: user._id, isActive } });
      refetch();
    } catch(err) {
      alert(err.message || 'Error changing status');
    }
  };

  return (
    <div className={styles.container}>
      <div className={styles.tableHeader}>
        <h2 className={styles.title}>User Management</h2>

        <div className={styles.controls}>
          <div className={styles.searchBox}>
            <Search size={16} className={styles.searchIcon} />
            <input
              type="text"
              placeholder="Search by email..."
              className={styles.searchInput}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            className={styles.selectFilter}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All Status</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>
        </div>
      </div>

      <div className={styles.tabs}>
        <button
          className={`${styles.tab} ${activeTab === 'users' ? styles.tabActive : ''}`}
          onClick={() => setActiveTab('users')}
        >
          Members
        </button>
        <button
          className={`${styles.tab} ${activeTab === 'admins' ? styles.tabActive : ''}`}
          onClick={() => setActiveTab('admins')}
        >
          Admins
        </button>
      </div>

      {!isOwner && (
        <div style={{ marginBottom: '1rem', padding: '1rem', backgroundColor: '#f1f5f9', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#64748b', fontSize: '0.875rem' }}>
          <ShieldAlert size={16} />
          <span>Only the Tenant Owner can modify roles or deactivate users.</span>
        </div>
      )}

      {error ? (
        <p style={{ padding: '2rem', textAlign: 'center', color: '#ef4444' }}>{error.message}</p>
      ) : (
        <div className={styles.tableWrapper}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Employee / User</th>
                <th>Email ID</th>
                <th>Role</th>
                <th>Status</th>
                {isOwner && <th style={{ textAlign: 'right' }}>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeleton cols={isOwner ? 5 : 4} rows={5} badgeCol={3} />
              ) : displayedUsers.length === 0 ? (
                <tr>
                  <td colSpan={isOwner ? 5 : 4} style={{ textAlign: 'center', padding: '3rem', color: '#94a3b8' }}>
                    No users found matching your criteria.
                  </td>
                </tr>
              ) : (
                displayedUsers.map((u) => (
                  <tr key={u._id}>
                    <td>
                      <div style={{ fontWeight: 500, color: '#0f172a' }}>
                        {u.employee ? u.employee.name : 'Unlinked User'}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        {u.employee ? u.employee.empId : '—'}
                      </div>
                    </td>
                    <td>{u.email}</td>
                    <td>
                      <span className={styles.badge} style={{ textTransform: 'capitalize' }}>
                        {u.role}
                      </span>
                    </td>
                    <td>
                      <span className={`${styles.badge} ${u.isActive ? styles.badgeActive : styles.badgeInactive}`}>
                        {u.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    {isOwner && (
                      <td className={styles.actions}>
                        <UserActionMenu
                          user={u}
                          onChangeRole={handleChangeRole}
                          onToggleStatus={handleToggleStatus}
                        />
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
