import { Drawer, Tooltip } from 'antd';
import type { LucideIcon } from 'lucide-react';
import {
  Briefcase,
  Building2,
  CalendarOff,
  CalendarRange,
  ChevronRight,
  Clock,
  House,
  KeyRound,
  Landmark,
  LogOut,
  Menu,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Scale,
  ShieldCheck,
  Upload,
  UserCheck,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import type { RoleCode } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import '../layout.css';

type NavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  roles?: RoleCode[];
  end?: boolean;
};

type NavSection = {
  key: string;
  title: string;
  items: NavItem[];
};

const COLLAPSE_STORAGE_KEY = 'rrhh.sidebar.colapsado';
const MOBILE_QUERY = '(max-width: 991px)';

const roleLabels: Record<RoleCode, string> = {
  USER: 'Funcionario',
  USER_APROBADOR: 'Aprobador',
  USER_RRHH: 'Recursos Humanos',
  ADMIN: 'Administrador',
};

const paginas: Record<string, string> = {
  '/': 'Inicio',
  '/panel/usuario': 'Panel de funcionario',
  '/panel/aprobador': 'Panel de aprobador',
  '/panel/rrhh': 'Panel operativo de RRHH',
  '/panel/admin': 'Panel de administración',
  '/personas/usuarios': 'Funcionarios',
  '/personas/importaciones': 'Importaciones',
  '/estructura/departamentos': 'Departamentos',
  '/estructura/jerarquia': 'Jerarquía',
  '/tiempo/horarios': 'Horarios',
  '/tiempo/gestiones': 'Gestión anual',
  '/tiempo/feriados': 'Feriados',
  '/tiempo/escalas': 'Escalas CAS',
  '/cuenta/contrasena': 'Cambiar contraseña',
};

function leerColapsado(): boolean {
  try {
    return window.localStorage.getItem(COLLAPSE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function useEsMovil(): boolean {
  const [esMovil, setEsMovil] = useState(
    () => window.matchMedia(MOBILE_QUERY).matches,
  );

  useEffect(() => {
    const media = window.matchMedia(MOBILE_QUERY);
    const manejarCambio = (evento: MediaQueryListEvent) =>
      setEsMovil(evento.matches);

    media.addEventListener('change', manejarCambio);
    return () => media.removeEventListener('change', manejarCambio);
  }, []);

  return esMovil;
}

function construirSecciones(
  roles: RoleCode[],
  debeCambiarPassword: boolean,
): NavSection[] {
  const puedeGestionar = roles.some(
    (rol) => rol === 'ADMIN' || rol === 'USER_RRHH',
  );
  const esAdmin = roles.includes('ADMIN');

  const cuenta: NavSection = {
    key: 'cuenta',
    title: 'Cuenta',
    items: [
      {
        to: '/cuenta/contrasena',
        label: 'Cambiar contraseña',
        icon: KeyRound,
      },
    ],
  };

  if (debeCambiarPassword) {
    return [cuenta];
  }

  const todosLosPaneles: NavItem[] = [
    {
      to: '/panel/usuario',
      label: 'Panel de funcionario',
      icon: UserRound,
      roles: ['USER'],
    },
    {
      to: '/panel/aprobador',
      label: 'Panel de aprobador',
      icon: UserCheck,
      roles: ['USER_APROBADOR'],
    },
    {
      to: '/panel/rrhh',
      label: 'Panel operativo de RRHH',
      icon: Briefcase,
      roles: ['USER_RRHH'],
    },
    {
      to: '/panel/admin',
      label: 'Panel de administración',
      icon: ShieldCheck,
      roles: ['ADMIN'],
    },
  ];
  const paneles = todosLosPaneles.filter((item) =>
    item.roles?.some((rol) => roles.includes(rol)),
  );

  const secciones: NavSection[] = [
    {
      key: 'inicio',
      title: 'General',
      items: [{ to: '/', label: 'Inicio', icon: House, end: true }],
    },
  ];

  if (paneles.length > 0) {
    secciones.push({ key: 'paneles', title: 'Paneles', items: paneles });
  }

  if (puedeGestionar) {
    secciones.push({
      key: 'personas',
      title: 'Personas',
      items: [
        {
          to: '/personas/usuarios',
          label: 'Funcionarios',
          icon: Users,
        },
        ...(esAdmin
          ? [
              {
                to: '/personas/importaciones',
                label: 'Importaciones',
                icon: Upload,
              },
            ]
          : []),
      ],
    });

    secciones.push({
      key: 'estructura',
      title: 'Estructura',
      items: [
        {
          to: '/estructura/departamentos',
          label: 'Departamentos',
          icon: Building2,
        },
        {
          to: '/estructura/jerarquia',
          label: 'Jerarquía',
          icon: Network,
        },
      ],
    });

    secciones.push({
      key: 'tiempo',
      title: 'Tiempo y escalas',
      items: [
        { to: '/tiempo/horarios', label: 'Horarios', icon: Clock },
        {
          to: '/tiempo/gestiones',
          label: 'Gestión anual',
          icon: CalendarRange,
        },
        { to: '/tiempo/feriados', label: 'Feriados', icon: CalendarOff },
        { to: '/tiempo/escalas', label: 'Escalas CAS', icon: Scale },
      ],
    });
  }

  secciones.push(cuenta);

  return secciones;
}

type SidebarContentProps = {
  secciones: NavSection[];
  colapsado: boolean;
  onNavegar?: () => void;
  onCerrar?: () => void;
  onLogout: () => void;
  saliendo: boolean;
  usuario: {
    nombres: string;
    apellidos: string;
    username: string;
    roles: RoleCode[];
  };
};

function SidebarContent({
  secciones,
  colapsado,
  onNavegar,
  onCerrar,
  onLogout,
  saliendo,
  usuario,
}: SidebarContentProps) {
  const iniciales = `${usuario.nombres.charAt(0)}${usuario.apellidos.charAt(0)}`.toUpperCase();
  const rolPrincipal = usuario.roles[0] ? roleLabels[usuario.roles[0]] : '';

  return (
    <>
      <div className="app-sidebar__brand">
        <span className="app-sidebar__logo" aria-hidden="true">
          <Landmark size={20} />
        </span>
        <span className="app-sidebar__brand-text">
          <span className="app-sidebar__brand-title">RRHH</span>
          <span className="app-sidebar__brand-sub">Recursos Humanos</span>
        </span>
        {onCerrar && (
          <button
            type="button"
            className="app-sidebar__close"
            onClick={onCerrar}
            aria-label="Cerrar menú"
          >
            <X size={20} />
          </button>
        )}
      </div>

      <nav className="app-sidebar__nav" aria-label="Navegación principal">
        {secciones.map((seccion) => (
          <div className="app-nav-section" key={seccion.key}>
            {colapsado ? (
              <div className="app-nav-section__divider" aria-hidden="true" />
            ) : (
              <div className="app-nav-section__title">{seccion.title}</div>
            )}
            {seccion.items.map((item) => {
              const Icono = item.icon;

              return (
                <Tooltip
                  key={item.to}
                  title={colapsado ? item.label : ''}
                  placement="right"
                  mouseEnterDelay={0.15}
                >
                  <NavLink
                    to={item.to}
                    end={item.end}
                    onClick={onNavegar}
                    aria-label={item.label}
                    className={({ isActive }) =>
                      `app-nav-link${isActive ? ' is-active' : ''}`
                    }
                  >
                    <span className="app-nav-link__icon" aria-hidden="true">
                      <Icono size={20} strokeWidth={1.9} />
                    </span>
                    <span className="app-nav-link__label">{item.label}</span>
                  </NavLink>
                </Tooltip>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="app-sidebar__footer">
        {!colapsado && (
          <div className="app-sidebar__user">
            <span className="app-sidebar__avatar" aria-hidden="true">
              {iniciales}
            </span>
            <span className="app-sidebar__user-info">
              <span className="app-sidebar__user-name">
                {usuario.nombres} {usuario.apellidos}
              </span>
              <span className="app-sidebar__user-role">{rolPrincipal}</span>
            </span>
          </div>
        )}
        <Tooltip
          title={colapsado ? 'Cerrar sesión' : ''}
          placement="right"
          mouseEnterDelay={0.15}
        >
          <button
            type="button"
            className="app-logout-button"
            onClick={onLogout}
            disabled={saliendo}
            aria-label="Cerrar sesión"
          >
            <span className="app-nav-link__icon" aria-hidden="true">
              <LogOut size={20} strokeWidth={1.9} />
            </span>
            <span className="app-nav-link__label">
              {saliendo ? 'Cerrando sesión…' : 'Cerrar sesión'}
            </span>
          </button>
        </Tooltip>
      </div>
    </>
  );
}

export default function AppLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const esMovil = useEsMovil();
  const [colapsado, setColapsado] = useState(leerColapsado);
  const [drawerAbierto, setDrawerAbierto] = useState(false);
  const [saliendo, setSaliendo] = useState(false);

  useEffect(() => {
    setDrawerAbierto(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!esMovil) {
      setDrawerAbierto(false);
    }
  }, [esMovil]);

  if (!user) {
    return null;
  }

  const secciones = construirSecciones(user.roles, user.debe_cambiar_password);
  const tituloActual = paginas[location.pathname] ?? 'Inicio';
  const esInicio = location.pathname === '/';
  const iniciales = `${user.nombres.charAt(0)}${user.apellidos.charAt(0)}`.toUpperCase();

  const alternarColapsado = () => {
    setColapsado((actual) => {
      const siguiente = !actual;

      try {
        window.localStorage.setItem(COLLAPSE_STORAGE_KEY, siguiente ? '1' : '0');
      } catch {
        // Sin acceso a localStorage: el estado se mantiene solo en memoria.
      }

      return siguiente;
    });
  };

  const handleLogout = async () => {
    setSaliendo(true);

    try {
      await logout();
    } finally {
      navigate('/login', { replace: true });
      setSaliendo(false);
    }
  };

  const usuarioSidebar = {
    nombres: user.nombres,
    apellidos: user.apellidos,
    username: user.username,
    roles: user.roles,
  };

  return (
    <div className="app-shell">
      {!esMovil && (
        <aside
          className={`app-sidebar${colapsado ? ' is-collapsed' : ''}`}
          aria-label="Menú lateral"
        >
          <SidebarContent
            secciones={secciones}
            colapsado={colapsado}
            onLogout={() => void handleLogout()}
            saliendo={saliendo}
            usuario={usuarioSidebar}
          />
        </aside>
      )}

      {esMovil && (
        <Drawer
          open={drawerAbierto}
          onClose={() => setDrawerAbierto(false)}
          placement="left"
          width={280}
          closable={false}
          rootClassName="app-drawer"
          styles={{ body: { padding: 0, height: '100%', overflow: 'hidden' } }}
        >
          <aside className="app-sidebar app-sidebar--drawer" aria-label="Menú lateral">
            <SidebarContent
              secciones={secciones}
              colapsado={false}
              onNavegar={() => setDrawerAbierto(false)}
              onCerrar={() => setDrawerAbierto(false)}
              onLogout={() => void handleLogout()}
              saliendo={saliendo}
              usuario={usuarioSidebar}
            />
          </aside>
        </Drawer>
      )}

      <div className="app-main">
        <header className="app-topbar">
          <div className="app-topbar__left">
            {esMovil ? (
              <button
                type="button"
                className="app-icon-button"
                onClick={() => setDrawerAbierto(true)}
                aria-label="Abrir menú"
              >
                <Menu size={22} />
              </button>
            ) : (
              <button
                type="button"
                className="app-icon-button"
                onClick={alternarColapsado}
                aria-label={colapsado ? 'Expandir menú' : 'Contraer menú'}
                title={colapsado ? 'Expandir menú' : 'Contraer menú'}
              >
                {colapsado ? (
                  <PanelLeftOpen size={20} />
                ) : (
                  <PanelLeftClose size={20} />
                )}
              </button>
            )}

            <nav className="app-breadcrumb" aria-label="Ubicación">
              {esInicio ? (
                <span className="app-breadcrumb__current">Inicio</span>
              ) : (
                <>
                  <Link to="/" className="app-breadcrumb__link">
                    Inicio
                  </Link>
                  <ChevronRight
                    size={14}
                    className="app-breadcrumb__sep"
                    aria-hidden="true"
                  />
                  <span className="app-breadcrumb__current">{tituloActual}</span>
                </>
              )}
            </nav>
          </div>

          <div className="app-topbar__right">
            <span className="app-topbar__avatar" aria-hidden="true">
              {iniciales}
            </span>
            <span className="app-topbar__user">
              <span className="app-topbar__user-name">
                {user.nombres} {user.apellidos}
              </span>
              <span className="app-topbar__user-role">
                {user.roles[0] ? roleLabels[user.roles[0]] : 'Sin rol'}
              </span>
            </span>
          </div>
        </header>

        <div className="app-content" id="contenido-principal">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
