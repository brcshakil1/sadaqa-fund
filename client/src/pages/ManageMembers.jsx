import { useState } from 'react';
import api, { errMsg } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useAsync } from '../hooks.js';
import Avatar from '../components/Avatar.jsx';
import { ErrorBox, SkRows } from '../components/Feedback.jsx';
import { resizeImage, taka } from '../utils.js';

const empty = { userId: '', name: '', password: '', role: 'member', address: '', profession: '', photo: '', active: true, monthlyAmount: '' };

export default function ManageMembers() {
  const { user, setUser } = useAuth();
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState(null); // user _id or null (= creating)
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const list = useAsync(() => api.get('/users').then((r) => r.data), []);
  const users = list.data || [];

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const pickPhoto = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      setForm({ ...form, photo: await resizeImage(file) });
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  };

  const startEdit = (u) => {
    setEditing(u._id);
    setForm({ ...empty, ...u, password: '', monthlyAmount: u.monthlyAmount ? String(u.monthlyAmount) : '' });
    setMsg(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const reset = () => {
    setEditing(null);
    setForm(empty);
  };

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    try {
      const body = { ...form, monthlyAmount: form.monthlyAmount === '' ? 0 : Number(form.monthlyAmount) };
      if (editing) {
        if (!body.password) delete body.password;
        await api.put(`/users/${editing}`, body);
        setMsg({ type: 'ok', text: 'Account updated' });
      } else {
        await api.post('/users', body);
        setMsg({ type: 'ok', text: `Account created. Give "${form.userId}" and the password to ${form.name}.` });
      }
      if (editing === user._id) setUser((await api.get('/auth/me')).data); // keep my own details current
      reset();
      list.reload();
    } catch (e2) {
      setMsg({ type: 'error', text: errMsg(e2) });
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (u) => {
    const action = u.active ? 'disable' : 'enable';
    if (!window.confirm(`${action[0].toUpperCase() + action.slice(1)} ${u.name}'s account?`)) return;
    try {
      await api.put(`/users/${u._id}`, { active: !u.active });
      list.reload();
    } catch (e) {
      setMsg({ type: 'error', text: errMsg(e) });
    }
  };

  const needsAmount = form.role === 'member';

  return (
    <>
      <h1>Members</h1>
      <p className="muted">Create and manage accounts, and set each member's fixed monthly amount. Admins can also be added here.</p>

      <form className="card" onSubmit={submit}>
        <h2>{editing ? 'Edit account' : 'Add a new account'}</h2>
        <div className="photo-row">
          <Avatar user={form} size={64} />
          <input type="file" accept="image/*" onChange={pickPhoto} />
        </div>
        <div className="row two">
          <div>
            <label htmlFor="m-id">Login ID</label>
            <input id="m-id" value={form.userId} onChange={set('userId')} disabled={!!editing} autoCapitalize="none" required />
          </div>
          <div>
            <label htmlFor="m-pw">{editing ? 'New password (leave empty to keep)' : 'Password (min 6)'}</label>
            <input id="m-pw" type="text" value={form.password} onChange={set('password')} minLength={form.password ? 6 : undefined} required={!editing} />
          </div>
          <div>
            <label htmlFor="m-name">Full name</label>
            <input id="m-name" value={form.name} onChange={set('name')} required />
          </div>
          <div>
            <label htmlFor="m-role">Role</label>
            <select id="m-role" value={form.role} onChange={set('role')}>
              <option value="member">Member</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div>
            <label htmlFor="m-amt">Monthly amount (BDT){needsAmount ? '' : ' - optional'}</label>
            <div className="input-affix">
              <span>৳</span>
              <input
                id="m-amt"
                type="number"
                inputMode="decimal"
                min={needsAmount ? '1' : '0'}
                step="any"
                value={form.monthlyAmount}
                onChange={set('monthlyAmount')}
                placeholder="e.g. 300"
                required={needsAmount}
              />
            </div>
            <div className="note-text" style={{ marginTop: 4 }}>
              Used to work out who has paid, who still owes, and who gave extra each month. Members may always give more.
            </div>
          </div>
          <div>
            <label htmlFor="m-prof">Profession</label>
            <input id="m-prof" value={form.profession} onChange={set('profession')} />
          </div>
        </div>
        <label htmlFor="m-addr">Address</label>
        <input id="m-addr" value={form.address} onChange={set('address')} />
        {msg && <div className={'alert ' + msg.type}>{msg.text}</div>}
        <div className="actions">
          <button className="btn" disabled={busy}>{editing ? 'Save changes' : 'Create account'}</button>
          {editing && <button type="button" className="btn plain" onClick={reset}>Cancel</button>}
        </div>
      </form>

      <div className="card">
        <ErrorBox error={list.error} onRetry={list.retry} />
        {!list.data && !list.error ? (
          <SkRows rows={5} />
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Person</th><th>ID</th><th>Role</th><th className="num">Monthly amount</th><th>Address</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u._id}>
                    <td>
                      <div className="person">
                        <Avatar user={u} size={34} />
                        <div>
                          <div>{u.name}</div>
                          <div className="muted">{u.profession}</div>
                        </div>
                      </div>
                    </td>
                    <td>{u.userId}</td>
                    <td><span className={'pill ' + u.role}>{u.role}</span></td>
                    <td className="num">{u.monthlyAmount > 0 ? taka(u.monthlyAmount) : <span className="pill partial">Not set</span>}</td>
                    <td>{u.address || '-'}</td>
                    <td><span className={'pill ' + (u.active ? 'paid' : 'unpaid')}>{u.active ? 'Active' : 'Disabled'}</span></td>
                    <td>
                      <div className="row-actions">
                        <button className="btn small ghost" onClick={() => startEdit(u)}>Edit</button>
                        {u._id !== user._id && (
                          <button className="btn small plain" onClick={() => toggleActive(u)}>{u.active ? 'Disable' : 'Enable'}</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
