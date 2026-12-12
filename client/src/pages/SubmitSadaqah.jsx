import { useState } from 'react';
import api, { errMsg, getCached } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useAsync } from '../hooks.js';
import MonthPicker from '../components/MonthPicker.jsx';
import { ErrorBox, SkRows } from '../components/Feedback.jsx';
import { currentMonth, dateLabel, monthLabel, taka } from '../utils.js';

export default function SubmitSadaqah() {
  const { user } = useAuth();
  const target = user.monthlyAmount || 0;
  const blank = { amount: target > 0 ? String(target) : '', month: currentMonth(), toAdmin: '', type: 'monthly', note: '' };
  const [form, setForm] = useState(blank);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const admins = useAsync(
    () => getCached('/users').then((list) => list.filter((u) => u.role === 'admin' && u.active && u._id !== user._id)),
    []
  );
  const mine = useAsync(() => getCached('/payments/mine'), []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    try {
      // No member id is sent: the server always uses the logged-in account
      await api.post('/payments', form);
      setMsg({ type: 'ok', text: 'Sent! The admin has been notified and will confirm once they receive it.' });
      setForm({ ...form, amount: blank.amount, note: '' });
      mine.reload();
    } catch (e2) {
      setMsg({ type: 'error', text: errMsg(e2) });
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (id) => {
    if (!window.confirm('Cancel this submission?')) return;
    try {
      await api.delete(`/payments/${id}`);
      mine.reload();
    } catch (e) {
      setMsg({ type: 'error', text: errMsg(e) });
    }
  };

  return (
    <>
      <h1>Send Sadaqah</h1>
      <p className="muted">Tell the fund about the Sadaqah you sent.</p>
      <ol className="steps">
        <li><b>Send the money</b><span>Give or transfer it to one of the admins.</span></li>
        <li><b>Fill in this form</b><span>Amount, month, and which admin received it.</span></li>
        <li><b>The admin confirms</b><span>Once confirmed, it is added to the fund.</span></li>
      </ol>

      <form className="card" onSubmit={submit}>
        {target > 0 && (
          <div className="hint" style={{ marginTop: 0, marginBottom: 6 }}>
            Your monthly amount is <b>{taka(target)}</b>. You are welcome to give more - anything above it is recorded as extra.
          </div>
        )}
        <div className="row two">
          <div>
            <label htmlFor="amt">Amount (৳)</label>
            <input id="amt" type="number" inputMode="decimal" min="1" step="any" value={form.amount} onChange={set('amount')} required />
          </div>
          <div>
            <label>For which month</label>
            <MonthPicker value={form.month} onChange={(v) => setForm({ ...form, month: v })} />
          </div>
        </div>

        <label htmlFor="adm">Sent to which admin</label>
        <select id="adm" value={form.toAdmin} onChange={set('toAdmin')} required>
          <option value="">Choose an admin...</option>
          {(admins.data || []).map((a) => (
            <option key={a._id} value={a._id}>{a.name} ({a.userId})</option>
          ))}
        </select>
        <ErrorBox error={admins.error} onRetry={admins.retry} />

        <label>What is it for</label>
        <div className="radio-row">
          <label>
            <input type="radio" name="type" checked={form.type === 'monthly'} onChange={() => setForm({ ...form, type: 'monthly' })} />
            Monthly Sadaqah
          </label>
          <label>
            <input type="radio" name="type" checked={form.type === 'extra'} onChange={() => setForm({ ...form, type: 'extra' })} />
            Extra / other donation
          </label>
        </div>

        <label htmlFor="note">Note (optional)</label>
        <textarea id="note" value={form.note} onChange={set('note')} placeholder="e.g. sent by bKash, reason for extra..." />

        {msg && <div className={'alert ' + msg.type}>{msg.text}</div>}
        <div className="actions">
          <button className="btn" disabled={busy}>{busy ? 'Sending...' : 'Submit'}</button>
        </div>
      </form>

      <div className="card">
        <h2>My submissions</h2>
        <ErrorBox error={mine.error} onRetry={mine.retry} />
        {!mine.data && !mine.error ? (
          <SkRows rows={3} />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Date</th><th>Month</th><th>Type</th><th>To</th><th className="num">Amount</th><th>Status</th><th></th></tr>
              </thead>
              <tbody>
                {(mine.data || []).map((p) => (
                  <tr key={p._id}>
                    <td>{dateLabel(p.createdAt)}</td>
                    <td>{monthLabel(p.month)}</td>
                    <td>{p.type === 'monthly' ? 'Monthly' : 'Extra'}</td>
                    <td>
                      {p.toAdmin ? p.toAdmin.name : '-'}
                      {p.source === 'admin' && <div className="note-text">Recorded by admin</div>}
                    </td>
                    <td className="num">{taka(p.amount)}</td>
                    <td>
                      <span className={'pill ' + p.status}>{p.status}</span>
                      {p.reviewNote && <div className="note-text">{p.reviewNote}</div>}
                    </td>
                    <td>
                      {p.status === 'pending' && (
                        <button type="button" className="btn small plain" onClick={() => cancel(p._id)}>Cancel</button>
                      )}
                    </td>
                  </tr>
                ))}
                {mine.data && !mine.data.length && <tr><td colSpan="7" className="empty">Nothing submitted yet</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
