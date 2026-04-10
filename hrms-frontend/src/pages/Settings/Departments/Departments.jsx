import { useState } from 'react';
import { Plus, Edit, UserCheck, X } from 'lucide-react';
import { useQuery, useMutation } from '../../../api/apollo.js';
import {
  GET_DEPARTMENTS,
  CREATE_DEPARTMENT,
  UPDATE_DEPARTMENT,
  SET_DEPARTMENT_HOD,
} from '../../../api/settingsQueries';
import { GET_USERS } from '../../../api/userQueries';
import Modal from '../../../components/Modal';

export default function Departments() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingData, setEditingData] = useState(null);
  const [adminContact, setAdminContact] = useState('');
  const [isHODModalOpen, setIsHODModalOpen] = useState(false);
  const [hodTargetDept, setHodTargetDept] = useState(null);
  const [selectedHODUserId, setSelectedHODUserId] = useState('');

  const { data, loading, error } = useQuery(GET_DEPARTMENTS);
  const departments = data?.listDepartments || [];

  // Load users for HOD selector (member and admin roles only — not super-admin/owner)
  const { data: usersData } = useQuery(GET_USERS);
  const allUsers = (usersData?.getUsers?.users || []).filter(u => ['admin', 'member', 'hod'].includes(u.role));

  const [createDepartment] = useMutation(CREATE_DEPARTMENT, {
    refetchQueries: [{ query: GET_DEPARTMENTS }],
  });
  const [updateDepartment] = useMutation(UPDATE_DEPARTMENT, {
    refetchQueries: [{ query: GET_DEPARTMENTS }],
  });
  const [setDepartmentHOD, { loading: settingHOD }] = useMutation(SET_DEPARTMENT_HOD, {
    refetchQueries: [{ query: GET_DEPARTMENTS }],
  });

  const handleEdit = (dept) => {
    setEditingData(dept);
    setAdminContact(dept.adminContact || '');
    setIsModalOpen(true);
  };

  const openNew = () => {
    setEditingData(null);
    setAdminContact('');
    setIsModalOpen(true);
  };

  const openHODModal = (dept) => {
    setHodTargetDept(dept);
    setSelectedHODUserId(dept.hodUserId || '');
    setIsHODModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);

    const input = {
      deptName: formData.get('deptName'),
      shortName: formData.get('shortName'),
      deptCode: formData.get('deptCode'),
      admin: formData.get('admin') || '',
      adminContact: formData.get('adminContact'),
    };
    try {
      if (editingData) {
        await updateDepartment({ variables: { id: editingData._id, input } });
      } else {
        await createDepartment({ variables: { input } });
      }
      setIsModalOpen(false);
    } catch (err) {
      alert(err.message);
    }
  };

  const handleSaveHOD = async () => {
    try {
      await setDepartmentHOD({
        variables: {
          departmentId: hodTargetDept._id,
          userId: selectedHODUserId || null,
        }
      });
      setIsHODModalOpen(false);
      setHodTargetDept(null);
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="card" style={{ padding: 0 }}>
      <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ fontSize: 'var(--font-size-lg)', fontWeight: 'var(--font-weight-bold)' }}>HRMS Departments</h3>
        <button className="btn btn-primary" onClick={openNew}><Plus size={16} /> Add Department</button>
      </div>

      {loading && <p className="text-muted text-center py-4">Loading...</p>}
      {error && <p className="text-danger text-center py-4">Error: {error.message}</p>}

      <div className="table-wrapper" style={{ border: 'none', borderRadius: 0, boxShadow: 'none' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Department Name</th>
              <th>Code</th>
              <th>Admin</th>
              <th>HOD (User)</th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {departments.length > 0 ? departments.map((d) => (
              <tr key={d._id}>
                <td className="font-bold text-primary">{d.deptName}</td>
                <td>{d.deptCode || '—'}</td>
                <td>{d.admin || '—'}</td>
                <td>
                  {d.hodUser ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <div className="avatar" style={{ width: '28px', height: '28px', fontSize: '11px' }}>
                        {d.hodUser.username?.[0]?.toUpperCase()}
                      </div>
                      <div>
                        <span className="font-medium" style={{ fontSize: '13px' }}>{d.hodUser.username}</span>
                        <span className="badge badge-active" style={{ marginLeft: '6px', fontSize: '10px' }}>HOD</span>
                      </div>
                    </div>
                  ) : (
                    <span className="text-muted" style={{ fontSize: '13px' }}>Not Assigned</span>
                  )}
                </td>
                <td style={{ textAlign: 'right' }}>
                  <div style={{ display: 'inline-flex', gap: '8px' }}>
                    <button className="btn-icon" onClick={() => handleEdit(d)} title="Edit Department"><Edit size={16} /></button>
                    <button className="btn-icon" onClick={() => openHODModal(d)} title="Assign HOD" style={{ color: 'var(--color-primary)' }}>
                      <UserCheck size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            )) : (
              <tr><td colSpan="5"><p className="text-center text-muted py-4">No Departments Found</p></td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Edit/Create Department Modal */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)}
        title={editingData ? 'Edit Department' : 'Add Department'} size="sm"
        footer={<>
          <button type="button" className="btn btn-secondary" onClick={() => setIsModalOpen(false)}>Cancel</button>
          <button type="submit" form="dept-form" className="btn btn-primary">Save</button>
        </>}
      >
        <form id="dept-form" onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="form-group">
            <label className="form-label">Department Name *</label>
            <input
              type="text" name="deptName" className="form-input"
              defaultValue={editingData?.deptName || ''} required
              readOnly={!!editingData}
              style={editingData ? { opacity: 0.6, cursor: 'not-allowed', background: 'var(--color-surface-2)' } : {}}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Short Name</label>
            <input type="text" name="shortName" className="form-input" defaultValue={editingData?.shortName || ''} />
          </div>
          <div className="form-group">
            <label className="form-label">Department Code</label>
            <input type="text" name="deptCode" className="form-input" defaultValue={editingData?.deptCode || ''} />
          </div>
          <div className="form-group">
            <label className="form-label">Admin (Name)</label>
            <input type="text" name="admin" className="form-input" defaultValue={editingData?.admin || ''} placeholder="e.g. Dr. Smith" />
          </div>
          <div className="form-group">
            <label className="form-label">Admin Contact</label>
            <input type="text" name="adminContact" className="form-input"
              value={adminContact} onChange={(e) => setAdminContact(e.target.value)} />
          </div>
        </form>
      </Modal>

      {/* HOD Assignment Modal */}
      <Modal isOpen={isHODModalOpen} onClose={() => setIsHODModalOpen(false)}
        title={`Assign HOD — ${hodTargetDept?.deptName || ''}`} size="sm"
        footer={<>
          <button type="button" className="btn btn-secondary" onClick={() => setIsHODModalOpen(false)}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={handleSaveHOD} disabled={settingHOD}>
            {settingHOD ? 'Saving...' : 'Save HOD'}
          </button>
        </>}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {hodTargetDept?.hodUser && (
            <div style={{
              padding: '10px 14px',
              background: 'var(--color-surface-2)',
              borderRadius: 'var(--radius-md)',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center'
            }}>
              <div>
                <p style={{ margin: 0, fontSize: '13px', fontWeight: 600 }}>Current HOD</p>
                <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)' }}>
                  {hodTargetDept.hodUser.username} ({hodTargetDept.hodUser.email})
                </p>
              </div>
              <button
                className="btn-icon"
                title="Remove HOD"
                onClick={() => setSelectedHODUserId('')}
                style={{ color: '#dc2626' }}
              >
                <X size={16} />
              </button>
            </div>
          )}
          <div className="form-group">
            <label className="form-label">Select New HOD</label>
            <select
              className="form-input"
              value={selectedHODUserId}
              onChange={(e) => setSelectedHODUserId(e.target.value)}
            >
              <option value="">— Remove HOD —</option>
              {allUsers.map(u => (
                <option key={u._id} value={u._id}>
                  {u.username} ({u.email}) [{u.role}]
                </option>
              ))}
            </select>
          </div>
          <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: 0 }}>
            Assigning an HOD will set their role to <strong>hod</strong> and link them to this department.
            Removing will revert their role to <strong>member</strong>.
          </p>
        </div>
      </Modal>
    </div>
  );
}
