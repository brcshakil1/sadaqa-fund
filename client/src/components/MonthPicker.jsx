import { yearOptions } from '../utils.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// Month + Year dropdowns. value / onChange use "YYYY-MM" (or "" when allowEmpty is on).
// Used instead of <input type="month">, which Firefox and some Safari versions do not support.
export default function MonthPicker({ value, onChange, allowEmpty = false, id, label = 'Month' }) {
  const [y, m] = value && /^\d{4}-\d{2}$/.test(value) ? value.split('-') : ['', ''];
  const thisYear = new Date().getFullYear();
  const years = yearOptions();
  if (y && !years.includes(Number(y))) years.push(Number(y));

  const setMonth = (mm) => {
    if (!mm) return onChange('');
    onChange(`${y || thisYear}-${mm}`);
  };
  const setYear = (yy) => onChange(`${yy}-${m || '01'}`);

  return (
    <div className="monthpick">
      <select id={id} aria-label={label} value={m} onChange={(e) => setMonth(e.target.value)} required={!allowEmpty}>
        {allowEmpty && <option value="">Any month</option>}
        {MONTHS.map((name, i) => (
          <option key={name} value={String(i + 1).padStart(2, '0')}>{name}</option>
        ))}
      </select>
      <select aria-label="Year" value={y} onChange={(e) => setYear(e.target.value)} disabled={!m} required={!allowEmpty}>
        {!m && <option value="">Year</option>}
        {years.map((yr) => (
          <option key={yr} value={String(yr)}>{yr}</option>
        ))}
      </select>
    </div>
  );
}
