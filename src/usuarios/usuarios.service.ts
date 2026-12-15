import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { isUUID } from 'class-validator';
import { ROLE_CODES, type RoleCode, type SessionUser } from '../auth/auth.types';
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
import type { ActualizarRolesDto } from './dto/actualizar-roles.dto';
import type { ActualizarUsuarioDto } from './dto/actualizar-usuario.dto';
import type { CrearUsuarioDto } from './dto/crear-usuario.dto';
import type { EditarUsuariosLoteDto } from './dto/editar-usuarios-lote.dto';

const DIA_MS = 24 * 60 * 60 * 1000;

const INCLUDE_USUARIO = {
  creador: {
    select: {
      id: true,
      username: true,
      nombres: true,
      apellidos: true,
    },
  },
  departamento: {
    select: {
      id: true,
      codigo: true,
      nombre: true,
    },
  },
  usuario_rol: {
    include: {
      rol: {
        select: {
          id: true,
          codigo: true,
          nombre: true,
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
      vigente_desde: 'desc' as const,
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
  usuario_horario: {
    where: {
      vigente_hasta: null,
    },
    take: 1,
    orderBy: {
      vigente_desde: 'desc' as const,
    },
    select: {
      id: true,
      vigente_desde: true,
      horario: {
        select: {
          id: true,
          nombre: true,
        },
      },
    },
  },
} satisfies Prisma.usuarioInclude;

type UsuarioConRelaciones = Prisma.usuarioGetPayload<{
  include: typeof INCLUDE_USUARIO;
}>;

export type FiltrosUsuarios = {
  busqueda?: string;
  activo?: boolean;
  departamento_id?: string;
  rol?: string;
  incluir_eliminados?: boolean;
};

type UltimaActualizacionUsuario = {
  fecha_hora: string;
  accion: string | null;
  actor: {
    id: string;
    username: string;
    nombres: string;
    apellidos: string;
  } | null;
  aproximado: boolean;
};

type FilaUltimaActualizacion = {
  entidad_id: string;
  fecha_hora: Date | string;
  accion: string;
  actor_id: string | null;
  actor_username: string | null;
  actor_nombres: string | null;
  actor_apellidos: string | null;
};

export type ResultadoEdicionLote = {
  total: number;
  actualizados: number;
  sin_cambios: number;
  actualizados_usuarios: string[];
  sin_cambios_usuarios: string[];
};

@Injectable()
export class UsuariosService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(filtros: FiltrosUsuarios = {}) {
    const where: Prisma.usuarioWhereInput = {};
    const busqueda = filtros.busqueda?.trim();

    if (!filtros.incluir_eliminados) {
      where.eliminado_en = null;
    }

    if (filtros.activo !== undefined) {
      where.activo = filtros.activo;
    }

    if (filtros.departamento_id !== undefined) {
      if (!isUUID(filtros.departamento_id)) {
        throw new BadRequestException('departamento_id no es un UUID válido');
      }

      where.departamento_id = filtros.departamento_id;
    }

    if (filtros.rol !== undefined) {
      if (!ROLE_CODES.includes(filtros.rol as RoleCode)) {
        throw new BadRequestException('El rol indicado no es válido');
      }

      where.usuario_rol = {
        some: {
          rol: {
            codigo: filtros.rol,
            activo: true,
          },
        },
      };
    }

    if (busqueda) {
      where.OR = [
        { username: { contains: busqueda, mode: 'insensitive' } },
        { ci: { contains: busqueda, mode: 'insensitive' } },
        { nombres: { contains: busqueda, mode: 'insensitive' } },
        { apellidos: { contains: busqueda, mode: 'insensitive' } },
        { email: { contains: busqueda, mode: 'insensitive' } },
      ];
    }

    const usuarios = await this.prisma.usuario.findMany({
      where,
      orderBy: [{ activo: 'desc' }, { apellidos: 'asc' }, { nombres: 'asc' }],
      include: INCLUDE_USUARIO,
    });
    const ultimas = await this.obtenerUltimasActualizaciones(
      usuarios.map((usuario) => usuario.id),
    );

    return usuarios.map((usuario) => ({
      ...this.formatear(usuario),
      ultima_actualizacion:
        ultimas.get(usuario.id) ?? this.ultimaActualizacionAproximada(usuario),
    }));
  }

  private async obtenerUltimasActualizaciones(ids: string[]) {
    const resultado = new Map<string, UltimaActualizacionUsuario>();

    if (ids.length === 0) {
      return resultado;
    }

    const filas = await this.prisma.$queryRaw<FilaUltimaActualizacion[]>`
      SELECT DISTINCT ON (a.entidad_id)
        a.entidad_id,
        a.fecha_hora,
        a.accion,
        u.id AS actor_id,
        u.username AS actor_username,
        u.nombres AS actor_nombres,
        u.apellidos AS actor_apellidos
      FROM auditoria a
      LEFT JOIN usuario u ON u.id = a.usuario_id
      WHERE a.entidad = 'usuario'
        AND a.entidad_id IN (${Prisma.join(ids)})
      ORDER BY a.entidad_id, a.fecha_hora DESC, a.id DESC
    `;

    for (const fila of filas) {
      resultado.set(fila.entidad_id, {
        fecha_hora: new Date(fila.fecha_hora).toISOString(),
        accion: fila.accion,
        actor: fila.actor_id
          ? {
              id: fila.actor_id,
              username: fila.actor_username ?? '',
              nombres: fila.actor_nombres ?? '',
              apellidos: fila.actor_apellidos ?? '',
            }
          : null,
        aproximado: false,
      });
    }

    return resultado;
  }

  private ultimaActualizacionAproximada(
    usuario: UsuarioConRelaciones,
  ): UltimaActualizacionUsuario {
    // Sin auditoría por usuario, la única modificación confiable es su creación:
    // updated_at también cambia con el último acceso y no representa una edición.
    const creador = usuario.creador;

    return {
      fecha_hora: new Date(usuario.created_at).toISOString(),
      accion: 'CREAR',
      actor: creador
        ? {
            id: creador.id,
            username: creador.username,
            nombres: creador.nombres,
            apellidos: creador.apellidos,
          }
        : null,
      aproximado: true,
    };
  }

  async listarRoles() {
    return this.prisma.rol.findMany({
      where: {
        activo: true,
      },
      orderBy: {
        codigo: 'asc',
      },
      select: {
        id: true,
        codigo: true,
        nombre: true,
        descripcion: true,
      },
    });
  }

  async obtener(id: string) {
    const usuario = await this.prisma.usuario.findUnique({
      where: { id },
      include: INCLUDE_USUARIO,
    });

    if (!usuario) {
      throw new NotFoundException('Funcionario no encontrado');
    }

    return this.formatear(usuario);
  }

  async crear(dto: CrearUsuarioDto, actor: SessionUser, ip?: string | null) {
    const datos = {
      username: dto.username.trim(),
      ci: dto.ci.trim(),
      nombres: dto.nombres.trim(),
      apellidos: dto.apellidos.trim(),
      cargo: dto.cargo.trim(),
      email: this.normalizarEmail(dto.email),
      departamento_id: dto.departamento_id,
      fecha_ingreso: parseFechaCalendario(dto.fecha_ingreso, 'fecha_ingreso'),
    };

    if (
      !datos.username ||
      !datos.ci ||
      !datos.nombres ||
      !datos.apellidos ||
      !datos.cargo
    ) {
      throw new BadRequestException('Los campos obligatorios no pueden estar vacíos');
    }

    const rolesSolicitados = dto.roles?.length ? dto.roles : (['USER'] as RoleCode[]);

    if (
      !actor.roles.includes('ADMIN') &&
      rolesSolicitados.some((rol) => rol !== 'USER')
    ) {
      throw new ForbiddenException('Solo un administrador puede asignar roles');
    }

    await this.validarUnicos(datos);
    await this.validarDepartamentoActivo(datos.departamento_id);
    const roles = await this.resolverRoles(rolesSolicitados);
    const passwordTemporal = generarPasswordTemporal();
    const passwordHash = await hashPassword(passwordTemporal);

    const usuario = await this.prisma.$transaction(async (tx) => {
      const creado = await tx.usuario.create({
        data: {
          username: datos.username,
          ci: datos.ci,
          nombres: datos.nombres,
          apellidos: datos.apellidos,
          cargo: datos.cargo,
          email: datos.email,
          departamento_id: datos.departamento_id,
          fecha_ingreso: datos.fecha_ingreso,
          password_hash: passwordHash,
          debe_cambiar_password: true,
          created_by: actor.id,
        },
        select: {
          id: true,
        },
      });

      await tx.usuario_rol.createMany({
        data: roles.map((rol) => ({
          usuario_id: creado.id,
          rol_id: rol.id,
          asignado_por: actor.id,
        })),
      });

      await registrarAuditoria(tx, {
        usuario_id: actor.id,
        entidad: 'usuario',
        entidad_id: creado.id,
        accion: 'CREAR',
        datos_nuevos: {
          username: datos.username,
          ci: datos.ci,
          nombres: datos.nombres,
          apellidos: datos.apellidos,
          cargo: datos.cargo,
          email: datos.email,
          departamento_id: datos.departamento_id,
          fecha_ingreso: formatearFecha(datos.fecha_ingreso),
          roles: roles.map((rol) => rol.codigo),
          debe_cambiar_password: true,
        },
        ip,
      });

      const conRelaciones = await tx.usuario.findUniqueOrThrow({
        where: { id: creado.id },
        include: INCLUDE_USUARIO,
      });

      return this.formatear(conRelaciones);
    });

    return {
      usuario,
      password_temporal: passwordTemporal,
    };
  }

  async actualizar(
    id: string,
    dto: ActualizarUsuarioDto,
    actor: SessionUser,
    ip?: string | null,
  ) {
    const actual = await this.prisma.usuario.findUnique({
      where: { id },
      include: INCLUDE_USUARIO,
    });

    if (!actual) {
      throw new NotFoundException('Funcionario no encontrado');
    }

    if (actual.eliminado_en) {
      throw new BadRequestException('No se puede editar un funcionario eliminado');
    }

    const data: Prisma.usuarioUncheckedUpdateInput = {};
    const campoNuevo: Record<string, string | null> = {};

    if (dto.username !== undefined) {
      const username = dto.username.trim();

      if (!username) {
        throw new BadRequestException('El username no puede estar vacío');
      }

      data.username = username;
      campoNuevo.username = username;
    }

    if (dto.ci !== undefined) {
      const ci = dto.ci.trim();

      if (!ci) {
        throw new BadRequestException('La CI no puede estar vacía');
      }

      data.ci = ci;
      campoNuevo.ci = ci;
    }

    if (dto.nombres !== undefined) {
      const nombres = dto.nombres.trim();

      if (!nombres) {
        throw new BadRequestException('Los nombres no pueden estar vacíos');
      }

      data.nombres = nombres;
      campoNuevo.nombres = nombres;
    }

    if (dto.apellidos !== undefined) {
      const apellidos = dto.apellidos.trim();

      if (!apellidos) {
        throw new BadRequestException('Los apellidos no pueden estar vacíos');
      }

      data.apellidos = apellidos;
      campoNuevo.apellidos = apellidos;
    }

    if (dto.cargo !== undefined) {
      const cargo = dto.cargo.trim();

      if (!cargo) {
        throw new BadRequestException('El cargo no puede estar vacío');
      }

      data.cargo = cargo;
      campoNuevo.cargo = cargo;
    }

    if (dto.email !== undefined) {
      const email = this.normalizarEmail(dto.email) ?? null;
      data.email = email;
      campoNuevo.email = email;
    }

    if (dto.fecha_ingreso !== undefined) {
      const fechaIngreso = parseFechaCalendario(dto.fecha_ingreso, 'fecha_ingreso');
      data.fecha_ingreso = fechaIngreso;
      campoNuevo.fecha_ingreso = formatearFecha(fechaIngreso);
    }

    if (dto.departamento_id !== undefined) {
      await this.validarDepartamentoActivo(dto.departamento_id);
      data.departamento_id = dto.departamento_id;
      campoNuevo.departamento_id = dto.departamento_id;
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('No se enviaron cambios para actualizar');
    }

    await this.validarUnicos(
      {
        username: typeof data.username === 'string' ? data.username : undefined,
        ci: typeof data.ci === 'string' ? data.ci : undefined,
        email:
          dto.email !== undefined
            ? (this.normalizarEmail(dto.email) as string | null)
            : undefined,
      },
      id,
    );

    const usuario = await this.prisma.$transaction(async (tx) => {
      await tx.usuario.update({
        where: { id },
        data,
      });

      await registrarAuditoria(tx, {
        usuario_id: actor.id,
        entidad: 'usuario',
        entidad_id: id,
        accion: 'ACTUALIZAR',
        datos_anteriores: {
          username: actual.username,
          ci: actual.ci,
          nombres: actual.nombres,
          apellidos: actual.apellidos,
          cargo: actual.cargo,
          email: actual.email,
          departamento_id: actual.departamento_id,
          fecha_ingreso: formatearFecha(actual.fecha_ingreso),
        },
        datos_nuevos: campoNuevo,
        ip,
      });

      const actualizado = await tx.usuario.findUniqueOrThrow({
        where: { id },
        include: INCLUDE_USUARIO,
      });

      return this.formatear(actualizado);
    });

    return usuario;
  }

  async editarLote(
    dto: EditarUsuariosLoteDto,
    actor: SessionUser,
    ip?: string | null,
  ): Promise<ResultadoEdicionLote> {
    const ids = Array.from(new Set(dto.ids));
    const cargo = dto.cargo?.trim();
    const tieneDepartamento = dto.departamento_id !== undefined;
    const tieneCargo = cargo !== undefined;
    const tieneHorario = dto.horario_id !== undefined;
    const tieneSupervisor = dto.supervisor_id !== undefined;

    if (!tieneDepartamento && !tieneCargo && !tieneHorario && !tieneSupervisor) {
      throw new BadRequestException('Selecciona al menos un dato para actualizar');
    }

    if (tieneCargo && !cargo) {
      throw new BadRequestException('El cargo no puede estar vacío');
    }

    const vigenteDesde = dto.vigente_desde
      ? parseFechaCalendario(dto.vigente_desde, 'vigente_desde')
      : fechaHoyBolivia();

    return this.prisma.$transaction(async (tx) => {
      const usuarios = await tx.usuario.findMany({
        where: { id: { in: ids } },
        include: INCLUDE_USUARIO,
      });

      if (usuarios.length !== ids.length) {
        const encontrados = new Set(usuarios.map((usuario) => usuario.id));
        const faltantes = ids.filter((id) => !encontrados.has(id));
        throw new BadRequestException(
          `No se encontraron los funcionarios: ${faltantes.join(', ')}`,
        );
      }

      const porId = new Map(usuarios.map((usuario) => [usuario.id, usuario]));
      const ordenados = ids.map(
        (id) => porId.get(id) as UsuarioConRelaciones,
      );
      const eliminados = ordenados.filter((usuario) => usuario.eliminado_en);

      if (eliminados.length > 0) {
        throw new BadRequestException(
          `No se puede editar funcionarios eliminados: ${eliminados
            .map((usuario) => usuario.username)
            .join(', ')}`,
        );
      }

      if (tieneDepartamento) {
        const departamento = await tx.departamento.findUnique({
          where: { id: dto.departamento_id as string },
          select: { activo: true },
        });

        if (!departamento?.activo) {
          throw new BadRequestException('El departamento no existe o está inactivo');
        }
      }

      if (tieneHorario) {
        const horario = await tx.horario.findUnique({
          where: { id: dto.horario_id as string },
          select: { id: true, activo: true },
        });

        if (!horario) {
          throw new BadRequestException('El horario no existe');
        }

        if (!horario.activo) {
          throw new BadRequestException('El horario está inactivo');
        }
      }

      if (tieneSupervisor) {
        const supervisor = await tx.usuario.findFirst({
          where: {
            id: dto.supervisor_id as string,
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
          select: { id: true },
        });

        if (!supervisor) {
          throw new BadRequestException(
            'El superior no existe, está inactivo o no tiene el rol USER_APROBADOR',
          );
        }
      }

      if (tieneHorario || tieneSupervisor) {
        const inactivos = ordenados.filter((usuario) => !usuario.activo);

        if (inactivos.length > 0) {
          throw new BadRequestException(
            `No se puede asignar horario o superior a funcionarios inactivos: ${inactivos
              .map((usuario) => usuario.username)
              .join(', ')}`,
          );
        }
      }

      const propuestasHorario = new Map<
        string,
        {
          anteriorId: string | null;
          anteriorHorarioId: string | null;
          anteriorVigencia: string | null;
        }
      >();
      const conflictosHorario: string[] = [];

      if (tieneHorario) {
        for (const usuario of ordenados) {
          const actual = usuario.usuario_horario[0];

          if (actual?.horario.id === dto.horario_id) {
            continue;
          }

          if (
            actual &&
            actual.vigente_desde.getTime() >= vigenteDesde.getTime()
          ) {
            conflictosHorario.push(usuario.username);
            continue;
          }

          propuestasHorario.set(usuario.id, {
            anteriorId: actual?.id ?? null,
            anteriorHorarioId: actual?.horario.id ?? null,
            anteriorVigencia: actual ? formatearFecha(actual.vigente_desde) : null,
          });
        }
      }

      if (conflictosHorario.length > 0) {
        throw new ConflictException(
          `La nueva vigencia de horario debe ser posterior a la actual de: ${conflictosHorario.join(', ')}`,
        );
      }

      const propuestasSupervisor = new Map<
        string,
        {
          anteriorId: string | null;
          anteriorSupervisorId: string | null;
          anteriorVigencia: string | null;
        }
      >();
      const conflictosSupervisor: string[] = [];
      const autoSuperiores: string[] = [];

      if (tieneSupervisor) {
        for (const usuario of ordenados) {
          const actual = usuario.supervisor_titular[0];

          if (actual?.supervisor.id === dto.supervisor_id) {
            continue;
          }

          if (usuario.id === dto.supervisor_id) {
            autoSuperiores.push(usuario.username);
            continue;
          }

          if (
            actual &&
            actual.vigente_desde.getTime() >= vigenteDesde.getTime()
          ) {
            conflictosSupervisor.push(usuario.username);
            continue;
          }

          propuestasSupervisor.set(usuario.id, {
            anteriorId: actual?.id ?? null,
            anteriorSupervisorId: actual?.supervisor.id ?? null,
            anteriorVigencia: actual ? formatearFecha(actual.vigente_desde) : null,
          });
        }
      }

      if (autoSuperiores.length > 0) {
        throw new BadRequestException(
          `Un funcionario no puede ser su propio superior: ${autoSuperiores.join(', ')}`,
        );
      }

      if (conflictosSupervisor.length > 0) {
        throw new ConflictException(
          `La nueva vigencia de superior debe ser posterior a la actual de: ${conflictosSupervisor.join(', ')}`,
        );
      }

      if (propuestasSupervisor.size > 0) {
        const abiertas = await tx.usuario_supervisor.findMany({
          where: { vigente_hasta: null },
          select: {
            usuario_id: true,
            supervisor_id: true,
          },
        });
        const grafo = new Map<string, string>();

        for (const asignacion of abiertas) {
          grafo.set(asignacion.usuario_id, asignacion.supervisor_id);
        }

        for (const [usuarioId] of propuestasSupervisor) {
          grafo.set(usuarioId, dto.supervisor_id as string);
        }

        for (const [usuarioId] of propuestasSupervisor) {
          let actual = grafo.get(usuarioId) ?? null;
          const visitados = new Set<string>();

          while (actual) {
            if (actual === usuarioId) {
              const usuario = porId.get(usuarioId);
              throw new BadRequestException(
                `La asignación masiva generaría un ciclo en la jerarquía de supervisión (${usuario?.username ?? usuarioId})`,
              );
            }

            if (visitados.has(actual)) {
              break;
            }

            visitados.add(actual);
            actual = grafo.get(actual) ?? null;
          }
        }
      }

      const diaAnterior = new Date(vigenteDesde.getTime() - DIA_MS);
      const actualizados: string[] = [];
      const sinCambios: string[] = [];

      for (const usuario of ordenados) {
        const datos: Prisma.usuarioUncheckedUpdateInput = {};
        const anteriores: Record<string, string | null> = {};
        const nuevos: Record<string, string | boolean | null> = {};
        let cambiaDatos = false;

        if (tieneDepartamento && usuario.departamento_id !== dto.departamento_id) {
          datos.departamento_id = dto.departamento_id;
          anteriores.departamento_id = usuario.departamento_id;
          nuevos.departamento_id = dto.departamento_id ?? null;
          cambiaDatos = true;
        }

        if (tieneCargo && usuario.cargo !== cargo) {
          datos.cargo = cargo;
          anteriores.cargo = usuario.cargo;
          nuevos.cargo = cargo ?? null;
          cambiaDatos = true;
        }

        const propuestaHorario = propuestasHorario.get(usuario.id);
        const propuestaSupervisor = propuestasSupervisor.get(usuario.id);
        const cambiaHorario = Boolean(propuestaHorario);
        const cambiaSupervisor = Boolean(propuestaSupervisor);

        if (!cambiaDatos && !cambiaHorario && !cambiaSupervisor) {
          sinCambios.push(usuario.username);
          continue;
        }

        if (cambiaDatos) {
          await tx.usuario.update({
            where: { id: usuario.id },
            data: datos,
          });
        }

        if (propuestaHorario && dto.horario_id) {
          if (propuestaHorario.anteriorId) {
            const cerrada = await tx.usuario_horario.updateMany({
              where: {
                id: propuestaHorario.anteriorId,
                vigente_hasta: null,
              },
              data: {
                vigente_hasta: diaAnterior,
              },
            });

            if (cerrada.count !== 1) {
              throw new ConflictException(
                `La asignación de horario de ${usuario.username} fue modificada por otra operación`,
              );
            }

            anteriores.horario_id = propuestaHorario.anteriorHorarioId;
            if (propuestaHorario.anteriorVigencia) {
              anteriores.horario_vigente_desde =
                propuestaHorario.anteriorVigencia;
            }
          }

          await tx.usuario_horario.create({
            data: {
              usuario_id: usuario.id,
              horario_id: dto.horario_id,
              vigente_desde: vigenteDesde,
              asignado_por: actor.id,
            },
          });

          nuevos.horario_id = dto.horario_id;
          nuevos.vigente_desde = formatearFecha(vigenteDesde);
        }

        if (propuestaSupervisor && dto.supervisor_id) {
          if (propuestaSupervisor.anteriorId) {
            const cerrada = await tx.usuario_supervisor.updateMany({
              where: {
                id: propuestaSupervisor.anteriorId,
                vigente_hasta: null,
              },
              data: {
                vigente_hasta: diaAnterior,
              },
            });

            if (cerrada.count !== 1) {
              throw new ConflictException(
                `La asignación de superior de ${usuario.username} fue modificada por otra operación`,
              );
            }

            anteriores.supervisor_id = propuestaSupervisor.anteriorSupervisorId;
            if (propuestaSupervisor.anteriorVigencia) {
              anteriores.supervisor_vigente_desde =
                propuestaSupervisor.anteriorVigencia;
            }
          }

          await tx.usuario_supervisor.create({
            data: {
              usuario_id: usuario.id,
              supervisor_id: dto.supervisor_id,
              vigente_desde: vigenteDesde,
              asignado_por: actor.id,
            },
          });

          nuevos.supervisor_id = dto.supervisor_id;
          nuevos.vigente_desde = formatearFecha(vigenteDesde);
        }

        const acciones: string[] = [];

        if (cambiaDatos) {
          acciones.push('ACTUALIZAR');
        }

        if (cambiaHorario) {
          acciones.push('ASIGNAR_HORARIO');
        }

        if (cambiaSupervisor) {
          acciones.push('ASIGNAR_SUPERVISOR');
        }

        if (acciones.length > 1) {
          nuevos.edicion_masiva = true;
        }

        await registrarAuditoria(tx, {
          usuario_id: actor.id,
          entidad: 'usuario',
          entidad_id: usuario.id,
          accion: acciones.length === 1 ? acciones[0] : 'ACTUALIZAR',
          ...(Object.keys(anteriores).length > 0
            ? { datos_anteriores: anteriores }
            : {}),
          datos_nuevos: nuevos,
          ip,
        });

        actualizados.push(usuario.username);
      }

      return {
        total: ordenados.length,
        actualizados: actualizados.length,
        sin_cambios: sinCambios.length,
        actualizados_usuarios: actualizados,
        sin_cambios_usuarios: sinCambios,
      };
    });
  }

  async actualizarRoles(
    id: string,
    dto: ActualizarRolesDto,
    actor: SessionUser,
    ip?: string | null,
  ) {
    const actual = await this.prisma.usuario.findUnique({
      where: { id },
      include: INCLUDE_USUARIO,
    });

    if (!actual) {
      throw new NotFoundException('Funcionario no encontrado');
    }

    if (actual.eliminado_en) {
      throw new BadRequestException('No se puede editar un funcionario eliminado');
    }

    const roles = await this.resolverRoles(dto.roles);
    const rolesNuevos = roles.map((rol) => rol.codigo as RoleCode);

    await this.validarCuentasEsenciales(actual, rolesNuevos);

    const usuario = await this.prisma.$transaction(async (tx) => {
      await tx.usuario_rol.deleteMany({
        where: {
          usuario_id: id,
        },
      });

      await tx.usuario_rol.createMany({
        data: roles.map((rol) => ({
          usuario_id: id,
          rol_id: rol.id,
          asignado_por: actor.id,
        })),
      });

      await registrarAuditoria(tx, {
        usuario_id: actor.id,
        entidad: 'usuario',
        entidad_id: id,
        accion: 'CAMBIAR_ROLES',
        datos_anteriores: {
          roles: this.rolesActuales(actual),
        },
        datos_nuevos: {
          roles: rolesNuevos,
        },
        ip,
      });

      const actualizado = await tx.usuario.findUniqueOrThrow({
        where: { id },
        include: INCLUDE_USUARIO,
      });

      return this.formatear(actualizado);
    });

    return usuario;
  }

  async desactivar(id: string, actor: SessionUser, ip?: string | null) {
    if (id === actor.id) {
      throw new BadRequestException('No puedes desactivar tu propia cuenta');
    }

    const actual = await this.prisma.usuario.findUnique({
      where: { id },
      include: INCLUDE_USUARIO,
    });

    if (!actual) {
      throw new NotFoundException('Funcionario no encontrado');
    }

    if (actual.eliminado_en) {
      throw new BadRequestException('El funcionario está eliminado');
    }

    if (!actual.activo) {
      throw new ConflictException('El funcionario ya está inactivo');
    }

    await this.validarCuentasEsenciales(actual);

    const usuario = await this.prisma.$transaction(async (tx) => {
      await tx.usuario.update({
        where: { id },
        data: {
          activo: false,
        },
      });

      await this.revocarRefreshTokens(tx, id);

      await registrarAuditoria(tx, {
        usuario_id: actor.id,
        entidad: 'usuario',
        entidad_id: id,
        accion: 'DESACTIVAR',
        datos_anteriores: {
          activo: true,
        },
        datos_nuevos: {
          activo: false,
        },
        ip,
      });

      const actualizado = await tx.usuario.findUniqueOrThrow({
        where: { id },
        include: INCLUDE_USUARIO,
      });

      return this.formatear(actualizado);
    });

    return usuario;
  }

  async reactivar(id: string, actor: SessionUser, ip?: string | null) {
    const actual = await this.prisma.usuario.findUnique({
      where: { id },
      include: INCLUDE_USUARIO,
    });

    if (!actual) {
      throw new NotFoundException('Funcionario no encontrado');
    }

    if (actual.eliminado_en) {
      throw new BadRequestException('No se puede reactivar un funcionario eliminado');
    }

    if (actual.activo) {
      throw new ConflictException('El funcionario ya está activo');
    }

    const usuario = await this.prisma.$transaction(async (tx) => {
      await tx.usuario.update({
        where: { id },
        data: {
          activo: true,
          intentos_fallidos: 0,
          bloqueado_hasta: null,
        },
      });

      await registrarAuditoria(tx, {
        usuario_id: actor.id,
        entidad: 'usuario',
        entidad_id: id,
        accion: 'REACTIVAR',
        datos_anteriores: {
          activo: false,
        },
        datos_nuevos: {
          activo: true,
        },
        ip,
      });

      const actualizado = await tx.usuario.findUniqueOrThrow({
        where: { id },
        include: INCLUDE_USUARIO,
      });

      return this.formatear(actualizado);
    });

    return usuario;
  }

  async eliminar(id: string, actor: SessionUser, ip?: string | null) {
    if (id === actor.id) {
      throw new BadRequestException('No puedes eliminar tu propia cuenta');
    }

    const actual = await this.prisma.usuario.findUnique({
      where: { id },
      include: INCLUDE_USUARIO,
    });

    if (!actual) {
      throw new NotFoundException('Funcionario no encontrado');
    }

    if (actual.eliminado_en) {
      throw new ConflictException('El funcionario ya está eliminado');
    }

    await this.validarCuentasEsenciales(actual, undefined, true);

    const usuario = await this.prisma.$transaction(async (tx) => {
      const eliminadoEn = new Date();

      await tx.usuario.update({
        where: { id },
        data: {
          activo: false,
          eliminado_en: eliminadoEn,
        },
      });

      await this.revocarRefreshTokens(tx, id);

      await registrarAuditoria(tx, {
        usuario_id: actor.id,
        entidad: 'usuario',
        entidad_id: id,
        accion: 'ELIMINAR',
        datos_anteriores: {
          activo: actual.activo,
          eliminado_en: null,
        },
        datos_nuevos: {
          activo: false,
          eliminado_en: eliminadoEn.toISOString(),
        },
        ip,
      });

      const actualizado = await tx.usuario.findUniqueOrThrow({
        where: { id },
        include: INCLUDE_USUARIO,
      });

      return this.formatear(actualizado);
    });

    return usuario;
  }

  async restablecerPassword(id: string, actor: SessionUser, ip?: string | null) {
    const usuario = await this.prisma.usuario.findUnique({
      where: { id },
      select: {
        id: true,
        eliminado_en: true,
      },
    });

    if (!usuario) {
      throw new NotFoundException('Funcionario no encontrado');
    }

    if (usuario.eliminado_en) {
      throw new BadRequestException('No se puede restablecer la contraseña de un usuario eliminado');
    }

    const passwordTemporal = generarPasswordTemporal();
    const passwordHash = await hashPassword(passwordTemporal);

    await this.prisma.$transaction(async (tx) => {
      await tx.usuario.update({
        where: { id },
        data: {
          password_hash: passwordHash,
          debe_cambiar_password: true,
          intentos_fallidos: 0,
          bloqueado_hasta: null,
        },
      });

      await this.revocarRefreshTokens(tx, id);

      await registrarAuditoria(tx, {
        usuario_id: actor.id,
        entidad: 'usuario',
        entidad_id: id,
        accion: 'RESTABLECER_PASSWORD',
        datos_nuevos: {
          debe_cambiar_password: true,
          sesiones_revocadas: true,
        },
        ip,
      });
    });

    return {
      password_temporal: passwordTemporal,
    };
  }

  private formatear(usuario: UsuarioConRelaciones) {
    const roles = usuario.usuario_rol
      .filter((asignacion) => asignacion.rol.activo)
      .map((asignacion) => asignacion.rol.codigo as RoleCode);

    const supervisor = usuario.supervisor_titular[0];
    const horario = usuario.usuario_horario[0];

    return {
      id: usuario.id,
      username: usuario.username,
      ci: usuario.ci,
      nombres: usuario.nombres,
      apellidos: usuario.apellidos,
      cargo: usuario.cargo,
      email: usuario.email,
      fecha_ingreso: formatearFecha(usuario.fecha_ingreso),
      departamento: usuario.departamento,
      roles: Array.from(new Set(roles)),
      activo: usuario.activo,
      eliminado_en: usuario.eliminado_en,
      debe_cambiar_password: usuario.debe_cambiar_password,
      intentos_fallidos: usuario.intentos_fallidos,
      bloqueado_hasta: usuario.bloqueado_hasta,
      ultimo_acceso_en: usuario.ultimo_acceso_en,
      supervisor_actual: supervisor
        ? {
            asignacion_id: supervisor.id,
            vigente_desde: formatearFecha(supervisor.vigente_desde),
            ...supervisor.supervisor,
          }
        : null,
      horario_actual: horario
        ? {
            asignacion_id: horario.id,
            vigente_desde: formatearFecha(horario.vigente_desde),
            ...horario.horario,
          }
        : null,
      created_at: usuario.created_at,
      updated_at: usuario.updated_at,
    };
  }

  private rolesActuales(usuario: UsuarioConRelaciones): RoleCode[] {
    return Array.from(
      new Set(
        usuario.usuario_rol
          .filter((asignacion) => asignacion.rol.activo)
          .map((asignacion) => asignacion.rol.codigo as RoleCode),
      ),
    );
  }

  private async validarUnicos(
    datos: {
      username?: string;
      ci?: string;
      email?: string | null;
    },
    excluirId?: string,
  ): Promise<void> {
    const condiciones: Prisma.usuarioWhereInput[] = [];

    if (datos.username) {
      condiciones.push({
        username: {
          equals: datos.username,
          mode: 'insensitive',
        },
      });
    }

    if (datos.ci) {
      condiciones.push({
        ci: {
          equals: datos.ci,
          mode: 'insensitive',
        },
      });
    }

    if (datos.email) {
      condiciones.push({
        email: {
          equals: datos.email,
          mode: 'insensitive',
        },
      });
    }

    if (condiciones.length === 0) {
      return;
    }

    const existente = await this.prisma.usuario.findFirst({
      where: {
        ...(excluirId ? { id: { not: excluirId } } : {}),
        OR: condiciones,
      },
      select: {
        id: true,
        username: true,
        ci: true,
        email: true,
      },
    });

    if (existente) {
      throw new ConflictException(
        'Ya existe un usuario con el username, CI o email indicado',
      );
    }
  }

  private async validarDepartamentoActivo(departamentoId: string): Promise<void> {
    const departamento = await this.prisma.departamento.findUnique({
      where: { id: departamentoId },
      select: {
        activo: true,
      },
    });

    if (!departamento?.activo) {
      throw new BadRequestException('El departamento no existe o está inactivo');
    }
  }

  private async resolverRoles(codigos: RoleCode[]) {
    const unicos = Array.from(new Set(codigos));

    if (unicos.length === 0) {
      throw new BadRequestException('Debe asignar al menos un rol');
    }

    if (unicos.some((codigo) => !ROLE_CODES.includes(codigo))) {
      throw new BadRequestException('Uno o más roles no son válidos');
    }

    const roles = await this.prisma.rol.findMany({
      where: {
        codigo: {
          in: unicos,
        },
        activo: true,
      },
      select: {
        id: true,
        codigo: true,
      },
    });

    if (roles.length !== unicos.length) {
      throw new BadRequestException('Uno o más roles no existen o están inactivos');
    }

    return roles;
  }

  private async validarCuentasEsenciales(
    usuario: UsuarioConRelaciones,
    rolesNuevos?: RoleCode[],
    desactivando = false,
  ): Promise<void> {
    if (!usuario.activo || usuario.eliminado_en) {
      return;
    }

    const rolesActuales = this.rolesActuales(usuario);

    for (const rol of ['USER_RRHH', 'ADMIN'] as const) {
      if (!rolesActuales.includes(rol)) {
        continue;
      }

      if (!desactivando && rolesNuevos?.includes(rol)) {
        continue;
      }

      const otros = await this.prisma.usuario.count({
        where: {
          id: {
            not: usuario.id,
          },
          activo: true,
          eliminado_en: null,
          usuario_rol: {
            some: {
              rol: {
                codigo: rol,
                activo: true,
              },
            },
          },
        },
      });

      if (otros === 0) {
        throw new ConflictException(
          `No se puede dejar sin cuentas activas con rol ${rol}`,
        );
      }
    }
  }

  private async revocarRefreshTokens(
    tx: Prisma.TransactionClient,
    usuarioId: string,
  ): Promise<void> {
    await tx.refresh_token.updateMany({
      where: {
        usuario_id: usuarioId,
        revocado_en: null,
      },
      data: {
        revocado_en: new Date(),
      },
    });
  }

  private normalizarEmail(email: string | null | undefined): string | null | undefined {
    if (email === undefined) {
      return undefined;
    }

    if (email === null) {
      return null;
    }

    const normalizado = email.trim().toLowerCase();
    return normalizado || null;
  }
}
