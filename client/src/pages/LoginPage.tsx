import { Alert, Button, Card, Form, Input, Spin, Typography } from 'antd';
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthProvider';

type LoginValues = {
  username: string;
  password: string;
};

function getErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return 'No se pudo iniciar sesión. Intenta nuevamente.';
  }

  if (
    typeof error.payload === 'object' &&
    error.payload !== null &&
    'retryAfterSeconds' in error.payload
  ) {
    const retryAfterSeconds = Number(
      (error.payload as { retryAfterSeconds?: number }).retryAfterSeconds,
    );

    if (Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
      return `${error.message}. Intenta de nuevo en ${Math.ceil(
        retryAfterSeconds,
      )} segundos.`;
    }
  }

  return error.message;
}

export default function LoginPage() {
  const { status, login } = useAuth();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (status === 'loading') {
    return (
      <div className="center-box">
        <Spin size="large" />
      </div>
    );
  }

  if (status === 'authenticated') {
    return <Navigate to="/" replace />;
  }

  const onFinish = async (values: LoginValues) => {
    setSubmitting(true);
    setError(null);

    try {
      await login(values.username, values.password);
      navigate('/', { replace: true });
    } catch (fallo) {
      setError(getErrorMessage(fallo));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-page">
      <Card className="auth-card">
        <Typography.Title level={2} style={{ marginTop: 0, marginBottom: 4 }}>
          Sistema de Recursos Humanos
        </Typography.Title>
        <Typography.Paragraph type="secondary">
          Ingresa con tu cuenta institucional.
        </Typography.Paragraph>

        {error && (
          <Alert
            type="error"
            showIcon
            message={error}
            style={{ marginBottom: 20 }}
          />
        )}

        <Form<LoginValues>
          layout="vertical"
          onFinish={onFinish}
          autoComplete="on"
          requiredMark={false}
        >
          <Form.Item
            label="Usuario"
            name="username"
            rules={[{ required: true, message: 'Ingresa tu usuario' }]}
          >
            <Input
              autoComplete="username"
              autoFocus
              maxLength={50}
              placeholder="Usuario institucional"
            />
          </Form.Item>

          <Form.Item
            label="Contraseña"
            name="password"
            rules={[{ required: true, message: 'Ingresa tu contraseña' }]}
          >
            <Input.Password
              autoComplete="current-password"
              maxLength={128}
              placeholder="Contraseña"
            />
          </Form.Item>

          <Button type="primary" htmlType="submit" block loading={submitting}>
            Iniciar sesión
          </Button>
        </Form>
      </Card>
    </main>
  );
}
