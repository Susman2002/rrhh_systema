import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import {
  formatearFecha,
  parseFechaCalendario,
} from '../common/fechas';
import type { CalcularDiasHabilesDto } from './dto/calcular-dias-habiles.dto';

const DIA_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class CalendarioService {
  constructor(private readonly prisma: PrismaService) {}

  async calcularDiasHabiles(dto: CalcularDiasHabilesDto) {
    const desde = parseFechaCalendario(dto.desde, 'desde');
    const hasta = parseFechaCalendario(dto.hasta, 'hasta');

    if (desde.getTime() > hasta.getTime()) {
      throw new BadRequestException(
        'La fecha desde no puede ser posterior a la fecha hasta',
      );
    }

    const usuario = await this.prisma.usuario.findFirst({
      where: {
        id: dto.usuario_id,
        activo: true,
        eliminado_en: null,
      },
      select: {
        id: true,
      },
    });

    if (!usuario) {
      throw new NotFoundException('Funcionario no encontrado o inactivo');
    }

    const asignacion = await this.prisma.usuario_horario.findFirst({
      where: {
        usuario_id: dto.usuario_id,
        vigente_hasta: null,
      },
      orderBy: {
        vigente_desde: 'desc',
      },
      select: {
        horario: {
          select: {
            id: true,
            nombre: true,
            activo: true,
            dias_laborables: true,
          },
        },
      },
    });

    if (!asignacion) {
      throw new BadRequestException(
        'El funcionario no tiene un horario vigente asignado',
      );
    }

    if (!asignacion.horario.activo) {
      throw new BadRequestException('El horario asignado está inactivo');
    }

    const feriados = await this.prisma.feriado.findMany({
      where: {
        activo: true,
        fecha: {
          gte: desde,
          lte: hasta,
        },
      },
      select: {
        fecha: true,
      },
    });

    const feriadosPorFecha = new Set(
      feriados.map((feriado) => formatearFecha(feriado.fecha)),
    );
    const diasLaborables = new Set(asignacion.horario.dias_laborables);

    let diasCalendario = 0;
    let diasHabiles = 0;
    let diasFeriado = 0;
    let diasNoLaborables = 0;

    for (
      let tiempo = desde.getTime();
      tiempo <= hasta.getTime();
      tiempo += DIA_MS
    ) {
      const fecha = new Date(tiempo);
      const diaSemana = fecha.getUTCDay() === 0 ? 7 : fecha.getUTCDay();

      diasCalendario += 1;

      if (!diasLaborables.has(diaSemana)) {
        diasNoLaborables += 1;
        continue;
      }

      if (feriadosPorFecha.has(formatearFecha(fecha))) {
        diasFeriado += 1;
        continue;
      }

      diasHabiles += 1;
    }

    return {
      usuario_id: dto.usuario_id,
      horario: {
        id: asignacion.horario.id,
        nombre: asignacion.horario.nombre,
      },
      desde: dto.desde,
      hasta: dto.hasta,
      dias_calendario: diasCalendario,
      dias_habiles: diasHabiles,
      dias_feriado: diasFeriado,
      dias_no_laborables: diasNoLaborables,
    };
  }
}
