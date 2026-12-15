import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { isEmail } from 'class-validator';
import { createHash, randomUUID } from 'node:crypto';
import {
  ROLE_CODES,
  type RoleCode,
  type SessionUser,
} from '../auth/auth.types';
import {
  generarPasswordTemporal,
  hashPassword,
} from '../auth/password';
import { registrarAuditoria } from '../common/auditoria';
import {
  fechaHoyBolivia,
  formatearFecha,
  parseFechaCalendario,
} from '../common/fechas';
import { PrismaService } from '../prisma.service';
import { parsearArchivoImportacion } from './importaciones.parser';
import {
  aplicarAliasColumnasUsuarios,
  normalizarFechaImportacion,
} from './importaciones.usuarios';
import {
  TIPOS_IMPORTACION,
  type ArchivoSubido,
  type CredencialTemporal,
  type ErrorImportacion,
  type FilaDepartamento,
  type FilaHorario,
  type FilaUsuario,
  type LoteResumen,
  type PreparacionDepartamentos,
  type PreparacionHorarios,
  type PreparacionUsuarios,
  type ResultadoImportacion,
  type TipoImportacion,
} from './importaciones.types';

const INCLUDE_LOTE = {
  creador: {
    select: {
      username: true,
    },
  },
} satisfies Prisma.importacion_loteInclude;

type LoteConCreador = Prisma.importacion_loteGetPayload<{
  include: typeof INCLUDE_LOTE;
}>;

const COLUMNAS_REQUERIDAS: Record<TipoImportacion, string[]> = {
  departamentos: ['codigo', 'nombre'],
  horarios: [
    'nombre',
    'hora_entrada',
    'hora_salida',
    'horas_jornada',
    'tolerancia_minutos',
    'dias_laborables',
  ],
  usuarios: [
    'username',
    'ci',
    'nombres',
    'apellidos',
    'cargo',
    'fecha_ingreso',
    'departamento_codigo',
  ],
};

type ValidacionDepartamentos = {
  preparacion: PreparacionDepartamentos;
  errores: ErrorImportacion[];
};

type ValidacionHorarios = {
  preparacion: PreparacionHorarios;
  errores: ErrorImportacion[];
};

type ValidacionUsuarios = {
  preparacion: PreparacionUsuarios;
  errores: ErrorImportacion[];
};

type Preparacion = PreparacionDepartamentos | PreparacionHorarios | PreparacionUsuarios;

@Injectable()
export class ImportacionesService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(tipo?: string) {
    if (
      tipo !== undefined &&
      !TIPOS_IMPORTACION.includes(tipo as TipoImportacion)
    ) {
      throw new BadRequestException('El tipo de importación no es válido');
    }

    const lotes = await this.prisma.importacion_lote.findMany({
      where: tipo ? { tipo } : undefined,
      orderBy: {
        created_at: 'desc',
      },
      take: 100,
      include: INCLUDE_LOTE,
    });

    return lotes.map((lote) => this.aResumen(lote));
  }

  async obtener(id: string) {
    const lote = await this.prisma.importacion_lote.findUnique({
      where: { id },
      include: INCLUDE_LOTE,
    });

    if (!lote) {
      throw new NotFoundException('Lote de importación no encontrado');
    }

    return this.aResumen(lote);
  }

  async importar(
    tipo: string,
    archivo: ArchivoSubido,
    actor: SessionUser,
    ip?: string | null,
  ): Promise<ResultadoImportacion> {
    if (!TIPOS_IMPORTACION.includes(tipo as TipoImportacion)) {
      throw new BadRequestException('El tipo de importación no es válido');
    }

    if (!archivo || !Buffer.isBuffer(archivo.buffer)) {
      throw new BadRequestException('Debes enviar un archivo CSV o XLSX');
    }

    const tipoImportacion = tipo as TipoImportacion;
    const hash = createHash('sha256').update(archivo.buffer).digest('hex');
    const existente = await this.prisma.importacion_lote.findUnique({
      where: {
        hash_sha256: hash,
      },
      select: {
        id: true,
      },
    });

    if (existente) {
      throw new ConflictException({
        message: 'Este archivo ya fue importado',
        lote_id: existente.id,
      });
    }

    let parseo;

    try {
      parseo = await parsearArchivoImportacion(archivo);
    } catch (error) {
      const mensaje =
        error instanceof Error
          ? error.message
          : 'No se pudo leer el archivo de importación';
      const errores: ErrorImportacion[] = [
        {
          fila: 0,
          mensaje,
        },
      ];
      const lote = await this.crearLote(
        tipoImportacion,
        archivo.originalname,
        hash,
        0,
        actor,
      );
      const resumen = await this.marcarLoteError(lote.id, 0, errores, actor, ip);

      throw new BadRequestException({
        message: mensaje,
        lote: resumen,
        errores,
      });
    }

    if (tipoImportacion === 'usuarios') {
      parseo = aplicarAliasColumnasUsuarios(parseo);
    }

    const lote = await this.crearLote(
      tipoImportacion,
      archivo.originalname,
      hash,
      parseo.filas.length,
      actor,
    );

    const erroresColumnas = this.validarColumnas(parseo.encabezados, tipoImportacion);

    if (erroresColumnas.length > 0) {
      const filasError = this.contarFilasConError(erroresColumnas);
      const resumen = await this.marcarLoteError(
        lote.id,
        filasError,
        erroresColumnas,
        actor,
        ip,
      );

      throw new BadRequestException({
        message: 'La importación contiene errores de estructura',
        lote: resumen,
        errores: erroresColumnas,
      });
    }

    let validacion: ValidacionDepartamentos | ValidacionHorarios | ValidacionUsuarios;

    try {
      switch (tipoImportacion) {
        case 'departamentos':
          validacion = await this.validarDepartamentos(parseo.filas);
          break;
        case 'horarios':
          validacion = await this.validarHorarios(parseo.filas);
          break;
        case 'usuarios':
          validacion = await this.validarUsuarios(parseo.filas);
          break;
      }
    } catch (error) {
      const mensaje =
        error instanceof Error ? error.message : 'No se pudo validar el archivo';
      const errores: ErrorImportacion[] = [{ fila: 0, mensaje }];
      const resumen = await this.marcarLoteError(lote.id, 1, errores, actor, ip);

      throw new BadRequestException({
        message: 'No se pudo validar la importación',
        lote: resumen,
        errores,
      });
    }

    if (validacion.errores.length > 0) {
      const filasError = this.contarFilasConError(validacion.errores);
      const resumen = await this.marcarLoteError(
        lote.id,
        filasError,
        validacion.errores,
        actor,
        ip,
      );

      throw new BadRequestException({
        message: 'La importación contiene errores de validación',
        lote: resumen,
        errores: validacion.errores,
      });
    }

    let credenciales: CredencialTemporal[] | undefined;

    if (tipoImportacion === 'usuarios') {
      const preparacionUsuarios = validacion.preparacion as PreparacionUsuarios;

      try {
        await this.generarCredenciales(preparacionUsuarios);
        credenciales = preparacionUsuarios.filas.map((fila) => ({
          username: fila.username,
          password_temporal:
            preparacionUsuarios.passwords.get(this.clave(fila.username)) ?? '',
        }));
      } catch (error) {
        const mensaje =
          error instanceof Error
            ? error.message
            : 'No se pudieron generar las contraseñas temporales';
        const errores: ErrorImportacion[] = [{ fila: 0, mensaje }];
        const resumen = await this.marcarLoteError(lote.id, 1, errores, actor, ip);

        throw new BadRequestException({
          message: 'No se pudo preparar la importación',
          lote: resumen,
          errores,
        });
      }
    }

    try {
      await this.aplicarImportacion(
        tipoImportacion,
        validacion.preparacion,
        lote.id,
        parseo.filas.length,
        actor,
        ip,
      );
    } catch (error) {
      const mensaje =
        error instanceof Error
          ? error.message
          : 'No se pudo aplicar la importación';
      const errores: ErrorImportacion[] = [{ fila: 0, mensaje }];
      const resumen = await this.marcarLoteError(lote.id, 1, errores, actor, ip);

      throw new BadRequestException({
        message: 'No se pudo aplicar la importación',
        lote: resumen,
        errores,
      });
    }

    const resumen = await this.obtenerLote(lote.id);

    return {
      lote: resumen,
      ...(credenciales ? { credenciales_temporales: credenciales } : {}),
    };
  }

  private async crearLote(
    tipo: TipoImportacion,
    nombreArchivo: string,
    hash: string,
    totalFilas: number,
    actor: SessionUser,
  ): Promise<{ id: string }> {
    try {
      return await this.prisma.importacion_lote.create({
        data: {
          tipo,
          nombre_archivo: nombreArchivo.trim().slice(0, 255) || 'archivo',
          hash_sha256: hash,
          estado: 'VALIDANDO',
          total_filas: totalFilas,
          filas_ok: 0,
          filas_error: 0,
          creado_por: actor.id,
        },
        select: {
          id: true,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException({
          message: 'Este archivo ya fue importado',
        });
      }

      throw error;
    }
  }

  private async marcarLoteError(
    loteId: string,
    filasError: number,
    errores: ErrorImportacion[],
    actor: SessionUser,
    ip?: string | null,
  ): Promise<LoteResumen> {
    return this.prisma.$transaction(async (tx) => {
      const actual = await tx.importacion_lote.findUniqueOrThrow({
        where: { id: loteId },
        select: { total_filas: true },
      });
      const filasErrorAjustadas = Math.min(
        Math.max(filasError, 0),
        actual.total_filas,
      );
      const lote = await tx.importacion_lote.update({
        where: { id: loteId },
        data: {
          estado: 'ERROR',
          filas_ok: 0,
          filas_error: filasErrorAjustadas,
          errores: this.aJson(errores),
        },
        include: INCLUDE_LOTE,
      });

      await registrarAuditoria(tx, {
        usuario_id: actor.id,
        entidad: 'importacion_lote',
        entidad_id: loteId,
        accion: 'IMPORTAR_ERROR',
        datos_nuevos: {
          tipo: lote.tipo,
          total_filas: lote.total_filas,
          filas_error: filasErrorAjustadas,
          errores: errores.slice(0, 50),
        },
        ip,
      });

      return this.aResumen(lote);
    });
  }

  private async obtenerLote(id: string): Promise<LoteResumen> {
    const lote = await this.prisma.importacion_lote.findUniqueOrThrow({
      where: { id },
      include: INCLUDE_LOTE,
    });

    return this.aResumen(lote);
  }

  private async aplicarImportacion(
    tipo: TipoImportacion,
    preparacion: Preparacion,
    loteId: string,
    totalFilas: number,
    actor: SessionUser,
    ip?: string | null,
  ): Promise<void> {
    await this.prisma.$transaction(
      async (tx) => {
        switch (tipo) {
          case 'departamentos':
            await this.aplicarDepartamentos(
              tx,
              preparacion as PreparacionDepartamentos,
              actor,
            );
            break;
          case 'horarios':
            await this.aplicarHorarios(
              tx,
              preparacion as PreparacionHorarios,
              actor,
            );
            break;
          case 'usuarios':
            await this.aplicarUsuarios(
              tx,
              preparacion as PreparacionUsuarios,
              actor,
              ip,
              loteId,
            );
            break;
        }

        await tx.importacion_lote.update({
          where: { id: loteId },
          data: {
            estado: 'APLICADO',
            filas_ok: totalFilas,
            filas_error: 0,
            errores: Prisma.JsonNull,
            aplicado_en: new Date(),
          },
        });

        await registrarAuditoria(tx, {
          usuario_id: actor.id,
          entidad: 'importacion_lote',
          entidad_id: loteId,
          accion: 'IMPORTAR',
          datos_nuevos: {
            tipo,
            total_filas: totalFilas,
            filas_ok: totalFilas,
          },
          ip,
        });
      },
      {
        timeout: 120000,
        maxWait: 10000,
      },
    );
  }

  private async validarDepartamentos(
    filas: Array<{ numero: number; valores: Record<string, string> }>,
  ): Promise<ValidacionDepartamentos> {
    const existentes = await this.prisma.departamento.findMany({
      select: {
        id: true,
        codigo: true,
        nombre: true,
        activo: true,
      },
    });
    const porCodigo = new Map(
      existentes.map((departamento) => [
        this.clave(departamento.codigo),
        departamento,
      ]),
    );
    const nombresExistentes = new Set(
      existentes.map((departamento) => this.clave(departamento.nombre)),
    );
    const errores: ErrorImportacion[] = [];
    const candidatos: FilaDepartamento[] = [];
    const codigosArchivo = new Set<string>();
    const nombresArchivo = new Set<string>();
    const ids = new Map<string, string>(
      existentes.map((departamento) => [
        this.clave(departamento.codigo),
        departamento.id,
      ]),
    );

    for (const fila of filas) {
      const codigo = (fila.valores.codigo ?? '').trim();
      const nombre = (fila.valores.nombre ?? '').trim();
      const padreCodigo = (fila.valores.padre_codigo ?? '').trim() || null;
      let valida = true;

      if (!codigo) {
        errores.push({
          fila: fila.numero,
          campo: 'codigo',
          mensaje: 'El código es obligatorio',
        });
        valida = false;
      } else if (codigo.length > 20) {
        errores.push({
          fila: fila.numero,
          campo: 'codigo',
          mensaje: 'El código no puede superar 20 caracteres',
        });
        valida = false;
      }

      if (!nombre) {
        errores.push({
          fila: fila.numero,
          campo: 'nombre',
          mensaje: 'El nombre es obligatorio',
        });
        valida = false;
      } else if (nombre.length > 120) {
        errores.push({
          fila: fila.numero,
          campo: 'nombre',
          mensaje: 'El nombre no puede superar 120 caracteres',
        });
        valida = false;
      }

      if (codigo) {
        const codigoClave = this.clave(codigo);

        if (codigosArchivo.has(codigoClave)) {
          errores.push({
            fila: fila.numero,
            campo: 'codigo',
            mensaje: 'El código está repetido en el archivo',
          });
          valida = false;
        } else {
          codigosArchivo.add(codigoClave);
        }

        if (porCodigo.has(codigoClave)) {
          errores.push({
            fila: fila.numero,
            campo: 'codigo',
            mensaje: 'Ya existe un departamento con ese código',
          });
          valida = false;
        }
      }

      if (nombre) {
        const nombreClave = this.clave(nombre);

        if (nombresArchivo.has(nombreClave)) {
          errores.push({
            fila: fila.numero,
            campo: 'nombre',
            mensaje: 'El nombre está repetido en el archivo',
          });
          valida = false;
        } else {
          nombresArchivo.add(nombreClave);
        }

        if (nombresExistentes.has(nombreClave)) {
          errores.push({
            fila: fila.numero,
            campo: 'nombre',
            mensaje: 'Ya existe un departamento con ese nombre',
          });
          valida = false;
        }
      }

      if (valida) {
        const id = randomUUID();
        ids.set(this.clave(codigo), id);
        candidatos.push({
          fila: fila.numero,
          codigo,
          nombre,
          padre_codigo: padreCodigo,
        });
      }
    }

    const candidatosPorCodigo = new Map(
      candidatos.map((fila) => [this.clave(fila.codigo), fila]),
    );
    const padrePorCodigo = new Map<string, string | null>();

    for (const candidato of candidatos) {
      if (!candidato.padre_codigo) {
        padrePorCodigo.set(this.clave(candidato.codigo), null);
        continue;
      }

      const codigoClave = this.clave(candidato.codigo);
      const padreClave = this.clave(candidato.padre_codigo);

      if (codigoClave === padreClave) {
        errores.push({
          fila: candidato.fila,
          campo: 'padre_codigo',
          mensaje: 'Un departamento no puede ser su propio padre',
        });
        continue;
      }

      const padreExistente = porCodigo.get(padreClave);

      if (
        !padreExistente &&
        !candidatosPorCodigo.has(padreClave)
      ) {
        errores.push({
          fila: candidato.fila,
          campo: 'padre_codigo',
          mensaje: 'El departamento padre no existe',
        });
        continue;
      }

      if (padreExistente && !padreExistente.activo) {
        errores.push({
          fila: candidato.fila,
          campo: 'padre_codigo',
          mensaje: 'El departamento padre está inactivo',
        });
        continue;
      }

      padrePorCodigo.set(codigoClave, padreClave);
    }

    for (const candidato of candidatos) {
      const inicio = this.clave(candidato.codigo);
      let actual = padrePorCodigo.get(inicio) ?? null;
      const visitados = new Set<string>([inicio]);
      let ciclo = false;

      while (actual) {
        if (visitados.has(actual)) {
          ciclo = true;
          break;
        }

        visitados.add(actual);
        actual = padrePorCodigo.get(actual) ?? null;
      }

      if (ciclo) {
        errores.push({
          fila: candidato.fila,
          campo: 'padre_codigo',
          mensaje: 'La jerarquía de departamentos contiene un ciclo',
        });
      }
    }

    return {
      preparacion: {
        filas: errores.length === 0 ? candidatos : [],
        ids,
      },
      errores,
    };
  }

  private async validarHorarios(
    filas: Array<{ numero: number; valores: Record<string, string> }>,
  ): Promise<ValidacionHorarios> {
    const existentes = await this.prisma.horario.findMany({
      select: {
        nombre: true,
      },
    });
    const nombresExistentes = new Set(
      existentes.map((horario) => this.clave(horario.nombre)),
    );
    const nombresArchivo = new Set<string>();
    const errores: ErrorImportacion[] = [];
    const preparadas: FilaHorario[] = [];

    for (const fila of filas) {
      const nombre = (fila.valores.nombre ?? '').trim();
      const horaEntrada = (fila.valores.hora_entrada ?? '').trim();
      const horaSalida = (fila.valores.hora_salida ?? '').trim();
      const horasTexto = (fila.valores.horas_jornada ?? '').trim().replace(',', '.');
      const toleranciaTexto = (fila.valores.tolerancia_minutos ?? '').trim();
      const diasTexto = (fila.valores.dias_laborables ?? '').trim();
      let valida = true;

      if (!nombre) {
        errores.push({
          fila: fila.numero,
          campo: 'nombre',
          mensaje: 'El nombre es obligatorio',
        });
        valida = false;
      } else if (nombre.length > 80) {
        errores.push({
          fila: fila.numero,
          campo: 'nombre',
          mensaje: 'El nombre no puede superar 80 caracteres',
        });
        valida = false;
      } else {
        const nombreClave = this.clave(nombre);

        if (nombresArchivo.has(nombreClave)) {
          errores.push({
            fila: fila.numero,
            campo: 'nombre',
            mensaje: 'El nombre está repetido en el archivo',
          });
          valida = false;
        } else {
          nombresArchivo.add(nombreClave);
        }

        if (nombresExistentes.has(nombreClave)) {
          errores.push({
            fila: fila.numero,
            campo: 'nombre',
            mensaje: 'Ya existe un horario con ese nombre',
          });
          valida = false;
        }
      }

      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(horaEntrada)) {
        errores.push({
          fila: fila.numero,
          campo: 'hora_entrada',
          mensaje: 'hora_entrada debe tener formato HH:mm',
        });
        valida = false;
      }

      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(horaSalida)) {
        errores.push({
          fila: fila.numero,
          campo: 'hora_salida',
          mensaje: 'hora_salida debe tener formato HH:mm',
        });
        valida = false;
      } else if (horaSalida <= horaEntrada) {
        errores.push({
          fila: fila.numero,
          campo: 'hora_salida',
          mensaje: 'La hora de salida debe ser posterior a la hora de entrada',
        });
        valida = false;
      }

      if (!/^\d{1,2}(\.\d{1,2})?$/.test(horasTexto)) {
        errores.push({
          fila: fila.numero,
          campo: 'horas_jornada',
          mensaje: 'horas_jornada debe ser un número con hasta dos decimales',
        });
        valida = false;
      }

      const horasJornada = Number(horasTexto);

      if (
        !Number.isFinite(horasJornada) ||
        horasJornada <= 0 ||
        horasJornada > 24
      ) {
        errores.push({
          fila: fila.numero,
          campo: 'horas_jornada',
          mensaje: 'horas_jornada debe ser mayor que 0 y menor o igual a 24',
        });
        valida = false;
      }

      if (!/^\d+$/.test(toleranciaTexto)) {
        errores.push({
          fila: fila.numero,
          campo: 'tolerancia_minutos',
          mensaje: 'tolerancia_minutos debe ser un entero',
        });
        valida = false;
      }

      const tolerancia = Number(toleranciaTexto);

      if (!Number.isInteger(tolerancia) || tolerancia < 0 || tolerancia > 60) {
        errores.push({
          fila: fila.numero,
          campo: 'tolerancia_minutos',
          mensaje: 'tolerancia_minutos debe estar entre 0 y 60',
        });
        valida = false;
      }

      const dias = diasTexto
        .split(/[|;,\s]+/)
        .filter(Boolean)
        .map((valor) => Number(valor));

      if (
        dias.length === 0 ||
        dias.some(
          (dia) => !Number.isInteger(dia) || dia < 1 || dia > 7,
        )
      ) {
        errores.push({
          fila: fila.numero,
          campo: 'dias_laborables',
          mensaje: 'dias_laborables debe contener días entre 1 y 7 separados por |',
        });
        valida = false;
      }

      if (valida) {
        preparadas.push({
          fila: fila.numero,
          nombre,
          hora_entrada: horaEntrada,
          hora_salida: horaSalida,
          horas_jornada: horasJornada,
          tolerancia_minutos: tolerancia,
          dias_laborables: Array.from(new Set(dias)).sort((a, b) => a - b),
        });
      }
    }

    return {
      preparacion: {
        filas: errores.length === 0 ? preparadas : [],
      },
      errores,
    };
  }

  private async validarUsuarios(
    filas: Array<{ numero: number; valores: Record<string, string> }>,
  ): Promise<ValidacionUsuarios> {
    const [departamentos, horarios, roles, existentes, supervisores] =
      await Promise.all([
        this.prisma.departamento.findMany({
          select: {
            id: true,
            codigo: true,
            activo: true,
          },
        }),
        this.prisma.horario.findMany({
          select: {
            id: true,
            nombre: true,
            activo: true,
          },
        }),
        this.prisma.rol.findMany({
          select: {
            id: true,
            codigo: true,
            activo: true,
          },
        }),
        this.prisma.usuario.findMany({
          select: {
            username: true,
            ci: true,
            email: true,
          },
        }),
        this.prisma.usuario.findMany({
          where: {
            activo: true,
            eliminado_en: null,
            usuario_rol: {
              some: {
                rol: {
                  codigo: 'USER_APROBADOR',
                  activo: true,
                },
              },
            },
          },
          select: {
            id: true,
            username: true,
          },
        }),
      ]);

    const departamentosPorCodigo = new Map(
      departamentos.map((departamento) => [
        this.clave(departamento.codigo),
        departamento,
      ]),
    );
    const horariosPorNombre = new Map(
      horarios.map((horario) => [this.clave(horario.nombre), horario]),
    );
    const rolesPorCodigo = new Map(
      roles.map((rol) => [rol.codigo, rol]),
    );
    const usernamesExistentes = new Set(
      existentes.map((usuario) => this.clave(usuario.username)),
    );
    const cisExistentes = new Set(
      existentes.map((usuario) => this.clave(usuario.ci)),
    );
    const emailsExistentes = new Set(
      existentes
        .map((usuario) => usuario.email)
        .filter((email): email is string => Boolean(email))
        .map((email) => email.toLowerCase()),
    );
    const supervisoresExistentes = new Map(
      supervisores.map((usuario) => [this.clave(usuario.username), usuario.id]),
    );
    const errores: ErrorImportacion[] = [];
    const candidatos: FilaUsuario[] = [];
    const usernamesArchivo = new Set<string>();
    const cisArchivo = new Set<string>();
    const emailsArchivo = new Set<string>();
    const ids = new Map<string, string>();

    for (const fila of filas) {
      const username = (fila.valores.username ?? '').trim();
      const ci = (fila.valores.ci ?? '').trim();
      const nombres = (fila.valores.nombres ?? '').trim();
      const apellidos = (fila.valores.apellidos ?? '').trim();
      const cargo = (fila.valores.cargo ?? '').trim();
      const fechaIngresoTexto = normalizarFechaImportacion(
        fila.valores.fecha_ingreso ?? '',
      );
      const email = (fila.valores.email ?? '').trim().toLowerCase();
      const departamentoCodigo = (
        fila.valores.departamento_codigo ?? ''
      ).trim();
      const rolesTexto = (fila.valores.roles ?? '').trim();
      const superiorUsername = (fila.valores.superior_username ?? '').trim();
      const horarioNombre = (fila.valores.horario_nombre ?? '').trim();
      let valida = true;

      if (!username) {
        errores.push({
          fila: fila.numero,
          campo: 'username',
          mensaje: 'El username es obligatorio',
        });
        valida = false;
      } else if (username.length > 50) {
        errores.push({
          fila: fila.numero,
          campo: 'username',
          mensaje: 'El username no puede superar 50 caracteres',
        });
        valida = false;
      } else {
        const usernameClave = this.clave(username);

        if (usernamesArchivo.has(usernameClave)) {
          errores.push({
            fila: fila.numero,
            campo: 'username',
            mensaje: 'El username está repetido en el archivo',
          });
          valida = false;
        } else {
          usernamesArchivo.add(usernameClave);
        }

        if (usernamesExistentes.has(usernameClave)) {
          errores.push({
            fila: fila.numero,
            campo: 'username',
            mensaje: 'Ya existe un usuario con ese username',
          });
          valida = false;
        }
      }

      if (!ci) {
        errores.push({
          fila: fila.numero,
          campo: 'ci',
          mensaje: 'La CI es obligatoria',
        });
        valida = false;
      } else if (ci.length > 20) {
        errores.push({
          fila: fila.numero,
          campo: 'ci',
          mensaje: 'La CI no puede superar 20 caracteres',
        });
        valida = false;
      } else {
        const ciClave = this.clave(ci);

        if (cisArchivo.has(ciClave)) {
          errores.push({
            fila: fila.numero,
            campo: 'ci',
            mensaje: 'La CI está repetida en el archivo',
          });
          valida = false;
        } else {
          cisArchivo.add(ciClave);
        }

        if (cisExistentes.has(ciClave)) {
          errores.push({
            fila: fila.numero,
            campo: 'ci',
            mensaje: 'Ya existe un usuario con esa CI',
          });
          valida = false;
        }
      }

      if (!nombres) {
        errores.push({
          fila: fila.numero,
          campo: 'nombres',
          mensaje: 'Los nombres son obligatorios',
        });
        valida = false;
      } else if (nombres.length > 100) {
        errores.push({
          fila: fila.numero,
          campo: 'nombres',
          mensaje: 'Los nombres no pueden superar 100 caracteres',
        });
        valida = false;
      }

      if (!apellidos) {
        errores.push({
          fila: fila.numero,
          campo: 'apellidos',
          mensaje: 'Los apellidos son obligatorios',
        });
        valida = false;
      } else if (apellidos.length > 100) {
        errores.push({
          fila: fila.numero,
          campo: 'apellidos',
          mensaje: 'Los apellidos no pueden superar 100 caracteres',
        });
        valida = false;
      }

      if (!cargo) {
        errores.push({
          fila: fila.numero,
          campo: 'cargo',
          mensaje: 'El cargo es obligatorio',
        });
        valida = false;
      } else if (cargo.length > 120) {
        errores.push({
          fila: fila.numero,
          campo: 'cargo',
          mensaje: 'El cargo no puede superar 120 caracteres',
        });
        valida = false;
      }

      try {
        parseFechaCalendario(fechaIngresoTexto, 'fecha_ingreso');
      } catch {
        errores.push({
          fila: fila.numero,
          campo: 'fecha_ingreso',
          mensaje:
            'fecha_ingreso debe ser una fecha válida con formato YYYY-MM-DD o DD/MM/YYYY',
        });
        valida = false;
      }

      if (email) {
        if (email.length > 150 || !isEmail(email)) {
          errores.push({
            fila: fila.numero,
            campo: 'email',
            mensaje: 'El email no es válido',
          });
          valida = false;
        } else if (emailsArchivo.has(email)) {
          errores.push({
            fila: fila.numero,
            campo: 'email',
            mensaje: 'El email está repetido en el archivo',
          });
          valida = false;
        } else {
          emailsArchivo.add(email);
        }

        if (emailsExistentes.has(email)) {
          errores.push({
            fila: fila.numero,
            campo: 'email',
            mensaje: 'Ya existe un usuario con ese email',
          });
          valida = false;
        }
      }

      const departamento = departamentosPorCodigo.get(
        this.clave(departamentoCodigo),
      );

      if (!departamento) {
        errores.push({
          fila: fila.numero,
          campo: 'departamento_codigo',
          mensaje: 'El departamento no existe',
        });
        valida = false;
      } else if (!departamento.activo) {
        errores.push({
          fila: fila.numero,
          campo: 'departamento_codigo',
          mensaje: 'El departamento está inactivo',
        });
        valida = false;
      }

      const codigosRoles = rolesTexto
        ? Array.from(
            new Set(
              rolesTexto
                .split(/[|;,\s]+/)
                .map((valor) => valor.trim().toUpperCase())
                .filter(Boolean),
            ),
          )
        : ['USER'];
      const rolesAsignados: RoleCode[] = [];

      for (const codigoRol of codigosRoles) {
        const rol = rolesPorCodigo.get(codigoRol);

        if (!rol || !rol.activo) {
          errores.push({
            fila: fila.numero,
            campo: 'roles',
            mensaje: `El rol "${codigoRol}" no existe o está inactivo`,
          });
          valida = false;
        } else {
          rolesAsignados.push(codigoRol as RoleCode);
        }
      }

      let horario: { id: string } | undefined;

      if (horarioNombre) {
        const encontrado = horariosPorNombre.get(this.clave(horarioNombre));

        if (!encontrado) {
          errores.push({
            fila: fila.numero,
            campo: 'horario_nombre',
            mensaje: 'El horario no existe',
          });
          valida = false;
        } else if (!encontrado.activo) {
          errores.push({
            fila: fila.numero,
            campo: 'horario_nombre',
            mensaje: 'El horario está inactivo',
          });
          valida = false;
        } else {
          horario = encontrado;
        }
      }

      if (valida) {
        const usernameClave = this.clave(username);
        const id = randomUUID();
        ids.set(usernameClave, id);
        candidatos.push({
          fila: fila.numero,
          username,
          ci,
          nombres,
          apellidos,
          cargo,
          fecha_ingreso: fechaIngresoTexto,
          email: email || null,
          departamento_codigo: departamentoCodigo,
          roles: Array.from(new Set(rolesAsignados)),
          superior_username: superiorUsername || null,
          horario_nombre: horario ? horarioNombre : null,
        });
      }
    }

    const candidatosPorUsername = new Map(
      candidatos.map((fila) => [this.clave(fila.username), fila]),
    );
    const supervisoresDisponibles = new Map(supervisoresExistentes);

    for (const candidato of candidatos) {
      if (candidato.roles.includes('USER_APROBADOR')) {
        supervisoresDisponibles.set(
          this.clave(candidato.username),
          ids.get(this.clave(candidato.username)) as string,
        );
      }
    }

    const superiorPorUsername = new Map<string, string | null>();

    for (const candidato of candidatos) {
      const usernameClave = this.clave(candidato.username);

      if (!candidato.superior_username) {
        superiorPorUsername.set(usernameClave, null);
        continue;
      }

      const superiorClave = this.clave(candidato.superior_username);

      if (superiorClave === usernameClave) {
        errores.push({
          fila: candidato.fila,
          campo: 'superior_username',
          mensaje: 'Un funcionario no puede ser su propio superior',
        });
        continue;
      }

      if (!supervisoresDisponibles.has(superiorClave)) {
        errores.push({
          fila: candidato.fila,
          campo: 'superior_username',
          mensaje:
            'El superior no existe, está inactivo o no tiene el rol USER_APROBADOR',
        });
        continue;
      }

      superiorPorUsername.set(usernameClave, superiorClave);
    }

    for (const candidato of candidatos) {
      const inicio = this.clave(candidato.username);
      let actual = superiorPorUsername.get(inicio) ?? null;
      const visitados = new Set<string>([inicio]);
      let ciclo = false;

      while (actual) {
        if (visitados.has(actual)) {
          ciclo = true;
          break;
        }

        visitados.add(actual);

        if (!candidatosPorUsername.has(actual)) {
          break;
        }

        actual = superiorPorUsername.get(actual) ?? null;
      }

      if (ciclo) {
        errores.push({
          fila: candidato.fila,
          campo: 'superior_username',
          mensaje: 'La jerarquía de superiores contiene un ciclo',
        });
      }
    }

    const rolesPorUsuario = new Map<string, string[]>();
    const superioresPorUsername = new Map<string, string>();
    const horariosPorNombreResultado = new Map<string, string>();
    const preparacion: PreparacionUsuarios = {
      filas: errores.length === 0 ? candidatos : [],
      ids,
      passwords: new Map(),
      hashes: new Map(),
      rolesPorUsuario,
      departamentosPorCodigo: new Map(),
      horariosPorNombre: horariosPorNombreResultado,
      superioresPorUsername,
    };

    if (errores.length === 0) {
      for (const candidato of candidatos) {
        const usernameClave = this.clave(candidato.username);
        const usuarioId = ids.get(usernameClave) as string;
        const departamento = departamentosPorCodigo.get(
          this.clave(candidato.departamento_codigo),
        );
        const rolIds = candidato.roles.map(
          (codigo) => rolesPorCodigo.get(codigo)?.id,
        );

        if (!departamento || rolIds.some((id) => !id)) {
          errores.push({
            fila: candidato.fila,
            mensaje: 'No se pudieron resolver las referencias del usuario',
          });
          break;
        }

        preparacion.departamentosPorCodigo.set(
          this.clave(candidato.departamento_codigo),
          departamento.id,
        );
        preparacion.rolesPorUsuario.set(
          usuarioId,
          rolIds.filter((id): id is number => typeof id === 'number').map(String),
        );

        if (candidato.horario_nombre) {
          const horario = horariosPorNombre.get(
            this.clave(candidato.horario_nombre),
          );

          if (!horario) {
            errores.push({
              fila: candidato.fila,
              mensaje: 'No se pudo resolver el horario del usuario',
            });
            break;
          }

          preparacion.horariosPorNombre.set(
            this.clave(candidato.horario_nombre),
            horario.id,
          );
        }

        if (candidato.superior_username) {
          const superiorId = supervisoresDisponibles.get(
            this.clave(candidato.superior_username),
          );

          if (!superiorId) {
            errores.push({
              fila: candidato.fila,
              mensaje: 'No se pudo resolver el superior del usuario',
            });
            break;
          }

          preparacion.superioresPorUsername.set(
            this.clave(candidato.superior_username),
            superiorId,
          );
        }
      }
    }

    if (errores.length > 0) {
      preparacion.filas = [];
    }

    return {
      preparacion,
      errores,
    };
  }

  private async generarCredenciales(
    preparacion: PreparacionUsuarios,
  ): Promise<void> {
    const tamanoLote = 8;

    for (let indice = 0; indice < preparacion.filas.length; indice += tamanoLote) {
      const lote = preparacion.filas.slice(indice, indice + tamanoLote);

      await Promise.all(
        lote.map(async (fila) => {
          const password = generarPasswordTemporal();
          const passwordHash = await hashPassword(password);
          const clave = this.clave(fila.username);
          preparacion.passwords.set(clave, password);
          preparacion.hashes.set(clave, passwordHash);
        }),
      );
    }
  }

  private async aplicarDepartamentos(
    tx: Prisma.TransactionClient,
    preparacion: PreparacionDepartamentos,
    actor: SessionUser,
  ): Promise<void> {
    const nuevos = new Set(
      preparacion.filas.map((fila) => this.clave(fila.codigo)),
    );
    const padrePorCodigo = new Map(
      preparacion.filas.map((fila) => [
        this.clave(fila.codigo),
        fila.padre_codigo ? this.clave(fila.padre_codigo) : null,
      ]),
    );
    const profundidades = new Map<string, number>();

    const calcularProfundidad = (codigo: string): number => {
      const existente = profundidades.get(codigo);

      if (existente !== undefined) {
        return existente;
      }

      const padre = padrePorCodigo.get(codigo);

      if (!padre || !nuevos.has(padre)) {
        profundidades.set(codigo, 0);
        return 0;
      }

      const profundidad = calcularProfundidad(padre) + 1;
      profundidades.set(codigo, profundidad);
      return profundidad;
    };

    const ordenadas = [...preparacion.filas].sort(
      (a, b) =>
        calcularProfundidad(this.clave(a.codigo)) -
        calcularProfundidad(this.clave(b.codigo)),
    );

    for (const fila of ordenadas) {
      const codigoClave = this.clave(fila.codigo);
      const padreClave = fila.padre_codigo
        ? this.clave(fila.padre_codigo)
        : null;

      await tx.departamento.create({
        data: {
          id: preparacion.ids.get(codigoClave) as string,
          codigo: fila.codigo,
          nombre: fila.nombre,
          padre_id: padreClave ? preparacion.ids.get(padreClave) ?? null : null,
          created_by: actor.id,
        },
      });
    }
  }

  private async aplicarHorarios(
    tx: Prisma.TransactionClient,
    preparacion: PreparacionHorarios,
    actor: SessionUser,
  ): Promise<void> {
    if (preparacion.filas.length === 0) {
      return;
    }

    await tx.horario.createMany({
      data: preparacion.filas.map((fila) => ({
        nombre: fila.nombre,
        hora_entrada: new Date(`1970-01-01T${fila.hora_entrada}:00.000Z`),
        hora_salida: new Date(`1970-01-01T${fila.hora_salida}:00.000Z`),
        horas_jornada: fila.horas_jornada,
        tolerancia_minutos: fila.tolerancia_minutos,
        dias_laborables: fila.dias_laborables,
        created_by: actor.id,
      })),
    });
  }

  private async aplicarUsuarios(
    tx: Prisma.TransactionClient,
    preparacion: PreparacionUsuarios,
    actor: SessionUser,
    ip?: string | null,
    loteId?: string,
  ): Promise<void> {
    const fechaAsignacion = fechaHoyBolivia();

    await tx.usuario.createMany({
      data: preparacion.filas.map((fila) => {
        const clave = this.clave(fila.username);
        const passwordHash = preparacion.hashes.get(clave);

        if (!passwordHash) {
          throw new BadRequestException(
            `No se generó la contraseña temporal de ${fila.username}`,
          );
        }

        return {
          id: preparacion.ids.get(clave) as string,
          username: fila.username,
          ci: fila.ci,
          nombres: fila.nombres,
          apellidos: fila.apellidos,
          cargo: fila.cargo,
          email: fila.email,
          fecha_ingreso: parseFechaCalendario(
            fila.fecha_ingreso,
            'fecha_ingreso',
          ),
          departamento_id:
            preparacion.departamentosPorCodigo.get(
              this.clave(fila.departamento_codigo),
            ) as string,
          password_hash: passwordHash,
          debe_cambiar_password: true,
          created_by: actor.id,
        };
      }),
    });

    const roles = preparacion.filas.flatMap((fila) => {
      const usuarioId = preparacion.ids.get(this.clave(fila.username)) as string;
      const rolIds = preparacion.rolesPorUsuario.get(usuarioId) ?? [];

      return rolIds.map((rolId) => ({
        usuario_id: usuarioId,
        rol_id: Number(rolId),
        asignado_por: actor.id,
      }));
    });

    if (roles.length > 0) {
      await tx.usuario_rol.createMany({
        data: roles,
      });
    }

    const supervisores = preparacion.filas
      .filter((fila) => fila.superior_username)
      .map((fila) => ({
        usuario_id: preparacion.ids.get(this.clave(fila.username)) as string,
        supervisor_id: preparacion.superioresPorUsername.get(
          this.clave(fila.superior_username as string),
        ) as string,
        vigente_desde: fechaAsignacion,
        asignado_por: actor.id,
      }));

    if (supervisores.length > 0) {
      await tx.usuario_supervisor.createMany({
        data: supervisores,
      });
    }

    const horarios = preparacion.filas
      .filter((fila) => fila.horario_nombre)
      .map((fila) => ({
        usuario_id: preparacion.ids.get(this.clave(fila.username)) as string,
        horario_id: preparacion.horariosPorNombre.get(
          this.clave(fila.horario_nombre as string),
        ) as string,
        vigente_desde: fechaAsignacion,
        asignado_por: actor.id,
      }));

    if (horarios.length > 0) {
      await tx.usuario_horario.createMany({
        data: horarios,
      });
    }

    for (const fila of preparacion.filas) {
      const usuarioId = preparacion.ids.get(this.clave(fila.username)) as string;

      await registrarAuditoria(tx, {
        usuario_id: actor.id,
        entidad: 'usuario',
        entidad_id: usuarioId,
        accion: 'CREAR',
        datos_nuevos: {
          username: fila.username,
          ci: fila.ci,
          nombres: fila.nombres,
          apellidos: fila.apellidos,
          cargo: fila.cargo,
          email: fila.email,
          departamento_codigo: fila.departamento_codigo,
          fecha_ingreso: fila.fecha_ingreso,
          roles: fila.roles,
          superior_username: fila.superior_username,
          horario_nombre: fila.horario_nombre,
          origen: 'importacion',
          ...(loteId ? { lote_id: loteId } : {}),
        },
        ip: ip ?? null,
      });
    }
  }

  private validarColumnas(
    encabezados: string[],
    tipo: TipoImportacion,
  ): ErrorImportacion[] {
    const presentes = new Set(encabezados);

    return COLUMNAS_REQUERIDAS[tipo]
      .filter((columna) => !presentes.has(columna))
      .map((columna) => ({
        fila: 0,
        campo: columna,
        mensaje: `Falta la columna obligatoria "${columna}"`,
      }));
  }

  private contarFilasConError(errores: ErrorImportacion[]): number {
    const filas = new Set(
      errores
        .filter((error) => error.fila > 0)
        .map((error) => error.fila),
    );

    return Math.max(filas.size, 1);
  }

  private aResumen(lote: LoteConCreador): LoteResumen {
    const errores = Array.isArray(lote.errores)
      ? (lote.errores as unknown as ErrorImportacion[])
      : [];

    return {
      id: lote.id,
      tipo: lote.tipo,
      nombre_archivo: lote.nombre_archivo,
      estado: lote.estado,
      total_filas: lote.total_filas,
      filas_ok: lote.filas_ok,
      filas_error: lote.filas_error,
      errores,
      creado_por: lote.creado_por,
      creador: lote.creador?.username ?? null,
      created_at: lote.created_at,
      aplicado_en: lote.aplicado_en,
    };
  }

  private aJson(errores: ErrorImportacion[]): Prisma.InputJsonValue {
    return errores.map((error) => {
      const item: Record<string, string | number> = {
        fila: error.fila,
        mensaje: error.mensaje,
      };

      if (error.campo) {
        item.campo = error.campo;
      }

      return item;
    });
  }

  private clave(valor: string): string {
    return valor.trim().toLowerCase();
  }
}
