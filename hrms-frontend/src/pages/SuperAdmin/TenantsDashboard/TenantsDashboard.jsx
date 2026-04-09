import React, { useState } from 'react';
import { useQuery, useMutation } from '../../../api/apollo';
import { GET_TENANTS, REGISTER_TENANT, TOGGLE_TENANT_STATUS } from '../../../api/provisioningQueries';
import { Building2, Search, Plus, Power, Activity, Lock, AlertCircle, MoreVertical } from 'lucide-react';
import Modal from '../../../components/Modal';

export default function TenantsDashboard() {
  const { data, loading, refetch } = useQuery(GET_TENANTS);
  const tenants = data?.listTenants || [];

  const [menuOpen, setMenuOpen] = useState(null);
  const [isProvisionOpen, setIsProvisionOpen] = useState(false);
  const [provisionForm, setProvisionForm] = useState({
    name: '', code: '', ownerEmail: '', ownerPassword: '', adminEmail: '', adminPassword: '', logoUrl: ''
  });
  const [provisionError, setProvisionError] = useState('');

  const [registerTenant, { loading: registering }] = useMutation(REGISTER_TENANT, {
    onCompleted: () => {
      setIsProvisionOpen(false);
      setProvisionForm({ name: '', code: '', ownerEmail: '', ownerPassword: '', adminEmail: '', adminPassword: '', logoUrl: '' });
      setProvisionError('');
      refetch();
    },
    onError: (err) => setProvisionError(err.message)
  });

  const [toggleTenantStatus] = useMutation(TOGGLE_TENANT_STATUS);

  const handleProvisionSubmit = async (e) => {
    e.preventDefault();
    setProvisionError('');
    await registerTenant({ variables: { input: provisionForm } });
  };

  return (
    <div className="page-wrapper">
      <div className="page-header">
        <div>
          <h2 className="page-title">Tenants & Institutions</h2>
          <p className="text-muted">Manage all subscribed workspaces and institutional boundaries.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setIsProvisionOpen(true)}>
          <Plus size={16} /> Provision New Tenant
        </button>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '16px 24px', borderBottom: '1px solid var(--color-border)' }}>
          <div className="search-wrapper" style={{ width: '300px' }}>
            <Search size={16} />
            <input type="text" className="search-input" placeholder="Search by name or code..." />
          </div>
        </div>

        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Workspace</th>
                <th>Tenant Code</th>
                <th>Root Admin Email</th>
                <th>Status</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="6" style={{ textAlign: 'center', padding: '24px' }}>Loading tenants...</td></tr>
              ) : tenants.length > 0 ? (
                tenants.map(t => (
                  <tr key={t._id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div style={{ width: '32px', height: '32px', borderRadius: '4px', background: t.primaryColor || 'var(--color-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: t.primaryColor ? '#fff' : 'inherit' }}>
                          <Building2 size={16} />
                        </div>
                        <span style={{ fontWeight: 500 }}>{t.name}</span>
                      </div>
                    </td>
                    <td><span className="badge" style={{ background: 'var(--color-bg)', color: 'var(--text-secondary)' }}>{t.code}</span></td>
                    <td>{t.email || '-'}</td>
                    <td>
                      <span className={`badge ${t.isActive ? 'badge-success' : 'badge-danger'}`}>
                        {t.isActive ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td>{new Date(Number(t.createdAt)).toLocaleDateString()}</td>
                    <td>
                      <button 
                        className="btn-icon" 
                        onClick={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          // Toggle logic: if already open for this ID, close it; else open with coordinates.
                          if (menuOpen?.id === t._id) {
                            setMenuOpen(null);
                          } else {
                            setMenuOpen({
                              id: t._id,
                              top: rect.bottom + 4,
                              right: window.innerWidth - rect.right
                            });
                          }
                        }}
                      >
                        <MoreVertical size={16} />
                      </button>
                      
                      {menuOpen?.id === t._id && (
                        <>
                          <div 
                            style={{ position: 'fixed', inset: 0, zIndex: 999 }} 
                            onClick={() => setMenuOpen(null)} 
                          />
                          <div style={{ position: 'fixed', top: menuOpen.top, right: menuOpen.right, background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: '4px', zIndex: 1000, width: '160px', boxShadow: '0 4px 12px rgba(0,0,0,0.15)' }}>
                            <button 
                              className="dropdown-item"
                              style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px', fontSize: '14px', border: 'none', background: 'transparent', cursor: 'pointer', borderRadius: 'var(--radius-sm)', color: !t.isActive ? 'var(--color-success)' : 'var(--color-danger)' }}
                              onClick={() => {
                                toggleTenantStatus({ variables: { id: t._id } });
                                setMenuOpen(null);
                              }}
                            >
                              <Power size={14} />
                              {t.isActive ? 'Suspend Workspace' : 'Reactivate Workspace'}
                            </button>
                          </div>
                        </>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6">
                    <div className="empty-state">
                      <p>No tenants registered yet. Provision your first tenant!</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Provision Tenant Modal */}
      <Modal isOpen={isProvisionOpen} onClose={() => setIsProvisionOpen(false)} title="Provision New Workspace" size="md" footer={null}>
        <form onSubmit={handleProvisionSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div className="form-group">
              <label className="form-label">Institution Name</label>
              <input type="text" className="form-input" required value={provisionForm.name} onChange={e => setProvisionForm({ ...provisionForm, name: e.target.value })} placeholder="e.g. Acme University" />
            </div>
            <div className="form-group">
              <label className="form-label">Unique Code (Prefix)</label>
              <input type="text" className="form-input" required value={provisionForm.code} onChange={e => setProvisionForm({ ...provisionForm, code: e.target.value.toUpperCase() })} placeholder="e.g. ACME" maxLength={6} />
            </div>
          </div>

          <div style={{ padding: '16px', background: 'var(--color-bg)', borderRadius: 'var(--radius-md)' }}>
            <h4 style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Lock size={14} /> Owner Layer Credentials
            </h4>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              <div className="form-group">
                <label className="form-label">Owner Email</label>
                <input type="email" className="form-input" required value={provisionForm.ownerEmail} onChange={e => setProvisionForm({ ...provisionForm, ownerEmail: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Owner Password</label>
                <input type="password" className="form-input" required value={provisionForm.ownerPassword} onChange={e => setProvisionForm({ ...provisionForm, ownerPassword: e.target.value })} />
              </div>
            </div>
          </div>

          <div style={{ padding: '16px', background: 'var(--color-bg)', borderRadius: 'var(--radius-md)' }}>
            <h4 style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Activity size={14} /> Root Admin Credentials
            </h4>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              <div className="form-group">
                <label className="form-label">Admin Email</label>
                <input type="email" className="form-input" required value={provisionForm.adminEmail} onChange={e => setProvisionForm({ ...provisionForm, adminEmail: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Admin Password</label>
                <input type="password" className="form-input" required value={provisionForm.adminPassword} onChange={e => setProvisionForm({ ...provisionForm, adminPassword: e.target.value })} />
              </div>
            </div>
          </div>

          {provisionError && (
            <div className="inline-error">
              <AlertCircle size={16} /> {provisionError}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '12px' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setIsProvisionOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={registering}>
              {registering ? 'Provisioning...' : 'Provision Workspace'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
