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
import Modal from '../../../components/Modal/Modal';
import TableSkeleton from '../../../components/TableSkeleton/TableSkeleton';

export default function Departments() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingData, setEditingData] = useState(null);
  const [adminContact, setAdminContact] = useState('');
  const [selectedHODUserId, setSelectedHODUserId] = useState('');

  const { data, loading, error } = useQuery(GET_DEPARTMENTS);
  const departments = data?.listDepartments || [];

  // Load users for HOD selector (from the same college department)
  const { data: usersData } = useQuery(GET_USERS);
  const allUsers = (usersData?.getUsers?.users || []).filter(u =>
    ['admin', 'member', 'hod'].includes(u.role) &&
    (editingData ? u.employee?.department?._id === editingData._id : true)
  );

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
    setSelectedHODUserId(dept.hodUserId || '');
    setIsModalOpen(true);
  };

  const openNew = () => {
    setEditingData(null);
    setAdminContact('');
    setSelectedHODUserId('');
    setIsModalOpen(true);
  };

  const handleHODChange = (e) => {
    const val = e.target.value;
    setSelectedHODUserId(val);
    if (val) {
      const u = allUsers.find(user => user._id === val);
      if (u?.employee?.mobile) {
        setAdminContact(u.employee.mobile);
      }
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);

    const input = {
      deptName: formData.get('deptName'),
      shortName: formData.get('shortName'),
      deptCode: formData.get('deptCode'),
      adminContact: formData.get('adminContact'),
    };
    try {
      if (editingData) {
        await updateDepartment({ variables: { id: editingData._id, input } });
        if ((editingData.hodUserId || '') !== selectedHODUserId) {
          await setDepartmentHOD({
            variables: { departmentId: editingData._id, userId: selectedHODUserId || null }
          });
        }
      } else {
        await createDepartment({ variables: { input } });
      }
      setIsModalOpen(false);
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

      {error && <p className="text-danger text-center py-4">Error: {error.message}</p>}

      <div className="table-wrapper" style={{ border: 'none', borderRadius: 0, boxShadow: 'none' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Department Name</th>
              <th>Code</th>
              <th>Admin (HOD)</th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <TableSkeleton cols={4} rows={5} />
            ) : departments.length > 0 ? departments.map((d) => (
              <tr key={d._id}>
                <td className="font-bold text-primary">{d.deptName}</td>
                <td>{d.deptCode || '—'}</td>
                <td>
                  {d.hodUser ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <div className="avatar" style={{ width: '28px', height: '28px', fontSize: '11px' }}>
                        {d.hodUser.email?.[0]?.toUpperCase()}
                      </div>
                      <div>
                        <span className="font-medium" style={{ fontSize: '13px' }}>{d.hodUser.email}</span>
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
          {editingData && (
            <div className="form-group">
              <label className="form-label">Assign HOD</label>
              <select
                className="form-input"
                value={selectedHODUserId}
                onChange={handleHODChange}
              >
                <option value="">— Remove / Not Assigned —</option>
                {allUsers.map(u => (
                  <option key={u._id} value={u._id}>
                    {u.employee?.name || u.email} ({u.role})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="form-group">
            <label className="form-label">Admin Contact</label>
            <input type="text" name="adminContact" className="form-input"
              value={adminContact} onChange={(e) => setAdminContact(e.target.value)} />
          </div>
        </form>
      </Modal>
    </div>
  );
}
