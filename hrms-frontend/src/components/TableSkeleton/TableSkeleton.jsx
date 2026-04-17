import styles from './TableSkeleton.module.css';

/**
 * Renders shimmer skeleton rows inside a <tbody>.
 * @param {number} cols   – number of columns in the table
 * @param {number} rows   – number of skeleton rows to show (default 8)
 * @param {number} [avatarCol] – 0-based index of the column that should show a circle + text combo (optional)
 * @param {number} [badgeCol]  – 0-based index of the column that should show a badge shape (optional)
 */
export default function TableSkeleton({ cols = 6, rows = 8, avatarCol, badgeCol }) {
  // widths vary per column for a realistic look
  const widthPool = ['45%', '65%', '55%', '40%', '50%', '60%', '35%', '70%'];

  return Array.from({ length: rows }).map((_, ri) => (
    <tr key={ri}>
      {Array.from({ length: cols }).map((_, ci) => {
        const w = widthPool[(ri + ci) % widthPool.length];

        // Avatar column
        if (ci === avatarCol) {
          return (
            <td key={ci}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className={styles.circle} />
                <span className={styles.bone} style={{ width: w }} />
              </div>
            </td>
          );
        }

        // Badge column
        if (ci === badgeCol) {
          return (
            <td key={ci}>
              <span className={styles.badge} style={{ width: '64px' }} />
            </td>
          );
        }

        // Regular column
        return (
          <td key={ci}>
            <span className={styles.bone} style={{ width: w }} />
          </td>
        );
      })}
    </tr>
  ));
}
