import {
  Alert,
  Button,
  Card,
  Form,
  Input,
  message,
  Space,
  Typography,
} from 'antd';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError, cambiarPassword as cambiarPasswordRequest } from '../api/client';
import { useAuth } from '../auth/AuthProvider';

type CambiarPasswordValues = {
  password_actual: string;
  password_nueva: string;
  confirmar_password: string;
};

export default function CambiarPasswordPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user) {
    return null;
  }

  const onFinish = async (valores: CambiarPasswordValues) => {
    setEnviando(true);
    setError(null);

    try {
      await cambiarPasswordRequest(
        valores.password_actual,
        valores.password_nueva,
      );
      message.success('Contraseña actualizada. Inicia sesión nuevamente.');
      await logout().catch(() => undefined);
      navigate('/login', { replace: true });
    } catch (fallo) {
      setError(
        fallo instanceof ApiError
          ? fallo.message
          : 'No se pudo cambiar la contraseña. Intenta nuevamente.',
      );
    } finally {
      setEnviando(false);
    }
  };

  return (
    <main className="page-shell">
      <Card
        title="Cambiar contraseña"
        extra={
          !user.debe_cambiar_password ? (
            <Link to="/">Volver al inicio</Link>
          ) : undefined
        }
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          {user.debe_cambiar_password && (
            <Alert
              type="warning"
              showIcon
              message="Debes cambiar tu contraseña temporal antes de continuar."
            />
          )}

          {error && <Alert type="error" showIcon message={error} />}

          <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
            La nueva contraseña debe tener al menos 12 caracteres. Al cambiarla se
            cerrarán todas tus sesiones activas.
          </Typography.Paragraph>

          <Form<CambiarPasswordValues>
            layout="vertical"
            onFinish={onFinish}
            requiredMark={false}
            autoComplete="off"
          >
            <Form.Item
              label="Contraseña actual"
              name="password_actual"
              rules={[{ required: true, message: 'Ingresa tu contraseña actual' }]}
            >
              <Input.Password
                autoComplete="current-password"
                maxLength={128}
                autoFocus
              />
            </Form.Item>

            <Form.Item
              label="Nueva contraseña"
              name="password_nueva"
              rules={[
                { required: true, message: 'Ingresa la nueva contraseña' },
                { min: 12, message: 'Debe tener al menos 12 caracteres' },
              ]}
            >
              <Input.Password autoComplete="new-password" maxLength={128} />
            </Form.Item>

            <Form.Item
              label="Confirmar nueva contraseña"
              name="confirmar_password"
              dependencies={['password_nueva']}
              rules={[
                { required: true, message: 'Confirma la nueva contraseña' },
                ({ getFieldValue }) => ({
                  validator(_, value) {
                    if (!value || getFieldValue('password_nueva') === value) {
                      return Promise.resolve();
                    }

                    return Promise.reject(
                      new Error('Las contraseñas no coinciden'),
                    );
                  },
                }),
              ]}
            >
              <Input.Password autoComplete="new-password" maxLength={128} />
            </Form.Item>

            <Button type="primary" htmlType="submit" loading={enviando}>
              Actualizar contraseña
            </Button>
          </Form>
        </Space>
      </Card>
    </main>
  );
}
