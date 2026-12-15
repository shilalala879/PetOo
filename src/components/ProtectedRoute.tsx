import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { CompleteRoleSetupCard } from './CompleteRoleSetupCard';
import { getRoleDashboardPath, useAuth } from '../context/AuthContext';
import { fetchPublicPlatformConfig } from '../lib/adminPlatformApi';
import type { PublicPlatformConfig, UserRole } from '../types/petoo';

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: UserRole[];
  allowBusinessStaff?: boolean;
  requireEmailVerification?: boolean;
}

export function ProtectedRoute({
  children,
  allowedRoles,
  allowBusinessStaff = false,
  requireEmailVerification = true,
}: ProtectedRouteProps) {
  const {
    firebaseUser,
    profile,
    loading,
    error,
    needsRoleSelection,
    refreshProfile,
    signOutUser,
  } = useAuth();
  const location = useLocation();
  const [publicConfig, setPublicConfig] = useState<PublicPlatformConfig | null>(null);

  useEffect(() => {
    let active = true;
    fetchPublicPlatformConfig()
      .then((cfg) => {
        if (active) setPublicConfig(cfg);
      })
      .catch(() => {
        // Non-blocking if public config check temporarily fails
      });
    return () => {
      active = false;
    };
  }, [location.pathname]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAFBF9] dark:bg-[#0B1120] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center">
          <div className="w-8 h-8 border-2 border-teal-700 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Verifying your PetOo session
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Loading your account permissions and workspace...
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (requireEmailVerification && !firebaseUser.emailVerified) {
    return <Navigate to="/verify-email" replace />;
  }

  if (!profile && needsRoleSelection) {
    return (
      <div className="min-h-screen bg-[#FAFBF9] dark:bg-[#0B1120] flex items-center justify-center p-6">
        <CompleteRoleSetupCard />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-[#FAFBF9] dark:bg-[#0B1120] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-8">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Account sync needed
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
            {error || 'We could not load your profile from the main PetOo database.'}
          </p>
          <div className="mt-6 flex items-center gap-3">
            <button
              type="button"
              onClick={() => refreshProfile()}
              className="px-4 py-2 text-sm font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 transition-colors cursor-pointer"
            >
              Retry Connection
            </button>
            <button
              type="button"
              onClick={() => signOutUser()}
              className="px-4 py-2 text-sm font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (profile.user.accountStatus === 'suspended') {
    return (
      <div className="min-h-screen bg-[#FAFBF9] dark:bg-[#0B1120] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white dark:bg-[#111827] border border-red-200 dark:border-red-900 rounded-2xl p-8">
          <h2 className="font-display text-lg font-semibold text-red-900 dark:text-red-300">
            Account Suspended
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
            Your PetOo account is currently suspended. Contact platform support for assistance.
          </p>
          <button
            type="button"
            onClick={() => signOutUser()}
            className="mt-6 px-4 py-2 text-sm font-medium bg-slate-900 dark:bg-slate-700 text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  if (publicConfig?.maintenanceMode.enabled && profile.user.role !== 'admin') {
    return (
      <div className="min-h-screen bg-[#FAFBF9] dark:bg-[#0B1120] flex items-center justify-center p-6">
        <div className="w-full max-w-lg bg-white dark:bg-[#111827] border border-amber-200 dark:border-amber-900 rounded-2xl p-8 space-y-4">
          <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
            Scheduled Maintenance
          </p>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
            {publicConfig.appName} is temporarily in maintenance mode
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {publicConfig.maintenanceMode.message}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Need urgent assistance? Contact {publicConfig.supportEmail}.
          </p>
          <div className="pt-2 flex items-center gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-xs font-semibold bg-teal-700 text-white rounded-lg hover:bg-teal-800 cursor-pointer"
            >
              Check Again
            </button>
            <button
              type="button"
              onClick={() => signOutUser()}
              className="px-4 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const hasRoleAccess =
    !allowedRoles ||
    allowedRoles.includes(profile.user.role) ||
    (allowBusinessStaff && Boolean(profile.businessStaffMembership));

  if (!hasRoleAccess) {
    return <Navigate to={getRoleDashboardPath(profile.user.role)} replace />;
  }

  return <>{children}</>;
}
