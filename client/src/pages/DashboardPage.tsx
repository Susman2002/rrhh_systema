import { Alert, Button, Card, Col, Row, Space, Tag, Typography } from 'antd';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);

  if (!user) {
    return null;
  }

  const availablePanels = panels.filter((panel) => user.roles.includes(panel.role));

  const handleLogout = async () => {
    setLoggingOut(true);

    try {
      await logout();
    } finally {
      navigate('/login', { replace: true });
      setLoggingOut(false);
    }
  };

  return (
    <main className="page-shell">
      <Space direction="vertical" size="large" style={{ width: '100%' }}>
        <Row justify="space-between" align="middle" gutter={[16, 16]}>
          <Col>
            <Typography.Title level={2} style={{ margin: 0 }}>
              Sistema de Recursos Humanos
            </Typography.Title>
            <Typography.Text type="secondary">
              Sesión de {user.nombres} {user.apellidos}
            </Typography.Text>
          </Col>
          <Col>
            <Button onClick={handleLogout} loading={loggingOut}>
              Cerrar sesión
            </Button>
          </Col>
        </Row>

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
      </Space>
    </main>
  );
}
