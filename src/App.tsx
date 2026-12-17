import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, getRoleDashboardPath, useAuth } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { VerifyEmailPage } from './pages/VerifyEmailPage';
import { AuthActionPage } from './pages/AuthActionPage';
import { PetOwnerDashboard } from './pages/dashboards/PetOwnerDashboard';
import { VeterinarianDashboard } from './pages/dashboards/VeterinarianDashboard';
import { BusinessDashboard } from './pages/dashboards/BusinessDashboard';
import { AdminDashboard } from './pages/dashboards/AdminDashboard';
import { PublicBusinessProfilePage } from './pages/PublicBusinessProfilePage';

function RoleRedirect() {
  const { profile } = useAuth();
  if (!profile) {
    return <Navigate to="/login" replace />;
  }
  return <Navigate to={getRoleDashboardPath(profile.user.role)} replace />;
}

export default function App() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          {mapsQuotaExceeded && (
            <div
              role="alert"
              className="sticky top-0 z-[100] bg-[#A95025] text-[#FFF9F2] px-4 py-2.5 text-xs sm:text-sm flex items-center justify-between gap-3 shadow-md"
            >
              <span>
                Google Maps Platform map tiles or external search reached its request quota for now.
                Verified PetOo veterinarians and registered pet-care businesses remain available in
                list view.
              </span>
              <button
                type="button"
                onClick={() => setMapsQuotaExceeded(false)}
                className="px-2.5 py-1 rounded-lg bg-[#FFF9F2]/20 hover:bg-[#FFF9F2]/30 font-semibold shrink-0 cursor-pointer transition-colors"
              >
                Dismiss
              </button>
            </div>
          )}
          <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/auth/action" element={<AuthActionPage />} />
          <Route path="/businesses/:businessId" element={<PublicBusinessProfilePage />} />

          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <RoleRedirect />
              </ProtectedRoute>
            }
          />

          <Route
            path="/dashboard/owner/*"
            element={
              <ProtectedRoute allowedRoles={['pet_owner']}>
                <PetOwnerDashboard />
              </ProtectedRoute>
            }
          />

          <Route
            path="/dashboard/vet/*"
            element={
              <ProtectedRoute allowedRoles={['veterinarian']}>
                <VeterinarianDashboard />
              </ProtectedRoute>
            }
          />

          <Route
            path="/dashboard/business/*"
            element={
              <ProtectedRoute allowedRoles={['business_owner']} allowBusinessStaff>
                <BusinessDashboard />
              </ProtectedRoute>
            }
          />

          <Route
            path="/dashboard/admin/*"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
