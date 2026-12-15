import type { RoleCode } from '../auth/auth.types';

export const TIPOS_IMPORTACION = [
  'departamentos',
  'horarios',
  'usuarios',
] as const;

export type TipoImportacion = (typeof TIPOS_IMPORTACION)[number];

export type ArchivoSubido = {
  fieldname: string;
  originalname: string;
  encoding: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
};

export type ErrorImportacion = {
  fila: number;
  campo?: string;
  mensaje: string;
};

export type FilaCruda = {
  numero: number;
  valores: Record<string, string>;
};

export type ResultadoParseo = {
  encabezados: string[];
  filas: FilaCruda[];
};

export type FilaDepartamento = {
  fila: number;
  codigo: string;
  nombre: string;
  padre_codigo: string | null;
};

export type FilaHorario = {
  fila: number;
  nombre: string;
  hora_entrada: string;
  hora_salida: string;
  horas_jornada: number;
  tolerancia_minutos: number;
  dias_laborables: number[];
};

export type FilaUsuario = {
  fila: number;
  username: string;
  ci: string;
  nombres: string;
  apellidos: string;
  cargo: string;
  fecha_ingreso: string;
  email: string | null;
  departamento_codigo: string;
  roles: RoleCode[];
  superior_username: string | null;
  horario_nombre: string | null;
};

export type LoteResumen = {
  id: string;
  tipo: string;
  nombre_archivo: string;
  estado: string;
  total_filas: number;
  filas_ok: number;
  filas_error: number;
  errores: ErrorImportacion[];
  creado_por: string;
  creador?: string | null;
  created_at: Date;
  aplicado_en: Date | null;
};

export type CredencialTemporal = {
  username: string;
  password_temporal: string;
};

export type ResultadoImportacion = {
  lote: LoteResumen;
  credenciales_temporales?: CredencialTemporal[];
};

export type PreparacionDepartamentos = {
  filas: FilaDepartamento[];
  ids: Map<string, string>;
};

export type PreparacionHorarios = {
  filas: FilaHorario[];
};

export type PreparacionUsuarios = {
  filas: FilaUsuario[];
  ids: Map<string, string>;
  passwords: Map<string, string>;
  hashes: Map<string, string>;
  rolesPorUsuario: Map<string, string[]>;
  departamentosPorCodigo: Map<string, string>;
  horariosPorNombre: Map<string, string>;
  superioresPorUsername: Map<string, string>;
};
