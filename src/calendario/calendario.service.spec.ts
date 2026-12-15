import {
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { CalendarioService } from './calendario.service';

describe('CalendarioService', () => {
  let service: CalendarioService;

  const prisma = {
    usuario: {
      findFirst: jest.fn(),
    },
    usuario_horario: {
      findFirst: jest.fn(),
    },
    feriado: {
      findMany: jest.fn(),
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new CalendarioService(prisma as unknown as PrismaService);
    prisma.usuario.findFirst.mockResolvedValue({ id: 'usuario-1' });
    prisma.usuario_horario.findFirst.mockResolvedValue({
      horario: {
        id: 'horario-1',
        nombre: 'Administrativo',
        activo: true,
        dias_laborables: [1, 2, 3, 4, 5],
      },
    });
    prisma.feriado.findMany.mockResolvedValue([]);
  });

  it('calcula días hábiles excluyendo fines de semana y feriados', async () => {
    prisma.feriado.findMany.mockResolvedValue([
      { fecha: new Date('2026-01-07T00:00:00.000Z') },
    ]);

    const resultado = await service.calcularDiasHabiles({
      usuario_id: 'usuario-1',
      desde: '2026-01-05',
      hasta: '2026-01-11',
    });

    expect(resultado).toEqual({
      usuario_id: 'usuario-1',
      horario: {
        id: 'horario-1',
        nombre: 'Administrativo',
      },
      desde: '2026-01-05',
      hasta: '2026-01-11',
      dias_calendario: 7,
      dias_habiles: 4,
      dias_feriado: 1,
      dias_no_laborables: 2,
    });
  });

  it('rechaza un rango con fecha desde posterior a hasta', async () => {
    await expect(
      service.calcularDiasHabiles({
        usuario_id: 'usuario-1',
        desde: '2026-02-01',
        hasta: '2026-01-01',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza un funcionario inexistente o inactivo', async () => {
    prisma.usuario.findFirst.mockResolvedValue(null);

    await expect(
      service.calcularDiasHabiles({
        usuario_id: 'usuario-1',
        desde: '2026-01-01',
        hasta: '2026-01-31',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rechaza un funcionario sin horario vigente', async () => {
    prisma.usuario_horario.findFirst.mockResolvedValue(null);

    await expect(
      service.calcularDiasHabiles({
        usuario_id: 'usuario-1',
        desde: '2026-01-01',
        hasta: '2026-01-31',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza un horario inactivo', async () => {
    prisma.usuario_horario.findFirst.mockResolvedValue({
      horario: {
        id: 'horario-1',
        nombre: 'Administrativo',
        activo: false,
        dias_laborables: [1, 2, 3, 4, 5],
      },
    });

    await expect(
      service.calcularDiasHabiles({
        usuario_id: 'usuario-1',
        desde: '2026-01-01',
        hasta: '2026-01-31',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
