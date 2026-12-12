import { useState } from 'react';
import api, { errMsg, getCached } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useAsync } from '../hooks.js';
import Avatar from '../components/Avatar.jsx';
import Icon from '../components/Icon.jsx';
import MonthPicker from '../components/MonthPicker.jsx';
import Pager from '../components/Pager.jsx';
import { ErrorBox, SkRows } from '../components/Feedback.jsx';
import { currentMonth, dateLabel, downloadCSV, monthLabel, taka, yearOptions } from '../utils.js';

const PAGE = 25;
const YEARS = yearOptions().map(String);
const typeText = (t) => (t === 'monthly' ? 'Monthly' : 'Extra');
const entryText = (p) => (p.source === 'admin' ? 'Admin' : 'Member');
const pill = (cls, text) => <span className={'pill ' + cls}>{text}</span>;

// Turns raw records into table rows. Used for the page on screen AND for the PDF / CSV download.
function buildRows(tab, items) {
  if (tab === 'collected') {
    return items.map((p) => ({
      key: p._id,
      raw: [monthLabel(p.month), p.member ? p.member.name : '-', typeText(p.type), p.toAdmin ? p.toAdmin.name : '-', entryText(p), p.amount],
      cells: [
        monthLabel(p.month),
        p.member ? p.member.name : '-',
        pill(p.type, typeText(p.type)),
        p.toAdmin ? p.toAdmin.name : '-',
        pill(p.source === 'admin' ? 'admin' : 'member', entryText(p)),
        taka(p.amount),
      ],
    }));
  }
  return items.map((d) => ({
    key: d._id,
    raw: [monthLabel(d.month), d.recipientName, d.recipientAddress || '-', d.reason || '-', d.requestedBy ? d.requestedBy.name : '-', d.amount],
    cells: [monthLabel(d.month), d.recipientName, d.recipientAddress || '-', d.reason || '-', d.requestedBy ? d.requestedBy.name : '-', taka(d.amount)],
  }));
}

const HEADS = {
  collected: ['Month', 'Member', 'Type', 'To admin', 'Entry', 'Amount'],
  given: ['Month', 'Given to', 'Address', 'Reason', 'Requested by', 'Amount'],
  mine: ['Date', 'What', 'Month', 'Amount', 'Status'],
};
const META = {
  collected: { title: 'Sadaqah received', slug: 'received', empty: 'No confirmed Sadaqah for these filters', amountIdx: 5 },
  given: { title: 'Donations given', slug: 'donations', empty: 'No donations given for these filters', amountIdx: 5 },
  mine: { title: 'My activity', slug: 'my-activity', empty: 'Nothing here for these filters', amountIdx: 3 },
};

export default function History() {
  const { user } = useAuth();
  const [tab, setTab] = useState('collected');

  // Period: all time, one year, one month, or a range of months
  const [mode, setMode] = useState('all');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [monthSel, setMonthSel] = useState(currentMonth());
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [memberId, setMemberId] = useState('');
  const [type, setType] = useState('');
  const [source, setSource] = useState('');
  const [pageState, setPageState] = useState({ key: '', page: 1 });
  const [dlBusy, setDlBusy] = useState(false);
  const [dlErr, setDlErr] = useState('');

  const rangeBad = mode === 'range' && from && to && from > to;

  // Any filter change goes back to page 1 (without a second request)
  const filterKey = JSON.stringify([tab, mode, year, monthSel, from, to, memberId, type, source]);
  const page = pageState.key === filterKey ? pageState.page : 1;
  const setPage = (p) => setPageState({ key: filterKey, page: p });

  const base = {};
  if (mode === 'year') base.year = year;
  if (mode === 'month') base.month = monthSel;
  if (mode === 'range') {
    if (from) base.from = from;
    if (to) base.to = to;
  }
  if (memberId) base.member = memberId;

  const people = useAsync(() => getCached('/users'), []);

  // Only the open tab is fetched, and only one page of it
  const list = useAsync(() => {
    if (rangeBad) return Promise.reject(new Error('The "From" month must come before the "To" month.'));
    if (tab === 'mine') {
      return Promise.all([getCached('/payments/mine'), getCached('/donations/mine')]).then(([pay, don]) => ({ tab, pay, don }));
    }
    if (tab === 'collected') {
      return getCached('/payments', { ...base, ...(type ? { type } : {}), ...(source ? { source } : {}), page, limit: PAGE }).then((d) => ({ tab, ...d }));
    }
    return getCached('/donations', { ...base, page, limit: PAGE }).then((d) => ({ tab, ...d }));
  }, [filterKey, page]);

  const ready = list.data && list.data.tab === tab ? list.data : null;
  const meta = META[tab];

  const inPeriod = (m) => {
    if (mode === 'year') return m.startsWith(year + '-');
    if (mode === 'month') return m === monthSel;
    if (mode === 'range') return (!from || m >= from) && (!to || m <= to);
    return true;
  };

  // ----- rows shown on screen -----
  let rows = [];
  let total = 0; // number of records
  let sums = null;
  if (ready) {
    if (tab === 'mine') {
      const merged = [
        ...ready.pay.filter((p) => inPeriod(p.month)).map((p) => ({
          id: p._id, date: p.createdAt, what: `Sadaqah (${typeText(p.type)}) to ${p.toAdmin ? p.toAdmin.name : '-'}${p.source === 'admin' ? ' - recorded by admin' : ''}`, month: p.month, amount: p.amount, status: p.status,
        })),
        ...ready.don.filter((d) => inPeriod(d.month)).map((d) => ({
          id: d._id, date: d.createdAt, what: `Donation request: ${d.recipientName}`, month: d.month, amount: d.amount, status: d.status,
        })),
      ].sort((a, b) => new Date(b.date) - new Date(a.date));
      rows = merged.map((r) => ({
        key: r.id,
        raw: [dateLabel(r.date), r.what, monthLabel(r.month), r.amount, r.status],
        cells: [dateLabel(r.date), r.what, monthLabel(r.month), taka(r.amount), pill(r.status, r.status)],
      }));
      total = rows.length;
    } else {
      rows = buildRows(tab, ready.items);
      total = ready.total;
      sums = ready.sums;
    }
  }

  // ----- text describing the filters (PDF and file names) -----
  const memberName = ((people.data || []).find((p) => p._id === memberId) || {}).name;
  let periodText = 'All time';
  let periodSlug = 'all-time';
  if (mode === 'year') {
    periodText = `Year ${year}`;
    periodSlug = year;
  } else if (mode === 'month') {
    periodText = monthLabel(monthSel);
    periodSlug = monthSel;
  } else if (mode === 'range') {
    periodText = `${from ? monthLabel(from) : 'The beginning'} to ${to ? monthLabel(to) : 'now'}`;
    periodSlug = `${from || 'start'}-to-${to || 'now'}`;
  }
  const filters = [
    ['Period', periodText],
    ...(tab !== 'mine' ? [['Member', memberName || 'All members']] : []),
    ...(tab === 'collected' ? [['Type', type ? typeText(type) : 'Monthly + Extra']] : []),
    ...(tab === 'collected' && source ? [['Entry', source === 'admin' ? 'Entered by admin' : 'Submitted by member']] : []),
  ];
  const fileBase = ['sadaqah', meta.slug, periodSlug, memberName && tab !== 'mine' ? memberName.replace(/\s+/g, '-').toLowerCase() : '']
    .filter(Boolean)
    .join('-');

  // Downloads cover EVERY record that matches the filters, not only the page on screen
  const loadAllRows = async () => {
    if (tab === 'mine') return { rows, total: null, items: null };
    if (tab === 'collected') {
      const r = await api.get('/payments', { params: { ...base, ...(type ? { type } : {}), ...(source ? { source } : {}) } });
      return { rows: buildRows('collected', r.data), items: r.data };
    }
    const r = await api.get('/donations', { params: base });
    return { rows: buildRows('given', r.data), items: r.data };
  };

  const download = async (kind) => {
    setDlErr('');
    setDlBusy(true);
    try {
      const all = await loadAllRows();
      if (kind === 'csv') {
        downloadCSV(`${fileBase}.csv`, HEADS[tab], all.rows.map((r) => r.raw));
        return;
      }
      const { downloadPdf, tk } = await import('../pdf.js');
      const sum = all.rows.reduce((s, r) => s + (Number(r.raw[meta.amountIdx]) || 0), 0);

      const extraTables = [];
      if (tab === 'collected' && !memberId && all.items && all.items.length) {
        const byMember = {};
        all.items.forEach((p) => {
          const n = p.member ? p.member.name : '-';
          byMember[n] = (byMember[n] || 0) + p.amount;
        });
        extraTables.push({
          title: 'Total by member',
          head: ['Member', 'Total Sadaqah'],
          body: Object.entries(byMember).sort((a, b) => b[1] - a[1]).map(([n, t]) => [n, tk(t)]),
          numCols: [1],
        });
      }

      const summary = [{ label: 'Records', value: String(all.rows.length) }];
      if (tab !== 'mine') summary.push({ label: tab === 'collected' ? 'Total received' : 'Total given', value: tk(sum), accent: true });
      if (tab === 'collected' && all.items) {
        const m = all.items.filter((p) => p.type === 'monthly').reduce((a, p) => a + p.amount, 0);
        summary.push({ label: 'Monthly', value: tk(m) }, { label: 'Extra', value: tk(sum - m) });
      }

      // Current fund balance: a live figure, not limited by the filters above
      if (tab !== 'mine') {
        try {
          const bal = await api.get('/stats/summary');
          summary.push({ label: 'Current fund balance', value: tk(bal.data.balance), accent: true });
        } catch (_) {
          /* if this fails, the PDF still downloads without the balance */
        }
      }

      await downloadPdf({
        title: meta.title,
        filters,
        summary,
        head: HEADS[tab],
        body: all.rows.map((r) => r.raw.map((c, i) => (i === meta.amountIdx && tab !== 'mine' ? tk(c) : tab === 'mine' && i === 3 ? tk(c) : c))),
        numCols: [meta.amountIdx],
        total: tab === 'mine' ? null : sum,
        extraTables,
        orientation: tab === 'given' ? 'landscape' : 'portrait',
        filename: `${fileBase}.pdf`,
      });
    } catch (e) {
      setDlErr(errMsg(e));
    } finally {
      setDlBusy(false);
    }
  };

  const reset = () => {
    setMode('all');
    setYear(String(new Date().getFullYear()));
    setMonthSel(currentMonth());
    setFrom('');
    setTo('');
    setMemberId('');
    setType('');
    setSource('');
  };

  const filtersActive = mode !== 'all' || memberId || type || source;
  const others = (people.data || []).filter((p) => p._id !== user._id);
  const showing = list.loading && ready; // old rows stay visible, dimmed, while new ones load

  return (
    <>
      <div className="page-head">
        <h1>History</h1>
        <p className="muted">Everyone's confirmed Sadaqah and donations. Choose the filters you need, then download the report.</p>
      </div>

      <div className="tabs">
        {[
          ['collected', 'Sadaqah received'],
          ['given', 'Donations given'],
          ['mine', 'My activity'],
        ].map(([k, label]) => (
          <button key={k} className={'tab' + (tab === k ? ' on' : '')} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>

      <div className="card">
        <div className="filters">
          <div>
            <label htmlFor="f-period">Period</label>
            <select id="f-period" value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="all">All time</option>
              <option value="year">One year</option>
              <option value="month">One month</option>
              <option value="range">From month - To month</option>
            </select>
          </div>

          {mode === 'year' && (
            <div>
              <label htmlFor="f-year">Year</label>
              <select id="f-year" value={year} onChange={(e) => setYear(e.target.value)}>
                {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
          )}

          {mode === 'month' && (
            <div>
              <label>Month</label>
              <MonthPicker value={monthSel} onChange={(v) => v && setMonthSel(v)} />
            </div>
          )}

          {mode === 'range' && (
            <>
              <div>
                <label>From month</label>
                <MonthPicker value={from} onChange={setFrom} allowEmpty label="From month" />
              </div>
              <div>
                <label>To month</label>
                <MonthPicker value={to} onChange={setTo} allowEmpty label="To month" />
              </div>
            </>
          )}

          {tab !== 'mine' && (
            <div>
              <label htmlFor="f-member">{tab === 'given' ? 'Requested by' : 'Member'}</label>
              <select id="f-member" value={memberId} onChange={(e) => setMemberId(e.target.value)}>
                <option value="">All members</option>
                <option value={user._id}>Me ({user.name})</option>
                {others.map((p) => (
                  <option key={p._id} value={p._id}>{p.name}{p.role === 'admin' ? ' (Admin)' : ''}</option>
                ))}
              </select>
            </div>
          )}

          {tab === 'collected' && (
            <>
              <div>
                <label htmlFor="f-type">Type</label>
                <select id="f-type" value={type} onChange={(e) => setType(e.target.value)}>
                  <option value="">Monthly + Extra</option>
                  <option value="monthly">Monthly Sadaqah</option>
                  <option value="extra">Extra / other</option>
                </select>
              </div>
              <div>
                <label htmlFor="f-src">Entry</label>
                <select id="f-src" value={source} onChange={(e) => setSource(e.target.value)}>
                  <option value="">Admin + member entries</option>
                  <option value="admin">Entered by an admin</option>
                  <option value="member">Submitted by the member</option>
                </select>
              </div>
            </>
          )}
        </div>

        {mode === 'range' && <div className="note-text" style={{ marginTop: 10 }}>Leave one month empty to include everything before or after the other.</div>}

        <div className="filter-actions">
          {filtersActive ? <button className="btn plain small" onClick={reset}>Clear filters</button> : <span className="note-text">Showing everything</span>}
          <span className="spacer" />
          <button className="btn small" onClick={() => download('pdf')} disabled={dlBusy || !ready || !total}>
            <Icon name="download" /> {dlBusy ? 'Preparing...' : 'PDF'}
          </button>
          <button className="btn gold small" onClick={() => download('csv')} disabled={dlBusy || !ready || !total}>
            <Icon name="download" /> Excel (CSV)
          </button>
        </div>
      </div>

      <ErrorBox error={list.error || dlErr || people.error} onRetry={list.error ? list.retry : undefined} />

      <div className="summary-strip" style={{ marginTop: list.error || dlErr ? 14 : 0 }}>
        {ready && (
          <>
            <span className="chip"><b>{total}</b> records</span>
            {sums && <span className="chip green">Total <b>{taka(sums.all)}</b></span>}
            {tab === 'collected' && total > 0 && (
              <>
                <span className="chip">Monthly <b>{taka(sums.monthly)}</b></span>
                <span className="chip">Extra <b>{taka(sums.extra)}</b></span>
              </>
            )}
          </>
        )}
        {tab !== 'mine' && memberId && memberName && (
          <span className="chip" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Avatar user={(people.data || []).find((p) => p._id === memberId)} size={22} /> {memberName}
          </span>
        )}
      </div>

      <div className="card">
        {!ready ? (
          list.error ? <div className="empty">Could not load the records.</div> : <SkRows rows={6} />
        ) : (
          <>
            <div className={'table-wrap' + (showing ? ' is-loading' : '')}>
              <table>
                <thead>
                  <tr>
                    {HEADS[tab].map((h, i) => (
                      <th key={h} className={i === meta.amountIdx ? 'num' : ''}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.key}>
                      {r.cells.map((c, i) => (
                        <td key={i} className={i === meta.amountIdx ? 'num' : ''}>{c}</td>
                      ))}
                    </tr>
                  ))}
                  {!rows.length && (
                    <tr><td colSpan={HEADS[tab].length} className="empty">{meta.empty}</td></tr>
                  )}
                </tbody>
                {rows.length > 0 && sums && (
                  <tfoot>
                    <tr>
                      <td colSpan={HEADS[tab].length - 1}>Total (all {total} records)</td>
                      <td className="num">{taka(sums.all)}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
            {tab !== 'mine' && <Pager page={ready.page} pages={ready.pages} total={ready.total} limit={PAGE} onPage={setPage} busy={list.loading} />}
          </>
        )}
      </div>
    </>
  );
}