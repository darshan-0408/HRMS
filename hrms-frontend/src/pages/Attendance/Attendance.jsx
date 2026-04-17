import styles from './Attendance.module.css';
import { Clock, CalendarClock, BarChart3, Fingerprint } from 'lucide-react';

/**
 * Attendance placeholder page — displayed while the module is under development.
 * The full grid UI is preserved in AttendanceGrid.jsx for future activation.
 */
export default function Attendance() {
  return (
    <div className={`page-wrapper ${styles.page}`}>
      <div className={styles.comingSoonWrapper}>
        {/* Animated icon cluster */}
        <div className={styles.iconCluster}>
          <div className={`${styles.floatingIcon} ${styles.iconTL}`}>
            <CalendarClock size={22} />
          </div>
          <div className={`${styles.floatingIcon} ${styles.iconTR}`}>
            <BarChart3 size={20} />
          </div>
          <div className={styles.mainIcon}>
            <Clock size={48} strokeWidth={1.5} />
          </div>
          <div className={`${styles.floatingIcon} ${styles.iconBL}`}>
            <Fingerprint size={20} />
          </div>
        </div>

        <h2 className={styles.comingSoonTitle}>Attendance Module</h2>
        <p className={styles.comingSoonSubtitle}>Will be enabled soon</p>
      </div>
    </div>
  );
}
