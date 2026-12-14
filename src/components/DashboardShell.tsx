import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, LogOut, Menu, Moon, Sun, X, type LucideIcon } from 'lucide-react';
import { PetOoWordmark } from './BrandMark';
import { getRoleLabel, useAuth } from '../context/AuthContext';
import { fetchPublicPlatformConfig } from '../lib/adminPlatformApi';
import type { PublicPlatformConfig } from '../types/petoo';

export interface DashboardNavItem {
  id: string;
  label: string;
  icon: LucideIcon;
}

interface DashboardShellProps {
  navItems: DashboardNavItem[];
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  children: ReactNode;
}

export function DashboardShell({
  navItems,
  activeTab,
  onSelectTab,
  children,
}: DashboardShellProps) {
  const { profile, signOutUser } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [publicConfig, setPublicConfig] = useState<PublicPlatformConfig | null>(null);
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('petoo-theme') === 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      localStorage.setItem('petoo-theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('petoo-theme', 'light');
    }
  }, [isDark]);

  useEffect(() => {
    let active = true;
    fetchPublicPlatformConfig()
      .then((cfg) => {
        if (active) setPublicConfig(cfg);
      })
      .catch(() => {
        // Non-blocking fallback to default branding
      });
    return () => {
      active = false;
    };
  }, [activeTab]);

  const user = profile?.user;
  const currentTabLabel = navItems.find((item) => item.id === activeTab)?.label ?? 'Overview';

  const handleSignOut = async () => {
    await signOutUser();
    navigate('/login', { replace: true });
  };

  const handleNavClick = (id: string) => {
    onSelectTab(id);
    setMobileMenuOpen(false);
  };

  const renderBrand = () => {
    if (publicConfig?.logoUrl || (publicConfig?.appName && publicConfig.appName !== 'PetOo')) {
      return (
        <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
          {publicConfig.logoUrl ? (
            <img
              src={publicConfig.logoUrl}
              alt={publicConfig.appName}
              className="w-7 h-7 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
            />
          ) : null}
          <span className="font-display text-xl font-bold tracking-tight text-[#0F172A] dark:text-slate-100">
            {publicConfig.appName}
          </span>
        </span>
      );
    }
    return <PetOoWordmark className="[&_span.font-display]:dark:text-slate-100" />;
  };

  return (
    <div className="min-h-screen bg-[#FAFBF9] dark:bg-[#0B1120] text-[#0F172A] dark:text-slate-100 flex transition-colors">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white dark:bg-[#111827] border-r border-slate-200 dark:border-slate-800">
        <div className="h-16 px-6 flex items-center border-b border-slate-200/80 dark:border-slate-800">
          <Link to="/" className="inline-flex">
            {renderBrand()}
          </Link>
        </div>

        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <p className="text-xs font-medium text-teal-800 dark:text-teal-400">
            {user ? getRoleLabel(user.role) : 'Workspace'}
          </p>
          <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
            {user?.fullName}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{user?.email}</p>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-teal-700 dark:text-teal-400' : 'text-slate-400 dark:text-slate-500'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200/80 dark:border-slate-800">
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-[#111827] h-full flex flex-col border-r border-slate-200 dark:border-slate-800 z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              {renderBrand()}
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <p className="text-xs font-medium text-teal-800 dark:text-teal-400">
                {user ? getRoleLabel(user.role) : 'Workspace'}
              </p>
              <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {user?.fullName}
              </p>
            </div>

            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-teal-700 dark:text-teal-400' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-[#FAFBF9]/95 dark:bg-[#0B1120]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 dark:text-slate-400 hidden sm:inline">
                {user ? getRoleLabel(user.role) : 'Dashboard'}
              </span>
              <span className="text-slate-300 dark:text-slate-600 hidden sm:inline">/</span>
              <h1 className="font-display font-semibold text-slate-900 dark:text-slate-100 truncate">
                {currentTabLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {isDark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-slate-600" />}
              <span className="hidden sm:inline">{isDark ? 'Light' : 'Dark'}</span>
            </button>
            <Link
              to="/"
              className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-teal-800 dark:hover:text-teal-400 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] whitespace-nowrap"
            >
              Public Site
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full mx-auto">
          {publicConfig?.maintenanceMode.enabled && (
            <div
              role="status"
              className="mb-6 p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
              <div>
                <p className="font-semibold">
                  {user?.role === 'admin'
                    ? 'Maintenance Mode is currently ENABLED (Admin bypass active)'
                    : 'Scheduled Platform Maintenance'}
                </p>
                <p className="mt-0.5 text-amber-800 dark:text-amber-300">
                  {publicConfig.maintenanceMode.message}
                </p>
              </div>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
