import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api, { errMsg, getCached } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useAsync } from '../hooks.js';
import Icon from '../components/Icon.jsx';
import MonthPicker from '../components/MonthPicker.jsx';
import Pager from '../components/Pager.jsx';
import { ErrorBox, SkRows } from '../components/Feedback.jsx';
import { STATUS_CLASS, STATUS_LABEL, currentMonth, dateLabel, monthLabel, taka } from '../utils.js';

const PAGE = 10;

// Edit one record an admin entered earlier
function EditModal({ record, onClose, onSaved }) {
  const [f, setF] = useState({ amount: String(record.amount), month: record.month, type: record.type, note: record.note || '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await api.put(`/payments/admin/${record._id}`, f);
      onSaved('Record updated');
    } catch (e2) {
      setErr(errMsg(e2));
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal" onSubmit={save} role="dialog" aria-label="Edit record">
        <h2>Edit record</h2>
        <p className="muted">{record.member ? record.member.name : ''}</p>
        <label htmlFor="e-amt">Amount (৳)</label>
        <input id="e-amt" type="number" inputMode="decimal" min="1" step="any" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} required autoFocus />
        <label>Month</label>
        <MonthPicker value={f.month} onChange={(v) => setF({ ...f, month: v })} />
        <label>Type</label>
        <div className="radio-row">
          <label><input type="radio" name="e-type" checked={f.type === 'monthly'} onChange={() => setF({ ...f, type: 'monthly' })} /> Monthly</label>
          <label><input type="radio" name="e-type" checked={f.type === 'extra'} onChange={() => setF({ ...f, type: 'extra' })} /> Extra</label>
        </div>
        <label htmlFor="e-note">Note</label>
        <textarea id="e-note" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        {err && <div className="alert error">{err}</div>}
        <div className="actions">
          <button className="btn" disabled={busy}>{busy ? 'Saving...' : 'Save changes'}</button>
          <button type="button" className="btn plain" onClick={onClose}>Close</button>
        </div>
      </form>
    </div>
  );
}

export default function RecordSadaqah() {
  const { user } = useAuth();
  const [params] = useSearchParams(); // the Monthly report links here with ?member=&month=
  const [form, setForm] = useState({
    member: params.get('member') || '',
    month: /^\d{4}-\d{2}$/.test(params.get('month') || '') ? params.get('month') : currentMonth(),
    type: 'monthly',
    amount: '',
    note: '',
  });
  const [touched, setTouched] = useState(false); // has the admin typed their own amount?
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);

  const members = useAsync(
    () => getCached('/users').then((list) => list.filter((u) => u.active && u._id !== user._id)),
    []
  );
  // This month's picture for every member (also used for the hint under the member field)
  const report = useAsync(() => getCached('/stats/monthly-report', { month: form.month }), [form.month]);
  const recent = useAsync(() => getCached('/payments', { source: 'admin', page, limit: PAGE }), [page]);

  const row = report.data && form.member ? report.data.rows.find((r) => r._id === form.member) : null;

  // Suggest the amount still due (or the full monthly amount) until the admin types their own
  useEffect(() => {
    if (touched || !row) return;
    const suggest = row.shortfall > 0 ? row.shortfall : row.expected;
    setForm((f) => ({ ...f, amount: suggest > 0 ? String(suggest) : '' }));
  }, [row, touched]);

  const pick = (k) => (e) => {
    setForm({ ...form, [k]: e.target.value });
    if (k === 'member') setTouched(false);
  };

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    try {
      await api.post('/payments/admin', form);
      const who = (members.data || []).find((m) => m._id === form.member);
      setMsg({ type: 'ok', text: `Recorded ${taka(form.amount)} for ${who ? who.name : 'the member'} (${monthLabel(form.month)}). They have been notified.` });
      setForm({ ...form, amount: '', note: '' });
      setTouched(false);
      setPage(1);
      report.reload();
      recent.reload();
    } catch (e2) {
      setMsg({ type: 'error', text: errMsg(e2) });
    } finally {
      setBusy(false);
    }
  };

  const voidRecord = async (r) => {
    if (!window.confirm(`Cancel the ${taka(r.amount)} recorded for ${r.member ? r.member.name : 'this member'}? It will no longer count in the fund.`)) return;
    const note = window.prompt('Reason (optional):');
    if (note === null) return;
    try {
      await api.patch(`/payments/admin/${r._id}/void`, { note });
      setMsg({ type: 'ok', text: 'Record cancelled' });
      report.reload();
      recent.reload();
    } catch (e) {
      setMsg({ type: 'error', text: errMsg(e) });
    }
  };

  const items = recent.data ? recent.data.items : [];

  return (
    <>
      <h1>Record Sadaqah for a member</h1>
      <p className="muted">
        Use this when a member gave you their Sadaqah and you are entering it for them. It is confirmed immediately and marked as entered by you.
        Your own Sadaqah goes through <Link to="/send">Send Sadaqah</Link> so the other admin confirms it.
      </p>

      <form className="card" onSubmit={submit}>
        <div className="row two">
          <div>
            <label htmlFor="r-member">Member</label>
            <select id="r-member" value={form.member} onChange={pick('member')} required>
              <option value="">Choose a member...</option>
              {(members.data || []).map((m) => (
                <option key={m._id} value={m._id}>{m.name} ({m.userId}){m.role === 'admin' ? ' - admin' : ''}</option>
              ))}
            </select>
          </div>
          <div>
            <label>For which month</label>
            <MonthPicker value={form.month} onChange={(v) => { setForm({ ...form, month: v }); setTouched(false); }} />
          </div>
        </div>

        {row && (
          <div className="hint">
            <b>{monthLabel(form.month)}</b>:{' '}
            {row.expected > 0 ? <>monthly amount <b>{taka(row.expected)}</b>, </> : <>no monthly amount set yet, </>}
            given so far <b>{taka(row.donated)}</b>
            {row.shortfall > 0 && <> - still due <b>{taka(row.shortfall)}</b></>}
            {row.extra > 0 && <> - extra <b>{taka(row.extra)}</b></>}
            {row.pending > 0 && <> - plus {taka(row.pending)} waiting for confirmation</>}
            {' '}<span className={'pill ' + STATUS_CLASS[row.status]}>{STATUS_LABEL[row.status]}</span>
            {(row.status === 'paid' || row.status === 'extra') && <div className="note-text">Already complete. Choose "Extra" for an additional gift.</div>}
          </div>
        )}
        <ErrorBox error={members.error} onRetry={members.retry} />

        <div className="row two">
          <div>
            <label htmlFor="r-amt">Amount (৳)</label>
            <input
              id="r-amt"
              type="number"
              inputMode="decimal"
              min="1"
              step="any"
              value={form.amount}
              onChange={(e) => { setForm({ ...form, amount: e.target.value }); setTouched(true); }}
              required
            />
          </div>
          <div>
            <label>Type</label>
            <div className="radio-row">
              <label><input type="radio" name="r-type" checked={form.type === 'monthly'} onChange={() => setForm({ ...form, type: 'monthly' })} /> Monthly</label>
              <label><input type="radio" name="r-type" checked={form.type === 'extra'} onChange={() => setForm({ ...form, type: 'extra' })} /> Extra</label>
            </div>
          </div>
        </div>

        <label htmlFor="r-note">Note (optional)</label>
        <textarea id="r-note" value={form.note} onChange={pick('note')} placeholder="e.g. received in cash, bKash reference..." />

        {msg && <div className={'alert ' + msg.type}>{msg.text}</div>}
        <div className="actions">
          <button className="btn" disabled={busy || !form.member}><Icon name="plus" /> {busy ? 'Saving...' : 'Record Sadaqah'}</button>
        </div>
      </form>

      <div className="card">
        <div className="card-title"><h2>Recorded by admins</h2></div>
        <ErrorBox error={recent.error} onRetry={recent.retry} />
        {!recent.data && !recent.error ? (
          <SkRows rows={4} />
        ) : (
          <>
            <div className={'table-wrap' + (recent.loading ? ' is-loading' : '')}>
              <table>
                <thead>
                  <tr><th>Date</th><th>Member</th><th>Month</th><th>Type</th><th className="num">Amount</th><th>Entered by</th><th>Note</th><th></th></tr>
                </thead>
                <tbody>
                  {items.map((r) => (
                    <tr key={r._id}>
                      <td>{dateLabel(r.createdAt)}</td>
                      <td>{r.member ? r.member.name : '-'}</td>
                      <td>{monthLabel(r.month)}</td>
                      <td><span className={'pill ' + r.type}>{r.type === 'monthly' ? 'Monthly' : 'Extra'}</span></td>
                      <td className="num"><strong>{taka(r.amount)}</strong></td>
                      <td>
                        <span className="pill admin">Admin</span>
                        <div className="note-text">{r.addedBy ? r.addedBy.name : '-'}</div>
                      </td>
                      <td>{r.note || '-'}</td>
                      <td>
                        <div className="row-actions">
                          <button className="btn small ghost" onClick={() => setEditing(r)}><Icon name="edit" /> Edit</button>
                          <button className="btn small danger ghost" onClick={() => voidRecord(r)}>Cancel</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!items.length && <tr><td colSpan="8" className="empty">Nothing recorded by an admin yet</td></tr>}
                </tbody>
              </table>
            </div>
            <Pager page={recent.data.page} pages={recent.data.pages} total={recent.data.total} limit={PAGE} onPage={setPage} busy={recent.loading} />
          </>
        )}
      </div>

      {editing && (
        <EditModal
          record={editing}
          onClose={() => setEditing(null)}
          onSaved={(text) => {
            setEditing(null);
            setMsg({ type: 'ok', text });
            report.reload();
            recent.reload();
          }}
        />
      )}
    </>
  );
}
