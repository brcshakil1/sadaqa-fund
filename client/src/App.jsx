import { lazy } from 'react';
import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';
import Layout from './components/Layout.jsx';
import { ErrorBox, PageSkeleton } from './components/Feedback.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';

// Pages other than Home and Login are loaded only when opened, so the first screen arrives sooner
const SubmitSadaqah = lazy(() => import('./pages/SubmitSadaqah.jsx'));
const Donate = lazy(() => import('./pages/Donate.jsx'));
const History = lazy(() => import('./pages/History.jsx'));
const Profile = lazy(() => import('./pages/Profile.jsx'));
const Notifications = lazy(() => import('./pages/Notifications.jsx'));
const Approvals = lazy(() => import('./pages/Approvals.jsx'));
const ManageMembers = lazy(() => import('./pages/ManageMembers.jsx'));
const RecordSadaqah = lazy(() => import('./pages/RecordSadaqah.jsx'));
const MonthlyReport = lazy(() => import('./pages/MonthlyReport.jsx'));

// Logged-in area. ONE Layout stays mounted while you move between pages (header, menu badges and
// polling are not rebuilt on every click).
function Protected() {
  const { user, loading, authError, retryAuth } = useAuth();
  if (loading) return <div className="page"><PageSkeleton /></div>;
  if (!user && authError) {
    return (
      <div className="page">
        <ErrorBox error={authError} onRetry={retryAuth} />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <Layout />;
}

// Server-side checks are the real protection; this just keeps members off admin-only screens
function AdminOnly() {
  const { user } = useAuth();
  return user.role === 'admin' ? <Outlet /> : <Navigate to="/" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Protected />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/send" element={<SubmitSadaqah />} />
        <Route path="/donate" element={<Donate />} />
        <Route path="/history" element={<History />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route element={<AdminOnly />}>
          <Route path="/approvals" element={<Approvals />} />
          <Route path="/record" element={<RecordSadaqah />} />
          <Route path="/report" element={<MonthlyReport />} />
          <Route path="/manage" element={<ManageMembers />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
