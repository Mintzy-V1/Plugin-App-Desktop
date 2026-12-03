import { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AdminProvider, useAdmin } from './context/AdminContext';
import { ToastProvider } from './components/ui/Toast';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { LoadError } from './components/ui/Feedback';
import AdminApp from './pages/admin/AdminApp';
import LoginPage from './pages/LoginPage';
import Navbar from './components/ui/Navbar';
import Sidebar, { type NavItem } from './components/ui/Sidebar';
import PluginPage from './pages/PluginPage';
import DashboardPage from './pages/DashboardPage';
import DocsPage from './pages/DocsPage';
import SettingsPage from './pages/SettingsPage';
import type { TradingSession } from './lib/pluginApi';

const VIEW_META: Record<NavItem, { title: string; subtitle: string }> = {
  dashboard: { title: 'Dashboard', subtitle: 'Account overview and session history' },
  plugin:    { title: 'Launch Terminal', subtitle: 'Broker sessions and live trading' },
  docs:      { title: 'Documentation', subtitle: 'Desk guide for your broker' },
  settings:  { title: 'Settings',  subtitle: 'Desktop preferences' },
};

const PANE_WIDTH: Record<NavItem, string> = {
  dashboard: 'max-w-7xl',
  plugin: 'max-w-5xl',
  docs: 'max-w-6xl',
  settings: 'max-w-5xl',
};

const SIDEBAR_KEY = 'mintzy.sidebar.pinned';

interface AuthenticatedAppProps {
  sidebarPinned: boolean;
  onToggleSidebar: () => void;
}

/** Per-account shell — remounts on login so navigation state cannot leak across API keys. */
function AuthenticatedApp({ sidebarPinned, onToggleSidebar }: AuthenticatedAppProps) {
  const { user } = useAuth();
  const [activeView, setActiveView] = useState<NavItem>('dashboard');
  const [pluginSession, setPluginSession] = useState<TradingSession | null>(null);

  if (!user) return null;

  const meta = VIEW_META[activeView];

  return (
    <div className="flex h-screen overflow-hidden bg-canvas">
      <Sidebar
        active={activeView}
        onNavigate={(item) => {
          if (item === 'plugin' && activeView !== 'plugin') setPluginSession(null);
          setActiveView(item);
        }}
        collapsed={!sidebarPinned}
        onToggleCollapse={onToggleSidebar}
      />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Navbar title={meta.title} subtitle={meta.subtitle} />
        <main className="min-h-0 min-w-0 flex-1 overflow-hidden">
          <div key={activeView} className="h-full min-h-0">
            <ErrorBoundary fallback={(reset) => <div className="page-pad"><LoadError message="This view hit unexpected data and could not be shown." onRetry={reset} /></div>}>
              {activeView === 'plugin' ? (
                <PluginPage initialSession={pluginSession} />
              ) : (
                <div className="relative h-full overflow-y-auto">
                  <div className={`page-pad mx-auto w-full ${PANE_WIDTH[activeView]}`}>
                    {activeView === 'dashboard' && (
                      <DashboardPage
                        onOpenSession={(session) => {
                          setPluginSession(session);
                          setActiveView('plugin');
                        }}
                      />
                    )}
                    {activeView === 'docs' && <DocsPage />}
                    {activeView === 'settings' && <SettingsPage />}
                  </div>
                </div>
              )}
            </ErrorBoundary>
          </div>
        </main>
      </div>
    </div>
  );
}

function AppContent() {
  const { user, loading } = useAuth();
  const { admin, checking: adminChecking } = useAdmin();
  const [sidebarPinned, setSidebarPinned] = useState(() => {
    try { return localStorage.getItem(SIDEBAR_KEY) === '1'; } catch { return false; }
  });

  const toggleSidebar = () => {
    setSidebarPinned(prev => {
      const next = !prev;
      try { localStorage.setItem(SIDEBAR_KEY, next ? '1' : '0'); } catch { /* ignore */ }
      return next;
    });
  };

  // Admin mode is entered from the login page and kept apart from the user session.
  if (admin) return <AdminApp key={`${admin.role}:${admin.name}`} />;

  if (loading || adminChecking) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas">
        <img src="./Mintzy%20Bars%20Full%20Lockup%20Green.png" alt="Mintzy" className="h-9 w-auto animate-pulse object-contain" />
        <div className="flex items-center gap-2 text-sm text-muted">
          <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          Loading your workspace…
        </div>
      </div>
    );
  }
  if (!user) return <LoginPage />;

  return (
    <AuthenticatedApp
      key={user.id}
      sidebarPinned={sidebarPinned}
      onToggleSidebar={toggleSidebar}
    />
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <AdminProvider>
          <AppContent />
        </AdminProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
