import { useState } from 'react';
import Navbar from '../../components/ui/Navbar';
import AdminSidebar, { type AdminNavItem } from '../../components/admin/AdminSidebar';
import { useAdmin } from '../../context/AdminContext';
import AdminLivePage from './AdminLivePage';
import AdminAccountsPage from './AdminAccountsPage';
import AdminSessionPage from './AdminSessionPage';
import AdminKeysPage from './AdminKeysPage';
import AdminSignalPyramidPage from './AdminSignalPyramidPage';
import AdminDayReportPage from './AdminDayReportPage';
import AdminAuditPage from './AdminAuditPage';
import AdminFleetPage from './AdminFleetPage';
import SettingsPage from '../SettingsPage';
import { ErrorBoundary } from '../../components/ui/ErrorBoundary';
import { LoadError } from '../../components/admin/adminFormat';

const VIEW_META: Record<AdminNavItem, { title: string; subtitle: string }> = {
  live: { title: 'Live sessions', subtitle: 'Every account trading, simulating or scheduled right now' },
  accounts: { title: 'Accounts', subtitle: 'All Mintzy accounts and their sessions' },
  report: { title: 'Day report', subtitle: 'After the close: fills, slippage, unfilled orders, exits, alerts and manual actions per session' },
  pyramid: { title: 'Signal pyramid', subtitle: 'Which symbols the signal service pyramided each day, and with how much capital' },
  fleet: { title: 'Fleet', subtitle: 'Which engine VM, and so which strategy, each broker account trades on' },
  keys: { title: 'Admin keys', subtitle: 'Create and revoke per-admin keys' },
  audit: { title: 'Audit log', subtitle: 'Who viewed what, and when' },
  settings: { title: 'Settings', subtitle: 'Appearance and desktop preferences' },
};

/** Views the sidebar shows to the master key only; anyone else lands on Live sessions. */
const MASTER_ONLY_VIEWS: AdminNavItem[] = ['fleet', 'keys', 'audit'];

const SIDEBAR_KEY = 'mintzy.admin.sidebar.collapsed';

/** Admin shell. Remounted per admin identity so state never carries across sign-ins. */
export default function AdminApp() {
  const { admin } = useAdmin();
  const [view, setView] = useState<AdminNavItem>('live');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try { return localStorage.getItem(SIDEBAR_KEY) === '1'; } catch { return false; }
  });
  const toggleSidebar = () => {
    setSidebarCollapsed(previous => {
      const next = !previous;
      try { localStorage.setItem(SIDEBAR_KEY, next ? '1' : '0'); } catch { /* Keep working if storage is unavailable. */ }
      return next;
    });
  };
  const [userId, setUserId] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);

  if (!admin) return null;
  const isMaster = admin.role === 'master';
  const activeView = !isMaster && MASTER_ONLY_VIEWS.includes(view) ? 'live' : view;
  const meta = VIEW_META[activeView];

  const navigate = (item: AdminNavItem) => {
    setView(item);
    setUserId(null);
    setSessionId(null);
  };

  const openUser = (id: string) => {
    setView('accounts');
    setSessionId(null);
    setUserId(id);
  };

  let content: React.ReactNode;
  if (sessionId) {
    content = (
      <AdminSessionPage
        sessionId={sessionId}
        backLabel={activeView === 'accounts' && userId ? 'Account' : 'Live sessions'}
        onBack={() => setSessionId(null)}
        onOpenUser={openUser}
      />
    );
  } else if (activeView === 'live') {
    content = <AdminLivePage onOpenSession={setSessionId} />;
  } else if (activeView === 'accounts') {
    content = <AdminAccountsPage userId={userId} onOpenUser={setUserId} onBack={() => setUserId(null)} onOpenSession={setSessionId} />;
  } else if (activeView === 'report') {
    content = <AdminDayReportPage onOpenSession={setSessionId} />;
  } else if (activeView === 'pyramid') {
    content = <AdminSignalPyramidPage />;
  } else if (activeView === 'fleet') {
    content = <AdminFleetPage />;
  } else if (activeView === 'keys') {
    content = <AdminKeysPage />;
  } else if (activeView === 'settings') {
    content = <SettingsPage showBilling={false} />;
  } else {
    content = <AdminAuditPage />;
  }

  return (
    <div className="flex h-screen overflow-hidden bg-canvas">
      <AdminSidebar active={activeView} onNavigate={navigate} collapsed={sidebarCollapsed} onToggleCollapse={toggleSidebar} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Navbar
          title={sessionId ? 'Session' : meta.title}
          subtitle={sessionId ? 'Session overview · actions require the account key' : meta.subtitle}
          trailing={
            <span title={admin.name} className="max-w-48 truncate rounded-md bg-subtle px-2 py-1 text-[11px] font-medium text-secondary">
              Signed in as {admin.name}
            </span>
          }
        />
        <main className="relative min-h-0 min-w-0 flex-1 overflow-y-auto">
          <div key={`${activeView}:${userId ?? ''}:${sessionId ?? ''}`} className="page-pad mx-auto w-full max-w-6xl">
            <ErrorBoundary fallback={(reset) => <LoadError title="This view hit unexpected data and could not be shown" onRetry={reset} />}>
              {content}
            </ErrorBoundary>
          </div>
        </main>
      </div>
    </div>
  );
}
