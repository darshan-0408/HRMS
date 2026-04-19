import styles from './Header.module.css';
import { Bell, Power, Building2, ChevronDown, Mail, Shield, Lock, Eye, EyeOff } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useState, useRef, useEffect } from 'react';
import { mockDashboardSummary } from '../../api/mockData';
import { useQuery, useMutation } from '../../api/apollo';
import { GET_DEPARTMENTS } from '../../api/settingsQueries';
import { CHANGE_PASSWORD_MUTATION } from '../../api/authQueries';
import DeptBadge from '../DeptBadge/DeptBadge';
import Modal from '../Modal/Modal';

export default function Header({ isSidebarCollapsed }) {
  const navigate = useNavigate();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Password Reset State
  const [isPasswordOpen, setIsPasswordOpen] = useState(false);
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwdError, setPwdError] = useState('');
  const [pwdSuccess, setPwdSuccess] = useState('');
  const [showCurrentPwd, setShowCurrentPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);

  const [changePassword, { loading: changingPwd }] = useMutation(CHANGE_PASSWORD_MUTATION);

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPwdError('');
    setPwdSuccess('');

    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      setPwdError('New passwords do not match');
      return;
    }

    try {
      await changePassword({
        variables: {
          currentPassword: pwdForm.currentPassword,
          newPassword: pwdForm.newPassword
        }
      });
      setPwdSuccess('Password changed successfully');
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setTimeout(() => setIsPasswordOpen(false), 2000);
    } catch (err) {
      setPwdError(err.message);
    }
  };

  const pendingCount = mockDashboardSummary.pendingApprovals;

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('hrms_token');
    localStorage.removeItem('tenant_id');
    localStorage.removeItem('tenant_name');
    localStorage.removeItem('tenant_logo');
    localStorage.removeItem('tenant_color');
    localStorage.removeItem('user_data');
    navigate('/login');
  };

  const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
  const userRole = userData.role || 'member';
  const isSuperAdmin = userRole === 'super-admin';
  const [tenantName, setTenantName] = useState('University Name');
  const [tenantLogo, setTenantLogo] = useState('');
  const [tenantColor, setTenantColor] = useState('#2563eb');

  useEffect(() => {
    const loadTenantData = () => {
      const isSuperAdmin = userRole === 'super-admin';
      setTenantName(isSuperAdmin ? 'Super Admin' : (localStorage.getItem('tenant_name') || 'University Name'));
      setTenantLogo(localStorage.getItem('tenant_logo') || '');
      setTenantColor(localStorage.getItem('tenant_color') || '#2563eb');
    };

    // Load initial values
    loadTenantData();

    // Listen for custom event when Institution settings are saved
    window.addEventListener('tenant_updated', loadTenantData);
    return () => window.removeEventListener('tenant_updated', loadTenantData);
  }, [userRole]);

  const displayName = userData.email?.split('@')[0] || 'User';
  const userEmail = userData.email || displayName;

  let displayRole = 'Employee';
  if (userRole === 'super-admin') displayRole = 'Platform Owner';
  else if (userRole === 'owner') displayRole = 'Owner';
  else if (userRole === 'admin') displayRole = 'College Admin';
  else if (userRole === 'hod') displayRole = 'HoD';

  const isHOD = userRole === 'hod';
  const { data: deptData } = useQuery(GET_DEPARTMENTS, { skip: !isHOD });
  const hodDeptName = isHOD
    ? (deptData?.listDepartments || []).find(d => d._id === userData.departmentId)?.deptName
    : null;

  const hasLogo = tenantLogo && tenantLogo !== 'null' && tenantLogo !== '';

  return (
    <header className={`${styles.header} ${isSidebarCollapsed ? styles.collapsed : ''}`}>
      <div className={styles.left}>
        <div className={styles.branding}>
          {hasLogo ? (
            <img src={tenantLogo} alt="Logo" className={styles.logo} />
          ) : (
            <div className={styles.logoPlaceholder}>
              <Building2 size={20} />
            </div>
          )}
          <span className={styles.tenantName} style={{ color: tenantColor }}>
            {tenantName}
          </span>
        </div>
      </div>
      <div className={styles.right}>
        {/* Notifications Bell */}
        {!isSuperAdmin && (
          <button
            className={styles.bellBtn}
            onClick={() => navigate('/approvals')}
            title="Pending Approvals"
          >
            <Bell size={20} />
            {pendingCount > 0 && (
              <span className={styles.badge}>{pendingCount > 9 ? '9+' : pendingCount}</span>
            )}
          </button>
        )}

        {/* Divider */}
        <div className={styles.divider} />

        {/* Avatar with dropdown */}
        <div className={styles.profileWrapper} ref={dropdownRef}>
          <button
            className={styles.avatarBtn}
            onClick={() => setIsProfileOpen(prev => !prev)}
            title="Profile"
          >
            <div className={styles.avatar}>{displayName[0]?.toUpperCase()}</div>
          </button>

          {isProfileOpen && (
            <div className={styles.profileDropdown}>
              <div className={styles.dropdownCard}>
                <span className={styles.dropdownEmail}>{userEmail}</span>
                <span className={styles.dropdownRole}>
                  {displayRole}{isHOD && hodDeptName ? ` · ${hodDeptName}` : ''}
                </span>
              </div>
              <button
                className={styles.dropdownAction}
                onClick={() => { setIsProfileOpen(false); setIsPasswordOpen(true); setPwdError(''); setPwdSuccess(''); }}
              >
                <Lock size={16} />
                <span>Reset Password</span>
              </button>
              <button className={styles.dropdownLogout} onClick={handleLogout}>
                <Power size={16} />
                <span>Logout</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Reset Password Modal */}
      <Modal isOpen={isPasswordOpen} onClose={() => !changingPwd && setIsPasswordOpen(false)} title="Reset Security Credentials">
        <form onSubmit={handlePasswordSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

          <div className="form-group">
            <label className="form-label">Current Password</label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input type={showCurrentPwd ? "text" : "password"} className="form-input" style={{ width: '100%', paddingRight: '40px' }} required value={pwdForm.currentPassword} onChange={e => setPwdForm({ ...pwdForm, currentPassword: e.target.value })} />
              <button type="button" onClick={() => setShowCurrentPwd(!showCurrentPwd)} style={{ position: 'absolute', right: '12px', background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', display: 'flex' }}>
                {showCurrentPwd ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">New Password</label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input type={showNewPwd ? "text" : "password"} className="form-input" style={{ width: '100%', paddingRight: '40px' }} required value={pwdForm.newPassword} onChange={e => setPwdForm({ ...pwdForm, newPassword: e.target.value })} />
              <button type="button" onClick={() => setShowNewPwd(!showNewPwd)} style={{ position: 'absolute', right: '12px', background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', display: 'flex' }}>
                {showNewPwd ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Confirm New Password</label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input type={showConfirmPwd ? "text" : "password"} className="form-input" style={{ width: '100%', paddingRight: '40px' }} required value={pwdForm.confirmPassword} onChange={e => setPwdForm({ ...pwdForm, confirmPassword: e.target.value })} />
              <button type="button" onClick={() => setShowConfirmPwd(!showConfirmPwd)} style={{ position: 'absolute', right: '12px', background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', display: 'flex' }}>
                {showConfirmPwd ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {pwdError && <div style={{ color: '#ef4444', fontSize: '13px', padding: '8px', background: '#fef2f2', borderRadius: '4px' }}>{pwdError}</div>}
          {pwdSuccess && <div style={{ color: '#10b981', fontSize: '13px', padding: '8px', background: '#ecfdf5', borderRadius: '4px' }}>{pwdSuccess}</div>}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '8px' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setIsPasswordOpen(false)} disabled={changingPwd}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={changingPwd}>
              {changingPwd ? <span className="spinner" /> : 'Update Password'}
            </button>
          </div>
        </form>
      </Modal>
    </header>
  );
}
