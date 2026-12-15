import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { registrarAuditoria } from '../common/auditoria';
import { PrismaService } from '../prisma.service';
import {
  fechaHoyBolivia,
  formatearFecha,
  parseFechaCalendario,
} from '../common/fechas';
import type { ActualizarHorarioDto } from './dto/actualizar-horario.dto';
import type { AsignarHorarioDto } from './dto/asignar-horario.dto';
import type { CrearHorarioDto } from './dto/crear-horario.dto';

const DIA_MS = 24 * 60 * 60 * 1000;

type HorarioConAsignaciones = {
  id: string;
  nombre: string;
  hora_entrada: Date;
  hora_salida: Date;
  horas_jornada: Prisma.Decimal;
  tolerancia_minutos: number;
  dias_laborables: number[];
  activo: boolean;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  usuario_horario: Array<{ id: string }>;
};

type HorarioResumen = {
  id: string;
  nombre: string;
  hora_entrada: Date;
  hora_salida: Date;
  horas_jornada: Prisma.Decimal;
  tolerancia_minutos: number;
  dias_laborables: number[];
  activo: boolean;
};

const INCLUDE_ASIGNACIONES = {
  usuario_horario: {
    where: {
      vigente_hasta: null,
    },
    select: {
      id: true,
    },
  },
} as const;

const SELECT_HORARIO_RESUMEN = {
  id: true,
  nombre: true,
  hora_entrada: true,
  hora_salida: true,
  horas_jornada: true,
  tolerancia_minutos: true,
  dias_laborables: true,
  activo: true,
} as const;

@Injectable()
export class HorariosService {
  constructor(private readonly prisma: PrismaService) {}

  async listar() {
    const horarios = await this.prisma.horario.findMany({
      orderBy: [{ activo: 'desc' }, { nombre: 'asc' }],
      include: INCLUDE_ASIGNACIONES,
    });

    return horarios.map((horario) => this.formatear(horario));
  }

  async crear(dto: CrearHorarioDto, creadoPor: string) {
    const nombre = dto.nombre.trim();

    if (!nombre) {
      throw new BadRequestException('El nombre es obligatorio');
    }

    this.validarRangoHoras(dto.hora_entrada, dto.hora_salida);
    const diasLaborables = this.normalizarDias(dto.dias_laborables);

    const existente = await this.prisma.horario.findFirst({
      where: {
        nombre: { equals: nombre, mode: 'insensitive' },
      },
      select: {
        id: true,
      },
    });

    if (existente) {
      throw new ConflictException('Ya existe un horario con ese nombre');
    }

    try {
      const horario = await this.prisma.horario.create({
        data: {
          nombre,
          hora_entrada: this.parseHora(dto.hora_entrada),
          hora_salida: this.parseHora(dto.hora_salida),
          horas_jornada: dto.horas_jornada,
          tolerancia_minutos: dto.tolerancia_minutos,
          dias_laborables: diasLaborables,
          created_by: creadoPor,
        },
        include: INCLUDE_ASIGNACIONES,
      });

      return this.formatear(horario);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Ya existe un horario con ese nombre');
      }

      throw error;
    }
  }

  async actualizar(id: string, dto: ActualizarHorarioDto) {
    const actual = await this.prisma.horario.findUnique({
      where: { id },
      include: INCLUDE_ASIGNACIONES,
    });

    if (!actual) {
      throw new NotFoundException('Horario no encontrado');
    }

    const data: Prisma.horarioUncheckedUpdateInput = {};
    let cambio = false;
    let nombre: string | undefined;

    if (dto.nombre !== undefined) {
      nombre = dto.nombre.trim();

      if (!nombre) {
        throw new BadRequestException('El nombre no puede estar vacío');
      }

      data.nombre = nombre;
      cambio = true;
    }

    if (dto.hora_entrada !== undefined || dto.hora_salida !== undefined) {
      const entrada = dto.hora_entrada ?? this.formatearHora(actual.hora_entrada);
      const salida = dto.hora_salida ?? this.formatearHora(actual.hora_salida);

      this.validarRangoHoras(entrada, salida);

      if (dto.hora_entrada !== undefined) {
        data.hora_entrada = this.parseHora(dto.hora_entrada);
      }

      if (dto.hora_salida !== undefined) {
        data.hora_salida = this.parseHora(dto.hora_salida);
      }

      cambio = true;
    }

    if (dto.horas_jornada !== undefined) {
      data.horas_jornada = dto.horas_jornada;
      cambio = true;
    }

    if (dto.tolerancia_minutos !== undefined) {
      data.tolerancia_minutos = dto.tolerancia_minutos;
      cambio = true;
    }

    if (dto.dias_laborables !== undefined) {
      data.dias_laborables = this.normalizarDias(dto.dias_laborables);
      cambio = true;
    }

    if (!cambio) {
      throw new BadRequestException('No se enviaron cambios para actualizar');
    }

    if (nombre !== undefined) {
      const existente = await this.prisma.horario.findFirst({
        where: {
          id: { not: id },
          nombre: { equals: nombre, mode: 'insensitive' },
        },
        select: {
          id: true,
        },
      });

      if (existente) {
        throw new ConflictException('Ya existe un horario con ese nombre');
      }
    }

    try {
      const horario = await this.prisma.horario.update({
        where: { id },
        data,
        include: INCLUDE_ASIGNACIONES,
      });

      return this.formatear(horario);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Ya existe un horario con ese nombre');
      }

      throw error;
    }
  }

  async desactivar(id: string) {
    const horario = await this.prisma.horario.findUnique({
      where: { id },
      include: INCLUDE_ASIGNACIONES,
    });

    if (!horario) {
      throw new NotFoundException('Horario no encontrado');
    }

    if (!horario.activo) {
      return this.formatear(horario);
    }

    if (horario.usuario_horario.length > 0) {
      throw new ConflictException(
        'No se puede desactivar un horario con funcionarios asignados',
      );
    }

    const actualizado = await this.prisma.horario.update({
      where: { id },
      data: { activo: false },
      include: INCLUDE_ASIGNACIONES,
    });

    return this.formatear(actualizado);
  }

  async activar(id: string) {
    const horario = await this.prisma.horario.findUnique({
      where: { id },
      include: INCLUDE_ASIGNACIONES,
    });

    if (!horario) {
      throw new NotFoundException('Horario no encontrado');
    }

    if (horario.activo) {
      return this.formatear(horario);
    }

    const actualizado = await this.prisma.horario.update({
      where: { id },
      data: { activo: true },
      include: INCLUDE_ASIGNACIONES,
    });

    return this.formatear(actualizado);
  }

  async listarUsuarios() {
    const usuarios = await this.prisma.usuario.findMany({
      where: {
        activo: true,
        eliminado_en: null,
      },
      orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }],
      select: {
        id: true,
        username: true,
        nombres: true,
        apellidos: true,
        cargo: true,
        departamento: {
          select: {
            id: true,
            codigo: true,
            nombre: true,
          },
        },
        usuario_horario: {
          where: {
            vigente_hasta: null,
          },
          take: 1,
          orderBy: {
            vigente_desde: 'desc',
          },
          select: {
            id: true,
            vigente_desde: true,
            horario: {
              select: SELECT_HORARIO_RESUMEN,
            },
          },
        },
      },
    });

    return usuarios.map((usuario) => {
      const { usuario_horario, ...resto } = usuario;
      const asignacion = usuario_horario[0];

      return {
        ...resto,
        horario_actual: asignacion
          ? {
              asignacion_id: asignacion.id,
              vigente_desde: formatearFecha(asignacion.vigente_desde),
              ...this.formatearResumen(asignacion.horario),
            }
          : null,
      };
    });
  }

  async asignar(
    dto: AsignarHorarioDto,
    asignadoPor: string,
    ip?: string | null,
  ) {
    const vigenteDesde = dto.vigente_desde
      ? parseFechaCalendario(dto.vigente_desde, 'vigente_desde')
      : fechaHoyBolivia();

    try {
      return await this.prisma.$transaction(async (tx) => {
        const [usuario, horario] = await Promise.all([
          tx.usuario.findFirst({
            where: {
              id: dto.usuario_id,
              activo: true,
              eliminado_en: null,
            },
            select: {
              id: true,
            },
          }),
          tx.horario.findUnique({
            where: { id: dto.horario_id },
            select: {
              id: true,
              activo: true,
            },
          }),
        ]);

        if (!usuario) {
          throw new NotFoundException('Funcionario no encontrado o inactivo');
        }

        if (!horario) {
          throw new BadRequestException('El horario no existe');
        }

        if (!horario.activo) {
          throw new BadRequestException('El horario está inactivo');
        }

        const asignaciones = await tx.usuario_horario.findMany({
          where: {
            usuario_id: dto.usuario_id,
            vigente_hasta: null,
          },
          select: {
            id: true,
            horario_id: true,
            vigente_desde: true,
          },
        });

        const actual = asignaciones[0];

        if (actual?.horario_id === dto.horario_id) {
          throw new ConflictException(
            'El funcionario ya tiene asignado ese horario',
          );
        }

        if (actual) {
          if (actual.vigente_desde.getTime() >= vigenteDesde.getTime()) {
            throw new ConflictException(
              'La nueva vigencia debe ser posterior a la vigencia actual',
            );
          }

          const diaAnterior = new Date(vigenteDesde.getTime() - DIA_MS);
          const cerrada = await tx.usuario_horario.updateMany({
            where: {
              id: actual.id,
              vigente_hasta: null,
            },
            data: {
              vigente_hasta: diaAnterior,
            },
          });

          if (cerrada.count !== 1) {
            throw new ConflictException(
              'La asignación fue modificada por otra operación',
            );
          }
        }

        const asignacion = await tx.usuario_horario.create({
          data: {
            usuario_id: dto.usuario_id,
            horario_id: dto.horario_id,
            vigente_desde: vigenteDesde,
            asignado_por: asignadoPor,
          },
          include: {
            usuario: {
              select: {
                id: true,
                username: true,
                nombres: true,
                apellidos: true,
                cargo: true,
                departamento: {
                  select: {
                    id: true,
                    codigo: true,
                    nombre: true,
                  },
                },
              },
            },
            horario: {
              select: SELECT_HORARIO_RESUMEN,
            },
            asignador: {
              select: {
                id: true,
                username: true,
                nombres: true,
                apellidos: true,
              },
            },
          },
        });

        await registrarAuditoria(tx, {
          usuario_id: asignadoPor,
          entidad: 'usuario',
          entidad_id: dto.usuario_id,
          accion: 'ASIGNAR_HORARIO',
          ...(actual
            ? {
                datos_anteriores: {
                  horario_id: actual.horario_id,
                  vigente_desde: formatearFecha(actual.vigente_desde),
                },
              }
            : {}),
          datos_nuevos: {
            horario_id: dto.horario_id,
            vigente_desde: formatearFecha(vigenteDesde),
          },
          ip: ip ?? null,
        });

        return {
          ...asignacion,
          vigente_desde: formatearFecha(asignacion.vigente_desde),
          vigente_hasta: asignacion.vigente_hasta
            ? formatearFecha(asignacion.vigente_hasta)
            : null,
          horario: this.formatearResumen(asignacion.horario),
        };
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        (error.code === 'P2002' || error.code === 'P2004')
      ) {
        throw new ConflictException(
          'No se pudo registrar la asignación por un conflicto de vigencia',
        );
      }

      throw error;
    }
  }

  async listarHistorial(usuarioId: string) {
    const usuario = await this.prisma.usuario.findFirst({
      where: {
        id: usuarioId,
        eliminado_en: null,
      },
      select: {
        id: true,
      },
    });

    if (!usuario) {
      throw new NotFoundException('Funcionario no encontrado');
    }

    const asignaciones = await this.prisma.usuario_horario.findMany({
      where: {
        usuario_id: usuarioId,
      },
      orderBy: {
        vigente_desde: 'desc',
      },
      select: {
        id: true,
        vigente_desde: true,
        vigente_hasta: true,
        created_at: true,
        horario: {
          select: SELECT_HORARIO_RESUMEN,
        },
        asignador: {
          select: {
            id: true,
            username: true,
            nombres: true,
            apellidos: true,
          },
        },
      },
    });

    return asignaciones.map((asignacion) => ({
      ...asignacion,
      vigente_desde: formatearFecha(asignacion.vigente_desde),
      vigente_hasta: asignacion.vigente_hasta
        ? formatearFecha(asignacion.vigente_hasta)
        : null,
      horario: this.formatearResumen(asignacion.horario),
    }));
  }

  private formatear(horario: HorarioConAsignaciones) {
    const { usuario_horario, hora_entrada, hora_salida, ...resto } = horario;

    return {
      ...resto,
      hora_entrada: this.formatearHora(hora_entrada),
      hora_salida: this.formatearHora(hora_salida),
      horas_jornada: Number(horario.horas_jornada),
      dias_laborables: [...horario.dias_laborables].sort((a, b) => a - b),
      usuarios_asignados: usuario_horario.length,
    };
  }

  private formatearResumen(horario: HorarioResumen) {
    return {
      ...horario,
      hora_entrada: this.formatearHora(horario.hora_entrada),
      hora_salida: this.formatearHora(horario.hora_salida),
      horas_jornada: Number(horario.horas_jornada),
      dias_laborables: [...horario.dias_laborables].sort((a, b) => a - b),
    };
  }

  private parseHora(valor: string): Date {
    return new Date(`1970-01-01T${valor}:00.000Z`);
  }

  private formatearHora(fecha: Date): string {
    return fecha.toISOString().slice(11, 16);
  }

  private validarRangoHoras(entrada: string, salida: string) {
    if (salida <= entrada) {
      throw new BadRequestException(
        'La hora de salida debe ser posterior a la hora de entrada',
      );
    }
  }

  private normalizarDias(dias: number[]): number[] {
    const unicos = Array.from(new Set(dias));

    if (
      unicos.length === 0 ||
      unicos.some(
        (dia) => !Number.isInteger(dia) || dia < 1 || dia > 7,
      )
    ) {
      throw new BadRequestException(
        'Los días laborables deben ser valores enteros entre 1 y 7',
      );
    }

    return unicos.sort((a, b) => a - b);
  }
}
