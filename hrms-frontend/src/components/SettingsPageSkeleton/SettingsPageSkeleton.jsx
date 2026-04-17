import React from 'react';
import styles from './SettingsPageSkeleton.module.css';

export default function SettingsPageSkeleton() {
  return (
    <div className={styles.wrapper}>
      <div className={styles.header}>
        <div className={styles.bone} style={{ width: '200px', height: '24px' }}></div>
        <div className={styles.bone} style={{ width: '100px', height: '36px' }}></div>
      </div>

      <div className={styles.card} style={{ display: 'flex', gap: '20px', alignItems: 'center' }}>
        <div className={styles.bone} style={{ width: '64px', height: '64px', borderRadius: '50%' }}></div>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div className={styles.bone} style={{ width: '30%', height: '20px' }}></div>
          <div className={styles.bone} style={{ width: '50%', height: '16px' }}></div>
        </div>
      </div>

      <div className={styles.card}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '24px' }}>
          {[...Array(4)].map((_, i) => (
            <div key={i}>
               <div className={styles.bone} style={{ width: '120px', height: '14px', marginBottom: '8px' }}></div>
               <div className={styles.bone} style={{ width: '100%', height: '40px' }}></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
