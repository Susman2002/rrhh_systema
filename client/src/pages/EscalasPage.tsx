import {
  Alert,
  Button,
  Card,
  Form,
  Input,
  Modal,
  Popconfirm,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import type { TableColumnsType } from 'antd';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, apiFetch } from '../api/client';

type Escala = {
  id: number;
  nombre: string;
  anios_desde: number;
  anios_hasta: number | null;
  dias_habiles_anio: number;
  devengo_mensual: number;
  observacion: string | null;
  activo: boolean;
};

type FormValues = {
  observacion?: string | null;
};

function rangoAnios(escala: Escala) {
  if (escala.anios_hasta === null) {
    return `${escala.anios_desde} años o más`;
  }

  return `${escala.anios_desde} a menos de ${escala.anios_hasta} años`;
}

export default function EscalasPage() {
  const [escalas, setEscalas] = useState<Escala[]>([]);
  const [cargando, setCargando] = useState(true);
  const [editando, setEditando] = useState<Escala | null>(null);
  const [modalAbierto, setModalAbierto] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [accionId, setAccionId] = useState<number | null>(null);
  const [form] = Form.useForm<FormValues>();
  const [messageApi, contextHolder] = message.useMessage();

  const cargar = async () => {
    setCargando(true);

    try {
      const respuesta = await apiFetch<Escala[]>('/api/escalas');
      setEscalas(respuesta);
    } catch (error) {
      messageApi.error(
        error instanceof ApiError
          ? error.message
          : 'No se pudieron cargar las escalas CAS.',
      );
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargar();
  }, []);

  const abrirEdicion = (escala: Escala) => {
    setEditando(escala);
    form.setFieldsValue({ observacion: escala.observacion });
    setModalAbierto(true);
  };

  const guardar = async () => {
    let valores: FormValues;

    try {
      valores = await form.validateFields();
    } catch {
      return;
    }

    if (!editando) {
      return;
    }

    setGuardando(true);

    try {
      await apiFetch<Escala>(`/api/escalas/${editando.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ observacion: valores.observacion ?? null }),
      });
      messageApi.success('Observación actualizada.');
      setModalAbierto(false);
      form.resetFields();
      await cargar();
    } catch (error) {
      messageApi.error(
        error instanceof ApiError
          ? error.message
          : 'No se pudo guardar la observación.',
      );
    } finally {
      setGuardando(false);
    }
  };

  const cambiarEstado = async (escala: Escala, activar: boolean) => {
    setAccionId(escala.id);

    try {
      await apiFetch<Escala>(
        `/api/escalas/${escala.id}/${activar ? 'activar' : 'desactivar'}`,
        { method: 'PATCH' },
      );
      messageApi.success(activar ? 'Tramo activado.' : 'Tramo desactivado.');
      await cargar();
    } catch (error) {
      messageApi.error(
        error instanceof ApiError
          ? error.message
          : 'No se pudo cambiar el estado del tramo.',
      );
    } finally {
      setAccionId(null);
    }
  };

  const columns: TableColumnsType<Escala> = [
    {
      title: 'Tramo',
      dataIndex: 'nombre',
      render: (nombre: string) => <Typography.Text strong>{nombre}</Typography.Text>,
    },
    {
      title: 'Rango de antigüedad',
      key: 'rango',
      render: (_, escala) => rangoAnios(escala),
    },
    {
      title: 'Días hábiles/año',
      dataIndex: 'dias_habiles_anio',
      align: 'center',
      width: 140,
    },
    {
      title: 'Devengo mensual',
      dataIndex: 'devengo_mensual',
      align: 'center',
      width: 140,
      render: (devengo: number) => devengo.toFixed(4),
    },
    {
      title: 'Observación',
      dataIndex: 'observacion',
      render: (observacion: string | null) => observacion ?? '—',
    },
    {
      title: 'Estado',
      dataIndex: 'activo',
      width: 110,
      render: (activo: boolean) => (
        <Tag color={activo ? 'green' : 'default'}>{activo ? 'Activo' : 'Inactivo'}</Tag>
      ),
    },
    {
      title: 'Acciones',
      key: 'acciones',
      width: 210,
      render: (_, escala) => (
        <Space>
          <Button size="small" onClick={() => abrirEdicion(escala)}>
            Observación
          </Button>
          {escala.activo ? (
            <Popconfirm
              title="¿Desactivar tramo?"
              description="El catálogo mantiene los cuatro tramos confirmados."
              okText="Desactivar"
              cancelText="Cancelar"
              onConfirm={() => void cambiarEstado(escala, false)}
            >
              <Button size="small" danger loading={accionId === escala.id}>
                Desactivar
              </Button>
            </Popconfirm>
          ) : (
            <Button
              size="small"
              loading={accionId === escala.id}
              onClick={() => void cambiarEstado(escala, true)}
            >
              Activar
            </Button>
          )}
        </Space>
      ),
    },
  ];

  return (
    <main className="page-shell">
      {contextHolder}
      <Space direction="vertical" size="large" style={{ width: '100%' }}>
        <Space
          align="start"
          style={{ width: '100%', justifyContent: 'space-between' }}
          wrap
        >
          <div>
            <Typography.Title level={2} style={{ marginBottom: 4 }}>
              Escalas CAS
            </Typography.Title>
            <Typography.Text type="secondary">
              Tramos confirmados: 15/15/20/30 días hábiles al año.
            </Typography.Text>
          </div>
          <Link to="/">
            <Button>Volver al inicio</Button>
          </Link>
        </Space>

        <Alert
          type="info"
          showIcon
          message="Los rangos, días y devengos están confirmados y no se editan. Solo se administra la observación y el estado del tramo."
        />

        <Card>
          <Table<Escala>
            rowKey="id"
            columns={columns}
            dataSource={escalas}
            loading={cargando}
            pagination={false}
            scroll={{ x: 1000 }}
          />
        </Card>
      </Space>

      <Modal
        open={modalAbierto}
        title={`Observación — ${editando?.nombre ?? ''}`}
        okText="Guardar"
        cancelText="Cancelar"
        confirmLoading={guardando}
        onOk={() => void guardar()}
        onCancel={() => {
          setModalAbierto(false);
          form.resetFields();
        }}
      >
        <Form form={form} layout="vertical">
          <Form.Item
            label="Observación"
            name="observacion"
            rules={[{ max: 255, message: 'Máximo 255 caracteres.' }]}
          >
            <Input.TextArea
              rows={4}
              placeholder="Nota administrativa opcional sobre este tramo"
            />
          </Form.Item>
        </Form>
      </Modal>
    </main>
  );
}
