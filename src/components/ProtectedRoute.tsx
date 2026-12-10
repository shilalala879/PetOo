import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { getRoleDashboardPath, useAuth } from '../context/AuthContext';
import type { UserRole } from '../types/petoo';

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: UserRole[];
  requireEmailVerification?: boolean;
}

export function ProtectedRoute({
  children,
  allowedRoles,
  requireEmailVerification = true,
}: ProtectedRouteProps) {
  const { firebaseUser, profile, loading, error, refreshProfile, signOutUser } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAFBF9] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8 text-center">
          <div className="w-8 h-8 border-2 border-teal-700 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="font-display text-base font-semibold text-slate-900">
            Verifying your PetOo session
          </p>
          <p className="text-sm text-slate-500 mt-1">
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

  if (!profile) {
    return (
      <div className="min-h-screen bg-[#FAFBF9] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Account sync needed
          </h2>
          <p className="text-sm text-slate-600 mt-2">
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
              className="px-4 py-2 text-sm font-medium border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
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
      <div className="min-h-screen bg-[#FAFBF9] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-red-200 rounded-2xl p-8">
          <h2 className="font-display text-lg font-semibold text-red-900">
            Account Suspended
          </h2>
          <p className="text-sm text-slate-600 mt-2">
            Your PetOo account is currently suspended. Contact platform support for assistance.
          </p>
          <button
            type="button"
            onClick={() => signOutUser()}
            className="mt-6 px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  if (allowedRoles && !allowedRoles.includes(profile.user.role)) {
    return <Navigate to={getRoleDashboardPath(profile.user.role)} replace />;
  }

  return <>{children}</>;
}
