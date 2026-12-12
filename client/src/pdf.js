import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { dateLabel } from './utils.js';
import { banglaImage, banglaTableHooks, hasBangla, loadBanglaFont } from './bangla.js';

// jsPDF's built-in font has no "৳" glyph, so PDFs use "Tk"
export const tk = (n) => 'Tk ' + Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });

// Sadaqah Fund report palette: white page, black text, fresh green, a little gold
const C = {
  green: [28, 120, 48],
  greenDark: [13, 85, 38],
  ink: [11, 17, 13],
  muted: [102, 117, 108],
  gold: [176, 141, 60],
  goldDark: [135, 106, 31],
  goldSoft: [250, 243, 223],
  zebra: [243, 249, 245],
  line: [222, 230, 225],
  white: [255, 255, 255],
};
const M = 14; // page margin in mm (A4)
const TAGLINE = 'Charity does not decrease wealth.';

// The emblem, printed at the top of the first page. If it fails to load the PDF still works.
const loadLogo = () =>
  new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        c.getContext('2d').drawImage(img, 0, 0);
        resolve({ data: c.toDataURL('image/png'), w: img.width, h: img.height });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = '/logo-icon.png';
  });

// Brand block, report title and date. Returns the y position where the next block starts.
function drawHeader(doc, logo, title) {
  const pageW = doc.internal.pageSize.getWidth();

  // top band: green with a thin gold edge
  doc.setFillColor(...C.green);
  doc.rect(0, 0, pageW, 3.2, 'F');
  doc.setFillColor(...C.gold);
  doc.rect(0, 3.2, pageW, 0.8, 'F');

  let tx = M;
  if (logo) {
    const h = 22;
    const w = (h * logo.w) / logo.h;
    doc.addImage(logo.data, 'PNG', M, 10, w, h);
    tx = M + w + 5;
  }

  doc.setFont('times', 'bold');
  doc.setFontSize(21);
  doc.setTextColor(...C.green);
  doc.text('SADAQAH', tx, 20);
  const sw = doc.getTextWidth('SADAQAH ');
  doc.setTextColor(...C.gold);
  doc.text('FUND', tx + sw, 20);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.5);
  doc.setTextColor(...C.muted);
  doc.text(TAGLINE, tx, 25.5);

  // report title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...C.ink);
  const titleLines = doc.splitTextToSize(title, pageW - tx - M - 38);
  doc.text(titleLines, tx, 33);

  // date, right aligned
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...C.muted);
  doc.text('GENERATED', pageW - M, 14, { align: 'right' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...C.ink);
  doc.text(dateLabel(new Date().toISOString()), pageW - M, 19.5, { align: 'right' });

  const y = 34 + (titleLines.length - 1) * 5.5 + 5;
  doc.setDrawColor(...C.gold);
  doc.setLineWidth(0.5);
  doc.line(M, y, pageW - M, y);
  return y + 5;
}

// Labelled filter values (period, member, type...) in a light panel
function drawFilters(doc, y, filters) {
  const list = (filters || []).filter((f) => f && f[1] !== undefined && f[1] !== '');
  if (!list.length) return y;
  const pageW = doc.internal.pageSize.getWidth();
  const contentW = pageW - M * 2;
  const perRow = pageW > 250 ? 4 : 3;
  const cols = Math.min(perRow, list.length);
  const cellW = contentW / cols;
  const rows = Math.ceil(list.length / cols);
  const rowH = 11.5;

  doc.setFillColor(...C.zebra);
  doc.setDrawColor(...C.line);
  doc.setLineWidth(0.25);
  doc.roundedRect(M, y, contentW, rows * rowH + 3, 2, 2, 'FD');

  list.forEach(([label, value], i) => {
    const x = M + 4 + (i % cols) * cellW;
    const yy = y + 1.5 + Math.floor(i / cols) * rowH;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...C.muted);
    doc.text(String(label).toUpperCase(), x, yy + 4);

    const text = String(value);
    const maxW = cellW - 7;
    if (hasBangla(text)) {
      const img = banglaImage(text, { widthMm: maxW, fontPt: 9.5, color: C.ink, bold: true });
      const k = Math.min(1, maxW / img.wMm);
      doc.addImage(img.dataUrl, 'PNG', x, yy + 5, img.wMm * k, img.hMm * k);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(...C.ink);
      doc.text(doc.splitTextToSize(text, maxW)[0], x, yy + 9);
    }
  });
  return y + rows * rowH + 3 + 5;
}

// Big-number cards (records, totals...). `accent` cards use the gold tint.
function drawKpis(doc, y, summary) {
  const list = (summary || []).slice(0, 4);
  if (!list.length) return y;
  const pageW = doc.internal.pageSize.getWidth();
  const gap = 4;
  const w = (pageW - M * 2 - gap * (list.length - 1)) / list.length;
  const h = 17;
  list.forEach((k, i) => {
    const x = M + i * (w + gap);
    doc.setFillColor(...(k.accent ? C.goldSoft : C.white));
    doc.setDrawColor(...(k.accent ? C.gold : C.line));
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, w, h, 2, 2, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...C.muted);
    doc.text(String(k.label), x + 4, y + 6);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(...(k.accent ? C.goldDark : C.greenDark));
    doc.text(doc.splitTextToSize(String(k.value), w - 8)[0], x + 4, y + 13.2);
  });
  return y + h + 7;
}

function sectionTitle(doc, y, text) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...C.greenDark);
  doc.text(text, M, y + 3);
  doc.setDrawColor(...C.gold);
  doc.setLineWidth(0.6);
  doc.line(M, y + 5, M + 14, y + 5);
  return y + 9;
}

// Shared table look: green header, soft zebra rows, right-aligned money columns
const tableLook = (numCols = [], boldLast = true) => ({
  theme: 'plain',
  margin: { left: M, right: M, top: 22, bottom: 18 },
  styles: {
    font: 'helvetica',
    fontSize: 9,
    cellPadding: { top: 2.9, bottom: 2.9, left: 3, right: 3 },
    textColor: C.ink,
    overflow: 'linebreak',
    valign: 'middle',
  },
  headStyles: { fillColor: C.green, textColor: C.white, fontStyle: 'bold', fontSize: 8.5 },
  alternateRowStyles: { fillColor: C.zebra },
  footStyles: { fillColor: C.goldSoft, textColor: C.ink, fontStyle: 'bold', fontSize: 10 },
  columnStyles: Object.fromEntries(
    numCols.map((i, n) => [i, { halign: 'right', ...(boldLast && n === numCols.length - 1 ? { fontStyle: 'bold' } : {}) }])
  ),
  rowPageBreak: 'avoid',
  showHead: 'everyPage',
  showFoot: 'lastPage',
  ...banglaTableHooks(),
});

// Page 2+ get a slim running header, every page gets a footer with page numbers
function decoratePages(doc, title) {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    if (i > 1) {
      doc.setFillColor(...C.green);
      doc.rect(0, 0, pageW, 2, 'F');
      doc.setFont('times', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(...C.green);
      doc.text('SADAQAH', M, 10);
      const w = doc.getTextWidth('SADAQAH ');
      doc.setTextColor(...C.gold);
      doc.text('FUND', M + w, 10);
      if (!hasBangla(title)) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(...C.muted);
        doc.text(title, pageW - M, 10, { align: 'right' });
      }
      doc.setDrawColor(...C.line);
      doc.setLineWidth(0.25);
      doc.line(M, 13, pageW - M, 13);
    }
    doc.setDrawColor(...C.gold);
    doc.setLineWidth(0.4);
    doc.line(M, pageH - 12, pageW - M, pageH - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...C.muted);
    doc.text(`Sadaqah Fund  |  ${TAGLINE}`, M, pageH - 7.5);
    doc.text(`Page ${i} of ${pages}`, pageW - M, pageH - 7.5, { align: 'right' });
  }
}

// One report: header, filters, summary cards, optional small tables, the main table and a total.
//   title        'Sadaqah received'
//   filters      [['Period','All time'], ['Member','All members'], ...]
//   summary      [{ label, value, accent? }]   (up to 4 cards)
//   head / body  table headings and rows (money already formatted, e.g. with tk())
//   numCols      column numbers shown right-aligned (money)
//   total        number (adds a "Total" row) or null
//   footerTotals [['Expected','Tk 1,000'], ...] shown in a strip under the table
//   extraTables  [{ title, head, body, numCols }]
//   orientation  'portrait' (default) or 'landscape'; always A4
export async function downloadPdf({
  title,
  filters = [],
  summary = [],
  head,
  body,
  numCols = [],
  total = null,
  footerTotals = [],
  extraTables = [],
  orientation = 'portrait',
  filename = 'sadaqah-report.pdf',
}) {
  const logo = await loadLogo();

  // Only wait for the Bangla font when the report actually contains Bangla
  if (hasBangla(JSON.stringify([head, body, filters, extraTables]))) await loadBanglaFont();

  const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  let y = drawHeader(doc, logo, title);
  y = drawFilters(doc, y, filters);
  y = drawKpis(doc, y, summary);

  for (const t of extraTables) {
    if (y > pageH - 60) {
      doc.addPage();
      y = 22;
    }
    y = sectionTitle(doc, y, t.title);
    autoTable(doc, {
      ...tableLook(t.numCols || [], false),
      startY: y,
      head: [t.head],
      body: t.body,
      tableWidth: Math.min(pageW - M * 2, 120),
    });
    y = doc.lastAutoTable.finalY + 9;
  }
  if (extraTables.length) {
    if (y > pageH - 50) {
      doc.addPage();
      y = 22;
    }
    y = sectionTitle(doc, y, 'All records');
  }

  const amountCol = numCols.length ? numCols[numCols.length - 1] : head.length - 1;
  autoTable(doc, {
    ...tableLook(numCols),
    startY: y,
    head: [head],
    body: body.length ? body : [[{ content: 'No records for these filters', colSpan: head.length, styles: { halign: 'center', textColor: C.muted } }]],
    foot:
      total !== null && total !== undefined && body.length
        ? [
            [
              { content: 'Total', colSpan: amountCol, styles: { halign: 'right' } },
              { content: tk(total), styles: { halign: 'right' } },
              ...Array.from({ length: head.length - amountCol - 1 }, () => ''),
            ],
          ]
        : undefined,
  });
  y = doc.lastAutoTable.finalY + 8;

  if (footerTotals.length && body.length) {
    if (y > pageH - 34) {
      doc.addPage();
      y = 22;
    }
    const cols = footerTotals.length;
    const w = (pageW - M * 2) / cols;
    doc.setFillColor(...C.goldSoft);
    doc.setDrawColor(...C.gold);
    doc.setLineWidth(0.3);
    doc.roundedRect(M, y, pageW - M * 2, 14, 2, 2, 'FD');
    footerTotals.forEach(([label, value], i) => {
      const x = M + 5 + i * w;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...C.muted);
      doc.text(String(label).toUpperCase(), x, y + 5.5);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(...C.ink);
      doc.text(String(value), x, y + 11);
    });
  }

  decoratePages(doc, title);
  doc.save(filename);
}

// Old name kept so any older code that still calls it keeps working
export function downloadHistoryPdf({ title, filterText, ...rest }) {
  return downloadPdf({ title, filters: filterText ? [['Filters', filterText]] : [], ...rest });
}
