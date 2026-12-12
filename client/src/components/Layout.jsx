import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';
import { useTheme } from '../theme.jsx';
import api from '../api.js';
import Avatar from './Avatar.jsx';
import Brand from './Brand.jsx';
import Icon from './Icon.jsx';
import ThemeToggle from './ThemeToggle.jsx';
import { PageSkeleton } from './Feedback.jsx';

// On phones, tables turn into cards. Each cell needs its column heading as a label, so the <th>
// text is copied onto every <td>. New rows are picked up, but the work is batched into one pass
// per animation frame (the old version re-scanned every table on every single DOM change).
function useCardTables(ref) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    let frame = 0;
    const apply = () => {
      frame = 0;
      root.querySelectorAll('table').forEach((table) => {
        const heads = [...table.querySelectorAll('thead th')].map((th) => th.textContent.trim());
        table.querySelectorAll('tbody tr, tfoot tr').forEach((tr) => {
          let col = 0;
          [...tr.children].forEach((td) => {
            const label = td.colSpan > 1 ? '' : heads[col] || '';
            if (td.getAttribute('data-label') !== label) td.setAttribute('data-label', label);
            col += td.colSpan || 1;
          });
        });
      });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(apply);
    };
    schedule();
    const obs = new MutationObserver(schedule);
    obs.observe(root, { childList: true, subtree: true });
    return () => {
      obs.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [ref]);
}

export default function Layout() {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const mainRef = useRef(null);
  const [unread, setUnread] = useState(0);
  const [pending, setPending] = useState(0); // admin only: things waiting for their decision
  const [moreOpen, setMoreOpen] = useState(false);

  useCardTables(mainRef);

  useEffect(() => {
    setMoreOpen(false);
    window.scrollTo(0, 0);
  }, [location.pathname]);

  // Menu badges: ONE small request (it used to be three for admins), only while the tab is visible
  useEffect(() => {
    let alive = true;
    const load = async () => {
      if (document.visibilityState === 'hidden') return;
      try {
        const r = await api.get('/notifications/badges');
        if (alive) {
          setUnread(r.data.unread);
          setPending(r.data.pending);
        }
      } catch {
        /* ignore: the next check will try again */
      }
    };
    load();
    const t = setInterval(load, 45000);
    const onVisible = () => document.visibilityState === 'visible' && load();
    window.addEventListener('notifs-changed', load);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      clearInterval(t);
      window.removeEventListener('notifs-changed', load);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const isAdmin = user.role === 'admin';
  const links = [
    { to: '/', label: 'Home', icon: 'home' },
    { to: '/send', label: 'Send Sadaqah', short: 'Send', nav: 'Send', icon: 'heart' },
    { to: '/donate', label: 'Donate', icon: 'gift' },
    { to: '/history', label: 'History', icon: 'file' },
    ...(isAdmin
      ? [
          { to: '/approvals', label: 'Approvals', icon: 'check', badge: pending },
          { to: '/record', label: 'Record Sadaqah', short: 'Record', nav: 'Record', icon: 'plus' },
          { to: '/report', label: 'Monthly report', short: 'Report', nav: 'Report', icon: 'chart' },
          { to: '/manage', label: 'Members', icon: 'users' },
        ]
      : []),
    { to: '/profile', label: 'Profile', icon: 'user', mobileOnly: true },
  ];
  const bottomKeys = isAdmin ? ['/', '/approvals', '/record', '/report'] : ['/', '/send', '/donate', '/history'];
  const bottom = bottomKeys.map((k) => links.find((l) => l.to === k));
  const more = links.filter((l) => !bottomKeys.includes(l.to));

  const doLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <>
      <header className="header">
        <div className="header-inner">
          <Brand />

          <nav className="nav" aria-label="Main">
            {links.filter((l) => !l.mobileOnly).map((l) => (
              <NavLink key={l.to} to={l.to} end={l.to === '/'} className={({ isActive }) => (isActive ? 'active' : '')}>
                {l.nav || l.label}
                {l.badge > 0 && <span className="count">{l.badge}</span>}
              </NavLink>
            ))}
          </nav>

          <div className="header-right">
            <ThemeToggle />
            <Link to="/notifications" className="icon-btn" title="Notifications" aria-label="Notifications">
              <Icon name="bell" />
              {unread > 0 && <span className="badge">{unread}</span>}
            </Link>
            <Link to="/profile" className="hide-mobile" title="My profile" style={{ textDecoration: 'none' }}>
              <Avatar user={user} size={38} />
            </Link>
            <button className="btn plain small hide-mobile" onClick={doLogout}>Log out</button>
          </div>
        </div>
      </header>

      <main className="page" ref={mainRef}>
        <Suspense fallback={<PageSkeleton />}>
          <Outlet />
        </Suspense>
      </main>

      <nav className="bottom-nav" aria-label="Main">
        {bottom.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.to === '/'} className={({ isActive }) => (isActive ? 'active' : '')}>
            <span className="ico">
              <Icon name={l.icon} />
              {l.badge > 0 && <i className="count">{l.badge}</i>}
            </span>
            {l.short || l.label}
          </NavLink>
        ))}
        <button onClick={() => setMoreOpen(true)} aria-label="More">
          <span className="ico"><Icon name="menu" /></span>
          More
        </button>
      </nav>

      {moreOpen && (
        <>
          <div className="sheet-backdrop" onClick={() => setMoreOpen(false)} />
          <div className="sheet" role="dialog" aria-label="More">
            <div className="sheet-handle" />
            <div className="sheet-user">
              <Avatar user={user} size={46} />
              <div>
                <strong>{user.name}</strong>
                <div className="muted">{user.userId} · {user.role}</div>
              </div>
            </div>
            {more.map((l) => (
              <Link key={l.to} to={l.to} className="sheet-link">
                <span className="ico"><Icon name={l.icon} /></span>
                {l.label}
                {l.badge > 0 && <span className="count">{l.badge}</span>}
              </Link>
            ))}
            <Link to="/notifications" className="sheet-link">
              <span className="ico"><Icon name="bell" /></span>
              Notifications{unread > 0 ? ` (${unread})` : ''}
            </Link>
            <button className="sheet-link" onClick={toggle}>
              <span className="ico"><Icon name={theme === 'dark' ? 'sun' : 'moon'} /></span>
              {theme === 'dark' ? 'Light mode' : 'Dark mode'}
            </button>
            <button className="sheet-link danger" onClick={doLogout}>
              <span className="ico"><Icon name="logout" /></span>
              Log out
            </button>
          </div>
        </>
      )}
    </>
  );
}
