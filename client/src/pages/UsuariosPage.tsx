import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Dropdown,
  Form,
  Input,
  message,
  Modal,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { MenuProps, TableColumnsType, TableProps } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ApiError,
  apiFetch,
  type RoleCode,
} from '../api/client';
import { useAuth } from '../auth/AuthProvider';

type Departamento = {
  id: string;
  codigo: string;
  nombre: string;
  activo: boolean;
};

type Rol = {
  id: number;
  codigo: RoleCode;
  nombre: string;
  descripcion: string | null;
};

type Horario = {
  id: string;
  nombre: string;
  activo: boolean;
};

type ActorUsuario = {
  id: string;
  username: string;
  nombres: string;
  apellidos: string;
};

type UltimaActualizacion = {
  fecha_hora: string;
  accion: string | null;
  actor: ActorUsuario | null;
  aproximado: boolean;
};

type Usuario = {
  id: string;
  username: string;
  ci: string;
  nombres: string;
  apellidos: string;
  cargo: string;
  email: string | null;
  fecha_ingreso: string;
  departamento: {
    id: string;
    codigo: string;
    nombre: string;
  };
  roles: RoleCode[];
  activo: boolean;
  eliminado_en: string | null;
  debe_cambiar_password: boolean;
  supervisor_actual: {
    id: string;
    username: string;
    nombres: string;
    apellidos: string;
    vigente_desde: string;
  } | null;
  horario_actual: {
    id: string;
    nombre: string;
    vigente_desde: string;
  } | null;
  ultima_actualizacion: UltimaActualizacion;
  created_at: string;
  updated_at: string;
};

type FormularioUsuario = {
  username: string;
  ci: string;
  nombres: string;
  apellidos: string;
  cargo: string;
  fecha_ingreso: string;
  email?: string;
  departamento_id: string;
  roles?: RoleCode[];
};

type FormularioRoles = {
  roles: RoleCode[];
};

type FormularioAsignacion = {
  destino_id: string;
  vigente_desde?: string;
};

type FormularioEdicionMasiva = {
  departamento_id?: string;
  cargo?: string;
  horario_id?: string;
  supervisor_id?: string;
  vigente_desde?: string;
};

type ResultadoEdicionLote = {
  total: number;
  actualizados: number;
  sin_cambios: number;
  actualizados_usuarios: string[];
  sin_cambios_usuarios: string[];
};

const roleLabels: Record<RoleCode, string> = {
  USER: 'Funcionario',
  USER_APROBADOR: 'Aprobador',
  USER_RRHH: 'Recursos Humanos',
  ADMIN: 'Administrador',
};

const roleColors: Record<RoleCode, string> = {
  USER: 'blue',
  USER_APROBADOR: 'gold',
  USER_RRHH: 'green',
  ADMIN: 'red',
};

function formatearFecha(fecha: string): string {
  const [anio, mes, dia] = fecha.split('-');
  return anio && mes && dia ? `${dia}/${mes}/${anio}` : fecha;
}

function formatearFechaHora(valor: string): string {
  const fecha = new Date(valor);

  if (Number.isNaN(fecha.getTime())) {
    return valor;
  }

  const partes = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/La_Paz',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(fecha);
  const obtener = (tipo: Intl.DateTimeFormatPartTypes) =>
    partes.find((parte) => parte.type === tipo)?.value ?? '';

  return `${obtener('day')}/${obtener('month')}/${obtener('year')} ${obtener('hour')}:${obtener('minute')}`;
}

const accionLabels: Record<string, string> = {
  CREAR: 'Registro creado',
  ACTUALIZAR: 'Datos editados',
  CAMBIAR_ROLES: 'Cambio de roles',
  ASIGNAR_SUPERVISOR: 'Superior asignado',
  ASIGNAR_HORARIO: 'Horario asignado',
  DESACTIVAR: 'Cuenta desactivada',
  REACTIVAR: 'Cuenta reactivada',
  ELIMINAR: 'Baja lógica',
  RESTABLECER_PASSWORD: 'Contraseña restablecida',
  CAMBIAR_PASSWORD: 'Cambio de contraseña',
};

function etiquetaAccion(ultima: UltimaActualizacion | undefined): string {
  if (!ultima?.accion) {
    return ultima?.aproximado ? 'Registro anterior' : 'Sin detalle';
  }

  return accionLabels[ultima.accion] ?? ultima.accion;
}

function fechaUltimaActualizacion(usuario: Usuario): number {
  const valor = usuario.ultima_actualizacion?.fecha_hora ?? usuario.updated_at;
  const fecha = new Date(valor).getTime();
  return Number.isNaN(fecha) ? 0 : fecha;
}

function obtenerMensajeError(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }

  return 'No se pudo completar la solicitud. Intenta nuevamente.';
}

export default function UsuariosPage() {
  const { user } = useAuth();
  const esAdmin = Boolean(user?.roles.includes('ADMIN'));

  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [departamentos, setDepartamentos] = useState<Departamento[]>([]);
  const [roles, setRoles] = useState<Rol[]>([]);
  const [horarios, setHorarios] = useState<Horario[]>([]);
  const [cargando, setCargando] = useState(true);

  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('no_eliminados');
  const [filtroDepartamento, setFiltroDepartamento] = useState<string | undefined>();
  const [filtroRol, setFiltroRol] = useState<RoleCode | undefined>();
  const [incluirEliminados, setIncluirEliminados] = useState(false);

  const [modalFormulario, setModalFormulario] = useState(false);
  const [usuarioEditando, setUsuarioEditando] = useState<Usuario | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [formUsuario] = Form.useForm<FormularioUsuario>();

  const [modalRoles, setModalRoles] = useState(false);
  const [usuarioRoles, setUsuarioRoles] = useState<Usuario | null>(null);
  const [guardandoRoles, setGuardandoRoles] = useState(false);
  const [formRoles] = Form.useForm<FormularioRoles>();

  const [modalAsignacion, setModalAsignacion] = useState<'superior' | 'horario' | null>(
    null,
  );
  const [usuarioAsignacion, setUsuarioAsignacion] = useState<Usuario | null>(null);
  const [guardandoAsignacion, setGuardandoAsignacion] = useState(false);
  const [formAsignacion] = Form.useForm<FormularioAsignacion>();

  const [passwordTemporal, setPasswordTemporal] = useState<{
    username: string;
    password: string;
  } | null>(null);

  const [seleccionados, setSeleccionados] = useState<string[]>([]);
  const [modalEdicionMasiva, setModalEdicionMasiva] = useState(false);
  const [guardandoMasivo, setGuardandoMasivo] = useState(false);
  const [formMasivo] = Form.useForm<FormularioEdicionMasiva>();

  const cargarDatos = useCallback(async () => {
    setCargando(true);

    try {
      const [usuariosData, departamentosData, rolesData, horariosData] =
        await Promise.all([
          apiFetch<Usuario[]>('/api/usuarios?incluir_eliminados=true'),
          apiFetch<Departamento[]>('/api/departamentos'),
          apiFetch<Rol[]>('/api/usuarios/roles'),
          apiFetch<Horario[]>('/api/horarios'),
        ]);

      setUsuarios(usuariosData);
      setSeleccionados((actuales) =>
        actuales.filter((id) => {
          const usuario = usuariosData.find((item) => item.id === id);
          return Boolean(usuario && !usuario.eliminado_en);
        }),
      );
      setDepartamentos(departamentosData);
      setRoles(rolesData);
      setHorarios(horariosData);
    } catch (error) {
      message.error(obtenerMensajeError(error));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargarDatos();
  }, [cargarDatos]);

  const usuariosFiltrados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();

    const filtrados = usuarios.filter((usuario) => {
      if (!incluirEliminados && usuario.eliminado_en) {
        return false;
      }

      if (filtroEstado === 'activos' && (!usuario.activo || usuario.eliminado_en)) {
        return false;
      }

      if (filtroEstado === 'inactivos' && (usuario.activo || usuario.eliminado_en)) {
        return false;
      }

      if (filtroEstado === 'eliminados' && !usuario.eliminado_en) {
        return false;
      }

      if (
        filtroDepartamento &&
        usuario.departamento.id !== filtroDepartamento
      ) {
        return false;
      }

      if (filtroRol && !usuario.roles.includes(filtroRol)) {
        return false;
      }

      if (!texto) {
        return true;
      }

      const contenido = [
        usuario.username,
        usuario.ci,
        usuario.nombres,
        usuario.apellidos,
        usuario.cargo,
        usuario.email ?? '',
        usuario.departamento.nombre,
      ]
        .join(' ')
        .toLowerCase();

      return contenido.includes(texto);
    });

    if (filtroEstado === 'ultimos_actualizados') {
      return [...filtrados].sort(
        (a, b) => fechaUltimaActualizacion(b) - fechaUltimaActualizacion(a),
      );
    }

    return filtrados;
  }, [
    usuarios,
    busqueda,
    filtroEstado,
    filtroDepartamento,
    filtroRol,
    incluirEliminados,
  ]);

  const opcionesDepartamento = departamentos.map((departamento) => ({
    value: departamento.id,
    label: `${departamento.codigo} - ${departamento.nombre}${
      departamento.activo ? '' : ' (inactivo)'
    }`,
    disabled: !departamento.activo,
  }));

  const opcionesRol = roles.map((rol) => ({
    value: rol.codigo,
    label: `${rol.nombre} (${rol.codigo})`,
  }));

  const abrirCrear = () => {
    setUsuarioEditando(null);
    formUsuario.resetFields();
    formUsuario.setFieldsValue({
      roles: esAdmin ? ['USER'] : undefined,
    });
    setModalFormulario(true);
  };

  const abrirEditar = (usuario: Usuario) => {
    setUsuarioEditando(usuario);
    formUsuario.resetFields();
    formUsuario.setFieldsValue({
      username: usuario.username,
      ci: usuario.ci,
      nombres: usuario.nombres,
      apellidos: usuario.apellidos,
      cargo: usuario.cargo,
      fecha_ingreso: usuario.fecha_ingreso,
      email: usuario.email ?? undefined,
      departamento_id: usuario.departamento.id,
    });
    setModalFormulario(true);
  };

  const guardarUsuario = async () => {
    try {
      const valores = await formUsuario.validateFields();
      const payload = {
        username: valores.username.trim(),
        ci: valores.ci.trim(),
        nombres: valores.nombres.trim(),
        apellidos: valores.apellidos.trim(),
        cargo: valores.cargo.trim(),
        fecha_ingreso: valores.fecha_ingreso,
        email: valores.email?.trim() ? valores.email.trim() : null,
        departamento_id: valores.departamento_id,
        ...(esAdmin && !usuarioEditando && valores.roles?.length
          ? { roles: valores.roles }
          : {}),
      };

      setGuardando(true);

      if (usuarioEditando) {
        await apiFetch<Usuario>(`/api/usuarios/${usuarioEditando.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        message.success('Funcionario actualizado.');
      } else {
        const respuesta = await apiFetch<{
          usuario: Usuario;
          password_temporal: string;
        }>('/api/usuarios', {
          method: 'POST',
          body: JSON.stringify(payload),
        });

        setPasswordTemporal({
          username: respuesta.usuario.username,
          password: respuesta.password_temporal,
        });
        message.success('Funcionario registrado.');
      }

      setModalFormulario(false);
      await cargarDatos();
    } catch (error) {
      if (error instanceof ApiError) {
        message.error(error.message);
      } else if (
        typeof error === 'object' &&
        error !== null &&
        'errorFields' in error
      ) {
        return;
      } else {
        message.error(obtenerMensajeError(error));
      }
    } finally {
      setGuardando(false);
    }
  };

  const abrirRoles = (usuario: Usuario) => {
    setUsuarioRoles(usuario);
    formRoles.setFieldsValue({
      roles: usuario.roles,
    });
    setModalRoles(true);
  };

  const guardarRoles = async () => {
    if (!usuarioRoles) {
      return;
    }

    try {
      const valores = await formRoles.validateFields();
      setGuardandoRoles(true);
      await apiFetch<Usuario>(`/api/usuarios/${usuarioRoles.id}/roles`, {
        method: 'PATCH',
        body: JSON.stringify({ roles: valores.roles }),
      });
      message.success('Roles actualizados.');
      setModalRoles(false);
      await cargarDatos();
    } catch (error) {
      message.error(obtenerMensajeError(error));
    } finally {
      setGuardandoRoles(false);
    }
  };

  const abrirAsignacion = (tipo: 'superior' | 'horario', usuario: Usuario) => {
    setUsuarioAsignacion(usuario);
    formAsignacion.resetFields();
    setModalAsignacion(tipo);
  };

  const guardarAsignacion = async () => {
    if (!usuarioAsignacion || !modalAsignacion) {
      return;
    }

    try {
      const valores = await formAsignacion.validateFields();
      setGuardandoAsignacion(true);

      if (modalAsignacion === 'superior') {
        await apiFetch('/api/jerarquia/asignaciones', {
          method: 'POST',
          body: JSON.stringify({
            usuario_id: usuarioAsignacion.id,
            supervisor_id: valores.destino_id,
            vigente_desde: valores.vigente_desde || undefined,
          }),
        });
        message.success('Superior inmediato asignado.');
      } else {
        await apiFetch('/api/horarios/asignaciones', {
          method: 'POST',
          body: JSON.stringify({
            usuario_id: usuarioAsignacion.id,
            horario_id: valores.destino_id,
            vigente_desde: valores.vigente_desde || undefined,
          }),
        });
        message.success('Horario asignado.');
      }

      setModalAsignacion(null);
      await cargarDatos();
    } catch (error) {
      message.error(obtenerMensajeError(error));
    } finally {
      setGuardandoAsignacion(false);
    }
  };

  const restablecerPassword = (usuario: Usuario) => {
    Modal.confirm({
      title: 'Restablecer contraseña',
      content: `Se generará una contraseña temporal para ${usuario.nombres} ${usuario.apellidos} y se cerrarán sus sesiones activas.`,
      okText: 'Restablecer',
      cancelText: 'Cancelar',
      onOk: async () => {
        try {
          const respuesta = await apiFetch<{ password_temporal: string }>(
            `/api/usuarios/${usuario.id}/restablecer-password`,
            { method: 'POST' },
          );
          setPasswordTemporal({
            username: usuario.username,
            password: respuesta.password_temporal,
          });
          message.success('Contraseña restablecida.');
          await cargarDatos();
        } catch (error) {
          message.error(obtenerMensajeError(error));
          throw error;
        }
      },
    });
  };

  const cambiarEstado = (usuario: Usuario, accion: 'desactivar' | 'reactivar') => {
    const esDesactivar = accion === 'desactivar';

    Modal.confirm({
      title: esDesactivar ? 'Desactivar funcionario' : 'Reactivar funcionario',
      content: esDesactivar
        ? `La cuenta de ${usuario.nombres} ${usuario.apellidos} quedará inactiva y no podrá iniciar sesión.`
        : `La cuenta de ${usuario.nombres} ${usuario.apellidos} volverá a estar activa.`,
      okText: esDesactivar ? 'Desactivar' : 'Reactivar',
      cancelText: 'Cancelar',
      okButtonProps: { danger: esDesactivar },
      onOk: async () => {
        try {
          await apiFetch(`/api/usuarios/${usuario.id}/${accion}`, {
            method: 'PATCH',
          });
          message.success(
            esDesactivar ? 'Funcionario desactivado.' : 'Funcionario reactivado.',
          );
          await cargarDatos();
        } catch (error) {
          message.error(obtenerMensajeError(error));
          throw error;
        }
      },
    });
  };

  const eliminarUsuario = (usuario: Usuario) => {
    Modal.confirm({
      title: 'Eliminar funcionario',
      content: `Se aplicará baja lógica a ${usuario.nombres} ${usuario.apellidos}. Sus registros históricos se conservarán y no podrá volver a iniciar sesión.`,
      okText: 'Eliminar',
      cancelText: 'Cancelar',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await apiFetch(`/api/usuarios/${usuario.id}`, {
            method: 'DELETE',
          });
          message.success('Funcionario eliminado.');
          await cargarDatos();
        } catch (error) {
          message.error(obtenerMensajeError(error));
          throw error;
        }
      },
    });
  };

  const alternarSeleccion = (usuario: Usuario) => {
    if (usuario.eliminado_en) {
      return;
    }

    setSeleccionados((actuales) =>
      actuales.includes(usuario.id)
        ? actuales.filter((id) => id !== usuario.id)
        : [...actuales, usuario.id],
    );
  };

  const abrirEdicionMasiva = () => {
    if (seleccionados.length === 0) {
      return;
    }

    formMasivo.resetFields();
    setModalEdicionMasiva(true);
  };

  const guardarEdicionMasiva = async () => {
    try {
      const valores = await formMasivo.validateFields();
      const payload: Record<string, unknown> = { ids: seleccionados };

      if (valores.departamento_id) {
        payload.departamento_id = valores.departamento_id;
      }

      if (valores.cargo?.trim()) {
        payload.cargo = valores.cargo.trim();
      }

      if (valores.horario_id) {
        payload.horario_id = valores.horario_id;
      }

      if (valores.supervisor_id) {
        payload.supervisor_id = valores.supervisor_id;
      }

      if (valores.vigente_desde) {
        payload.vigente_desde = valores.vigente_desde;
      }

      if (Object.keys(payload).length === 1) {
        message.warning('Selecciona al menos un dato para actualizar.');
        return;
      }

      setGuardandoMasivo(true);
      const respuesta = await apiFetch<ResultadoEdicionLote>(
        '/api/usuarios/lote',
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        },
      );

      const detalleSinCambios =
        respuesta.sin_cambios > 0
          ? ` ${respuesta.sin_cambios} no requerían cambios.`
          : '';
      message.success(
        `Se actualizaron ${respuesta.actualizados} funcionario(s).${detalleSinCambios}`,
      );
      setModalEdicionMasiva(false);
      setSeleccionados([]);
      await cargarDatos();
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'errorFields' in error
      ) {
        return;
      }

      message.error(obtenerMensajeError(error));
    } finally {
      setGuardandoMasivo(false);
    }
  };

  const manejarAccion = (accion: string, usuario: Usuario) => {
    switch (accion) {
      case 'seleccionar':
        alternarSeleccion(usuario);
        break;
      case 'editar':
        abrirEditar(usuario);
        break;
      case 'roles':
        abrirRoles(usuario);
        break;
      case 'superior':
        abrirAsignacion('superior', usuario);
        break;
      case 'horario':
        abrirAsignacion('horario', usuario);
        break;
      case 'reset':
        restablecerPassword(usuario);
        break;
      case 'desactivar':
        cambiarEstado(usuario, 'desactivar');
        break;
      case 'reactivar':
        cambiarEstado(usuario, 'reactivar');
        break;
      case 'eliminar':
        eliminarUsuario(usuario);
        break;
    }
  };

  const construirAcciones = (usuario: Usuario): MenuProps['items'] => {
    const items: MenuProps['items'] = [
      {
        key: 'seleccionar',
        label: seleccionados.includes(usuario.id)
          ? 'Quitar de selección'
          : 'Seleccionar',
      },
      {
        type: 'divider',
      },
      {
        key: 'editar',
        label: 'Editar datos',
      },
      {
        key: 'superior',
        label: 'Asignar superior',
      },
      {
        key: 'horario',
        label: 'Asignar horario',
      },
    ];

    if (esAdmin) {
      items.push(
        {
          key: 'roles',
          label: 'Cambiar roles',
        },
        {
          type: 'divider',
        },
        {
          key: 'reset',
          label: 'Restablecer contraseña',
        },
        {
          key: usuario.activo ? 'desactivar' : 'reactivar',
          label: usuario.activo ? 'Desactivar cuenta' : 'Reactivar cuenta',
          disabled: usuario.id === user?.id,
        },
        {
          key: 'eliminar',
          label: 'Eliminar (baja lógica)',
          danger: true,
          disabled: usuario.id === user?.id,
        },
      );
    }

    return items;
  };

  const columnasUltimosCambios: TableColumnsType<Usuario> = [
    {
      title: 'Último cambio',
      key: 'ultimo_cambio',
      width: 190,
      render: (_, usuario) => {
        const ultima = usuario.ultima_actualizacion;
        return (
          <Space direction="vertical" size={0}>
            <span>
              {formatearFechaHora(ultima?.fecha_hora ?? usuario.updated_at)}
            </span>
            <Typography.Text type="secondary">
              {etiquetaAccion(ultima)}
            </Typography.Text>
          </Space>
        );
      },
    },
    {
      title: 'Modificado por',
      key: 'modificado_por',
      width: 220,
      render: (_, usuario) => {
        const actor = usuario.ultima_actualizacion?.actor;

        if (!actor) {
          return (
            <Typography.Text type="secondary">Sin registro</Typography.Text>
          );
        }

        return (
          <Space direction="vertical" size={0}>
            <span>
              {actor.apellidos}, {actor.nombres}
            </span>
            <Typography.Text type="secondary">{actor.username}</Typography.Text>
          </Space>
        );
      },
    },
  ];

  const columns: TableColumnsType<Usuario> = [
    {
      title: 'Funcionario',
      key: 'funcionario',
      width: 240,
      render: (_, usuario) => (
        <Space direction="vertical" size={0}>
          <Typography.Text strong>
            {usuario.apellidos}, {usuario.nombres}
          </Typography.Text>
          <Typography.Text type="secondary">
            {usuario.username} · CI {usuario.ci}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: 'Cargo',
      dataIndex: 'cargo',
      width: 180,
    },
    {
      title: 'Departamento',
      key: 'departamento',
      width: 190,
      render: (_, usuario) => (
        <Space direction="vertical" size={0}>
          <span>{usuario.departamento.nombre}</span>
          <Typography.Text type="secondary">
            {usuario.departamento.codigo}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: 'Roles',
      key: 'roles',
      width: 190,
      render: (_, usuario) => (
        <Space wrap size={[4, 4]}>
          {usuario.roles.map((rol) => (
            <Tag color={roleColors[rol]} key={rol}>
              {roleLabels[rol]}
            </Tag>
          ))}
        </Space>
      ),
    },
    {
      title: 'Superior / Horario',
      key: 'asignaciones',
      width: 230,
      render: (_, usuario) => (
        <Space direction="vertical" size={2}>
          <Typography.Text>
            Superior: {usuario.supervisor_actual
              ? `${usuario.supervisor_actual.apellidos}, ${usuario.supervisor_actual.nombres}`
              : 'Sin asignar'}
          </Typography.Text>
          <Typography.Text type="secondary">
            Horario: {usuario.horario_actual?.nombre ?? 'Sin asignar'}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: 'Ingreso',
      dataIndex: 'fecha_ingreso',
      width: 110,
      render: (fecha: string) => formatearFecha(fecha),
    },
    {
      title: 'Estado',
      key: 'estado',
      width: 120,
      render: (_, usuario) => {
        if (usuario.eliminado_en) {
          return <Tag color="default">Eliminado</Tag>;
        }

        return usuario.activo ? (
          <Tag color="success">Activo</Tag>
        ) : (
          <Tag color="default">Inactivo</Tag>
        );
      },
    },
    ...(filtroEstado === 'ultimos_actualizados' ? columnasUltimosCambios : []),
    {
      title: 'Acciones',
      key: 'acciones',
      fixed: 'right',
      width: 110,
      render: (_, usuario) => {
        if (usuario.eliminado_en) {
          return <Typography.Text type="secondary">—</Typography.Text>;
        }

        return (
          <Dropdown
            trigger={['click']}
            menu={{
              items: construirAcciones(usuario),
              onClick: ({ key }) => manejarAccion(key, usuario),
            }}
          >
            <Button size="small">Gestionar</Button>
          </Dropdown>
        );
      },
    },
  ];

  const supervisoresDisponibles = usuarios.filter(
    (usuario) =>
      usuario.activo &&
      !usuario.eliminado_en &&
      usuario.roles.includes('USER_APROBADOR'),
  );

  const opcionesSuperiores = supervisoresDisponibles
    .filter((usuario) => usuario.id !== usuarioAsignacion?.id)
    .map((usuario) => ({
      value: usuario.id,
      label: `${usuario.apellidos}, ${usuario.nombres} (${usuario.username})`,
    }));

  const opcionesSuperioresMasivo = supervisoresDisponibles.map((usuario) => ({
    value: usuario.id,
    label: `${usuario.apellidos}, ${usuario.nombres} (${usuario.username})`,
  }));

  const opcionesHorarios = horarios
    .filter((horario) => horario.activo)
    .map((horario) => ({
      value: horario.id,
      label: horario.nombre,
    }));

  const rowSelection: TableProps<Usuario>['rowSelection'] = {
    selectedRowKeys: seleccionados,
    onChange: (claves) => setSeleccionados(claves.map(String)),
    preserveSelectedRowKeys: true,
    getCheckboxProps: (usuario) => ({
      disabled: Boolean(usuario.eliminado_en),
    }),
  };

  return (
    <main className="page-shell">
      <Space direction="vertical" size="large" style={{ width: '100%' }}>
        <Row justify="space-between" align="middle" gutter={[16, 16]}>
          <Col>
            <Typography.Title level={2} style={{ margin: 0 }}>
              Funcionarios
            </Typography.Title>
            <Typography.Text type="secondary">
              Registro, roles, asignaciones y estado de las cuentas institucionales.
            </Typography.Text>
          </Col>
          <Col>
            <Space>
              {esAdmin && <Link to="/personas/importaciones">Importaciones</Link>}
              <Button type="primary" onClick={abrirCrear}>
                Nuevo funcionario
              </Button>
              <Link to="/">Volver al inicio</Link>
            </Space>
          </Col>
        </Row>

        <Card>
          <Space wrap size="middle" style={{ marginBottom: 16 }}>
            <Input.Search
              allowClear
              placeholder="Buscar por nombre, CI, username, cargo o email"
              style={{ width: 320 }}
              value={busqueda}
              onChange={(evento) => setBusqueda(evento.target.value)}
            />
            <Select
              style={{ width: 200 }}
              value={filtroEstado}
              onChange={setFiltroEstado}
              options={[
                { value: 'no_eliminados', label: 'No eliminados' },
                { value: 'ultimos_actualizados', label: 'Últimos actualizados' },
                { value: 'activos', label: 'Solo activos' },
                { value: 'inactivos', label: 'Solo inactivos' },
                { value: 'eliminados', label: 'Solo eliminados' },
              ]}
            />
            <Select
              allowClear
              placeholder="Departamento"
              style={{ width: 230 }}
              value={filtroDepartamento}
              onChange={setFiltroDepartamento}
              options={departamentos.map((departamento) => ({
                value: departamento.id,
                label: `${departamento.codigo} - ${departamento.nombre}`,
              }))}
            />
            <Select
              allowClear
              placeholder="Rol"
              style={{ width: 210 }}
              value={filtroRol}
              onChange={setFiltroRol}
              options={opcionesRol}
            />
            <Checkbox
              checked={incluirEliminados}
              onChange={(evento) => setIncluirEliminados(evento.target.checked)}
            >
              Incluir eliminados
            </Checkbox>
          </Space>

          {filtroEstado === 'ultimos_actualizados' && (
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 16 }}
              message="Últimos actualizados"
              description="Funcionarios ordenados por su última modificación, de la más reciente a la más antigua. Se muestra la fecha del cambio y quién lo realizó."
            />
          )}

          {seleccionados.length > 0 && (
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 16 }}
              message={`${seleccionados.length} funcionario(s) seleccionado(s)`}
              description="Puedes cambiar departamento, cargo, horario o superior inmediato para todos los seleccionados a la vez."
              action={
                <Space>
                  <Button
                    type="primary"
                    size="small"
                    onClick={abrirEdicionMasiva}
                  >
                    Editar seleccionados
                  </Button>
                  <Button size="small" onClick={() => setSeleccionados([])}>
                    Limpiar selección
                  </Button>
                </Space>
              }
            />
          )}

          <Table<Usuario>
            rowKey="id"
            loading={cargando}
            columns={columns}
            rowSelection={rowSelection}
            dataSource={usuariosFiltrados}
            scroll={{ x: filtroEstado === 'ultimos_actualizados' ? 1920 : 1560 }}
            pagination={{
              pageSize: 10,
              showSizeChanger: true,
              showTotal: (total) => `${total} funcionario(s)`,
            }}
          />
        </Card>
      </Space>

      <Modal
        open={modalFormulario}
        title={usuarioEditando ? 'Editar funcionario' : 'Nuevo funcionario'}
        onCancel={() => setModalFormulario(false)}
        onOk={() => void guardarUsuario()}
        okText={usuarioEditando ? 'Guardar cambios' : 'Registrar'}
        cancelText="Cancelar"
        confirmLoading={guardando}
        width={760}
        destroyOnHidden
      >
        <Form<FormularioUsuario>
          form={formUsuario}
          layout="vertical"
          requiredMark={false}
        >
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item
                label="Username"
                name="username"
                rules={[{ required: true, message: 'Ingresa el username' }]}
              >
                <Input maxLength={50} autoComplete="off" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                label="CI"
                name="ci"
                rules={[{ required: true, message: 'Ingresa la CI' }]}
              >
                <Input maxLength={20} autoComplete="off" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                label="Nombres"
                name="nombres"
                rules={[{ required: true, message: 'Ingresa los nombres' }]}
              >
                <Input maxLength={100} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                label="Apellidos"
                name="apellidos"
                rules={[{ required: true, message: 'Ingresa los apellidos' }]}
              >
                <Input maxLength={100} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                label="Cargo"
                name="cargo"
                rules={[{ required: true, message: 'Ingresa el cargo' }]}
              >
                <Input maxLength={120} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                label="Fecha de ingreso"
                name="fecha_ingreso"
                rules={[{ required: true, message: 'Selecciona la fecha de ingreso' }]}
              >
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                label="Email"
                name="email"
                rules={[{ type: 'email', message: 'Ingresa un email válido' }]}
              >
                <Input maxLength={150} autoComplete="off" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                label="Departamento"
                name="departamento_id"
                rules={[{ required: true, message: 'Selecciona el departamento' }]}
              >
                <Select
                  showSearch
                  optionFilterProp="label"
                  placeholder="Selecciona un departamento"
                  options={opcionesDepartamento}
                />
              </Form.Item>
            </Col>
            {esAdmin && !usuarioEditando && (
              <Col xs={24}>
                <Form.Item
                  label="Roles iniciales"
                  name="roles"
                  extra="Si no seleccionas ninguno, el funcionario recibirá el rol USER."
                >
                  <Select
                    mode="multiple"
                    placeholder="Selecciona roles"
                    options={opcionesRol}
                  />
                </Form.Item>
              </Col>
            )}
          </Row>
          {!usuarioEditando && (
            <Alert
              type="info"
              showIcon
              message="Se generará una contraseña temporal que se mostrará una sola vez al registrar la cuenta."
            />
          )}
        </Form>
      </Modal>

      <Modal
        open={modalRoles}
        title={`Roles de ${usuarioRoles?.nombres ?? ''} ${usuarioRoles?.apellidos ?? ''}`}
        onCancel={() => setModalRoles(false)}
        onOk={() => void guardarRoles()}
        okText="Guardar roles"
        cancelText="Cancelar"
        confirmLoading={guardandoRoles}
        destroyOnHidden
      >
        <Form<FormularioRoles> form={formRoles} layout="vertical" requiredMark={false}>
          <Form.Item
            label="Roles asignados"
            name="roles"
            rules={[{ required: true, message: 'Selecciona al menos un rol' }]}
          >
            <Select mode="multiple" placeholder="Selecciona roles" options={opcionesRol} />
          </Form.Item>
          <Alert
            type="warning"
            showIcon
            message="Los cambios de roles afectan los permisos del funcionario. No se puede dejar el sistema sin cuentas activas de ADMIN o USER_RRHH."
          />
        </Form>
      </Modal>

      <Modal
        open={modalAsignacion !== null}
        title={
          modalAsignacion === 'superior'
            ? `Asignar superior a ${usuarioAsignacion?.nombres ?? ''} ${usuarioAsignacion?.apellidos ?? ''}`
            : `Asignar horario a ${usuarioAsignacion?.nombres ?? ''} ${usuarioAsignacion?.apellidos ?? ''}`
        }
        onCancel={() => setModalAsignacion(null)}
        onOk={() => void guardarAsignacion()}
        okText="Asignar"
        cancelText="Cancelar"
        confirmLoading={guardandoAsignacion}
        destroyOnHidden
      >
        <Form<FormularioAsignacion>
          form={formAsignacion}
          layout="vertical"
          requiredMark={false}
        >
          <Form.Item
            label={modalAsignacion === 'superior' ? 'Superior inmediato' : 'Horario'}
            name="destino_id"
            rules={[{ required: true, message: 'Selecciona una opción' }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              placeholder={
                modalAsignacion === 'superior'
                  ? 'Selecciona un superior'
                  : 'Selecciona un horario'
              }
              options={
                modalAsignacion === 'superior' ? opcionesSuperiores : opcionesHorarios
              }
              disabled={
                (modalAsignacion === 'superior' && opcionesSuperiores.length === 0) ||
                (modalAsignacion === 'horario' && opcionesHorarios.length === 0)
              }
            />
          </Form.Item>
          {modalAsignacion === 'superior' && opcionesSuperiores.length === 0 && (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 16 }}
              message="No hay superiores disponibles."
              description="Solo pueden ser superiores los funcionarios activos con el rol USER_APROBADOR."
            />
          )}
          {modalAsignacion === 'horario' && opcionesHorarios.length === 0 && (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 16 }}
              message="No hay horarios activos."
              description="Primero crea o activa un horario en la sección Horarios."
            />
          )}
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
        open={modalEdicionMasiva}
        title={`Edición masiva de ${seleccionados.length} funcionario(s)`}
        onCancel={() => setModalEdicionMasiva(false)}
        onOk={() => void guardarEdicionMasiva()}
        okText="Aplicar cambios"
        cancelText="Cancelar"
        confirmLoading={guardandoMasivo}
        width={640}
        destroyOnHidden
      >
        <Form<FormularioEdicionMasiva>
          form={formMasivo}
          layout="vertical"
          requiredMark={false}
        >
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
            message="Solo se aplicarán los campos que completes."
            description="Los campos vacíos dejarán el dato actual de cada funcionario sin cambios."
          />
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item label="Departamento" name="departamento_id">
                <Select
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  placeholder="Sin cambios"
                  options={opcionesDepartamento}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item label="Cargo" name="cargo">
                <Input allowClear maxLength={120} placeholder="Sin cambios" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item label="Horario" name="horario_id">
                <Select
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  placeholder="Sin cambios"
                  options={opcionesHorarios}
                  notFoundContent="No hay horarios activos"
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                label="Superior inmediato"
                name="supervisor_id"
                extra="Solo funcionarios activos con rol USER_APROBADOR."
              >
                <Select
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  placeholder="Sin cambios"
                  options={opcionesSuperioresMasivo}
                  notFoundContent="No hay funcionarios activos con rol USER_APROBADOR"
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                label="Vigente desde"
                name="vigente_desde"
                extra="Aplica a horario y superior. Debe ser posterior a la vigencia actual de cada funcionario."
              >
                <Input type="date" />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      <Modal
        open={passwordTemporal !== null}
        title="Contraseña temporal"
        onCancel={() => setPasswordTemporal(null)}
        footer={
          <Button type="primary" onClick={() => setPasswordTemporal(null)}>
            Entendido
          </Button>
        }
        destroyOnHidden
      >
        {passwordTemporal && (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Alert
              type="warning"
              showIcon
              message="Esta contraseña se muestra una sola vez. Compártela por un canal seguro."
            />
            <div>
              <Typography.Text type="secondary">Usuario</Typography.Text>
              <div>{passwordTemporal.username}</div>
            </div>
            <div>
              <Typography.Text type="secondary">Contraseña temporal</Typography.Text>
              <div style={{ marginTop: 4 }}>
                <Typography.Text code copyable style={{ fontSize: 16 }}>
                  {passwordTemporal.password}
                </Typography.Text>
              </div>
            </div>
            <Typography.Text type="secondary">
              El funcionario deberá cambiarla obligatoriamente al iniciar sesión.
            </Typography.Text>
          </Space>
        )}
      </Modal>
    </main>
  );
}
