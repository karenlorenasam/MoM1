import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { DashboardLayout } from './layouts/DashboardLayout';
import { LandingPage } from './pages/LandingPage';
import { Login } from './pages/Login';
import { AdminDashboard } from './pages/AdminDashboard';
import { OrganizerDashboard } from './pages/OrganizerDashboard';
import { ParticipantDashboard } from './pages/ParticipantDashboard';
import { Templates } from './pages/Templates';
import { SwaggerDocs } from './pages/SwaggerDocs';
import { ZoomConnect } from './pages/ZoomConnect';
import { LiveMeetingRoom } from './pages/LiveMeetingRoom';
import { MomWorkspace } from './pages/MomWorkspace';

// Helper component for role-protected route validation
const ProtectedRoute: React.FC<{ children: React.ReactNode; allowedRoles: string[] }> = ({ children, allowedRoles }) => {
  const { user, loading } = useAuth();

  if (loading) return null;

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    // If not allowed, redirect to their role's dashboard
    if (user.role === 'Admin') return <Navigate to="/admin" replace />;
    if (user.role === 'Meeting Organizer') return <Navigate to="/organizer" replace />;
    return <Navigate to="/participant" replace />;
  }

  return <DashboardLayout>{children}</DashboardLayout>;
};

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <Router>
          <Routes>
            {/* Premium Public Landing Page */}
            <Route path="/" element={<LandingPage />} />

            {/* Public authentication page */}
            <Route path="/login" element={<Login />} />

            {/* Protected dashboard modules */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['Admin']}>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />
            
            <Route
              path="/organizer"
              element={
                <ProtectedRoute allowedRoles={['Meeting Organizer', 'Admin']}>
                  <OrganizerDashboard />
                </ProtectedRoute>
              }
            />

            <Route
              path="/participant"
              element={
                <ProtectedRoute allowedRoles={['Participant', 'Meeting Organizer', 'Admin']}>
                  <ParticipantDashboard />
                </ProtectedRoute>
              }
            />

            <Route
              path="/templates"
              element={
                <ProtectedRoute allowedRoles={['Meeting Organizer', 'Admin']}>
                  <Templates />
                </ProtectedRoute>
              }
            />

            <Route
              path="/docs"
              element={
                <ProtectedRoute allowedRoles={['Admin']}>
                  <SwaggerDocs />
                </ProtectedRoute>
              }
            />

            {/* Zoom / Live Meeting Routes */}
            <Route
              path="/organizer/zoom-connect"
              element={
                <ProtectedRoute allowedRoles={['Meeting Organizer', 'Admin']}>
                  <ZoomConnect />
                </ProtectedRoute>
              }
            />

            <Route
              path="/organizer/live/:id"
              element={
                <ProtectedRoute allowedRoles={['Meeting Organizer', 'Admin']}>
                  <LiveMeetingRoom />
                </ProtectedRoute>
              }
            />

            <Route
              path="/mom/:id"
              element={
                <ProtectedRoute allowedRoles={['Meeting Organizer', 'Admin']}>
                  <MomWorkspace />
                </ProtectedRoute>
              }
            />

            {/* Root catch-alls */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Router>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
