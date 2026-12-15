import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import {
  formatearFecha,
  parseFechaCalendario,
} from '../common/fechas';
import type { ActualizarGestionDto } from './dto/actualizar-gestion.dto';
import type { CrearGestionDto } from './dto/crear-gestion.dto';

type GestionRegistro = {
  anio: number;
  nombre: string;
  fecha_inicio: Date;
  fecha_fin: Date;
  activa: boolean;
  cerrada: boolean;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
};

@Injectable()
export class GestionesService {
  constructor(private readonly prisma: PrismaService) {}

  async listar() {
    const gestiones = await this.prisma.gestion.findMany({
      orderBy: {
        anio: 'desc',
      },
    });

    return gestiones.map((gestion) => this.formatear(gestion));
  }

  async crear(dto: CrearGestionDto, creadoPor: string) {
    const nombre = dto.nombre.trim();

    if (!nombre) {
      throw new BadRequestException('El nombre es obligatorio');
    }

    const fechaInicio = parseFechaCalendario(dto.fecha_inicio, 'fecha_inicio');
    const fechaFin = parseFechaCalendario(dto.fecha_fin, 'fecha_fin');

    if (fechaFin.getTime() < fechaInicio.getTime()) {
      throw new BadRequestException(
        'La fecha de fin no puede ser anterior a la fecha de inicio',
      );
    }

    const existente = await this.prisma.gestion.findUnique({
      where: { anio: dto.anio },
      select: { anio: true },
    });

    if (existente) {
      throw new ConflictException('Ya existe una gestión para ese año');
    }

    try {
      const gestion = await this.prisma.gestion.create({
        data: {
          anio: dto.anio,
          nombre,
          fecha_inicio: fechaInicio,
          fecha_fin: fechaFin,
          created_by: creadoPor,
        },
      });

      return this.formatear(gestion);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Ya existe una gestión para ese año');
      }

      throw error;
    }
  }

  async actualizar(anio: number, dto: ActualizarGestionDto) {
    const actual = await this.prisma.gestion.findUnique({
      where: { anio },
    });

    if (!actual) {
      throw new NotFoundException('Gestión no encontrada');
    }

    if (actual.cerrada) {
      throw new ConflictException(
        'La gestión está cerrada y no se puede modificar',
      );
    }

    const data: Prisma.gestionUncheckedUpdateInput = {};
    let cambio = false;

    if (dto.nombre !== undefined) {
      const nombre = dto.nombre.trim();

      if (!nombre) {
        throw new BadRequestException('El nombre no puede estar vacío');
      }

      data.nombre = nombre;
      cambio = true;
    }

    if (dto.fecha_inicio !== undefined || dto.fecha_fin !== undefined) {
      const fechaInicio =
        dto.fecha_inicio !== undefined
          ? parseFechaCalendario(dto.fecha_inicio, 'fecha_inicio')
          : actual.fecha_inicio;
      const fechaFin =
        dto.fecha_fin !== undefined
          ? parseFechaCalendario(dto.fecha_fin, 'fecha_fin')
          : actual.fecha_fin;

      if (fechaFin.getTime() < fechaInicio.getTime()) {
        throw new BadRequestException(
          'La fecha de fin no puede ser anterior a la fecha de inicio',
        );
      }

      if (dto.fecha_inicio !== undefined) {
        data.fecha_inicio = fechaInicio;
      }

      if (dto.fecha_fin !== undefined) {
        data.fecha_fin = fechaFin;
      }

      cambio = true;
    }

    if (!cambio) {
      throw new BadRequestException('No se enviaron cambios para actualizar');
    }

    const gestion = await this.prisma.gestion.update({
      where: { anio },
      data,
    });

    return this.formatear(gestion);
  }

  async activar(anio: number) {
    const actual = await this.prisma.gestion.findUnique({
      where: { anio },
    });

    if (!actual) {
      throw new NotFoundException('Gestión no encontrada');
    }

    if (actual.cerrada) {
      throw new ConflictException('No se puede activar una gestión cerrada');
    }

    if (actual.activa) {
      return this.formatear(actual);
    }

    const otra = await this.prisma.gestion.findFirst({
      where: {
        activa: true,
        anio: { not: anio },
      },
      select: {
        anio: true,
      },
    });

    if (otra) {
      throw new ConflictException(
        `La gestión ${otra.anio} ya está activa`,
      );
    }

    try {
      const gestion = await this.prisma.gestion.update({
        where: { anio },
        data: { activa: true },
      });

      return this.formatear(gestion);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Ya existe una gestión activa');
      }

      throw error;
    }
  }

  async desactivar(anio: number) {
    const actual = await this.prisma.gestion.findUnique({
      where: { anio },
    });

    if (!actual) {
      throw new NotFoundException('Gestión no encontrada');
    }

    if (!actual.activa) {
      return this.formatear(actual);
    }

    const gestion = await this.prisma.gestion.update({
      where: { anio },
      data: { activa: false },
    });

    return this.formatear(gestion);
  }

  async cerrar(anio: number) {
    const actual = await this.prisma.gestion.findUnique({
      where: { anio },
    });

    if (!actual) {
      throw new NotFoundException('Gestión no encontrada');
    }

    if (actual.cerrada) {
      return this.formatear(actual);
    }

    const gestion = await this.prisma.gestion.update({
      where: { anio },
      data: {
        cerrada: true,
        activa: false,
      },
    });

    return this.formatear(gestion);
  }

  private formatear(gestion: GestionRegistro) {
    return {
      ...gestion,
      fecha_inicio: formatearFecha(gestion.fecha_inicio),
      fecha_fin: formatearFecha(gestion.fecha_fin),
    };
  }
}
