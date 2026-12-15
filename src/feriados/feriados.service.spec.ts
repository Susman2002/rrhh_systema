import {
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { FeriadosService } from './feriados.service';

type FeriadoMock = {
  id: string;
  fecha: Date;
  descripcion: string;
  ambito: string;
  activo: boolean;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
};

describe('FeriadosService', () => {
  let service: FeriadosService;

  const prisma = {
    feriado: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  };

  const feriado = (
    overrides: Partial<FeriadoMock> = {},
  ): FeriadoMock => ({
    id: 'feriado-1',
    fecha: new Date('2026-01-01T00:00:00.000Z'),
    descripcion: 'Año Nuevo',
    ambito: 'Nacional',
    activo: true,
    created_at: new Date('2026-01-01T00:00:00.000Z'),
    updated_at: new Date('2026-01-01T00:00:00.000Z'),
    created_by: 'admin-1',
    ...overrides,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    service = new FeriadosService(prisma as unknown as PrismaService);
  });

  it('lista feriados de un año con fechas YYYY-MM-DD', async () => {
    prisma.feriado.findMany.mockResolvedValue([feriado()]);

    const resultado = await service.listar('2026');

    expect(prisma.feriado.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          fecha: {
            gte: new Date('2026-01-01T00:00:00.000Z'),
            lte: new Date('2026-12-31T00:00:00.000Z'),
          },
        },
      }),
    );
    expect(resultado).toEqual([
      expect.objectContaining({
        fecha: '2026-01-01',
        descripcion: 'Año Nuevo',
      }),
    ]);
  });

  it('rechaza un año de filtro inválido', async () => {
    await expect(service.listar('26')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('crea un feriado normalizando descripción y ámbito', async () => {
    prisma.feriado.findFirst.mockResolvedValue(null);
    prisma.feriado.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) =>
        feriado({
          fecha: data.fecha as Date,
          descripcion: data.descripcion as string,
          ambito: data.ambito as string,
          created_by: data.created_by as string,
        }),
    );

    const resultado = await service.crear(
      {
        fecha: '2026-01-01',
        descripcion: '  Año Nuevo  ',
        ambito: '  Nacional  ',
      },
      'admin-1',
    );

    expect(prisma.feriado.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          fecha: new Date('2026-01-01T00:00:00.000Z'),
          descripcion: 'Año Nuevo',
          ambito: 'Nacional',
          created_by: 'admin-1',
        }),
      }),
    );
    expect(resultado).toEqual(
      expect.objectContaining({
        fecha: '2026-01-01',
        descripcion: 'Año Nuevo',
      }),
    );
  });

  it('rechaza duplicar fecha y ámbito sin distinguir mayúsculas', async () => {
    prisma.feriado.findFirst.mockResolvedValue({ id: 'existente' });

    await expect(
      service.crear(
        {
          fecha: '2026-01-01',
          descripcion: 'Año Nuevo',
          ambito: 'nacional',
        },
        'admin-1',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rechaza una edición que duplique fecha y ámbito', async () => {
    prisma.feriado.findUnique.mockResolvedValue(feriado());
    prisma.feriado.findFirst.mockResolvedValue({ id: 'otro-feriado' });

    await expect(
      service.actualizar('feriado-1', {
        fecha: '2026-01-01',
        ambito: 'Nacional',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('desactiva y activa un feriado', async () => {
    prisma.feriado.findUnique.mockResolvedValue(feriado());
    prisma.feriado.update.mockResolvedValue(feriado({ activo: false }));

    const inactivo = await service.desactivar('feriado-1');

    expect(prisma.feriado.update).toHaveBeenCalledWith({
      where: { id: 'feriado-1' },
      data: { activo: false },
    });
    expect(inactivo).toEqual(expect.objectContaining({ activo: false }));

    prisma.feriado.findUnique.mockResolvedValue(feriado({ activo: false }));
    prisma.feriado.update.mockResolvedValue(feriado({ activo: true }));

    const activo = await service.activar('feriado-1');

    expect(activo).toEqual(expect.objectContaining({ activo: true }));
  });
});
