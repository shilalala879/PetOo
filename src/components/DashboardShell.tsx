import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  X,
  type LucideIcon,
} from 'lucide-react';
import { PetOoWordmark } from './BrandMark';
import { ThemeToggleButton } from './ThemeToggleButton';
import { getRoleDashboardPath, getRoleLabel, useAuth } from '../context/AuthContext';
import { fetchPublicPlatformConfig } from '../lib/adminPlatformApi';
import type { PublicPlatformConfig, UserRole } from '../types/petoo';

export interface DashboardNavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  badgeCount?: number;
}

interface DashboardShellProps {
  navItems: DashboardNavItem[];
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  unreadNotificationsCount?: number;
  onOpenNotifications?: () => void;
  children: ReactNode;
}

const SIDEBAR_STORAGE_KEY = 'petoo-sidebar-collapsed';

function getRoleAccentText(role?: UserRole): string {
  switch (role) {
    case 'veterinarian':
      return 'text-[#0E9AA7] dark:text-[#66D9E8]';
    case 'business_owner':
    case 'business_staff':
      return 'text-[#7151D9] dark:text-[#C4B5FD]';
    case 'admin':
      return 'text-[#7151D9] dark:text-[#66D9E8]';
    default:
      return 'text-[#7151D9] dark:text-[#A78BFA]';
  }
}

export function DashboardShell({
  navItems,
  activeTab,
  onSelectTab,
  unreadNotificationsCount = 0,
  onOpenNotifications,
  children,
}: DashboardShellProps) {
  const { profile, signOutUser, switchActiveRole } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [switchingRole, setSwitchingRole] = useState<UserRole | null>(null);
  const [switchError, setSwitchError] = useState<string | null>(null);
  const [publicConfig, setPublicConfig] = useState<PublicPlatformConfig | null>(null);

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };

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
  const approvedRoles: UserRole[] =
    user?.approvedRoles && user.approvedRoles.length > 0
      ? user.approvedRoles
      : user
        ? [user.role]
        : [];
  const hasMultipleRoles = approvedRoles.length > 1;
  const otherRoles = approvedRoles.filter((r) => r !== user?.role);
  const currentTabLabel = navItems.find((item) => item.id === activeTab)?.label ?? 'Overview';

  const handleSignOut = async () => {
    await signOutUser();
    navigate('/login', { replace: true });
  };

  const handleNavClick = (id: string) => {
    onSelectTab(id);
    setMobileMenuOpen(false);
  };

  const handleSwitchWorkspace = async (targetRole: UserRole) => {
    if (!user) return;
    if (targetRole === user.role) {
      setMobileMenuOpen(false);
      navigate(getRoleDashboardPath(targetRole));
      return;
    }
    setSwitchingRole(targetRole);
    setSwitchError(null);
    try {
      const updated = await switchActiveRole(targetRole);
      setMobileMenuOpen(false);
      navigate(getRoleDashboardPath(updated?.user.role ?? targetRole), { replace: true });
    } catch (err) {
      setSwitchError(err instanceof Error ? err.message : 'Unable to switch workspace.');
    } finally {
      setSwitchingRole(null);
    }
  };

  const renderBrand = (collapsed = false) => {
    if (publicConfig?.logoUrl || (publicConfig?.appName && publicConfig.appName !== 'PetOo')) {
      return (
        <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
          {publicConfig.logoUrl ? (
            <img
              src={publicConfig.logoUrl}
              alt={publicConfig.appName}
              className="w-8 h-8 rounded-xl object-cover border border-[#7151D9]/20 dark:border-[#A78BFA]/25"
            />
          ) : null}
          {!collapsed && (
            <span className="font-display text-xl font-bold tracking-tight text-[#29243D] dark:text-[#F6F3FF]">
              {publicConfig.appName}
            </span>
          )}
        </span>
      );
    }

    if (collapsed) {
      return (
        <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-[#7151D9] via-[#A78BFA] to-[#66D9E8] text-white font-display font-bold text-sm shadow-sm">
          P
        </span>
      );
    }

    return <PetOoWordmark />;
  };

  const mobileQuickTabs = navItems.slice(0, 4);

  return (
    <div className="min-h-screen bg-[#F5F2FF] dark:bg-[#11101D] text-[#29243D] dark:text-[#F6F3FF] flex transition-colors universe-grid-bg">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 z-30 bg-white/90 dark:bg-[#201C35]/95 backdrop-blur-xl border-r border-[#7151D9]/12 dark:border-[#A78BFA]/15 transition-all duration-200 ${
          sidebarCollapsed ? 'lg:w-[78px]' : 'lg:w-64'
        }`}
      >
        <div
          className={`h-16 flex items-center border-b border-[#7151D9]/10 dark:border-[#A78BFA]/15 ${
            sidebarCollapsed ? 'justify-center px-3' : 'justify-between px-5'
          }`}
        >
          <Link to="/" className="inline-flex items-center">
            {renderBrand(sidebarCollapsed)}
          </Link>
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Collapse navigation sidebar"
              title="Collapse sidebar"
              className="p-1.5 rounded-lg text-[#77718B] dark:text-[#AAA5C1] hover:bg-[#E7DEFF]/70 dark:hover:bg-[#30294B] transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
        </div>

        {sidebarCollapsed && (
          <div className="px-3 pt-3 flex justify-center">
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Expand navigation sidebar"
              title="Expand sidebar"
              className="w-full py-1.5 rounded-lg flex items-center justify-center text-[#77718B] dark:text-[#AAA5C1] hover:bg-[#E7DEFF]/70 dark:hover:bg-[#30294B] transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {!sidebarCollapsed && (
          <div className="px-5 py-4 border-b border-[#7151D9]/10 dark:border-[#A78BFA]/15">
            <p className={`text-xs font-semibold ${getRoleAccentText(user?.role)}`}>
              {user ? getRoleLabel(user.role) : 'Workspace'}
            </p>
            <p className="mt-0.5 text-sm font-semibold text-[#29243D] dark:text-[#F6F3FF] truncate">
              {user?.fullName}
            </p>
            <p className="text-xs text-[#77718B] dark:text-[#AAA5C1] truncate">{user?.email}</p>

            {hasMultipleRoles && (
              <div className="mt-3 pt-3 border-t border-[#7151D9]/10 dark:border-[#A78BFA]/15 space-y-1.5">
                <p className="text-[11px] font-medium text-[#77718B] dark:text-[#AAA5C1] flex items-center gap-1.5">
                  <ArrowLeftRight className="w-3 h-3" />
                  <span>Switch Workspace</span>
                </p>
                <div className="space-y-1">
                  {approvedRoles.map((roleOption) => {
                    const isActive = user?.role === roleOption;
                    const isBusy = switchingRole === roleOption;
                    return (
                      <button
                        key={roleOption}
                        type="button"
                        disabled={switchingRole !== null}
                        onClick={() => handleSwitchWorkspace(roleOption)}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer disabled:opacity-60 ${
                          isActive
                            ? 'bg-[#E7DEFF] dark:bg-[#30294B] border-[#7151D9]/30 dark:border-[#A78BFA]/40 text-[#7151D9] dark:text-[#F6F3FF]'
                            : 'bg-[#F5F2FF]/70 dark:bg-[#11101D]/60 border-[#7151D9]/15 dark:border-[#A78BFA]/15 text-[#29243D] dark:text-[#AAA5C1] hover:border-[#7151D9]/40'
                        }`}
                      >
                        <span className="truncate">{getRoleLabel(roleOption)}</span>
                        <span className="text-[10px] font-semibold">
                          {isBusy ? 'Switching...' : isActive ? 'Active' : 'Open'}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {switchError && (
                  <p role="alert" className="text-[11px] text-red-700 dark:text-red-400">
                    {switchError}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={sidebarCollapsed ? item.label : undefined}
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center ${
                  sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-3'
                } py-2.5 text-sm font-medium rounded-xl transition-all whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-[#7151D9] to-[#8C6DF0] text-white shadow-[0_8px_20px_-8px_rgba(113,81,217,0.65)] dark:from-[#7151D9] dark:to-[#6D4CD9]'
                    : 'text-[#77718B] dark:text-[#AAA5C1] hover:bg-[#E7DEFF]/55 dark:hover:bg-[#30294B]/70 hover:text-[#29243D] dark:hover:text-[#F6F3FF]'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-white' : 'text-[#7151D9]/75 dark:text-[#A78BFA]/85'
                    }`}
                  />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!sidebarCollapsed && typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                  <span
                    className={`ml-2 font-mono text-[11px] font-semibold tabular-nums ${
                      active ? 'text-[#B9E9EC]' : 'text-[#7151D9] dark:text-[#66D9E8]'
                    }`}
                  >
                    {item.badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#7151D9]/10 dark:border-[#A78BFA]/15">
          <button
            type="button"
            title={sidebarCollapsed ? 'Sign Out' : undefined}
            onClick={handleSignOut}
            className={`w-full flex items-center ${
              sidebarCollapsed ? 'justify-center' : 'gap-2.5 px-3'
            } py-2 text-sm font-medium text-[#77718B] dark:text-[#AAA5C1] hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl transition-colors cursor-pointer`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[#11101D]/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-[#201C35] h-full flex flex-col border-r border-[#7151D9]/15 dark:border-[#A78BFA]/20 z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-[#7151D9]/10 dark:border-[#A78BFA]/15">
              {renderBrand(false)}
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 rounded-lg text-[#77718B] dark:text-[#AAA5C1] hover:bg-[#E7DEFF]/50 dark:hover:bg-[#30294B] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-5 py-4 border-b border-[#7151D9]/10 dark:border-[#A78BFA]/15">
              <p className={`text-xs font-semibold ${getRoleAccentText(user?.role)}`}>
                {user ? getRoleLabel(user.role) : 'Workspace'}
              </p>
              <p className="mt-0.5 text-sm font-semibold text-[#29243D] dark:text-[#F6F3FF] truncate">
                {user?.fullName}
              </p>

              {hasMultipleRoles && (
                <div className="mt-3 pt-3 border-t border-[#7151D9]/10 dark:border-[#A78BFA]/15 space-y-1.5">
                  <p className="text-[11px] font-medium text-[#77718B] dark:text-[#AAA5C1] flex items-center gap-1.5">
                    <ArrowLeftRight className="w-3 h-3" />
                    <span>Switch Workspace</span>
                  </p>
                  <div className="space-y-1">
                    {approvedRoles.map((roleOption) => {
                      const isActive = user?.role === roleOption;
                      const isBusy = switchingRole === roleOption;
                      return (
                        <button
                          key={roleOption}
                          type="button"
                          disabled={switchingRole !== null}
                          onClick={() => handleSwitchWorkspace(roleOption)}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer disabled:opacity-60 ${
                            isActive
                              ? 'bg-[#E7DEFF] dark:bg-[#30294B] border-[#7151D9]/30 dark:border-[#A78BFA]/40 text-[#7151D9] dark:text-[#F6F3FF]'
                              : 'bg-[#F5F2FF] dark:bg-[#11101D] border-[#7151D9]/15 dark:border-[#A78BFA]/15 text-[#29243D] dark:text-[#AAA5C1]'
                          }`}
                        >
                          <span className="truncate">{getRoleLabel(roleOption)}</span>
                          <span className="text-[10px] font-semibold">
                            {isBusy ? 'Switching...' : isActive ? 'Active' : 'Open'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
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
                    className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-[#7151D9] to-[#8C6DF0] text-white'
                        : 'text-[#77718B] dark:text-[#AAA5C1] hover:bg-[#E7DEFF]/55 dark:hover:bg-[#30294B]/70'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                      <span className="font-mono text-[11px] font-semibold tabular-nums">
                        {item.badgeCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="p-4 border-t border-[#7151D9]/10 dark:border-[#A78BFA]/15">
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-[#77718B] dark:text-[#AAA5C1] hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ${
          sidebarCollapsed ? 'lg:pl-[78px]' : 'lg:pl-64'
        }`}
      >
        <header className="sticky top-0 z-20 h-16 bg-white/80 dark:bg-[#201C35]/80 backdrop-blur-xl border-b border-[#7151D9]/12 dark:border-[#A78BFA]/15 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#29243D] dark:text-[#F6F3FF] hover:bg-[#E7DEFF]/60 dark:hover:bg-[#30294B] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#77718B] dark:text-[#AAA5C1] hidden sm:inline">
                {user ? getRoleLabel(user.role) : 'Dashboard'}
              </span>
              <span className="text-[#7151D9]/40 dark:text-[#A78BFA]/40 hidden sm:inline">·</span>
              <h1 className="font-display font-semibold text-[#29243D] dark:text-[#F6F3FF] truncate">
                {currentTabLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {hasMultipleRoles && otherRoles.length === 1 && (
              <button
                type="button"
                disabled={switchingRole !== null}
                onClick={() => handleSwitchWorkspace(otherRoles[0])}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#7151D9] dark:text-[#C4B5FD] bg-[#E7DEFF]/75 dark:bg-[#30294B] border border-[#7151D9]/25 dark:border-[#A78BFA]/25 rounded-xl hover:bg-[#E7DEFF] dark:hover:bg-[#3B335C] whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>
                  {switchingRole === otherRoles[0]
                    ? 'Switching...'
                    : `Switch to ${getRoleLabel(otherRoles[0])}`}
                </span>
              </button>
            )}
            {hasMultipleRoles && otherRoles.length > 1 && user && (
              <label className="hidden sm:inline-flex items-center gap-1.5">
                <span className="sr-only">Switch workspace role</span>
                <select
                  aria-label="Switch workspace role"
                  value={user.role}
                  disabled={switchingRole !== null}
                  onChange={(e) => handleSwitchWorkspace(e.target.value as UserRole)}
                  className="px-2.5 py-1.5 text-xs font-semibold text-[#7151D9] dark:text-[#C4B5FD] bg-[#E7DEFF]/75 dark:bg-[#30294B] border border-[#7151D9]/25 dark:border-[#A78BFA]/25 rounded-xl focus:outline-none cursor-pointer"
                >
                  {approvedRoles.map((r) => (
                    <option key={r} value={r}>
                      {getRoleLabel(r)}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {onOpenNotifications && (
              <button
                type="button"
                onClick={onOpenNotifications}
                aria-label="Open notifications"
                className="relative inline-flex items-center justify-center p-2 rounded-xl border border-[#7151D9]/18 bg-white/85 text-[#29243D] hover:bg-[#E7DEFF]/60 dark:border-[#A78BFA]/25 dark:bg-[#201C35]/90 dark:text-[#F6F3FF] dark:hover:bg-[#30294B] cursor-pointer"
              >
                <Bell className="w-4 h-4 text-[#7151D9] dark:text-[#66D9E8]" />
                {unreadNotificationsCount > 0 && (
                  <span className="ml-1 font-mono text-[11px] font-bold text-[#7151D9] dark:text-[#66D9E8] tabular-nums">
                    {unreadNotificationsCount}
                  </span>
                )}
              </button>
            )}

            <ThemeToggleButton compact className="py-1.5 px-2.5" />

            <Link
              to="/"
              className="hidden sm:inline-flex text-xs font-semibold text-[#29243D] dark:text-[#F6F3FF] hover:text-[#7151D9] dark:hover:text-[#66D9E8] px-3 py-1.5 rounded-xl border border-[#7151D9]/18 dark:border-[#A78BFA]/25 bg-white/85 dark:bg-[#201C35] whitespace-nowrap"
            >
              Public Site
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 pb-24 lg:pb-10 max-w-6xl w-full mx-auto">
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

        {/* Compact Mobile Bottom Quick Navigation */}
        {mobileQuickTabs.length > 0 && (
          <nav
            aria-label="Mobile quick workspace navigation"
            className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white/95 dark:bg-[#201C35]/95 backdrop-blur-lg border-t border-[#7151D9]/15 dark:border-[#A78BFA]/20 grid grid-cols-4 px-2"
          >
            {mobileQuickTabs.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                    active
                      ? 'text-[#7151D9] dark:text-[#66D9E8]'
                      : 'text-[#77718B] dark:text-[#AAA5C1]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="truncate max-w-[72px]">{item.label}</span>
                </button>
              );
            })}
          </nav>
        )}
      </div>
    </div>
  );
}
