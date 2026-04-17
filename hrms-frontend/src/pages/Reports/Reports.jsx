import { useState, useCallback } from 'react';
import {
  CalendarCheck, Calendar, ArrowRightLeft,
  BarChart2, CheckSquare, Wallet, ChevronRight,
  ClipboardList, RouteIcon,
} from 'lucide-react';
import ReportWindow from './ReportWindow';
import MonthlyLeaveReport from './tabs/MonthlyLeaveReport';
import DailyLeaveReport from './tabs/DailyLeaveReport';
import DailyMovementReport from './tabs/DailyMovementReport';
import MonthlyMovementReport from './tabs/MonthlyMovementReport';
import LeaveApprovalReport from './tabs/LeaveApprovalReport';
import LeaveBalanceReport from './tabs/LeaveBalanceReport';
import EmployeeRegisterReport from './tabs/EmployeeRegisterReport';
import HolidayCalendarReport from './tabs/HolidayCalendarReport';
import NewJoineeReport from './tabs/NewJoineeReport';
import DepartmentStrengthReport from './tabs/DepartmentStrengthReport';
import { Users, UserPlus, Building, CalendarDays } from 'lucide-react';
import styles from './Reports.module.css';

const REPORT_SECTIONS = [
  {
    section: 'Leave Reports',
    sectionIcon: ClipboardList,
    sectionColor: '#6366f1',
    cards: [
      {
        id: 'monthly-leave',
        title: 'Monthly Leave Report',
        description: 'Aggregate leave usage per employee across a selected date range.',
        icon: CalendarCheck,
        accent: '#6366f1',
        iconBg: '#eef2ff',
        iconColor: '#6366f1',
        component: MonthlyLeaveReport,
      },
      {
        id: 'daily-leave',
        title: 'Daily Leave Report',
        description: 'Snapshot of every employee on leave for a specific date.',
        icon: Calendar,
        accent: '#10b981',
        iconBg: '#ecfdf5',
        iconColor: '#10b981',
        component: DailyLeaveReport,
      },
      {
        id: 'leave-approval',
        title: 'Leave Approval Report',
        description: 'Status tracking across all leave applications.',
        icon: CheckSquare,
        accent: '#3b82f6',
        iconBg: '#eff6ff',
        iconColor: '#3b82f6',
        component: LeaveApprovalReport,
      },
      {
        id: 'leave-balance',
        title: 'Leave Balance Report',
        description: 'Current leave balances per employee — one row, all leave types.',
        icon: Wallet,
        accent: '#8b5cf6',
        iconBg: '#f5f3ff',
        iconColor: '#8b5cf6',
        component: LeaveBalanceReport,
      },
    ],
  },
  {
    section: 'Movement Reports',
    sectionIcon: RouteIcon,
    sectionColor: '#f59e0b',
    cards: [
      {
        id: 'daily-movement',
        title: 'Daily Movement Register',
        description: 'All movement entries logged on a single day.',
        icon: ArrowRightLeft,
        accent: '#f59e0b',
        iconBg: '#fffbeb',
        iconColor: '#d97706',
        component: DailyMovementReport,
      },
      {
        id: 'monthly-movement',
        title: 'Monthly Movement Register',
        description: 'Movement records filtered across a date range.',
        icon: BarChart2,
        accent: '#f43f5e',
        iconBg: '#fff1f2',
        iconColor: '#f43f5e',
        component: MonthlyMovementReport,
      },
    ],
  },
  {
    section: 'Institution Reports',
    sectionIcon: Building,
    sectionColor: '#0ea5e9',
    cards: [
      {
        id: 'employee-register',
        title: 'Employee Register',
        description: 'Comprehensive directory of all employees.',
        icon: Users,
        accent: '#0ea5e9',
        iconBg: '#e0f2fe',
        iconColor: '#0284c7',
        component: EmployeeRegisterReport,
      },
      {
        id: 'new-joinee',
        title: 'New Joinee Report',
        description: 'Staff who joined within a specific date range.',
        icon: UserPlus,
        accent: '#8b5cf6',
        iconBg: '#f5f3ff',
        iconColor: '#7c3aed',
        component: NewJoineeReport,
      },
      {
        id: 'department-strength',
        title: 'Department Strength',
        description: 'Aggregate count of active and inactive staff per department.',
        icon: Building,
        accent: '#14b8a6',
        iconBg: '#ccfbf1',
        iconColor: '#0d9488',
        component: DepartmentStrengthReport,
      },
      {
        id: 'holiday-calendar',
        title: 'Holiday Calendar',
        description: 'Institution-wide holidays mapped by year.',
        icon: CalendarDays,
        accent: '#eab308',
        iconBg: '#fef9c3',
        iconColor: '#ca8a04',
        component: HolidayCalendarReport,
      },
    ],
  },
];

// Flat list for lookup
const ALL_CARDS = REPORT_SECTIONS.flatMap(s => s.cards);

export default function Reports() {
  const [selectedId, setSelectedId] = useState(null);
  const [reportPayload, setReportPayload] = useState(null);
  const [autoRun, setAutoRun] = useState(false);

  const selectedCard = ALL_CARDS.find(c => c.id === selectedId);

  const handleSelectCard = (id) => {
    setSelectedId(id);
    setReportPayload(null);
    setAutoRun(true);
  };

  const handleBack = () => {
    setSelectedId(null);
    setReportPayload(null);
    setAutoRun(false);
  };

  const handleDataFetched = useCallback((payload) => {
    setReportPayload(payload);
  }, []);

  const handleAutoRunConsumed = useCallback(() => {
    setAutoRun(false);
  }, []);

  const TabComponent = selectedCard?.component;

  return (
    <div className="page-wrapper">
      {!selectedId ? (
        <>
          <div className={styles.reportsPageHeader}>
            <div>
              <h1 className={styles.reportsPageTitle}>Reports</h1>
              <p className={styles.reportsPageSubtitle}>Generate, preview, and export institutional reports</p>
            </div>
          </div>

          {REPORT_SECTIONS.map(sec => {
            const SectionIcon = sec.sectionIcon;
            return (
              <div key={sec.section} className={styles.reportSection}>
                <div className={styles.sectionHeader}>
                  <div className={styles.sectionIconWrap} style={{ background: sec.sectionColor + '14', color: sec.sectionColor }}>
                    <SectionIcon size={18} />
                  </div>
                  <h2 className={styles.sectionTitle}>{sec.section}</h2>
                  <div className={styles.sectionDivider} />
                </div>

                <div className={styles.cardGrid}>
                  {sec.cards.map(card => {
                    const Icon = card.icon;
                    return (
                      <div
                        key={card.id}
                        className={styles.reportCard}
                        style={{ '--card-accent': card.accent }}
                        onClick={() => handleSelectCard(card.id)}
                      >
                        <div
                          className={styles.cardIconWrapper}
                          style={{ background: card.iconBg }}
                        >
                          <Icon size={22} color={card.iconColor} />
                        </div>
                        <div className={styles.cardTitle}>{card.title}</div>
                        <div className={styles.cardDesc}>{card.description}</div>
                        <button
                          className={styles.cardGenerateBtn}
                          style={{ background: card.accent }}
                          onClick={e => { e.stopPropagation(); handleSelectCard(card.id); }}
                        >
                          Generate <ChevronRight size={14} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </>
      ) : (
        <ReportWindow
          reportConfig={{ id: selectedId, title: selectedCard.title }}
          reportPayload={reportPayload}
          onBack={handleBack}
        >
          {TabComponent && (
            <TabComponent
              onData={handleDataFetched}
              autoRun={autoRun}
              onAutoRunConsumed={handleAutoRunConsumed}
            />
          )}
        </ReportWindow>
      )}
    </div>
  );
}
