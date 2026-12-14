import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import DashboardPage from './pages/DashboardPage';
import LoginPage from './pages/LoginPage';
import PanelPage from './pages/PanelPage';

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/panel/usuario"
          element={
            <ProtectedRoute>
              <PanelPage tipo="usuario" />
            </ProtectedRoute>
          }
        />
        <Route
          path="/panel/aprobador"
          element={
            <ProtectedRoute roles={['USER_APROBADOR']}>
              <PanelPage tipo="aprobador" />
            </ProtectedRoute>
          }
        />
        <Route
          path="/panel/rrhh"
          element={
            <ProtectedRoute roles={['USER_RRHH']}>
              <PanelPage tipo="rrhh" />
            </ProtectedRoute>
          }
        />
        <Route
          path="/panel/admin"
          element={
            <ProtectedRoute roles={['ADMIN']}>
              <PanelPage tipo="admin" />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  );
}
