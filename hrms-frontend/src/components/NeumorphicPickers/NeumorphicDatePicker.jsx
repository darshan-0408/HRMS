import { useState, useRef, useEffect } from 'react';
import dayjs from 'dayjs';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import styles from './NeumorphicPickers.module.css';

export default function NeumorphicDatePicker({ value, onChange, placeholder = "Select Date", minDate, maxDate }) {
  const [isOpen, setIsOpen] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(dayjs(value || new Date()));
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handlePrevMonth = (e) => {
    e.preventDefault();
    setCurrentMonth(currentMonth.subtract(1, 'month'));
  };

  const handleNextMonth = (e) => {
    e.preventDefault();
    setCurrentMonth(currentMonth.add(1, 'month'));
  };

  const handleDateClick = (date) => {
    onChange(date.format('YYYY-MM-DD'));
    setIsOpen(false);
  };

  const startOfMonth = currentMonth.startOf('month');
  const endOfMonth = currentMonth.endOf('month');
  const startDate = startOfMonth.startOf('week');
  const endDate = endOfMonth.endOf('week');

  const days = [];
  let day = startDate;

  while (day.isBefore(endDate)) {
    days.push(day);
    day = day.add(1, 'day');
  }

  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  return (
    <div className={styles.container} ref={containerRef}>
      <div className={styles.inputWrapper} onClick={() => setIsOpen(!isOpen)}>
        <Calendar size={18} className={styles.inputIcon} />
        <input
          type="text"
          readOnly
          className={styles.input}
          placeholder={placeholder}
          value={value ? dayjs(value).format('DD MMM YYYY') : ''}
        />
      </div>

      {isOpen && (
        <div className={styles.popover}>
          <div className={styles.header}>
            <button type="button" className={styles.navButton} onClick={handlePrevMonth}>
              <ChevronLeft size={20} strokeWidth={2.5} />
            </button>
            <div className={styles.monthYear}>
              {currentMonth.format('MMMM YYYY')}
            </div>
            <button type="button" className={styles.navButton} onClick={handleNextMonth}>
              <ChevronRight size={20} strokeWidth={2.5} />
            </button>
          </div>

          <div className={styles.weekdays}>
            {weekdays.map(d => <div key={d}>{d}</div>)}
          </div>

          <div className={styles.daysGrid}>
            {days.map((d, i) => {
              const isCurrentMonth = d.month() === currentMonth.month();
              const isSelected = value && d.format('YYYY-MM-DD') === value;
              const isToday = d.format('YYYY-MM-DD') === dayjs().format('YYYY-MM-DD');

              let isDisabled = !isCurrentMonth; // Simple disable for out of month
              if (minDate && d.isBefore(dayjs(minDate), 'day')) isDisabled = true;
              if (maxDate && d.isAfter(dayjs(maxDate), 'day')) isDisabled = true;

              return (
                <button
                  key={i}
                  disabled={isDisabled}
                  className={`${styles.dayBtn} ${!isCurrentMonth ? styles.empty : ''} ${isSelected ? styles.selected : ''} ${isToday && !isSelected ? styles.today : ''}`}
                  onClick={(e) => { e.preventDefault(); handleDateClick(d); }}
                >
                  {d.date()}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
