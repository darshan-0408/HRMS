import React, { useState, useEffect } from 'react';
import { useQuery, useMutation } from '../../../api/apollo';
import { GET_INSTITUTION_SETTINGS, UPDATE_INSTITUTION_SETTINGS } from '../../../api/settingsQueries';
import { Upload, Building2, Save, Pencil, X, Globe, MapPin, ExternalLink } from 'lucide-react';
import styles from './Institution.module.css';
import SettingsPageSkeleton from '../../../components/SettingsPageSkeleton/SettingsPageSkeleton';

export default function Institution() {
  const { data, loading, error } = useQuery(GET_INSTITUTION_SETTINGS);
  const [updateSettings, { loading: saving }] = useMutation(UPDATE_INSTITUTION_SETTINGS);

  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({
    orgName: '',
    institutionName: '',
    address: '',
    website: '',
    logoUrl: ''
  });
  const [message, setMessage] = useState({ type: '', text: '' });

  const settings = data?.getInstitutionSettings;

  useEffect(() => {
    if (settings) {
      setFormData({
        orgName: settings.orgName || '',
        institutionName: settings.institutionName || '',
        address: settings.address || '',
        website: settings.website || '',
        logoUrl: settings.logoUrl || ''
      });
    }
  }, [settings]);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setMessage({ type: 'error', text: 'Image must be under 2 MB' });
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => setFormData((prev) => ({ ...prev, logoUrl: reader.result }));
    reader.readAsDataURL(file);
  };

  const handleRemoveLogo = () => setFormData((prev) => ({ ...prev, logoUrl: '' }));

  const handleCancel = () => {
    if (settings) {
      setFormData({
        orgName: settings.orgName || '',
        institutionName: settings.institutionName || '',
        address: settings.address || '',
        website: settings.website || '',
        logoUrl: settings.logoUrl || ''
      });
    }
    setIsEditing(false);
    setMessage({ type: '', text: '' });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const { data: res } = await updateSettings({ variables: { input: formData } });
      const updated = res.updateInstitutionSettings;
      if (updated) {
        if (updated.logoUrl) localStorage.setItem('tenant_logo', updated.logoUrl);
        else localStorage.removeItem('tenant_logo');
        if (updated.institutionName) localStorage.setItem('tenant_name', updated.institutionName);
        window.dispatchEvent(new Event('tenant_updated'));
      }
      setMessage({ type: 'success', text: 'Settings saved successfully' });
      setIsEditing(false);
      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } catch (err) {
      setMessage({ type: 'error', text: err.message || 'Failed to save' });
    }
  };

  if (loading) return <SettingsPageSkeleton />;
  if (error) return <p className="text-danger p-4">Error: {error.message}</p>;

  /* ─── VIEW MODE ─── */
  if (!isEditing) {
    return (
      <div className={styles.page}>
        <div className={styles.pageHeader}>
          <h3 className={styles.pageTitle}>Institution Settings</h3>
          <button className="btn btn-primary" onClick={() => setIsEditing(true)}>
            <Pencil size={15} /> Edit
          </button>
        </div>

        {message.text && (
          <div className={`${styles.toast} ${message.type === 'error' ? styles.toastError : styles.toastSuccess}`}>
            {message.text}
          </div>
        )}

        {/* Logo + Identity */}
        <div className={styles.card}>
          <div className={styles.identityRow}>
            <div className={styles.logoBadge}>
              {formData.logoUrl ? (
                <img src={formData.logoUrl} alt="Logo" className={styles.logoImg} />
              ) : (
                <Building2 size={36} strokeWidth={1.5} />
              )}
            </div>
            <div className={styles.identityText}>
              <h4 className={styles.institutionName}>
                {formData.institutionName || <span className={styles.placeholder}>Institution name not set</span>}
              </h4>
              <p className={styles.orgName}>
                {formData.orgName || <span className={styles.placeholder}>Organization name not set</span>}
              </p>
            </div>
          </div>
        </div>

        {/* Details */}
        <div className={styles.card}>
          <h5 className={styles.sectionLabel}>Details</h5>
          <div className={styles.detailGrid}>
            <div className={styles.detailItem}>
              <div className={styles.detailIcon}><Building2 size={16} /></div>
              <div>
                <span className={styles.detailLabel}>Organization Name</span>
                <span className={styles.detailValue}>{formData.orgName || '—'}</span>
              </div>
            </div>

            <div className={styles.detailItem}>
              <div className={styles.detailIcon}><Building2 size={16} /></div>
              <div>
                <span className={styles.detailLabel}>Institution Name</span>
                <span className={styles.detailValue}>{formData.institutionName || '—'}</span>
              </div>
            </div>

            <div className={`${styles.detailItem} ${styles.detailFull}`}>
              <div className={styles.detailIcon}><MapPin size={16} /></div>
              <div>
                <span className={styles.detailLabel}>Address</span>
                <span className={styles.detailValue}>{formData.address || '—'}</span>
              </div>
            </div>

            <div className={styles.detailItem}>
              <div className={styles.detailIcon}><Globe size={16} /></div>
              <div>
                <span className={styles.detailLabel}>Website</span>
                {formData.website ? (
                  <a href={formData.website} target="_blank" rel="noopener noreferrer" className={styles.detailLink}>
                    {formData.website} <ExternalLink size={12} />
                  </a>
                ) : (
                  <span className={styles.detailValue}>—</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ─── EDIT MODE ─── */
  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h3 className={styles.pageTitle}>Edit Institution Settings</h3>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-secondary" onClick={handleCancel} type="button">
            <X size={15} /> Cancel
          </button>
          <button className="btn btn-primary" onClick={handleSubmit} disabled={saving}>
            <Save size={15} /> {saving ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </div>

      {message.text && (
        <div className={`${styles.toast} ${message.type === 'error' ? styles.toastError : styles.toastSuccess}`}>
          {message.text}
        </div>
      )}

      {/* Logo Upload */}
      <div className={styles.card}>
        <h5 className={styles.sectionLabel}>Logo</h5>
        <div className={styles.logoEditRow}>
          <div className={styles.logoBadge}>
            {formData.logoUrl ? (
              <img src={formData.logoUrl} alt="Logo" className={styles.logoImg} />
            ) : (
              <Building2 size={36} strokeWidth={1.5} />
            )}
          </div>
          <div className={styles.logoActions}>
            <label className="btn btn-secondary" style={{ cursor: 'pointer' }}>
              <Upload size={15} /> Upload
              <input type="file" accept="image/*" onChange={handleImageUpload} hidden />
            </label>
            {formData.logoUrl && (
              <button className="btn btn-secondary" onClick={handleRemoveLogo} type="button" style={{ color: 'var(--color-danger)' }}>
                Remove
              </button>
            )}
            <span className={styles.logoHint}>PNG, JPG up to 2 MB. Recommended 256×256 px.</span>
          </div>
        </div>
      </div>

      {/* Form Fields */}
      <div className={styles.card}>
        <h5 className={styles.sectionLabel}>Information</h5>
        <div className={styles.fieldsGrid}>
          <div className={styles.field}>
            <label className={styles.fieldLabel}>Organization Name</label>
            <input
              type="text"
              name="orgName"
              className={styles.fieldInput}
              value={formData.orgName}
              onChange={handleChange}
              placeholder="e.g. EduCorp Global"
            />
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel}>Institution Name</label>
            <input
              type="text"
              name="institutionName"
              className={styles.fieldInput}
              value={formData.institutionName}
              onChange={handleChange}
              placeholder="e.g. Global University"
            />
          </div>

          <div className={`${styles.field} ${styles.fieldFull}`}>
            <label className={styles.fieldLabel}>Address</label>
            <textarea
              name="address"
              className={styles.fieldInput}
              rows={3}
              value={formData.address}
              onChange={handleChange}
              placeholder="Full postal address"
            />
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel}>Website</label>
            <input
              type="url"
              name="website"
              className={styles.fieldInput}
              value={formData.website}
              onChange={handleChange}
              placeholder="https://www.example.com"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
