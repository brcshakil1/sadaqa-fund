export const taka = (n) => '৳' + Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });

export const currentMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export const monthLabel = (m) => {
  if (!m || !/^\d{4}-\d{2}$/.test(m)) return m || '';
  const [y, mo] = m.split('-').map(Number);
  return new Date(y, mo - 1, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' });
};

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

// Download a table as CSV. Excel opens it fine, and it keeps Bangla names intact
// (the BOM at the start tells Excel the file is UTF-8).
export const downloadCSV = (filename, headers, rows) => {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const text = [headers, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
  const blob = new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const dateLabel = (iso) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '';

// Crop to a centred square and shrink so the photo is small enough to store in MongoDB
export const resizeImage = (file, size = 200) =>
  new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) return reject(new Error('Please choose an image file'));
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not read the image'));
      img.onload = () => {
        const s = Math.min(img.width, img.height);
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        canvas.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

// ----- monthly target status (what the API sends in `status`) -----
export const STATUS_LABEL = {
  unpaid: 'Not donated',
  partial: 'Partial',
  paid: 'Paid',
  extra: 'Paid + extra',
  'no-target': 'Donated',
};
export const STATUS_CLASS = { unpaid: 'unpaid', partial: 'partial', paid: 'paid', extra: 'extra', 'no-target': 'no-target' };

// Years offered in month pickers: 2020 up to next year
export const yearOptions = () => {
  const y = new Date().getFullYear();
  return Array.from({ length: y + 1 - 2019 }, (_, i) => y + 1 - i);
};
