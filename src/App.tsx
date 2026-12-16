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
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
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
