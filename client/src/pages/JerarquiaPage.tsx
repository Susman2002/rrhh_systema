import {
  Button,
  Card,
  Empty,
  Form,
  Input,
  Modal,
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

type UsuarioJerarquia = {
  id: string;
  username: string;
  nombres: string;
  apellidos: string;
  cargo: string;
  departamento: {
    id: string;
    codigo: string;
    nombre: string;
  };
  roles: string[];
  supervisor_actual: {
    asignacion_id: string;
    vigente_desde: string;
    id: string;
    username: string;
    nombres: string;
    apellidos: string;
  } | null;
};

type Subordinado = {
  id: string;
  vigente_desde: string;
  usuario: {
    id: string;
    username: string;
    nombres: string;
    apellidos: string;
    cargo: string;
    departamento: {
      id: string;
      codigo: string;
      nombre: string;
    };
  };
};

type FormValues = {
  usuario_id: string;
  supervisor_id: string;
  vigente_desde?: string;
};

const roleLabels: Record<string, string> = {
  USER: 'Funcionario',
  USER_APROBADOR: 'Aprobador',
  USER_RRHH: 'RRHH',
  ADMIN: 'Administrador',
};

function formatearFecha(valor: string | null | undefined) {
  if (!valor) {
    return '';
  }

  const [anio, mes, dia] = valor.slice(0, 10).split('-');
  return `${dia}/${mes}/${anio}`;
}

export default function JerarquiaPage() {
  const [usuarios, setUsuarios] = useState<UsuarioJerarquia[]>([]);
  const [cargando, setCargando] = useState(true);
  const [modalAsignacion, setModalAsignacion] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [modalSubordinados, setModalSubordinados] = useState(false);
  const [subordinados, setSubordinados] = useState<Subordinado[]>([]);
  const [cargandoSubordinados, setCargandoSubordinados] = useState(false);
  const [tituloSubordinados, setTituloSubordinados] = useState('');
  const [form] = Form.useForm<FormValues>();
  const [messageApi, contextHolder] = message.useMessage();

  const cargarUsuarios = async () => {
    setCargando(true);

    try {
      const respuesta = await apiFetch<UsuarioJerarquia[]>('/api/jerarquia/usuarios');
      setUsuarios(respuesta);
    } catch (error) {
      messageApi.error(
        error instanceof ApiError
          ? error.message
          : 'No se pudo cargar la jerarquía.',
      );
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargarUsuarios();
  }, []);

  const abrirAsignacion = () => {
    form.resetFields();
    setModalAsignacion(true);
  };

  const guardarAsignacion = async () => {
    let valores: FormValues;

    try {
      valores = await form.validateFields();
    } catch {
      return;
    }

    setGuardando(true);

    try {
      await apiFetch('/api/jerarquia/asignaciones', {
        method: 'POST',
        body: JSON.stringify({
          usuario_id: valores.usuario_id,
          supervisor_id: valores.supervisor_id,
          vigente_desde: valores.vigente_desde || undefined,
        }),
      });
      messageApi.success('Superior inmediato asignado.');
      setModalAsignacion(false);
      form.resetFields();
      await cargarUsuarios();
    } catch (error) {
      messageApi.error(
        error instanceof ApiError
          ? error.message
          : 'No se pudo asignar el superior inmediato.',
      );
    } finally {
      setGuardando(false);
    }
  };

  const verSubordinados = async (usuario: UsuarioJerarquia) => {
    setTituloSubordinados(`${usuario.nombres} ${usuario.apellidos}`);
    setSubordinados([]);
    setModalSubordinados(true);
    setCargandoSubordinados(true);

    try {
      const respuesta = await apiFetch<Subordinado[]>(
        `/api/jerarquia/usuarios/${usuario.id}/subordinados`,
      );
      setSubordinados(respuesta);
    } catch (error) {
      messageApi.error(
        error instanceof ApiError
          ? error.message
          : 'No se pudieron cargar los subordinados.',
      );
    } finally {
      setCargandoSubordinados(false);
    }
  };

  const opcionesUsuario = usuarios.map((usuario) => ({
    value: usuario.id,
    label: `${usuario.apellidos}, ${usuario.nombres} — ${usuario.cargo}`,
  }));

  const opcionesSuperiores = usuarios
    .filter((usuario) => usuario.roles.includes('USER_APROBADOR'))
    .map((usuario) => ({
      value: usuario.id,
      label: `${usuario.apellidos}, ${usuario.nombres} — ${usuario.cargo}`,
    }));

  const columns: TableColumnsType<UsuarioJerarquia> = [
    {
      title: 'Funcionario',
      key: 'funcionario',
      render: (_, usuario) => (
        <Space direction="vertical" size={0}>
          <Typography.Text strong>
            {usuario.apellidos}, {usuario.nombres}
          </Typography.Text>
          <Typography.Text type="secondary">{usuario.username}</Typography.Text>
        </Space>
      ),
    },
    {
      title: 'Departamento',
      key: 'departamento',
      render: (_, usuario) => usuario.departamento.nombre,
    },
    {
      title: 'Cargo',
      dataIndex: 'cargo',
    },
    {
      title: 'Roles',
      dataIndex: 'roles',
      render: (roles: string[]) => (
        <Space wrap>
          {roles.map((rol) => (
            <Tag key={rol}>{roleLabels[rol] ?? rol}</Tag>
          ))}
        </Space>
      ),
    },
    {
      title: 'Superior actual',
      key: 'superior',
      render: (_, usuario) =>
        usuario.supervisor_actual ? (
          <Space direction="vertical" size={0}>
            <span>
              {usuario.supervisor_actual.nombres} {usuario.supervisor_actual.apellidos}
            </span>
            <Typography.Text type="secondary">
              Desde {formatearFecha(usuario.supervisor_actual.vigente_desde)}
            </Typography.Text>
          </Space>
        ) : (
          <Tag color="default">Sin superior</Tag>
        ),
    },
    {
      title: 'Acciones',
      key: 'acciones',
      width: 180,
      render: (_, usuario) => (
        <Button size="small" onClick={() => void verSubordinados(usuario)}>
          Ver subordinados
        </Button>
      ),
    },
  ];

  const columnasSubordinados: TableColumnsType<Subordinado> = [
    {
      title: 'Funcionario',
      key: 'funcionario',
      render: (_, subordinado) => (
        <span>
          {subordinado.usuario.apellidos}, {subordinado.usuario.nombres}
        </span>
      ),
    },
    {
      title: 'Cargo',
      key: 'cargo',
      render: (_, subordinado) => subordinado.usuario.cargo,
    },
    {
      title: 'Departamento',
      key: 'departamento',
      render: (_, subordinado) => subordinado.usuario.departamento.nombre,
    },
    {
      title: 'Vigente desde',
      dataIndex: 'vigente_desde',
      render: (fecha: string) => formatearFecha(fecha),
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
              Jerarquía
            </Typography.Title>
            <Typography.Text type="secondary">
              Superior inmediato con historial de vigencias y subordinados activos.
            </Typography.Text>
          </div>
          <Space>
            <Link to="/">
              <Button>Volver al inicio</Button>
            </Link>
            <Button type="primary" onClick={abrirAsignacion}>
              Asignar superior
            </Button>
          </Space>
        </Space>

        <Card>
          <Table<UsuarioJerarquia>
            rowKey="id"
            columns={columns}
            dataSource={usuarios}
            loading={cargando}
            pagination={false}
            scroll={{ x: 1000 }}
          />
        </Card>
      </Space>

      <Modal
        open={modalAsignacion}
        title="Asignar superior inmediato"
        okText="Asignar"
        cancelText="Cancelar"
        confirmLoading={guardando}
        onOk={() => void guardarAsignacion()}
        onCancel={() => {
          setModalAsignacion(false);
          form.resetFields();
        }}
      >
        <Form form={form} layout="vertical">
          <Form.Item
            label="Funcionario"
            name="usuario_id"
            rules={[{ required: true, message: 'Selecciona al funcionario.' }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="Selecciona un funcionario"
              options={opcionesUsuario}
            />
          </Form.Item>
          <Form.Item
            label="Superior inmediato"
            name="supervisor_id"
            rules={[{ required: true, message: 'Selecciona al superior.' }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="Selecciona un superior"
              options={opcionesSuperiores}
              notFoundContent="No hay funcionarios activos con rol USER_APROBADOR"
            />
          </Form.Item>
          <Form.Item
            label="Vigente desde"
            name="vigente_desde"
            extra="Opcional. Si se omite, se usa la fecha actual de Bolivia."
          >
            <Input type="date" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={modalSubordinados}
        title={`Subordinados de ${tituloSubordinados}`}
        footer={<Button onClick={() => setModalSubordinados(false)}>Cerrar</Button>}
        onCancel={() => setModalSubordinados(false)}
        width={760}
      >
        {!cargandoSubordinados && subordinados.length === 0 ? (
          <Empty description="No tiene subordinados activos." />
        ) : (
          <Table<Subordinado>
            rowKey="id"
            columns={columnasSubordinados}
            dataSource={subordinados}
            loading={cargandoSubordinados}
            pagination={false}
            size="small"
          />
        )}
      </Modal>
    </main>
  );
}
