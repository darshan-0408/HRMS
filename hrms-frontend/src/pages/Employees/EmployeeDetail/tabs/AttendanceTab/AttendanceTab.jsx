import styles from './AttendanceTab.module.css';
import { useState, useMemo } from 'react';
import { Clock } from 'lucide-react';
import { generateMockAttendance } from '../../../../../api/mockData';
import { getCurrentMonthYear, monthLabel, getStatusBadgeClass, formatStatus } from '../../../../../utils';

export default function AttendanceTab({ employeeId }) {
  return (
    <div className="card" style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '350px',
      background: 'linear-gradient(135deg, #ffffff 0%, #f3f4f6 100%)',
      border: '1px solid #e5e7eb',
      textAlign: 'center',
      padding: '40px'
    }}>
      <div style={{
        width: '80px',
        height: '80px',
        backgroundColor: '#eef2ff',
        borderRadius: '24px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: '24px',
        boxShadow: '0 4px 12px rgba(79, 70, 229, 0.1)'
      }}>
        <Clock size={40} color="#4f46e5" />
      </div>
      <h3 style={{ fontSize: '1.5rem', fontWeight: 700, color: '#1f2937', marginBottom: '12px' }}>Attendance Monitoring</h3>
      <p style={{ color: '#4b5563', fontSize: '1rem', lineHeight: '1.6', maxWidth: '380px', margin: '0 auto' }}>
        We're currently perfecting this module to bring you real-time tracking and automated insights.
        <span style={{ display: 'block', marginTop: '8px', color: '#4f46e5', fontWeight: 600 }}>Coming Soon</span>
      </p>
    </div>
  );
}
