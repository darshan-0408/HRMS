import React from 'react';
import dashboardStyles from '../../pages/Dashboard/Dashboard.module.css';
import skeletonStyles from './DashboardSkeleton.module.css';

export default function DashboardSkeleton() {
  return (
    <div className={`page-wrapper ${dashboardStyles.dashboard}`}>
      <div className="page-header" style={{ marginBottom: '16px' }}>
        <h2 className="page-title">Dashboard Overview</h2>
        <div className={skeletonStyles.bone} style={{ width: '150px', height: '14px', marginTop: '4px' }}></div>
      </div>

      {/* Top 4 Stats */}
      <div className={dashboardStyles.statsGrid}>
        {[...Array(4)].map((_, i) => (
          <div key={i} className={dashboardStyles.statCard} style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div className={skeletonStyles.bone} style={{ width: '45px', height: '45px', borderRadius: '12px' }}></div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
              <div className={skeletonStyles.bone} style={{ width: '60%', height: '14px' }}></div>
              <div className={skeletonStyles.bone} style={{ width: '30%', height: '24px' }}></div>
            </div>
          </div>
        ))}
      </div>

      <div className={dashboardStyles.mainGrid}>
        {/* Left Column */}
        <div className={dashboardStyles.leftCol}>
          {[...Array(2)].map((_, i) => (
            <div key={i} className="card" style={{ marginBottom: '24px' }}>
              <div className={skeletonStyles.bone} style={{ width: '40%', height: '24px', marginBottom: '16px' }}></div>
              <div className={dashboardStyles.listContainer}>
                {[...Array(3)].map((_, j) => (
                  <div key={j} className={dashboardStyles.listItem} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 0' }}>
                    <div className={skeletonStyles.bone} style={{ width: '36px', height: '36px', borderRadius: '50%' }}></div>
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div className={skeletonStyles.bone} style={{ width: '50%', height: '14px' }}></div>
                      <div className={skeletonStyles.bone} style={{ width: '30%', height: '12px' }}></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Right Column */}
        <div className={dashboardStyles.rightCol}>
          {[...Array(2)].map((_, i) => (
            <div key={i} className="card" style={{ marginBottom: '24px' }}>
              <div className={skeletonStyles.bone} style={{ width: '40%', height: '24px', marginBottom: '16px' }}></div>
              <div className={dashboardStyles.listContainer}>
                {[...Array(3)].map((_, j) => (
                  <div key={j} className={dashboardStyles.listItem} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 0' }}>
                    <div className={skeletonStyles.bone} style={{ width: '45px', height: '45px', borderRadius: '8px' }}></div>
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div className={skeletonStyles.bone} style={{ width: '60%', height: '14px' }}></div>
                      <div className={skeletonStyles.bone} style={{ width: '40%', height: '12px' }}></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
