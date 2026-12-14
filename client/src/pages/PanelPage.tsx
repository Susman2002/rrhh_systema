import { Alert, Button, Card, Space, Spin, Tag, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, apiFetch, type SessionUser } from '../api/client';

type PanelType = 'usuario' | 'aprobador' | 'rrhh' | 'admin';

type PanelResponse = {
  panel: string;
  message: string;
  user: SessionUser;
};

const panelConfig: Record<
  PanelType,
  {
    title: string;
    description: string;
  }
> = {
  usuario: {
    title: 'Panel de funcionario',
    description: 'Información personal y funciones habilitadas para tu cuenta.',
  },
  aprobador: {
    title: 'Panel de aprobador',
    description: 'Funciones de revisión para el personal a tu cargo.',
  },
  rrhh: {
    title: 'Panel operativo de RRHH',
    description: 'Funciones operativas de Recursos Humanos.',
  },
  admin: {
    title: 'Panel de administración',
    description: 'Funciones administrativas del sistema.',
  },
};

export default function PanelPage({ tipo }: { tipo: PanelType }) {
  const [data, setData] = useState<PanelResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    setLoading(true);
    setError(null);
    setData(null);

    apiFetch<PanelResponse>(`/api/panel/${tipo}`)
      .then((response) => {
        if (active) {
          setData(response);
        }
      })
      .catch((fallo: unknown) => {
        if (!active) {
          return;
        }

        if (fallo instanceof ApiError) {
          setError(fallo.message);
        } else {
          setError('No se pudo cargar el panel.');
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [tipo]);

  const config = panelConfig[tipo];

  return (
    <main className="page-shell">
      <Space direction="vertical" size="large" style={{ width: '100%' }}>
        <div>
          <Typography.Title level={2} style={{ marginBottom: 4 }}>
            {config.title}
          </Typography.Title>
          <Typography.Text type="secondary">{config.description}</Typography.Text>
        </div>

        <Card>
          {loading && <Spin />}

          {!loading && error && (
            <Alert
              type="error"
              showIcon
              message="No se pudo cargar el panel"
              description={error}
            />
          )}

          {!loading && data && (
            <Space direction="vertical" size="middle">
              <Alert type="success" showIcon message={data.message} />
              <div>
                <Typography.Text type="secondary">Usuario autenticado</Typography.Text>
                <div>
                  {data.user.nombres} {data.user.apellidos} ({data.user.username})
                </div>
              </div>
              <div>
                <Typography.Text type="secondary">Roles habilitados</Typography.Text>
                <div style={{ marginTop: 8 }}>
                  <Space>
                    {data.user.roles.map((role) => (
                      <Tag color="blue" key={role}>
                        {role}
                      </Tag>
                    ))}
                  </Space>
                </div>
              </div>
            </Space>
          )}
        </Card>

        <Link to="/">
          <Button>Volver al inicio</Button>
        </Link>
      </Space>
    </main>
  );
}
