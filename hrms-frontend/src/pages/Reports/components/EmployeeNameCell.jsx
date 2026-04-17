import styles from '../Reports.module.css';

/**
 * EmployeeNameCell — Renders employee name (Title. FirstName LastName)
 * with empId below in muted text within a single table cell.
 */
export default function EmployeeNameCell({ title, firstName, lastName, empId }) {
  const capitalize = (str) => str ? str.charAt(0).toUpperCase() + str.slice(1).toLowerCase() : '';
  const name = `${title ? title + '. ' : ''}${capitalize(firstName)} ${capitalize(lastName)}`.trim();

  return (
    <div className={styles.empNameCell}>
      <span className={styles.empNameText}>{name}</span>
      <span className={styles.empIdText}>{empId}</span>
    </div>
  );
}
