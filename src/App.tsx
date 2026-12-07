import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/AppShell';
import { LandingPage } from './pages/LandingPage';
import { ForgotPasswordPage, LoginPage, SignupPage } from './pages/AuthPages';
import { OnboardingPage } from './pages/OnboardingPage';
import { StudentHomePage } from './pages/StudentHomePage';
import { MySpacePage } from './pages/MySpacePage';
import { MyBoxPage } from './pages/MyBoxPage';
import { ClassCanvasPage } from './pages/ClassCanvasPage';
import { ThreadDetailPage } from './pages/ThreadDetailPage';
import { SharedBoxDetailPage, SharedBoxesListPage } from './pages/SharedBoxPages';
import { NotificationsPage, ProfilePage, SettingsPage } from './pages/NotificationsProfileSettingsPages';
import { IdeaLandscapePage } from './pages/IdeaLandscapePage';
import { IdeaEvolutionPage } from './pages/IdeaEvolutionPage';
import { SaathiCubeLogo } from './components/SaathiLogo';

const RequireAuth: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loadingAuth } = useApp();
  if (loadingAuth) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#FAF9F6] dark:bg-[#0E1117] gap-3">
        <SaathiCubeLogo size={64} animated showOrbit />
        <p className="text-[13.5px] text-[#697386] dark:text-[#94A3B8]">Loading Saathi workspace…</p>
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
};

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route
            path="/onboarding"
            element={
              <RequireAuth>
                <OnboardingPage />
              </RequireAuth>
            }
          />

          <Route
            path="/app"
            element={
              <RequireAuth>
                <AppShell />
              </RequireAuth>
            }
          >
            <Route index element={<StudentHomePage />} />
            <Route path="my-space" element={<MySpacePage />} />
            <Route path="my-box" element={<MyBoxPage />} />
            <Route path="courses/:courseId" element={<ClassCanvasPage />} />
            <Route path="courses/:courseId/posts/:postId" element={<ThreadDetailPage />} />
            <Route path="landscape" element={<IdeaLandscapePage />} />
            <Route path="evolution" element={<IdeaEvolutionPage />} />
            <Route path="shared-boxes" element={<SharedBoxesListPage />} />
            <Route path="shared-boxes/:boxId" element={<SharedBoxDetailPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
