import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AppShell } from './layouts/AppShell';
import { LoadingScreen } from './components/ui';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { DashboardPage } from './pages/DashboardPage';
import { UploadReportPage } from './pages/UploadReportPage';
import { ReportReviewPage } from './pages/ReportReviewPage';
import { AccountsPage } from './pages/AccountsPage';
import { CardPickerPage } from './pages/CardPickerPage';
import { PaydaySplitPage } from './pages/PaydaySplitPage';
import { PlannerPage } from './pages/PlannerPage';
import { CalendarPage } from './pages/CalendarPage';
import { CoachPage } from './pages/CoachPage';
import { VerificationPage } from './pages/VerificationPage';
import { DisputesPage } from './pages/DisputesPage';
import { SettingsPage } from './pages/SettingsPage';
import { PrivacyPage } from './pages/PrivacyPage';

const ProtectedRoute: React.FC<{ children: React.ReactElement }> = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <LoadingScreen label="Restoring secure session…" />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return children;
};

const FallbackRedirect: React.FC = () => {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <LoadingScreen label="Loading…" />;
  return <Navigate to={isAuthenticated ? '/dashboard' : '/'} replace />;
};

class RouteErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected UI error' };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 32, maxWidth: 560, margin: '64px auto', textAlign: 'center', fontFamily: 'var(--font-sans)' }}>
          <h2 style={{ marginBottom: 8 }}>Something went wrong loading this view</h2>
          <p style={{ color: 'var(--color-text-secondary)', marginBottom: 16 }}>{this.state.message}</p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, message: '' });
              window.location.href = '/dashboard';
            }}
            style={{ padding: '10px 18px', borderRadius: 10, border: '1px solid var(--color-border-strong)', background: 'var(--color-accent)', color: 'var(--color-accent-text)', cursor: 'pointer', fontWeight: 600 }}
          >
            Return to Dashboard
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <RouteErrorBoundary>
              <Routes>
            {/* Public routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />

            {/* Authenticated workspace routes */}
            <Route
              element={
                <ProtectedRoute>
                  <AppShell />
                </ProtectedRoute>
              }
            >
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/reports/upload" element={<UploadReportPage />} />
              <Route path="/reports/review" element={<ReportReviewPage />} />
              <Route path="/accounts" element={<AccountsPage />} />
              <Route path="/card-picker" element={<CardPickerPage />} />
              <Route path="/payday-split" element={<PaydaySplitPage />} />
              <Route path="/planner" element={<PlannerPage />} />
              <Route path="/calendar" element={<CalendarPage />} />
              <Route path="/coach" element={<CoachPage />} />
              <Route path="/verification" element={<VerificationPage />} />
              <Route path="/disputes" element={<DisputesPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
            </Route>

                <Route path="*" element={<FallbackRedirect />} />
              </Routes>
            </RouteErrorBoundary>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
};

export default App;
