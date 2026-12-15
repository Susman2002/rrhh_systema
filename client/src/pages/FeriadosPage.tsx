import {
  Button,
  Card,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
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

type Feriado = {
  id: string;
  fecha: string;
  descripcion: string;
  ambito: string;
  activo: boolean;
};

type FormValues = {
  fecha: string;
  descripcion: string;
  ambito: string;
};

function formatearFecha(valor: string | null | undefined) {
  if (!valor) {
    return '';
  }

  const [anio, mes, dia] = valor.slice(0, 10).split('-');
  return `${dia}/${mes}/${anio}`;
}

export default function FeriadosPage() {
  const [feriados, setFeriados] = useState<Feriado[]>([]);
  const [cargando, setCargando] = useState(true);
  const [anioFiltro, setAnioFiltro] = useState<number | undefined>(undefined);
  const [modalAbierto, setModalAbierto] = useState(false);
  const [editando, setEditando] = useState<Feriado | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [accionId, setAccionId] = useState<string | null>(null);
  const [form] = Form.useForm<FormValues>();
  const [messageApi, contextHolder] = message.useMessage();

  const anioActual = new Date().getFullYear();
  const opcionesAnio = [anioActual - 2, anioActual - 1, anioActual, anioActual + 1, anioActual + 2].map(
    (anio) => ({ value: anio, label: String(anio) }),
  );

  const cargar = async (anio?: number) => {
    setCargando(true);

    try {
      const respuesta = await apiFetch<Feriado[]>(
        anio ? `/api/feriados?anio=${anio}` : '/api/feriados',
      );
      setFeriados(respuesta);
    } catch (error) {
      messageApi.error(
        error instanceof ApiError
          ? error.message
          : 'No se pudieron cargar los feriados.',
      );
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargar(anioFiltro);
  }, [anioFiltro]);

  const abrirCreacion = () => {
    setEditando(null);
    form.resetFields();
    setModalAbierto(true);
  };

  const abrirEdicion = (feriado: Feriado) => {
    setEditando(feriado);
    form.setFieldsValue({
      fecha: feriado.fecha,
      descripcion: feriado.descripcion,
      ambito: feriado.ambito,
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
        await apiFetch<Feriado>(`/api/feriados/${editando.id}`, {
          method: 'PATCH',
          body: JSON.stringify(valores),
        });
        messageApi.success('Feriado actualizado.');
      } else {
        await apiFetch<Feriado>('/api/feriados', {
          method: 'POST',
          body: JSON.stringify(valores),
        });
        messageApi.success('Feriado creado.');
      }

      setModalAbierto(false);
      form.resetFields();
      await cargar(anioFiltro);
    } catch (error) {
      messageApi.error(
        error instanceof ApiError ? error.message : 'No se pudo guardar el feriado.',
      );
    } finally {
      setGuardando(false);
    }
  };

  const cambiarEstado = async (feriado: Feriado, activar: boolean) => {
    setAccionId(feriado.id);

    try {
      await apiFetch<Feriado>(
        `/api/feriados/${feriado.id}/${activar ? 'activar' : 'desactivar'}`,
        { method: 'PATCH' },
      );
      messageApi.success(activar ? 'Feriado activado.' : 'Feriado desactivado.');
      await cargar(anioFiltro);
    } catch (error) {
      messageApi.error(
        error instanceof ApiError
          ? error.message
          : 'No se pudo cambiar el estado del feriado.',
      );
    } finally {
      setAccionId(null);
    }
  };

  const columns: TableColumnsType<Feriado> = [
    {
      title: 'Fecha',
      dataIndex: 'fecha',
      width: 120,
      render: (fecha: string) => formatearFecha(fecha),
    },
    {
      title: 'Descripción',
      dataIndex: 'descripcion',
    },
    {
      title: 'Ámbito',
      dataIndex: 'ambito',
      width: 170,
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
      render: (_, feriado) => (
        <Space>
          <Button size="small" onClick={() => abrirEdicion(feriado)}>
            Editar
          </Button>
          {feriado.activo ? (
            <Popconfirm
              title="¿Desactivar feriado?"
              description="Dejará de excluirse del cálculo de días hábiles."
              okText="Desactivar"
              cancelText="Cancelar"
              onConfirm={() => void cambiarEstado(feriado, false)}
            >
              <Button size="small" danger loading={accionId === feriado.id}>
                Desactivar
              </Button>
            </Popconfirm>
          ) : (
            <Button
              size="small"
              loading={accionId === feriado.id}
              onClick={() => void cambiarEstado(feriado, true)}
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
              Feriados
            </Typography.Title>
            <Typography.Text type="secondary">
              Calendario oficial de fechas no laborables. Solo los activos afectan el
              cálculo de días hábiles.
            </Typography.Text>
          </div>
          <Space>
            <Link to="/">
              <Button>Volver al inicio</Button>
            </Link>
            <Button type="primary" onClick={abrirCreacion}>
              Nuevo feriado
            </Button>
          </Space>
        </Space>

        <Card>
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Space>
              <Typography.Text type="secondary">Filtrar por año</Typography.Text>
              <Select
                allowClear
                placeholder="Todos los años"
                style={{ width: 160 }}
                options={opcionesAnio}
                value={anioFiltro}
                onChange={(valor) => setAnioFiltro(valor)}
              />
            </Space>
            <Table<Feriado>
              rowKey="id"
              columns={columns}
              dataSource={feriados}
              loading={cargando}
              pagination={false}
              scroll={{ x: 800 }}
            />
          </Space>
        </Card>
      </Space>

      <Modal
        open={modalAbierto}
        title={editando ? 'Editar feriado' : 'Nuevo feriado'}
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
            label="Fecha"
            name="fecha"
            rules={[{ required: true, message: 'Ingresa la fecha.' }]}
          >
            <Input type="date" />
          </Form.Item>
          <Form.Item
            label="Descripción"
            name="descripcion"
            rules={[
              { required: true, message: 'Ingresa la descripción.' },
              { max: 150, message: 'Máximo 150 caracteres.' },
            ]}
          >
            <Input placeholder="Ej. Año Nuevo" />
          </Form.Item>
          <Form.Item
            label="Ámbito"
            name="ambito"
            rules={[
              { required: true, message: 'Ingresa el ámbito.' },
              { max: 60, message: 'Máximo 60 caracteres.' },
            ]}
          >
            <Input placeholder="Ej. Nacional, Departamental, Institucional" />
          </Form.Item>
        </Form>
      </Modal>
    </main>
  );
}
