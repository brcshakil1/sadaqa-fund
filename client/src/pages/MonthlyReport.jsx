import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getCached } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useAsync } from '../hooks.js';
import Icon from '../components/Icon.jsx';
import MonthPicker from '../components/MonthPicker.jsx';
import { ErrorBox, Sk, SkRows } from '../components/Feedback.jsx';
import { STATUS_CLASS, STATUS_LABEL, currentMonth, downloadCSV, monthLabel, taka } from '../utils.js';

const FILTERS = [
  ['all', 'All members'],
  ['donated', 'Donated'],
  ['missing', 'Not donated'],
];

export default function MonthlyReport() {
  const { user } = useAuth();
  const [month, setMonth] = useState(currentMonth());
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [err, setErr] = useState('');

  // One request per month. Searching and the donated / not donated tabs filter the rows already
  // loaded, so they are instant. The summary always counts everyone, whatever is searched.
  const { data, loading, error, retry } = useAsync(() => getCached('/stats/monthly-report', { month }), [month]);

  const s = data ? data.summary : null;
  const needle = q.trim().toLowerCase();
  const rows = (data ? data.rows : []).filter((r) => {
    if (needle && !(r.name.toLowerCase().includes(needle) || r.userId.toLowerCase().includes(needle))) return false;
    if (filter === 'donated') return r.donated > 0;
    if (filter === 'missing') return r.donated <= 0 && r.active;
    return true;
  });

  const fileBase = `sadaqah-monthly-report-${month}${filter !== 'all' ? '-' + filter : ''}`;
  const head = ['Member', 'Monthly amount', 'Donated', 'Extra', 'Still due', 'Status'];
  const asText = (r) => STATUS_LABEL[r.status] + (r.active ? '' : ' (disabled)');

  const csv = () =>
    downloadCSV(
      `${fileBase}.csv`,
      head,
      rows.map((r) => [r.name, r.expected, r.donated, r.extra, r.shortfall, asText(r)])
    );

  const pdf = async () => {
    setErr('');
    try {
      // The PDF library is large, so it is only downloaded the first time someone asks for a PDF
      const { downloadPdf, tk } = await import('../pdf.js');
      await downloadPdf({
        title: `Monthly report - ${monthLabel(month)}`,
        filters: [
          ['Month', monthLabel(month)],
          ['Showing', FILTERS.find((f) => f[0] === filter)[1]],
          ...(needle ? [['Search', q.trim()]] : []),
        ],
        summary: [
          { label: 'Total members', value: String(s.totalMembers) },
          { label: 'Donated', value: String(s.donatedCount) },
          { label: 'Not donated', value: String(s.notDonatedCount) },
          { label: 'Total collected', value: tk(s.totalCollected), accent: true },
        ],
        head,
        body: rows.map((r) => [r.name, r.expected > 0 ? tk(r.expected) : '-', tk(r.donated), r.extra > 0 ? tk(r.extra) : '-', r.shortfall > 0 ? tk(r.shortfall) : '-', asText(r)]),
        numCols: [1, 2, 3, 4],
        total: null,
        footerTotals: [
          ['Expected', tk(s.totalExpected)],
          ['Extra', tk(s.totalExtra)],
          ['Still due', tk(s.totalShortfall)],
        ],
        orientation: 'portrait',
        filename: `${fileBase}.pdf`,
      });
    } catch (e) {
      setErr('Could not create the PDF: ' + e.message);
    }
  };

  return (
    <>
      <div className="page-head">
        <h1>Monthly report</h1>
        <p className="muted">See who has donated in a month and who has not, and how each member compares with their monthly amount.</p>
      </div>

      <div className="card">
        <div className="filters">
          <div>
            <label>Month and year</label>
            <MonthPicker value={month} onChange={(v) => v && setMonth(v)} label="Month" />
          </div>
          <div>
            <label htmlFor="rq">Search a member</label>
            <div className="search">
              <Icon name="search" />
              <input id="rq" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or ID" />
            </div>
          </div>
        </div>
        <div className="filter-actions">
          <div className="seg" role="tablist" aria-label="Show">
            {FILTERS.map(([k, label]) => (
              <button key={k} type="button" className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{label}</button>
            ))}
          </div>
          <span className="spacer" />
          <button className="btn small" onClick={pdf} disabled={!data || !rows.length}><Icon name="download" /> PDF</button>
          <button className="btn small gold" onClick={csv} disabled={!data || !rows.length}><Icon name="download" /> Excel (CSV)</button>
        </div>
      </div>

      <ErrorBox error={error || err} onRetry={error ? retry : undefined} />

      {!s ? (
        !error && (
          <div aria-busy="true">
            <div className="kpis"><Sk className="sk-card" /><Sk className="sk-card" /><Sk className="sk-card" /><Sk className="sk-card" /></div>
            <div className="card"><SkRows rows={6} /></div>
          </div>
        )
      ) : (
        <div className={loading ? 'is-loading' : ''} style={{ marginTop: error || err ? 14 : 0 }}>
          <div className="kpis">
            <div className="stat"><div className="label">Total members</div><div className="value">{s.totalMembers}</div></div>
            <div className="stat green"><div className="label">Donated in {monthLabel(month)}</div><div className="value">{s.donatedCount}</div></div>
            <div className="stat red"><div className="label">Not donated</div><div className="value">{s.notDonatedCount}</div></div>
            <div className="stat gold"><div className="label">Total collected</div><div className="value">{taka(s.totalCollected)}</div></div>
          </div>
          <div className="kpis sub">
            <div className="stat"><div className="label">Expected (monthly amounts)</div><div className="value">{taka(s.totalExpected)}</div></div>
            <div className="stat"><div className="label">Extra given</div><div className="value">{taka(s.totalExtra)}</div></div>
            <div className="stat"><div className="label">Still due</div><div className="value">{taka(s.totalShortfall)}</div></div>
            <div className="stat"><div className="label">Waiting for confirmation</div><div className="value">{taka(s.pendingAmount)}</div></div>
          </div>

          <div className="card">
            <div className="card-title">
              <div>
                <h2>{monthLabel(month)}</h2>
                <div className="muted">{rows.length} of {data.rows.length} members shown</div>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Member</th>
                    <th className="num">Monthly amount</th>
                    <th className="num">Donated</th>
                    <th className="num">Extra</th>
                    <th className="num">Still due</th>
                    <th>Status</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const pct = r.expected > 0 ? Math.min(100, Math.round((r.donated / r.expected) * 100)) : 0;
                    return (
                      <tr key={r._id}>
                        <td>
                          <div>{r.name}{!r.active && <span className="note-text"> (disabled)</span>}</div>
                          <div className="muted">{r.role === 'admin' ? 'Admin' : r.profession || r.userId}</div>
                        </td>
                        <td className="num">{r.expected > 0 ? taka(r.expected) : <span className="note-text">Not set</span>}</td>
                        <td className="num">
                          {taka(r.donated)}
                          {r.expected > 0 && r.donated > 0 && (
                            <div className={'progress' + (r.status === 'partial' ? ' partial' : '')}><i style={{ width: pct + '%' }} /></div>
                          )}
                          {r.pending > 0 && <div className="note-text">+{taka(r.pending)} pending</div>}
                        </td>
                        <td className="num">{r.extra > 0 ? taka(r.extra) : '-'}</td>
                        <td className="num">{r.shortfall > 0 ? taka(r.shortfall) : '-'}</td>
                        <td><span className={'pill ' + STATUS_CLASS[r.status]}>{STATUS_LABEL[r.status]}</span></td>
                        <td>
                          {r.active && r._id !== user._id && (
                            <Link className="btn small ghost" to={`/record?member=${r._id}&month=${month}`}>
                              <Icon name="plus" /> Record
                            </Link>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {!rows.length && <tr><td colSpan="7" className="empty">{data.rows.length ? 'No member matches these filters' : 'No members yet'}</td></tr>}
                </tbody>
                {rows.length > 0 && (
                  <tfoot>
                    <tr>
                      <td>Total ({rows.length})</td>
                      <td className="num">{taka(rows.reduce((a, r) => a + r.expected, 0))}</td>
                      <td className="num">{taka(rows.reduce((a, r) => a + r.donated, 0))}</td>
                      <td className="num">{taka(rows.reduce((a, r) => a + r.extra, 0))}</td>
                      <td className="num">{taka(rows.reduce((a, r) => a + r.shortfall, 0))}</td>
                      <td colSpan="2"></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
