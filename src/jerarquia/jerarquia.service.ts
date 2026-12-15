import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { registrarAuditoria } from '../common/auditoria';
import { formatearFecha } from '../common/fechas';
import { PrismaService } from '../prisma.service';
import type { AsignarSupervisorDto } from './dto/asignar-supervisor.dto';

type AsignacionAbierta = {
  id: string;
  usuario_id: string;
  supervisor_id: string;
  vigente_desde: Date;
};

@Injectable()
export class JerarquiaService {
  constructor(private readonly prisma: PrismaService) {}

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
        usuario_rol: {
          select: {
            rol: {
              select: {
                codigo: true,
                activo: true,
              },
            },
          },
        },
        supervisor_titular: {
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
            supervisor: {
              select: {
                id: true,
                username: true,
                nombres: true,
                apellidos: true,
              },
            },
          },
        },
      },
    });

    return usuarios.map((usuario) => {
      const { usuario_rol, supervisor_titular, ...resto } = usuario;
      const asignacion = supervisor_titular[0];

      return {
        ...resto,
        roles: usuario_rol
          .filter((asignacionRol) => asignacionRol.rol.activo)
          .map((asignacionRol) => asignacionRol.rol.codigo),
        supervisor_actual: asignacion
          ? {
              asignacion_id: asignacion.id,
              vigente_desde: asignacion.vigente_desde,
              ...asignacion.supervisor,
            }
          : null,
      };
    });
  }

  async asignarSupervisor(
    dto: AsignarSupervisorDto,
    asignadoPor: string,
    ip?: string | null,
  ) {
    if (dto.usuario_id === dto.supervisor_id) {
      throw new BadRequestException('Un funcionario no puede ser su propio superior');
    }

    const vigenteDesde = this.parseFecha(dto.vigente_desde);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const [usuario, supervisor] = await Promise.all([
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
          tx.usuario.findFirst({
            where: {
              id: dto.supervisor_id,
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
            },
          }),
        ]);

        if (!usuario) {
          throw new NotFoundException('Funcionario no encontrado o inactivo');
        }

        if (!supervisor) {
          throw new BadRequestException(
            'El superior no existe, está inactivo o no tiene el rol USER_APROBADOR',
          );
        }

        const asignaciones = await tx.usuario_supervisor.findMany({
          where: {
            vigente_hasta: null,
          },
          select: {
            id: true,
            usuario_id: true,
            supervisor_id: true,
            vigente_desde: true,
          },
        });

        const actual = asignaciones.find(
          (asignacion) => asignacion.usuario_id === dto.usuario_id,
        );

        if (actual?.supervisor_id === dto.supervisor_id) {
          throw new ConflictException('El funcionario ya tiene asignado ese superior');
        }

        this.validarSinCiclo(asignaciones, dto.usuario_id, dto.supervisor_id);

        if (actual) {
          if (actual.vigente_desde.getTime() >= vigenteDesde.getTime()) {
            throw new ConflictException(
              'La nueva vigencia debe ser posterior a la vigencia actual',
            );
          }

          const diaAnterior = new Date(vigenteDesde.getTime() - 24 * 60 * 60 * 1000);
          const cerrada = await tx.usuario_supervisor.updateMany({
            where: {
              id: actual.id,
              vigente_hasta: null,
            },
            data: {
              vigente_hasta: diaAnterior,
            },
          });

          if (cerrada.count !== 1) {
            throw new ConflictException('La jerarquía fue modificada por otra operación');
          }
        }

        const creada = await tx.usuario_supervisor.create({
          data: {
            usuario_id: dto.usuario_id,
            supervisor_id: dto.supervisor_id,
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
            supervisor: {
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
          accion: 'ASIGNAR_SUPERVISOR',
          ...(actual
            ? {
                datos_anteriores: {
                  supervisor_id: actual.supervisor_id,
                  vigente_desde: formatearFecha(actual.vigente_desde),
                },
              }
            : {}),
          datos_nuevos: {
            supervisor_id: dto.supervisor_id,
            vigente_desde: formatearFecha(vigenteDesde),
          },
          ip: ip ?? null,
        });

        return creada;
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

  async listarSubordinados(usuarioId: string) {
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

    const asignaciones = await this.prisma.usuario_supervisor.findMany({
      where: {
        supervisor_id: usuarioId,
        vigente_hasta: null,
        usuario: {
          activo: true,
          eliminado_en: null,
        },
      },
      orderBy: {
        vigente_desde: 'asc',
      },
      select: {
        id: true,
        vigente_desde: true,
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
      },
    });

    return asignaciones;
  }

  private validarSinCiclo(
    asignaciones: Array<Pick<AsignacionAbierta, 'usuario_id' | 'supervisor_id'>>,
    usuarioId: string,
    supervisorId: string,
  ) {
    const grafo = new Map<string, string[]>();

    for (const asignacion of asignaciones) {
      if (asignacion.usuario_id === usuarioId) {
        continue;
      }

      const supervisores = grafo.get(asignacion.usuario_id) ?? [];
      supervisores.push(asignacion.supervisor_id);
      grafo.set(asignacion.usuario_id, supervisores);
    }

    const pendientes = [supervisorId];
    const visitados = new Set<string>();

    while (pendientes.length > 0) {
      const actual = pendientes.pop() as string;

      if (actual === usuarioId) {
        throw new BadRequestException(
          'La asignación generaría un ciclo en la jerarquía de supervisión',
        );
      }

      if (visitados.has(actual)) {
        continue;
      }

      visitados.add(actual);
      pendientes.push(...(grafo.get(actual) ?? []));
    }
  }

  private parseFecha(valor?: string): Date {
    if (!valor) {
      return this.fechaHoyBolivia();
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
      throw new BadRequestException('vigente_desde debe tener formato YYYY-MM-DD');
    }

    const fecha = new Date(`${valor}T00:00:00.000Z`);

    if (
      Number.isNaN(fecha.getTime()) ||
      fecha.toISOString().slice(0, 10) !== valor
    ) {
      throw new BadRequestException('vigente_desde no es una fecha válida');
    }

    return fecha;
  }

  private fechaHoyBolivia(): Date {
    const partes = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/La_Paz',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const obtener = (tipo: string) =>
      partes.find((parte) => parte.type === tipo)?.value ?? '';
    const fecha = `${obtener('year')}-${obtener('month')}-${obtener('day')}`;

    return new Date(`${fecha}T00:00:00.000Z`);
  }
}
