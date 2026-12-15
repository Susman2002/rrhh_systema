import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import type { ActualizarDepartamentoDto } from './dto/actualizar-departamento.dto';
import type { CrearDepartamentoDto } from './dto/crear-departamento.dto';

type DepartamentoConUsuario = {
  id: string;
  codigo: string;
  nombre: string;
  padre_id: string | null;
  activo: boolean;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  padre: {
    id: string;
    codigo: string;
    nombre: string;
  } | null;
  usuario: Array<{
    id: string;
  }>;
};

@Injectable()
export class DepartamentosService {
  constructor(private readonly prisma: PrismaService) {}

  async listar() {
    const departamentos = await this.prisma.departamento.findMany({
      orderBy: [{ activo: 'desc' }, { nombre: 'asc' }],
      include: {
        padre: {
          select: {
            id: true,
            codigo: true,
            nombre: true,
          },
        },
        usuario: {
          where: {
            activo: true,
            eliminado_en: null,
          },
          select: {
            id: true,
          },
        },
      },
    });

    return departamentos.map((departamento) => this.formatear(departamento));
  }

  async crear(dto: CrearDepartamentoDto, creadoPor: string) {
    const codigo = dto.codigo.trim();
    const nombre = dto.nombre.trim();

    if (!codigo || !nombre) {
      throw new BadRequestException('El código y el nombre son obligatorios');
    }

    const existente = await this.prisma.departamento.findFirst({
      where: {
        OR: [
          { codigo: { equals: codigo, mode: 'insensitive' } },
          { nombre: { equals: nombre, mode: 'insensitive' } },
        ],
      },
      select: {
        id: true,
      },
    });

    if (existente) {
      throw new ConflictException('Ya existe un departamento con ese código o nombre');
    }

    if (dto.padre_id) {
      await this.validarPadre(dto.padre_id);
    }

    try {
      const departamento = await this.prisma.departamento.create({
        data: {
          codigo,
          nombre,
          padre_id: dto.padre_id ?? null,
          created_by: creadoPor,
        },
        include: {
          padre: {
            select: {
              id: true,
              codigo: true,
              nombre: true,
            },
          },
          usuario: {
            where: {
              activo: true,
              eliminado_en: null,
            },
            select: {
              id: true,
            },
          },
        },
      });

      return this.formatear(departamento);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Ya existe un departamento con ese código o nombre');
      }

      throw error;
    }
  }

  async actualizar(id: string, dto: ActualizarDepartamentoDto) {
    const actual = await this.prisma.departamento.findUnique({
      where: { id },
      include: {
        padre: {
          select: {
            id: true,
            codigo: true,
            nombre: true,
          },
        },
        usuario: {
          where: {
            activo: true,
            eliminado_en: null,
          },
          select: {
            id: true,
          },
        },
      },
    });

    if (!actual) {
      throw new NotFoundException('Departamento no encontrado');
    }

    const data: Prisma.departamentoUncheckedUpdateInput = {};
    let codigo: string | undefined;
    let nombre: string | undefined;
    let cambio = false;

    if (dto.codigo !== undefined) {
      codigo = dto.codigo.trim();

      if (!codigo) {
        throw new BadRequestException('El código no puede estar vacío');
      }

      data.codigo = codigo;
      cambio = true;
    }

    if (dto.nombre !== undefined) {
      nombre = dto.nombre.trim();

      if (!nombre) {
        throw new BadRequestException('El nombre no puede estar vacío');
      }

      data.nombre = nombre;
      cambio = true;
    }

    if (dto.padre_id !== undefined) {
      if (dto.padre_id !== null) {
        if (dto.padre_id === id) {
          throw new BadRequestException('Un departamento no puede ser su propio padre');
        }

        await this.validarPadre(dto.padre_id);
        await this.validarSinCiclo(id, dto.padre_id);
      }

      data.padre_id = dto.padre_id;
      cambio = true;
    }

    if (!cambio) {
      throw new BadRequestException('No se enviaron cambios para actualizar');
    }

    if (codigo !== undefined || nombre !== undefined) {
      const filtros: Prisma.departamentoWhereInput[] = [];

      if (codigo !== undefined) {
        filtros.push({ codigo: { equals: codigo, mode: 'insensitive' } });
      }

      if (nombre !== undefined) {
        filtros.push({ nombre: { equals: nombre, mode: 'insensitive' } });
      }

      const existente = await this.prisma.departamento.findFirst({
        where: {
          id: { not: id },
          OR: filtros,
        },
        select: {
          id: true,
        },
      });

      if (existente) {
        throw new ConflictException('Ya existe un departamento con ese código o nombre');
      }
    }

    try {
      const departamento = await this.prisma.departamento.update({
        where: { id },
        data,
        include: {
          padre: {
            select: {
              id: true,
              codigo: true,
              nombre: true,
            },
          },
          usuario: {
            where: {
              activo: true,
              eliminado_en: null,
            },
            select: {
              id: true,
            },
          },
        },
      });

      return this.formatear(departamento);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Ya existe un departamento con ese código o nombre');
      }

      throw error;
    }
  }

  async desactivar(id: string) {
    const departamento = await this.prisma.departamento.findUnique({
      where: { id },
      include: {
        padre: {
          select: {
            id: true,
            codigo: true,
            nombre: true,
          },
        },
        usuario: {
          where: {
            activo: true,
            eliminado_en: null,
          },
          select: {
            id: true,
          },
        },
      },
    });

    if (!departamento) {
      throw new NotFoundException('Departamento no encontrado');
    }

    if (!departamento.activo) {
      return this.formatear(departamento);
    }

    const usuariosActivos = await this.prisma.usuario.count({
      where: {
        departamento_id: id,
        activo: true,
        eliminado_en: null,
      },
    });

    if (usuariosActivos > 0) {
      throw new ConflictException(
        'No se puede desactivar un departamento con funcionarios activos',
      );
    }

    const hijosActivos = await this.prisma.departamento.count({
      where: {
        padre_id: id,
        activo: true,
      },
    });

    if (hijosActivos > 0) {
      throw new ConflictException(
        'No se puede desactivar un departamento con subdepartamentos activos',
      );
    }

    const actualizado = await this.prisma.departamento.update({
      where: { id },
      data: { activo: false },
      include: {
        padre: {
          select: {
            id: true,
            codigo: true,
            nombre: true,
          },
        },
        usuario: {
          where: {
            activo: true,
            eliminado_en: null,
          },
          select: {
            id: true,
          },
        },
      },
    });

    return this.formatear(actualizado);
  }

  async activar(id: string) {
    const departamento = await this.prisma.departamento.findUnique({
      where: { id },
      include: {
        padre: {
          select: {
            id: true,
            codigo: true,
            nombre: true,
          },
        },
        usuario: {
          where: {
            activo: true,
            eliminado_en: null,
          },
          select: {
            id: true,
          },
        },
      },
    });

    if (!departamento) {
      throw new NotFoundException('Departamento no encontrado');
    }

    if (departamento.activo) {
      return this.formatear(departamento);
    }

    if (departamento.padre_id) {
      await this.validarPadre(departamento.padre_id);
    }

    const actualizado = await this.prisma.departamento.update({
      where: { id },
      data: { activo: true },
      include: {
        padre: {
          select: {
            id: true,
            codigo: true,
            nombre: true,
          },
        },
        usuario: {
          where: {
            activo: true,
            eliminado_en: null,
          },
          select: {
            id: true,
          },
        },
      },
    });

    return this.formatear(actualizado);
  }

  private async validarPadre(padreId: string) {
    const padre = await this.prisma.departamento.findUnique({
      where: { id: padreId },
      select: {
        id: true,
        activo: true,
      },
    });

    if (!padre) {
      throw new BadRequestException('El departamento padre no existe');
    }

    if (!padre.activo) {
      throw new BadRequestException('El departamento padre está inactivo');
    }

    return padre;
  }

  private async validarSinCiclo(id: string, padreId: string) {
    const departamentos = await this.prisma.departamento.findMany({
      select: {
        id: true,
        padre_id: true,
      },
    });
    const porId = new Map(departamentos.map((departamento) => [departamento.id, departamento.padre_id]));
    const visitados = new Set<string>();
    let actual: string | null = padreId;

    while (actual) {
      if (actual === id) {
        throw new BadRequestException(
          'La asignación del departamento padre generaría un ciclo',
        );
      }

      if (visitados.has(actual)) {
        break;
      }

      visitados.add(actual);
      actual = porId.get(actual) ?? null;
    }
  }

  private formatear(departamento: DepartamentoConUsuario) {
    const { usuario, ...resto } = departamento;

    return {
      ...resto,
      usuarios_activos: usuario.length,
    };
  }
}
