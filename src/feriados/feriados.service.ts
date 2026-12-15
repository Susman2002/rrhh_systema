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
import type { ActualizarFeriadoDto } from './dto/actualizar-feriado.dto';
import type { CrearFeriadoDto } from './dto/crear-feriado.dto';

type FeriadoRegistro = {
  id: string;
  fecha: Date;
  descripcion: string;
  ambito: string;
  activo: boolean;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
};

@Injectable()
export class FeriadosService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(anio?: string) {
    const where: Prisma.feriadoWhereInput = {};

    if (anio !== undefined) {
      const numero = Number(anio);

      if (!/^\d{4}$/.test(anio) || numero < 2000 || numero > 2100) {
        throw new BadRequestException(
          'anio debe ser un año entre 2000 y 2100',
        );
      }

      const desde = new Date(`${anio}-01-01T00:00:00.000Z`);
      const hasta = new Date(`${anio}-12-31T00:00:00.000Z`);
      where.fecha = { gte: desde, lte: hasta };
    }

    const feriados = await this.prisma.feriado.findMany({
      where,
      orderBy: [{ fecha: 'asc' }, { ambito: 'asc' }],
    });

    return feriados.map((feriado) => this.formatear(feriado));
  }

  async crear(dto: CrearFeriadoDto, creadoPor: string) {
    const fecha = parseFechaCalendario(dto.fecha, 'fecha');
    const descripcion = dto.descripcion.trim();
    const ambito = dto.ambito.trim();

    if (!descripcion || !ambito) {
      throw new BadRequestException(
        'La descripción y el ámbito son obligatorios',
      );
    }

    const existente = await this.prisma.feriado.findFirst({
      where: {
        fecha,
        ambito: { equals: ambito, mode: 'insensitive' },
      },
      select: {
        id: true,
      },
    });

    if (existente) {
      throw new ConflictException(
        'Ya existe un feriado para esa fecha y ámbito',
      );
    }

    try {
      const feriado = await this.prisma.feriado.create({
        data: {
          fecha,
          descripcion,
          ambito,
          created_by: creadoPor,
        },
      });

      return this.formatear(feriado);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Ya existe un feriado para esa fecha y ámbito',
        );
      }

      throw error;
    }
  }

  async actualizar(id: string, dto: ActualizarFeriadoDto) {
    const actual = await this.prisma.feriado.findUnique({
      where: { id },
    });

    if (!actual) {
      throw new NotFoundException('Feriado no encontrado');
    }

    const data: Prisma.feriadoUncheckedUpdateInput = {};
    let cambio = false;
    let fecha: Date | undefined;
    let ambito: string | undefined;

    if (dto.fecha !== undefined) {
      fecha = parseFechaCalendario(dto.fecha, 'fecha');
      data.fecha = fecha;
      cambio = true;
    }

    if (dto.descripcion !== undefined) {
      const descripcion = dto.descripcion.trim();

      if (!descripcion) {
        throw new BadRequestException('La descripción no puede estar vacía');
      }

      data.descripcion = descripcion;
      cambio = true;
    }

    if (dto.ambito !== undefined) {
      ambito = dto.ambito.trim();

      if (!ambito) {
        throw new BadRequestException('El ámbito no puede estar vacío');
      }

      data.ambito = ambito;
      cambio = true;
    }

    if (!cambio) {
      throw new BadRequestException('No se enviaron cambios para actualizar');
    }

    if (fecha !== undefined || ambito !== undefined) {
      const existente = await this.prisma.feriado.findFirst({
        where: {
          id: { not: id },
          fecha: fecha ?? actual.fecha,
          ambito: {
            equals: ambito ?? actual.ambito,
            mode: 'insensitive',
          },
        },
        select: {
          id: true,
        },
      });

      if (existente) {
        throw new ConflictException(
          'Ya existe un feriado para esa fecha y ámbito',
        );
      }
    }

    try {
      const feriado = await this.prisma.feriado.update({
        where: { id },
        data,
      });

      return this.formatear(feriado);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Ya existe un feriado para esa fecha y ámbito',
        );
      }

      throw error;
    }
  }

  async desactivar(id: string) {
    const feriado = await this.prisma.feriado.findUnique({
      where: { id },
    });

    if (!feriado) {
      throw new NotFoundException('Feriado no encontrado');
    }

    if (!feriado.activo) {
      return this.formatear(feriado);
    }

    const actualizado = await this.prisma.feriado.update({
      where: { id },
      data: { activo: false },
    });

    return this.formatear(actualizado);
  }

  async activar(id: string) {
    const feriado = await this.prisma.feriado.findUnique({
      where: { id },
    });

    if (!feriado) {
      throw new NotFoundException('Feriado no encontrado');
    }

    if (feriado.activo) {
      return this.formatear(feriado);
    }

    const actualizado = await this.prisma.feriado.update({
      where: { id },
      data: { activo: true },
    });

    return this.formatear(actualizado);
  }

  private formatear(feriado: FeriadoRegistro) {
    return {
      ...feriado,
      fecha: formatearFecha(feriado.fecha),
    };
  }
}
