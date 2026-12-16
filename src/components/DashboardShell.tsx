import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  LogOut,
  Menu,
  Search,
  Settings,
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
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  onSearchSubmit?: (query: string) => void;
  searchPlaceholder?: string;
  children: ReactNode;
}

const SIDEBAR_STORAGE_KEY = 'petoo-sidebar-collapsed';

function getRoleAccentText(role?: UserRole): string {
  switch (role) {
    case 'veterinarian':
      return 'text-[#788653] dark:text-[#A1AD75]';
    case 'business_owner':
      return 'text-[#A95025] dark:text-[#E9B78F]';
    case 'admin':
      return 'text-[#A95025] dark:text-[#D77A42]';
    default:
      return 'text-[#A95025] dark:text-[#D77A42]';
  }
}

function getUserInitials(name?: string | null, email?: string | null): string {
  const source = (name || email || 'P').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function DashboardShell({
  navItems,
  activeTab,
  onSelectTab,
  unreadNotificationsCount = 0,
  onOpenNotifications,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  searchPlaceholder = 'Search sections, pets, services...',
  children,
}: DashboardShellProps) {
  const { profile, signOutUser, switchActiveRole } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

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

  const effectiveSearch = searchQuery !== undefined ? searchQuery : localSearch;
  const setEffectiveSearch = (val: string) => {
    if (onSearchChange) {
      onSearchChange(val);
    } else {
      setLocalSearch(val);
    }
  };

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

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (profileMenuRef.current && !profileMenuRef.current.contains(target)) {
        setProfileMenuOpen(false);
      }
      if (searchBoxRef.current && !searchBoxRef.current.contains(target)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const user = profile?.user;
  const approvedRoles: UserRole[] =
    user?.approvedRoles && user.approvedRoles.length > 0
      ? user.approvedRoles
      : user
        ? [user.role]
        : [];
  const hasMultipleRoles = approvedRoles.length > 1;
  const currentTabLabel = navItems.find((item) => item.id === activeTab)?.label ?? 'Overview';
  const settingsNavItem = navItems.find((item) => item.id === 'settings' || item.id === 'profile');

  const matchingNavItems = effectiveSearch.trim()
    ? navItems.filter((item) =>
        item.label.toLowerCase().includes(effectiveSearch.trim().toLowerCase()),
      )
    : [];

  const handleSignOut = async () => {
    setProfileMenuOpen(false);
    await signOutUser();
    navigate('/login', { replace: true });
  };

  const handleNavClick = (id: string) => {
    onSelectTab(id);
    setMobileMenuOpen(false);
    setSearchFocused(false);
  };

  const handleSearchFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    const q = effectiveSearch.trim();
    if (!q) return;

    if (onSearchSubmit) {
      onSearchSubmit(q);
      setSearchFocused(false);
      return;
    }

    if (matchingNavItems.length > 0) {
      handleNavClick(matchingNavItems[0].id);
      setLocalSearch('');
      return;
    }

    if (user?.role === 'pet_owner') {
      navigate(`/dashboard/owner/services?q=${encodeURIComponent(q)}`);
      setSearchFocused(false);
      setLocalSearch('');
      return;
    }

    setSearchFocused(false);
  };

  const handleSwitchWorkspace = async (targetRole: UserRole) => {
    if (!user) return;
    setProfileMenuOpen(false);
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
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-xl object-cover border border-[#E8D3BF] dark:border-[#57402F]"
            />
          ) : null}
          {!collapsed && (
            <span className="flex flex-col leading-none">
              <span className="font-display text-lg font-bold tracking-tight text-[#60351F] dark:text-[#FFF1E3]">
                {publicConfig.appName}
              </span>
              <span className="mt-0.5 text-[10px] font-medium text-[#876A55] dark:text-[#C5A58C]">
                One Platform. Every Pet.
              </span>
            </span>
          )}
        </span>
      );
    }

    if (collapsed) {
      return (
        <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-[#A95025] to-[#D77A42] text-[#FFF9F2] font-display font-bold text-sm shadow-xs">
          P
        </span>
      );
    }

    return <PetOoWordmark showTagline />;
  };

  const renderSidebarProfileFooter = (collapsed: boolean) => {
    if (collapsed) {
      return (
        <div className="p-3 border-t border-[#E8D3BF] dark:border-[#57402F] flex flex-col items-center gap-2">
          <div
            title={user?.fullName || 'Account'}
            className="w-9 h-9 rounded-xl bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] flex items-center justify-center text-xs font-display font-bold text-[#A95025] dark:text-[#E9B78F] overflow-hidden"
          >
            {user?.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.fullName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              getUserInitials(user?.fullName, user?.email)
            )}
          </div>
          <button
            type="button"
            title="Sign Out"
            onClick={handleSignOut}
            aria-label="Sign Out"
            className="w-full py-2 flex items-center justify-center text-[#876A55] dark:text-[#C5A58C] hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/35 rounded-xl transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
          </button>
        </div>
      );
    }

    return (
      <div className="p-3.5 border-t border-[#E8D3BF] dark:border-[#57402F] space-y-3 bg-[#FFF9F2] dark:bg-[#302016]">
        {hasMultipleRoles && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-[#876A55] dark:text-[#C5A58C] flex items-center gap-1.5 px-1">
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
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 text-xs font-medium rounded-xl border transition-colors cursor-pointer disabled:opacity-60 ${
                      isActive
                        ? 'bg-[#F0DCC8] dark:bg-[#402B1E] border-[#A95025]/35 dark:border-[#D77A42]/45 text-[#60351F] dark:text-[#FFF1E3]'
                        : 'bg-[#FFF9F2] dark:bg-[#21150F] border-[#E8D3BF] dark:border-[#57402F] text-[#876A55] dark:text-[#C5A58C] hover:border-[#A95025]/45'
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
              <p role="alert" className="text-[11px] text-red-700 dark:text-red-400 px-1">
                {switchError}
              </p>
            )}
          </div>
        )}

        <div className="flex items-center gap-2.5 p-2 rounded-2xl bg-[#F5E6D5]/70 dark:bg-[#21150F]/75 border border-[#E8D3BF] dark:border-[#57402F]">
          <div className="w-9 h-9 rounded-xl bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] flex items-center justify-center text-xs font-display font-bold text-[#A95025] dark:text-[#E9B78F] shrink-0 overflow-hidden">
            {user?.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.fullName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              getUserInitials(user?.fullName, user?.email)
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] truncate">
              {user?.fullName || 'PetOo Member'}
            </p>
            <p className={`text-[11px] font-medium truncate ${getRoleAccentText(user?.role)}`}>
              {user ? getRoleLabel(user.role) : 'Workspace'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-[#876A55] dark:text-[#C5A58C] hover:text-red-700 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/35 rounded-xl transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Sign Out</span>
        </button>
      </div>
    );
  };

  const mobileQuickTabs = navItems.slice(0, 4);

  return (
    <div className="min-h-screen bg-[#F5E6D5] dark:bg-[#21150F] text-[#60351F] dark:text-[#FFF1E3] flex transition-colors earthy-grid-bg">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 z-30 bg-[#FFF9F2] dark:bg-[#302016] border-r border-[#E8D3BF] dark:border-[#57402F] transition-all duration-200 ${
          sidebarCollapsed ? 'lg:w-[78px]' : 'lg:w-64'
        }`}
      >
        <div
          className={`h-[70px] flex items-center border-b border-[#E8D3BF] dark:border-[#57402F] ${
            sidebarCollapsed ? 'justify-center px-3' : 'justify-between px-4'
          }`}
        >
          <Link to="/" className="inline-flex items-center min-w-0">
            {renderBrand(sidebarCollapsed)}
          </Link>
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Collapse navigation sidebar"
              title="Collapse sidebar"
              className="p-1.5 rounded-lg text-[#876A55] dark:text-[#C5A58C] hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] transition-colors cursor-pointer shrink-0"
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
              className="w-full py-1.5 rounded-lg flex items-center justify-center text-[#876A55] dark:text-[#C5A58C] hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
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
                ? 'bg-[#A95025] dark:bg-[#D77A42] text-[#FFF9F2] dark:text-[#21150F] shadow-sm'
                : 'text-[#876A55] dark:text-[#C5A58C] hover:bg-[#F0DCC8]/75 dark:hover:bg-[#402B1E] hover:text-[#60351F] dark:hover:text-[#FFF1E3]'
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  active ? 'text-[#FFF9F2] dark:text-[#21150F]' : 'text-[#A95025]/80 dark:text-[#E9B78F]'
                }`}
              />
              {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
            </span>
            {!sidebarCollapsed && typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
              <span
                className={`ml-2 font-mono text-[11px] font-semibold tabular-nums ${
                  active ? 'text-[#FFF1E3] dark:text-[#21150F]/85' : 'text-[#A95025] dark:text-[#E9B78F]'
                }`}
              >
                {item.badgeCount}
              </span>
            )}
          </button>
        );
      })}
    </nav>

    {renderSidebarProfileFooter(sidebarCollapsed)}
  </aside>

  {/* Mobile Sidebar Drawer */}
  {mobileMenuOpen && (
    <div className="lg:hidden fixed inset-0 z-50 flex">
      <div
        className="fixed inset-0 bg-[#21150F]/60 backdrop-blur-xs"
        onClick={() => setMobileMenuOpen(false)}
      />
      <aside className="relative w-72 max-w-[85vw] bg-[#FFF9F2] dark:bg-[#302016] h-full flex flex-col border-r border-[#E8D3BF] dark:border-[#57402F] z-10">
        <div className="h-14 px-4 flex items-center justify-between border-b border-[#E8D3BF] dark:border-[#57402F]">
          {renderBrand(false)}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="p-2 rounded-lg text-[#876A55] dark:text-[#C5A58C] hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            handleSearchFormSubmit(e);
            setMobileMenuOpen(false);
          }}
          className="px-3 pt-3"
        >
          <div className="relative">
            <Search className="w-4 h-4 text-[#876A55] dark:text-[#C5A58C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={effectiveSearch}
              onChange={(e) => setEffectiveSearch(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#F5E6D5]/75 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl text-[#60351F] dark:text-[#FFF1E3] placeholder:text-[#876A55]/75 dark:placeholder:text-[#C5A58C]/75 focus:outline-none focus:ring-2 focus:ring-[#A95025]/30 dark:focus:ring-[#D77A42]/35"
            />
          </div>
        </form>

        <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto">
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
                    ? 'bg-[#A95025] dark:bg-[#D77A42] text-[#FFF9F2] dark:text-[#21150F]'
                    : 'text-[#876A55] dark:text-[#C5A58C] hover:bg-[#F0DCC8]/75 dark:hover:bg-[#402B1E] hover:text-[#60351F] dark:hover:text-[#FFF1E3]'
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

            {renderSidebarProfileFooter(false)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ${
          sidebarCollapsed ? 'lg:pl-[78px]' : 'lg:pl-64'
        }`}
      >
        <header className="sticky top-0 z-20 h-14 lg:h-[70px] bg-[#FFF9F2]/90 dark:bg-[#302016]/90 backdrop-blur-md border-b border-[#E8D3BF] dark:border-[#57402F] px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-xl text-[#60351F] dark:text-[#FFF1E3] hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#876A55] dark:text-[#C5A58C] hidden sm:inline">
                {user ? getRoleLabel(user.role) : 'Dashboard'}
              </span>
              <span className="text-[#E8D3BF] dark:text-[#57402F] hidden sm:inline">·</span>
              <h1 className="font-display font-semibold text-[#60351F] dark:text-[#FFF1E3] truncate">
                {currentTabLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Workspace Quick Search */}
            <div ref={searchBoxRef} className="relative hidden md:block w-56 lg:w-64">
              <form onSubmit={handleSearchFormSubmit}>
                <Search className="w-4 h-4 text-[#876A55] dark:text-[#C5A58C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={effectiveSearch}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => setEffectiveSearch(e.target.value)}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#F5E6D5]/75 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl text-[#60351F] dark:text-[#FFF1E3] placeholder:text-[#876A55]/75 dark:placeholder:text-[#C5A58C]/75 focus:outline-none focus:ring-2 focus:ring-[#A95025]/30 dark:focus:ring-[#D77A42]/35"
                />
              </form>

              {searchFocused && effectiveSearch.trim().length > 0 && !onSearchSubmit && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-[#FFF9F2] dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F] shadow-lg p-2 z-40">
                  {matchingNavItems.length > 0 && (
                    <div className="space-y-0.5">
                      <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#876A55] dark:text-[#C5A58C]">
                        Jump to Section
                      </p>
                      {matchingNavItems.map((item) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              handleNavClick(item.id);
                              setLocalSearch('');
                            }}
                            className="w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-medium rounded-xl text-left hover:bg-[#F0DCC8]/75 dark:hover:bg-[#402B1E] cursor-pointer"
                          >
                            <Icon className="w-3.5 h-3.5 text-[#A95025] dark:text-[#E9B78F]" />
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {user?.role === 'pet_owner' && (
                    <div className={matchingNavItems.length > 0 ? 'mt-1.5 pt-1.5 border-t border-[#E8D3BF] dark:border-[#57402F]' : ''}>
                      <button
                        type="button"
                        onClick={() => {
                          const q = effectiveSearch.trim();
                          setSearchFocused(false);
                          setLocalSearch('');
                          navigate(`/dashboard/owner/services?q=${encodeURIComponent(q)}`);
                        }}
                        className="w-full flex items-center justify-between px-2.5 py-2 text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] rounded-xl hover:bg-[#F0DCC8]/75 dark:hover:bg-[#402B1E] cursor-pointer"
                      >
                        <span>Search Marketplace for “{effectiveSearch.trim()}”</span>
                        <Search className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {onOpenNotifications && (
              <button
                type="button"
                onClick={onOpenNotifications}
                aria-label="Open notifications"
                className="relative inline-flex items-center justify-center p-2 rounded-xl border border-[#E8D3BF] bg-[#FFF9F2] text-[#60351F] hover:bg-[#F0DCC8] dark:border-[#57402F] dark:bg-[#302016] dark:text-[#FFF1E3] dark:hover:bg-[#402B1E] cursor-pointer"
              >
                <Bell className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F]" />
                {unreadNotificationsCount > 0 && (
                  <span className="ml-1 font-mono text-[11px] font-bold text-[#A95025] dark:text-[#E9B78F] tabular-nums">
                    {unreadNotificationsCount}
                  </span>
                )}
              </button>
            )}

            <ThemeToggleButton compact className="py-1.5 px-2.5" />

            {/* User Avatar & Profile Dropdown */}
            <div ref={profileMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                aria-expanded={profileMenuOpen}
                aria-label="Open user account menu"
                className="inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl border border-[#E8D3BF] dark:border-[#57402F] bg-[#FFF9F2] dark:bg-[#302016] hover:bg-[#F0DCC8]/75 dark:hover:bg-[#402B1E] transition-colors cursor-pointer"
              >
                <span className="w-7 h-7 rounded-lg bg-[#F0DCC8] dark:bg-[#402B1E] flex items-center justify-center text-[11px] font-display font-bold text-[#A95025] dark:text-[#E9B78F] overflow-hidden shrink-0">
                  {user?.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.fullName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    getUserInitials(user?.fullName, user?.email)
                  )}
                </span>
                <span className="hidden sm:inline text-xs font-semibold max-w-[110px] truncate">
                  {user?.fullName?.split(' ')[0] || 'Account'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#876A55] dark:text-[#C5A58C]" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-[#FFF9F2] dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F] shadow-xl p-2 z-40">
                  <div className="px-3 py-2.5 border-b border-[#E8D3BF] dark:border-[#57402F]">
                    <p className="text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] truncate">
                      {user?.fullName}
                    </p>
                    <p className="text-[11px] text-[#876A55] dark:text-[#C5A58C] truncate">
                      {user?.email}
                    </p>
                  </div>

                  {hasMultipleRoles && (
                    <div className="py-1.5 border-b border-[#E8D3BF] dark:border-[#57402F] space-y-0.5">
                      <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#876A55] dark:text-[#C5A58C]">
                        Switch Role Workspace
                      </p>
                      {approvedRoles.map((r) => (
                        <button
                          key={r}
                          type="button"
                          disabled={switchingRole !== null}
                          onClick={() => handleSwitchWorkspace(r)}
                          className={`w-full flex items-center justify-between px-3 py-1.5 text-xs rounded-xl cursor-pointer ${
                            user?.role === r
                              ? 'bg-[#F0DCC8] dark:bg-[#402B1E] font-semibold text-[#A95025] dark:text-[#E9B78F]'
                              : 'text-[#60351F] dark:text-[#FFF1E3] hover:bg-[#F0DCC8]/60 dark:hover:bg-[#402B1E]/70'
                          }`}
                        >
                          <span>{getRoleLabel(r)}</span>
                          <span className="text-[10px]">{user?.role === r ? 'Active' : 'Open'}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="pt-1.5 space-y-0.5">
                    {settingsNavItem && (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          handleNavClick(settingsNavItem.id);
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] rounded-xl hover:bg-[#F0DCC8]/75 dark:hover:bg-[#402B1E] cursor-pointer"
                      >
                        <Settings className="w-3.5 h-3.5 text-[#A95025] dark:text-[#E9B78F]" />
                        <span>{settingsNavItem.label}</span>
                      </button>
                    )}
                    <Link
                      to="/"
                      onClick={() => setProfileMenuOpen(false)}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] rounded-xl hover:bg-[#F0DCC8]/75 dark:hover:bg-[#402B1E]"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-[#876A55] dark:text-[#C5A58C]" />
                      <span>Public PetOo Home</span>
                    </Link>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300 rounded-xl hover:bg-red-50 dark:hover:bg-red-950/35 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 pb-20 lg:pb-10 max-w-6xl w-full mx-auto">
          {publicConfig?.maintenanceMode.enabled && (
            <div
              role="status"
              className="mb-6 p-3.5 bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#A95025]/45 dark:border-[#D77A42]/55 rounded-2xl flex items-start gap-2.5 text-xs text-[#60351F] dark:text-[#FFF1E3]"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#A95025] dark:text-[#E9B78F]" />
              <div>
                <p className="font-semibold">
                  {user?.role === 'admin'
                    ? 'Maintenance Mode is currently ENABLED (Admin bypass active)'
                    : 'Scheduled Platform Maintenance'}
                </p>
                <p className="mt-0.5 text-[#876A55] dark:text-[#C5A58C]">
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
            className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-12 bg-[#FFF9F2]/95 dark:bg-[#302016]/95 backdrop-blur-md border-t border-[#E8D3BF] dark:border-[#57402F] grid grid-cols-4 px-2"
          >
            {mobileQuickTabs.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`flex flex-col items-center justify-center min-h-[44px] gap-0.5 text-[10px] font-medium cursor-pointer ${
                    active
                      ? 'text-[#A95025] dark:text-[#D77A42] font-semibold'
                      : 'text-[#876A55] dark:text-[#C5A58C]'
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
