import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from './components/AppLayout';
import ProtectedRoute from './components/ProtectedRoute';
import CambiarPasswordPage from './pages/CambiarPasswordPage';
import DashboardPage from './pages/DashboardPage';
import DepartamentosPage from './pages/DepartamentosPage';
import EscalasPage from './pages/EscalasPage';
import FeriadosPage from './pages/FeriadosPage';
import GestionesPage from './pages/GestionesPage';
import HorariosPage from './pages/HorariosPage';
import ImportacionesPage from './pages/ImportacionesPage';
import JerarquiaPage from './pages/JerarquiaPage';
import LoginPage from './pages/LoginPage';
import PanelPage from './pages/PanelPage';
import UsuariosPage from './pages/UsuariosPage';

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          element={
            <ProtectedRoute permitirCambioPassword>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route
            index
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/panel/usuario"
            element={
              <ProtectedRoute roles={['USER']}>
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
          <Route
            path="/cuenta/contrasena"
            element={
              <ProtectedRoute permitirCambioPassword>
                <CambiarPasswordPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/personas/usuarios"
            element={
              <ProtectedRoute roles={['ADMIN', 'USER_RRHH']}>
                <UsuariosPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/personas/importaciones"
            element={
              <ProtectedRoute roles={['ADMIN']}>
                <ImportacionesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/estructura/departamentos"
            element={
              <ProtectedRoute roles={['ADMIN', 'USER_RRHH']}>
                <DepartamentosPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/estructura/jerarquia"
            element={
              <ProtectedRoute roles={['ADMIN', 'USER_RRHH']}>
                <JerarquiaPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/tiempo/horarios"
            element={
              <ProtectedRoute roles={['ADMIN', 'USER_RRHH']}>
                <HorariosPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/tiempo/gestiones"
            element={
              <ProtectedRoute roles={['ADMIN', 'USER_RRHH']}>
                <GestionesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/tiempo/feriados"
            element={
              <ProtectedRoute roles={['ADMIN', 'USER_RRHH']}>
                <FeriadosPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/tiempo/escalas"
            element={
              <ProtectedRoute roles={['ADMIN', 'USER_RRHH']}>
                <EscalasPage />
              </ProtectedRoute>
            }
          />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  );
}
