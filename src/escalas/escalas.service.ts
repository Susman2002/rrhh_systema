import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import type { ActualizarEscalaDto } from './dto/actualizar-escala.dto';

type EscalaRegistro = {
  id: number;
  nombre: string;
  anios_desde: number;
  anios_hasta: number | null;
  dias_habiles_anio: number;
  devengo_mensual: Prisma.Decimal;
  observacion: string | null;
  activo: boolean;
};

@Injectable()
export class EscalasService {
  constructor(private readonly prisma: PrismaService) {}

  async listar() {
    const escalas = await this.prisma.escala_cas.findMany({
      orderBy: {
        anios_desde: 'asc',
      },
    });

    return escalas.map((escala) => this.formatear(escala));
  }

  async actualizar(id: number, dto: ActualizarEscalaDto) {
    const actual = await this.prisma.escala_cas.findUnique({
      where: { id },
    });

    if (!actual) {
      throw new NotFoundException('Tramo de escala CAS no encontrado');
    }

    if (dto.observacion === undefined) {
      throw new BadRequestException('No se enviaron cambios para actualizar');
    }

    const observacion =
      typeof dto.observacion === 'string' ? dto.observacion.trim() : null;

    const escala = await this.prisma.escala_cas.update({
      where: { id },
      data: {
        observacion: observacion || null,
      },
    });

    return this.formatear(escala);
  }

  async desactivar(id: number) {
    const escala = await this.prisma.escala_cas.findUnique({
      where: { id },
    });

    if (!escala) {
      throw new NotFoundException('Tramo de escala CAS no encontrado');
    }

    if (!escala.activo) {
      return this.formatear(escala);
    }

    const actualizado = await this.prisma.escala_cas.update({
      where: { id },
      data: { activo: false },
    });

    return this.formatear(actualizado);
  }

  async activar(id: number) {
    const escala = await this.prisma.escala_cas.findUnique({
      where: { id },
    });

    if (!escala) {
      throw new NotFoundException('Tramo de escala CAS no encontrado');
    }

    if (escala.activo) {
      return this.formatear(escala);
    }

    try {
      const actualizado = await this.prisma.escala_cas.update({
        where: { id },
        data: { activo: true },
      });

      return this.formatear(actualizado);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        throw new ConflictException(
          'No se puede activar el tramo porque se superpone con otro activo',
        );
      }

      throw error;
    }
  }

  private formatear(escala: EscalaRegistro) {
    return {
      ...escala,
      devengo_mensual: Number(escala.devengo_mensual),
    };
  }
}
