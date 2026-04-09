import React from 'react';
import { useQuery } from '../../../api/apollo.js';
import { GET_ME } from '../../../api/authQueries.js';
import { User, Mail, Phone, Shield, Building2 } from 'lucide-react';

export default function Personal() {
  const { data, loading } = useQuery(GET_ME);
  const user = data?.me || JSON.parse(localStorage.getItem('user_data') || '{}');
  const tenantName = user?.tenant?.name || localStorage.getItem('tenant_name') || '—';

  const roleBadge = (role) => {
    const map = {
      'super-admin': 'badge-warning',
      'owner': 'badge-active',
      'admin': 'badge-info',
      'member': 'badge-inactive'
    };
    return map[role] || 'badge-inactive';
  };

  const roleLabel = (role) => {
    const map = {
      'super-admin': 'Super Admin',
      'owner': 'Owner',
      'admin': 'Admin',
      'member': 'Member'
    };
    return map[role] || role;
  };

  if (loading) return <div className="card"><p className="text-muted text-center py-4">Loading profile...</p></div>;

  return (
    <div className="card" style={{ padding: 0 }}>
      {/* Profile Header */}
      <div style={{
        padding: '32px 24px',
        borderBottom: '1px solid var(--color-border)',
        display: 'flex',
        alignItems: 'center',
        gap: '20px',
        background: 'linear-gradient(135deg, var(--color-primary-50) 0%, var(--color-surface) 100%)'
      }}>
        <div style={{
          width: '72px',
          height: '72px',
          borderRadius: '50%',
          background: 'var(--color-primary-600)',
          color: 'white',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '1.75rem',
          fontWeight: 'var(--font-weight-bold)',
          flexShrink: 0,
          boxShadow: 'var(--shadow-md)'
        }}>
          {user.username ? user.username.charAt(0).toUpperCase() : 'U'}
        </div>
        <div>
          <h3 style={{ fontSize: 'var(--font-size-xl)', fontWeight: 'var(--font-weight-bold)', marginBottom: '4px' }}>
            {user.username || 'User'}
          </h3>
          <span className={`badge ${roleBadge(user.role)}`} style={{ fontSize: 'var(--font-size-xs)' }}>
            {roleLabel(user.role)}
          </span>
        </div>
      </div>

      {/* User Info Grid */}
      <div style={{ padding: '24px' }}>
        <h4 style={{
          fontSize: 'var(--font-size-sm)',
          fontWeight: 'var(--font-weight-bold)',
          color: 'var(--text-secondary)',
          textTransform: 'uppercase',
          letterSpacing: '0.05em',
          marginBottom: '16px'
        }}>
          Account Information
        </h4>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '20px' }}>
          {/* Username */}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', padding: '16px', borderRadius: 'var(--radius-md)', background: 'var(--color-surface-2)' }}>
            <div style={{ color: 'var(--color-primary-600)', marginTop: '2px' }}>
              <User size={20} />
            </div>
            <div>
              <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)', marginBottom: '4px' }}>Username</div>
              <div style={{ fontWeight: 'var(--font-weight-medium)' }}>{user.username || '—'}</div>
            </div>
          </div>

          {/* Email */}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', padding: '16px', borderRadius: 'var(--radius-md)', background: 'var(--color-surface-2)' }}>
            <div style={{ color: 'var(--color-primary-600)', marginTop: '2px' }}>
              <Mail size={20} />
            </div>
            <div>
              <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)', marginBottom: '4px' }}>Email</div>
              <div style={{ fontWeight: 'var(--font-weight-medium)' }}>{user.email || '—'}</div>
            </div>
          </div>

          {/* Role */}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', padding: '16px', borderRadius: 'var(--radius-md)', background: 'var(--color-surface-2)' }}>
            <div style={{ color: 'var(--color-primary-600)', marginTop: '2px' }}>
              <Shield size={20} />
            </div>
            <div>
              <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)', marginBottom: '4px' }}>Role</div>
              <div style={{ fontWeight: 'var(--font-weight-medium)' }}>{roleLabel(user.role)}</div>
            </div>
          </div>

          {/* Institution */}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', padding: '16px', borderRadius: 'var(--radius-md)', background: 'var(--color-surface-2)' }}>
            <div style={{ color: 'var(--color-primary-600)', marginTop: '2px' }}>
              <Building2 size={20} />
            </div>
            <div>
              <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)', marginBottom: '4px' }}>Institution</div>
              <div style={{ fontWeight: 'var(--font-weight-medium)' }}>{tenantName}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
