import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from 'react-query';
import { Toaster } from 'react-hot-toast';

import { AuthProvider, useAuth } from './contexts/AuthContext';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import Dashboard from './pages/Dashboard';
import BinMapPage from './pages/BinMapPage';
import FleetPage from './pages/FleetPage';
import SchedulingPage from './pages/SchedulingPage';
import CollectionsPage from './pages/CollectionsPage';
import CitizenReportsPage from './pages/CitizenReportsPage';
import AnalyticsPage from './pages/AnalyticsPage';
import DriverTaskPage from './pages/DriverTaskPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 2, staleTime: 30000 },
  },
});

function PrivateRoute({ children, roles }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return <div className="loading-screen"><div className="spinner" /></div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return children;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Toaster position="top-right" toastOptions={{ duration: 4000 }} />
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="dashboard" element={<Dashboard />} />
              <Route path="bins" element={<BinMapPage />} />
              <Route path="fleet" element={<PrivateRoute roles={['admin','operations_manager','dispatcher']}><FleetPage /></PrivateRoute>} />
              <Route path="scheduling" element={<PrivateRoute roles={['admin','operations_manager','dispatcher']}><SchedulingPage /></PrivateRoute>} />
              <Route path="collections" element={<CollectionsPage />} />
              <Route path="reports" element={<CitizenReportsPage />} />
              <Route path="analytics" element={<PrivateRoute roles={['admin','operations_manager']}><AnalyticsPage /></PrivateRoute>} />
              <Route path="my-tasks" element={<PrivateRoute roles={['driver']}><DriverTaskPage /></PrivateRoute>} />
            </Route>
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
