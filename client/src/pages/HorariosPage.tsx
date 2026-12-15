import {
  Button,
  Card,
  Checkbox,
  Empty,
  Form,
  Input,
  InputNumber,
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

const DIAS = [
  { value: 1, label: 'Lun' },
  { value: 2, label: 'Mar' },
  { value: 3, label: 'Mié' },
  { value: 4, label: 'Jue' },
  { value: 5, label: 'Vie' },
  { value: 6, label: 'Sáb' },
  { value: 7, label: 'Dom' },
];

type Horario = {
  id: string;
  nombre: string;
  hora_entrada: string;
  hora_salida: string;
  horas_jornada: number;
  tolerancia_minutos: number;
  dias_laborables: number[];
  activo: boolean;
  usuarios_asignados: number;
};

type HorarioResumen = {
  id: string;
  nombre: string;
  hora_entrada: string;
  hora_salida: string;
  horas_jornada: number;
  tolerancia_minutos: number;
  dias_laborables: number[];
  activo: boolean;
};

type UsuarioHorario = {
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
  horario_actual:
    | (HorarioResumen & {
        asignacion_id: string;
        vigente_desde: string;
      })
    | null;
};

type HistorialItem = {
  id: string;
  vigente_desde: string;
  vigente_hasta: string | null;
  created_at: string;
  horario: HorarioResumen;
  asignador: {
    id: string;
    username: string;
    nombres: string;
    apellidos: string;
  } | null;
};

type FormValues = {
  nombre: string;
  hora_entrada: string;
  hora_salida: string;
  horas_jornada: number;
  tolerancia_minutos: number;
  dias_laborables: number[];
};

type AsignacionValues = {
  usuario_id: string;
  horario_id: string;
  vigente_desde?: string;
};

function formatearFecha(valor: string | null | undefined) {
  if (!valor) {
    return '';
  }

  const [anio, mes, dia] = valor.slice(0, 10).split('-');
  return `${dia}/${mes}/${anio}`;
}

function tagsDias(dias: number[]) {
  return (
    <Space size={4} wrap>
      {dias.map((dia) => (
        <Tag key={dia}>{DIAS.find((opcion) => opcion.value === dia)?.label ?? dia}</Tag>
      ))}
    </Space>
  );
}

export default function HorariosPage() {
  const [horarios, setHorarios] = useState<Horario[]>([]);
  const [usuarios, setUsuarios] = useState<UsuarioHorario[]>([]);
  const [cargando, setCargando] = useState(true);
  const [modalHorario, setModalHorario] = useState(false);
  const [editando, setEditando] = useState<Horario | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [accionId, setAccionId] = useState<string | null>(null);
  const [modalAsignacion, setModalAsignacion] = useState(false);
  const [asignando, setAsignando] = useState(false);
  const [modalHistorial, setModalHistorial] = useState(false);
  const [historial, setHistorial] = useState<HistorialItem[]>([]);
  const [cargandoHistorial, setCargandoHistorial] = useState(false);
  const [tituloHistorial, setTituloHistorial] = useState('');
  const [form] = Form.useForm<FormValues>();
  const [formAsignacion] = Form.useForm<AsignacionValues>();
  const [messageApi, contextHolder] = message.useMessage();

  const cargar = async () => {
    setCargando(true);

    try {
      const [horariosRespuesta, usuariosRespuesta] = await Promise.all([
        apiFetch<Horario[]>('/api/horarios'),
        apiFetch<UsuarioHorario[]>('/api/horarios/usuarios'),
      ]);
      setHorarios(horariosRespuesta);
      setUsuarios(usuariosRespuesta);
    } catch (error) {
      messageApi.error(
        error instanceof ApiError
          ? error.message
          : 'No se pudieron cargar los horarios.',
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
    form.setFieldsValue({
      horas_jornada: 8,
      tolerancia_minutos: 5,
      dias_laborables: [1, 2, 3, 4, 5],
    });
    setModalHorario(true);
  };

  const abrirEdicion = (horario: Horario) => {
    setEditando(horario);
    form.setFieldsValue({
      nombre: horario.nombre,
      hora_entrada: horario.hora_entrada,
      hora_salida: horario.hora_salida,
      horas_jornada: horario.horas_jornada,
      tolerancia_minutos: horario.tolerancia_minutos,
      dias_laborables: horario.dias_laborables,
    });
    setModalHorario(true);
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
      const cuerpo = JSON.stringify(valores);

      if (editando) {
        await apiFetch<Horario>(`/api/horarios/${editando.id}`, {
          method: 'PATCH',
          body: cuerpo,
        });
        messageApi.success('Horario actualizado.');
      } else {
        await apiFetch<Horario>('/api/horarios', {
          method: 'POST',
          body: cuerpo,
        });
        messageApi.success('Horario creado.');
      }

      setModalHorario(false);
      form.resetFields();
      await cargar();
    } catch (error) {
      messageApi.error(
        error instanceof ApiError ? error.message : 'No se pudo guardar el horario.',
      );
    } finally {
      setGuardando(false);
    }
  };

  const cambiarEstado = async (horario: Horario, activar: boolean) => {
    setAccionId(horario.id);

    try {
      await apiFetch<Horario>(
        `/api/horarios/${horario.id}/${activar ? 'activar' : 'desactivar'}`,
        { method: 'PATCH' },
      );
      messageApi.success(activar ? 'Horario activado.' : 'Horario desactivado.');
      await cargar();
    } catch (error) {
      messageApi.error(
        error instanceof ApiError
          ? error.message
          : 'No se pudo cambiar el estado del horario.',
      );
    } finally {
      setAccionId(null);
    }
  };

  const abrirAsignacion = (usuario?: UsuarioHorario) => {
    formAsignacion.resetFields();

    if (usuario) {
      formAsignacion.setFieldsValue({ usuario_id: usuario.id });
    }

    setModalAsignacion(true);
  };

  const guardarAsignacion = async () => {
    let valores: AsignacionValues;

    try {
      valores = await formAsignacion.validateFields();
    } catch {
      return;
    }

    setAsignando(true);

    try {
      await apiFetch('/api/horarios/asignaciones', {
        method: 'POST',
        body: JSON.stringify({
          usuario_id: valores.usuario_id,
          horario_id: valores.horario_id,
          vigente_desde: valores.vigente_desde || undefined,
        }),
      });
      messageApi.success('Horario asignado.');
      setModalAsignacion(false);
      formAsignacion.resetFields();
      await cargar();
    } catch (error) {
      messageApi.error(
        error instanceof ApiError
          ? error.message
          : 'No se pudo asignar el horario.',
      );
    } finally {
      setAsignando(false);
    }
  };

  const verHistorial = async (usuario: UsuarioHorario) => {
    setTituloHistorial(`${usuario.nombres} ${usuario.apellidos}`);
    setHistorial([]);
    setModalHistorial(true);
    setCargandoHistorial(true);

    try {
      const respuesta = await apiFetch<HistorialItem[]>(
        `/api/horarios/usuarios/${usuario.id}/historial`,
      );
      setHistorial(respuesta);
    } catch (error) {
      messageApi.error(
        error instanceof ApiError
          ? error.message
          : 'No se pudo cargar el historial.',
      );
    } finally {
      setCargandoHistorial(false);
    }
  };

  const opcionesUsuario = usuarios.map((usuario) => ({
    value: usuario.id,
    label: `${usuario.apellidos}, ${usuario.nombres} — ${usuario.cargo}`,
  }));

  const opcionesHorario = horarios
    .filter((horario) => horario.activo)
    .map((horario) => ({
      value: horario.id,
      label: `${horario.nombre} (${horario.hora_entrada}–${horario.hora_salida})`,
    }));

  const columns: TableColumnsType<Horario> = [
    {
      title: 'Horario',
      dataIndex: 'nombre',
      render: (nombre: string) => <Typography.Text strong>{nombre}</Typography.Text>,
    },
    {
      title: 'Jornada',
      key: 'jornada',
      render: (_, horario) => `${horario.hora_entrada}–${horario.hora_salida}`,
    },
    {
      title: 'Horas',
      dataIndex: 'horas_jornada',
      align: 'center',
      width: 90,
      render: (horas: number) => `${horas} h`,
    },
    {
      title: 'Tolerancia',
      dataIndex: 'tolerancia_minutos',
      align: 'center',
      width: 110,
      render: (minutos: number) => `${minutos} min`,
    },
    {
      title: 'Días laborables',
      dataIndex: 'dias_laborables',
      render: (dias: number[]) => tagsDias(dias),
    },
    {
      title: 'Asignados',
      dataIndex: 'usuarios_asignados',
      align: 'center',
      width: 110,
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
      render: (_, horario) => (
        <Space>
          <Button size="small" onClick={() => abrirEdicion(horario)}>
            Editar
          </Button>
          {horario.activo ? (
            <Popconfirm
              title="¿Desactivar horario?"
              description="No debe tener funcionarios asignados."
              okText="Desactivar"
              cancelText="Cancelar"
              onConfirm={() => void cambiarEstado(horario, false)}
            >
              <Button size="small" danger loading={accionId === horario.id}>
                Desactivar
              </Button>
            </Popconfirm>
          ) : (
            <Button
              size="small"
              loading={accionId === horario.id}
              onClick={() => void cambiarEstado(horario, true)}
            >
              Activar
            </Button>
          )}
        </Space>
      ),
    },
  ];

  const columnasUsuarios: TableColumnsType<UsuarioHorario> = [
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
      title: 'Horario actual',
      key: 'horario',
      render: (_, usuario) =>
        usuario.horario_actual ? (
          <Space direction="vertical" size={0}>
            <span>{usuario.horario_actual.nombre}</span>
            <Typography.Text type="secondary">
              {usuario.horario_actual.hora_entrada}–{usuario.horario_actual.hora_salida} desde{' '}
              {formatearFecha(usuario.horario_actual.vigente_desde)}
            </Typography.Text>
          </Space>
        ) : (
          <Tag color="default">Sin horario</Tag>
        ),
    },
    {
      title: 'Acciones',
      key: 'acciones',
      width: 220,
      render: (_, usuario) => (
        <Space>
          <Button size="small" onClick={() => abrirAsignacion(usuario)}>
            Asignar
          </Button>
          <Button size="small" onClick={() => void verHistorial(usuario)}>
            Historial
          </Button>
        </Space>
      ),
    },
  ];

  const columnasHistorial: TableColumnsType<HistorialItem> = [
    {
      title: 'Horario',
      key: 'horario',
      render: (_, item) => (
        <Space direction="vertical" size={0}>
          <span>{item.horario.nombre}</span>
          <Typography.Text type="secondary">
            {item.horario.hora_entrada}–{item.horario.hora_salida}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: 'Desde',
      dataIndex: 'vigente_desde',
      render: (fecha: string) => formatearFecha(fecha),
    },
    {
      title: 'Hasta',
      dataIndex: 'vigente_hasta',
      render: (fecha: string | null) =>
        fecha ? formatearFecha(fecha) : <Tag color="green">Vigente</Tag>,
    },
    {
      title: 'Asignado por',
      key: 'asignador',
      render: (_, item) =>
        item.asignador
          ? `${item.asignador.nombres} ${item.asignador.apellidos}`
          : 'Sistema',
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
              Horarios
            </Typography.Title>
            <Typography.Text type="secondary">
              Catálogo de jornadas y asignación con historial de vigencias.
            </Typography.Text>
          </div>
          <Space>
            <Link to="/">
              <Button>Volver al inicio</Button>
            </Link>
            <Button onClick={() => abrirAsignacion()}>Asignar horario</Button>
            <Button type="primary" onClick={abrirCreacion}>
              Nuevo horario
            </Button>
          </Space>
        </Space>

        <Card title="Catálogo de horarios">
          <Table<Horario>
            rowKey="id"
            columns={columns}
            dataSource={horarios}
            loading={cargando}
            pagination={false}
            scroll={{ x: 1000 }}
          />
        </Card>

        <Card title="Funcionarios">
          <Table<UsuarioHorario>
            rowKey="id"
            columns={columnasUsuarios}
            dataSource={usuarios}
            loading={cargando}
            pagination={false}
            scroll={{ x: 900 }}
          />
        </Card>
      </Space>

      <Modal
        open={modalHorario}
        title={editando ? 'Editar horario' : 'Nuevo horario'}
        okText="Guardar"
        cancelText="Cancelar"
        confirmLoading={guardando}
        onOk={() => void guardar()}
        onCancel={() => {
          setModalHorario(false);
          form.resetFields();
        }}
      >
        <Form form={form} layout="vertical">
          <Form.Item
            label="Nombre"
            name="nombre"
            rules={[
              { required: true, message: 'Ingresa el nombre.' },
              { max: 80, message: 'Máximo 80 caracteres.' },
            ]}
          >
            <Input placeholder="Ej. Administrativo 08:00–16:00" autoFocus />
          </Form.Item>
          <Space size="middle" style={{ width: '100%' }}>
            <Form.Item
              label="Hora de entrada"
              name="hora_entrada"
              rules={[{ required: true, message: 'Ingresa la hora de entrada.' }]}
            >
              <Input type="time" />
            </Form.Item>
            <Form.Item
              label="Hora de salida"
              name="hora_salida"
              rules={[{ required: true, message: 'Ingresa la hora de salida.' }]}
            >
              <Input type="time" />
            </Form.Item>
          </Space>
          <Space size="middle" style={{ width: '100%' }}>
            <Form.Item
              label="Horas de jornada"
              name="horas_jornada"
              rules={[{ required: true, message: 'Ingresa la jornada.' }]}
            >
              <InputNumber min={0.25} max={24} step={0.25} style={{ width: 160 }} />
            </Form.Item>
            <Form.Item
              label="Tolerancia (minutos)"
              name="tolerancia_minutos"
              rules={[{ required: true, message: 'Ingresa la tolerancia.' }]}
            >
              <InputNumber min={0} max={60} precision={0} style={{ width: 180 }} />
            </Form.Item>
          </Space>
          <Form.Item
            label="Días laborables"
            name="dias_laborables"
            rules={[
              {
                validator: async (_regla, valor: number[] | undefined) => {
                  if (!valor || valor.length === 0) {
                    throw new Error('Selecciona al menos un día.');
                  }
                },
              },
            ]}
          >
            <Checkbox.Group options={DIAS} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={modalAsignacion}
        title="Asignar horario"
        okText="Asignar"
        cancelText="Cancelar"
        confirmLoading={asignando}
        onOk={() => void guardarAsignacion()}
        onCancel={() => {
          setModalAsignacion(false);
          formAsignacion.resetFields();
        }}
      >
        <Form form={formAsignacion} layout="vertical">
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
            label="Horario"
            name="horario_id"
            rules={[{ required: true, message: 'Selecciona el horario.' }]}
          >
            <Select
              placeholder="Selecciona un horario activo"
              options={opcionesHorario}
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
        open={modalHistorial}
        title={`Historial de horarios de ${tituloHistorial}`}
        footer={<Button onClick={() => setModalHistorial(false)}>Cerrar</Button>}
        onCancel={() => setModalHistorial(false)}
        width={760}
      >
        {!cargandoHistorial && historial.length === 0 ? (
          <Empty description="No tiene asignaciones de horario." />
        ) : (
          <Table<HistorialItem>
            rowKey="id"
            columns={columnasHistorial}
            dataSource={historial}
            loading={cargandoHistorial}
            pagination={false}
            size="small"
          />
        )}
      </Modal>
    </main>
  );
}
