import styles from './MovementDetailsSlider.module.css';
import { X, MoreVertical, Edit, Trash2, CheckCircle, XCircle } from 'lucide-react';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { getStatusBadgeClass, formatStatus } from '../../utils';
import { useState } from 'react';

dayjs.extend(utc);

export default function MovementDetailsSlider({
  isOpen,
  onClose,
  movement,
  onUpdate,
  onCancel,
  showActions = false,         // member edit/cancel actions
  showApprovalActions = false, // HOD/admin approve/reject
  onApprove,
  onReject,
  approving = false,
  currentUserRole = 'admin'
}) {
  const [showMenu, setShowMenu] = useState(false);

  if (!isOpen || !movement) return null;

  const isCancelled = movement.status === 'cancelled';
  const isAlreadyFinal = movement.status === 'approved' || movement.status === 'rejected';

  // Can act if not already cancelled and not already final
  const canActNow = showApprovalActions && !isCancelled && !isAlreadyFinal;

  return (
    <div className={`${styles.overlay} ${isOpen ? styles.overlayOpen : ''}`} onClick={onClose}>
      <div className={`${styles.slider} ${isOpen ? styles.sliderOpen : ''}`} onClick={e => e.stopPropagation()}>
        <div className={styles.header}>
          <div className={styles.empInfo}>
            <div className="avatar avatar-md">{movement.empName?.charAt(0) || '-'}</div>
            <div>
              <h3 className={styles.empName}>{movement.empName}</h3>
              <p className={styles.empSub}>{movement.department} • {movement.empId}</p>
            </div>
          </div>
          <div className={styles.headerActions}>
            {showActions && (
              <div style={{ position: 'relative' }}>
                <button
                  className="btn-icon"
                  onClick={() => isCancelled ? null : setShowMenu(!showMenu)}
                  disabled={isCancelled}
                  style={isCancelled ? { opacity: 0.35, cursor: 'not-allowed' } : {}}
                  title={isCancelled ? 'Actions unavailable for cancelled movement' : ''}
                >
                  <MoreVertical size={20} />
                </button>
                {showMenu && (
                  <div className="dropdown-menu" style={{ right: 0, top: '100%' }}>
                    <button className="dropdown-item" onClick={() => { setShowMenu(false); onUpdate(movement); }}>
                      <Edit size={16} /> Update Time
                    </button>
                    <button className="dropdown-item danger" onClick={() => { setShowMenu(false); onCancel(movement); }}>
                      <Trash2 size={16} /> Cancel Movement
                    </button>
                  </div>
                )}
              </div>
            )}
            <button className="btn-icon" onClick={onClose}>
              <X size={20} />
            </button>
          </div>
        </div>

        <div className={styles.content}>
          <div className={styles.section}>
            <h4 className={styles.sectionTitle}>Movement Details</h4>
            <div className={styles.detailsGrid}>
              <div className={styles.detailItem}>
                <span>Date</span>
                <strong>{dayjs.utc(movement.movementDate).local().format('DD MMM YYYY')}</strong>
              </div>
              <div className={styles.detailItem}>
                <span>Time Duration</span>
                <strong>{movement.startTime} - {movement.endTime}</strong>
              </div>
              <div className={styles.detailItem}>
                <span>Requested On</span>
                <strong>{dayjs.utc(movement.reqDate).local().format('DD MMM YYYY')}</strong>
              </div>
              <div className={styles.detailItem}>
                <span>HOD Approval</span>
                <span className={`badge ${getStatusBadgeClass(movement.hodApproval || 'pending')}`}>
                  {formatStatus(movement.hodApproval || 'pending')}
                </span>
              </div>
              <div className={styles.detailItem}>
                <span>Status</span>
                <span className={`badge ${getStatusBadgeClass(movement.status)}`}>{formatStatus(movement.status)}</span>
              </div>
            </div>
            <div className={styles.reasonBox}>
              <span>Reason</span>
              <p>{movement.reason}</p>
            </div>
          </div>

          {/* Approval Actions for HOD / Admin */}
          {canActNow && (
            <div className={styles.section}>
              <h4 className={styles.sectionTitle}>
                {currentUserRole === 'hod' ? 'Department Decision' : 'Admin Decision'}
              </h4>
              <div style={{ display: 'flex', gap: '12px', marginTop: '8px' }}>
                <button
                  className="btn btn-primary"
                  style={{ flex: 1, background: '#16a34a', borderColor: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                  onClick={() => onApprove(movement)}
                  disabled={approving}
                >
                  <CheckCircle size={16} />
                  {approving ? 'Processing...' : 'Approve'}
                </button>
                <button
                  className="btn btn-primary"
                  style={{ flex: 1, background: '#dc2626', borderColor: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                  onClick={() => onReject(movement)}
                  disabled={approving}
                >
                  <XCircle size={16} />
                  {approving ? 'Processing...' : 'Reject'}
                </button>
              </div>
              {currentUserRole === 'hod' && (
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '8px', textAlign: 'center' }}>
                  HOD approval is final for movements.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
