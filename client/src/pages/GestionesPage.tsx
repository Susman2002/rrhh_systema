import {
  Button,
  Card,
  Form,
  Input,
  InputNumber,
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

type Gestion = {
  anio: number;
  nombre: string;
  fecha_inicio: string;
  fecha_fin: string;
  activa: boolean;
  cerrada: boolean;
};

type FormValues = {
  anio: number;
  nombre: string;
  fecha_inicio: string;
  fecha_fin: string;
};

function formatearFecha(valor: string | null | undefined) {
  if (!valor) {
    return '';
  }

  const [anio, mes, dia] = valor.slice(0, 10).split('-');
  return `${dia}/${mes}/${anio}`;
}

function estadoGestion(gestion: Gestion) {
  if (gestion.cerrada) {
    return <Tag color="red">Cerrada</Tag>;
  }

  if (gestion.activa) {
    return <Tag color="green">Activa</Tag>;
  }

  return <Tag color="default">Inactiva</Tag>;
}

export default function GestionesPage() {
  const [gestiones, setGestiones] = useState<Gestion[]>([]);
  const [cargando, setCargando] = useState(true);
  const [modalAbierto, setModalAbierto] = useState(false);
  const [editando, setEditando] = useState<Gestion | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [accionAnio, setAccionAnio] = useState<number | null>(null);
  const [form] = Form.useForm<FormValues>();
  const [messageApi, contextHolder] = message.useMessage();

  const cargar = async () => {
    setCargando(true);

    try {
      const respuesta = await apiFetch<Gestion[]>('/api/gestiones');
      setGestiones(respuesta);
    } catch (error) {
      messageApi.error(
        error instanceof ApiError
          ? error.message
          : 'No se pudieron cargar las gestiones.',
      );
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargar();
  }, []);

  const abrirCreacion = () => {
    setEditando(null);
    form.resetFields();
    setModalAbierto(true);
  };

  const abrirEdicion = (gestion: Gestion) => {
    setEditando(gestion);
    form.setFieldsValue({
      anio: gestion.anio,
      nombre: gestion.nombre,
      fecha_inicio: gestion.fecha_inicio,
      fecha_fin: gestion.fecha_fin,
    });
    setModalAbierto(true);
  };

  const guardar = async () => {
    let valores: FormValues;

    try {
      valores = await form.validateFields();
    } catch {
      return;
    }

    setGuardando(true);

    try {
      if (editando) {
        await apiFetch<Gestion>(`/api/gestiones/${editando.anio}`, {
          method: 'PATCH',
          body: JSON.stringify({
            nombre: valores.nombre,
            fecha_inicio: valores.fecha_inicio,
            fecha_fin: valores.fecha_fin,
          }),
        });
        messageApi.success('Gestión actualizada.');
      } else {
        await apiFetch<Gestion>('/api/gestiones', {
          method: 'POST',
          body: JSON.stringify(valores),
        });
        messageApi.success('Gestión creada.');
      }

      setModalAbierto(false);
      form.resetFields();
      await cargar();
    } catch (error) {
      messageApi.error(
        error instanceof ApiError ? error.message : 'No se pudo guardar la gestión.',
      );
    } finally {
      setGuardando(false);
    }
  };

  const ejecutarAccion = async (
    gestion: Gestion,
    accion: 'activar' | 'desactivar' | 'cerrar',
  ) => {
    setAccionAnio(gestion.anio);

    try {
      await apiFetch<Gestion>(`/api/gestiones/${gestion.anio}/${accion}`, {
        method: 'PATCH',
      });
      messageApi.success(
        accion === 'activar'
          ? 'Gestión activada.'
          : accion === 'desactivar'
            ? 'Gestión desactivada.'
            : 'Gestión cerrada.',
      );
      await cargar();
    } catch (error) {
      messageApi.error(
        error instanceof ApiError
          ? error.message
          : 'No se pudo completar la acción.',
      );
    } finally {
      setAccionAnio(null);
    }
  };

  const columns: TableColumnsType<Gestion> = [
    {
      title: 'Año',
      dataIndex: 'anio',
      width: 100,
      render: (anio: number) => <Typography.Text strong>{anio}</Typography.Text>,
    },
    {
      title: 'Nombre',
      dataIndex: 'nombre',
    },
    {
      title: 'Inicio',
      dataIndex: 'fecha_inicio',
      render: (fecha: string) => formatearFecha(fecha),
    },
    {
      title: 'Fin',
      dataIndex: 'fecha_fin',
      render: (fecha: string) => formatearFecha(fecha),
    },
    {
      title: 'Estado',
      key: 'estado',
      width: 110,
      render: (_, gestion) => estadoGestion(gestion),
    },
    {
      title: 'Acciones',
      key: 'acciones',
      width: 300,
      render: (_, gestion) => (
        <Space wrap>
          <Button
            size="small"
            disabled={gestion.cerrada}
            onClick={() => abrirEdicion(gestion)}
          >
            Editar
          </Button>
          {!gestion.cerrada &&
            (gestion.activa ? (
              <Button
                size="small"
                loading={accionAnio === gestion.anio}
                onClick={() => void ejecutarAccion(gestion, 'desactivar')}
              >
                Desactivar
              </Button>
            ) : (
              <Button
                size="small"
                loading={accionAnio === gestion.anio}
                onClick={() => void ejecutarAccion(gestion, 'activar')}
              >
                Activar
              </Button>
            ))}
          {!gestion.cerrada && (
            <Popconfirm
              title="¿Cerrar la gestión?"
              description="El cierre es definitivo y no permite ediciones."
              okText="Cerrar gestión"
              cancelText="Cancelar"
              onConfirm={() => void ejecutarAccion(gestion, 'cerrar')}
            >
              <Button size="small" danger loading={accionAnio === gestion.anio}>
                Cerrar
              </Button>
            </Popconfirm>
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
              Gestión anual
            </Typography.Title>
            <Typography.Text type="secondary">
              Ciclos administrativos con una única gestión activa.
            </Typography.Text>
          </div>
          <Space>
            <Link to="/">
              <Button>Volver al inicio</Button>
            </Link>
            <Button type="primary" onClick={abrirCreacion}>
              Nueva gestión
            </Button>
          </Space>
        </Space>

        <Card>
          <Table<Gestion>
            rowKey="anio"
            columns={columns}
            dataSource={gestiones}
            loading={cargando}
            pagination={false}
            scroll={{ x: 900 }}
          />
        </Card>
      </Space>

      <Modal
        open={modalAbierto}
        title={editando ? 'Editar gestión' : 'Nueva gestión'}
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
            label="Año"
            name="anio"
            rules={[{ required: true, message: 'Ingresa el año.' }]}
          >
            <InputNumber
              min={2000}
              max={2100}
              precision={0}
              disabled={Boolean(editando)}
              style={{ width: 160 }}
            />
          </Form.Item>
          <Form.Item
            label="Nombre"
            name="nombre"
            rules={[
              { required: true, message: 'Ingresa el nombre.' },
              { max: 80, message: 'Máximo 80 caracteres.' },
            ]}
          >
            <Input placeholder="Ej. Gestión 2026" />
          </Form.Item>
          <Space size="middle" style={{ width: '100%' }}>
            <Form.Item
              label="Fecha de inicio"
              name="fecha_inicio"
              rules={[{ required: true, message: 'Ingresa la fecha de inicio.' }]}
            >
              <Input type="date" />
            </Form.Item>
            <Form.Item
              label="Fecha de fin"
              name="fecha_fin"
              rules={[{ required: true, message: 'Ingresa la fecha de fin.' }]}
            >
              <Input type="date" />
            </Form.Item>
          </Space>
        </Form>
      </Modal>
    </main>
  );
}
