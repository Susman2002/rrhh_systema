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

type Departamento = {
  id: string;
  codigo: string;
  nombre: string;
  padre_id: string | null;
  activo: boolean;
  usuarios_activos: number;
  padre: {
    id: string;
    codigo: string;
    nombre: string;
  } | null;
};

type FormValues = {
  codigo: string;
  nombre: string;
  padre_id?: string | null;
};

export default function DepartamentosPage() {
  const [departamentos, setDepartamentos] = useState<Departamento[]>([]);
  const [cargando, setCargando] = useState(true);
  const [modalAbierto, setModalAbierto] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [accionId, setAccionId] = useState<string | null>(null);
  const [editando, setEditando] = useState<Departamento | null>(null);
  const [form] = Form.useForm<FormValues>();
  const [messageApi, contextHolder] = message.useMessage();

  const cargar = async () => {
    setCargando(true);

    try {
      const respuesta = await apiFetch<Departamento[]>('/api/departamentos');
      setDepartamentos(respuesta);
    } catch (error) {
      messageApi.error(
        error instanceof ApiError ? error.message : 'No se pudieron cargar los departamentos.',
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

  const abrirEdicion = (departamento: Departamento) => {
    setEditando(departamento);
    form.setFieldsValue({
      codigo: departamento.codigo,
      nombre: departamento.nombre,
      padre_id: departamento.padre_id,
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
      const cuerpo = JSON.stringify({
        codigo: valores.codigo,
        nombre: valores.nombre,
        padre_id: valores.padre_id ?? null,
      });

      if (editando) {
        await apiFetch<Departamento>(`/api/departamentos/${editando.id}`, {
          method: 'PATCH',
          body: cuerpo,
        });
        messageApi.success('Departamento actualizado.');
      } else {
        await apiFetch<Departamento>('/api/departamentos', {
          method: 'POST',
          body: cuerpo,
        });
        messageApi.success('Departamento creado.');
      }

      setModalAbierto(false);
      form.resetFields();
      await cargar();
    } catch (error) {
      messageApi.error(
        error instanceof ApiError ? error.message : 'No se pudo guardar el departamento.',
      );
    } finally {
      setGuardando(false);
    }
  };

  const cambiarEstado = async (departamento: Departamento, activar: boolean) => {
    setAccionId(departamento.id);

    try {
      await apiFetch<Departamento>(
        `/api/departamentos/${departamento.id}/${activar ? 'activar' : 'desactivar'}`,
        { method: 'PATCH' },
      );
      messageApi.success(
        activar ? 'Departamento activado.' : 'Departamento desactivado.',
      );
      await cargar();
    } catch (error) {
      messageApi.error(
        error instanceof ApiError
          ? error.message
          : 'No se pudo cambiar el estado del departamento.',
      );
    } finally {
      setAccionId(null);
    }
  };

  const columns: TableColumnsType<Departamento> = [
    {
      title: 'Código',
      dataIndex: 'codigo',
      width: 120,
      render: (codigo: string) => <Typography.Text strong>{codigo}</Typography.Text>,
    },
    {
      title: 'Nombre',
      dataIndex: 'nombre',
    },
    {
      title: 'Departamento padre',
      dataIndex: 'padre',
      render: (padre: Departamento['padre']) =>
        padre ? `${padre.nombre} (${padre.codigo})` : 'Sin padre',
    },
    {
      title: 'Funcionarios activos',
      dataIndex: 'usuarios_activos',
      align: 'center',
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
      render: (_, departamento) => (
        <Space>
          <Button size="small" onClick={() => abrirEdicion(departamento)}>
            Editar
          </Button>
          {departamento.activo ? (
            <Popconfirm
              title="¿Desactivar departamento?"
              description="No debe tener funcionarios ni subdepartamentos activos."
              okText="Desactivar"
              cancelText="Cancelar"
              onConfirm={() => void cambiarEstado(departamento, false)}
            >
              <Button
                size="small"
                danger
                loading={accionId === departamento.id}
              >
                Desactivar
              </Button>
            </Popconfirm>
          ) : (
            <Button
              size="small"
              loading={accionId === departamento.id}
              onClick={() => void cambiarEstado(departamento, true)}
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
              Departamentos
            </Typography.Title>
            <Typography.Text type="secondary">
              Estructura organizacional y departamento padre.
            </Typography.Text>
          </div>
          <Space>
            <Link to="/">
              <Button>Volver al inicio</Button>
            </Link>
            <Button type="primary" onClick={abrirCreacion}>
              Nuevo departamento
            </Button>
          </Space>
        </Space>

        <Card>
          <Table<Departamento>
            rowKey="id"
            columns={columns}
            dataSource={departamentos}
            loading={cargando}
            pagination={false}
            scroll={{ x: 900 }}
          />
        </Card>
      </Space>

      <Modal
        open={modalAbierto}
        title={editando ? 'Editar departamento' : 'Nuevo departamento'}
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
            label="Código"
            name="codigo"
            rules={[
              { required: true, message: 'Ingresa el código.' },
              { max: 20, message: 'Máximo 20 caracteres.' },
            ]}
          >
            <Input placeholder="Ej. RRHH" autoFocus />
          </Form.Item>
          <Form.Item
            label="Nombre"
            name="nombre"
            rules={[
              { required: true, message: 'Ingresa el nombre.' },
              { max: 120, message: 'Máximo 120 caracteres.' },
            ]}
          >
            <Input placeholder="Ej. Recursos Humanos" />
          </Form.Item>
          <Form.Item label="Departamento padre" name="padre_id">
            <Select
              allowClear
              placeholder="Sin departamento padre"
              options={departamentos
                .filter(
                  (departamento) =>
                    departamento.activo && departamento.id !== editando?.id,
                )
                .map((departamento) => ({
                  value: departamento.id,
                  label: `${departamento.nombre} (${departamento.codigo})`,
                }))}
            />
          </Form.Item>
        </Form>
      </Modal>
    </main>
  );
}
