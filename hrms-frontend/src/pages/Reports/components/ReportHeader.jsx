import { useQuery } from '../../../api/apollo';
import { GET_INSTITUTION_SETTINGS } from '../../../api/settingsQueries';
import { Building2 } from 'lucide-react';
import styles from '../Reports.module.css';

/**
 * ReportHeader — A4 branded header for report previews/PDF.
 * Logo LEFT, orgName + institution + address to the right of logo.
 * Divider, then report title + generated datetime.
 */
export default function ReportHeader({ reportTitle }) {
  const { data } = useQuery(GET_INSTITUTION_SETTINGS);
  const inst = data?.getInstitutionSettings || {};

  const hasLogo = inst.logoUrl && inst.logoUrl !== 'null' && inst.logoUrl !== '';

  const now = new Date();
  const formattedDate = now.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
  const formattedTime = now.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });

  return (
    <div>
      <div className={styles.reportHeader}>
        {hasLogo ? (
          <img src={inst.logoUrl} alt="Logo" className={styles.headerLogo} />
        ) : (
          <div className={styles.headerLogoPlaceholder}>
            <Building2 size={28} />
          </div>
        )}
        <div className={styles.headerText}>
          {inst.orgName && <div className={styles.headerOrg}>{inst.orgName}</div>}
          <div className={styles.headerInstitution}>{inst.institutionName || 'Institution Name'}</div>
          {inst.address && <div className={styles.headerAddress}>{inst.address}</div>}
        </div>
      </div>

      <hr className={styles.headerDivider} />

      <div className={styles.headerTitleRow}>
        <span className={styles.headerTitle}>{reportTitle}</span>
        <span className={styles.headerDate}>Generated: {formattedDate}, {formattedTime} IST</span>
      </div>
    </div>
  );
}
