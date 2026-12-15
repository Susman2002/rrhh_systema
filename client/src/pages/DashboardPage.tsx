import { Alert, Card, Col, Row, Space, Tag, Typography } from 'antd';
import { Link } from 'react-router-dom';
import type { RoleCode } from '../api/client';
import { useAuth } from '../auth/AuthProvider';

const roleLabels: Record<RoleCode, string> = {
  USER: 'Funcionario',
  USER_APROBADOR: 'Aprobador',
  USER_RRHH: 'Recursos Humanos',
  ADMIN: 'Administrador',
};

const roleColors: Record<RoleCode, string> = {
  USER: 'blue',
  USER_APROBADOR: 'gold',
  USER_RRHH: 'green',
  ADMIN: 'red',
};

const panels: Array<{
  role: RoleCode;
  path: string;
  title: string;
  description: string;
}> = [
  {
    role: 'USER',
    path: '/panel/usuario',
    title: 'Panel de funcionario',
    description: 'Acceso a la información personal y a las funciones del funcionario.',
  },
  {
    role: 'USER_APROBADOR',
    path: '/panel/aprobador',
    title: 'Panel de aprobador',
    description: 'Acceso a la revisión y aprobación de solicitudes del personal a cargo.',
  },
  {
    role: 'USER_RRHH',
    path: '/panel/rrhh',
    title: 'Panel operativo de RRHH',
    description: 'Acceso a las tareas operativas de Recursos Humanos.',
  },
  {
    role: 'ADMIN',
    path: '/panel/admin',
    title: 'Panel de administración',
    description: 'Acceso a la administración general del sistema.',
  },
];

export default function DashboardPage() {
  const { user } = useAuth();

  if (!user) {
    return null;
  }

  const availablePanels = panels.filter((panel) => user.roles.includes(panel.role));
  const puedeGestionarEstructura = user.roles.some(
    (role) => role === 'ADMIN' || role === 'USER_RRHH',
  );
  const puedeGestionarPersonas = puedeGestionarEstructura;
  const esAdmin = user.roles.includes('ADMIN');

  return (
    <main className="page-shell">
      <Space direction="vertical" size="large" style={{ width: '100%' }}>
        <div>
          <Typography.Title level={2} style={{ margin: 0 }}>
            Sistema de Recursos Humanos
          </Typography.Title>
          <Typography.Text type="secondary">
            Sesión de {user.nombres} {user.apellidos}
          </Typography.Text>
        </div>

        <Card title="Mi cuenta">
          <Space direction="vertical" size="middle">
            <Space size="large">
              <div>
                <Typography.Text type="secondary">Usuario</Typography.Text>
                <div>{user.username}</div>
              </div>
              <div>
                <Typography.Text type="secondary">Cargo</Typography.Text>
                <div>{user.cargo}</div>
              </div>
              <div>
                <Typography.Text type="secondary">Departamento</Typography.Text>
                <div>{user.departamento.nombre}</div>
              </div>
            </Space>
            <div>
              <Typography.Text type="secondary">Roles asignados</Typography.Text>
              <div style={{ marginTop: 8 }}>
                <Space>
                  {user.roles.map((role) => (
                    <Tag color={roleColors[role]} key={role}>
                      {roleLabels[role]}
                    </Tag>
                  ))}
                </Space>
              </div>
            </div>
          </Space>
        </Card>

        <div>
          <Typography.Title level={3}>Paneles disponibles</Typography.Title>
          {availablePanels.length === 0 ? (
            <Alert
              type="info"
              showIcon
              message="Tu cuenta no tiene paneles adicionales asignados."
            />
          ) : (
            <Row gutter={[16, 16]}>
              {availablePanels.map((panel) => (
                <Col xs={24} md={12} key={panel.path}>
                  <Card
                    title={panel.title}
                    extra={<Link to={panel.path}>Abrir</Link>}
                    hoverable
                  >
                    <Typography.Paragraph style={{ marginBottom: 0 }}>
                      {panel.description}
                    </Typography.Paragraph>
                  </Card>
                </Col>
              ))}
            </Row>
          )}
        </div>

        {puedeGestionarPersonas && (
          <div>
            <Typography.Title level={3}>Personas</Typography.Title>
            <Row gutter={[16, 16]}>
              <Col xs={24} md={12}>
                <Card
                  title="Funcionarios"
                  extra={<Link to="/personas/usuarios">Abrir</Link>}
                  hoverable
                >
                  <Typography.Paragraph style={{ marginBottom: 0 }}>
                    Registra funcionarios, administra roles, estado de las cuentas
                    y asignaciones de superior y horario.
                  </Typography.Paragraph>
                </Card>
              </Col>
              {esAdmin && (
                <Col xs={24} md={12}>
                  <Card
                    title="Importaciones"
                    extra={<Link to="/personas/importaciones">Abrir</Link>}
                    hoverable
                  >
                    <Typography.Paragraph style={{ marginBottom: 0 }}>
                      Carga masiva de departamentos, horarios y funcionarios desde
                      archivos CSV o XLSX.
                    </Typography.Paragraph>
                  </Card>
                </Col>
              )}
            </Row>
          </div>
        )}

        {puedeGestionarEstructura && (
          <div>
            <Typography.Title level={3}>Estructura organizacional</Typography.Title>
            <Row gutter={[16, 16]}>
              <Col xs={24} md={12}>
                <Card
                  title="Departamentos"
                  extra={<Link to="/estructura/departamentos">Abrir</Link>}
                  hoverable
                >
                  <Typography.Paragraph style={{ marginBottom: 0 }}>
                    Administra departamentos, departamentos padre y su estado.
                  </Typography.Paragraph>
                </Card>
              </Col>
              <Col xs={24} md={12}>
                <Card
                  title="Jerarquía"
                  extra={<Link to="/estructura/jerarquia">Abrir</Link>}
                  hoverable
                >
                  <Typography.Paragraph style={{ marginBottom: 0 }}>
                    Asigna superiores inmediatos y consulta subordinados.
                  </Typography.Paragraph>
                </Card>
              </Col>
            </Row>
          </div>
        )}

        {puedeGestionarEstructura && (
          <div>
            <Typography.Title level={3}>Tiempo y escalas</Typography.Title>
            <Row gutter={[16, 16]}>
              <Col xs={24} md={12}>
                <Card
                  title="Horarios"
                  extra={<Link to="/tiempo/horarios">Abrir</Link>}
                  hoverable
                >
                  <Typography.Paragraph style={{ marginBottom: 0 }}>
                    Administra jornadas, días laborables y asignaciones con historial.
                  </Typography.Paragraph>
                </Card>
              </Col>
              <Col xs={24} md={12}>
                <Card
                  title="Gestión anual"
                  extra={<Link to="/tiempo/gestiones">Abrir</Link>}
                  hoverable
                >
                  <Typography.Paragraph style={{ marginBottom: 0 }}>
                    Configura los ciclos administrativos y su estado.
                  </Typography.Paragraph>
                </Card>
              </Col>
              <Col xs={24} md={12}>
                <Card
                  title="Feriados"
                  extra={<Link to="/tiempo/feriados">Abrir</Link>}
                  hoverable
                >
                  <Typography.Paragraph style={{ marginBottom: 0 }}>
                    Mantén el calendario oficial de fechas no laborables.
                  </Typography.Paragraph>
                </Card>
              </Col>
              <Col xs={24} md={12}>
                <Card
                  title="Escalas CAS"
                  extra={<Link to="/tiempo/escalas">Abrir</Link>}
                  hoverable
                >
                  <Typography.Paragraph style={{ marginBottom: 0 }}>
                    Consulta los tramos confirmados y administra su estado.
                  </Typography.Paragraph>
                </Card>
              </Col>
            </Row>
          </div>
        )}
      </Space>
    </main>
  );
}
