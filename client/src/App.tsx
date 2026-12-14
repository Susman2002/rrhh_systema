import { useEffect, useState } from 'react';
import { Alert, Card, Space, Tag, Typography } from 'antd';

type EstadoApi = {
  status: string;
  database: string;
  timestamp: string;
};

export default function App() {
  const [estado, setEstado] = useState<EstadoApi | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then(async (respuesta) => {
        const datos = await respuesta.json();
        if (!respuesta.ok) {
          throw new Error(datos.message ?? 'No se pudo conectar con la API');
        }
        setEstado(datos);
      })
      .catch((fallo: Error) => setError(fallo.message));
  }, []);

  return (
    <main style={{ maxWidth: 720, margin: '64px auto', padding: '0 24px' }}>
      <Space direction="vertical" size="large" style={{ width: '100%' }}>
        <div>
          <Typography.Title level={2} style={{ marginBottom: 4 }}>
            Sistema de Recursos Humanos
          </Typography.Title>
          <Typography.Text type="secondary">
            Etapa 1 — base del proyecto
          </Typography.Text>
        </div>

        <Card title="Estado de la plataforma">
          {error && (
            <Alert
              type="error"
              showIcon
              message="API o base de datos no disponible"
              description={error}
            />
          )}

          {!error && !estado && (
            <Typography.Text>Verificando conexión...</Typography.Text>
          )}

          {estado && (
            <Space direction="vertical" size="middle">
              <Space>
                <Typography.Text>API:</Typography.Text>
                <Tag color="green">{estado.status}</Tag>
              </Space>
              <Space>
                <Typography.Text>Base de datos:</Typography.Text>
                <Tag color={estado.database === 'up' ? 'green' : 'red'}>
                  {estado.database}
                </Tag>
              </Space>
              <Typography.Text type="secondary">
                {estado.timestamp}
              </Typography.Text>
            </Space>
          )}
        </Card>
      </Space>
    </main>
  );
}
