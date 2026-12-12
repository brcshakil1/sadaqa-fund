import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useAsync } from '../hooks.js';
import { ErrorBox, SkRows } from '../components/Feedback.jsx';
import { dateLabel } from '../utils.js';

const PAGE = 5; // show 5 at first, then 5 more each time "See more" is clicked

export default function Notifications() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [shown, setShown] = useState(PAGE); // how many notifications are visible
  const { data, error, retry, reload } = useAsync(() => api.get('/notifications').then((r) => r.data), []);
  const items = data || [];

  const open = async (n) => {
    if (!n.read) {
      await api.patch(`/notifications/${n._id}/read`).catch(() => {});
      window.dispatchEvent(new Event('notifs-changed'));
    }
    // Members have no approvals page
    if (n.link === '/approvals' && user.role !== 'admin') return reload();
    if (n.link) navigate(n.link);
    else reload();
  };

  const readAll = async () => {
    await api.patch('/notifications/read-all').catch(() => {});
    window.dispatchEvent(new Event('notifs-changed'));
    reload();
  };

  return (
    <>
      <div className="toolbar">
        <h1>Notifications</h1>
        {items.some((n) => !n.read) && <button className="btn small ghost" onClick={readAll}>Mark all as read</button>}
      </div>
      <ErrorBox error={error} onRetry={retry} />
      <div className="card" style={{ padding: data ? 0 : 20, overflow: 'hidden', marginTop: error ? 14 : 0 }}>
        {!data && !error && <SkRows rows={4} />}
        {items.slice(0, shown).map((n) => (
          <div key={n._id} className={'notif' + (n.read ? '' : ' unread')} onClick={() => open(n)}>
            {n.message}
            <small>{dateLabel(n.createdAt)}</small>
          </div>
        ))}
        {data && !items.length && <div className="empty">No notifications</div>}
      </div>
      {items.length > PAGE && (
        <div className="more-row">
          <span className="note-text">Showing {Math.min(shown, items.length)} of {items.length}</span>
          {shown < items.length && (
            <button className="btn ghost" onClick={() => setShown((s) => s + PAGE)}>
              See more
            </button>
          )}
        </div>
      )}
    </>
  );
}
