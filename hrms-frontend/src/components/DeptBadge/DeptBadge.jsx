import { Briefcase } from 'lucide-react';
import styles from './DeptBadge.module.css';

/**
 * A styled chip that shows the HOD's department name.
 * Renders nothing if `name` is falsy.
 */
export default function DeptBadge({ name }) {
  if (!name) return null;
  return (
    <span className={styles.deptChip}>
      <Briefcase size={14} />
      {name}
    </span>
  );
}
