import { useQuery } from '../../../api/apollo';
import { GET_INSTITUTION_SETTINGS } from '../../../api/settingsQueries';
import styles from '../Reports.module.css';

/**
 * ReportSignatory — No signature lines.
 * LEFT:  HoD · Department Name
 * RIGHT: Principal
 *        Institution Name (college name)
 */
export default function ReportSignatory({ showHOD = false, departmentName = '' }) {
  const { data } = useQuery(GET_INSTITUTION_SETTINGS);
  const institutionName = data?.getInstitutionSettings?.institutionName || '';

  return (
    <div className={styles.signatoryBlockNew}>
      {/* Left — HoD */}
      {showHOD && departmentName ? (
        <div className={styles.signatoryItemNew}>
          <span className={styles.signatoryName}>HoD · {departmentName}</span>
        </div>
      ) : (
        <div />
      )}

      {/* Right — Principal */}
      <div className={styles.signatoryItemNew} style={{ textAlign: 'right' }}>
        <span className={styles.signatoryName}>Principal</span>
        {institutionName && (
          <span className={styles.signatorySubtext}>{institutionName}</span>
        )}
      </div>
    </div>
  );
}
