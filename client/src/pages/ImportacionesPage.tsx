import {
  Alert,
  Button,
  Card,
  Col,
  message,
  Modal,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  Upload,
} from 'antd';
import type { TableColumnsType, UploadFile } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, apiFetch } from '../api/client';

type TipoImportacion = 'departamentos' | 'horarios' | 'usuarios';

type ErrorImportacion = {
  fila: number;
  campo?: string;
  mensaje: string;
};

type Lote = {
  id: string;
  tipo: TipoImportacion;
  nombre_archivo: string;
  estado: string;
  total_filas: number;
  filas_ok: number;
  filas_error: number;
  errores: ErrorImportacion[];
  creado_por: string;
  creador: string | null;
  created_at: string;
  aplicado_en: string | null;
};

type CredencialTemporal = {
  username: string;
  password_temporal: string;
};

type ResultadoImportacion = {
  lote: Lote;
  credenciales_temporales?: CredencialTemporal[];
};

type ErrorPayloadImportacion = {
  lote?: Lote;
  errores?: ErrorImportacion[];
};

const MAX_BYTES = 5 * 1024 * 1024;

const tipoLabels: Record<TipoImportacion, string> = {
  departamentos: 'Departamentos',
  horarios: 'Horarios',
  usuarios: 'Funcionarios',
};

const estadoLabels: Record<string, { label: string; color: string }> = {
  VALIDANDO: { label: 'Validando', color: 'gold' },
  ERROR: { label: 'Con errores', color: 'red' },
  APLICADO: { label: 'Aplicado', color: 'green' },
};

const columnasRequeridas: Record<TipoImportacion, string> = {
  departamentos:
    'codigo, nombre. Opcional: padre_codigo (debe existir o estar en el mismo archivo).',
  horarios:
    'nombre, hora_entrada, hora_salida, horas_jornada, tolerancia_minutos, dias_laborables. Los días se separan con coma o barra.',
  usuarios:
    'username, ci, nombres, apellidos, cargo, fecha_ingreso (AAAA-MM-DD o DD/MM/AAAA), departamento_codigo. Opcionales: email, roles (separados por | o ;), superior_username, horario_nombre. Alias aceptados: nombre→nombres, sigla→departamento_codigo, correo→email, horario→horario_nombre, superior→superior_username. El horario se indica por nombre y el superior por username (debe tener rol USER_APROBADOR).',
};

function formatearFechaHora(fecha: string | null): string {
  if (!fecha) {
    return '—';
  }

  return new Date(fecha).toLocaleString('es-BO', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

function obtenerMensajeError(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }

  return 'No se pudo completar la importación. Intenta nuevamente.';
}

export default function ImportacionesPage() {
  const [tipo, setTipo] = useState<TipoImportacion>('usuarios');
  const [archivo, setArchivo] = useState<File | null>(null);
  const [listaArchivos, setListaArchivos] = useState<UploadFile[]>([]);
  const [importando, setImportando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoImportacion | null>(null);
  const [errorImportacion, setErrorImportacion] = useState<{
    mensaje: string;
    errores: ErrorImportacion[];
  } | null>(null);

  const [lotes, setLotes] = useState<Lote[]>([]);
  const [cargandoLotes, setCargandoLotes] = useState(true);
  const [filtroTipo, setFiltroTipo] = useState<'todos' | TipoImportacion>('todos');
  const [detalle, setDetalle] = useState<Lote | null>(null);

  const cargarLotes = useCallback(async () => {
    setCargandoLotes(true);

    try {
      const sufijo = filtroTipo === 'todos' ? '' : `?tipo=${filtroTipo}`;
      const datos = await apiFetch<Lote[]>(`/api/importaciones${sufijo}`);
      setLotes(datos);
    } catch (error) {
      message.error(obtenerMensajeError(error));
    } finally {
      setCargandoLotes(false);
    }
  }, [filtroTipo]);

  useEffect(() => {
    void cargarLotes();
  }, [cargarLotes]);

  const seleccionarArchivo = (file: File) => {
    const extension = file.name.toLowerCase().split('.').pop();

    if (extension !== 'csv' && extension !== 'xlsx') {
      message.error('El archivo debe ser .csv o .xlsx (no se acepta .xls).');
      return false;
    }

    if (file.size > MAX_BYTES) {
      message.error('El archivo supera el límite de 5 MB.');
      return false;
    }

    setArchivo(file);
    setListaArchivos([
      {
        uid: file.name,
        name: file.name,
        status: 'done',
      },
    ]);
    return false;
  };

  const limpiarArchivo = () => {
    setArchivo(null);
    setListaArchivos([]);
  };

  const importar = async () => {
    if (!archivo) {
      message.error('Selecciona un archivo CSV o XLSX.');
      return;
    }

    const formulario = new FormData();
    formulario.append('archivo', archivo);

    setImportando(true);
    setErrorImportacion(null);

    try {
      const respuesta = await apiFetch<ResultadoImportacion>(
        `/api/importaciones/${tipo}`,
        {
          method: 'POST',
          body: formulario,
        },
      );

      setResultado(respuesta);
      setFiltroTipo(tipo);
      limpiarArchivo();
      message.success('Importación aplicada correctamente.');
      await cargarLotes();
    } catch (error) {
      if (error instanceof ApiError) {
        const payload = error.payload as ErrorPayloadImportacion | null;
        const errores = payload?.errores ?? payload?.lote?.errores ?? [];

        setErrorImportacion({
          mensaje: error.message,
          errores,
        });
      } else {
        setErrorImportacion({
          mensaje: obtenerMensajeError(error),
          errores: [],
        });
      }

      await cargarLotes();
    } finally {
      setImportando(false);
    }
  };

  const lotesFiltrados = useMemo(
    () =>
      lotes.filter((lote) =>
        filtroTipo === 'todos' ? true : lote.tipo === filtroTipo,
      ),
    [lotes, filtroTipo],
  );

  const columnasLotes: TableColumnsType<Lote> = [
    {
      title: 'Archivo',
      key: 'archivo',
      width: 250,
      render: (_, lote) => (
        <Space direction="vertical" size={0}>
          <Typography.Text strong>{lote.nombre_archivo}</Typography.Text>
          <Typography.Text type="secondary">
            {tipoLabels[lote.tipo]}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: 'Estado',
      key: 'estado',
      width: 130,
      render: (_, lote) => {
        const estado = estadoLabels[lote.estado] ?? {
          label: lote.estado,
          color: 'default',
        };

        return <Tag color={estado.color}>{estado.label}</Tag>;
      },
    },
    {
      title: 'Filas',
      key: 'filas',
      width: 170,
      render: (_, lote) => (
        <Space direction="vertical" size={0}>
          <span>{lote.total_filas} procesadas</span>
          <Typography.Text type="secondary">
            {lote.filas_ok} correctas · {lote.filas_error} con error
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: 'Usuario',
      key: 'creador',
      width: 140,
      render: (_, lote) => lote.creador ?? '—',
    },
    {
      title: 'Fecha',
      key: 'fecha',
      width: 175,
      render: (_, lote) => formatearFechaHora(lote.created_at),
    },
    {
      title: 'Acciones',
      key: 'acciones',
      width: 100,
      render: (_, lote) => (
        <Button size="small" onClick={() => setDetalle(lote)}>
          Ver detalle
        </Button>
      ),
    },
  ];

  const columnasErrores: TableColumnsType<ErrorImportacion> = [
    {
      title: 'Fila',
      dataIndex: 'fila',
      width: 100,
      render: (fila: number) => (fila === 0 ? 'General' : fila),
    },
    {
      title: 'Campo',
      dataIndex: 'campo',
      width: 160,
      render: (campo?: string) => campo ?? '—',
    },
    {
      title: 'Detalle',
      dataIndex: 'mensaje',
    },
  ];

  const columnasCredenciales: TableColumnsType<CredencialTemporal> = [
    {
      title: 'Usuario',
      dataIndex: 'username',
      width: 220,
    },
    {
      title: 'Contraseña temporal',
      dataIndex: 'password_temporal',
      render: (password: string) => (
        <Typography.Text code copyable>
          {password}
        </Typography.Text>
      ),
    },
  ];

  return (
    <main className="page-shell">
      <Space direction="vertical" size="large" style={{ width: '100%' }}>
        <Row justify="space-between" align="middle" gutter={[16, 16]}>
          <Col>
            <Typography.Title level={2} style={{ margin: 0 }}>
              Importaciones
            </Typography.Title>
            <Typography.Text type="secondary">
              Carga masiva de departamentos, horarios y funcionarios desde CSV o
              XLSX.
            </Typography.Text>
          </Col>
          <Col>
            <Space>
              <Link to="/personas/usuarios">Funcionarios</Link>
              <Link to="/">Volver al inicio</Link>
            </Space>
          </Col>
        </Row>

        <Row gutter={[16, 16]}>
          <Col xs={24} xl={10}>
            <Card title="Nueva importación">
              <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                <Alert
                  type="info"
                  showIcon
                  message="La importación es todo-o-nada"
                  description="Si una sola fila tiene errores, no se crea ningún registro. Solo se permiten archivos nuevos; no se actualizan registros existentes."
                />

                <div>
                  <Typography.Text strong>Tipo de importación</Typography.Text>
                  <Select<TipoImportacion>
                    style={{ width: '100%', marginTop: 6 }}
                    value={tipo}
                    onChange={(valor) => {
                      setTipo(valor);
                      setErrorImportacion(null);
                    }}
                    options={[
                      { value: 'departamentos', label: 'Departamentos' },
                      { value: 'horarios', label: 'Horarios' },
                      { value: 'usuarios', label: 'Funcionarios' },
                    ]}
                  />
                </div>

                <Alert
                  type="warning"
                  message="Columnas esperadas"
                  description={columnasRequeridas[tipo]}
                />

                <Upload.Dragger
                  accept=".csv,.xlsx"
                  maxCount={1}
                  fileList={listaArchivos}
                  beforeUpload={(file) => seleccionarArchivo(file)}
                  onRemove={limpiarArchivo}
                  disabled={importando}
                >
                  <p className="ant-upload-text">
                    Arrastra el archivo aquí o haz clic para seleccionarlo
                  </p>
                  <p className="ant-upload-hint">
                    CSV o XLSX, máximo 5 MB y 2000 filas. No se acepta .xls.
                  </p>
                </Upload.Dragger>

                <Button
                  type="primary"
                  block
                  onClick={() => void importar()}
                  loading={importando}
                  disabled={!archivo}
                >
                  Importar {tipoLabels[tipo].toLowerCase()}
                </Button>
              </Space>
            </Card>
          </Col>

          <Col xs={24} xl={14}>
            <Card
              title="Historial de importaciones"
              extra={
                <Select<'todos' | TipoImportacion>
                  style={{ width: 190 }}
                  value={filtroTipo}
                  onChange={setFiltroTipo}
                  options={[
                    { value: 'todos', label: 'Todos los tipos' },
                    { value: 'departamentos', label: 'Departamentos' },
                    { value: 'horarios', label: 'Horarios' },
                    { value: 'usuarios', label: 'Funcionarios' },
                  ]}
                />
              }
            >
              <Table<Lote>
                rowKey="id"
                loading={cargandoLotes}
                columns={columnasLotes}
                dataSource={lotesFiltrados}
                scroll={{ x: 960 }}
                pagination={{
                  pageSize: 8,
                  showSizeChanger: true,
                  showTotal: (total) => `${total} lote(s)`,
                }}
              />
            </Card>
          </Col>
        </Row>

        {errorImportacion && (
          <Card title="Errores de la última importación">
            <Alert
              type="error"
              showIcon
              message={errorImportacion.mensaje}
              style={{ marginBottom: 16 }}
            />
            {errorImportacion.errores.length > 0 ? (
              <Table<ErrorImportacion>
                rowKey={(error, indice) =>
                  `${error.fila}-${error.campo ?? 'general'}-${indice}`
                }
                size="small"
                columns={columnasErrores}
                dataSource={errorImportacion.errores}
                pagination={{ pageSize: 10 }}
              />
            ) : (
              <Typography.Text type="secondary">
                No se recibió el detalle de errores. Revisa el formato del archivo.
              </Typography.Text>
            )}
          </Card>
        )}
      </Space>

      <Modal
        open={detalle !== null}
        title="Detalle de importación"
        onCancel={() => setDetalle(null)}
        footer={
          <Button type="primary" onClick={() => setDetalle(null)}>
            Cerrar
          </Button>
        }
        width={760}
        destroyOnHidden
      >
        {detalle && (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Space wrap>
              <Tag color="blue">{tipoLabels[detalle.tipo]}</Tag>
              <Tag color={estadoLabels[detalle.estado]?.color ?? 'default'}>
                {estadoLabels[detalle.estado]?.label ?? detalle.estado}
              </Tag>
              <Typography.Text>{detalle.nombre_archivo}</Typography.Text>
            </Space>

            <Typography.Text>
              {detalle.total_filas} filas procesadas · {detalle.filas_ok} correctas ·{' '}
              {detalle.filas_error} con error
            </Typography.Text>
            <Typography.Text type="secondary">
              Cargado por {detalle.creador ?? 'usuario desconocido'} el{' '}
              {formatearFechaHora(detalle.created_at)}
              {detalle.aplicado_en
                ? ` · Aplicado el ${formatearFechaHora(detalle.aplicado_en)}`
                : ''}
            </Typography.Text>

            {detalle.errores.length > 0 ? (
              <Table<ErrorImportacion>
                rowKey={(error, indice) =>
                  `${error.fila}-${error.campo ?? 'general'}-${indice}`
                }
                size="small"
                columns={columnasErrores}
                dataSource={detalle.errores}
                pagination={{ pageSize: 8 }}
              />
            ) : (
              <Alert
                type="success"
                showIcon
                message="El lote se aplicó sin errores."
              />
            )}
          </Space>
        )}
      </Modal>

      <Modal
        open={resultado !== null}
        title="Importación aplicada"
        onCancel={() => setResultado(null)}
        footer={
          <Button type="primary" onClick={() => setResultado(null)}>
            Entendido
          </Button>
        }
        width={780}
        destroyOnHidden
      >
        {resultado && (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Alert
              type="success"
              showIcon
              message={`${resultado.lote.filas_ok} registro(s) creados correctamente.`}
            />

            {resultado.credenciales_temporales?.length ? (
              <>
                <Alert
                  type="warning"
                  showIcon
                  message="Guarda estas contraseñas ahora"
                  description="No se vuelven a mostrar. Cada funcionario deberá cambiar su contraseña al iniciar sesión."
                />
                <Table<CredencialTemporal>
                  rowKey="username"
                  size="small"
                  columns={columnasCredenciales}
                  dataSource={resultado.credenciales_temporales}
                  pagination={{ pageSize: 10 }}
                />
              </>
            ) : (
              <Typography.Text type="secondary">
                Esta importación no generó credenciales temporales.
              </Typography.Text>
            )}
          </Space>
        )}
      </Modal>
    </main>
  );
}
