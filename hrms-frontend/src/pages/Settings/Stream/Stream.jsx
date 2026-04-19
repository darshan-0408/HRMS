import React, { useState } from 'react';
import { Plus, Edit, Trash2 } from 'lucide-react';
import { useQuery, useMutation } from '../../../api/apollo.js';
import { GET_STREAMS, CREATE_STREAM, UPDATE_STREAM } from '../../../api/settingsQueries.js';
import Modal from '../../../components/Modal/Modal';
import SettingsPageSkeleton from '../../../components/SettingsPageSkeleton/SettingsPageSkeleton';

export default function Stream() {
  const { data, loading, error } = useQuery(GET_STREAMS);
  const [createStream] = useMutation(CREATE_STREAM, { refetchQueries: [{ query: GET_STREAMS }] });
  const [updateStream] = useMutation(UPDATE_STREAM, { refetchQueries: [{ query: GET_STREAMS }] });

  const [isStreamModalOpen, setIsStreamModalOpen] = useState(false);
  const [isProgramModalOpen, setIsProgramModalOpen] = useState(false);
  const [editingProgramIndex, setEditingProgramIndex] = useState(null);

  if (loading) return <SettingsPageSkeleton />;
  if (error) return <p className="text-center py-4 text-danger">Error: {error.message}</p>;

  const streamInfo = data?.getStreams?.[0] || null;

  const handleSaveStream = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const input = {
      streamName: fd.get('streamName'),
      streamCode: fd.get('streamCode'),
      streamLevel: fd.get('streamLevel'),
      durationYears: parseFloat(fd.get('durationYears')),
      noOfTerms: parseInt(fd.get('noOfTerms'), 10),
      termDurationMonths: parseFloat(fd.get('termDurationMonths')),
      // Preserve existing programs if updating
      programs: streamInfo?.programs?.map(p => ({
        code: p.code,
        name: p.name
      })) || []
    };

    try {
      if (streamInfo) {
        await updateStream({ variables: { id: streamInfo._id, input } });
      } else {
        await createStream({ variables: { input } });
      }
      setIsStreamModalOpen(false);
    } catch (err) {
      alert(err.message);
    }
  };

  const handleSaveProgram = async (e) => {
    e.preventDefault();
    if (!streamInfo) return alert("Please configure a Stream first before adding programs.");

    const fd = new FormData(e.target);
    const newProgram = { code: fd.get('code'), name: fd.get('name') };

    const programs = streamInfo.programs ? streamInfo.programs.map(p => ({ code: p.code, name: p.name })) : [];

    if (editingProgramIndex !== null) {
      programs[editingProgramIndex] = newProgram;
    } else {
      programs.push(newProgram);
    }

    const input = {
      streamName: streamInfo.streamName,
      streamCode: streamInfo.streamCode,
      streamLevel: streamInfo.streamLevel,
      durationYears: streamInfo.durationYears,
      noOfTerms: streamInfo.noOfTerms,
      termDurationMonths: streamInfo.termDurationMonths,
      programs
    };

    try {
      await updateStream({ variables: { id: streamInfo._id, input } });
      setIsProgramModalOpen(false);
      setEditingProgramIndex(null);
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDeleteProgram = async (index) => {
    if(!window.confirm("Are you sure you want to remove this program?")) return;

    const programs = streamInfo.programs.map(p => ({ code: p.code, name: p.name }));
    programs.splice(index, 1);

    const input = {
      streamName: streamInfo.streamName,
      streamCode: streamInfo.streamCode,
      streamLevel: streamInfo.streamLevel,
      durationYears: streamInfo.durationYears,
      noOfTerms: streamInfo.noOfTerms,
      termDurationMonths: streamInfo.termDurationMonths,
      programs
    };

    try {
      await updateStream({ variables: { id: streamInfo._id, input } });
    } catch (err) {
      alert(err.message);
    }
  };

  const openEditProgram = (index) => {
    setEditingProgramIndex(index);
    setIsProgramModalOpen(true);
  };

  const openAddProgram = () => {
    setEditingProgramIndex(null);
    setIsProgramModalOpen(true);
  };

  return (
    <div className="card" style={{ padding: 0 }}>
      {/* Stream Section */}
      <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ fontSize: 'var(--font-size-lg)', fontWeight: 'var(--font-weight-bold)' }}>Stream Configuration</h3>
        <button className="btn btn-primary" onClick={() => setIsStreamModalOpen(true)}>
          <Edit size={16} /> {streamInfo ? 'Edit Stream' : 'Configure Stream'}
        </button>
      </div>

      {!streamInfo ? (
        <div className="empty-state">
          <p>No Stream configured yet. Please configure the primary stream for this tenant.</p>
        </div>
      ) : (
        <div style={{ padding: '24px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px' }}>
            <div className="info-row">
              <span className="info-label">Stream Name</span>
              <span className="info-value font-medium">{streamInfo.streamName}</span>
            </div>
            <div className="info-row">
              <span className="info-label">Stream Code</span>
              <span className="info-value">
                <span className="badge badge-active">{streamInfo.streamCode}</span>
              </span>
            </div>
            <div className="info-row">
              <span className="info-label">Stream Level</span>
              <span className="info-value">{streamInfo.streamLevel}</span>
            </div>
            <div className="info-row">
              <span className="info-label">Duration (Years)</span>
              <span className="info-value">{streamInfo.durationYears} Years</span>
            </div>
            <div className="info-row">
              <span className="info-label">No. of Terms</span>
              <span className="info-value">{streamInfo.noOfTerms} Terms</span>
            </div>
            <div className="info-row">
              <span className="info-label">Term Duration</span>
              <span className="info-value">{streamInfo.termDurationMonths} Months</span>
            </div>
          </div>
        </div>
      )}

      <div className="divider" style={{ margin: 0 }}></div>

      {/* Programs Section */}
      <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--color-surface-2)' }}>
        <h3 style={{ fontSize: 'var(--font-size-md)', fontWeight: 'var(--font-weight-bold)' }}>Programs</h3>
        <button className="btn btn-secondary btn-sm" onClick={openAddProgram} disabled={!streamInfo}>
          <Plus size={16} /> Add Program
        </button>
      </div>

      <div className="table-wrapper" style={{ border: 'none', borderRadius: 0, boxShadow: 'none' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ width: '150px' }}>Program Code</th>
              <th>Program Name</th>
              <th style={{ width: '100px', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {!streamInfo?.programs || streamInfo.programs.length === 0 ? (
              <tr>
                <td colSpan="3">
                  <p className="text-center text-muted py-4">No Programs added yet.</p>
                </td>
              </tr>
            ) : (
              streamInfo.programs.map((prog, index) => (
                <tr key={index}>
                  <td><span className="badge badge-inactive">{prog.code}</span></td>
                  <td className="font-medium">{prog.name}</td>
                  <td style={{ textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', gap: '8px' }}>
                      <button className="btn-icon" onClick={() => openEditProgram(index)}><Edit size={16} /></button>
                      <button className="btn-icon text-danger" onClick={() => handleDeleteProgram(index)}><Trash2 size={16} /></button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal
        isOpen={isStreamModalOpen}
        onClose={() => setIsStreamModalOpen(false)}
        title={streamInfo ? "Edit Stream" : "Add Stream"}
        size="md"
        footer={<><button type="button" className="btn btn-secondary" onClick={() => setIsStreamModalOpen(false)}>Cancel</button><button type="submit" form="stream-form" className="btn btn-primary">Save Stream</button></>}
      >
        <form id="stream-form" onSubmit={handleSaveStream} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
          <div className="form-group" style={{ gridColumn: '1 / -1' }}>
            <label className="form-label">Stream Name *</label>
            <input type="text" name="streamName" className="form-input" defaultValue={streamInfo?.streamName || ''} required />
          </div>
          <div className="form-group">
            <label className="form-label">Stream Code *</label>
            <input type="text" name="streamCode" className="form-input" defaultValue={streamInfo?.streamCode || ''} required />
          </div>
          <div className="form-group">
            <label className="form-label">Stream Level *</label>
            <input type="text" name="streamLevel" className="form-input" defaultValue={streamInfo?.streamLevel || ''} required />
          </div>
          <div className="form-group">
            <label className="form-label">Duration (Years) *</label>
            <input type="number" step="0.5" name="durationYears" className="form-input" defaultValue={streamInfo?.durationYears || 4} required />
          </div>
          <div className="form-group">
            <label className="form-label">No. of Terms *</label>
            <input type="number" name="noOfTerms" className="form-input" defaultValue={streamInfo?.noOfTerms || 8} required />
          </div>
          <div className="form-group">
            <label className="form-label">Term Duration (Months) *</label>
            <input type="number" step="0.5" name="termDurationMonths" className="form-input" defaultValue={streamInfo?.termDurationMonths || 6} required />
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={isProgramModalOpen}
        onClose={() => setIsProgramModalOpen(false)}
        title={editingProgramIndex !== null ? "Edit Program" : "Add Program"}
        size="sm"
        footer={<><button type="button" className="btn btn-secondary" onClick={() => setIsProgramModalOpen(false)}>Cancel</button><button type="submit" form="program-form" className="btn btn-primary">Save Program</button></>}
      >
        <form id="program-form" onSubmit={handleSaveProgram} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="form-group">
            <label className="form-label">Program Code *</label>
            <input type="text" name="code" className="form-input" defaultValue={editingProgramIndex !== null ? streamInfo?.programs[editingProgramIndex].code : ''} required />
          </div>
          <div className="form-group">
            <label className="form-label">Program Name *</label>
            <input type="text" name="name" className="form-input" defaultValue={editingProgramIndex !== null ? streamInfo?.programs[editingProgramIndex].name : ''} required />
          </div>
        </form>
      </Modal>

    </div>
  );
}
