import {
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import { EscalasService } from './escalas.service';

type EscalaMock = {
  id: number;
  nombre: string;
  anios_desde: number;
  anios_hasta: number | null;
  dias_habiles_anio: number;
  devengo_mensual: Prisma.Decimal;
  observacion: string | null;
  activo: boolean;
};

describe('EscalasService', () => {
  let service: EscalasService;

  const prisma = {
    escala_cas: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };

  const escala = (
    overrides: Partial<EscalaMock> = {},
  ): EscalaMock => ({
    id: 1,
    nombre: 'Menos de 2 años',
    anios_desde: 0,
    anios_hasta: 1,
    dias_habiles_anio: 15,
    devengo_mensual: new Prisma.Decimal('1.2500'),
    observacion: null,
    activo: true,
    ...overrides,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    service = new EscalasService(prisma as unknown as PrismaService);
  });

  it('lista los tramos ordenados y con devengo numérico', async () => {
    prisma.escala_cas.findMany.mockResolvedValue([escala()]);

    const resultado = await service.listar();

    expect(prisma.escala_cas.findMany).toHaveBeenCalledWith({
      orderBy: { anios_desde: 'asc' },
    });
    expect(resultado).toEqual([
      expect.objectContaining({
        id: 1,
        devengo_mensual: 1.25,
      }),
    ]);
  });

  it('actualiza solo la observación del tramo', async () => {
    prisma.escala_cas.findUnique.mockResolvedValue(escala());
    prisma.escala_cas.update.mockResolvedValue(
      escala({ observacion: 'Sin cambios' }),
    );

    const resultado = await service.actualizar(1, {
      observacion: '  Sin cambios  ',
    });

    expect(prisma.escala_cas.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { observacion: 'Sin cambios' },
    });
    expect(resultado).toEqual(
      expect.objectContaining({ observacion: 'Sin cambios' }),
    );
  });

  it('permite limpiar la observación', async () => {
    prisma.escala_cas.findUnique.mockResolvedValue(
      escala({ observacion: 'Texto previo' }),
    );
    prisma.escala_cas.update.mockResolvedValue(escala());

    await service.actualizar(1, { observacion: '   ' });

    expect(prisma.escala_cas.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { observacion: null },
    });
  });

  it('rechaza una actualización sin observación', async () => {
    prisma.escala_cas.findUnique.mockResolvedValue(escala());

    await expect(service.actualizar(1, {})).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('desactiva y activa un tramo', async () => {
    prisma.escala_cas.findUnique.mockResolvedValue(escala());
    prisma.escala_cas.update.mockResolvedValue(escala({ activo: false }));

    const inactivo = await service.desactivar(1);

    expect(inactivo).toEqual(expect.objectContaining({ activo: false }));

    prisma.escala_cas.findUnique.mockResolvedValue(escala({ activo: false }));
    prisma.escala_cas.update.mockResolvedValue(escala({ activo: true }));

    const activo = await service.activar(1);

    expect(activo).toEqual(expect.objectContaining({ activo: true }));
  });

  it('reporta conflicto cuando la activación se superpone', async () => {
    prisma.escala_cas.findUnique.mockResolvedValue(escala({ activo: false }));
    prisma.escala_cas.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Constraint failed', {
        code: 'P2004',
        clientVersion: '6.19.3',
      }),
    );

    await expect(service.activar(1)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});
