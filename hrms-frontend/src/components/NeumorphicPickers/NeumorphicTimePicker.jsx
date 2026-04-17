import { useState, useRef, useEffect, useMemo } from 'react';
import { Clock as ClockIcon } from 'lucide-react';
import styles from './NeumorphicPickers.module.css';

export default function NeumorphicTimePicker({ value, onChange, placeholder = "Select Time" }) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  // Parse initial 24h "HH:mm" to 12h state
  const parseTime = (timeStr) => {
    if (!timeStr) return { h: 12, m: 0, ampm: 'AM' };
    const [hr, min] = timeStr.split(':').map(Number);
    return {
      h: hr === 0 ? 12 : hr > 12 ? hr - 12 : hr,
      m: min || 0,
      ampm: hr >= 12 ? 'PM' : 'AM'
    };
  };

  const initial = parseTime(value);
  const [h, setH] = useState(initial.h);
  const [m, setM] = useState(initial.m);
  const [ampm, setAmpm] = useState(initial.ampm);
  const [mode, setMode] = useState('hours'); // 'hours' or 'minutes'

  useEffect(() => {
    if (value) {
      const p = parseTime(value);
      setH(p.h);
      setM(p.m);
      setAmpm(p.ampm);
    }
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const triggerChange = (newH, newM, newAmpm) => {
    let hr24 = newH;
    if (newAmpm === 'PM' && hr24 < 12) hr24 += 12;
    if (newAmpm === 'AM' && hr24 === 12) hr24 = 0;

    onChange(`${String(hr24).padStart(2, '0')}:${String(newM).padStart(2, '0')}`);
  };

  const handleSelectHour = (e, val) => {
    e.preventDefault();
    setH(val);
    setMode('minutes');
    triggerChange(val, m, ampm);
  };

  const handleSelectMinute = (e, val) => {
    e.preventDefault();
    setM(val);
    triggerChange(h, val, ampm);
    // Auto close on minute select? (optional, let user close via outside click)
  };

  const handleAmpm = (e, val) => {
    e.preventDefault();
    setAmpm(val);
    triggerChange(h, m, val);
  };

  // Clock calculations
  const hoursData = Array.from({ length: 12 }, (_, i) => i === 0 ? 12 : i);
  const minutesData = Array.from({ length: 12 }, (_, i) => i * 5); // 0, 5, 10...

  const getPosition = (index, total) => {
    // 0 is top (12 o'clock), meaning angle = -90deg
    const angle = (index * (360 / total) - 90) * (Math.PI / 180);
    const radius = 75; // inner radius for smaller size
    return {
      left: `calc(50% + ${Math.cos(angle) * radius}px)`,
      top: `calc(50% + ${Math.sin(angle) * radius}px)`
    };
  };

  // Display value
  const displayValue = value ? (() => {
    const p = parseTime(value);
    return `${String(p.h).padStart(2, '0')}:${String(p.m).padStart(2, '0')} ${p.ampm}`;
  })() : '';

  return (
    <div className={styles.container} ref={containerRef}>
      <div className={styles.inputWrapper} onClick={() => setIsOpen(!isOpen)}>
        <ClockIcon size={18} className={styles.inputIcon} />
        <input
          type="text"
          readOnly
          className={styles.input}
          placeholder={placeholder}
          value={displayValue}
        />
      </div>

      {isOpen && (
        <div className={styles.popover} style={{ width: '280px', left: '50%', transform: 'translateX(-50%)' }}>
          <div className={styles.clockHeader}>
            <span className={styles.timeDisplay} style={{ cursor: 'pointer' }} onClick={() => setMode('hours')}>
              {String(h).padStart(2, '0')}
            </span>
            <span style={{ color: '#94a3b8' }}>:</span>
            <span className={styles.timeDisplay} style={{ cursor: 'pointer' }} onClick={() => setMode('minutes')}>
              {String(m).padStart(2, '0')}
            </span>
          </div>

          <div className={styles.clockContainer}>
            <div className={styles.clockCenter}></div>
            {/* Clock Hand Calculation */}
            <div
              className={styles.clockLine}
              style={{
                height: '80px',
                transform: `rotate(${mode === 'hours' ? (h * 30) : (m * 6)}deg)`
              }}
            ></div>

            {mode === 'hours' && hoursData.map((hr) => {
              const pos = getPosition(hr, 12);
              return (
                <div
                  key={hr}
                  className={`${styles.clockNumber} ${h === hr ? styles.selected : ''}`}
                  style={pos}
                  onClick={(e) => handleSelectHour(e, hr)}
                >
                  {hr}
                </div>
              );
            })}

            {mode === 'minutes' && minutesData.map((min, index) => {
              const pos = getPosition(index, 12);
              return (
                <div
                  key={min}
                  className={`${styles.clockNumber} ${m === min ? styles.selected : ''}`}
                  style={pos}
                  onClick={(e) => handleSelectMinute(e, min)}
                >
                  {String(min).padStart(2, '0')}
                </div>
              );
            })}
          </div>

          <div className={styles.ampmToggle}>
            <button
              className={`${styles.ampmBtn} ${ampm === 'AM' ? styles.selected : ''}`}
              onClick={(e) => handleAmpm(e, 'AM')}
            >
              AM
            </button>
            <button
              className={`${styles.ampmBtn} ${ampm === 'PM' ? styles.selected : ''}`}
              onClick={(e) => handleAmpm(e, 'PM')}
            >
              PM
            </button>
          </div>

          <div className={styles.modeToggle}>
             <button type="button" className={`${styles.modeBtn} ${mode === 'hours' ? styles.active : ''}`} onClick={() => setMode('hours')}>Hours</button>
             <button type="button" className={`${styles.modeBtn} ${mode === 'minutes' ? styles.active : ''}`} onClick={() => setMode('minutes')}>Minutes</button>
          </div>
        </div>
      )}
    </div>
  );
}
