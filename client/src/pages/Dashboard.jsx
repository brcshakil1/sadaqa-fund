import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getCached } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useAsync } from '../hooks.js';
import Avatar from '../components/Avatar.jsx';
import Icon from '../components/Icon.jsx';
import MonthPicker from '../components/MonthPicker.jsx';
import { DashboardSkeleton, ErrorBox } from '../components/Feedback.jsx';
import { STATUS_CLASS, STATUS_LABEL, currentMonth, monthLabel, taka } from '../utils.js';

const COMPLETE = ['paid', 'extra', 'no-target'];

function StatusCell({ m }) {
  return (
    <>
      <span className={'pill ' + STATUS_CLASS[m.status]}>{STATUS_LABEL[m.status]}</span>
      {m.status === 'partial' && <div className="note-text">{taka(m.shortfall)} left</div>}
    </>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [month, setMonth] = useState(currentMonth());

  // Summary + member table come from ONE request, refetched only when the month changes
  const { data, loading, error, retry } = useAsync(() => getCached('/stats/dashboard', { month }), [month]);

  if (!data) {
    return error ? <ErrorBox error={error} onRetry={retry} /> : <DashboardSkeleton />;
  }

  const { summary: sum, members } = data;
  const me = members.find((m) => m._id === user._id);
  const isAdmin = user.role === 'admin';
  const completeCount = members.filter((m) => COMPLETE.includes(m.status)).length;
  const sumOf = (k) => members.reduce((s, m) => s + m[k], 0);

  return (
    <div className={loading ? 'is-loading' : ''}>
      <ErrorBox error={error} onRetry={retry} />

      <section className="hero" style={error ? { marginTop: 14 } : undefined}>
        <div className="hero-top">
          <div>
            <small>Assalamu alaikum,</small>
            <h1>{user.name}</h1>
          </div>
          <MonthPicker value={month} onChange={(v) => v && setMonth(v)} label="Choose month" />
        </div>

        <div className="balance-label">Fund balance now</div>
        <div className="balance">{taka(sum.balance)}</div>

        <div className="hero-stats">
          <div className="hero-stat"><div className="l">Total collected</div><div className="v">{taka(sum.collected)}</div></div>
          <div className="hero-stat"><div className="l">Total donated</div><div className="v">{taka(sum.donated)}</div></div>
          <div className="hero-stat"><div className="l">Collected in {monthLabel(month)}</div><div className="v">{taka(sum.monthCollected)}</div></div>
          <div className="hero-stat"><div className="l">Donated in {monthLabel(month)}</div><div className="v">{taka(sum.monthDonated)}</div></div>
        </div>
      </section>

      <div className="quick">
        <Link to="/send"><span className="q-ico"><Icon name="heart" /></span><div><strong>Send Sadaqah</strong><span className="s">Tell an admin you sent it</span></div></Link>
        <Link to="/donate"><span className="q-ico"><Icon name="gift" /></span><div><strong>Donate</strong><span className="s">Help someone in need</span></div></Link>
        <Link to="/history"><span className="q-ico"><Icon name="file" /></span><div><strong>History</strong><span className="s">See & download records</span></div></Link>
        {isAdmin ? (
          <>
            <Link to="/approvals"><span className="q-ico"><Icon name="check" /></span><div><strong>Approvals</strong><span className="s">Confirm pending items</span></div></Link>
            <Link to="/record"><span className="q-ico"><Icon name="plus" /></span><div><strong>Record Sadaqah</strong><span className="s">Add for a member</span></div></Link>
            <Link to="/report"><span className="q-ico"><Icon name="chart" /></span><div><strong>Monthly report</strong><span className="s">Who has not donated</span></div></Link>
          </>
        ) : (
          <Link to="/profile"><span className="q-ico"><Icon name="user" /></span><div><strong>My profile</strong><span className="s">Photo and password</span></div></Link>
        )}
      </div>

      {me && (
        <div className="grid">
          <div className="stat gold">
            <div className="label">Your total Sadaqah</div>
            <div className="value">{taka(me.total)}</div>
          </div>
          <div className="stat">
            <div className="label">You gave in {monthLabel(month)}</div>
            <div className="value">{taka(me.donated)}</div>
            {me.extra > 0 && <div className="note-text">includes {taka(me.extra)} extra</div>}
          </div>
          <div className="stat">
            <div className="label">Your monthly amount</div>
            <div className="value">{me.expected > 0 ? taka(me.expected) : 'Not set'}</div>
            {me.expected > 0 && me.status === 'partial' && <div className="note-text">{taka(me.shortfall)} still to give</div>}
          </div>
          <div className="stat">
            <div className="label">Your status in {monthLabel(month)}</div>
            <div className="value" style={{ fontSize: '1.1rem', paddingTop: 6 }}>
              <span className={'pill ' + STATUS_CLASS[me.status]}>{STATUS_LABEL[me.status]}</span>
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-title">
          <div>
            <h2>Members in {monthLabel(month)}</h2>
            <div className="muted">{completeCount} of {members.length} have completed their monthly Sadaqah</div>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Member</th>
                <th className="num">Monthly amount</th>
                <th>Status</th>
                <th className="num">This month</th>
                <th className="num">Extra this month</th>
                <th className="num">Monthly total</th>
                <th className="num">Extra total</th>
                <th className="num">All time</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m._id} className={m._id === user._id ? 'me' : ''}>
                  <td>
                    <div className="person">
                      <Avatar user={m} size={36} />
                      <div>
                        <div>{m.name}{m._id === user._id && ' (you)'}</div>
                        <div className="muted">{m.role === 'admin' ? 'Admin' : m.profession || m.userId}</div>
                      </div>
                    </div>
                  </td>
                  <td className="num">{m.expected > 0 ? taka(m.expected) : '-'}</td>
                  <td><StatusCell m={m} /></td>
                  <td className="num">{taka(m.donated)}</td>
                  <td className="num">{m.extra > 0 ? taka(m.extra) : '-'}</td>
                  <td className="num">{taka(m.monthlyTotal)}</td>
                  <td className="num">{taka(m.extraTotal)}</td>
                  <td className="num"><strong>{taka(m.total)}</strong></td>
                </tr>
              ))}
              {!members.length && <tr><td colSpan="8" className="empty">No members yet</td></tr>}
            </tbody>
            {members.length > 0 && (
              <tfoot>
                <tr>
                  <td colSpan="3">Total</td>
                  <td className="num">{taka(sumOf('donated'))}</td>
                  <td className="num">{taka(sumOf('extra'))}</td>
                  <td className="num">{taka(sumOf('monthlyTotal'))}</td>
                  <td className="num">{taka(sumOf('extraTotal'))}</td>
                  <td className="num">{taka(sumOf('total'))}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {sum.monthly.length > 0 && (
        <div className="card">
          <div className="card-title"><h2>Month by month</h2></div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Month</th><th className="num">Collected</th><th className="num">Donated</th><th className="num">Net</th></tr>
              </thead>
              <tbody>
                {sum.monthly.map((r) => (
                  <tr key={r.month}>
                    <td>{monthLabel(r.month)}</td>
                    <td className="num">{taka(r.collected)}</td>
                    <td className="num">{taka(r.donated)}</td>
                    <td className="num">{taka(r.collected - r.donated)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
